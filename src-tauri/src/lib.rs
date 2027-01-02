mod commands;
mod database;
mod error;
mod models;
mod share;
mod steps;
mod system_bars;

use tauri::Manager;

use database::{DB_FILE_NAME, Database};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // First of all plugins: a second start shows the open window, so that two copies of the app
    // never write to the same database.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }));
    builder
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
        .plugin(share::init())
        .plugin(steps::init())
        .plugin(system_bars::init())
        .invoke_handler(tauri::generate_handler![
            commands::app::app_info,
            commands::db::kv_load,
            commands::db::kv_set,
            commands::db::kv_remove,
            commands::exercises::exercise_library,
            commands::exercises::exercise_create,
            commands::exercises::exercise_update,
            commands::exercises::exercise_set_favourite,
            commands::exercises::exercise_usage,
            commands::exercises::exercise_delete,
            commands::exercises::category_create,
            commands::exercises::category_update,
            commands::exercises::category_delete,
            commands::exercises::category_reorder,
            commands::routines::routine_list,
            commands::routines::routine_get,
            commands::routines::routine_save,
            commands::routines::routine_duplicate,
            commands::routines::routine_usage,
            commands::routines::routine_delete,
            commands::routines::routine_reorder,
            commands::plan::plan_get,
            commands::plan::plan_save,
            commands::plan::plan_dates,
            commands::plan::plan_skip,
            commands::plan::plan_swap,
            commands::plan::plan_clear_change,
            commands::workouts::workout_current,
            commands::workouts::workout_get,
            commands::workouts::workout_overview,
            commands::workouts::workout_history,
            commands::workouts::workout_history_page,
            commands::workouts::workout_last,
            commands::workouts::workout_start,
            commands::workouts::workout_start_planned,
            commands::workouts::workout_save,
            commands::workouts::workout_pause,
            commands::workouts::workout_rest,
            commands::workouts::workout_finish,
            commands::workouts::workout_records,
            commands::workouts::workout_copy,
            commands::workouts::workout_move,
            commands::workouts::workout_delete,
            commands::nutrition::food_list,
            commands::nutrition::food_save,
            commands::nutrition::food_delete,
            commands::nutrition::food_day,
            commands::nutrition::food_entry_get,
            commands::nutrition::food_entry_save,
            commands::nutrition::food_entry_delete,
            commands::nutrition::meal_list,
            commands::nutrition::meal_save,
            commands::nutrition::meal_delete,
            commands::nutrition::meal_log,
            commands::body::measurement_types,
            commands::body::measurement_type_save,
            commands::body::measurement_type_show,
            commands::body::measurement_type_reorder,
            commands::body::measurement_type_delete,
            commands::body::measurement_goal_set,
            commands::body::measurement_list,
            commands::body::measurement_add,
            commands::body::measurement_update,
            commands::body::measurement_delete,
            commands::body::weigh_in_last,
            commands::insights::progress_sets,
            commands::insights::record_list,
            commands::insights::statistics_range,
            commands::insights::statistics_workout,
            commands::insights::goal_list,
            commands::insights::exercise_goal_set,
            commands::insights::targets_set,
            commands::profile::profile_get,
            commands::profile::profile_set,
            commands::profile::dashboard_list,
            commands::profile::dashboard_save,
            commands::profile::dashboard_reorder,
            commands::profile::dashboard_delete,
            commands::steps::steps_sync,
            commands::steps::steps_turn,
            commands::steps::steps_pause,
            commands::steps::steps_open_settings,
            commands::steps::steps_dismiss,
            commands::steps::steps_days,
            commands::steps::steps_hours,
            commands::steps::steps_correct,
            commands::data::backup_save,
            commands::data::backup_inspect,
            commands::data::backup_restore,
            commands::data::undo_status,
            commands::data::undo_restore,
            commands::data::export_json,
            commands::data::export_csv,
            commands::data::import_inspect,
            commands::data::import_apply,
            commands::app::share_text,
            commands::app::system_bars_dark,
        ])
        .setup(|app| {
            log::info!(
                "{} v{} starting",
                app.package_info().name,
                app.package_info().version
            );

            let db_path = app.path().app_data_dir()?.join(DB_FILE_NAME);
            commands::data::clean_up(app.handle());
            let db = Database::open(&db_path)?;
            app.manage(db);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
