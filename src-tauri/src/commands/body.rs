//! Body measurement commands.

use tauri::State;

use crate::database::{Database, body};
use crate::error::AppResult;
use crate::models::{Measurement, MeasurementGoal, MeasurementInput, MeasurementType, WeighIn};

#[tauri::command(async)]
pub fn measurement_types(db: State<'_, Database>) -> AppResult<Vec<MeasurementType>> {
    body::types(&*db.conn()?)
}

#[tauri::command(async)]
pub fn measurement_type_save(
    db: State<'_, Database>,
    id: Option<i64>,
    name: String,
    unit: String,
) -> AppResult<i64> {
    body::save_type(&*db.conn()?, id, &name, &unit)
}

#[tauri::command(async)]
pub fn measurement_type_show(db: State<'_, Database>, id: i64, visible: bool) -> AppResult<()> {
    body::show_type(&*db.conn()?, id, visible)
}

#[tauri::command(async)]
pub fn measurement_type_reorder(db: State<'_, Database>, ids: Vec<i64>) -> AppResult<()> {
    body::reorder_types(&mut *db.conn()?, &ids)
}

#[tauri::command(async)]
pub fn measurement_type_delete(db: State<'_, Database>, id: i64) -> AppResult<()> {
    body::delete_type(&*db.conn()?, id)
}

#[tauri::command(async)]
pub fn measurement_goal_set(
    db: State<'_, Database>,
    id: i64,
    goal: Option<MeasurementGoal>,
    today: String,
) -> AppResult<()> {
    body::set_goal(&*db.conn()?, id, goal, &today)
}

#[tauri::command(async)]
pub fn measurement_list(db: State<'_, Database>, type_id: i64) -> AppResult<Vec<Measurement>> {
    body::list(&*db.conn()?, type_id)
}

#[tauri::command(async)]
pub fn measurement_add(
    db: State<'_, Database>,
    type_id: i64,
    input: MeasurementInput,
) -> AppResult<i64> {
    body::add(&*db.conn()?, type_id, input)
}

#[tauri::command(async)]
pub fn measurement_update(
    db: State<'_, Database>,
    id: i64,
    input: MeasurementInput,
) -> AppResult<()> {
    body::update(&*db.conn()?, id, input)
}

#[tauri::command(async)]
pub fn measurement_delete(db: State<'_, Database>, id: i64) -> AppResult<()> {
    body::delete(&*db.conn()?, id)
}

#[tauri::command(async)]
pub fn weigh_in_last(db: State<'_, Database>) -> AppResult<WeighIn> {
    body::last_weigh_in(&*db.conn()?)
}
