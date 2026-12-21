mod commands;
mod database;
mod error;
mod models;

use tauri::Manager;

use database::{DB_FILE_NAME, Database};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_log::Builder::default()
                .level(if cfg!(debug_assertions) {
                    log::LevelFilter::Debug
                } else {
                    log::LevelFilter::Info
                })
                .build(),
        )
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        // Remembers locations the user picked in a dialog across restarts.
        .plugin(tauri_plugin_persisted_scope::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            commands::app::app_info,
            commands::db::kv_load,
            commands::db::kv_set,
            commands::db::kv_remove,
        ])
        .setup(|app| {
            log::info!(
                "{} v{} starting",
                app.package_info().name,
                app.package_info().version
            );

            let db_path = app.path().app_data_dir()?.join(DB_FILE_NAME);
            let db = Database::open(&db_path)?;
            app.manage(db);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
