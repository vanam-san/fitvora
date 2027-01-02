//! Colours the icons of Android's status and navigation bars for the theme of the app
//! (`SystemBarsPlugin.kt`), which can differ from the theme of the phone.

use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Runtime};

use crate::error::AppResult;

#[cfg(target_os = "android")]
struct SystemBars<R: Runtime>(tauri::plugin::PluginHandle<R>);

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    let builder = Builder::new("system-bars");
    #[cfg(target_os = "android")]
    let builder = builder.setup(|app, api| {
        use tauri::Manager;
        app.manage(SystemBars(api.register_android_plugin(
            "dev.vanam.fitvora",
            "SystemBarsPlugin",
        )?));
        Ok(())
    });
    builder.build()
}

#[cfg(target_os = "android")]
pub fn set_dark<R: Runtime>(app: &AppHandle<R>, dark: bool) -> AppResult<()> {
    use tauri::Manager;
    app.state::<SystemBars<R>>()
        .0
        .run_mobile_plugin::<()>("setDark", serde_json::json!({ "dark": dark }))
        .map_err(|e| {
            log::error!("colouring the system bars failed: {e}");
            crate::error::AppError::Rejected("Android did not change the status bar.".into())
        })
}

/// Only Android draws its bars over the app.
#[cfg(not(target_os = "android"))]
pub fn set_dark<R: Runtime>(_app: &AppHandle<R>, _dark: bool) -> AppResult<()> {
    Ok(())
}
