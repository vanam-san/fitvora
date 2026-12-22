//! Data transferred between the Rust backend and the frontend (camelCase JSON).

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KvEntry {
    pub key: String,
    pub value: String,
}

/// Decides which fields a set has and which graphs and records apply.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ExerciseType {
    WeightReps,
    Reps,
    DistanceTime,
    Time,
}

impl ExerciseType {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::WeightReps => "weight_reps",
            Self::Reps => "reps",
            Self::DistanceTime => "distance_time",
            Self::Time => "time",
        }
    }

    pub fn has_reps(self) -> bool {
        matches!(self, Self::WeightReps | Self::Reps)
    }
}

impl rusqlite::types::FromSql for ExerciseType {
    fn column_result(value: rusqlite::types::ValueRef<'_>) -> rusqlite::types::FromSqlResult<Self> {
        match value.as_str()? {
            "weight_reps" => Ok(Self::WeightReps),
            "reps" => Ok(Self::Reps),
            "distance_time" => Ok(Self::DistanceTime),
            "time" => Ok(Self::Time),
            _ => Err(rusqlite::types::FromSqlError::InvalidType),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: i64,
    pub name: String,
    pub colour: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Exercise {
    pub id: i64,
    pub name: String,
    pub category_id: Option<i64>,
    pub exercise_type: ExerciseType,
    pub primary_muscle: String,
    pub secondary_muscles: String,
    pub equipment: String,
    pub instructions: String,
    pub favourite: bool,
    pub built_in: bool,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExerciseInput {
    pub name: String,
    pub category_id: Option<i64>,
    pub exercise_type: ExerciseType,
    pub primary_muscle: String,
    pub secondary_muscles: String,
    pub equipment: String,
    pub instructions: String,
}

/// Categories in their own order, and every exercise by name.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExerciseLibrary {
    pub categories: Vec<Category>,
    pub exercises: Vec<Exercise>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RoutineSummary {
    pub id: i64,
    pub name: String,
    pub exercise_count: i64,
    pub set_count: i64,
    /// Category colour of the first exercise that has one.
    pub colour: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Routine {
    pub id: i64,
    pub name: String,
    pub notes: String,
    pub exercises: Vec<RoutineExercise>,
}

/// One exercise of a routine. Exercises that follow each other and share a
/// `superset_group` are a superset and have the same rest, taken after the last one.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RoutineExercise {
    pub exercise_id: i64,
    pub superset_group: Option<i64>,
    pub planned_sets: i64,
    /// `None` for exercise types without reps.
    pub planned_reps: Option<i64>,
    /// `None` uses the default rest from Settings.
    pub rest_seconds: Option<i64>,
    pub notes: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RoutineInput {
    pub name: String,
    pub notes: String,
    pub exercises: Vec<RoutineExercise>,
}

/// Where the weekly plan uses a routine.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RoutineUsage {
    /// ISO weekdays, 1 = Monday.
    pub weekdays: Vec<i64>,
    /// Dates from today on that swap to this routine.
    pub swap_dates: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WeeklyPlan {
    /// `None` means the plan is off; its days are kept.
    pub starts_on: Option<String>,
    pub days: Vec<PlanDay>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanDay {
    /// ISO weekday, 1 = Monday.
    pub weekday: i64,
    pub routine_id: i64,
}

/// What the plan says for one calendar day.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanDate {
    pub date: String,
    /// The routine to do; `None` on a rest day, a skipped day and while there is no plan.
    pub routine_id: Option<i64>,
    pub routine_name: Option<String>,
    pub colour: Option<String>,
    /// The routine the weekday has without the change.
    pub planned_name: Option<String>,
    /// `skip` or `swap` when this date differs from the weekly plan.
    pub change: Option<String>,
}
