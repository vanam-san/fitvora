//! Backup, restore, export and import (Settings → Your data).
//!
//! The system file picker gives a location, a `content://` URI on Android. Files are read and
//! written here, so their content never passes through the WebView.

use std::fs::{self, File};
#[cfg(mobile)]
use std::io::Write;
use std::io::{self, Read};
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

/// The real place of a file, also of one that is still to be written: without links, and on
/// Windows in the spelling of the file system, where upper and lower case are the same.
fn resolve(path: &Path) -> PathBuf {
    path.canonicalize()
        .or_else(|e| match (path.parent(), path.file_name()) {
            (Some(dir), Some(name)) => Ok(dir.canonicalize()?.join(name)),
            _ => Err(e),
        })
        .unwrap_or_else(|_| path.to_owned())
}

/// Accept only what the system picker returns: on Android a `content://` URI, on a computer an
/// absolute path outside the app's own folder, where a backup could overwrite the database.
fn check_location(location: &str, data_dir: &Path, android: bool) -> AppResult<()> {
    let path = Path::new(location);
    let allowed = if android {
        location.starts_with("content://")
    } else {
        path.is_absolute()
            && !path
                .components()
                .any(|c| c == std::path::Component::ParentDir)
            && !resolve(path).starts_with(resolve(data_dir))
    };
    if allowed { Ok(()) } else { Err(not_picked()) }
}

fn check(app: &AppHandle, location: &str) -> AppResult<()> {
    check_location(
        location,
        &app.path().app_data_dir()?,
        cfg!(target_os = "android"),
    )?;
    // The file picker adds what the user picks to this scope.
    #[cfg(desktop)]
    if !app.fs_scope().is_allowed(location) {
        return Err(not_picked());
    }
    Ok(())
}

fn not_picked() -> AppError {
    AppError::Invalid("choose the file with the file picker".into())
}

fn not_opened(e: io::Error) -> AppError {
    log::error!("opening a picked file failed: {e}");
    AppError::Rejected("The file could not be opened.".into())
}

fn open(app: &AppHandle, location: &str, write: bool) -> AppResult<File> {
    check(app, location)?;
    let Ok(path) = FilePath::from_str(location);
    let mut options = OpenOptions::new();
    if write {
        options.write(true).create(true).truncate(true);
    } else {
        options.read(true);
    }
    app.fs().open(path, options).map_err(not_opened)
}

/// Write the whole file beside `target` first, so a full disk or a pulled-out stick leaves the
/// backup that was there as it was.
#[cfg_attr(mobile, allow(dead_code))]
fn replace_file(target: &Path, mut content: impl Read) -> AppResult<()> {
    let target = resolve(target);
    let mut part = target.clone().into_os_string();
    part.push(".fitvora-part");
    let mut out = File::create(&part).map_err(not_opened)?;
    let written = io::copy(&mut content, &mut out).and_then(|_| out.sync_all());
    drop(out);
    written
        .and_then(|()| fs::rename(&part, &target))
        .inspect_err(|_| {
            let _ = fs::remove_file(&part);
        })?;
    Ok(())
}

#[cfg(desktop)]
fn save(app: &AppHandle, target: &str, content: impl Read) -> AppResult<()> {
    check(app, target)?;
    replace_file(Path::new(target), content)
}

#[cfg(mobile)]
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
        let check = |location| check_location(location, data, true).is_ok();
        assert!(check("content://com.android.providers/document/1"));
        assert!(!check("/sdcard/Download/a.db"));
        assert!(!check("file:///data/app/fitvora.db"));
    }

    #[test]
    fn a_failed_save_keeps_the_file_that_was_there() {
        struct Fails;
        impl Read for Fails {
            fn read(&mut self, _: &mut [u8]) -> io::Result<usize> {
                Err(io::Error::other("disk full"))
            }
        }
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("Größe 1.db");
        replace_file(&file, &b"old"[..]).unwrap();
        assert!(replace_file(&file, (&b"new"[..]).chain(Fails)).is_err());
        assert_eq!(fs::read(&file).unwrap(), b"old");
        replace_file(&file, &b"new"[..]).unwrap();
        assert_eq!(fs::read(&file).unwrap(), b"new");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn a_computer_never_opens_the_apps_own_folder() {
        let dir = tempfile::tempdir().unwrap();
        let data = dir.path().join("Fitvora Data");
        let other = dir.path().join("other");
        fs::create_dir_all(&data).unwrap();
        fs::create_dir_all(&other).unwrap();
        fs::write(data.join("fitvora.db"), "x").unwrap();
        let check = |path: PathBuf| check_location(path.to_str().unwrap(), &data, false).is_ok();

        assert!(check(other.join("new.db")));
        assert!(!check(data.join("fitvora.db")));
        assert!(!check(data.join("new.db")));
        assert!(!check(
            other.join("..").join("Fitvora Data").join("fitvora.db")
        ));
        assert!(!check(PathBuf::from("a.db")));
        #[cfg(windows)]
        for spelling in ["FITVORA DATA", "fitvora data"] {
            assert!(!check(dir.path().join(spelling).join("fitvora.db")));
            assert!(!check(dir.path().join(spelling).join("new.db")));
        }
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(&data, other.join("link")).unwrap();
            assert!(!check(other.join("link").join("fitvora.db")));
            std::os::unix::fs::symlink(data.join("fitvora.db"), other.join("a.db")).unwrap();
            assert!(!check(other.join("a.db")));
        }
    }
}
