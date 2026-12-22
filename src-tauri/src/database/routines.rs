//! Routines: saved workouts with planned sets, reps, rest and supersets.

use rusqlite::{Connection, OptionalExtension, Transaction, params};

use super::{check_order, check_text};
use crate::error::{AppError, AppResult};
use crate::models::{
    ExerciseType, Routine, RoutineExercise, RoutineInput, RoutineSummary, RoutineUsage,
};

const MAX_NAME: usize = 120;
const MAX_EXERCISES: usize = 100;

/// Category colour of the first exercise that has one, for the routine `r`.
pub const COLOUR_SQL: &str = "(SELECT c.colour FROM routine_exercises re
    JOIN exercises e ON e.id = re.exercise_id
    JOIN exercise_categories c ON c.id = e.category_id
    WHERE re.routine_id = r.id ORDER BY re.position LIMIT 1)";

pub fn list(conn: &Connection) -> AppResult<Vec<RoutineSummary>> {
    Ok(conn
        .prepare(&format!(
            "SELECT r.id, r.name, count(x.id), coalesce(sum(x.planned_sets), 0), {COLOUR_SQL}
             FROM routines r LEFT JOIN routine_exercises x ON x.routine_id = r.id
             GROUP BY r.id ORDER BY r.position, r.id"
        ))?
        .query_map([], |r| {
            Ok(RoutineSummary {
                id: r.get(0)?,
                name: r.get(1)?,
                exercise_count: r.get(2)?,
                set_count: r.get(3)?,
                colour: r.get(4)?,
            })
        })?
        .collect::<Result<_, _>>()?)
}

fn gone() -> AppError {
    AppError::Rejected("This routine no longer exists.".into())
}

pub fn get(conn: &Connection, id: i64) -> AppResult<Routine> {
    let (name, notes) = conn
        .query_row(
            "SELECT name, notes FROM routines WHERE id = ?1",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?
        .ok_or_else(gone)?;
    let exercises = conn
        .prepare(
            "SELECT exercise_id, superset_group, planned_sets, planned_reps, rest_seconds, notes
             FROM routine_exercises WHERE routine_id = ?1 ORDER BY position, id",
        )?
        .query_map([id], |r| {
            Ok(RoutineExercise {
                exercise_id: r.get(0)?,
                superset_group: r.get(1)?,
                planned_sets: r.get(2)?,
                planned_reps: r.get(3)?,
                rest_seconds: r.get(4)?,
                notes: r.get(5)?,
            })
        })?
        .collect::<Result<_, _>>()?;
    Ok(Routine {
        id,
        name,
        notes,
        exercises,
    })
}

/// Number the supersets from 1. Only neighbours form a superset, one exercise alone is
/// none, and all exercises of a superset get the rest of its last one.
fn normalise_supersets(items: &mut [RoutineExercise]) {
    let mut next = 1;
    for run in items
        .chunk_by_mut(|a, b| a.superset_group.is_some() && a.superset_group == b.superset_group)
    {
        let rest = run.last().and_then(|e| e.rest_seconds);
        let group = (run.len() > 1).then_some(next);
        if group.is_some() {
            next += 1;
        }
        for e in run {
            e.superset_group = group;
            e.rest_seconds = rest;
        }
    }
}

fn in_range(what: &str, value: i64, min: i64, max: i64) -> AppResult<()> {
    if (min..=max).contains(&value) {
        Ok(())
    } else {
        Err(AppError::Rejected(format!(
            "{what} must be from {min} to {max}."
        )))
    }
}

fn write_exercises(
    tx: &Transaction<'_>,
    id: i64,
    mut items: Vec<RoutineExercise>,
) -> AppResult<()> {
    if items.is_empty() {
        return Err(AppError::Rejected("Add at least one exercise.".into()));
    }
    if items.len() > MAX_EXERCISES {
        return Err(AppError::Rejected(format!(
            "A routine can have at most {MAX_EXERCISES} exercises."
        )));
    }
    normalise_supersets(&mut items);
    tx.execute("DELETE FROM routine_exercises WHERE routine_id = ?1", [id])?;
    let mut insert = tx.prepare(
        "INSERT INTO routine_exercises (routine_id, exercise_id, position, superset_group,
           planned_sets, planned_reps, rest_seconds, notes) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
    )?;
    for (position, e) in (0_i64..).zip(&items) {
        let kind: ExerciseType = tx
            .query_row(
                "SELECT exercise_type FROM exercises WHERE id = ?1",
                [e.exercise_id],
                |r| r.get(0),
            )
            .optional()?
            .ok_or_else(|| {
                AppError::Rejected("An exercise in this routine no longer exists.".into())
            })?;
        in_range("Sets", e.planned_sets, 1, 50)?;
        let reps = if kind.has_reps() {
            let reps = e.planned_reps.unwrap_or(0);
            in_range("Reps", reps, 1, 999)?;
            Some(reps)
        } else {
            None
        };
        if let Some(rest) = e.rest_seconds {
            in_range("Rest in seconds", rest, 0, 3600)?;
        }
        insert.execute(params![
            id,
            e.exercise_id,
            position,
            e.superset_group,
            e.planned_sets,
            reps,
            e.rest_seconds,
            check_text("Notes", &e.notes, 0, 1000)?
        ])?;
    }
    Ok(())
}

fn insert(tx: &Transaction<'_>, name: &str, notes: &str) -> AppResult<i64> {
    tx.execute(
        "INSERT INTO routines (name, notes, position)
         VALUES (?1, ?2, (SELECT coalesce(max(position), 0) + 1 FROM routines))",
        [name, notes],
    )?;
    Ok(tx.last_insert_rowid())
}

/// Create a routine, or replace the one with this id. Returns its id.
pub fn save(conn: &mut Connection, id: Option<i64>, input: RoutineInput) -> AppResult<i64> {
    let name = check_text("Name", &input.name, 1, MAX_NAME)?;
    let notes = check_text("Notes", &input.notes, 0, 5000)?;
    let tx = conn.transaction()?;
    let id = match id {
        None => insert(&tx, &name, &notes)?,
        Some(id) => {
            let changed = tx.execute(
                "UPDATE routines SET name = ?2, notes = ?3 WHERE id = ?1",
                params![id, name, notes],
            )?;
            if changed == 0 {
                return Err(gone());
            }
            id
        }
    };
    write_exercises(&tx, id, input.exercises)?;
    tx.commit()?;
    Ok(id)
}

pub fn duplicate(conn: &mut Connection, id: i64) -> AppResult<i64> {
    const SUFFIX: &str = " (copy)";
    let tx = conn.transaction()?;
    let source = get(&tx, id)?;
    let base: String = source.name.chars().take(MAX_NAME - SUFFIX.len()).collect();
    let copy = insert(&tx, &format!("{base}{SUFFIX}"), &source.notes)?;
    // Copied in SQL so a routine whose exercises were all deleted can be copied too.
    tx.execute(
        "INSERT INTO routine_exercises (routine_id, exercise_id, position, superset_group,
           planned_sets, planned_reps, rest_seconds, notes)
         SELECT ?2, exercise_id, position, superset_group, planned_sets, planned_reps,
           rest_seconds, notes FROM routine_exercises WHERE routine_id = ?1",
        [id, copy],
    )?;
    tx.commit()?;
    Ok(copy)
}

pub fn usage(conn: &Connection, id: i64, today: &str) -> AppResult<RoutineUsage> {
    Ok(RoutineUsage {
        weekdays: conn
            .prepare("SELECT weekday FROM weekly_plan_days WHERE routine_id = ?1 ORDER BY weekday")?
            .query_map([id], |r| r.get(0))?
            .collect::<Result<_, _>>()?,
        swap_dates: conn
            .prepare(
                "SELECT plan_date FROM weekly_plan_changes
                 WHERE routine_id = ?1 AND plan_date >= ?2 ORDER BY plan_date",
            )?
            .query_map(params![id, today], |r| r.get(0))?
            .collect::<Result<_, _>>()?,
    })
}

/// Its weekdays become rest days and swaps to it are undone. Workouts keep their name.
pub fn delete(conn: &Connection, id: i64) -> AppResult<()> {
    conn.execute("DELETE FROM routines WHERE id = ?1", [id])?;
    Ok(())
}

pub fn reorder(conn: &mut Connection, ids: &[i64]) -> AppResult<()> {
    let tx = conn.transaction()?;
    check_order(&tx, "SELECT id FROM routines", ids)?;
    for (position, id) in (1_i64..).zip(ids) {
        tx.execute(
            "UPDATE routines SET position = ?2 WHERE id = ?1",
            [*id, position],
        )?;
    }
    tx.commit()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::testing::{db, item, rejected, routine};

    /// Built-in exercises: 1 Barbell Squat (weight and reps), 11 Plank (time).
    const PLANK: i64 = 11;

    fn input(name: &str, exercises: Vec<RoutineExercise>) -> RoutineInput {
        RoutineInput {
            name: name.into(),
            notes: String::new(),
            exercises,
        }
    }

    #[test]
    fn create_edit_list_delete() {
        let mut conn = db();
        let id = routine(&mut conn, " Push ", vec![item(2), item(1)]);
        let plank = RoutineExercise {
            planned_reps: Some(5),
            planned_sets: 2,
            ..item(PLANK)
        };
        save(&mut conn, Some(id), input("Push A", vec![item(1), plank])).unwrap();
        let r = get(&conn, id).unwrap();
        assert_eq!(r.name, "Push A");
        assert_eq!(r.exercises.len(), 2);
        assert_eq!(r.exercises[1].planned_reps, None, "a plank has no reps");

        let summary = list(&conn).unwrap().remove(0);
        assert_eq!((summary.exercise_count, summary.set_count), (2, 5));
        assert_eq!(summary.colour.as_deref(), Some("#22c55e"), "squat: legs");
        delete(&conn, id).unwrap();
        assert!(list(&conn).unwrap().is_empty());
        assert!(
            rejected(save(&mut conn, Some(id), input("X", vec![item(1)]))).contains("no longer")
        );
    }

    #[test]
    fn a_failed_save_changes_nothing() {
        let mut conn = db();
        let id = routine(&mut conn, "Push", vec![item(1), item(2)]);
        let before = get(&conn, id).unwrap();
        let bad = |change: fn(&mut RoutineExercise)| {
            let mut e = item(3);
            change(&mut e);
            vec![item(1), e]
        };
        for exercises in [
            vec![],
            bad(|e| e.exercise_id = 9999),
            bad(|e| e.planned_sets = 0),
            bad(|e| e.planned_sets = 51),
            bad(|e| e.planned_reps = None),
            bad(|e| e.planned_reps = Some(1000)),
            bad(|e| e.rest_seconds = Some(3601)),
            vec![item(1); MAX_EXERCISES + 1],
        ] {
            rejected(save(
                &mut conn,
                Some(id),
                input("Changed", exercises.clone()),
            ));
            rejected(save(&mut conn, None, input("New", exercises)));
        }
        rejected(save(&mut conn, Some(id), input(" ", vec![item(1)])));
        assert_eq!(get(&conn, id).unwrap(), before);
        assert_eq!(list(&conn).unwrap().len(), 1);
    }

    #[test]
    fn supersets_are_neighbours_with_one_rest() {
        let mut conn = db();
        let e = |id, group, rest| RoutineExercise {
            superset_group: group,
            rest_seconds: rest,
            ..item(id)
        };
        let id = routine(
            &mut conn,
            "Push",
            vec![
                e(1, Some(7), Some(30)),
                e(2, Some(7), Some(90)),
                e(3, None, Some(60)),
                e(4, Some(7), None),
                e(5, Some(3), Some(10)),
                e(6, Some(3), None),
            ],
        );
        let saved: Vec<_> = get(&conn, id)
            .unwrap()
            .exercises
            .iter()
            .map(|e| (e.superset_group, e.rest_seconds))
            .collect();
        assert_eq!(
            saved,
            [
                (Some(1), Some(90)),
                (Some(1), Some(90)),
                (None, Some(60)),
                (None, None),
                (Some(2), None),
                (Some(2), None),
            ]
        );
    }

    #[test]
    fn duplicate_copies_exercises_and_keeps_the_name_short_enough() {
        let mut conn = db();
        let id = routine(&mut conn, &"é".repeat(120), vec![item(1), item(2)]);
        let copy = duplicate(&mut conn, id).unwrap();
        let (a, b) = (get(&conn, id).unwrap(), get(&conn, copy).unwrap());
        assert_eq!(a.exercises, b.exercises);
        assert_eq!(b.name.chars().count(), 120);
        assert!(b.name.ends_with(" (copy)"));
        assert!(duplicate(&mut conn, 999).is_err());
    }

    #[test]
    fn reorder_needs_every_routine_once() {
        let mut conn = db();
        let a = routine(&mut conn, "A", vec![item(1)]);
        let b = routine(&mut conn, "B", vec![item(1)]);
        reorder(&mut conn, &[b, a]).unwrap();
        let names: Vec<_> = list(&conn).unwrap().into_iter().map(|r| r.name).collect();
        assert_eq!(names, ["B", "A"]);
        for ids in [vec![a], vec![a, a], vec![a, b, 99]] {
            assert!(reorder(&mut conn, &ids).is_err());
        }
    }
}
