//! Steps for each hour and day. The step counter has its own store (`StepStore.kt`), because two
//! SQLite libraries must not write to one file; [`take`] copies what changed there.

use rusqlite::{Connection, params};

use super::in_range;
use super::plan::check_date;
use crate::error::{AppError, AppResult};
use crate::models::{CountedHour, StepDay};

pub const MAX_DAY: i64 = 200_000;

/// Take over hours from the counter. It reports the whole count of an hour each time, so taking
/// the same report twice changes nothing.
pub fn take(conn: &mut Connection, hours: &[CountedHour]) -> AppResult<()> {
    let tx = conn.transaction()?;
    for h in hours {
        check_date(&tx, &h.day)?;
        in_range("Hour", h.hour, 0, 23)?;
        in_range("Steps", h.steps, 0, 1_000_000)?;
        tx.execute(
            "INSERT INTO step_hours (day, hour, steps) VALUES (?1, ?2, ?3)
             ON CONFLICT (day, hour) DO UPDATE SET steps = max(steps, excluded.steps)",
            params![h.day, h.hour, h.steps],
        )?;
        if h.estimated {
            tx.execute(
                "INSERT INTO step_days (day, estimated) VALUES (?1, 1)
                 ON CONFLICT (day) DO UPDATE SET estimated = 1",
                [&h.day],
            )?;
        }
    }
    tx.commit()?;
    Ok(())
}

/// Days that have steps or a remark, oldest first, both ends included.
pub fn days(conn: &Connection, from: &str, to: &str) -> AppResult<Vec<StepDay>> {
    check_date(conn, from)?;
    check_date(conn, to)?;
    Ok(conn
        .prepare(
            "SELECT a.day, max(0, coalesce(h.steps, 0) + coalesce(d.correction, 0)),
               coalesce(d.estimated, 0), coalesce(d.correction, 0) <> 0
             FROM (SELECT day FROM step_hours UNION SELECT day FROM step_days) a
             LEFT JOIN (SELECT day, sum(steps) AS steps FROM step_hours GROUP BY day) h ON h.day = a.day
             LEFT JOIN step_days d ON d.day = a.day
             WHERE a.day BETWEEN ?1 AND ?2 ORDER BY a.day",
        )?
        .query_map([from, to], |r| {
            Ok(StepDay {
                date: r.get(0)?,
                steps: r.get(1)?,
                estimated: r.get(2)?,
                corrected: r.get(3)?,
            })
        })?
        .collect::<Result<_, _>>()?)
}

/// The counted steps of each hour of a day, without its correction.
pub fn hours(conn: &Connection, day: &str) -> AppResult<Vec<i64>> {
    let mut hours = vec![0; 24];
    let mut statement = conn.prepare("SELECT hour, steps FROM step_hours WHERE day = ?1")?;
    let mut rows = statement.query([day])?;
    while let Some(row) = rows.next()? {
        let hour: u16 = row.get(0)?;
        if let Some(slot) = hours.get_mut(usize::from(hour)) {
            *slot = row.get(1)?;
        }
    }
    Ok(hours)
}

pub fn correction(conn: &Connection, day: &str) -> AppResult<i64> {
    Ok(conn.query_row(
        "SELECT coalesce((SELECT correction FROM step_days WHERE day = ?1), 0)",
        [day],
        |r| r.get(0),
    )?)
}

/// Set the total of a day; `None` goes back to what was counted. Steps counted later that day
/// are added to it.
pub fn correct(conn: &Connection, day: &str, steps: Option<i64>, today: &str) -> AppResult<()> {
    check_date(conn, day)?;
    if day > today {
        return Err(AppError::Rejected("This day is in the future.".into()));
    }
    let correction = match steps {
        Some(steps) => {
            in_range("Steps", steps, 0, MAX_DAY)?;
            steps - hours(conn, day)?.iter().sum::<i64>()
        }
        None => 0,
    };
    conn.execute(
        "INSERT INTO step_days (day, correction) VALUES (?1, ?2)
         ON CONFLICT (day) DO UPDATE SET correction = excluded.correction",
        params![day, correction],
    )?;
    conn.execute(
        "DELETE FROM step_days WHERE day = ?1 AND correction = 0 AND estimated = 0",
        [day],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::testing::{db, rejected};

    fn hour(day: &str, hour: i64, steps: i64) -> CountedHour {
        CountedHour {
            day: day.into(),
            hour,
            steps,
            estimated: false,
        }
    }

    fn total(conn: &Connection, day: &str) -> i64 {
        days(conn, day, day).unwrap().first().map_or(0, |d| d.steps)
    }

    #[test]
    fn the_same_report_counts_once() {
        let mut conn = db();
        let report = [hour("2027-01-04", 8, 900), hour("2027-01-04", 9, 100)];
        take(&mut conn, &report).unwrap();
        take(&mut conn, &report).unwrap();
        assert_eq!(total(&conn, "2027-01-04"), 1000);
        // The hour went on; an older report changes nothing.
        take(&mut conn, &[hour("2027-01-04", 9, 250)]).unwrap();
        take(&mut conn, &report).unwrap();
        assert_eq!(total(&conn, "2027-01-04"), 1150);
        let counted = hours(&conn, "2027-01-04").unwrap();
        assert_eq!((counted[8], counted[9], counted.len()), (900, 250, 24));
    }

    #[test]
    fn a_bad_report_changes_nothing() {
        let mut conn = db();
        for bad in [
            hour("2027-02-30", 1, 5),
            hour("2027-01-04", 24, 5),
            hour("2027-01-04", 1, -5),
        ] {
            assert!(take(&mut conn, &[hour("2027-01-04", 1, 5), bad]).is_err());
        }
        assert_eq!(total(&conn, "2027-01-04"), 0);
    }

    #[test]
    fn a_corrected_day_goes_on_counting() {
        let mut conn = db();
        let day = "2027-01-04";
        take(&mut conn, &[hour(day, 8, 3000)]).unwrap();
        correct(&conn, day, Some(1000), day).unwrap();
        assert_eq!(total(&conn, day), 1000);
        take(&mut conn, &[hour(day, 9, 500)]).unwrap();
        assert_eq!(total(&conn, day), 1500);
        assert!(days(&conn, day, day).unwrap()[0].corrected);
        correct(&conn, day, None, day).unwrap();
        assert_eq!(total(&conn, day), 3500);
        assert_eq!(correction(&conn, day).unwrap(), 0);
        // A day without a counter can be entered by hand.
        correct(&conn, "2027-01-03", Some(7000), day).unwrap();
        assert_eq!(total(&conn, "2027-01-03"), 7000);
        rejected(correct(&conn, "2027-01-05", Some(1), day));
        rejected(correct(&conn, day, Some(MAX_DAY + 1), day));
    }

    #[test]
    fn estimated_days_stay_marked() {
        let mut conn = db();
        let day = "2027-01-04";
        let mut missed = hour(day, 8, 3000);
        missed.estimated = true;
        take(&mut conn, &[missed]).unwrap();
        take(&mut conn, &[hour(day, 9, 10)]).unwrap();
        correct(&conn, day, Some(5), day).unwrap();
        correct(&conn, day, None, day).unwrap();
        assert!(days(&conn, day, day).unwrap()[0].estimated);
    }
}
