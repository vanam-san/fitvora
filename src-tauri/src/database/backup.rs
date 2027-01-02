//! Backup and restore: a backup is one SQLite file with everything in the database.
//!
//! A picked file is copied to a private folder first ([`stage`]), checked there and brought up to
//! the current schema. Only then does [`restore`] copy it over the open database, in one SQLite
//! transaction, so a failure leaves the data as it was.

use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::UNIX_EPOCH;

use rusqlite::backup::{Backup, StepResult};
use rusqlite::{Connection, OpenFlags};
use serde::Serialize;

use super::migrations::{self, MIGRATIONS};
use crate::error::{AppError, AppResult};

const HEADER: &[u8] = b"SQLite format 3\0";
/// Far above years of logging; stops a wrong pick from filling the device.
pub const MAX_BACKUP_BYTES: u64 = 512 * 1024 * 1024;

/// What a backup holds, shown before it replaces the data.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Contents {
    pub workouts: i64,
    pub routines: i64,
    pub food_entries: i64,
    pub measurements: i64,
    pub step_days: i64,
    /// Newest day with a finished workout, food, a measurement or steps.
    pub last_date: Option<String>,
}

pub fn contents(conn: &Connection) -> AppResult<Contents> {
    Ok(conn.query_row(
        "SELECT (SELECT count(*) FROM workouts), (SELECT count(*) FROM routines),
           (SELECT count(*) FROM food_entries), (SELECT count(*) FROM measurements),
           (SELECT count(DISTINCT day) FROM (SELECT day FROM step_hours UNION SELECT day FROM step_days)),
           (SELECT max(day) FROM (
              SELECT max(workout_date) AS day FROM workouts WHERE status = 'completed'
              UNION ALL SELECT max(entry_date) FROM food_entries
              UNION ALL SELECT max(measured_on) FROM measurements
              UNION ALL SELECT max(day) FROM step_hours))",
        [],
        |r| {
            Ok(Contents {
                workouts: r.get(0)?,
                routines: r.get(1)?,
                food_entries: r.get(2)?,
                measurements: r.get(3)?,
                step_days: r.get(4)?,
                last_date: r.get(5)?,
            })
        },
    )?)
}

/// Restoring or importing under a running workout would pull it from under its page.
pub fn check_no_workout(conn: &Connection) -> AppResult<()> {
    if super::workouts::current(conn)?.is_some() {
        return Err(AppError::Rejected(
            "Finish or delete the workout in progress first.".into(),
        ));
    }
    Ok(())
}

/// A private folder for one export, import or restore, removed when dropped.
pub struct WorkDir(PathBuf);

impl WorkDir {
    pub fn new(parent: &Path) -> AppResult<Self> {
        static NEXT: AtomicU64 = AtomicU64::new(0);
        let path = parent.join(NEXT.fetch_add(1, Ordering::Relaxed).to_string());
        if path.exists() {
            fs::remove_dir_all(&path)?;
        }
        fs::create_dir_all(&path)?;
        Ok(Self(path))
    }

    pub fn join(&self, name: &str) -> PathBuf {
        self.0.join(name)
    }
}

impl Drop for WorkDir {
    fn drop(&mut self) {
        if let Err(e) = fs::remove_dir_all(&self.0) {
            log::warn!("could not remove {}: {e}", self.0.display());
        }
    }
}

/// Write a consistent copy of the database to `path`, which must not exist yet.
pub fn write(conn: &Connection, path: &Path) -> AppResult<()> {
    let target = path
        .to_str()
        .ok_or_else(|| AppError::Invalid("the folder name is not valid text".into()))?;
    conn.execute("VACUUM INTO ?1", [target])?;
    Ok(())
}

fn not_a_backup() -> AppError {
    AppError::Rejected("This file is not a Fitvora backup.".into())
}

fn damaged(why: &str) -> AppError {
    log::warn!("damaged backup: {why}");
    AppError::Rejected("This backup is damaged and cannot be restored.".into())
}

/// Copy at most `limit` bytes.
pub fn copy_limited(input: &mut impl Read, out: &mut impl Write, limit: u64) -> AppResult<u64> {
    let copied = io::copy(&mut input.take(limit + 1), out)?;
    if copied > limit {
        return Err(AppError::Rejected(format!(
            "This file is larger than {} MB.",
            limit / 1024 / 1024
        )));
    }
    Ok(copied)
}

type SchemaRow = (String, String, String, Option<String>);

fn schema(conn: &Connection) -> rusqlite::Result<Vec<SchemaRow>> {
    conn.prepare(
        "SELECT type, name, tbl_name, sql FROM sqlite_master
         WHERE name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY type, name",
    )?
    .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))?
    .collect()
}

/// The file has exactly the tables this app made at that version: no other app's database, and
/// no triggers or views that would run with the user's data.
fn check_schema(conn: &Connection, version: i64) -> AppResult<()> {
    let mut expected = Connection::open_in_memory()?;
    let count = MIGRATIONS.iter().filter(|m| m.version <= version).count();
    migrations::apply(&mut expected, &MIGRATIONS[..count])?;
    if schema(conn).map_err(|e| damaged(&e.to_string()))? != schema(&expected)? {
        return Err(not_a_backup());
    }
    Ok(())
}

fn check_rows(conn: &Connection) -> AppResult<()> {
    // Also checks NOT NULL, UNIQUE and CHECK constraints.
    let integrity: String = conn
        .query_row("PRAGMA integrity_check(1)", [], |r| r.get(0))
        .map_err(|e| damaged(&e.to_string()))?;
    if integrity != "ok" {
        return Err(damaged(&integrity));
    }
    if conn.prepare("PRAGMA foreign_key_check")?.exists([])? {
        return Err(damaged("a row refers to a missing one"));
    }
    Ok(())
}

/// Copy a picked file into `work`, check it completely and bring it up to the current schema.
pub fn stage(input: &mut impl Read, work: &WorkDir) -> AppResult<Connection> {
    let path = work.join("restore.db");
    copy_limited(input, &mut File::create(&path)?, MAX_BACKUP_BYTES)?;
    let mut header = [0; HEADER.len()];
    if File::open(&path)?.read_exact(&mut header).is_err() || header != HEADER {
        return Err(not_a_backup());
    }
    let mut conn = Connection::open_with_flags(&path, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
    conn.pragma_update(None, "trusted_schema", "OFF")?;
    let version = migrations::current_version(&conn).map_err(|e| damaged(&e.to_string()))?;
    if version < 1 {
        return Err(not_a_backup());
    }
    if version > MIGRATIONS.last().map_or(0, |m| m.version) {
        return Err(AppError::Rejected(
            "This backup is from a newer version of Fitvora. Update the app first.".into(),
        ));
    }
    check_schema(&conn, version)?;
    check_rows(&conn)?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    migrations::migrate(&mut conn)?;
    // A workout that was running when the backup was made waits for the user to resume it.
    conn.execute(
        "UPDATE workouts SET status = 'paused', resumed_at_ms = NULL WHERE status = 'active'",
        [],
    )?;
    conn.execute("UPDATE workouts SET rest_ends_at_ms = NULL", [])?;
    Ok(conn)
}

/// Replace everything in `live` with a staged backup.
pub fn restore(live: &mut Connection, staged: &Connection) -> AppResult<()> {
    let copy = Backup::new(staged, live)?;
    // All pages in one step: SQLite commits them together, or rolls back.
    match copy.step(-1)? {
        StepResult::Done => Ok(()),
        other => Err(AppError::Invalid(format!("restore stopped: {other:?}"))),
    }
}

/// The copy of the data from before the last restore or import, for "Undo".
pub struct UndoCopy(PathBuf);

impl UndoCopy {
    pub fn new(data_dir: &Path) -> Self {
        Self(data_dir.join("before-last-change.db"))
    }

    /// When it was made, in Unix milliseconds; `None` when there is nothing to undo.
    pub fn made_at(&self) -> Option<u64> {
        let modified = fs::metadata(&self.0).ok()?.modified().ok()?;
        let since = modified.duration_since(UNIX_EPOCH).ok()?;
        u64::try_from(since.as_millis()).ok()
    }

    /// Run `change` on `live`, keeping a copy of the data from before it. A change that fails
    /// keeps the earlier copy.
    pub fn around<T>(
        &self,
        live: &mut Connection,
        change: impl FnOnce(&mut Connection) -> AppResult<T>,
    ) -> AppResult<T> {
        let pending = self.0.with_extension("tmp");
        if pending.exists() {
            fs::remove_file(&pending)?;
        }
        write(live, &pending)?;
        match change(live) {
            Ok(value) => {
                // The change is made: losing "Undo" must not report it as failed.
                if let Err(e) = fs::rename(&pending, &self.0) {
                    log::error!("could not keep the undo copy: {e}");
                    let _ = fs::remove_file(&self.0);
                }
                Ok(value)
            }
            Err(e) => {
                let _ = fs::remove_file(&pending);
                Err(e)
            }
        }
    }

    /// Put the kept copy back and forget it.
    pub fn undo(&self, live: &mut Connection, work: &WorkDir) -> AppResult<()> {
        let mut file = File::open(&self.0)
            .map_err(|_| AppError::Rejected("There is nothing to undo.".into()))?;
        let staged = stage(&mut file, work)?;
        drop(file);
        restore(live, &staged)?;
        if let Err(e) = fs::remove_file(&self.0) {
            log::warn!("could not remove the undo copy: {e}");
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::testing::{Logged, db, finished, rejected};
    use crate::database::{DB_FILE_NAME, Database, repo};

    fn work(dir: &tempfile::TempDir) -> WorkDir {
        WorkDir::new(&dir.path().join("work")).unwrap()
    }

    fn setting(conn: &Connection) -> Option<String> {
        let all = repo::kv_all(conn, repo::Namespace::Settings).unwrap();
        all.into_iter().next().map(|e| e.value)
    }

    fn set(conn: &Connection, value: &str) {
        repo::kv_set(conn, repo::Namespace::Settings, "k", value).unwrap();
    }

    fn file_of(conn: &Connection, dir: &tempfile::TempDir, name: &str) -> PathBuf {
        let path = dir.path().join(name);
        write(conn, &path).unwrap();
        path
    }

    fn refuse(dir: &tempfile::TempDir, path: &Path) -> String {
        rejected(stage(&mut File::open(path).unwrap(), &work(dir)).map(|_| ()))
    }

    #[test]
    fn round_trip_replaces_everything_and_survives_reopening() {
        let dir = tempfile::tempdir().unwrap();
        let source = db();
        finished(&source, "2027-01-04", &[Logged::lift(1, 62.5, 5)]);
        set(&source, "from backup ✓");
        let file = file_of(&source, &dir, "a.db");

        let live_path = dir.path().join(DB_FILE_NAME);
        {
            let live = Database::open(&live_path).unwrap();
            let mut conn = live.conn().unwrap();
            finished(&conn, "2020-01-01", &[]);
            finished(&conn, "2020-01-02", &[]);
            let staged = stage(&mut File::open(&file).unwrap(), &work(&dir)).unwrap();
            assert_eq!(contents(&staged).unwrap(), contents(&source).unwrap());
            restore(&mut conn, &staged).unwrap();
            // The open connection keeps working, with foreign keys on.
            assert!(
                conn.execute("INSERT INTO weekly_plan_days VALUES (1, 99)", [])
                    .is_err()
            );
            set(&conn, "written after");
        }
        let live = Database::open(&live_path).unwrap();
        let conn = live.conn().unwrap();
        assert_eq!(setting(&conn).as_deref(), Some("written after"));
        let c = contents(&conn).unwrap();
        assert_eq!(
            (c.workouts, c.last_date.as_deref()),
            (1, Some("2027-01-04"))
        );
        check_rows(&conn).unwrap();
    }

    /// Saved with "Back up" in the Android app, version 1.3.0. The tests run on Linux and Windows,
    /// so the same file is read by every platform.
    #[test]
    fn a_backup_made_on_android_restores_here() {
        let file: &[u8] = include_bytes!("../../tests/fixtures/android-backup.db");
        let dir = tempfile::tempdir().unwrap();
        let mut live = db();
        finished(&live, "2020-01-01", &[]);
        let staged = stage(&mut &file[..], &work(&dir)).unwrap();
        restore(&mut live, &staged).unwrap();
        assert_eq!(
            contents(&live).unwrap(),
            Contents {
                workouts: 12,
                routines: 3,
                food_entries: 150,
                measurements: 17,
                step_days: 31,
                last_date: Some("2027-01-02".into()),
            }
        );
        let text = |sql: &str| live.query_row(sql, [], |r| r.get::<_, String>(0)).unwrap();
        assert_eq!(
            text("SELECT notes FROM workouts WHERE id = 139"),
            "Größe 💪"
        );
        assert!(
            text("SELECT value FROM settings WHERE key = 'fitvora:settings'").contains("\"kg\"")
        );
        let sum = |sql: &str| live.query_row(sql, [], |r| r.get::<_, f64>(0)).unwrap();
        assert_eq!(
            sum("SELECT sum(weight_kg * reps) FROM workout_sets"),
            38250.0
        );
        assert_eq!(sum("SELECT sum(steps) * 1.0 FROM step_hours"), 274396.0);
    }

    /// Windows does not delete a file that is still open.
    #[test]
    fn nothing_is_left_of_a_restore() {
        let dir = tempfile::tempdir().unwrap();
        let file = file_of(&db(), &dir, "a.db");
        let work = work(&dir);
        let staged = stage(&mut File::open(file).unwrap(), &work).unwrap();
        restore(&mut db(), &staged).unwrap();
        drop(staged);
        drop(work);
        let left = fs::read_dir(dir.path().join("work")).unwrap().count();
        assert_eq!(left, 0);
    }

    #[test]
    fn older_backups_are_upgraded() {
        let dir = tempfile::tempdir().unwrap();
        for count in 1..MIGRATIONS.len() {
            let mut old = Connection::open_in_memory().unwrap();
            migrations::apply(&mut old, &MIGRATIONS[..count]).unwrap();
            set(&old, "old");
            let file = file_of(&old, &dir, &format!("v{count}.db"));
            let staged = stage(&mut File::open(file).unwrap(), &work(&dir)).unwrap();
            assert_eq!(setting(&staged).as_deref(), Some("old"));
            check_schema(&staged, MIGRATIONS.last().unwrap().version).unwrap();
        }
    }

    #[test]
    fn a_running_workout_comes_back_paused() {
        let dir = tempfile::tempdir().unwrap();
        let source = db();
        source
            .execute(
                "INSERT INTO workouts (name, workout_date, status, started_at_ms, resumed_at_ms, rest_ends_at_ms)
                 VALUES ('W', '2027-01-04', 'active', 1, 1, 9)",
                [],
            )
            .unwrap();
        let file = file_of(&source, &dir, "a.db");
        let staged = stage(&mut File::open(file).unwrap(), &work(&dir)).unwrap();
        let workout = crate::database::workouts::current(&staged)
            .unwrap()
            .unwrap();
        assert_eq!(workout.status, "paused");
        assert_eq!(
            (workout.resumed_at_ms, workout.rest_ends_at_ms),
            (None, None)
        );
        assert!(rejected(check_no_workout(&staged)).contains("in progress"));
    }

    #[test]
    fn wrong_files_are_refused() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("x");
        for bytes in [&b""[..], b"SQLite", b"{\"format\":\"fitvora-export\"}"] {
            fs::write(&path, bytes).unwrap();
            assert_eq!(refuse(&dir, &path), "This file is not a Fitvora backup.");
        }
        let other = Connection::open_in_memory().unwrap();
        other
            .execute_batch("CREATE TABLE notes (x); PRAGMA user_version = 3;")
            .unwrap();
        let path = file_of(&other, &dir, "other.db");
        assert_eq!(refuse(&dir, &path), "This file is not a Fitvora backup.");

        let trigger = db();
        trigger
            .execute_batch("CREATE TRIGGER t AFTER INSERT ON workouts BEGIN DELETE FROM foods; END")
            .unwrap();
        let path = file_of(&trigger, &dir, "trigger.db");
        assert_eq!(refuse(&dir, &path), "This file is not a Fitvora backup.");

        let newer = db();
        newer.pragma_update(None, "user_version", 999).unwrap();
        let path = file_of(&newer, &dir, "newer.db");
        assert!(refuse(&dir, &path).contains("newer version"));
    }

    #[test]
    fn damaged_files_are_refused() {
        let dir = tempfile::tempdir().unwrap();
        let path = file_of(&db(), &dir, "a.db");
        let bytes = fs::read(&path).unwrap();
        fs::write(&path, &bytes[..bytes.len() / 2]).unwrap();
        assert!(refuse(&dir, &path).contains("damaged"));

        let broken = db();
        broken
            .execute_batch(
                "PRAGMA ignore_check_constraints = ON;
                 INSERT INTO measurements (type_id, measured_on, value) VALUES (1, '2027-01-04', -5)",
            )
            .unwrap();
        let path = file_of(&broken, &dir, "check.db");
        assert!(refuse(&dir, &path).contains("damaged"));

        let orphan = db();
        orphan
            .execute_batch("PRAGMA foreign_keys = OFF; INSERT INTO weekly_plan_days VALUES (1, 99)")
            .unwrap();
        let path = file_of(&orphan, &dir, "orphan.db");
        assert!(refuse(&dir, &path).contains("damaged"));
    }

    #[test]
    fn copying_stops_at_the_limit() {
        let mut out = Vec::new();
        assert_eq!(copy_limited(&mut &b"1234"[..], &mut out, 4).unwrap(), 4);
        assert!(rejected(copy_limited(&mut &b"12345"[..], &mut out, 4)).contains("larger"));
    }

    #[test]
    fn undo_goes_back_once() {
        let dir = tempfile::tempdir().unwrap();
        let undo = UndoCopy::new(dir.path());
        let mut live = db();
        assert_eq!(undo.made_at(), None);
        assert!(rejected(undo.undo(&mut live, &work(&dir))).contains("nothing to undo"));

        set(&live, "before");
        undo.around(&mut live, |c| {
            set(c, "after");
            Ok(())
        })
        .unwrap();
        assert!(undo.made_at().is_some());

        // A failed change keeps the earlier copy.
        let failed: AppResult<()> = undo.around(&mut live, |_| Err(not_a_backup()));
        assert!(failed.is_err());
        undo.undo(&mut live, &work(&dir)).unwrap();
        assert_eq!(setting(&live).as_deref(), Some("before"));
        assert_eq!(undo.made_at(), None);
    }
}
