//! Routine commands.

use tauri::State;

use crate::database::{Database, routines};
use crate::error::AppResult;
use crate::models::{Routine, RoutineInput, RoutineSummary, RoutineUsage};

#[tauri::command(async)]
pub fn routine_list(db: State<'_, Database>) -> AppResult<Vec<RoutineSummary>> {
    routines::list(&*db.conn()?)
}

#[tauri::command(async)]
pub fn routine_get(db: State<'_, Database>, id: i64) -> AppResult<Routine> {
    routines::get(&*db.conn()?, id)
}

#[tauri::command(async)]
pub fn routine_save(
    db: State<'_, Database>,
    id: Option<i64>,
    input: RoutineInput,
) -> AppResult<i64> {
    routines::save(&mut *db.conn()?, id, input)
}

#[tauri::command(async)]
pub fn routine_duplicate(db: State<'_, Database>, id: i64) -> AppResult<i64> {
    routines::duplicate(&mut *db.conn()?, id)
}

#[tauri::command(async)]
pub fn routine_usage(db: State<'_, Database>, id: i64, today: String) -> AppResult<RoutineUsage> {
    routines::usage(&*db.conn()?, id, &today)
}

#[tauri::command(async)]
pub fn routine_delete(db: State<'_, Database>, id: i64) -> AppResult<()> {
    routines::delete(&*db.conn()?, id)
}

#[tauri::command(async)]
pub fn routine_reorder(db: State<'_, Database>, ids: Vec<i64>) -> AppResult<()> {
    routines::reorder(&mut *db.conn()?, &ids)
}
