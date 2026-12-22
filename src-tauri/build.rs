/// App commands listed here get generated `allow-<command>` permissions. Once an
/// app manifest is declared, a command is only callable from a window whose
/// capability grants it (see `capabilities/*.json`).
const COMMANDS: &[&str] = &[
    "app_info",
    "kv_load",
    "kv_set",
    "kv_remove",
    "exercise_library",
    "exercise_create",
    "exercise_update",
    "exercise_set_favourite",
    "exercise_usage",
    "exercise_delete",
    "category_create",
    "category_update",
    "category_delete",
    "category_reorder",
    "routine_list",
    "routine_get",
    "routine_save",
    "routine_duplicate",
    "routine_usage",
    "routine_delete",
    "routine_reorder",
    "plan_get",
    "plan_save",
    "plan_dates",
    "plan_skip",
    "plan_swap",
    "plan_clear_change",
    "workout_current",
    "workout_get",
    "workout_overview",
    "workout_history",
    "workout_history_page",
    "workout_last",
    "workout_start",
    "workout_start_planned",
    "workout_save",
    "workout_pause",
    "workout_rest",
    "workout_finish",
    "workout_records",
    "workout_copy",
    "workout_move",
    "workout_delete",
    "food_list",
    "food_save",
    "food_delete",
    "food_day",
    "food_entry_get",
    "food_entry_save",
    "food_entry_delete",
    "share_text",
];

fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(COMMANDS)),
    )
    .expect("failed to run tauri-build");
}
