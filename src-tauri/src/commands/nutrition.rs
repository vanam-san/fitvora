//! Food preset and food journal commands.

use tauri::State;

use crate::database::{Database, nutrition};
use crate::error::AppResult;
use crate::models::{Food, FoodDetails, FoodEntry, FoodEntryInput};

#[tauri::command(async)]
pub fn food_list(db: State<'_, Database>) -> AppResult<Vec<Food>> {
    nutrition::list(&*db.conn()?)
}

#[tauri::command(async)]
pub fn food_save(db: State<'_, Database>, id: Option<i64>, input: FoodDetails) -> AppResult<i64> {
    nutrition::save(&*db.conn()?, id, input)
}

#[tauri::command(async)]
pub fn food_delete(db: State<'_, Database>, id: i64) -> AppResult<()> {
    nutrition::delete(&*db.conn()?, id)
}

#[tauri::command(async)]
pub fn food_day(db: State<'_, Database>, date: String) -> AppResult<Vec<FoodEntry>> {
    nutrition::day(&*db.conn()?, &date)
}

#[tauri::command(async)]
pub fn food_entry_get(db: State<'_, Database>, id: i64) -> AppResult<FoodEntry> {
    nutrition::get_entry(&*db.conn()?, id)
}

#[tauri::command(async)]
pub fn food_entry_save(
    db: State<'_, Database>,
    id: Option<i64>,
    input: FoodEntryInput,
) -> AppResult<i64> {
    nutrition::save_entry(&*db.conn()?, id, input)
}

#[tauri::command(async)]
pub fn food_entry_delete(db: State<'_, Database>, id: i64) -> AppResult<()> {
    nutrition::delete_entry(&*db.conn()?, id)
}
