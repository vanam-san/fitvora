//! Progress, records, statistics and goal commands. Days are local `YYYY-MM-DD` text.

use tauri::State;

use crate::database::{Database, goals, progress, statistics};
use crate::error::AppResult;
use crate::models::{
    GoalMetric, Goals, ProgressSet, Records, Statistics, Targets, WorkoutStatistics,
};

#[tauri::command(async)]
pub fn progress_sets(db: State<'_, Database>, exercise_id: i64) -> AppResult<Vec<ProgressSet>> {
    progress::sets(&*db.conn()?, exercise_id)
}

#[tauri::command(async)]
pub fn record_list(db: State<'_, Database>) -> AppResult<Records> {
    progress::records(&*db.conn()?)
}

#[tauri::command(async)]
pub fn statistics_range(
    db: State<'_, Database>,
    from: String,
    to: String,
) -> AppResult<Statistics> {
    statistics::range(&*db.conn()?, &from, &to)
}

#[tauri::command(async)]
pub fn statistics_workout(
    db: State<'_, Database>,
    id: Option<i64>,
) -> AppResult<Option<WorkoutStatistics>> {
    statistics::workout(&*db.conn()?, id)
}

#[tauri::command(async)]
pub fn goal_list(db: State<'_, Database>) -> AppResult<Goals> {
    goals::all(&*db.conn()?)
}

#[tauri::command(async)]
pub fn exercise_goal_set(
    db: State<'_, Database>,
    exercise_id: i64,
    metric: GoalMetric,
    target: Option<f64>,
    today: String,
) -> AppResult<()> {
    goals::set_exercise(&*db.conn()?, exercise_id, metric, target, &today)
}

#[tauri::command(async)]
pub fn targets_set(db: State<'_, Database>, targets: Targets) -> AppResult<()> {
    goals::set_targets(&*db.conn()?, &targets)
}
