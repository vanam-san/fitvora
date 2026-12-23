//! Steps: the counter of the phone and the days in the database. Days are local `YYYY-MM-DD` text.

use tauri::{AppHandle, State};

use crate::database::{Database, goals, steps as stored};
use crate::error::{AppError, AppResult};
use crate::models::{StepDay, StepStatus};
use crate::steps;

/// Copy new steps into the database and say how the counter is doing.
#[tauri::command(async)]
pub fn steps_sync(app: AppHandle, db: State<'_, Database>, today: String) -> AppResult<StepStatus> {
    let Some(report) = steps::report(&app)? else {
        return Ok(StepStatus::default());
    };
    // The database is not locked while the phone answers.
    let config = {
        let mut conn = db.conn()?;
        stored::take(&mut conn, &report.hours)?;
        steps::Config {
            goal: goals::all(&conn)?.targets.steps_per_day,
            correction: stored::correction(&conn, &today)?,
            day: today,
        }
    };
    if !report.hours.is_empty() {
        steps::acknowledge(&app, &report.hours)?;
    }
    if report.status.on {
        steps::configure(&app, &config)?;
    }
    Ok(report.status)
}

/// False when the permission was refused.
#[tauri::command(async)]
pub fn steps_turn(app: AppHandle, on: bool) -> AppResult<bool> {
    steps::turn(&app, on)
}

#[tauri::command(async)]
pub fn steps_pause(app: AppHandle, paused: bool, until_ms: Option<i64>) -> AppResult<()> {
    steps::pause(&app, paused, until_ms)
}

#[tauri::command(async)]
pub fn steps_open_settings(app: AppHandle, page: String) -> AppResult<()> {
    if !["battery", "app"].contains(&page.as_str()) {
        return Err(AppError::Invalid("unknown settings page".into()));
    }
    steps::open_settings(&app, &page)
}

#[tauri::command(async)]
pub fn steps_dismiss(app: AppHandle) -> AppResult<()> {
    steps::dismiss(&app)
}

#[tauri::command(async)]
pub fn steps_days(db: State<'_, Database>, from: String, to: String) -> AppResult<Vec<StepDay>> {
    stored::days(&*db.conn()?, &from, &to)
}

#[tauri::command(async)]
pub fn steps_hours(db: State<'_, Database>, day: String) -> AppResult<Vec<i64>> {
    stored::hours(&*db.conn()?, &day)
}

/// Set the total of a day by hand; null goes back to the counted steps.
#[tauri::command(async)]
pub fn steps_correct(
    db: State<'_, Database>,
    day: String,
    steps: Option<i64>,
    today: String,
) -> AppResult<()> {
    stored::correct(&*db.conn()?, &day, steps, &today)
}
