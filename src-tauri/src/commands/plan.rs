//! Weekly plan commands. Dates are local `YYYY-MM-DD` days sent by the frontend.

use tauri::State;

use crate::database::{Database, plan};
use crate::error::AppResult;
use crate::models::{PlanDate, WeeklyPlan};

#[tauri::command(async)]
pub fn plan_get(db: State<'_, Database>) -> AppResult<WeeklyPlan> {
    plan::get(&*db.conn()?)
}

#[tauri::command(async)]
pub fn plan_save(db: State<'_, Database>, plan: WeeklyPlan) -> AppResult<()> {
    plan::save(&mut *db.conn()?, &plan)
}

#[tauri::command(async)]
pub fn plan_dates(db: State<'_, Database>, from: String, count: i64) -> AppResult<Vec<PlanDate>> {
    plan::dates(&*db.conn()?, &from, count)
}

#[tauri::command(async)]
pub fn plan_skip(db: State<'_, Database>, date: String) -> AppResult<()> {
    plan::change(&*db.conn()?, &date, None)
}

#[tauri::command(async)]
pub fn plan_swap(db: State<'_, Database>, date: String, routine_id: i64) -> AppResult<()> {
    plan::change(&*db.conn()?, &date, Some(routine_id))
}

#[tauri::command(async)]
pub fn plan_clear_change(db: State<'_, Database>, date: String) -> AppResult<()> {
    plan::clear_change(&*db.conn()?, &date)
}
