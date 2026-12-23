//! The profile and the dashboards.

use serde_json::Value;
use tauri::State;

use crate::database::{Database, dashboards, profile};
use crate::error::AppResult;
use crate::models::{Dashboard, Profile};

#[tauri::command(async)]
pub fn profile_get(db: State<'_, Database>) -> AppResult<Profile> {
    profile::get(&*db.conn()?)
}

#[tauri::command(async)]
pub fn profile_set(db: State<'_, Database>, profile: Profile) -> AppResult<()> {
    profile::set(&*db.conn()?, &profile)
}

#[tauri::command(async)]
pub fn dashboard_list(db: State<'_, Database>) -> AppResult<Vec<Dashboard>> {
    dashboards::list(&*db.conn()?)
}

#[tauri::command(async)]
pub fn dashboard_save(
    db: State<'_, Database>,
    id: Option<i64>,
    name: String,
    cards: Vec<Value>,
) -> AppResult<i64> {
    dashboards::save(&*db.conn()?, id, &name, &cards)
}

#[tauri::command(async)]
pub fn dashboard_reorder(db: State<'_, Database>, ids: Vec<i64>) -> AppResult<()> {
    dashboards::reorder(&mut *db.conn()?, &ids)
}

#[tauri::command(async)]
pub fn dashboard_delete(db: State<'_, Database>, id: i64) -> AppResult<()> {
    dashboards::delete(&*db.conn()?, id)
}
