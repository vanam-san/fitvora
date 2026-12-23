//! Backup, restore, export and import (Settings → Your data).
//!
//! The system file picker gives a location, a `content://` URI on Android. Files are read and
//! written here, so their content never passes through the WebView.

use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::str::FromStr;

use tauri::{AppHandle, Manager, State};
use tauri_plugin_fs::{FilePath, FsExt, OpenOptions};

use crate::database::Database;
use crate::database::backup::{self, Contents, UndoCopy, WorkDir};
use crate::database::transfer::{self, ImportSummary, csv::Table};
use crate::error::{AppError, AppResult};

/// Folder for unfinished exports and restores, emptied when the app starts.
pub fn work_root(app: &AppHandle) -> AppResult<PathBuf> {
    Ok(app.path().app_cache_dir()?.join("transfer"))
}

fn work(app: &AppHandle) -> AppResult<WorkDir> {
    WorkDir::new(&work_root(app)?)
}

fn undo_copy(app: &AppHandle) -> AppResult<UndoCopy> {
    Ok(UndoCopy::new(&app.path().app_data_dir()?))
}

/// Accept only what the system picker returns: on Android a `content://` URI, in a development
/// build on a computer an absolute path outside the app's own folder.
fn check_location(location: &str, data_dir: &Path, android: bool) -> AppResult<()> {
    let path = Path::new(location);
    let allowed = if android {
        location.starts_with("content://")
    } else {
        path.is_absolute()
            && !path.starts_with(data_dir)
            && !path
                .components()
                .any(|c| c == std::path::Component::ParentDir)
    };
    if allowed {
        Ok(())
    } else {
        Err(AppError::Invalid(
            "choose the file with the file picker".into(),
        ))
    }
}

fn open(app: &AppHandle, location: &str, write: bool) -> AppResult<File> {
    check_location(
        location,
        &app.path().app_data_dir()?,
        cfg!(target_os = "android"),
    )?;
    let Ok(path) = FilePath::from_str(location);
    let mut options = OpenOptions::new();
    if write {
        options.write(true).create(true).truncate(true);
    } else {
        options.read(true);
    }
    app.fs().open(path, options).map_err(|e| {
        log::error!("opening a picked file failed: {e}");
        AppError::Rejected("The file could not be opened.".into())
    })
}

fn save(app: &AppHandle, target: &str, mut content: impl Read) -> AppResult<()> {
    let mut out = open(app, target, true)?;
    io::copy(&mut content, &mut out)?;
    out.flush()?;
    // Some storage apps hand out files that cannot be synced; the data is written.
    if let Err(e) = out.sync_all() {
        log::debug!("sync after saving: {e}");
    }
    Ok(())
}

#[tauri::command(async)]
pub fn backup_save(app: AppHandle, db: State<'_, Database>, target: String) -> AppResult<()> {
    let work = work(&app)?;
    let copy = work.join("backup.db");
    backup::write(&*db.conn()?, &copy)?;
    save(&app, &target, File::open(&copy)?)
}

/// Check a picked backup and say what it holds.
#[tauri::command(async)]
pub fn backup_inspect(app: AppHandle, source: String) -> AppResult<Contents> {
    let work = work(&app)?;
    backup::contents(&backup::stage(&mut open(&app, &source, false)?, &work)?)
}

/// Replace all data with a picked backup.
#[tauri::command(async)]
pub fn backup_restore(app: AppHandle, db: State<'_, Database>, source: String) -> AppResult<()> {
    let work = work(&app)?;
    let staged = backup::stage(&mut open(&app, &source, false)?, &work)?;
    let mut conn = db.conn()?;
    backup::check_no_workout(&conn)?;
    undo_copy(&app)?.around(&mut conn, |live| backup::restore(live, &staged))
}

/// When the copy for "Undo" was made, in Unix milliseconds.
#[tauri::command(async)]
pub fn undo_status(app: AppHandle) -> AppResult<Option<u64>> {
    Ok(undo_copy(&app)?.made_at())
}

/// Put back the data from before the last restore or import.
#[tauri::command(async)]
pub fn undo_restore(app: AppHandle, db: State<'_, Database>) -> AppResult<()> {
    let work = work(&app)?;
    let mut conn = db.conn()?;
    backup::check_no_workout(&conn)?;
    undo_copy(&app)?.undo(&mut conn, &work)
}

#[tauri::command(async)]
pub fn export_json(app: AppHandle, db: State<'_, Database>, target: String) -> AppResult<()> {
    let json = transfer::to_json(&*db.conn()?, &app.package_info().version.to_string())?;
    save(&app, &target, json.as_slice())
}

#[tauri::command(async)]
pub fn export_csv(
    app: AppHandle,
    db: State<'_, Database>,
    table: Table,
    target: String,
) -> AppResult<()> {
    let csv = transfer::csv::write(&*db.conn()?, table)?;
    save(&app, &target, csv.as_slice())
}

fn read_import(app: &AppHandle, source: &str) -> AppResult<Vec<u8>> {
    let mut bytes = Vec::new();
    backup::copy_limited(
        &mut open(app, source, false)?,
        &mut bytes,
        transfer::MAX_IMPORT_BYTES,
    )?;
    Ok(bytes)
}

/// Do the import and take it back, to show what it would add.
#[tauri::command(async)]
pub fn import_inspect(
    app: AppHandle,
    db: State<'_, Database>,
    source: String,
) -> AppResult<ImportSummary> {
    let bytes = read_import(&app, &source)?;
    let mut conn = db.conn()?;
    let data = transfer::parse(&conn, &bytes)?;
    let tx = conn.transaction()?;
    let summary = transfer::merge(&tx, &data)?;
    tx.rollback()?;
    Ok(summary)
}

#[tauri::command(async)]
pub fn import_apply(
    app: AppHandle,
    db: State<'_, Database>,
    source: String,
) -> AppResult<ImportSummary> {
    let bytes = read_import(&app, &source)?;
    let mut conn = db.conn()?;
    backup::check_no_workout(&conn)?;
    let data = transfer::parse(&conn, &bytes)?;
    undo_copy(&app)?.around(&mut conn, |live| {
        let tx = live.transaction()?;
        let summary = transfer::merge(&tx, &data)?;
        tx.commit()?;
        Ok(summary)
    })
}

/// Remove what an export or restore left behind when the app was closed halfway.
pub fn clean_up(app: &AppHandle) {
    if let Ok(root) = work_root(app)
        && root.exists()
        && let Err(e) = fs::remove_dir_all(&root)
    {
        log::warn!("could not empty {}: {e}", root.display());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_picked_locations_are_opened() {
        let data = Path::new("/data/app");
        let check = |location, android| check_location(location, data, android).is_ok();
        assert!(check("content://com.android.providers/document/1", true));
        assert!(!check("/sdcard/Download/a.db", true));
        assert!(!check("file:///data/app/fitvora.db", true));
        assert!(check("/home/me/a.db", false));
        assert!(!check("/data/app/fitvora.db", false));
        assert!(!check("/home/../data/app/fitvora.db", false));
        assert!(!check("a.db", false));
    }
}
