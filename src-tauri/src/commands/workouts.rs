//! Workout commands. Days are local `YYYY-MM-DD` text sent by the frontend; the clock is the
//! phone's, read here.

use std::time::{SystemTime, UNIX_EPOCH};

use tauri::State;

use crate::database::{Database, workouts};
use crate::error::AppResult;
use crate::models::{
    HistoryFilter, HistoryPage, LastPerformance, Workout, WorkoutInput, WorkoutRecord,
    WorkoutSummary,
};

const HISTORY_PAGE: usize = 30;

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_millis() as i64)
}

#[tauri::command(async)]
pub fn workout_current(db: State<'_, Database>) -> AppResult<Option<Workout>> {
    workouts::current(&*db.conn()?)
}

#[tauri::command(async)]
pub fn workout_get(db: State<'_, Database>, id: i64) -> AppResult<Workout> {
    workouts::get(&*db.conn()?, id)
}

#[tauri::command(async)]
pub fn workout_overview(db: State<'_, Database>, today: String) -> AppResult<Vec<WorkoutSummary>> {
    workouts::overview(&*db.conn()?, &today)
}

#[tauri::command(async)]
pub fn workout_history(
    db: State<'_, Database>,
    from: String,
    to: String,
    filter: HistoryFilter,
) -> AppResult<Vec<WorkoutSummary>> {
    workouts::history(&*db.conn()?, &from, &to, filter)
}

#[tauri::command(async)]
pub fn workout_history_page(
    db: State<'_, Database>,
    before: Option<i64>,
    filter: HistoryFilter,
) -> AppResult<HistoryPage> {
    workouts::history_page(&*db.conn()?, before, filter, HISTORY_PAGE)
}

#[tauri::command(async)]
pub fn workout_last(
    db: State<'_, Database>,
    exercise_ids: Vec<i64>,
) -> AppResult<Vec<LastPerformance>> {
    workouts::last_performances(&*db.conn()?, &exercise_ids)
}

#[tauri::command(async)]
pub fn workout_start(
    db: State<'_, Database>,
    routine_id: Option<i64>,
    today: String,
) -> AppResult<i64> {
    workouts::start(&mut *db.conn()?, routine_id, &today, now_ms())
}

#[tauri::command(async)]
pub fn workout_start_planned(db: State<'_, Database>, id: i64, today: String) -> AppResult<()> {
    workouts::start_planned(&mut *db.conn()?, id, &today, now_ms())
}

#[tauri::command(async)]
pub fn workout_save(db: State<'_, Database>, id: i64, input: WorkoutInput) -> AppResult<Vec<i64>> {
    workouts::save(&mut *db.conn()?, id, &input)
}

#[tauri::command(async)]
pub fn workout_pause(db: State<'_, Database>, id: i64, paused: bool) -> AppResult<()> {
    workouts::set_paused(&*db.conn()?, id, paused, now_ms())
}

#[tauri::command(async)]
pub fn workout_rest(db: State<'_, Database>, id: i64, ends_at: Option<i64>) -> AppResult<()> {
    workouts::set_rest(&*db.conn()?, id, ends_at)
}

#[tauri::command(async)]
pub fn workout_finish(db: State<'_, Database>, id: i64) -> AppResult<()> {
    workouts::finish(&mut *db.conn()?, id, now_ms())
}

#[tauri::command(async)]
pub fn workout_records(db: State<'_, Database>, id: i64) -> AppResult<Vec<WorkoutRecord>> {
    workouts::records(&*db.conn()?, id)
}

#[tauri::command(async)]
pub fn workout_copy(
    db: State<'_, Database>,
    id: i64,
    date: String,
    today: String,
) -> AppResult<i64> {
    workouts::copy(&mut *db.conn()?, id, &date, &today)
}

#[tauri::command(async)]
pub fn workout_move(
    db: State<'_, Database>,
    id: i64,
    date: String,
    today: String,
) -> AppResult<()> {
    workouts::move_to(&*db.conn()?, id, &date, &today)
}

#[tauri::command(async)]
pub fn workout_delete(db: State<'_, Database>, id: i64) -> AppResult<()> {
    workouts::delete(&*db.conn()?, id)
}
