//! Export and import of the user's data as a readable document.
//!
//! [`Document`] is the JSON export. Records refer to each other by name or by their place in the
//! file, never by database id. [`merge`] adds what a document has and the phone does not; it
//! never changes or removes a record. CSV files (`csv.rs`) become a `Document` with only some
//! lists filled in, so both formats follow the same rules.

pub mod csv;
mod merge;

use rusqlite::Connection;
use serde::{Deserialize, Serialize};

use super::goals;
use crate::error::{AppError, AppResult};
use crate::models::{
    ExerciseType, FoodDetails, FoodKind, GoalDirection, GoalMetric, MealInput, Profile, Targets,
    WorkoutSet,
};

pub use merge::{ImportSummary, merge};

const FORMAT: &str = "fitvora-export";
const FORMAT_VERSION: u32 = 1;
pub const MAX_IMPORT_BYTES: u64 = 64 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Document {
    pub format: String,
    pub format_version: u32,
    #[serde(default)]
    pub app_version: String,
    #[serde(default)]
    pub exported_at: String,
    #[serde(flatten)]
    pub data: Data,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Data {
    pub categories: Vec<CategoryDoc>,
    pub exercises: Vec<ExerciseDoc>,
    pub routines: Vec<RoutineDoc>,
    pub weekly_plan: PlanDoc,
    pub workouts: Vec<WorkoutDoc>,
    pub foods: Vec<FoodDetails>,
    pub food_entries: Vec<FoodEntryDoc>,
    pub meals: Vec<MealInput>,
    pub measurement_types: Vec<MeasurementTypeDoc>,
    pub measurements: Vec<MeasurementDoc>,
    pub exercise_goals: Vec<ExerciseGoalDoc>,
    pub measurement_goals: Vec<MeasurementGoalDoc>,
    pub targets: Option<Targets>,
    pub profile: Option<Profile>,
    pub steps: Vec<StepDayDoc>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StepDayDoc {
    pub date: String,
    /// Counted steps for each hour from midnight.
    #[serde(default)]
    pub hours: Vec<i64>,
    /// Added to the counted steps for the total of the day.
    #[serde(default)]
    pub correction: i64,
    #[serde(default)]
    pub estimated: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryDoc {
    pub name: String,
    pub colour: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExerciseDoc {
    pub name: String,
    pub category: Option<String>,
    #[serde(rename = "type")]
    pub kind: ExerciseType,
    #[serde(default)]
    pub primary_muscle: String,
    #[serde(default)]
    pub secondary_muscles: String,
    #[serde(default)]
    pub equipment: String,
    #[serde(default)]
    pub instructions: String,
    #[serde(default)]
    pub favourite: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RoutineDoc {
    pub name: String,
    #[serde(default)]
    pub notes: String,
    pub exercises: Vec<RoutineExerciseDoc>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RoutineExerciseDoc {
    /// Name in `exercises`.
    pub exercise: String,
    pub superset_group: Option<i64>,
    pub planned_sets: i64,
    pub planned_reps: Option<i64>,
    pub rest_seconds: Option<i64>,
    #[serde(default)]
    pub notes: String,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PlanDoc {
    pub starts_on: Option<String>,
    pub days: Vec<PlanDayDoc>,
    pub changes: Vec<PlanChangeDoc>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanDayDoc {
    /// ISO weekday, 1 = Monday.
    pub weekday: i64,
    /// Place in `routines`, from 0. Routine names need not be unique.
    pub routine: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanChangeDoc {
    pub date: String,
    /// The routine to do instead; `None` skips the day.
    pub routine: Option<usize>,
}

/// A planned workout, or a finished one when it has `started_at_ms` and `completed_at_ms`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkoutDoc {
    pub name: String,
    pub routine: Option<usize>,
    pub date: String,
    #[serde(default)]
    pub notes: String,
    pub started_at_ms: Option<i64>,
    pub completed_at_ms: Option<i64>,
    #[serde(default)]
    pub elapsed_ms: i64,
    pub exercises: Vec<WorkoutExerciseDoc>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkoutExerciseDoc {
    /// Name in `exercises`; `None` when it was deleted from the library.
    pub exercise: Option<String>,
    /// The name it was logged under.
    pub name: String,
    #[serde(rename = "type")]
    pub kind: ExerciseType,
    pub superset_group: Option<i64>,
    pub rest_seconds: Option<i64>,
    #[serde(default)]
    pub notes: String,
    pub sets: Vec<WorkoutSet>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FoodEntryDoc {
    /// Place in `foods`, from 0.
    pub food: Option<usize>,
    pub date: String,
    pub kind: FoodKind,
    pub servings: f64,
    #[serde(flatten)]
    pub details: FoodDetails,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MeasurementTypeDoc {
    /// Fixed name of a built-in measurement.
    pub key: Option<String>,
    pub name: String,
    pub unit: String,
    #[serde(default = "yes")]
    pub visible: bool,
}

fn yes() -> bool {
    true
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MeasurementDoc {
    /// Name in `measurement_types`.
    pub measurement: String,
    pub date: String,
    pub value: f64,
    #[serde(default)]
    pub notes: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExerciseGoalDoc {
    pub exercise: String,
    pub metric: GoalMetric,
    pub target: f64,
    pub created_on: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MeasurementGoalDoc {
    pub measurement: String,
    pub direction: GoalDirection,
    pub target: Option<f64>,
    pub created_on: String,
}

fn rows<T>(
    conn: &Connection,
    sql: &str,
    read: impl FnMut(&rusqlite::Row<'_>) -> rusqlite::Result<T>,
) -> AppResult<Vec<T>> {
    Ok(conn
        .prepare(sql)?
        .query_map([], read)?
        .collect::<Result<_, _>>()?)
}

/// Everything the user has, except settings and a workout in progress.
pub fn read(conn: &Connection) -> AppResult<Data> {
    let routine_ids = rows(conn, "SELECT id FROM routines ORDER BY position, id", |r| {
        r.get::<_, i64>(0)
    })?;
    let routine_at = |id: Option<i64>| id.and_then(|id| routine_ids.iter().position(|r| *r == id));
    let food_ids = rows(conn, "SELECT id FROM foods ORDER BY id", |r| {
        r.get::<_, i64>(0)
    })?;
    let food_at = |id: Option<i64>| id.and_then(|id| food_ids.binary_search(&id).ok());

    let mut routines = Vec::with_capacity(routine_ids.len());
    for id in &routine_ids {
        let routine = super::routines::get(conn, *id)?;
        let mut names = conn.prepare(
            "SELECT e.name FROM routine_exercises r JOIN exercises e ON e.id = r.exercise_id
             WHERE r.routine_id = ?1 ORDER BY r.position, r.id",
        )?;
        let names: Vec<String> = names
            .query_map([id], |r| r.get(0))?
            .collect::<Result<_, _>>()?;
        routines.push(RoutineDoc {
            name: routine.name,
            notes: routine.notes,
            exercises: names
                .into_iter()
                .zip(routine.exercises)
                .map(|(exercise, e)| RoutineExerciseDoc {
                    exercise,
                    superset_group: e.superset_group,
                    planned_sets: e.planned_sets,
                    planned_reps: e.planned_reps,
                    rest_seconds: e.rest_seconds,
                    notes: e.notes,
                })
                .collect(),
        });
    }

    Ok(Data {
        categories: rows(
            conn,
            "SELECT name, colour FROM exercise_categories ORDER BY position, id",
            |r| {
                Ok(CategoryDoc {
                    name: r.get(0)?,
                    colour: r.get(1)?,
                })
            },
        )?,
        exercises: rows(
            conn,
            "SELECT e.name, c.name, e.exercise_type, e.primary_muscle, e.secondary_muscles,
               e.equipment, e.instructions, e.favourite
             FROM exercises e LEFT JOIN exercise_categories c ON c.id = e.category_id ORDER BY e.id",
            |r| {
                Ok(ExerciseDoc {
                    name: r.get(0)?,
                    category: r.get(1)?,
                    kind: r.get(2)?,
                    primary_muscle: r.get(3)?,
                    secondary_muscles: r.get(4)?,
                    equipment: r.get(5)?,
                    instructions: r.get(6)?,
                    favourite: r.get(7)?,
                })
            },
        )?,
        routines,
        weekly_plan: PlanDoc {
            starts_on: super::plan::get(conn)?.starts_on,
            days: rows(
                conn,
                "SELECT weekday, routine_id FROM weekly_plan_days ORDER BY weekday",
                |r| Ok((r.get(0)?, r.get(1)?)),
            )?
            .into_iter()
            .filter_map(|(weekday, id)| {
                routine_at(id).map(|routine| PlanDayDoc { weekday, routine })
            })
            .collect(),
            changes: rows(
                conn,
                "SELECT plan_date, routine_id FROM weekly_plan_changes ORDER BY plan_date",
                |r| {
                    Ok(PlanChangeDoc {
                        date: r.get(0)?,
                        routine: routine_at(r.get(1)?),
                    })
                },
            )?,
        },
        workouts: read_workouts(conn, routine_at)?,
        foods: rows(
            conn,
            "SELECT name, serving, calories, protein, carbohydrates, fat, fibre FROM foods ORDER BY id",
            |r| super::nutrition::details(r, 0),
        )?,
        food_entries: rows(
            conn,
            "SELECT food_id, entry_date, kind, servings, name, serving, calories, protein,
               carbohydrates, fat, fibre FROM food_entries ORDER BY entry_date, id",
            |r| {
                Ok(FoodEntryDoc {
                    food: food_at(r.get(0)?),
                    date: r.get(1)?,
                    kind: r.get(2)?,
                    servings: r.get(3)?,
                    details: super::nutrition::details(r, 4)?,
                })
            },
        )?,
        meals: super::nutrition::list_meals(conn)?
            .into_iter()
            .map(|m| m.meal)
            .collect(),
        measurement_types: rows(
            conn,
            "SELECT key, name, unit, visible FROM measurement_types ORDER BY position, id",
            |r| {
                Ok(MeasurementTypeDoc {
                    key: r.get(0)?,
                    name: r.get(1)?,
                    unit: r.get(2)?,
                    visible: r.get(3)?,
                })
            },
        )?,
        measurements: rows(
            conn,
            "SELECT t.name, m.measured_on, m.value, m.notes FROM measurements m
             JOIN measurement_types t ON t.id = m.type_id ORDER BY m.measured_on, m.id",
            |r| {
                Ok(MeasurementDoc {
                    measurement: r.get(0)?,
                    date: r.get(1)?,
                    value: r.get(2)?,
                    notes: r.get(3)?,
                })
            },
        )?,
        exercise_goals: rows(
            conn,
            "SELECT e.name, g.metric, g.target, g.created_on FROM exercise_goals g
             JOIN exercises e ON e.id = g.exercise_id ORDER BY g.id",
            |r| {
                Ok(ExerciseGoalDoc {
                    exercise: r.get(0)?,
                    metric: r.get(1)?,
                    target: r.get(2)?,
                    created_on: r.get(3)?,
                })
            },
        )?,
        measurement_goals: rows(
            conn,
            "SELECT t.name, g.direction, g.target, g.created_on FROM measurement_goals g
             JOIN measurement_types t ON t.id = g.type_id ORDER BY t.position, t.id",
            |r| {
                Ok(MeasurementGoalDoc {
                    measurement: r.get(0)?,
                    direction: r.get(1)?,
                    target: r.get(2)?,
                    created_on: r.get(3)?,
                })
            },
        )?,
        targets: Some(goals::all(conn)?.targets),
        profile: Some(super::profile::get(conn)?),
        steps: read_steps(conn)?,
    })
}

fn read_steps(conn: &Connection) -> AppResult<Vec<StepDayDoc>> {
    let mut days = rows(
        conn,
        "SELECT a.day, coalesce(d.correction, 0), coalesce(d.estimated, 0)
         FROM (SELECT day FROM step_hours UNION SELECT day FROM step_days) a
         LEFT JOIN step_days d ON d.day = a.day ORDER BY a.day",
        |r| {
            Ok(StepDayDoc {
                date: r.get(0)?,
                hours: Vec::new(),
                correction: r.get(1)?,
                estimated: r.get(2)?,
            })
        },
    )?;
    for day in &mut days {
        day.hours = super::steps::hours(conn, &day.date)?;
    }
    Ok(days)
}

fn read_workouts(
    conn: &Connection,
    routine_at: impl Fn(Option<i64>) -> Option<usize>,
) -> AppResult<Vec<WorkoutDoc>> {
    let ids = rows(
        conn,
        "SELECT id FROM workouts WHERE status IN ('planned', 'completed')
         ORDER BY workout_date, completed_at_ms, id",
        |r| r.get::<_, i64>(0),
    )?;
    let mut library = conn.prepare("SELECT name FROM exercises WHERE id = ?1")?;
    let mut workouts = Vec::with_capacity(ids.len());
    for id in ids {
        let w = super::workouts::get(conn, id)?;
        let mut exercises = Vec::with_capacity(w.exercises.len());
        for e in w.exercises {
            exercises.push(WorkoutExerciseDoc {
                exercise: e
                    .exercise_id
                    .map(|id| library.query_row([id], |r| r.get(0)))
                    .transpose()?,
                name: e.name,
                kind: e.exercise_type,
                superset_group: e.superset_group,
                rest_seconds: e.rest_seconds,
                notes: e.notes,
                sets: e.sets,
            });
        }
        workouts.push(WorkoutDoc {
            name: w.name,
            routine: routine_at(w.routine_id),
            date: w.date,
            notes: w.notes,
            started_at_ms: w.started_at_ms,
            completed_at_ms: w.completed_at_ms,
            elapsed_ms: w.elapsed_ms,
            exercises,
        });
    }
    Ok(workouts)
}

pub fn to_json(conn: &Connection, app_version: &str) -> AppResult<Vec<u8>> {
    let document = Document {
        format: FORMAT.into(),
        format_version: FORMAT_VERSION,
        app_version: app_version.into(),
        exported_at: conn.query_row("SELECT strftime('%Y-%m-%dT%H:%M:%SZ', 'now')", [], |r| {
            r.get(0)
        })?,
        data: read(conn)?,
    };
    serde_json::to_vec_pretty(&document).map_err(|e| AppError::Invalid(e.to_string()))
}

fn from_json(bytes: &[u8]) -> AppResult<Data> {
    /// Read first: a newer file may not fit [`Document`] at all.
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Head {
        format: Option<String>,
        format_version: Option<u32>,
    }
    let unreadable = |e: serde_json::Error| {
        AppError::Rejected(format!("This JSON file could not be read: {e}."))
    };
    let head: Head = serde_json::from_slice(bytes).map_err(unreadable)?;
    if head.format.as_deref() != Some(FORMAT) {
        return Err(AppError::Rejected(
            "This JSON file is not a Fitvora export.".into(),
        ));
    }
    if head.format_version.is_none_or(|v| v > FORMAT_VERSION) {
        return Err(AppError::Rejected(
            "This export is from a newer version of Fitvora. Update the app first.".into(),
        ));
    }
    let document: Document = serde_json::from_slice(bytes).map_err(unreadable)?;
    Ok(document.data)
}

/// Read a JSON export or a CSV file, whatever it is called.
pub fn parse(conn: &Connection, bytes: &[u8]) -> AppResult<Data> {
    if bytes.starts_with(b"SQLite format 3\0") {
        return Err(AppError::Rejected(
            "This is a backup. Use “Restore a backup” to open it.".into(),
        ));
    }
    let bytes = bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(bytes);
    match bytes.iter().find(|b| !b.is_ascii_whitespace()) {
        None => Err(AppError::Rejected("This file is empty.".into())),
        Some(b'{' | b'[') => from_json(bytes),
        Some(_) => csv::parse(conn, bytes),
    }
}

#[cfg(test)]
mod tests;
