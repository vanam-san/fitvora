//! Local SQLite database: one connection shared behind a mutex.

pub mod backup;
pub mod body;
pub mod dashboards;
pub mod exercises;
pub mod goals;
pub mod migrations;
pub mod nutrition;
pub mod plan;
pub mod profile;
pub mod progress;
pub mod repo;
pub mod routines;
pub mod statistics;
pub mod steps;
pub mod transfer;
pub mod workouts;

use std::path::Path;
use std::sync::{Mutex, MutexGuard};
use std::time::Duration;

use rusqlite::Connection;

use crate::error::{AppError, AppResult};

pub const DB_FILE_NAME: &str = "fitvora.db";

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    /// Open (or create) the database file and apply pending migrations.
    pub fn open(path: &Path) -> AppResult<Self> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir)?;
        }
        let mut conn = Connection::open(path)?;
        configure(&conn)?;
        let applied = migrations::migrate(&mut conn)?;
        log::info!(
            "database ready at {} (schema v{}, {} migration(s) applied)",
            path.display(),
            migrations::current_version(&conn)?,
            applied.len()
        );
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    pub fn conn(&self) -> AppResult<MutexGuard<'_, Connection>> {
        self.conn
            .lock()
            .map_err(|_| AppError::Invalid("database lock poisoned".into()))
    }
}

fn configure(conn: &Connection) -> rusqlite::Result<()> {
    conn.busy_timeout(Duration::from_secs(5))?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    // WAL keeps reads fast while a write is in progress; fall back silently
    // on file systems that do not support it.
    let mode: String = conn.pragma_update_and_check(None, "journal_mode", "WAL", |r| r.get(0))?;
    if !mode.eq_ignore_ascii_case("wal") {
        log::warn!("SQLite journal_mode is {mode}, not WAL");
    }
    conn.pragma_update(None, "synchronous", "NORMAL")?;
    Ok(())
}

/// Trim `value` and check its length in characters.
fn check_text(field: &str, value: &str, min: usize, max: usize) -> AppResult<String> {
    let value = value.trim();
    let length = value.chars().count();
    if length < min {
        return Err(AppError::Rejected(format!("{field} is required.")));
    }
    if length > max {
        return Err(AppError::Rejected(format!(
            "{field} can have at most {max} characters."
        )));
    }
    Ok(value.to_owned())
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

/// Number the supersets from 1, given the group and rest of each exercise in order. Only
/// neighbours form a superset, one exercise alone is none, and all exercises of a superset get
/// the rest of its last one.
fn normalise_supersets(items: &mut [(Option<i64>, Option<i64>)]) {
    let mut next = 1;
    for run in items.chunk_by_mut(|a, b| a.0.is_some() && a.0 == b.0) {
        let rest = run.last().and_then(|e| e.1);
        let group = (run.len() > 1).then_some(next);
        if group.is_some() {
            next += 1;
        }
        run.fill((group, rest));
    }
}

/// Turn a broken UNIQUE constraint on a name into a message for the user.
fn unique_name(error: rusqlite::Error, what: &str, name: &str) -> AppError {
    match error.sqlite_error() {
        Some(e) if e.extended_code.get() == rusqlite::ffi::SQLITE_CONSTRAINT_UNIQUE => {
            AppError::Rejected(format!("There is already {what} called “{name}”."))
        }
        _ => error.into(),
    }
}

/// A new order must contain every id that `sql` selects exactly once.
fn check_order(conn: &Connection, sql: &str, ids: &[i64]) -> AppResult<()> {
    let mut stored: Vec<i64> = conn
        .prepare(sql)?
        .query_map([], |r| r.get(0))?
        .collect::<Result<_, _>>()?;
    let mut given = ids.to_vec();
    stored.sort_unstable();
    given.sort_unstable();
    if stored == given {
        Ok(())
    } else {
        Err(AppError::Invalid("the order is out of date".into()))
    }
}

/// Helpers shared by the tests of the submodules.
#[cfg(test)]
mod testing {
    use super::*;
    use crate::models::{RoutineExercise, RoutineInput};

    pub fn db() -> Connection {
        let mut conn = Connection::open_in_memory().unwrap();
        configure(&conn).unwrap();
        migrations::migrate(&mut conn).unwrap();
        conn
    }

    pub fn item(exercise_id: i64) -> RoutineExercise {
        RoutineExercise {
            exercise_id,
            superset_group: None,
            planned_sets: 3,
            planned_reps: Some(8),
            rest_seconds: None,
            notes: String::new(),
        }
    }

    pub fn routine(conn: &mut Connection, name: &str, exercises: Vec<RoutineExercise>) -> i64 {
        let input = RoutineInput {
            name: name.into(),
            notes: String::new(),
            exercises,
        };
        routines::save(conn, None, input).unwrap()
    }

    pub fn exercise_of(conn: &Connection, kind: &str) -> i64 {
        conn.query_row(
            "SELECT id FROM exercises WHERE exercise_type = ?1 ORDER BY id",
            [kind],
            |r| r.get(0),
        )
        .unwrap()
    }

    /// A done set for [`finished`].
    pub struct Logged {
        exercise_id: i64,
        weight_kg: Option<f64>,
        reps: Option<i64>,
        distance_m: Option<f64>,
        duration_seconds: Option<i64>,
    }

    impl Logged {
        pub fn lift(exercise_id: i64, weight_kg: f64, reps: i64) -> Self {
            Self {
                exercise_id,
                weight_kg: Some(weight_kg),
                reps: Some(reps),
                distance_m: None,
                duration_seconds: None,
            }
        }

        pub fn effort(exercise_id: i64, metres: Option<f64>, seconds: Option<i64>) -> Self {
            Self {
                exercise_id,
                weight_kg: None,
                reps: None,
                distance_m: metres,
                duration_seconds: seconds,
            }
        }
    }

    /// A finished workout of one minute with these sets, each as an exercise of its own.
    pub fn finished(conn: &Connection, date: &str, sets: &[Logged]) -> i64 {
        conn.execute(
            "INSERT INTO workouts (name, workout_date, status, started_at_ms, completed_at_ms, elapsed_ms)
             VALUES ('Test', ?1, 'completed', 1, 60001, 60000)",
            [date],
        )
        .unwrap();
        let id = conn.last_insert_rowid();
        for (position, s) in (0_i64..).zip(sets) {
            conn.execute(
                "INSERT INTO workout_exercises (workout_id, exercise_id, exercise_name, exercise_type, position)
                 SELECT ?1, id, name, exercise_type, ?3 FROM exercises WHERE id = ?2",
                [id, s.exercise_id, position],
            )
            .unwrap();
            conn.execute(
                "INSERT INTO workout_sets (workout_exercise_id, position, weight_kg, reps, distance_m,
                   duration_seconds, done) VALUES (?1, 0, ?2, ?3, ?4, ?5, 1)",
                rusqlite::params![
                    conn.last_insert_rowid(),
                    s.weight_kg,
                    s.reps,
                    s.distance_m,
                    s.duration_seconds
                ],
            )
            .unwrap();
        }
        id
    }

    /// The message of a request that must be refused.
    pub fn rejected<T: std::fmt::Debug>(result: AppResult<T>) -> String {
        match result.unwrap_err() {
            AppError::Rejected(message) => message,
            other => panic!("expected a rejection, got {other}"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn data_survives_reopen() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("nested").join(DB_FILE_NAME);
        {
            let db = Database::open(&path).unwrap();
            repo::kv_set(&db.conn().unwrap(), repo::Namespace::Settings, "k", "v").unwrap();
        }
        let db = Database::open(&path).unwrap();
        let conn = db.conn().unwrap();
        assert_eq!(
            repo::kv_all(&conn, repo::Namespace::Settings).unwrap()[0].value,
            "v"
        );
    }
}
