//! Food preset, meal preset and food journal commands.

use tauri::State;

use crate::database::{Database, nutrition};
use crate::error::AppResult;
use crate::models::{Food, FoodDetails, FoodEntry, FoodEntryInput, Meal, MealInput};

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

#[tauri::command(async)]
pub fn meal_list(db: State<'_, Database>) -> AppResult<Vec<Meal>> {
    nutrition::list_meals(&*db.conn()?)
}

#[tauri::command(async)]
pub fn meal_save(db: State<'_, Database>, id: Option<i64>, input: MealInput) -> AppResult<i64> {
    nutrition::save_meal(&mut *db.conn()?, id, input)
}

#[tauri::command(async)]
pub fn meal_delete(db: State<'_, Database>, id: i64) -> AppResult<()> {
    nutrition::delete_meal(&*db.conn()?, id)
}

#[tauri::command(async)]
pub fn meal_log(db: State<'_, Database>, id: i64, date: String) -> AppResult<()> {
    nutrition::log_meal(&*db.conn()?, id, &date)
}
