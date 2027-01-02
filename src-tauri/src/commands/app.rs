use serde::Serialize;

use crate::error::AppResult;
use crate::{share, system_bars};

/// Static information about the running application and host platform.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub identifier: String,
    pub os: &'static str,
    pub family: &'static str,
    pub arch: &'static str,
    pub debug: bool,
}

#[tauri::command]
pub fn app_info(app: tauri::AppHandle) -> AppInfo {
    let config = app.config();
    AppInfo {
        name: config
            .product_name
            .clone()
            .unwrap_or_else(|| app.package_info().name.clone()),
        version: app.package_info().version.to_string(),
        identifier: config.identifier.clone(),
        os: std::env::consts::OS,
        family: std::env::consts::FAMILY,
        arch: std::env::consts::ARCH,
        debug: cfg!(debug_assertions),
    }
}

/// Open Android's share sheet with a text.
#[tauri::command(async)]
pub fn share_text(app: tauri::AppHandle, text: String) -> AppResult<()> {
    share::text(&app, &text)
}

/// Match the icons of Android's status and navigation bars to the theme of the app.
#[tauri::command(async)]
pub fn system_bars_dark(app: tauri::AppHandle, dark: bool) -> AppResult<()> {
    system_bars::set_dark(&app, dark)
}
