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

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Workout {
    pub id: i64,
    pub name: String,
    pub routine_id: Option<i64>,
    pub date: String,
    /// `planned`, `active`, `paused` or `completed`.
    pub status: String,
    pub notes: String,
    pub started_at_ms: Option<i64>,
    pub completed_at_ms: Option<i64>,
    /// Time counted before `resumed_at_ms`, which is set while the clock runs.
    pub elapsed_ms: i64,
    pub resumed_at_ms: Option<i64>,
    pub rest_ends_at_ms: Option<i64>,
    pub exercises: Vec<WorkoutExercise>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkoutExercise {
    pub id: i64,
    /// `None` after the exercise was deleted from the library.
    pub exercise_id: Option<i64>,
    pub name: String,
    pub exercise_type: ExerciseType,
    pub superset_group: Option<i64>,
    pub rest_seconds: Option<i64>,
    pub notes: String,
    pub sets: Vec<WorkoutSet>,
}

/// A field is `None` when the exercise type does not use it or it is not filled in yet.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkoutSet {
    pub weight_kg: Option<f64>,
    pub reps: Option<i64>,
    pub distance_m: Option<f64>,
    pub duration_seconds: Option<i64>,
    pub done: bool,
    pub notes: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkoutInput {
    pub name: String,
    pub notes: String,
    pub exercises: Vec<WorkoutExerciseInput>,
}

/// `id` for an exercise already in the workout, `exercise_id` for one being added.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkoutExerciseInput {
    pub id: Option<i64>,
    pub exercise_id: Option<i64>,
    pub superset_group: Option<i64>,
    pub rest_seconds: Option<i64>,
    pub notes: String,
    pub sets: Vec<WorkoutSet>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkoutSummary {
    pub id: i64,
    pub name: String,
    pub routine_id: Option<i64>,
    pub date: String,
    pub status: String,
    pub elapsed_ms: i64,
    pub exercise_count: i64,
    /// Done sets; all sets while the workout is planned.
    pub set_count: i64,
    pub colour: Option<String>,
}

/// Workouts with one exercise, or with any exercise of a category; `None` allows all.
#[derive(Debug, Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryFilter {
    pub exercise_id: Option<i64>,
    pub category_id: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryPage {
    /// Planned workouts and the one in progress, on the first page only.
    pub open: Vec<WorkoutSummary>,
    pub finished: Vec<WorkoutSummary>,
    pub more: bool,
}

/// The done sets of the last finished workout with an exercise.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LastPerformance {
    pub exercise_id: i64,
    pub date: String,
    pub sets: Vec<WorkoutSet>,
}

/// A new best: kilograms, repetitions, metres or seconds, by exercise type.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkoutRecord {
    pub exercise_name: String,
    pub exercise_type: ExerciseType,
    pub value: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FoodKind {
    Meal,
    Snack,
    Drink,
}

impl FoodKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Meal => "meal",
            Self::Snack => "snack",
            Self::Drink => "drink",
        }
    }
}

impl rusqlite::types::FromSql for FoodKind {
    fn column_result(value: rusqlite::types::ValueRef<'_>) -> rusqlite::types::FromSqlResult<Self> {
        match value.as_str()? {
            "meal" => Ok(Self::Meal),
            "snack" => Ok(Self::Snack),
            "drink" => Ok(Self::Drink),
            _ => Err(rusqlite::types::FromSqlError::InvalidType),
        }
    }
}

/// A food and what one serving of it contains: kilocalories, and grams of the rest.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FoodDetails {
    pub name: String,
    /// What one serving is, such as `100 g`; may be empty.
    pub serving: String,
    pub calories: f64,
    pub protein: f64,
    pub carbohydrates: f64,
    pub fat: f64,
}

/// A food preset.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Food {
    pub id: i64,
    #[serde(flatten)]
    pub details: FoodDetails,
}

/// Something eaten or drunk on a day. It has its own copy of the food.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FoodEntryInput {
    /// The preset it was made from; `None` without one or after it was deleted.
    pub food_id: Option<i64>,
    pub date: String,
    pub kind: FoodKind,
    pub servings: f64,
    #[serde(flatten)]
    pub details: FoodDetails,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FoodEntry {
    pub id: i64,
    #[serde(flatten)]
    pub entry: FoodEntryInput,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GoalDirection {
    Increase,
    Decrease,
    Reach,
}

impl GoalDirection {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Increase => "increase",
            Self::Decrease => "decrease",
            Self::Reach => "reach",
        }
    }
}

impl rusqlite::types::FromSql for GoalDirection {
    fn column_result(value: rusqlite::types::ValueRef<'_>) -> rusqlite::types::FromSqlResult<Self> {
        match value.as_str()? {
            "increase" => Ok(Self::Increase),
            "decrease" => Ok(Self::Decrease),
            "reach" => Ok(Self::Reach),
            _ => Err(rusqlite::types::FromSqlError::InvalidType),
        }
    }
}

/// Where a measurement should go. Only "reach" needs a target.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MeasurementGoal {
    pub direction: GoalDirection,
    pub target: Option<f64>,
}

/// A measured value and its day. Body weight and other `kg` values are kilograms.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MeasuredValue {
    pub date: String,
    pub value: f64,
}

/// Something that is measured, with its two newest values.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MeasurementType {
    pub id: i64,
    /// Fixed name of a built-in type; `None` for the user's own.
    pub key: Option<String>,
    pub name: String,
    pub unit: String,
    pub visible: bool,
    pub entries: i64,
    pub latest: Option<MeasuredValue>,
    pub previous: Option<MeasuredValue>,
    pub goal: Option<MeasurementGoal>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MeasurementInput {
    pub date: String,
    pub value: f64,
    pub notes: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Measurement {
    pub id: i64,
    #[serde(flatten)]
    pub entry: MeasurementInput,
}

/// The type body weight is logged under, and the last weigh-in.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeighIn {
    pub type_id: i64,
    pub latest: Option<MeasuredValue>,
}
