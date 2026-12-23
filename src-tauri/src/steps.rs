//! The step counter of the phone (`StepPlugin.kt`). It counts in a service of its own and keeps
//! its numbers until [`sync`] has copied them into the database.

use serde::{Deserialize, Serialize};
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Runtime};

use crate::error::{AppError, AppResult};
use crate::models::{CountedHour, StepStatus};

#[cfg(target_os = "android")]
struct Counter<R: Runtime>(tauri::plugin::PluginHandle<R>);

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    let builder = Builder::new("steps");
    #[cfg(target_os = "android")]
    let builder = builder.setup(|app, api| {
        use tauri::Manager;
        app.manage(Counter(
            api.register_android_plugin("dev.vanam.fitvora", "StepPlugin")?,
        ));
        Ok(())
    });
    builder.build()
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    #[serde(flatten)]
    pub status: StepStatus,
    /// Hours that changed since they were last acknowledged.
    pub hours: Vec<CountedHour>,
}

/// What the notification needs from the database.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Config {
    pub goal: Option<i64>,
    pub day: String,
    pub correction: i64,
}

#[cfg(target_os = "android")]
fn call<R: Runtime, T: serde::de::DeserializeOwned>(
    app: &AppHandle<R>,
    command: &str,
    args: impl Serialize,
) -> AppResult<T> {
    use tauri::Manager;
    app.state::<Counter<R>>()
        .0
        .run_mobile_plugin(command, args)
        .map_err(|e| {
            log::error!("step counter: {command} failed: {e}");
            AppError::Rejected("The step counter did not answer.".into())
        })
}

#[cfg(not(target_os = "android"))]
fn call<R: Runtime, T>(_app: &AppHandle<R>, _command: &str, _args: impl Serialize) -> AppResult<T> {
    Err(AppError::Rejected(
        "Counting steps needs the Android app.".into(),
    ))
}

/// `None` where there is no counter, as on a computer.
pub fn report<R: Runtime>(app: &AppHandle<R>) -> AppResult<Option<Report>> {
    if cfg!(target_os = "android") {
        call(app, "report", ()).map(Some)
    } else {
        Ok(None)
    }
}

pub fn acknowledge<R: Runtime>(app: &AppHandle<R>, hours: &[CountedHour]) -> AppResult<()> {
    call(app, "acknowledge", serde_json::json!({ "hours": hours }))
}

pub fn configure<R: Runtime>(app: &AppHandle<R>, config: &Config) -> AppResult<()> {
    call(app, "configure", config)
}

/// Asks for the permission first when it is missing. False when the person refuses.
pub fn turn<R: Runtime>(app: &AppHandle<R>, on: bool) -> AppResult<bool> {
    #[derive(Deserialize)]
    struct Answer {
        on: bool,
    }
    let answer: Answer = call(app, if on { "start" } else { "stop" }, ())?;
    Ok(answer.on == on)
}

pub fn pause<R: Runtime>(app: &AppHandle<R>, paused: bool, until_ms: Option<i64>) -> AppResult<()> {
    call(
        app,
        "pause",
        serde_json::json!({ "paused": paused, "untilMs": until_ms }),
    )
}

/// "battery" or "app": the page of the phone's settings to open.
pub fn open_settings<R: Runtime>(app: &AppHandle<R>, page: &str) -> AppResult<()> {
    call(app, "openSettings", serde_json::json!({ "page": page }))
}

/// The note that counting was interrupted has been read.
pub fn dismiss<R: Runtime>(app: &AppHandle<R>) -> AppResult<()> {
    call(app, "dismiss", ())
}
