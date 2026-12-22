//! The repeating weekly plan and its one-day changes.

use rusqlite::{Connection, OptionalExtension, params};

use super::routines::COLOUR_SQL;
use crate::error::{AppError, AppResult};
use crate::models::{PlanDate, PlanDay, WeeklyPlan};

pub const MAX_DATES: i64 = 366;

/// Only real calendar days as `YYYY-MM-DD`; SQLite turns 30 February into 2 March.
pub fn check_date(conn: &Connection, date: &str) -> AppResult<()> {
    let real: bool = conn.query_row("SELECT coalesce(date(?1) = ?1, 0)", [date], |r| r.get(0))?;
    if real {
        Ok(())
    } else {
        Err(AppError::Invalid("dates must be YYYY-MM-DD".into()))
    }
}

pub fn get(conn: &Connection) -> AppResult<WeeklyPlan> {
    Ok(WeeklyPlan {
        starts_on: conn
            .query_row("SELECT starts_on FROM weekly_plan", [], |r| r.get(0))
            .optional()?,
        days: conn
            .prepare("SELECT weekday, routine_id FROM weekly_plan_days ORDER BY weekday")?
            .query_map([], |r| {
                Ok(PlanDay {
                    weekday: r.get(0)?,
                    routine_id: r.get(1)?,
                })
            })?
            .collect::<Result<_, _>>()?,
    })
}

/// Replace the plan. Changes to single dates are kept.
pub fn save(conn: &mut Connection, plan: &WeeklyPlan) -> AppResult<()> {
    let tx = conn.transaction()?;
    tx.execute("DELETE FROM weekly_plan", [])?;
    if let Some(starts_on) = &plan.starts_on {
        check_date(&tx, starts_on)?;
        tx.execute(
            "INSERT INTO weekly_plan (id, starts_on) VALUES (1, ?1)",
            [starts_on],
        )?;
    }
    tx.execute("DELETE FROM weekly_plan_days", [])?;
    for day in &plan.days {
        tx.execute(
            "INSERT INTO weekly_plan_days (weekday, routine_id) VALUES (?1, ?2)",
            [day.weekday, day.routine_id],
        )?;
    }
    tx.commit()?;
    Ok(())
}

/// What to do on `count` days from `from`: nothing before the start date, then the
/// weekday's routine, unless that date is skipped or swapped.
pub fn dates(conn: &Connection, from: &str, count: i64) -> AppResult<Vec<PlanDate>> {
    check_date(conn, from)?;
    if !(1..=MAX_DATES).contains(&count) {
        return Err(AppError::Invalid(format!("count must be 1-{MAX_DATES}")));
    }
    Ok(conn
        .prepare(&format!(
            "WITH RECURSIVE
             calendar (day, n) AS (
               SELECT ?1, 1 UNION ALL
               SELECT date(day, '+1 day'), n + 1 FROM calendar WHERE n < ?2),
             resolved AS (
               SELECT k.day, d.routine_id AS planned,
                 -- A skipped rest day is still just a rest day.
                 CASE WHEN c.action = 'swap' OR d.routine_id IS NOT NULL THEN c.action END AS change,
                 CASE c.action WHEN 'skip' THEN NULL WHEN 'swap' THEN c.routine_id
                   ELSE d.routine_id END AS routine_id
               FROM calendar k
               LEFT JOIN weekly_plan p ON p.starts_on <= k.day
               LEFT JOIN weekly_plan_days d
                 ON p.id IS NOT NULL AND d.weekday = (strftime('%w', k.day) + 6) % 7 + 1
               LEFT JOIN weekly_plan_changes c ON p.id IS NOT NULL AND c.plan_date = k.day)
             SELECT s.day, r.id, r.name, {COLOUR_SQL}, o.name, s.change
             FROM resolved s
             LEFT JOIN routines r ON r.id = s.routine_id
             LEFT JOIN routines o ON o.id = s.planned
             ORDER BY s.day"
        ))?
        .query_map(params![from, count], |r| {
            Ok(PlanDate {
                date: r.get(0)?,
                routine_id: r.get(1)?,
                routine_name: r.get(2)?,
                colour: r.get(3)?,
                planned_name: r.get(4)?,
                change: r.get(5)?,
            })
        })?
        .collect::<Result<_, _>>()?)
}

/// Change one date: do `routine_id` instead, or skip the day when it is `None`.
pub fn change(conn: &Connection, date: &str, routine_id: Option<i64>) -> AppResult<()> {
    check_date(conn, date)?;
    let action = if routine_id.is_some() { "swap" } else { "skip" };
    conn.execute(
        "INSERT INTO weekly_plan_changes (plan_date, action, routine_id) VALUES (?1, ?2, ?3)
         ON CONFLICT (plan_date) DO UPDATE
           SET action = excluded.action, routine_id = excluded.routine_id",
        params![date, action, routine_id],
    )?;
    Ok(())
}

pub fn clear_change(conn: &Connection, date: &str) -> AppResult<()> {
    conn.execute(
        "DELETE FROM weekly_plan_changes WHERE plan_date = ?1",
        [date],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::routines;
    use crate::database::testing::{db, item, routine};

    fn plan(starts_on: Option<&str>, days: &[(i64, i64)]) -> WeeklyPlan {
        WeeklyPlan {
            starts_on: starts_on.map(Into::into),
            days: days
                .iter()
                .map(|&(weekday, routine_id)| PlanDay {
                    weekday,
                    routine_id,
                })
                .collect(),
        }
    }

    /// `MM-DD=routine` for training days, with the change in brackets.
    fn show(conn: &Connection, from: &str, count: i64) -> Vec<String> {
        dates(conn, from, count)
            .unwrap()
            .into_iter()
            .filter(|d| d.routine_id.is_some() || d.change.is_some())
            .map(|d| {
                let name = d.routine_name.unwrap_or("-".into());
                let change = d.change.map(|c| format!("[{c}]")).unwrap_or_default();
                format!("{}={name}{change}", &d.date[5..])
            })
            .collect()
    }

    /// Push on Monday, Pull on Thursday, from Monday 28 December 2026.
    fn planned() -> (Connection, i64, i64) {
        let mut conn = db();
        let push = routine(&mut conn, "Push", vec![item(2)]);
        let pull = routine(&mut conn, "Pull", vec![item(4)]);
        save(
            &mut conn,
            &plan(Some("2026-12-28"), &[(1, push), (4, pull)]),
        )
        .unwrap();
        (conn, push, pull)
    }

    #[test]
    fn repeats_every_week_from_the_start_date_across_the_year_end() {
        let (conn, ..) = planned();
        assert_eq!(
            show(&conn, "2026-12-20", 23),
            [
                "12-28=Push",
                "12-31=Pull",
                "01-04=Push",
                "01-07=Pull",
                "01-11=Push"
            ]
        );
        let all = dates(&conn, "2026-12-20", 23).unwrap();
        assert_eq!(all.len(), 23);
        assert_eq!(all[8].colour.as_deref(), Some("#ef4444"));
    }

    #[test]
    fn covers_the_leap_day_and_sundays() {
        let (mut conn, push, pull) = planned();
        // 29 February 2028 is a Tuesday, 5 March a Sunday.
        save(
            &mut conn,
            &plan(Some("2026-12-28"), &[(2, push), (7, pull)]),
        )
        .unwrap();
        assert_eq!(show(&conn, "2028-02-28", 7), ["02-29=Push", "03-05=Pull"]);
    }

    #[test]
    fn skip_swap_and_undo_change_one_date() {
        let (conn, push, pull) = planned();
        change(&conn, "2026-12-28", None).unwrap();
        change(&conn, "2026-12-29", Some(push)).unwrap();
        change(&conn, "2026-12-30", None).unwrap();
        change(&conn, "2026-12-31", Some(push)).unwrap();
        assert_eq!(
            show(&conn, "2026-12-28", 8),
            [
                "12-28=-[skip]",
                "12-29=Push[swap]",
                "12-31=Push[swap]",
                "01-04=Push"
            ]
        );
        let first = dates(&conn, "2026-12-28", 1).unwrap().remove(0);
        assert_eq!(first.planned_name.as_deref(), Some("Push"));

        change(&conn, "2026-12-28", Some(pull)).unwrap();
        clear_change(&conn, "2026-12-31").unwrap();
        clear_change(&conn, "2026-12-31").unwrap();
        assert_eq!(
            show(&conn, "2026-12-28", 7),
            ["12-28=Pull[swap]", "12-29=Push[swap]", "12-31=Pull"]
        );
    }

    #[test]
    fn turning_the_plan_off_keeps_its_days() {
        let (mut conn, push, _) = planned();
        change(&conn, "2026-12-29", Some(push)).unwrap();
        let mut p = get(&conn).unwrap();
        p.starts_on = None;
        save(&mut conn, &p).unwrap();
        assert!(show(&conn, "2026-12-28", 14).is_empty());
        assert_eq!(get(&conn).unwrap(), p);
        assert_eq!(p.days.len(), 2);
    }

    #[test]
    fn deleting_a_routine_leaves_rest_days() {
        let (conn, push, pull) = planned();
        change(&conn, "2026-12-31", Some(push)).unwrap();
        change(&conn, "2026-12-01", Some(push)).unwrap();
        let usage = routines::usage(&conn, push, "2026-12-20").unwrap();
        assert_eq!(usage.weekdays, [1]);
        assert_eq!(usage.swap_dates, ["2026-12-31"]);
        routines::delete(&conn, push).unwrap();
        assert_eq!(show(&conn, "2026-12-28", 7), ["12-31=Pull"]);
        assert_eq!(get(&conn).unwrap().days.len(), 1);
        assert_eq!(get(&conn).unwrap().days[0].routine_id, pull);
    }

    #[test]
    fn a_failed_save_keeps_the_old_plan() {
        let (mut conn, push, _) = planned();
        let before = get(&conn).unwrap();
        for bad in [
            plan(Some("2027-02-30"), &[(1, push)]),
            plan(Some("tomorrow"), &[]),
            plan(None, &[(8, push)]),
            plan(None, &[(1, push), (1, push)]),
            plan(None, &[(1, 999)]),
        ] {
            assert!(save(&mut conn, &bad).is_err());
        }
        assert_eq!(get(&conn).unwrap(), before);
    }

    #[test]
    fn rejects_bad_dates_and_counts() {
        let (conn, ..) = planned();
        for date in ["", "now", "2027-1-4", "2027-02-29", "2027-01-04T00:00"] {
            assert!(dates(&conn, date, 1).is_err(), "{date}");
            assert!(change(&conn, date, None).is_err(), "{date}");
        }
        assert!(dates(&conn, "2027-01-04", 0).is_err());
        assert!(dates(&conn, "2027-01-04", MAX_DATES + 1).is_err());
    }
}
