//! Adding a document to the database. The caller owns the transaction: it commits the import, or
//! rolls it back for the preview.

use std::collections::{HashMap, HashSet};

use rusqlite::{OptionalExtension, Transaction, params};
use serde::Serialize;

use super::{Data, ExerciseDoc, FoodEntryDoc, MeasurementTypeDoc, PlanDoc, StepDayDoc, WorkoutDoc};
use crate::database::plan::check_date;
use crate::database::{
    body, check_text, exercises, goals, in_range, normalise_supersets, nutrition, profile,
    routines, workouts,
};
use crate::error::{AppError, AppResult};
use crate::models::{
    ExerciseInput, ExerciseType, FoodDetails, FoodEntryInput, MeasurementGoal, MeasurementInput,
    Profile, RoutineExercise,
};

/// Ten years: only stops nonsense, as a clock can be left running.
const MAX_ELAPSED_MS: i64 = 315_360_000_000;
/// The end of the year 9999.
const MAX_INSTANT_MS: i64 = 253_402_300_799_999;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Count {
    pub added: usize,
    /// Already on the phone, and left as they are.
    pub kept: usize,
}

impl Count {
    fn add(&mut self, added: bool) {
        if added {
            self.added += 1;
        } else {
            self.kept += 1;
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportSummary {
    pub workouts: Count,
    pub routines: Count,
    pub exercises: Count,
    pub categories: Count,
    pub food_entries: Count,
    pub foods: Count,
    pub meals: Count,
    pub measurements: Count,
    pub measurement_types: Count,
    pub goals: Count,
    pub step_days: Count,
    /// One when the file has a profile. A phone that has one keeps it.
    pub profile: Count,
    /// One when the file has a plan. A phone that has a plan keeps it.
    pub weekly_plan: Count,
}

/// Say which record an error is about.
fn at<T>(result: AppResult<T>, what: impl FnOnce() -> String) -> AppResult<T> {
    result.map_err(|e| match e {
        AppError::Rejected(m) | AppError::Invalid(m) => {
            AppError::Rejected(format!("{}: {m}", what()))
        }
        AppError::Database(e)
            if e.sqlite_error_code() == Some(rusqlite::ErrorCode::ConstraintViolation) =>
        {
            log::warn!("import: {e}");
            AppError::Rejected(format!("{}: a value is not possible.", what()))
        }
        other => other,
    })
}

fn missing(what: &str, name: &str) -> AppError {
    AppError::Rejected(format!(
        "The file refers to {what} “{name}”, but does not contain it."
    ))
}

/// SQLite's NOCASE, which the unique names use, folds only ASCII letters.
fn fold(name: &str) -> String {
    name.trim().to_ascii_lowercase()
}

fn with_suffix(name: &str, suffix: &str, max: usize) -> String {
    let room = max.saturating_sub(suffix.chars().count());
    let base: String = name.trim().chars().take(room).collect();
    format!("{base}{suffix}")
}

/// The phone's records by content. Each one matches a single record of the file, so two equal
/// entries in the file stay two.
struct Known(HashMap<String, Vec<i64>>);

impl Known {
    fn new(records: impl IntoIterator<Item = (String, i64)>) -> Self {
        let mut map: HashMap<String, Vec<i64>> = HashMap::new();
        for (key, id) in records {
            map.entry(key).or_default().push(id);
        }
        for ids in map.values_mut() {
            ids.reverse(); // `take` hands them out oldest first.
        }
        Self(map)
    }

    fn take(&mut self, key: &str) -> Option<i64> {
        self.0.get_mut(key)?.pop()
    }
}

fn key(value: &impl Serialize) -> AppResult<String> {
    serde_json::to_string(value).map_err(|e| AppError::Invalid(e.to_string()))
}

struct Library {
    /// Folded name in the file → id on the phone.
    ids: HashMap<String, i64>,
}

impl Library {
    fn id(&self, name: &str) -> AppResult<i64> {
        self.ids
            .get(&fold(name))
            .copied()
            .ok_or_else(|| missing("the exercise", name))
    }
}

pub fn merge(tx: &Transaction<'_>, data: &Data) -> AppResult<ImportSummary> {
    let mut summary = ImportSummary::default();
    let categories = add_categories(tx, data, &mut summary)?;
    let library = add_exercises(tx, data, &categories, &mut summary)?;
    let routine_ids = add_routines(tx, data, &library, &mut summary)?;
    add_plan(tx, &data.weekly_plan, &routine_ids, &mut summary)?;
    add_workouts(tx, data, &library, &routine_ids, &mut summary)?;
    add_food(tx, data, &mut summary)?;
    add_meals(tx, data, &mut summary)?;
    let types = add_measurements(tx, data, &mut summary)?;
    add_goals(tx, data, &library, &types, &mut summary)?;
    if let Some(profile) = data.profile.as_ref().filter(|p| **p != Profile::default()) {
        let added = profile::get(tx)? == Profile::default();
        summary.profile.add(added);
        if added {
            at(profile::set(tx, profile), || "Profile".into())?;
        }
    }
    for day in &data.steps {
        let added = at(add_steps(tx, day), || format!("Steps on {}", day.date))?;
        summary.step_days.add(added);
    }
    Ok(summary)
}

/// A day the phone has steps for stays as it is.
fn add_steps(tx: &Transaction<'_>, day: &StepDayDoc) -> AppResult<bool> {
    check_date(tx, &day.date)?;
    let exists: bool = tx.query_row(
        "SELECT EXISTS (SELECT 1 FROM step_hours WHERE day = ?1)
           OR EXISTS (SELECT 1 FROM step_days WHERE day = ?1)",
        [&day.date],
        |r| r.get(0),
    )?;
    if exists {
        return Ok(false);
    }
    for (hour, steps) in (0_i64..).zip(&day.hours).filter(|(_, steps)| **steps != 0) {
        tx.execute(
            "INSERT INTO step_hours (day, hour, steps) VALUES (?1, ?2, ?3)",
            params![day.date, hour, steps],
        )?;
    }
    if day.correction != 0 || day.estimated {
        tx.execute(
            "INSERT INTO step_days (day, correction, estimated) VALUES (?1, ?2, ?3)",
            params![day.date, day.correction, day.estimated],
        )?;
    }
    Ok(true)
}

fn add_categories(
    tx: &Transaction<'_>,
    data: &Data,
    summary: &mut ImportSummary,
) -> AppResult<HashMap<String, i64>> {
    let mut ids = HashMap::new();
    for c in &data.categories {
        let found: Option<i64> = tx
            .query_row(
                "SELECT id FROM exercise_categories WHERE name = ?1",
                [c.name.trim()],
                |r| r.get(0),
            )
            .optional()?;
        summary.categories.add(found.is_none());
        let id = match found {
            Some(id) => id,
            None => at(exercises::create_category(tx, &c.name, &c.colour), || {
                format!("Category “{}”", c.name)
            })?,
        };
        ids.insert(fold(&c.name), id);
    }
    Ok(ids)
}

fn find_exercise(tx: &Transaction<'_>, name: &str) -> AppResult<Option<(i64, ExerciseType)>> {
    Ok(tx
        .query_row(
            "SELECT id, exercise_type FROM exercises WHERE name = ?1",
            [name.trim()],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?)
}

fn add_exercises(
    tx: &Transaction<'_>,
    data: &Data,
    categories: &HashMap<String, i64>,
    summary: &mut ImportSummary,
) -> AppResult<Library> {
    let mut ids = HashMap::new();
    for e in &data.exercises {
        let (id, added) = at(add_exercise(tx, e, categories), || {
            format!("Exercise “{}”", e.name)
        })?;
        summary.exercises.add(added);
        if ids.insert(fold(&e.name), id).is_some() {
            return Err(AppError::Rejected(format!(
                "The file has the exercise “{}” twice.",
                e.name
            )));
        }
    }
    Ok(Library { ids })
}

fn add_exercise(
    tx: &Transaction<'_>,
    e: &ExerciseDoc,
    categories: &HashMap<String, i64>,
) -> AppResult<(i64, bool)> {
    let mut name = e.name.trim().to_owned();
    let mut copy = 1;
    let found = loop {
        match find_exercise(tx, &name)? {
            Some((id, kind)) if kind == e.kind => break Some(id),
            None => break None,
            // The same name logs something else here: keep the two apart.
            Some(_) => {
                let suffix = match copy {
                    1 => " (imported)".into(),
                    n => format!(" (imported {n})"),
                };
                name = with_suffix(&e.name, &suffix, 120);
                copy += 1;
            }
        }
    };
    let id = match found {
        Some(id) => id,
        None => {
            let category_id = match &e.category {
                Some(c) => Some(
                    *categories
                        .get(&fold(c))
                        .ok_or_else(|| missing("the category", c))?,
                ),
                None => None,
            };
            exercises::create(
                tx,
                ExerciseInput {
                    name,
                    category_id,
                    exercise_type: e.kind,
                    primary_muscle: e.primary_muscle.clone(),
                    secondary_muscles: e.secondary_muscles.clone(),
                    equipment: e.equipment.clone(),
                    instructions: e.instructions.clone(),
                },
            )?
        }
    };
    if e.favourite {
        exercises::set_favourite(tx, id, true)?;
    }
    Ok((id, found.is_none()))
}

fn add_routines(
    tx: &Transaction<'_>,
    data: &Data,
    library: &Library,
    summary: &mut ImportSummary,
) -> AppResult<Vec<i64>> {
    fn routine_key(name: &str, notes: &str, items: &[RoutineExercise]) -> AppResult<String> {
        key(&(name.trim(), notes.trim(), items))
    }
    if data.routines.is_empty() {
        return Ok(Vec::new());
    }
    let stored: Vec<i64> = tx
        .prepare("SELECT id FROM routines ORDER BY position, id")?
        .query_map([], |r| r.get(0))?
        .collect::<Result<_, _>>()?;
    let mut known = Vec::with_capacity(stored.len());
    for id in stored {
        let r = routines::get(tx, id)?;
        known.push((routine_key(&r.name, &r.notes, &r.exercises)?, id));
    }
    let mut known = Known::new(known);

    let mut ids = Vec::with_capacity(data.routines.len());
    for r in &data.routines {
        let add = || {
            let items = r
                .exercises
                .iter()
                .map(|e| {
                    Ok(RoutineExercise {
                        exercise_id: library.id(&e.exercise)?,
                        superset_group: e.superset_group,
                        planned_sets: e.planned_sets,
                        planned_reps: e.planned_reps,
                        rest_seconds: e.rest_seconds,
                        notes: e.notes.trim().into(),
                    })
                })
                .collect::<AppResult<Vec<_>>>()?;
            if let Some(id) = known.take(&routine_key(&r.name, &r.notes, &items)?) {
                return Ok((id, false));
            }
            let name = check_text("Name", &r.name, 1, 120)?;
            let notes = check_text("Notes", &r.notes, 0, 5000)?;
            let id = routines::insert(tx, &name, &notes)?;
            routines::write_exercises(tx, id, items)?;
            Ok((id, true))
        };
        let mut add = add;
        let (id, added) = at(add(), || format!("Routine “{}”", r.name))?;
        summary.routines.add(added);
        ids.push(id);
    }
    Ok(ids)
}

fn routine_id(ids: &[i64], index: usize) -> AppResult<i64> {
    ids.get(index)
        .copied()
        .ok_or_else(|| missing("the routine number", &index.to_string()))
}

/// Two plans cannot be mixed, so the file's plan is used only on a phone without one.
fn add_plan(
    tx: &Transaction<'_>,
    plan: &PlanDoc,
    routine_ids: &[i64],
    summary: &mut ImportSummary,
) -> AppResult<()> {
    if *plan == PlanDoc::default() {
        return Ok(());
    }
    let has_plan: bool = tx.query_row(
        "SELECT EXISTS (SELECT 1 FROM weekly_plan) OR EXISTS (SELECT 1 FROM weekly_plan_days)
           OR EXISTS (SELECT 1 FROM weekly_plan_changes)",
        [],
        |r| r.get(0),
    )?;
    summary.weekly_plan.add(!has_plan);
    if has_plan {
        return Ok(());
    }
    let add = || {
        if let Some(starts_on) = &plan.starts_on {
            check_date(tx, starts_on)?;
            tx.execute(
                "INSERT INTO weekly_plan (id, starts_on) VALUES (1, ?1)",
                [starts_on],
            )?;
        }
        for day in &plan.days {
            tx.execute(
                "INSERT INTO weekly_plan_days (weekday, routine_id) VALUES (?1, ?2)",
                [day.weekday, routine_id(routine_ids, day.routine)?],
            )?;
        }
        for change in &plan.changes {
            check_date(tx, &change.date)?;
            let id = change
                .routine
                .map(|index| routine_id(routine_ids, index))
                .transpose()?;
            tx.execute(
                "INSERT INTO weekly_plan_changes (plan_date, action, routine_id) VALUES (?1, ?2, ?3)",
                params![change.date, if id.is_some() { "swap" } else { "skip" }, id],
            )?;
        }
        Ok(())
    };
    at(add(), || "Weekly plan".into())
}

/// A finished workout is the same one if it started at the same millisecond, also when it was
/// edited since. A planned one is compared by its content.
fn workout_key(w: &WorkoutDoc) -> AppResult<String> {
    if let Some(started) = w.started_at_ms {
        return Ok(format!("started {started}"));
    }
    let exercises: Vec<_> = w
        .exercises
        .iter()
        .map(|e| (&e.name, e.superset_group, &e.notes, &e.sets))
        .collect();
    key(&(&w.name, &w.date, &w.notes, exercises))
}

fn add_workouts(
    tx: &Transaction<'_>,
    data: &Data,
    library: &Library,
    routine_ids: &[i64],
    summary: &mut ImportSummary,
) -> AppResult<()> {
    if data.workouts.is_empty() {
        return Ok(());
    }
    let mut known = Known::new(
        super::read_workouts(tx, |_| None)?
            .iter()
            .map(|w| Ok((workout_key(w)?, 0)))
            .collect::<AppResult<Vec<_>>>()?,
    );
    for w in &data.workouts {
        let added = known.take(&workout_key(w)?).is_none();
        summary.workouts.add(added);
        if added {
            at(add_workout(tx, w, library, routine_ids), || {
                format!("Workout “{}” on {}", w.name, w.date)
            })?;
        }
    }
    Ok(())
}

fn add_workout(
    tx: &Transaction<'_>,
    w: &WorkoutDoc,
    library: &Library,
    routine_ids: &[i64],
) -> AppResult<()> {
    check_date(tx, &w.date)?;
    if w.started_at_ms.is_some() != w.completed_at_ms.is_some() {
        return Err(AppError::Rejected(
            "it needs both a start and an end, or neither.".into(),
        ));
    }
    for instant in [w.started_at_ms, w.completed_at_ms].into_iter().flatten() {
        in_range("Time", instant, 0, MAX_INSTANT_MS)?;
    }
    in_range("Duration", w.elapsed_ms, 0, MAX_ELAPSED_MS)?;
    if w.exercises.len() > workouts::MAX_EXERCISES {
        return Err(AppError::Rejected("it has too many exercises.".into()));
    }
    let routine = w
        .routine
        .map(|index| routine_id(routine_ids, index))
        .transpose()?;
    let completed = w.completed_at_ms.is_some();
    tx.execute(
        "INSERT INTO workouts (name, routine_id, workout_date, status, notes, started_at_ms,
           completed_at_ms, elapsed_ms) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            check_text("Name", &w.name, 1, 120)?,
            routine,
            w.date,
            if completed { "completed" } else { "planned" },
            check_text("Notes", &w.notes, 0, 5000)?,
            w.started_at_ms,
            w.completed_at_ms,
            w.elapsed_ms
        ],
    )?;
    let workout = tx.last_insert_rowid();
    let mut links: Vec<_> = w
        .exercises
        .iter()
        .map(|e| (e.superset_group, e.rest_seconds))
        .collect();
    normalise_supersets(&mut links);
    for ((position, e), (group, rest)) in (0_i64..).zip(&w.exercises).zip(links) {
        if e.sets.len() > workouts::MAX_SETS {
            return Err(AppError::Rejected(format!(
                "“{}” has too many sets.",
                e.name
            )));
        }
        let sets = e
            .sets
            .iter()
            .map(|s| workouts::check_set(e.kind, s))
            .collect::<AppResult<Vec<_>>>()?;
        let exercise = e.exercise.as_deref().map(|n| library.id(n)).transpose()?;
        tx.execute(
            "INSERT INTO workout_exercises (workout_id, exercise_id, exercise_name, exercise_type,
               position, superset_group, rest_seconds, notes)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                workout,
                exercise,
                check_text("Exercise name", &e.name, 1, 120)?,
                e.kind.as_str(),
                position,
                group,
                rest,
                check_text("Notes", &e.notes, 0, 1000)?
            ],
        )?;
        workouts::insert_sets(tx, tx.last_insert_rowid(), &sets)?;
    }
    Ok(())
}

/// What a food is known by, with its fibre and without.
struct FoodKey {
    exact: String,
    plain: String,
    no_fibre: bool,
}

impl FoodKey {
    /// `context` is what else has to be equal, such as the day.
    fn new(context: &impl Serialize, food: &FoodDetails) -> AppResult<Self> {
        let plain = FoodDetails {
            fibre: 0.0,
            ..food.clone()
        };
        Ok(Self {
            exact: key(&(context, food))?,
            plain: key(&(context, &plain))?,
            no_fibre: food.fibre == 0.0,
        })
    }
}

/// The phone's record for each food of the file. Files from before version 1.3 have no fibre, so
/// a food without it is also the one that got its fibre on the phone later. Equal foods go first.
fn match_foods(phone: &[(FoodKey, i64)], file: &[FoodKey]) -> Vec<Option<i64>> {
    let mut exact = Known::new(phone.iter().map(|(k, id)| (k.exact.clone(), *id)));
    let mut found: Vec<_> = file.iter().map(|k| exact.take(&k.exact)).collect();
    let used: HashSet<i64> = found.iter().flatten().copied().collect();
    let left = phone.iter().filter(|(_, id)| !used.contains(id));
    let mut plain = Known::new(left.map(|(k, id)| (k.plain.clone(), *id)));
    for (id, k) in found.iter_mut().zip(file) {
        if id.is_none() && k.no_fibre {
            *id = plain.take(&k.plain);
        }
    }
    found
}

fn add_food(tx: &Transaction<'_>, data: &Data, summary: &mut ImportSummary) -> AppResult<()> {
    let phone = nutrition::list(tx)?
        .iter()
        .map(|f| Ok((FoodKey::new(&(), &f.details)?, f.id)))
        .collect::<AppResult<Vec<_>>>()?;
    let file = data
        .foods
        .iter()
        .map(|f| FoodKey::new(&(), f))
        .collect::<AppResult<Vec<_>>>()?;
    let mut ids = Vec::with_capacity(data.foods.len());
    for (food, found) in data.foods.iter().zip(match_foods(&phone, &file)) {
        summary.foods.add(found.is_none());
        ids.push(match found {
            Some(id) => id,
            None => at(nutrition::save(tx, None, food.clone()), || {
                format!("Food “{}”", food.name)
            })?,
        });
    }

    if data.food_entries.is_empty() {
        return Ok(());
    }
    // The link to a preset is left out: the preset may be gone on one side.
    let entry_key =
        |e: &FoodEntryDoc| FoodKey::new(&(&e.date, e.kind.as_str(), e.servings), &e.details);
    let phone = super::read(tx)?
        .food_entries
        .iter()
        .zip(0_i64..)
        .map(|(e, place)| Ok((entry_key(e)?, place)))
        .collect::<AppResult<Vec<_>>>()?;
    let file = data
        .food_entries
        .iter()
        .map(entry_key)
        .collect::<AppResult<Vec<_>>>()?;
    for (e, found) in data.food_entries.iter().zip(match_foods(&phone, &file)) {
        let added = found.is_none();
        summary.food_entries.add(added);
        if !added {
            continue;
        }
        let food_id = e
            .food
            .map(|index| {
                ids.get(index)
                    .copied()
                    .ok_or_else(|| missing("the food number", &index.to_string()))
            })
            .transpose()?;
        at(
            nutrition::save_entry(
                tx,
                None,
                FoodEntryInput {
                    food_id,
                    date: e.date.clone(),
                    kind: e.kind,
                    servings: e.servings,
                    details: e.details.clone(),
                },
            ),
            || format!("Food “{}” on {}", e.details.name, e.date),
        )?;
    }
    Ok(())
}

fn add_meals(tx: &Transaction<'_>, data: &Data, summary: &mut ImportSummary) -> AppResult<()> {
    let mut known = Known::new(
        nutrition::list_meals(tx)?
            .iter()
            .map(|m| Ok((key(&m.meal)?, m.id)))
            .collect::<AppResult<Vec<_>>>()?,
    );
    for meal in &data.meals {
        let added = known.take(&key(meal)?).is_none();
        summary.meals.add(added);
        if added {
            at(nutrition::write_meal(tx, None, meal.clone()), || {
                format!("Meal “{}”", meal.name)
            })?;
        }
    }
    Ok(())
}

/// The id of a measurement with this unit, made if the phone has none.
fn add_type(tx: &Transaction<'_>, t: &MeasurementTypeDoc) -> AppResult<(i64, bool)> {
    let find = |sql: &str, value: &str| -> AppResult<Option<(i64, String)>> {
        Ok(tx
            .query_row(sql, [value], |r| Ok((r.get(0)?, r.get(1)?)))
            .optional()?)
    };
    let same_unit = |unit: &str| unit.eq_ignore_ascii_case(t.unit.trim());
    if let Some(key) = &t.key
        && let Some((id, unit)) =
            find("SELECT id, unit FROM measurement_types WHERE key = ?1", key)?
        && same_unit(&unit)
    {
        return Ok((id, false));
    }
    const BY_NAME: &str = "SELECT id, unit FROM measurement_types WHERE name = ?1";
    let mut name = t.name.trim().to_owned();
    let mut copy = 1;
    loop {
        match find(BY_NAME, &name)? {
            Some((id, unit)) if same_unit(&unit) => return Ok((id, false)),
            None => break,
            Some(_) => {
                let suffix = match copy {
                    1 => format!(" ({})", t.unit.trim()),
                    n => format!(" ({} {n})", t.unit.trim()),
                };
                name = with_suffix(&t.name, &suffix, 60);
                copy += 1;
            }
        }
    }
    let id = body::save_type(tx, None, &name, &t.unit)?;
    if !t.visible {
        body::show_type(tx, id, false)?;
    }
    Ok((id, true))
}

fn add_measurements(
    tx: &Transaction<'_>,
    data: &Data,
    summary: &mut ImportSummary,
) -> AppResult<HashMap<String, i64>> {
    let mut types = HashMap::new();
    for t in &data.measurement_types {
        let (id, added) = at(add_type(tx, t), || format!("Measurement “{}”", t.name))?;
        summary.measurement_types.add(added);
        types.insert(fold(&t.name), id);
    }
    let mut known = Known::new(
        tx.prepare("SELECT type_id, measured_on, value, notes FROM measurements")?
            .query_map([], |r| {
                Ok((
                    r.get::<_, i64>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, f64>(2)?,
                    r.get::<_, String>(3)?,
                ))
            })?
            .map(|row| Ok((key(&row?)?, 0)))
            .collect::<AppResult<Vec<_>>>()?,
    );
    for m in &data.measurements {
        let type_id = *types
            .get(&fold(&m.measurement))
            .ok_or_else(|| missing("the measurement", &m.measurement))?;
        let added = known
            .take(&key(&(type_id, &m.date, m.value, m.notes.trim()))?)
            .is_none();
        summary.measurements.add(added);
        if added {
            let input = MeasurementInput {
                date: m.date.clone(),
                value: m.value,
                notes: m.notes.clone(),
            };
            at(body::add(tx, type_id, input), || {
                format!("“{}” on {}", m.measurement, m.date)
            })?;
        }
    }
    Ok(types)
}

/// A goal the phone already has stays, whatever its target.
fn add_goals(
    tx: &Transaction<'_>,
    data: &Data,
    library: &Library,
    types: &HashMap<String, i64>,
    summary: &mut ImportSummary,
) -> AppResult<()> {
    for g in &data.exercise_goals {
        let id = library.id(&g.exercise)?;
        let exists = tx
            .prepare("SELECT 1 FROM exercise_goals WHERE exercise_id = ?1 AND metric = ?2")?
            .exists(params![id, g.metric.as_str()])?;
        summary.goals.add(!exists);
        if !exists {
            at(
                goals::set_exercise(tx, id, g.metric, Some(g.target), &g.created_on),
                || format!("Goal for “{}”", g.exercise),
            )?;
        }
    }
    for g in &data.measurement_goals {
        let id = *types
            .get(&fold(&g.measurement))
            .ok_or_else(|| missing("the measurement", &g.measurement))?;
        let exists = tx
            .prepare("SELECT 1 FROM measurement_goals WHERE type_id = ?1")?
            .exists([id])?;
        summary.goals.add(!exists);
        if !exists {
            let goal = MeasurementGoal {
                direction: g.direction,
                target: g.target,
            };
            at(body::set_goal(tx, id, Some(goal), &g.created_on), || {
                format!("Goal for “{}”", g.measurement)
            })?;
        }
    }
    if let Some(new) = &data.targets {
        let mut targets = goals::all(tx)?.targets;
        fn fill<T: Copy>(mine: &mut Option<T>, theirs: Option<T>, count: &mut Count) {
            if theirs.is_some() {
                count.add(mine.is_none());
                *mine = mine.or(theirs);
            }
        }
        let count = &mut summary.goals;
        fill(&mut targets.workouts_per_week, new.workouts_per_week, count);
        fill(&mut targets.calories, new.calories, count);
        fill(&mut targets.protein, new.protein, count);
        fill(&mut targets.carbohydrates, new.carbohydrates, count);
        fill(&mut targets.fat, new.fat, count);
        fill(&mut targets.fibre, new.fibre, count);
        fill(&mut targets.steps_per_day, new.steps_per_day, count);
        at(goals::set_targets(tx, &targets), || "Goals".into())?;
    }
    Ok(())
}
