//! CSV files for spreadsheets: finished workouts (a row per set), the food journal, and body
//! measurements. Weights are kilograms, distances metres and times seconds, as stored.

use std::collections::HashMap;

use ::csv::{ReaderBuilder, StringRecord, Terminator, WriterBuilder};
use rusqlite::{Connection, OptionalExtension};
use serde::Deserialize;

use super::{
    CategoryDoc, Data, ExerciseDoc, FoodEntryDoc, MeasurementDoc, MeasurementTypeDoc, WorkoutDoc,
    WorkoutExerciseDoc, read,
};
use crate::error::{AppError, AppResult};
use crate::models::{ExerciseType, FoodDetails, FoodKind, WorkoutSet};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Table {
    Workouts,
    Food,
    Measurements,
}

const WORKOUTS: &[&str] = &[
    "date",
    "workout",
    "started_at",
    "workout_seconds",
    "workout_notes",
    "exercise",
    "exercise_type",
    "category",
    "superset",
    "rest_seconds",
    "exercise_notes",
    "set",
    "weight_kg",
    "reps",
    "distance_m",
    "time_seconds",
    "set_notes",
];
const FOOD: &[&str] = &[
    "date",
    "kind",
    "food",
    "serving",
    "servings",
    "calories",
    "protein",
    "carbohydrates",
    "fat",
    "fibre",
];
const MEASUREMENTS: &[&str] = &["date", "measurement", "value", "unit", "notes"];
/// For a category the phone does not have; a CSV file has no colours.
const NEW_CATEGORY_COLOUR: &str = "#64748b";

fn is_formula(text: &str) -> bool {
    text.starts_with(['=', '+', '-', '@', '\t', '\r', '\''])
}

/// Spreadsheets run a cell that starts like a formula; an apostrophe stops them.
fn guard(text: &str) -> String {
    if is_formula(text) {
        format!("'{text}")
    } else {
        text.into()
    }
}

fn unguard(text: &str) -> &str {
    match text.strip_prefix('\'') {
        Some(rest) if is_formula(rest) => rest,
        _ => text,
    }
}

fn number<T: ToString>(value: Option<T>) -> String {
    value.map(|v| v.to_string()).unwrap_or_default()
}

fn failed(e: impl std::fmt::Display) -> AppError {
    AppError::Invalid(format!("CSV: {e}"))
}

pub fn write(conn: &Connection, table: Table) -> AppResult<Vec<u8>> {
    let data = read(conn)?;
    // The byte order mark makes Excel read the file as UTF-8.
    let mut out = WriterBuilder::new()
        .terminator(Terminator::CRLF)
        .from_writer(b"\xef\xbb\xbf".to_vec());
    match table {
        Table::Workouts => {
            out.write_record(WORKOUTS).map_err(failed)?;
            write_workouts(conn, &data, &mut out)?;
        }
        Table::Food => {
            out.write_record(FOOD).map_err(failed)?;
            for e in &data.food_entries {
                let d = &e.details;
                out.write_record([
                    e.date.clone(),
                    e.kind.as_str().into(),
                    guard(&d.name),
                    guard(&d.serving),
                    e.servings.to_string(),
                    d.calories.to_string(),
                    d.protein.to_string(),
                    d.carbohydrates.to_string(),
                    d.fat.to_string(),
                    d.fibre.to_string(),
                ])
                .map_err(failed)?;
            }
        }
        Table::Measurements => {
            out.write_record(MEASUREMENTS).map_err(failed)?;
            let units: HashMap<_, _> = data
                .measurement_types
                .iter()
                .map(|t| (&t.name, &t.unit))
                .collect();
            for m in &data.measurements {
                out.write_record([
                    m.date.clone(),
                    guard(&m.measurement),
                    m.value.to_string(),
                    units.get(&m.measurement).map_or("".into(), |u| guard(u)),
                    guard(&m.notes),
                ])
                .map_err(failed)?;
            }
        }
    }
    out.into_inner().map_err(failed)
}

fn write_workouts(
    conn: &Connection,
    data: &Data,
    out: &mut ::csv::Writer<Vec<u8>>,
) -> AppResult<()> {
    let categories: HashMap<_, _> = data
        .exercises
        .iter()
        .map(|e| (&e.name, e.category.as_deref().unwrap_or_default()))
        .collect();
    let mut instant =
        conn.prepare("SELECT strftime('%Y-%m-%dT%H:%M:%fZ', ?1 / 1000.0, 'unixepoch')")?;
    for w in &data.workouts {
        let Some(started) = w.started_at_ms else {
            continue;
        };
        let started: String = instant.query_row([started], |r| r.get(0))?;
        for e in &w.exercises {
            for (index, s) in e.sets.iter().filter(|s| s.done).enumerate() {
                // The library name, so an import finds the exercise after it was renamed.
                let exercise = e.exercise.as_ref().unwrap_or(&e.name);
                out.write_record([
                    w.date.clone(),
                    guard(&w.name),
                    started.clone(),
                    (w.elapsed_ms / 1000).to_string(),
                    guard(&w.notes),
                    guard(exercise),
                    e.kind.as_str().into(),
                    guard(categories.get(exercise).copied().unwrap_or_default()),
                    number(e.superset_group),
                    number(e.rest_seconds),
                    guard(&e.notes),
                    (index + 1).to_string(),
                    number(s.weight_kg),
                    number(s.reps),
                    number(s.distance_m),
                    number(s.duration_seconds),
                    guard(&s.notes),
                ])
                .map_err(failed)?;
            }
        }
    }
    Ok(())
}

/// One data row, read by column name.
struct Line<'a> {
    number: u64,
    columns: &'a HashMap<String, usize>,
    record: StringRecord,
    decimal_comma: bool,
}

impl Line<'_> {
    fn error(&self, why: &str) -> AppError {
        AppError::Rejected(format!("Line {}: {why}", self.number))
    }

    /// Trimmed; empty when the file has no such column.
    fn text(&self, column: &str) -> &str {
        let value = self.columns.get(column).and_then(|i| self.record.get(*i));
        unguard(value.unwrap_or_default().trim())
    }

    fn required(&self, column: &str) -> AppResult<&str> {
        match self.text(column) {
            "" => Err(self.error(&format!("“{column}” is empty."))),
            text => Ok(text),
        }
    }

    fn decimal(&self, column: &str) -> AppResult<Option<f64>> {
        let text = self.text(column);
        if text.is_empty() {
            return Ok(None);
        }
        let plain = if self.decimal_comma {
            text.replace(',', ".")
        } else {
            text.into()
        };
        match plain.parse::<f64>() {
            Ok(value) if value.is_finite() => Ok(Some(value)),
            _ => Err(self.error(&format!("“{text}” in “{column}” is not a number."))),
        }
    }

    fn whole(&self, column: &str) -> AppResult<Option<i64>> {
        let Some(value) = self.decimal(column)? else {
            return Ok(None);
        };
        if value.fract() != 0.0 || value.abs() > 1e12 {
            return Err(self.error(&format!("“{column}” must be a whole number.")));
        }
        #[allow(clippy::cast_possible_truncation)]
        Ok(Some(value as i64))
    }

    fn date(&self) -> AppResult<String> {
        let date = self.required("date")?;
        let digits = date.len() == 10
            && date.bytes().enumerate().all(|(i, b)| match i {
                4 | 7 => b == b'-',
                _ => b.is_ascii_digit(),
            });
        if digits {
            Ok(date.into())
        } else {
            Err(self.error(&format!("“{date}” must be a date like 2027-01-31.")))
        }
    }
}

/// Spreadsheets in some languages save with semicolons or tabs, and then with decimal commas.
fn delimiter(header: &str) -> u8 {
    b";\t,"
        .iter()
        .max_by_key(|d| header.bytes().filter(|b| b == *d).count())
        .copied()
        .unwrap_or(b',')
}

pub fn parse(conn: &Connection, bytes: &[u8]) -> AppResult<Data> {
    let text = std::str::from_utf8(bytes).map_err(|_| {
        AppError::Rejected(
            "This file is not UTF-8 text. Save it as “CSV UTF-8” and try again.".into(),
        )
    })?;
    let delimiter = delimiter(text.lines().next().unwrap_or_default());
    let mut reader = ReaderBuilder::new()
        .delimiter(delimiter)
        .flexible(true)
        .from_reader(text.as_bytes());
    let unreadable =
        |e: ::csv::Error| AppError::Rejected(format!("This CSV file could not be read: {e}."));
    let columns: HashMap<String, usize> = reader
        .headers()
        .map_err(unreadable)?
        .iter()
        .enumerate()
        .map(|(i, name)| (name.trim().to_ascii_lowercase(), i))
        .collect();
    let mut lines = Vec::new();
    for record in reader.records() {
        let record = record.map_err(unreadable)?;
        if record.iter().all(|cell| cell.trim().is_empty()) {
            continue;
        }
        lines.push(Line {
            number: record.position().map_or(0, ::csv::Position::line),
            columns: &columns,
            record,
            decimal_comma: delimiter != b',',
        });
    }
    let has = |names: &[&str]| names.iter().all(|n| columns.contains_key(*n));
    if has(&["date", "workout", "exercise"]) {
        parse_workouts(conn, &lines)
    } else if has(&["date", "kind", "food"]) {
        parse_food(&lines)
    } else if has(&["date", "measurement", "value", "unit"]) {
        parse_measurements(&lines)
    } else {
        Err(AppError::Rejected(
            "This is not a CSV file from Fitvora: its columns are not known.".into(),
        ))
    }
}

fn parse_food(lines: &[Line<'_>]) -> AppResult<Data> {
    let mut data = Data::default();
    for line in lines {
        let kind = match line.required("kind")?.to_ascii_lowercase().as_str() {
            "meal" => FoodKind::Meal,
            "snack" => FoodKind::Snack,
            "drink" => FoodKind::Drink,
            _ => return Err(line.error("“kind” must be meal, snack or drink.")),
        };
        data.food_entries.push(FoodEntryDoc {
            food: None,
            date: line.date()?,
            kind,
            servings: line.decimal("servings")?.unwrap_or(1.0),
            details: FoodDetails {
                name: line.required("food")?.into(),
                serving: line.text("serving").into(),
                calories: line.decimal("calories")?.unwrap_or(0.0),
                protein: line.decimal("protein")?.unwrap_or(0.0),
                carbohydrates: line.decimal("carbohydrates")?.unwrap_or(0.0),
                fat: line.decimal("fat")?.unwrap_or(0.0),
                fibre: line.decimal("fibre")?.unwrap_or(0.0),
            },
        });
    }
    Ok(data)
}

fn parse_measurements(lines: &[Line<'_>]) -> AppResult<Data> {
    let mut data = Data::default();
    let mut units: HashMap<String, String> = HashMap::new();
    for line in lines {
        let name = line.required("measurement")?;
        let unit = line.required("unit")?;
        let known = units.entry(name.to_ascii_lowercase()).or_insert_with(|| {
            data.measurement_types.push(MeasurementTypeDoc {
                key: None,
                name: name.into(),
                unit: unit.into(),
                visible: true,
            });
            unit.into()
        });
        if !known.eq_ignore_ascii_case(unit) {
            return Err(line.error(&format!("“{name}” is in {known} on an earlier line.")));
        }
        let Some(value) = line.decimal("value")? else {
            return Err(line.error("“value” is empty."));
        };
        data.measurements.push(MeasurementDoc {
            measurement: name.into(),
            date: line.date()?,
            value,
            notes: line.text("notes").into(),
        });
    }
    Ok(data)
}

/// Written in the file, else as the phone has the exercise, else from the filled-in fields.
fn exercise_type(conn: &Connection, line: &Line<'_>, name: &str) -> AppResult<ExerciseType> {
    match line.text("exercise_type") {
        "weight_reps" => return Ok(ExerciseType::WeightReps),
        "reps" => return Ok(ExerciseType::Reps),
        "distance_time" => return Ok(ExerciseType::DistanceTime),
        "time" => return Ok(ExerciseType::Time),
        "" => {}
        other => {
            return Err(line.error(&format!(
                "“{other}” is not an exercise type (weight_reps, reps, distance_time or time)."
            )));
        }
    }
    let known = conn
        .query_row(
            "SELECT exercise_type FROM exercises WHERE name = ?1",
            [name],
            |r| r.get(0),
        )
        .optional()?;
    Ok(known.unwrap_or_else(|| {
        let filled = |column| !line.text(column).is_empty();
        if filled("weight_kg") {
            ExerciseType::WeightReps
        } else if filled("reps") {
            ExerciseType::Reps
        } else if filled("distance_m") {
            ExerciseType::DistanceTime
        } else {
            ExerciseType::Time
        }
    }))
}

/// For a workout typed by hand without a start: midday, plus a part that depends on the name so
/// two workouts of a day differ, and stays the same when the file is imported again.
fn midday(conn: &Connection, date: &str, name: &str) -> AppResult<Option<i64>> {
    let hash = name
        .bytes()
        .fold(0_i64, |h, b| (h * 31 + i64::from(b)) % 3_600_000);
    let noon: Option<i64> =
        conn.query_row("SELECT unixepoch(?1 || 'T12:00:00Z')", [date], |r| r.get(0))?;
    Ok(noon.map(|s| s * 1000 + hash))
}

fn parse_workouts(conn: &Connection, lines: &[Line<'_>]) -> AppResult<Data> {
    let mut data = Data::default();
    let mut kinds: HashMap<String, ExerciseType> = HashMap::new();
    // Rows of one workout follow each other, and so do the sets of one exercise.
    let mut current: Option<(String, String, String)> = None;
    let mut last_set = None;
    for line in lines {
        let workout = (
            line.date()?,
            line.required("workout")?.to_owned(),
            line.text("started_at").to_owned(),
        );
        if current.as_ref() != Some(&workout) {
            let (date, name, started_text) = &workout;
            let started = if started_text.is_empty() {
                midday(conn, date, name)?
            } else {
                conn.query_row(
                    "SELECT CAST(round(unixepoch(?1, 'subsec') * 1000) AS INTEGER)",
                    [started_text],
                    |r| r.get(0),
                )?
            };
            let started = started.ok_or_else(|| {
                line.error("“started_at” must look like 2027-01-31T17:30:00Z, or be empty.")
            })?;
            let elapsed = line.whole("workout_seconds")?.unwrap_or(0) * 1000;
            data.workouts.push(WorkoutDoc {
                name: name.clone(),
                routine: None,
                date: date.clone(),
                notes: line.text("workout_notes").into(),
                started_at_ms: Some(started),
                completed_at_ms: Some(started + elapsed),
                elapsed_ms: elapsed,
                exercises: Vec::new(),
            });
            current = Some(workout);
            last_set = None;
        }

        let name = line.required("exercise")?;
        let kind = match kinds.get(&name.to_ascii_lowercase()) {
            Some(kind) => *kind,
            None => {
                let kind = exercise_type(conn, line, name)?;
                kinds.insert(name.to_ascii_lowercase(), kind);
                add_to_library(conn, &mut data, line, name, kind)?;
                kind
            }
        };
        let set = line.whole("set")?;
        let Some(workout) = data.workouts.last_mut() else {
            continue;
        };
        let continues = workout.exercises.last().is_some_and(|e| e.name == name)
            && !matches!((last_set, set), (Some(last), Some(set)) if set <= last);
        if !continues {
            workout.exercises.push(WorkoutExerciseDoc {
                exercise: Some(name.into()),
                name: name.into(),
                kind,
                superset_group: line.whole("superset")?,
                rest_seconds: line.whole("rest_seconds")?,
                notes: line.text("exercise_notes").into(),
                sets: Vec::new(),
            });
        }
        last_set = set;
        let set = WorkoutSet {
            weight_kg: line.decimal("weight_kg")?,
            reps: line.whole("reps")?,
            distance_m: line.decimal("distance_m")?,
            duration_seconds: line.whole("time_seconds")?,
            done: true,
            notes: line.text("set_notes").into(),
        };
        if let Some(exercise) = workout.exercises.last_mut() {
            exercise.sets.push(set);
        }
    }
    Ok(data)
}

fn add_to_library(
    conn: &Connection,
    data: &mut Data,
    line: &Line<'_>,
    name: &str,
    kind: ExerciseType,
) -> AppResult<()> {
    let category = Some(line.text("category")).filter(|c| !c.is_empty());
    // A category is needed only for an exercise the phone does not have.
    let known = conn
        .prepare("SELECT 1 FROM exercises WHERE name = ?1 AND exercise_type = ?2")?
        .exists([name, kind.as_str()])?;
    let category = category.filter(|_| !known);
    if let Some(category) = category
        && !data
            .categories
            .iter()
            .any(|c| c.name.eq_ignore_ascii_case(category))
    {
        data.categories.push(CategoryDoc {
            name: category.into(),
            colour: NEW_CATEGORY_COLOUR.into(),
        });
    }
    data.exercises.push(ExerciseDoc {
        name: name.into(),
        category: category.map(Into::into),
        kind,
        primary_muscle: String::new(),
        secondary_muscles: String::new(),
        equipment: String::new(),
        instructions: String::new(),
        favourite: false,
    });
    Ok(())
}
