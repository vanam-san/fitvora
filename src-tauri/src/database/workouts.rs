//! Workouts: starting, logging, the workout clock, finishing, and reusing earlier ones.
//! `now` is always Unix milliseconds, passed in so the clock can be tested.

use rusqlite::{Connection, OptionalExtension, Transaction, params};

use super::plan::check_date;
use super::{check_text, in_range, normalise_supersets, routines};
use crate::error::{AppError, AppResult};
use crate::models::{
    ExerciseType, HistoryFilter, HistoryPage, LastPerformance, Workout, WorkoutExercise,
    WorkoutInput, WorkoutRecord, WorkoutSet, WorkoutSummary,
};

const MAX_EXERCISES: usize = 100;
const MAX_SETS: usize = 100;
const RECENT: i64 = 5;

/// Category colour of the first exercise that has one, for the workout `w`.
const COLOUR_SQL: &str = "(SELECT c.colour FROM workout_exercises cx
    JOIN exercises e ON e.id = cx.exercise_id
    JOIN exercise_categories c ON c.id = e.category_id
    WHERE cx.workout_id = w.id ORDER BY cx.position LIMIT 1)";

fn rejected(message: &str) -> AppError {
    AppError::Rejected(message.into())
}

fn gone() -> AppError {
    rejected("This workout no longer exists.")
}

fn status(conn: &Connection, id: i64) -> AppResult<String> {
    conn.query_row("SELECT status FROM workouts WHERE id = ?1", [id], |r| {
        r.get(0)
    })
    .optional()?
    .ok_or_else(gone)
}

fn read_set(r: &rusqlite::Row<'_>) -> rusqlite::Result<WorkoutSet> {
    Ok(WorkoutSet {
        weight_kg: r.get(0)?,
        reps: r.get(1)?,
        distance_m: r.get(2)?,
        duration_seconds: r.get(3)?,
        done: r.get(4)?,
        notes: r.get(5)?,
    })
}

const SET_COLUMNS: &str = "s.weight_kg, s.reps, s.distance_m, s.duration_seconds, s.done, s.notes";

pub fn get(conn: &Connection, id: i64) -> AppResult<Workout> {
    let mut workout = conn
        .query_row(
            "SELECT id, name, routine_id, workout_date, status, notes, started_at_ms,
               completed_at_ms, elapsed_ms, resumed_at_ms, rest_ends_at_ms
             FROM workouts WHERE id = ?1",
            [id],
            |r| {
                Ok(Workout {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    routine_id: r.get(2)?,
                    date: r.get(3)?,
                    status: r.get(4)?,
                    notes: r.get(5)?,
                    started_at_ms: r.get(6)?,
                    completed_at_ms: r.get(7)?,
                    elapsed_ms: r.get(8)?,
                    resumed_at_ms: r.get(9)?,
                    rest_ends_at_ms: r.get(10)?,
                    exercises: Vec::new(),
                })
            },
        )
        .optional()?
        .ok_or_else(gone)?;
    workout.exercises = conn
        .prepare(
            "SELECT id, exercise_id, exercise_name, exercise_type, superset_group, rest_seconds, notes
             FROM workout_exercises WHERE workout_id = ?1 ORDER BY position, id",
        )?
        .query_map([id], |r| {
            Ok(WorkoutExercise {
                id: r.get(0)?,
                exercise_id: r.get(1)?,
                name: r.get(2)?,
                exercise_type: r.get(3)?,
                superset_group: r.get(4)?,
                rest_seconds: r.get(5)?,
                notes: r.get(6)?,
                sets: Vec::new(),
            })
        })?
        .collect::<Result<_, _>>()?;
    let mut sets = conn.prepare(&format!(
        "SELECT {SET_COLUMNS} FROM workout_sets s
         WHERE s.workout_exercise_id = ?1 ORDER BY s.position, s.id"
    ))?;
    for exercise in &mut workout.exercises {
        exercise.sets = sets
            .query_map([exercise.id], read_set)?
            .collect::<Result<_, _>>()?;
    }
    Ok(workout)
}

/// The workout being done or paused.
pub fn current(conn: &Connection) -> AppResult<Option<Workout>> {
    conn.query_row(
        "SELECT id FROM workouts WHERE status IN ('active', 'paused')",
        [],
        |r| r.get(0),
    )
    .optional()?
    .map(|id| get(conn, id))
    .transpose()
}

/// Columns of a [`WorkoutSummary`] for the workout `w`.
fn summary_columns() -> String {
    format!(
        "w.id, w.name, w.routine_id, w.workout_date, w.status, w.elapsed_ms,
         (SELECT count(*) FROM workout_exercises x WHERE x.workout_id = w.id),
         (SELECT count(*) FROM workout_exercises x
          JOIN workout_sets s ON s.workout_exercise_id = x.id
          WHERE x.workout_id = w.id AND (s.done = 1 OR w.status = 'planned')),
         {COLOUR_SQL}"
    )
}

fn read_summary(r: &rusqlite::Row<'_>) -> rusqlite::Result<WorkoutSummary> {
    Ok(WorkoutSummary {
        id: r.get(0)?,
        name: r.get(1)?,
        routine_id: r.get(2)?,
        date: r.get(3)?,
        status: r.get(4)?,
        elapsed_ms: r.get(5)?,
        exercise_count: r.get(6)?,
        set_count: r.get(7)?,
        colour: r.get(8)?,
    })
}

/// Planned workouts, everything finished today, and the last few finished ones.
pub fn overview(conn: &Connection, today: &str) -> AppResult<Vec<WorkoutSummary>> {
    check_date(conn, today)?;
    Ok(conn
        .prepare(&format!(
            "SELECT {} FROM workouts w
             WHERE w.status = 'planned' OR (w.status = 'completed' AND (w.workout_date = ?1
               OR w.id IN (SELECT id FROM workouts WHERE status = 'completed'
                           ORDER BY workout_date DESC, completed_at_ms DESC LIMIT ?2)))
             ORDER BY w.workout_date DESC, w.completed_at_ms DESC, w.id DESC",
            summary_columns()
        ))?
        .query_map(params![today, RECENT], read_summary)?
        .collect::<Result<_, _>>()?)
}

/// The workout `w` has exercise `?1` and an exercise now in category `?2`; NULL allows all.
const FILTER_SQL: &str = "(?1 IS NULL OR EXISTS (SELECT 1 FROM workout_exercises fx
      WHERE fx.workout_id = w.id AND fx.exercise_id = ?1))
    AND (?2 IS NULL OR EXISTS (SELECT 1 FROM workout_exercises fx
      JOIN exercises fe ON fe.id = fx.exercise_id
      WHERE fx.workout_id = w.id AND fe.category_id = ?2))";

/// Every workout from `from` to `to`, both included, in the order they were done.
pub fn history(
    conn: &Connection,
    from: &str,
    to: &str,
    filter: HistoryFilter,
) -> AppResult<Vec<WorkoutSummary>> {
    check_date(conn, from)?;
    check_date(conn, to)?;
    Ok(conn
        .prepare(&format!(
            "SELECT {} FROM workouts w
             WHERE w.workout_date BETWEEN ?3 AND ?4 AND {FILTER_SQL}
             ORDER BY w.workout_date, w.completed_at_ms IS NULL, w.completed_at_ms, w.id",
            summary_columns()
        ))?
        .query_map(
            params![filter.exercise_id, filter.category_id, from, to],
            read_summary,
        )?
        .collect::<Result<_, _>>()?)
}

/// Up to `limit` finished workouts, newest first, that come after the workout `before` in that
/// order. The first page also has the workouts that are not finished, earliest first.
pub fn history_page(
    conn: &Connection,
    before: Option<i64>,
    filter: HistoryFilter,
    limit: usize,
) -> AppResult<HistoryPage> {
    let open = if let Some(id) = before {
        status(conn, id)?;
        Vec::new()
    } else {
        conn.prepare(&format!(
            "SELECT {} FROM workouts w WHERE w.status <> 'completed' AND {FILTER_SQL}
             ORDER BY w.workout_date, w.id",
            summary_columns()
        ))?
        .query_map(
            params![filter.exercise_id, filter.category_id],
            read_summary,
        )?
        .collect::<Result<_, _>>()?
    };
    // One more than asked for tells whether there is a next page.
    let mut finished: Vec<WorkoutSummary> = conn
        .prepare(&format!(
            "SELECT {} FROM workouts w WHERE w.status = 'completed' AND {FILTER_SQL}
               AND (?3 IS NULL OR (w.workout_date, w.completed_at_ms, w.id) <
                 (SELECT workout_date, completed_at_ms, id FROM workouts WHERE id = ?3))
             ORDER BY w.workout_date DESC, w.completed_at_ms DESC, w.id DESC LIMIT ?4",
            summary_columns()
        ))?
        .query_map(
            params![
                filter.exercise_id,
                filter.category_id,
                before,
                limit as i64 + 1
            ],
            read_summary,
        )?
        .collect::<Result<_, _>>()?;
    let more = finished.len() > limit;
    finished.truncate(limit);
    Ok(HistoryPage {
        open,
        finished,
        more,
    })
}

/// The done sets of the newest finished workout that has each exercise.
pub fn last_performances(
    conn: &Connection,
    exercise_ids: &[i64],
) -> AppResult<Vec<LastPerformance>> {
    let mut newest = conn.prepare(
        "SELECT x.id, w.workout_date FROM workout_exercises x JOIN workouts w ON w.id = x.workout_id
         WHERE x.exercise_id = ?1 AND w.status = 'completed'
           AND EXISTS (SELECT 1 FROM workout_sets s WHERE s.workout_exercise_id = x.id AND s.done = 1)
         ORDER BY w.workout_date DESC, w.completed_at_ms DESC, x.position DESC LIMIT 1",
    )?;
    let mut sets = conn.prepare(&format!(
        "SELECT {SET_COLUMNS} FROM workout_sets s
         WHERE s.workout_exercise_id = ?1 AND s.done = 1 ORDER BY s.position, s.id"
    ))?;
    let mut found = Vec::new();
    for &exercise_id in exercise_ids {
        let row: Option<(i64, String)> = newest
            .query_row([exercise_id], |r| Ok((r.get(0)?, r.get(1)?)))
            .optional()?;
        if let Some((id, date)) = row {
            found.push(LastPerformance {
                exercise_id,
                date,
                sets: sets.query_map([id], read_set)?.collect::<Result<_, _>>()?,
            });
        }
    }
    Ok(found)
}

fn check_none_in_progress(conn: &Connection) -> AppResult<()> {
    let busy: bool = conn.query_row(
        "SELECT EXISTS (SELECT 1 FROM workouts WHERE status IN ('active', 'paused'))",
        [],
        |r| r.get(0),
    )?;
    if busy {
        Err(rejected("Finish the workout in progress first."))
    } else {
        Ok(())
    }
}

/// Start an empty workout or one from a routine. Reps come from the routine; weights,
/// distances and times from the last time each exercise was done.
pub fn start(
    conn: &mut Connection,
    routine_id: Option<i64>,
    date: &str,
    now: i64,
) -> AppResult<i64> {
    let tx = conn.transaction()?;
    check_date(&tx, date)?;
    check_none_in_progress(&tx)?;
    let routine = routine_id.map(|id| routines::get(&tx, id)).transpose()?;
    let (name, notes) = routine
        .as_ref()
        .map_or(("Workout", ""), |r| (r.name.as_str(), r.notes.as_str()));
    tx.execute(
        "INSERT INTO workouts (name, routine_id, workout_date, status, notes, started_at_ms, resumed_at_ms)
         VALUES (?1, ?2, ?3, 'active', ?4, ?5, ?5)",
        params![name, routine_id, date, notes, now],
    )?;
    let id = tx.last_insert_rowid();
    for (position, e) in (0_i64..).zip(routine.iter().flat_map(|r| &r.exercises)) {
        let (row, _) = insert_exercise(&tx, id, position, e.exercise_id)?;
        tx.execute(
            "UPDATE workout_exercises SET superset_group = ?2, rest_seconds = ?3, notes = ?4 WHERE id = ?1",
            params![row, e.superset_group, e.rest_seconds, e.notes],
        )?;
        let last = last_performances(&tx, &[e.exercise_id])?.pop();
        let last = last.map(|l| l.sets).unwrap_or_default();
        let sets: Vec<WorkoutSet> = (0..e.planned_sets as usize)
            .map(|i| {
                let before = last.get(i).or(last.last());
                WorkoutSet {
                    weight_kg: before.and_then(|s| s.weight_kg),
                    reps: e.planned_reps,
                    distance_m: before.and_then(|s| s.distance_m),
                    duration_seconds: before.and_then(|s| s.duration_seconds),
                    done: false,
                    notes: String::new(),
                }
            })
            .collect();
        insert_sets(&tx, row, &sets)?;
    }
    tx.commit()?;
    Ok(id)
}

/// Start a planned workout; it moves to today.
pub fn start_planned(conn: &mut Connection, id: i64, date: &str, now: i64) -> AppResult<()> {
    let tx = conn.transaction()?;
    check_date(&tx, date)?;
    check_none_in_progress(&tx)?;
    if status(&tx, id)? != "planned" {
        return Err(rejected("This workout was already started."));
    }
    tx.execute(
        "UPDATE workouts SET status = 'active', workout_date = ?2, started_at_ms = ?3,
           resumed_at_ms = ?3 WHERE id = ?1",
        params![id, date, now],
    )?;
    tx.commit()?;
    Ok(())
}

/// Add a library exercise with its current name and type.
fn insert_exercise(
    tx: &Transaction<'_>,
    workout_id: i64,
    position: i64,
    exercise_id: i64,
) -> AppResult<(i64, ExerciseType)> {
    let (name, kind): (String, ExerciseType) = tx
        .query_row(
            "SELECT name, exercise_type FROM exercises WHERE id = ?1",
            [exercise_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?
        .ok_or_else(|| rejected("An exercise in this workout no longer exists."))?;
    tx.execute(
        "INSERT INTO workout_exercises (workout_id, exercise_id, exercise_name, exercise_type, position)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![workout_id, exercise_id, name, kind.as_str(), position],
    )?;
    Ok((tx.last_insert_rowid(), kind))
}

fn insert_sets(tx: &Transaction<'_>, exercise: i64, sets: &[WorkoutSet]) -> AppResult<()> {
    let mut insert = tx.prepare(
        "INSERT INTO workout_sets (workout_exercise_id, position, weight_kg, reps, distance_m,
           duration_seconds, done, notes) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
    )?;
    for (position, s) in (0_i64..).zip(sets) {
        insert.execute(params![
            exercise,
            position,
            s.weight_kg,
            s.reps,
            s.distance_m,
            s.duration_seconds,
            s.done,
            s.notes
        ])?;
    }
    Ok(())
}

/// Keep only the fields the type has and check their ranges. A set without a result cannot
/// be done.
fn check_set(kind: ExerciseType, set: &WorkoutSet) -> AppResult<WorkoutSet> {
    let weighted = kind == ExerciseType::WeightReps;
    let distance = kind == ExerciseType::DistanceTime;
    let set = WorkoutSet {
        weight_kg: set.weight_kg.filter(|_| weighted),
        reps: set.reps.filter(|_| kind.has_reps()),
        distance_m: set.distance_m.filter(|_| distance),
        duration_seconds: set.duration_seconds.filter(|_| !kind.has_reps()),
        done: set.done,
        notes: check_text("Notes", &set.notes, 0, 1000)?,
    };
    if set.weight_kg.is_some_and(|v| !(0.0..=2000.0).contains(&v)) {
        return Err(rejected("The weight is too high."));
    }
    if set
        .distance_m
        .is_some_and(|v| !(0.0..=1_000_000.0).contains(&v))
    {
        return Err(rejected("The distance is too long."));
    }
    in_range("Reps", set.reps.unwrap_or(0), 0, 9999)?;
    in_range(
        "Time in seconds",
        set.duration_seconds.unwrap_or(0),
        0,
        604_800,
    )?;
    let has_result = set.reps.is_some_and(|v| v > 0)
        || set.distance_m.is_some_and(|v| v > 0.0)
        || set.duration_seconds.is_some_and(|v| v > 0);
    Ok(WorkoutSet {
        done: set.done && has_result,
        ..set
    })
}

/// Replace what the user can edit. Exercises already in the workout keep the name and type they
/// were logged with, also after the exercise was deleted. Returns the exercises' ids in order.
pub fn save(conn: &mut Connection, id: i64, input: &WorkoutInput) -> AppResult<Vec<i64>> {
    let name = check_text("Name", &input.name, 1, 120)?;
    let notes = check_text("Notes", &input.notes, 0, 5000)?;
    if input.exercises.len() > MAX_EXERCISES {
        return Err(AppError::Rejected(format!(
            "A workout can have at most {MAX_EXERCISES} exercises."
        )));
    }
    let tx = conn.transaction()?;
    let changed = tx.execute(
        "UPDATE workouts SET name = ?2, notes = ?3 WHERE id = ?1",
        params![id, name, notes],
    )?;
    if changed == 0 {
        return Err(gone());
    }
    let mut links: Vec<_> = input
        .exercises
        .iter()
        .map(|e| (e.superset_group, e.rest_seconds))
        .collect();
    normalise_supersets(&mut links);

    let mut ids = Vec::with_capacity(input.exercises.len());
    for ((position, e), (group, rest)) in (0_i64..).zip(&input.exercises).zip(links) {
        if e.sets.len() > MAX_SETS {
            return Err(AppError::Rejected(format!(
                "An exercise can have at most {MAX_SETS} sets."
            )));
        }
        if let Some(rest) = rest {
            in_range("Rest in seconds", rest, 0, 3600)?;
        }
        let (row, kind) = match (e.id, e.exercise_id) {
            (Some(row), _) => {
                if ids.contains(&row) {
                    return Err(AppError::Invalid("an exercise is listed twice".into()));
                }
                let kind = tx
                    .query_row(
                        "SELECT exercise_type FROM workout_exercises WHERE id = ?1 AND workout_id = ?2",
                        [row, id],
                        |r| r.get(0),
                    )
                    .optional()?
                    .ok_or_else(|| {
                        AppError::Invalid("the exercise is not part of this workout".into())
                    })?;
                (row, kind)
            }
            (None, Some(exercise_id)) => insert_exercise(&tx, id, position, exercise_id)?,
            (None, None) => return Err(AppError::Invalid("an exercise has no id".into())),
        };
        tx.execute(
            "UPDATE workout_exercises SET position = ?2, superset_group = ?3, rest_seconds = ?4,
               notes = ?5 WHERE id = ?1",
            params![
                row,
                position,
                group,
                rest,
                check_text("Notes", &e.notes, 0, 1000)?
            ],
        )?;
        let sets = e
            .sets
            .iter()
            .map(|s| check_set(kind, s))
            .collect::<AppResult<Vec<_>>>()?;
        tx.execute(
            "DELETE FROM workout_sets WHERE workout_exercise_id = ?1",
            [row],
        )?;
        insert_sets(&tx, row, &sets)?;
        ids.push(row);
    }
    let stored: Vec<i64> = tx
        .prepare("SELECT id FROM workout_exercises WHERE workout_id = ?1")?
        .query_map([id], |r| r.get(0))?
        .collect::<Result<_, _>>()?;
    for row in stored.iter().filter(|row| !ids.contains(row)) {
        tx.execute("DELETE FROM workout_exercises WHERE id = ?1", [row])?;
    }
    tx.commit()?;
    Ok(ids)
}

/// Stop or continue the workout clock. Pausing also ends the rest.
pub fn set_paused(conn: &Connection, id: i64, paused: bool, now: i64) -> AppResult<()> {
    let sql = if paused {
        "UPDATE workouts SET status = 'paused', resumed_at_ms = NULL, rest_ends_at_ms = NULL,
           elapsed_ms = elapsed_ms + max(0, ?2 - resumed_at_ms) WHERE id = ?1 AND status = 'active'"
    } else {
        "UPDATE workouts SET status = 'active', resumed_at_ms = ?2 WHERE id = ?1 AND status = 'paused'"
    };
    if conn.execute(sql, [id, now])? == 0 {
        return Err(rejected("This workout is not in progress."));
    }
    Ok(())
}

/// Remember when the current rest ends; `None` when there is no rest.
pub fn set_rest(conn: &Connection, id: i64, ends_at: Option<i64>) -> AppResult<()> {
    conn.execute(
        "UPDATE workouts SET rest_ends_at_ms = ?2 WHERE id = ?1 AND status = 'active'",
        params![id, ends_at],
    )?;
    Ok(())
}

/// Complete a workout. Sets that are not done, and exercises left without sets, are removed.
pub fn finish(conn: &mut Connection, id: i64, now: i64) -> AppResult<()> {
    let tx = conn.transaction()?;
    if !matches!(status(&tx, id)?.as_str(), "active" | "paused") {
        return Err(rejected("This workout is not in progress."));
    }
    tx.execute(
        "DELETE FROM workout_sets WHERE done = 0 AND workout_exercise_id IN
           (SELECT id FROM workout_exercises WHERE workout_id = ?1)",
        [id],
    )?;
    tx.execute(
        "DELETE FROM workout_exercises WHERE workout_id = ?1
           AND NOT EXISTS (SELECT 1 FROM workout_sets s WHERE s.workout_exercise_id = workout_exercises.id)",
        [id],
    )?;
    let rows: Vec<(i64, Option<i64>, Option<i64>)> = tx
        .prepare(
            "SELECT id, superset_group, rest_seconds FROM workout_exercises
             WHERE workout_id = ?1 ORDER BY position, id",
        )?
        .query_map([id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
        .collect::<Result<_, _>>()?;
    if rows.is_empty() {
        return Err(rejected("Mark at least one set as done first."));
    }
    let mut links: Vec<_> = rows.iter().map(|r| (r.1, r.2)).collect();
    normalise_supersets(&mut links);
    for ((position, row), (group, rest)) in (0_i64..).zip(&rows).zip(links) {
        tx.execute(
            "UPDATE workout_exercises SET position = ?2, superset_group = ?3, rest_seconds = ?4 WHERE id = ?1",
            params![row.0, position, group, rest],
        )?;
    }
    tx.execute(
        "UPDATE workouts SET status = 'completed', completed_at_ms = ?2, rest_ends_at_ms = NULL,
           elapsed_ms = elapsed_ms + max(0, ?2 - coalesce(resumed_at_ms, ?2)), resumed_at_ms = NULL
         WHERE id = ?1",
        [id, now],
    )?;
    tx.commit()?;
    Ok(())
}

/// Plan the same workout again on `date`, with no set done. Returns the new id.
pub fn copy(conn: &mut Connection, id: i64, date: &str, today: &str) -> AppResult<i64> {
    let tx = conn.transaction()?;
    check_date(&tx, date)?;
    if date < today {
        return Err(rejected("Choose today or a later day."));
    }
    status(&tx, id)?;
    tx.execute(
        "INSERT INTO workouts (name, routine_id, workout_date, status, notes)
         SELECT name, routine_id, ?2, 'planned', notes FROM workouts WHERE id = ?1",
        params![id, date],
    )?;
    let copy = tx.last_insert_rowid();
    let rows: Vec<i64> = tx
        .prepare("SELECT id FROM workout_exercises WHERE workout_id = ?1 ORDER BY position, id")?
        .query_map([id], |r| r.get(0))?
        .collect::<Result<_, _>>()?;
    for row in rows {
        tx.execute(
            "INSERT INTO workout_exercises (workout_id, exercise_id, exercise_name, exercise_type,
               position, superset_group, rest_seconds, notes)
             SELECT ?2, exercise_id, exercise_name, exercise_type, position, superset_group,
               rest_seconds, notes FROM workout_exercises WHERE id = ?1",
            [row, copy],
        )?;
        tx.execute(
            "INSERT INTO workout_sets (workout_exercise_id, position, weight_kg, reps, distance_m,
               duration_seconds)
             SELECT ?2, position, weight_kg, reps, distance_m, duration_seconds
             FROM workout_sets WHERE workout_exercise_id = ?1",
            [row, tx.last_insert_rowid()],
        )?;
    }
    tx.commit()?;
    Ok(copy)
}

/// Move a workout to another day: planned ones to today or later, finished ones to today or
/// earlier.
pub fn move_to(conn: &Connection, id: i64, date: &str, today: &str) -> AppResult<()> {
    check_date(conn, date)?;
    match status(conn, id)?.as_str() {
        "planned" if date < today => return Err(rejected("Choose today or a later day.")),
        "completed" if date > today => return Err(rejected("Choose today or an earlier day.")),
        "planned" | "completed" => {}
        _ => return Err(rejected("Finish the workout before moving it.")),
    }
    conn.execute(
        "UPDATE workouts SET workout_date = ?2 WHERE id = ?1",
        params![id, date],
    )?;
    Ok(())
}

pub fn delete(conn: &Connection, id: i64) -> AppResult<()> {
    conn.execute("DELETE FROM workouts WHERE id = ?1", [id])?;
    Ok(())
}

/// Exercises whose best set beats every earlier workout: heaviest weight, most reps, longest
/// distance or longest time, by type. The first time an exercise is done sets no record.
pub fn records(conn: &Connection, id: i64) -> AppResult<Vec<WorkoutRecord>> {
    const VALUE: &str = "max(CASE x.exercise_type WHEN 'weight_reps' THEN s.weight_kg
        WHEN 'reps' THEN s.reps WHEN 'distance_time' THEN s.distance_m ELSE s.duration_seconds END)";
    Ok(conn
        .prepare(&format!(
            "WITH best AS (
               SELECT x.exercise_id, x.exercise_name, x.exercise_type, min(x.position) AS position,
                 w.workout_date, w.completed_at_ms, {VALUE} AS value
               FROM workouts w
               JOIN workout_exercises x ON x.workout_id = w.id
               JOIN workout_sets s ON s.workout_exercise_id = x.id AND s.done = 1
               WHERE w.id = ?1 AND w.status = 'completed' AND x.exercise_id IS NOT NULL
               GROUP BY x.exercise_id, x.exercise_type)
             SELECT b.exercise_name, b.exercise_type, b.value
             FROM best b
             WHERE b.value > (
               SELECT {VALUE} FROM workout_exercises x
               JOIN workouts w ON w.id = x.workout_id AND w.status = 'completed'
               JOIN workout_sets s ON s.workout_exercise_id = x.id AND s.done = 1
               WHERE x.exercise_id = b.exercise_id AND x.exercise_type = b.exercise_type
                 AND (w.workout_date, w.completed_at_ms) < (b.workout_date, b.completed_at_ms))
             ORDER BY b.position"
        ))?
        .query_map([id], |r| {
            Ok(WorkoutRecord {
                exercise_name: r.get(0)?,
                exercise_type: r.get(1)?,
                value: r.get(2)?,
            })
        })?
        .collect::<Result<_, _>>()?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::testing::{db, item, rejected, routine};
    use crate::models::{RoutineExercise, WorkoutExerciseInput};

    const DAY: &str = "2027-01-04";
    const MINUTE: i64 = 60_000;

    fn set(weight_kg: Option<f64>, reps: Option<i64>) -> WorkoutSet {
        WorkoutSet {
            weight_kg,
            reps,
            distance_m: None,
            duration_seconds: None,
            done: true,
            notes: String::new(),
        }
    }

    fn effort(distance_m: Option<f64>, duration_seconds: Option<i64>) -> WorkoutSet {
        WorkoutSet {
            distance_m,
            duration_seconds,
            ..set(None, None)
        }
    }

    fn added(exercise_id: i64, sets: Vec<WorkoutSet>) -> WorkoutExerciseInput {
        WorkoutExerciseInput {
            id: None,
            exercise_id: Some(exercise_id),
            superset_group: None,
            rest_seconds: None,
            notes: String::new(),
            sets,
        }
    }

    /// The workout as the screen would send it back.
    fn input(w: &Workout) -> WorkoutInput {
        WorkoutInput {
            name: w.name.clone(),
            notes: w.notes.clone(),
            exercises: w
                .exercises
                .iter()
                .map(|e| WorkoutExerciseInput {
                    id: Some(e.id),
                    exercise_id: e.exercise_id,
                    superset_group: e.superset_group,
                    rest_seconds: e.rest_seconds,
                    notes: e.notes.clone(),
                    sets: e.sets.clone(),
                })
                .collect(),
        }
    }

    fn with(exercises: Vec<WorkoutExerciseInput>) -> WorkoutInput {
        WorkoutInput {
            name: "Test".into(),
            notes: String::new(),
            exercises,
        }
    }

    /// Log and finish a workout in one go.
    fn log(conn: &mut Connection, date: &str, exercises: Vec<WorkoutExerciseInput>) -> i64 {
        let id = start(conn, None, date, 1).unwrap();
        save(conn, id, &with(exercises)).unwrap();
        finish(conn, id, 1 + MINUTE).unwrap();
        id
    }

    fn exercise_of(conn: &Connection, kind: &str) -> i64 {
        conn.query_row(
            "SELECT id FROM exercises WHERE exercise_type = ?1 ORDER BY id",
            [kind],
            |r| r.get(0),
        )
        .unwrap()
    }

    #[test]
    fn starts_a_routine_with_reps_planned_and_weights_from_last_time() {
        let mut conn = db();
        let bench = exercise_of(&conn, "weight_reps");
        log(
            &mut conn,
            "2027-01-01",
            vec![added(
                bench,
                vec![set(Some(60.0), Some(5)), set(Some(65.0), Some(4))],
            )],
        );
        let push = routine(
            &mut conn,
            "Push",
            vec![RoutineExercise {
                notes: "Slow".into(),
                rest_seconds: Some(120),
                ..item(bench)
            }],
        );
        let id = start(&mut conn, Some(push), DAY, 5).unwrap();
        let w = current(&conn).unwrap().unwrap();
        assert_eq!(
            (w.id, w.name.as_str(), w.status.as_str()),
            (id, "Push", "active")
        );
        let e = &w.exercises[0];
        assert_eq!((e.notes.as_str(), e.rest_seconds), ("Slow", Some(120)));
        let sets: Vec<_> = e
            .sets
            .iter()
            .map(|s| (s.weight_kg, s.reps, s.done))
            .collect();
        assert_eq!(
            sets,
            [
                (Some(60.0), Some(8), false),
                (Some(65.0), Some(8), false),
                (Some(65.0), Some(8), false)
            ]
        );
    }

    #[test]
    fn keeps_only_the_fields_of_each_type() {
        let mut conn = db();
        let all = WorkoutSet {
            weight_kg: Some(50.0),
            reps: Some(8),
            distance_m: Some(5000.0),
            duration_seconds: Some(1500),
            done: true,
            notes: " ok ".into(),
        };
        let kinds = ["weight_reps", "reps", "distance_time", "time"];
        let exercises = kinds
            .iter()
            .map(|k| added(exercise_of(&conn, k), vec![all.clone()]))
            .collect();
        let id = log(&mut conn, DAY, exercises);
        let sets: Vec<_> = get(&conn, id)
            .unwrap()
            .exercises
            .into_iter()
            .map(|mut e| e.sets.remove(0))
            .collect();
        let fields: Vec<_> = sets
            .iter()
            .map(|s| (s.weight_kg, s.reps, s.distance_m, s.duration_seconds))
            .collect();
        assert_eq!(
            fields,
            [
                (Some(50.0), Some(8), None, None),
                (None, Some(8), None, None),
                (None, None, Some(5000.0), Some(1500)),
                (None, None, None, Some(1500)),
            ]
        );
        assert!(sets.iter().all(|s| s.done && s.notes == "ok"));
    }

    #[test]
    fn a_set_without_a_result_is_not_done() {
        let mut conn = db();
        let id = start(&mut conn, None, DAY, 1).unwrap();
        let run = exercise_of(&conn, "distance_time");
        let sets = vec![
            effort(None, None),
            effort(Some(0.0), Some(0)),
            effort(None, Some(60)),
            effort(Some(100.0), None),
        ];
        let input = with(vec![
            added(run, sets),
            added(1, vec![set(Some(50.0), None), set(None, Some(5))]),
        ]);
        save(&mut conn, id, &input).unwrap();
        let done: Vec<Vec<bool>> = get(&conn, id)
            .unwrap()
            .exercises
            .iter()
            .map(|e| e.sets.iter().map(|s| s.done).collect())
            .collect();
        assert_eq!(done, [vec![false, false, true, true], vec![false, true]]);
    }

    #[test]
    fn saving_reorders_adds_and_removes_exercises() {
        let mut conn = db();
        let id = start(&mut conn, None, DAY, 1).unwrap();
        let first = with([1, 2, 4].map(|e| added(e, vec![set(None, Some(5))])).into());
        let ids = save(&mut conn, id, &first).unwrap();
        let mut next = input(&get(&conn, id).unwrap());
        next.exercises.remove(1);
        next.exercises.swap(0, 1);
        next.exercises.push(added(1, vec![]));
        for e in &mut next.exercises {
            e.superset_group = Some(7);
        }
        next.exercises[2].rest_seconds = Some(45);
        let saved = save(&mut conn, id, &next).unwrap();
        assert_eq!(saved[..2], [ids[2], ids[0]]);
        let w = get(&conn, id).unwrap();
        assert_eq!(w.exercises.iter().map(|e| e.id).collect::<Vec<_>>(), saved);
        assert!(
            w.exercises
                .iter()
                .all(|e| e.superset_group == Some(1) && e.rest_seconds == Some(45))
        );
    }

    #[test]
    fn a_deleted_exercise_keeps_its_name_and_type_when_edited() {
        let mut conn = db();
        let bench = exercise_of(&conn, "weight_reps");
        let id = log(
            &mut conn,
            DAY,
            vec![added(bench, vec![set(Some(60.0), Some(5))])],
        );
        let name = get(&conn, id).unwrap().exercises[0].name.clone();
        conn.execute("DELETE FROM exercises WHERE id = ?1", [bench])
            .unwrap();
        let mut next = input(&get(&conn, id).unwrap());
        assert_eq!(next.exercises[0].exercise_id, None);
        next.exercises[0].sets[0].reps = Some(6);
        save(&mut conn, id, &next).unwrap();
        let e = get(&conn, id).unwrap().exercises.remove(0);
        assert_eq!(e.name, name);
        assert_eq!(e.exercise_type, ExerciseType::WeightReps);
        assert_eq!((e.sets[0].weight_kg, e.sets[0].reps), (Some(60.0), Some(6)));
        // It can still be done again.
        let again = copy(&mut conn, id, DAY, DAY).unwrap();
        assert_eq!(get(&conn, again).unwrap().exercises[0].name, name);
    }

    #[test]
    fn a_failed_save_changes_nothing() {
        let mut conn = db();
        let other = log(&mut conn, DAY, vec![added(1, vec![set(None, Some(5))])]);
        let id = start(&mut conn, None, DAY, 1).unwrap();
        save(
            &mut conn,
            id,
            &with(vec![added(1, vec![set(Some(60.0), Some(5))])]),
        )
        .unwrap();
        let before = get(&conn, id).unwrap();
        let foreign = input(&get(&conn, other).unwrap()).exercises.remove(0);
        let own = input(&before).exercises.remove(0);
        for bad in [
            added(1, vec![set(Some(2000.5), Some(5))]),
            added(1, vec![set(Some(-1.0), Some(5))]),
            added(1, vec![set(Some(f64::NAN), Some(5))]),
            added(1, vec![set(None, Some(10_000))]),
            added(1, vec![set(None, Some(1)); MAX_SETS + 1]),
            added(9999, vec![]),
            foreign,
            own,
        ] {
            let mut next = input(&before);
            next.name = "Changed".into();
            next.exercises.push(bad);
            assert!(save(&mut conn, id, &next).is_err());
            assert_eq!(get(&conn, id).unwrap(), before);
        }
        assert_eq!(
            rejected(save(&mut conn, 999, &input(&before))),
            "This workout no longer exists."
        );
    }

    #[test]
    fn the_clock_leaves_out_pauses() {
        let mut conn = db();
        let id = start(&mut conn, None, DAY, 0).unwrap();
        save(
            &mut conn,
            id,
            &with(vec![added(1, vec![set(None, Some(5))])]),
        )
        .unwrap();
        set_rest(&conn, id, Some(90_000)).unwrap();
        assert_eq!(get(&conn, id).unwrap().rest_ends_at_ms, Some(90_000));
        set_paused(&conn, id, true, 10 * MINUTE).unwrap();
        let w = get(&conn, id).unwrap();
        assert_eq!((w.elapsed_ms, w.resumed_at_ms), (10 * MINUTE, None));
        assert_eq!(w.rest_ends_at_ms, None);
        rejected(set_paused(&conn, id, true, 11 * MINUTE));
        set_paused(&conn, id, false, 30 * MINUTE).unwrap();
        // The phone's clock was set back: no negative time.
        set_paused(&conn, id, true, 20 * MINUTE).unwrap();
        set_paused(&conn, id, false, 40 * MINUTE).unwrap();
        finish(&mut conn, id, 45 * MINUTE).unwrap();
        let w = get(&conn, id).unwrap();
        assert_eq!(
            (w.status.as_str(), w.elapsed_ms),
            ("completed", 15 * MINUTE)
        );
        rejected(finish(&mut conn, id, 46 * MINUTE));
    }

    #[test]
    fn a_paused_workout_can_be_finished() {
        let mut conn = db();
        let id = start(&mut conn, None, DAY, 0).unwrap();
        save(
            &mut conn,
            id,
            &with(vec![added(1, vec![set(None, Some(5))])]),
        )
        .unwrap();
        set_paused(&conn, id, true, MINUTE).unwrap();
        finish(&mut conn, id, 9 * MINUTE).unwrap();
        assert_eq!(get(&conn, id).unwrap().elapsed_ms, MINUTE);
    }

    #[test]
    fn only_one_workout_at_a_time() {
        let mut conn = db();
        let done = log(&mut conn, DAY, vec![added(1, vec![set(None, Some(5))])]);
        let planned = copy(&mut conn, done, "2027-01-09", DAY).unwrap();
        let id = start(&mut conn, None, DAY, 1).unwrap();
        set_paused(&conn, id, true, 2).unwrap();
        rejected(start(&mut conn, None, DAY, 3));
        rejected(start_planned(&mut conn, planned, DAY, 3));
        rejected(move_to(&conn, id, DAY, DAY));
        delete(&conn, id).unwrap();
        assert_eq!(current(&conn).unwrap(), None);
        start_planned(&mut conn, planned, "2027-01-05", 3).unwrap();
        let w = current(&conn).unwrap().unwrap();
        assert_eq!((w.id, w.date.as_str()), (planned, "2027-01-05"));
        assert!(!w.exercises[0].sets[0].done);
        rejected(start_planned(&mut conn, planned, DAY, 4));
    }

    #[test]
    fn finishing_removes_what_was_not_done() {
        let mut conn = db();
        let id = start(&mut conn, None, DAY, 1).unwrap();
        let open = WorkoutSet {
            done: false,
            ..set(None, Some(5))
        };
        let superset = |e: WorkoutExerciseInput| WorkoutExerciseInput {
            superset_group: Some(1),
            ..e
        };
        let mut all = vec![
            superset(added(1, vec![open.clone(), open.clone()])),
            superset(added(2, vec![set(None, Some(5)), open.clone()])),
        ];
        let undone = with(vec![added(1, vec![open])]);
        save(&mut conn, id, &undone).unwrap();
        rejected(finish(&mut conn, id, 2));
        assert_eq!(get(&conn, id).unwrap().exercises[0].sets.len(), 1);
        all[1].rest_seconds = Some(30);
        save(&mut conn, id, &with(all)).unwrap();
        finish(&mut conn, id, 2).unwrap();
        let w = get(&conn, id).unwrap();
        assert_eq!(w.exercises.len(), 1);
        assert_eq!(w.exercises[0].exercise_id, Some(2));
        assert_eq!(w.exercises[0].superset_group, None);
        assert_eq!(w.exercises[0].sets.len(), 1);
    }

    #[test]
    fn copies_and_moves_to_allowed_days() {
        let mut conn = db();
        let id = log(
            &mut conn,
            DAY,
            vec![added(1, vec![set(Some(60.0), Some(5))])],
        );
        rejected(copy(&mut conn, id, "2027-01-03", DAY));
        let planned = copy(&mut conn, id, "2027-01-08", DAY).unwrap();
        let s = &get(&conn, planned).unwrap().exercises[0].sets[0];
        assert_eq!((s.weight_kg, s.reps, s.done), (Some(60.0), Some(5), false));

        rejected(move_to(&conn, planned, "2027-01-03", DAY));
        rejected(move_to(&conn, id, "2027-01-05", DAY));
        assert!(move_to(&conn, id, "2027-02-30", DAY).is_err());
        move_to(&conn, planned, "2027-01-20", DAY).unwrap();
        move_to(&conn, id, "2027-01-02", DAY).unwrap();
        assert_eq!(get(&conn, planned).unwrap().date, "2027-01-20");
        assert_eq!(get(&conn, id).unwrap().date, "2027-01-02");
        rejected(copy(&mut conn, 999, DAY, DAY));
    }

    #[test]
    fn records_beat_earlier_workouts_only() {
        let mut conn = db();
        let bench = exercise_of(&conn, "weight_reps");
        let run = exercise_of(&conn, "distance_time");
        let both = |kg, m| {
            vec![
                added(bench, vec![set(Some(kg), Some(5))]),
                added(run, vec![effort(Some(m), Some(600))]),
            ]
        };
        let first = log(&mut conn, "2027-01-01", both(60.0, 3000.0));
        let same = log(&mut conn, "2027-01-02", both(60.0, 3500.0));
        let heavy = log(&mut conn, "2027-01-03", both(62.5, 3000.0));
        let show = |id| -> Vec<f64> {
            records(&conn, id)
                .unwrap()
                .into_iter()
                .map(|r| r.value)
                .collect()
        };
        assert!(show(first).is_empty());
        assert_eq!(show(same), [3500.0]);
        assert_eq!(show(heavy), [62.5]);
    }

    #[test]
    fn overview_lists_planned_todays_and_recent_workouts() {
        let mut conn = db();
        let mut done = Vec::new();
        for day in 1..=7 {
            let sets = vec![set(None, Some(5)); 2];
            done.push(log(
                &mut conn,
                &format!("2027-01-0{day}"),
                vec![added(1, sets)],
            ));
        }
        let planned = copy(&mut conn, done[0], "2027-01-09", "2027-01-07").unwrap();
        start(&mut conn, None, "2027-01-07", 1).unwrap();
        let list = overview(&conn, "2027-01-07").unwrap();
        let ids: Vec<i64> = list.iter().map(|w| w.id).collect();
        assert_eq!(ids, [planned, done[6], done[5], done[4], done[3], done[2]]);
        assert_eq!((list[0].exercise_count, list[0].set_count), (1, 2));
        assert_eq!(list[1].set_count, 2);
    }

    fn ids(list: &[WorkoutSummary]) -> Vec<i64> {
        list.iter().map(|w| w.id).collect()
    }

    const ALL: HistoryFilter = HistoryFilter {
        exercise_id: None,
        category_id: None,
    };

    fn by_exercise(id: i64) -> HistoryFilter {
        HistoryFilter {
            exercise_id: Some(id),
            ..ALL
        }
    }

    fn one_set(exercise_id: i64) -> Vec<WorkoutExerciseInput> {
        vec![added(exercise_id, vec![set(None, Some(5))])]
    }

    #[test]
    fn history_covers_both_ends_of_the_range_and_every_status() {
        let mut conn = db();
        let days = ["2027-12-31", "2028-01-01", "2028-02-29", "2028-03-01"];
        let done = days.map(|day| log(&mut conn, day, one_set(1)));
        // Planned before, but shown after what was finished that day.
        let planned = copy(&mut conn, done[0], "2028-02-29", "2028-02-29").unwrap();
        let later = log(&mut conn, "2028-02-29", one_set(1));
        let active = start(&mut conn, None, "2028-02-28", 1).unwrap();
        let list = history(&conn, "2028-01-01", "2028-02-29", ALL).unwrap();
        assert_eq!(ids(&list), [done[1], active, done[2], later, planned]);
        assert_eq!((list[0].exercise_count, list[0].set_count), (1, 1));
        assert_eq!((list[1].exercise_count, list[1].set_count), (0, 0));
        assert_eq!(list[4].set_count, 1);
        assert!(
            history(&conn, "2028-03-02", "2028-04-01", ALL)
                .unwrap()
                .is_empty()
        );
        for (from, to) in [("2028-02-30", "2028-03-01"), ("2028-02-01", "soon")] {
            assert!(history(&conn, from, to, ALL).is_err());
        }
    }

    #[test]
    fn history_is_filtered_by_exercise_and_category_without_duplicates() {
        let mut conn = db();
        let category = |conn: &Connection, id: i64| -> i64 {
            conn.query_row(
                "SELECT category_id FROM exercises WHERE id = ?1",
                [id],
                |r| r.get(0),
            )
            .unwrap()
        };
        let chest = category(&conn, 1);
        let other: i64 = conn
            .query_row(
                "SELECT id FROM exercises WHERE category_id <> ?1 ORDER BY id",
                [chest],
                |r| r.get(0),
            )
            .unwrap();
        let sets = || vec![set(None, Some(5)); 2];
        let twice = log(&mut conn, DAY, vec![added(1, sets()), added(1, sets())]);
        let single = log(&mut conn, DAY, one_set(other));
        let show = |conn: &Connection, filter| {
            let page = history_page(conn, None, filter, 10).unwrap();
            let mut listed = ids(&page.finished);
            listed.reverse();
            assert_eq!(ids(&history(conn, DAY, DAY, filter).unwrap()), listed);
            listed
        };
        let by_category = |id| HistoryFilter {
            category_id: Some(id),
            ..ALL
        };
        assert_eq!(show(&conn, ALL), [twice, single]);
        assert_eq!(show(&conn, by_exercise(1)), [twice]);
        assert_eq!(show(&conn, by_category(chest)), [twice]);
        assert_eq!(show(&conn, by_category(category(&conn, other))), [single]);
        assert!(show(&conn, by_exercise(999)).is_empty());

        // A deleted exercise leaves its workout in the history, but no filter finds it.
        conn.execute("DELETE FROM exercises WHERE id = ?1", [other])
            .unwrap();
        assert_eq!(show(&conn, ALL), [twice, single]);
        assert!(show(&conn, by_exercise(other)).is_empty());
    }

    #[test]
    fn history_pages_do_not_repeat_or_miss_workouts_of_one_day() {
        let mut conn = db();
        // The same day and finishing time, so only the id tells them apart.
        let done: Vec<i64> = (0..5).map(|_| log(&mut conn, DAY, one_set(1))).collect();
        let older = log(&mut conn, "2027-01-03", one_set(1));
        let planned = copy(&mut conn, older, "2027-01-09", DAY).unwrap();
        let sooner = copy(&mut conn, older, "2027-01-08", DAY).unwrap();

        let first = history_page(&conn, None, ALL, 2).unwrap();
        assert_eq!(ids(&first.open), [sooner, planned]);
        let mut seen = ids(&first.finished);
        let mut more = first.more;
        while more {
            let page = history_page(&conn, seen.last().copied(), ALL, 2).unwrap();
            assert!(page.open.is_empty());
            seen.extend(ids(&page.finished));
            more = page.more;
        }
        assert_eq!(seen, [done[4], done[3], done[2], done[1], done[0], older]);

        delete(&conn, older).unwrap();
        rejected(history_page(&conn, Some(older), ALL, 2));
    }
}
