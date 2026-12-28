use rusqlite::Connection;

use super::csv::{Table, write};
use super::*;
use crate::database::testing::{db, exercise_of, rejected};

/// Every kind of record, with supersets, notes, repeated entries and text that is hard on CSV.
fn full() -> Connection {
    let mut conn = db();
    let time = exercise_of(&conn, "time");
    let run = exercise_of(&conn, "distance_time");
    let push_up = exercise_of(&conn, "reps");
    conn.execute_batch(&format!(
        "INSERT INTO exercise_categories (id, name, colour, position) VALUES (50, 'Mobilität', '#123456', 99);
         INSERT INTO exercises (id, name, category_id, exercise_type, favourite)
           VALUES (500, '=Überzug, \"schwer\"', 50, 'weight_reps', 1);
         UPDATE exercises SET favourite = 1 WHERE id = 1;
         INSERT INTO routines (id, name, notes, position) VALUES (7, 'Push', 'b', 2), (8, 'Push', 'a', 1);
         INSERT INTO routine_exercises (routine_id, exercise_id, position, superset_group, planned_sets, planned_reps, rest_seconds, notes)
           VALUES (7, 1, 0, 1, 3, 5, 60, 'n'), (7, 500, 1, 1, 3, 8, 60, ''), (8, {time}, 0, NULL, 2, NULL, NULL, '');
         INSERT INTO weekly_plan VALUES (1, '2027-01-04');
         INSERT INTO weekly_plan_days VALUES (1, 7), (3, 8);
         INSERT INTO weekly_plan_changes VALUES ('2027-01-11', 'skip', NULL), ('2027-01-13', 'swap', 7);
         INSERT INTO workouts (id, name, routine_id, workout_date, status, notes, started_at_ms, completed_at_ms, elapsed_ms)
           VALUES (1, 'Leg day', 7, '2027-01-04', 'completed', 'Zeile 1
Zeile 2, \"gut\"', 1799056800123, 1799060400123, 3600000),
                  (2, '筋トレ 💪', NULL, '2027-01-04', 'completed', '', 1799070000456, 1799071000456, 1000000);
         INSERT INTO workouts (id, name, workout_date, status) VALUES (3, 'Next', '2027-02-01', 'planned'), (4, 'Next', '2027-02-01', 'planned');
         INSERT INTO workouts (id, name, workout_date, status, started_at_ms) VALUES (5, 'Running now', '2027-01-05', 'paused', 5);
         INSERT INTO workout_exercises (id, workout_id, exercise_id, exercise_name, exercise_type, position, superset_group, rest_seconds, notes)
           VALUES (1, 1, 1, 'Barbell Squat', 'weight_reps', 0, 1, 90, '-tief'),
                  (2, 1, 500, '=Überzug, \"schwer\"', 'weight_reps', 1, 1, 90, ''),
                  (3, 1, {push_up}, 'Push-Up', 'reps', 2, NULL, NULL, ''),
                  (4, 1, {push_up}, 'Push-Up', 'reps', 3, NULL, NULL, 'again'),
                  (5, 2, {run}, 'Running', 'distance_time', 0, NULL, NULL, ''),
                  (6, 2, {time}, 'Plank', 'time', 1, NULL, NULL, ''),
                  (7, 3, 1, 'Barbell Squat', 'weight_reps', 0, NULL, NULL, '');
         INSERT INTO workout_sets (workout_exercise_id, position, weight_kg, reps, distance_m, duration_seconds, done, notes)
           VALUES (1, 0, 61.23496995, 5, NULL, NULL, 1, ''), (1, 1, 62.5, 5, NULL, NULL, 1, '''quoted'),
                  (2, 0, 20, 8, NULL, NULL, 1, ''), (3, 0, NULL, 12, NULL, NULL, 1, ''),
                  (4, 0, NULL, 10, NULL, NULL, 1, ''), (5, 0, NULL, NULL, 5012.5, 1500, 1, ''),
                  (6, 0, NULL, NULL, NULL, 60, 1, ''), (7, 0, 60, 5, NULL, NULL, 0, '');
         INSERT INTO foods (id, name, serving, calories, protein, carbohydrates, fat, fibre) VALUES (3, 'Reis', '100 g', 130, 2.7, 28.2, 0.3, 1.4);
         INSERT INTO food_entries (food_id, entry_date, kind, name, serving, servings, calories, protein, carbohydrates, fat, fibre)
           VALUES (3, '2027-01-04', 'meal', 'Reis', '100 g', 1.5, 130, 2.7, 28.2, 0.3, 1.4),
                  (NULL, '2027-01-04', 'drink', '@Tee', '', 1, 0, 0, 0, 0, 0), (NULL, '2027-01-04', 'drink', '@Tee', '', 1, 0, 0, 0, 0, 0);
         INSERT INTO meals (id, name) VALUES (5, 'Mittag'), (6, 'Frühstück');
         INSERT INTO meal_foods (meal_id, position, kind, name, serving, servings, calories, fibre)
           VALUES (5, 0, 'meal', 'Reis', '100 g', 1.5, 130, 1.4), (5, 1, 'drink', '@Tee', '', 1, 0, 0), (6, 0, 'meal', 'Brot', '', 2, 80, 3.5);
         INSERT INTO measurement_types (id, name, unit, position, visible) VALUES (40, 'Wade', 'in', 40, 0);
         INSERT INTO measurements (type_id, measured_on, value, notes)
           VALUES (1, '2027-01-04', 80.5, 'nüchtern'), (1, '2027-01-04', 80.5, 'nüchtern'), (40, '2027-01-05', 15.25, '');
         INSERT INTO exercise_goals (exercise_id, metric, target, created_on) VALUES (500, 'estimated_1rm', 40, '2027-01-01');
         INSERT INTO measurement_goals VALUES (1, 'reach', 78, '2027-01-01'), (40, 'increase', NULL, '2027-01-02');
         INSERT INTO step_hours VALUES ('2027-01-04', 8, 4200), ('2027-01-04', 23, 12), ('2027-01-05', 0, 7);
         INSERT INTO step_days VALUES ('2027-01-03', 6000, 0), ('2027-01-04', -200, 1);
         UPDATE profile SET height_cm = 172.5, sex = 'male', born_on = '1990-05-01', activity = 'very_active', aim = 'gain';
         UPDATE targets SET workouts_per_week = 3, protein = 140, steps_per_day = 9000, fibre = 30;"
    ))
    .unwrap();
    // The paused workout must not matter to the round trips.
    assert!(crate::database::workouts::current(&conn).unwrap().is_some());
    let tx = conn.transaction().unwrap();
    tx.commit().unwrap();
    conn
}

fn import(conn: &mut Connection, bytes: &[u8]) -> AppResult<ImportSummary> {
    let data = parse(conn, bytes)?;
    let tx = conn.transaction()?;
    let summary = merge(&tx, &data)?;
    tx.commit()?;
    Ok(summary)
}

fn added(s: &ImportSummary) -> usize {
    [
        s.workouts,
        s.routines,
        s.exercises,
        s.categories,
        s.food_entries,
        s.foods,
        s.meals,
        s.measurements,
        s.measurement_types,
        s.goals,
        s.weekly_plan,
        s.step_days,
        s.profile,
    ]
    .iter()
    .map(|c| c.added)
    .sum()
}

fn unchanged_after(conn: &mut Connection, bytes: &[u8]) -> String {
    let before = read(conn).unwrap();
    let message = rejected(import(conn, bytes));
    assert_eq!(read(conn).unwrap(), before, "{message}");
    message
}

#[test]
fn json_round_trip_is_exact() {
    let source = full();
    let json = to_json(&source, "1.0.0").unwrap();
    let mut target = db();
    let summary = import(&mut target, &json).unwrap();
    assert_eq!(read(&target).unwrap(), read(&source).unwrap());
    assert_eq!((summary.workouts.added, summary.routines.added), (4, 2));
    assert_eq!((summary.exercises.added, summary.exercises.kept), (1, 170));
    assert_eq!(summary.meals.added, 2);

    // Neither side gets anything twice.
    assert_eq!(added(&import(&mut target, &json).unwrap()), 0);
    let mut source = source;
    assert_eq!(added(&import(&mut source, &json).unwrap()), 0);
}

#[test]
fn csv_round_trips() {
    let source = full();
    let expected = read(&source).unwrap();
    let mut target = db();
    for table in [Table::Workouts, Table::Food, Table::Measurements] {
        let csv = write(&source, table).unwrap();
        assert!(added(&import(&mut target, &csv).unwrap()) > 0);
        assert_eq!(added(&import(&mut target, &csv).unwrap()), 0, "{table:?}");
    }
    let got = read(&target).unwrap();
    // Without links to routines and food presets, and without planned workouts.
    let mut workouts = expected.workouts.clone();
    workouts.retain(|w| w.started_at_ms.is_some());
    for w in &mut workouts {
        w.routine = None;
    }
    assert_eq!(got.workouts, workouts);
    let mut food = expected.food_entries.clone();
    for e in &mut food {
        e.food = None;
    }
    assert_eq!(got.food_entries, food);
    assert_eq!(got.measurements, expected.measurements);
    assert_eq!(
        got.exercises.last().unwrap().category.as_deref(),
        Some("Mobilität")
    );

    // A CSV file from this phone finds its own workouts.
    let mut source = source;
    let csv = write(&source, Table::Workouts).unwrap();
    assert_eq!(added(&import(&mut source, &csv).unwrap()), 0);
}

#[test]
fn an_empty_database_can_be_exported_and_imported() {
    let mut conn = db();
    let json = to_json(&conn, "1.0.0").unwrap();
    assert_eq!(added(&import(&mut conn, &json).unwrap()), 0);
    for table in [Table::Workouts, Table::Food, Table::Measurements] {
        let csv = write(&conn, table).unwrap();
        assert_eq!(added(&import(&mut conn, &csv).unwrap()), 0);
    }
}

#[test]
fn what_the_phone_has_is_never_changed() {
    let json = to_json(&full(), "1.0.0").unwrap();
    let mut conn = db();
    conn.execute_batch(
        "INSERT INTO workouts (name, workout_date, status, started_at_ms, completed_at_ms)
           VALUES ('Edited here', '2027-01-03', 'completed', 1799056800123, 1799060400123);
         INSERT INTO exercise_categories (name, colour, position) VALUES ('MOBILITÄT', '#ffffff', 50);
         INSERT INTO routines (id, name) VALUES (1, 'Mine');
         INSERT INTO weekly_plan_days VALUES (5, 1);
         INSERT INTO measurement_goals VALUES (1, 'decrease', NULL, '2026-01-01');
         UPDATE targets SET protein = 100;",
    )
    .unwrap();
    let summary = import(&mut conn, &json).unwrap();
    assert_eq!((summary.workouts.added, summary.workouts.kept), (3, 1));
    assert_eq!(
        (summary.weekly_plan.added, summary.weekly_plan.kept),
        (0, 1)
    );
    let data = read(&conn).unwrap();
    assert!(data.workouts.iter().any(|w| w.name == "Edited here"));
    assert!(!data.workouts.iter().any(|w| w.name == "Leg day"));
    assert_eq!(data.weekly_plan.days.len(), 1);
    assert_eq!(data.measurement_goals[0].direction, GoalDirection::Decrease);
    let targets = data.targets.unwrap();
    assert_eq!(
        (targets.workouts_per_week, targets.protein),
        (Some(3), Some(100.0))
    );
}

#[test]
fn same_name_with_another_type_or_unit_is_kept_apart() {
    let mut conn = db();
    let csv = "date,workout,exercise,exercise_type,time_seconds\n2027-01-04,A,deadlift,time,30\n";
    import(&mut conn, csv.as_bytes()).unwrap();
    assert_eq!(
        import(&mut conn, csv.as_bytes()).unwrap().exercises.added,
        0
    );
    let csv = "date,measurement,value,unit\n2027-01-04,Waist,31,in\n";
    import(&mut conn, csv.as_bytes()).unwrap();
    assert_eq!(added(&import(&mut conn, csv.as_bytes()).unwrap()), 0);
    let data = read(&conn).unwrap();
    assert_eq!(data.exercises.last().unwrap().name, "deadlift (imported)");
    assert_eq!(
        data.workouts[0].exercises[0].exercise.as_deref(),
        Some("deadlift (imported)")
    );
    assert_eq!(data.measurements[0].measurement, "Waist (in)");
}

#[test]
fn spreadsheets_with_semicolons_and_missing_columns_work() {
    let mut conn = db();
    let csv = "\u{feff}Date;Workout;Exercise;Set;Weight_kg;Reps\r\n\
               2027-01-04;Morning;Barbell Squat;1;62,5;5\r\n\
               2027-01-04;Morning;Barbell Squat;2;65;5\r\n\
               ;;;;;\r\n\
               2027-01-04;Evening;My Lift;;10,25;12\r\n";
    let summary = import(&mut conn, csv.as_bytes()).unwrap();
    assert_eq!((summary.workouts.added, summary.exercises.added), (2, 1));
    assert_eq!(added(&import(&mut conn, csv.as_bytes()).unwrap()), 0);
    let data = read(&conn).unwrap();
    let morning = data.workouts.iter().find(|w| w.name == "Morning").unwrap();
    assert_eq!(morning.exercises.len(), 1);
    assert_eq!(morning.exercises[0].sets[0].weight_kg, Some(62.5));
}

#[test]
fn bad_files_change_nothing_and_say_where() {
    let mut conn = full();
    for (file, expected) in [
        ("", "empty"),
        ("SQLite format 3\0", "backup"),
        ("{\"format\": \"other\"}", "not a Fitvora export"),
        (
            "{\"format\": \"fitvora-export\", \"formatVersion\": 2}",
            "newer version",
        ),
        ("{\"format\": \"fitvora-export\"", "could not be read"),
        ("name,age\nx,1\n", "columns are not known"),
        (
            "date,workout,exercise,reps\n2027-01-04,A,Push-Up,5\n2027-01-04,A,Push-Up,x\n",
            "Line 3",
        ),
        (
            "date,workout,exercise,reps\n04/01/2027,A,Push-Up,5\n",
            "date like",
        ),
        (
            "date,workout,exercise,reps\n2027-02-30,A,Push-Up,5\n",
            "YYYY-MM-DD",
        ),
        (
            "date,workout,exercise,reps\n2027-01-04,A,Push-Up,99999\n",
            "Workout “A” on 2027-01-04",
        ),
        (
            "date,workout,exercise,started_at,reps\n2027-01-04,A,Push-Up,soon,5\n",
            "started_at",
        ),
        (
            "date,kind,food\n2027-01-04,brunch,Egg\n",
            "meal, snack or drink",
        ),
        (
            "date,measurement,value,unit\n2027-01-04,Weight,NaN,kg\n",
            "not a number",
        ),
        (
            "date,measurement,value,unit\n2027-01-04,Weight,80,kg\n2027-01-05,Weight,170,lb\n",
            "earlier line",
        ),
    ] {
        let message = unchanged_after(&mut conn, file.as_bytes());
        assert!(message.contains(expected), "{file:?} gave {message:?}");
    }
    assert!(
        unchanged_after(&mut conn, b"date,workout,exercise\n2027-01-04,\xe4,x\n").contains("UTF-8")
    );
}

#[test]
fn a_failure_halfway_rolls_everything_back() {
    let mut document: serde_json::Value =
        serde_json::from_slice(&to_json(&full(), "1.0.0").unwrap()).unwrap();
    // Measurements come after workouts, routines and food.
    document["measurements"][2]["value"] = (-1).into();
    let mut conn = db();
    let message = unchanged_after(&mut conn, document.to_string().as_bytes());
    assert!(message.contains("Wade"), "{message}");

    document["measurements"][2]["value"] = 1.into();
    document["weeklyPlan"]["days"][0]["routine"] = 9.into();
    assert!(unchanged_after(&mut conn, document.to_string().as_bytes()).contains("routine number"));
    document["weeklyPlan"]["days"][0]["routine"] = 0.into();
    document["exercises"].as_array_mut().unwrap().pop();
    assert!(
        unchanged_after(&mut conn, document.to_string().as_bytes()).contains("does not contain")
    );
}

/// The published format: a file written by version 1 must stay readable.
#[test]
fn version_1_files_stay_readable() {
    let mut conn = db();
    let json = include_bytes!("../../../tests/fixtures/export-v1.json");
    let summary = import(&mut conn, json).unwrap();
    assert_eq!(
        (
            summary.workouts.added,
            summary.food_entries.added,
            summary.measurements.added
        ),
        (1, 1, 1)
    );
    // It is from before fibre and meal presets.
    let data = read(&conn).unwrap();
    assert_eq!(
        (data.foods[0].fibre, data.food_entries[0].details.fibre),
        (0.0, 0.0)
    );
    assert_eq!(data.targets.unwrap().fibre, None);
    assert!(data.meals.is_empty());
}

#[test]
fn food_csv_works_with_and_without_fibre() {
    let mut conn = db();
    let old = "date,kind,food,calories,fat\n2027-01-04,meal,Rice,130,0.3\n";
    import(&mut conn, old.as_bytes()).unwrap();
    let new = "date;kind;food;fibre\n2027-01-05;snack;Apple;2,4\n";
    import(&mut conn, new.as_bytes()).unwrap();
    let fibre: Vec<f64> = read(&conn)
        .unwrap()
        .food_entries
        .iter()
        .map(|e| e.details.fibre)
        .collect();
    assert_eq!(fibre, [0.0, 2.4]);
}

#[test]
fn an_old_file_adds_nothing_after_fibre_was_filled_in() {
    let mut conn = db();
    let json = include_bytes!("../../../tests/fixtures/export-v1.json");
    import(&mut conn, json).unwrap();
    conn.execute_batch("UPDATE foods SET fibre = 1.4; UPDATE food_entries SET fibre = 1.4;")
        .unwrap();
    assert_eq!(added(&import(&mut conn, json).unwrap()), 0);
    let csv = "date,kind,food,serving,servings,calories,protein,carbohydrates,fat\n\
               2027-01-04,meal,Rice,100 g,2,130,2.7,28,0.3\n";
    assert_eq!(added(&import(&mut conn, csv.as_bytes()).unwrap()), 0);
    // Another amount of fibre is another food.
    let other = csv
        .replace("fat\n", "fat,fibre\n")
        .replace("0.3\n", "0.3,2\n");
    assert_eq!(added(&import(&mut conn, other.as_bytes()).unwrap()), 1);
}

#[test]
fn foods_that_differ_only_in_fibre_keep_their_own_match() {
    let mut conn = db();
    let head = "date,kind,food,fibre\n";
    let line = |fibre: &str| format!("2027-01-04,meal,Rice,{fibre}\n");
    let one = format!("{head}{}", line("3"));
    import(&mut conn, one.as_bytes()).unwrap();
    let both = format!("{head}{}{}", line(""), line("3"));
    assert_eq!(added(&import(&mut conn, both.as_bytes()).unwrap()), 1);
    assert_eq!(added(&import(&mut conn, both.as_bytes()).unwrap()), 0);
    let entries = read(&conn).unwrap().food_entries;
    let fibre: Vec<f64> = entries.iter().map(|e| e.details.fibre).collect();
    assert_eq!(fibre, [3.0, 0.0]);
}

#[test]
fn meal_json_is_flat_for_the_frontend() {
    let meals = crate::database::nutrition::list_meals(&full()).unwrap();
    assert_eq!(
        serde_json::to_value(&meals[0]).unwrap(),
        serde_json::json!({ "id": 6, "name": "Frühstück", "foods": [{
            "kind": "meal", "servings": 2.0, "name": "Brot", "serving": "", "calories": 80.0,
            "protein": 0.0, "carbohydrates": 0.0, "fat": 0.0, "fibre": 3.5,
        }] })
    );
}

#[test]
fn a_bad_meal_in_a_file_changes_nothing_and_is_named() {
    let mut document: serde_json::Value =
        serde_json::from_slice(&to_json(&full(), "1.0.0").unwrap()).unwrap();
    document["meals"][0]["foods"][0]["servings"] = 0.into();
    let mut conn = db();
    let message = unchanged_after(&mut conn, document.to_string().as_bytes());
    assert!(message.contains("Meal “"), "{message}");
}
