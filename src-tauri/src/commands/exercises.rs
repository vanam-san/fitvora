//! Exercise library commands.

use tauri::State;

use crate::database::{Database, exercises};
use crate::error::AppResult;
use crate::models::{ExerciseInput, ExerciseLibrary};

#[tauri::command(async)]
pub fn exercise_library(db: State<'_, Database>) -> AppResult<ExerciseLibrary> {
    exercises::library(&*db.conn()?)
}

#[tauri::command(async)]
pub fn exercise_create(db: State<'_, Database>, input: ExerciseInput) -> AppResult<i64> {
    exercises::create(&*db.conn()?, input)
}

#[tauri::command(async)]
pub fn exercise_update(db: State<'_, Database>, id: i64, input: ExerciseInput) -> AppResult<()> {
    exercises::update(&*db.conn()?, id, input)
}

#[tauri::command(async)]
pub fn exercise_set_favourite(db: State<'_, Database>, id: i64, favourite: bool) -> AppResult<()> {
    exercises::set_favourite(&*db.conn()?, id, favourite)
}

#[tauri::command(async)]
pub fn exercise_usage(db: State<'_, Database>, id: i64) -> AppResult<Vec<String>> {
    exercises::usage(&*db.conn()?, id)
}

#[tauri::command(async)]
pub fn exercise_delete(db: State<'_, Database>, id: i64) -> AppResult<()> {
    exercises::delete(&mut *db.conn()?, id)
}

#[tauri::command(async)]
pub fn category_create(db: State<'_, Database>, name: String, colour: String) -> AppResult<i64> {
    exercises::create_category(&*db.conn()?, &name, &colour)
}

#[tauri::command(async)]
pub fn category_update(
    db: State<'_, Database>,
    id: i64,
    name: String,
    colour: String,
) -> AppResult<()> {
    exercises::update_category(&*db.conn()?, id, &name, &colour)
}

#[tauri::command(async)]
pub fn category_delete(db: State<'_, Database>, id: i64) -> AppResult<()> {
    exercises::delete_category(&*db.conn()?, id)
}

#[tauri::command(async)]
pub fn category_reorder(db: State<'_, Database>, ids: Vec<i64>) -> AppResult<()> {
    exercises::reorder_categories(&mut *db.conn()?, &ids)
}
