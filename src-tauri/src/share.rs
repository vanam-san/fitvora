//! Hands text the user chose to share to Android's share sheet
//! (`SharePlugin.kt`). Fitvora itself sends nothing.

use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Runtime};

use crate::error::{AppError, AppResult};

#[cfg(target_os = "android")]
struct Share<R: Runtime>(tauri::plugin::PluginHandle<R>);

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    let builder = Builder::new("share");
    #[cfg(target_os = "android")]
    let builder = builder.setup(|app, api| {
        use tauri::Manager;
        app.manage(Share(
            api.register_android_plugin("dev.vanam.fitvora", "SharePlugin")?,
        ));
        Ok(())
    });
    builder.build()
}

#[cfg(target_os = "android")]
pub fn text<R: Runtime>(app: &AppHandle<R>, text: &str) -> AppResult<()> {
    use tauri::Manager;
    app.state::<Share<R>>()
        .0
        .run_mobile_plugin::<()>("shareText", serde_json::json!({ "text": text }))
        .map_err(|e| {
            log::error!("sharing failed: {e}");
            AppError::Rejected("Android could not open the share menu.".into())
        })
}

#[cfg(not(target_os = "android"))]
pub fn text<R: Runtime>(_app: &AppHandle<R>, _text: &str) -> AppResult<()> {
    Err(AppError::Rejected(
        "A share menu needs the Android app.".into(),
    ))
}
