//! Forward-only schema migrations tracked with `PRAGMA user_version`.
//!
//! Each migration is a numbered SQL file in `src-tauri/migrations/`, compiled
//! into the binary. Every migration runs in its own transaction together with
//! the version bump, so a failure leaves the database at the previous version.

use rusqlite::Connection;

use crate::error::AppResult;

pub struct Migration {
    pub version: i64,
    pub name: &'static str,
    pub sql: &'static str,
    /// Optional data step run in the same transaction (e.g. seed records).
    pub after: Option<fn(&Connection) -> rusqlite::Result<()>>,
}

pub const MIGRATIONS: &[Migration] = &[
    Migration {
        version: 1,
        name: "init",
        sql: include_str!("../../migrations/0001_init.sql"),
        after: None,
    },
    Migration {
        version: 2,
        name: "exercises",
        sql: include_str!("../../migrations/0002_exercises.sql"),
        after: None,
    },
    Migration {
        version: 3,
        name: "exercise_catalog",
        sql: include_str!("../../migrations/0003_exercise_catalog.sql"),
        after: None,
    },
    Migration {
        version: 4,
        name: "routines",
        sql: include_str!("../../migrations/0004_routines.sql"),
        after: None,
    },
    Migration {
        version: 5,
        name: "workouts",
        sql: include_str!("../../migrations/0005_workouts.sql"),
        after: None,
    },
    Migration {
        version: 6,
        name: "nutrition",
        sql: include_str!("../../migrations/0006_nutrition.sql"),
        after: None,
    },
    Migration {
        version: 7,
        name: "body",
        sql: include_str!("../../migrations/0007_body.sql"),
        after: None,
    },
    Migration {
        version: 8,
        name: "goals",
        sql: include_str!("../../migrations/0008_goals.sql"),
        after: None,
    },
    Migration {
        version: 9,
        name: "profile",
        sql: include_str!("../../migrations/0009_profile.sql"),
        after: None,
    },
    Migration {
        version: 10,
        name: "steps",
        sql: include_str!("../../migrations/0010_steps.sql"),
        after: None,
    },
    Migration {
        version: 11,
        name: "dashboards",
        sql: include_str!("../../migrations/0011_dashboards.sql"),
        after: None,
    },
    Migration {
        version: 12,
        name: "fibre_and_meals",
        sql: include_str!("../../migrations/0012_fibre_and_meals.sql"),
        after: None,
    },
];

pub fn current_version(conn: &Connection) -> rusqlite::Result<i64> {
    conn.pragma_query_value(None, "user_version", |row| row.get(0))
}

/// Apply all pending migrations. Returns the versions that were applied.
pub fn migrate(conn: &mut Connection) -> AppResult<Vec<i64>> {
    apply(conn, MIGRATIONS)
}

pub(super) fn apply(conn: &mut Connection, migrations: &[Migration]) -> AppResult<Vec<i64>> {
    let mut applied = Vec::new();
    let current = current_version(conn)?;
    let latest = migrations.last().map_or(0, |m| m.version);
    if current > latest {
        return Err(crate::error::AppError::Invalid(format!(
            "database schema version {current} is newer than this build supports ({latest})"
        )));
    }
    for migration in migrations.iter().filter(|m| m.version > current) {
        let tx = conn.transaction()?;
        tx.execute_batch(migration.sql)?;
        if let Some(after) = migration.after {
            after(&tx)?;
        }
        // PRAGMA does not accept bound parameters; the value is a compile-time integer.
        tx.pragma_update(None, "user_version", migration.version)?;
        tx.commit()?;
        log::info!(
            "applied migration {:04}_{}",
            migration.version,
            migration.name
        );
        applied.push(migration.version);
    }
    Ok(applied)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn latest_version() -> i64 {
        MIGRATIONS.last().unwrap().version
    }

    #[test]
    fn versions_are_strictly_increasing() {
        let mut prev = 0;
        for m in MIGRATIONS {
            assert!(m.version > prev, "migration {} out of order", m.name);
            prev = m.version;
        }
    }

    #[test]
    fn migrate_is_idempotent() {
        let mut conn = Connection::open_in_memory().unwrap();
        let first = migrate(&mut conn).unwrap();
        assert_eq!(first, (1..=latest_version()).collect::<Vec<_>>());
        assert_eq!(current_version(&conn).unwrap(), latest_version());
        let second = migrate(&mut conn).unwrap();
        assert!(second.is_empty());
    }

    #[test]
    fn rejects_newer_schema() {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "user_version", latest_version() + 1)
            .unwrap();
        assert!(migrate(&mut conn).is_err());
    }

    fn migrated() -> Connection {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", "ON").unwrap();
        migrate(&mut conn).unwrap();
        conn
    }

    fn count(conn: &Connection, sql: &str) -> i64 {
        conn.query_row(sql, [], |r| r.get(0)).unwrap()
    }

    #[test]
    fn creates_expected_tables() {
        let conn = migrated();
        let tables: Vec<String> = conn
            .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        assert_eq!(
            tables,
            [
                "dashboards",
                "exercise_categories",
                "exercise_goals",
                "exercises",
                "food_entries",
                "foods",
                "meal_foods",
                "meals",
                "measurement_goals",
                "measurement_types",
                "measurements",
                "profile",
                "routine_exercises",
                "routines",
                "settings",
                "step_days",
                "step_hours",
                "targets",
                "weekly_plan",
                "weekly_plan_changes",
                "weekly_plan_days",
                "workout_exercises",
                "workout_sets",
                "workouts",
            ]
        );
    }

    #[test]
    fn upgrade_from_version_1_keeps_settings() {
        let mut conn = Connection::open_in_memory().unwrap();
        apply(&mut conn, &MIGRATIONS[..1]).unwrap();
        conn.execute("INSERT INTO settings (key, value) VALUES ('k', 'v')", [])
            .unwrap();
        assert_eq!(
            migrate(&mut conn).unwrap(),
            (2..=latest_version()).collect::<Vec<_>>()
        );
        let value: String = conn
            .query_row("SELECT value FROM settings WHERE key = 'k'", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(value, "v");
    }

    #[test]
    fn upgrade_to_fibre_keeps_food_and_goals() {
        let mut conn = Connection::open_in_memory().unwrap();
        apply(&mut conn, &MIGRATIONS[..11]).unwrap();
        conn.execute_batch(
            "INSERT INTO foods (name, calories, fat) VALUES ('Rice', 130, 0.3);
             INSERT INTO food_entries (entry_date, kind, name, servings, fat)
               VALUES ('2027-01-04', 'meal', 'Rice', 2, 0.3);
             UPDATE targets SET protein = 140, steps_per_day = 8000;",
        )
        .unwrap();
        assert_eq!(
            migrate(&mut conn).unwrap(),
            (12..=latest_version()).collect::<Vec<_>>()
        );
        for sql in [
            "SELECT count(*) FROM foods WHERE calories = 130 AND fat = 0.3 AND fibre = 0",
            "SELECT count(*) FROM food_entries WHERE servings = 2 AND fat = 0.3 AND fibre = 0",
            "SELECT count(*) FROM targets
             WHERE protein = 140 AND steps_per_day = 8000 AND fibre IS NULL",
        ] {
            assert_eq!(count(&conn, sql), 1, "{sql}");
        }
    }

    #[test]
    fn failed_migration_rolls_back() {
        let mut conn = Connection::open_in_memory().unwrap();
        let broken = [
            Migration {
                version: 1,
                name: "good",
                sql: "CREATE TABLE a (x)",
                after: None,
            },
            Migration {
                version: 2,
                name: "bad",
                sql: "CREATE TABLE b (x); INSERT INTO missing VALUES (1);",
                after: None,
            },
        ];
        assert!(apply(&mut conn, &broken).is_err());
        assert_eq!(current_version(&conn).unwrap(), 1);
        assert_eq!(
            count(&conn, "SELECT count(*) FROM sqlite_master WHERE name = 'b'"),
            0
        );
    }

    #[test]
    fn catalog_is_complete() {
        let conn = migrated();
        assert_eq!(count(&conn, "SELECT count(*) FROM exercises"), 170);
        assert_eq!(count(&conn, "SELECT count(*) FROM exercise_categories"), 9);
        assert_eq!(
            count(
                &conn,
                "SELECT count(*) FROM exercises WHERE category_id IS NULL OR instructions = ''
                 OR primary_muscle = '' OR equipment = '' OR built_in = 0"
            ),
            0
        );
        assert_eq!(
            count(
                &conn,
                "SELECT count(*) FROM exercise_categories c
                 WHERE NOT EXISTS (SELECT 1 FROM exercises e WHERE e.category_id = c.id)"
            ),
            0,
            "every starting category has exercises"
        );
        assert_eq!(
            count(&conn, "SELECT count(DISTINCT exercise_type) FROM exercises"),
            4
        );
    }

    #[test]
    fn invalid_rows_are_rejected() {
        let conn = migrated();
        conn.execute_batch("INSERT INTO routines (id, name) VALUES (1, 'Push')")
            .unwrap();
        for sql in [
            "INSERT INTO exercises (name, exercise_type) VALUES ('X', 'other')",
            "INSERT INTO exercises (name, exercise_type) VALUES ('deadlift', 'reps')",
            "INSERT INTO exercise_categories (name, colour, position) VALUES ('X', 'red', 1)",
            "INSERT INTO routine_exercises (routine_id, exercise_id, position, planned_sets) VALUES (1, 1, 0, 0)",
            "INSERT INTO routine_exercises (routine_id, exercise_id, position, planned_sets) VALUES (1, 9999, 0, 3)",
            "INSERT INTO weekly_plan (id, starts_on) VALUES (1, '1/2/2027')",
            "INSERT INTO weekly_plan_days (weekday, routine_id) VALUES (8, 1)",
            "INSERT INTO weekly_plan_changes (plan_date, action) VALUES ('2027-01-04', 'swap')",
            "INSERT INTO weekly_plan_changes (plan_date, action, routine_id) VALUES ('2027-01-04', 'skip', 1)",
            "INSERT INTO workouts (name, workout_date, status) VALUES ('W', '2027-01-04', 'active')",
            "INSERT INTO workouts (name, workout_date, status, started_at_ms) VALUES ('W', '2027-01-04', 'completed', 1)",
            "INSERT INTO food_entries (entry_date, kind, name, servings) VALUES ('2027-01-04', 'meal', 'Rice', 0)",
            "INSERT INTO measurements (type_id, measured_on, value) VALUES (1, '2027-01-04', -1)",
            "INSERT INTO measurement_goals (type_id, direction, created_on) VALUES (1, 'reach', '2027-01-04')",
            "INSERT INTO exercise_goals (exercise_id, metric, target, created_on) VALUES (1, 'weight', 0, '2027-01-04')",
            "INSERT INTO targets (id) VALUES (2)",
            "UPDATE targets SET steps_per_day = 99",
            "INSERT INTO profile (id) VALUES (2)",
            "UPDATE profile SET height_cm = 10",
            "UPDATE profile SET activity = 'lazy'",
            "INSERT INTO step_hours (day, hour, steps) VALUES ('2027-01-04', 24, 1)",
            "INSERT INTO dashboards (name, position, cards) VALUES ('X', 1, '{}')",
            "INSERT INTO foods (name, fibre) VALUES ('X', -1)",
            "UPDATE targets SET fibre = 0",
            "INSERT INTO meals (name) VALUES (' ')",
            "INSERT INTO meal_foods (meal_id, position, kind, name) VALUES (9, 0, 'meal', 'Rice')",
        ] {
            let error = conn.execute(sql, []).expect_err(sql);
            assert!(
                matches!(&error, rusqlite::Error::SqliteFailure(e, _)
                    if e.code == rusqlite::ErrorCode::ConstraintViolation),
                "{sql}: {error}"
            );
        }
    }

    #[test]
    fn only_one_workout_is_in_progress() {
        let conn = migrated();
        let insert = "INSERT INTO workouts (name, workout_date, status, started_at_ms)
                      VALUES ('W', '2027-01-04', ?1, 1)";
        conn.execute(insert, ["active"]).unwrap();
        assert!(conn.execute(insert, ["paused"]).is_err());
        conn.execute(insert, ["planned"]).unwrap();
        conn.execute(insert, ["planned"]).unwrap();
        conn.execute(
            "UPDATE workouts SET status = 'completed', completed_at_ms = 2 WHERE status = 'active'",
            [],
        )
        .unwrap();
        conn.execute(insert, ["paused"]).unwrap();
    }

    #[test]
    fn deleting_a_routine_or_exercise_keeps_workout_history() {
        let conn = migrated();
        conn.execute_batch(
            "INSERT INTO routines (id, name) VALUES (1, 'Push');
             INSERT INTO routine_exercises (routine_id, exercise_id, position, planned_sets, superset_group)
               VALUES (1, 1, 0, 3, 1), (1, 2, 1, 3, 1);
             INSERT INTO weekly_plan_days (weekday, routine_id) VALUES (1, 1);
             INSERT INTO weekly_plan_changes (plan_date, action, routine_id) VALUES ('2027-01-05', 'swap', 1);
             INSERT INTO workouts (id, name, routine_id, workout_date, status, started_at_ms, completed_at_ms)
               VALUES (1, 'Push', 1, '2027-01-04', 'completed', 1, 2);
             INSERT INTO workout_exercises (id, workout_id, exercise_id, exercise_name, exercise_type, position)
               VALUES (1, 1, 1, 'Squat', 'weight_reps', 0);
             INSERT INTO workout_sets (workout_exercise_id, position, weight_kg, reps, done) VALUES (1, 0, 62.5, 5, 1);
             DELETE FROM routines;
             DELETE FROM exercises WHERE id = 1;",
        )
        .unwrap();
        for table in [
            "routine_exercises",
            "weekly_plan_days",
            "weekly_plan_changes",
        ] {
            assert_eq!(count(&conn, &format!("SELECT count(*) FROM {table}")), 0);
        }
        assert_eq!(
            count(
                &conn,
                "SELECT count(*) FROM workouts w JOIN workout_exercises e ON e.workout_id = w.id
                 JOIN workout_sets s ON s.workout_exercise_id = e.id
                 WHERE w.routine_id IS NULL AND e.exercise_id IS NULL
                   AND e.exercise_name = 'Squat' AND s.weight_kg = 62.5"
            ),
            1
        );
        conn.execute("DELETE FROM workouts", []).unwrap();
        assert_eq!(count(&conn, "SELECT count(*) FROM workout_sets"), 0);
    }
}
