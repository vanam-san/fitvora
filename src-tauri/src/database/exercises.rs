//! Exercise library: categories, built-in and custom exercises.

use rusqlite::{Connection, OptionalExtension, Row, params};

use super::{check_order, check_text, unique_name};
use crate::error::{AppError, AppResult};
use crate::models::{Category, Exercise, ExerciseInput, ExerciseLibrary};

const COLUMNS: &str = "id, name, category_id, exercise_type, primary_muscle, secondary_muscles,
    equipment, instructions, favourite, built_in";

fn from_row(r: &Row<'_>) -> rusqlite::Result<Exercise> {
    Ok(Exercise {
        id: r.get(0)?,
        name: r.get(1)?,
        category_id: r.get(2)?,
        exercise_type: r.get(3)?,
        primary_muscle: r.get(4)?,
        secondary_muscles: r.get(5)?,
        equipment: r.get(6)?,
        instructions: r.get(7)?,
        favourite: r.get(8)?,
        built_in: r.get(9)?,
    })
}

pub fn library(conn: &Connection) -> AppResult<ExerciseLibrary> {
    let categories = conn
        .prepare("SELECT id, name, colour FROM exercise_categories ORDER BY position, id")?
        .query_map([], |r| {
            Ok(Category {
                id: r.get(0)?,
                name: r.get(1)?,
                colour: r.get(2)?,
            })
        })?
        .collect::<Result<_, _>>()?;
    let exercises = conn
        .prepare(&format!("SELECT {COLUMNS} FROM exercises ORDER BY name"))?
        .query_map([], from_row)?
        .collect::<Result<_, _>>()?;
    Ok(ExerciseLibrary {
        categories,
        exercises,
    })
}

fn get(conn: &Connection, id: i64) -> AppResult<Exercise> {
    conn.query_row(
        &format!("SELECT {COLUMNS} FROM exercises WHERE id = ?1"),
        [id],
        from_row,
    )
    .optional()?
    .ok_or_else(|| AppError::Rejected("This exercise no longer exists.".into()))
}

/// Trim the text fields and check their lengths.
fn clean(input: ExerciseInput) -> AppResult<ExerciseInput> {
    Ok(ExerciseInput {
        name: check_text("Name", &input.name, 1, 120)?,
        primary_muscle: check_text("Primary muscle", &input.primary_muscle, 0, 120)?,
        secondary_muscles: check_text("Secondary muscles", &input.secondary_muscles, 0, 200)?,
        equipment: check_text("Equipment", &input.equipment, 0, 120)?,
        instructions: check_text("Instructions", &input.instructions, 0, 5000)?,
        ..input
    })
}

pub fn create(conn: &Connection, input: ExerciseInput) -> AppResult<i64> {
    let e = clean(input)?;
    conn.execute(
        "INSERT INTO exercises (name, category_id, exercise_type, primary_muscle,
           secondary_muscles, equipment, instructions) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            e.name,
            e.category_id,
            e.exercise_type.as_str(),
            e.primary_muscle,
            e.secondary_muscles,
            e.equipment,
            e.instructions
        ],
    )
    .map_err(|err| unique_name(err, "an exercise", &e.name))?;
    Ok(conn.last_insert_rowid())
}

/// The type never changes. A built-in exercise can only move to another category.
pub fn update(conn: &Connection, id: i64, input: ExerciseInput) -> AppResult<()> {
    let old = get(conn, id)?;
    let e = clean(input)?;
    if e.exercise_type != old.exercise_type {
        return Err(AppError::Rejected(
            "The type of an exercise cannot be changed.".into(),
        ));
    }
    let same_text = e.name == old.name
        && e.primary_muscle == old.primary_muscle
        && e.secondary_muscles == old.secondary_muscles
        && e.equipment == old.equipment
        && e.instructions == old.instructions;
    if old.built_in && !same_text {
        return Err(AppError::Rejected(
            "Only the category of a built-in exercise can be changed.".into(),
        ));
    }
    conn.execute(
        "UPDATE exercises SET name = ?2, category_id = ?3, primary_muscle = ?4,
           secondary_muscles = ?5, equipment = ?6, instructions = ?7 WHERE id = ?1",
        params![
            id,
            e.name,
            e.category_id,
            e.primary_muscle,
            e.secondary_muscles,
            e.equipment,
            e.instructions
        ],
    )
    .map_err(|err| unique_name(err, "an exercise", &e.name))?;
    Ok(())
}

pub fn set_favourite(conn: &Connection, id: i64, favourite: bool) -> AppResult<()> {
    conn.execute(
        "UPDATE exercises SET favourite = ?2 WHERE id = ?1",
        params![id, favourite],
    )?;
    Ok(())
}

/// Names of the routines that contain the exercise.
pub fn usage(conn: &Connection, id: i64) -> AppResult<Vec<String>> {
    Ok(conn
        .prepare(
            "SELECT name FROM routines
             WHERE id IN (SELECT routine_id FROM routine_exercises WHERE exercise_id = ?1)
             ORDER BY position, id",
        )?
        .query_map([id], |r| r.get(0))?
        .collect::<Result<_, _>>()?)
}

/// Delete a custom exercise, also from routines. Workouts keep its name.
pub fn delete(conn: &mut Connection, id: i64) -> AppResult<()> {
    let tx = conn.transaction()?;
    if get(&tx, id)?.built_in {
        return Err(AppError::Rejected(
            "Built-in exercises cannot be deleted.".into(),
        ));
    }
    tx.execute("DELETE FROM exercises WHERE id = ?1", [id])?;
    // A superset needs at least two exercises.
    tx.execute(
        "UPDATE routine_exercises SET superset_group = NULL
         WHERE superset_group IS NOT NULL AND NOT EXISTS (
           SELECT 1 FROM routine_exercises o
           WHERE o.routine_id = routine_exercises.routine_id AND o.id <> routine_exercises.id
             AND o.superset_group = routine_exercises.superset_group)",
        [],
    )?;
    tx.commit()?;
    Ok(())
}

fn check_colour(colour: &str) -> AppResult<String> {
    let colour = colour.to_ascii_lowercase();
    let hex = colour.strip_prefix('#').unwrap_or_default();
    if hex.len() == 6 && hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        Ok(colour)
    } else {
        Err(AppError::Invalid("colour must be #rrggbb".into()))
    }
}

pub fn create_category(conn: &Connection, name: &str, colour: &str) -> AppResult<i64> {
    let name = check_text("Name", name, 1, 60)?;
    conn.execute(
        "INSERT INTO exercise_categories (name, colour, position)
         VALUES (?1, ?2, (SELECT coalesce(max(position), 0) + 1 FROM exercise_categories))",
        params![name, check_colour(colour)?],
    )
    .map_err(|err| unique_name(err, "a category", &name))?;
    Ok(conn.last_insert_rowid())
}

pub fn update_category(conn: &Connection, id: i64, name: &str, colour: &str) -> AppResult<()> {
    let name = check_text("Name", name, 1, 60)?;
    let changed = conn
        .execute(
            "UPDATE exercise_categories SET name = ?2, colour = ?3 WHERE id = ?1",
            params![id, name, check_colour(colour)?],
        )
        .map_err(|err| unique_name(err, "a category", &name))?;
    if changed == 0 {
        return Err(AppError::Rejected("This category no longer exists.".into()));
    }
    Ok(())
}

/// Its exercises stay and become uncategorised.
pub fn delete_category(conn: &Connection, id: i64) -> AppResult<()> {
    conn.execute("DELETE FROM exercise_categories WHERE id = ?1", [id])?;
    Ok(())
}

pub fn reorder_categories(conn: &mut Connection, ids: &[i64]) -> AppResult<()> {
    let tx = conn.transaction()?;
    check_order(&tx, "SELECT id FROM exercise_categories", ids)?;
    for (position, id) in (1_i64..).zip(ids) {
        tx.execute(
            "UPDATE exercise_categories SET position = ?2 WHERE id = ?1",
            [*id, position],
        )?;
    }
    tx.commit()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::routines;
    use crate::database::testing::{db, item, rejected, routine};
    use crate::models::ExerciseType;

    fn input(name: &str) -> ExerciseInput {
        ExerciseInput {
            name: name.into(),
            category_id: Some(1),
            exercise_type: ExerciseType::Reps,
            primary_muscle: "Chest".into(),
            secondary_muscles: String::new(),
            equipment: String::new(),
            instructions: String::new(),
        }
    }

    #[test]
    fn custom_exercise_create_edit_favourite_delete() {
        let mut conn = db();
        let id = create(&conn, input("  Ring Dip ")).unwrap();
        let e = get(&conn, id).unwrap();
        assert_eq!((e.name.as_str(), e.built_in), ("Ring Dip", false));
        assert_eq!(e.exercise_type, ExerciseType::Reps);

        let changed = ExerciseInput {
            category_id: None,
            equipment: "Rings".into(),
            ..input("Ring dips")
        };
        update(&conn, id, changed).unwrap();
        set_favourite(&conn, id, true).unwrap();
        let e = get(&conn, id).unwrap();
        assert_eq!((e.name.as_str(), e.category_id), ("Ring dips", None));
        assert_eq!((e.equipment.as_str(), e.favourite), ("Rings", true));

        delete(&mut conn, id).unwrap();
        assert_eq!(rejected(get(&conn, id)), "This exercise no longer exists.");
        assert_eq!(library(&conn).unwrap().exercises.len(), 170);
    }

    #[test]
    fn names_are_unique_and_required() {
        let conn = db();
        assert_eq!(
            rejected(create(&conn, input("deadlift"))),
            "There is already an exercise called “deadlift”."
        );
        assert_eq!(rejected(create(&conn, input("  "))), "Name is required.");
        assert!(rejected(create(&conn, input(&"é".repeat(121)))).contains("at most 120"));
        create(&conn, input(&"é".repeat(120))).unwrap();
        let unknown_category = ExerciseInput {
            category_id: Some(999),
            ..input("X")
        };
        assert!(create(&conn, unknown_category).is_err());
    }

    #[test]
    fn type_is_fixed_and_built_in_exercises_are_protected() {
        let mut conn = db();
        let id = create(&conn, input("Ring Dip")).unwrap();
        let other_type = ExerciseInput {
            exercise_type: ExerciseType::Time,
            ..input("Ring Dip")
        };
        assert!(rejected(update(&conn, id, other_type)).contains("type"));

        let b = get(&conn, 1).unwrap();
        let same = ExerciseInput {
            name: b.name,
            category_id: Some(2),
            exercise_type: b.exercise_type,
            primary_muscle: b.primary_muscle,
            secondary_muscles: b.secondary_muscles,
            equipment: b.equipment,
            instructions: b.instructions,
        };
        update(&conn, 1, same.clone()).unwrap();
        assert_eq!(get(&conn, 1).unwrap().category_id, Some(2));
        let renamed = ExerciseInput {
            name: "Mine".into(),
            ..same
        };
        assert!(rejected(update(&conn, 1, renamed)).contains("built-in"));
        assert!(rejected(delete(&mut conn, 1)).contains("cannot be deleted"));
    }

    #[test]
    fn deleting_an_exercise_unlinks_a_superset_of_one() {
        let mut conn = db();
        let id = create(&conn, input("Ring Dip")).unwrap();
        let group = |exercise_id, group| crate::models::RoutineExercise {
            superset_group: Some(group),
            ..item(exercise_id)
        };
        let r = routine(
            &mut conn,
            "Push",
            vec![group(id, 1), group(1, 1), group(2, 2), group(3, 2)],
        );
        assert_eq!(usage(&conn, id).unwrap(), ["Push"]);
        delete(&mut conn, id).unwrap();
        let groups: Vec<_> = routines::get(&conn, r)
            .unwrap()
            .exercises
            .iter()
            .map(|e| (e.exercise_id, e.superset_group))
            .collect();
        assert_eq!(groups, [(1, None), (2, Some(2)), (3, Some(2))]);
    }

    #[test]
    fn categories_create_edit_reorder_delete() {
        let mut conn = db();
        let id = create_category(&conn, "Mobility", "#ABCDEF").unwrap();
        update_category(&conn, id, "Stretching", "#abcde0").unwrap();
        assert!(rejected(update_category(&conn, id, "chest", "#abcde0")).contains("“chest”"));
        assert!(create_category(&conn, "X", "red").is_err());
        assert!(create_category(&conn, "X", "#ggg000").is_err());

        let mut ids: Vec<i64> = library(&conn)
            .unwrap()
            .categories
            .iter()
            .map(|c| c.id)
            .collect();
        assert_eq!(ids.last(), Some(&id));
        ids.rotate_right(1);
        reorder_categories(&mut conn, &ids).unwrap();
        let first = library(&conn).unwrap().categories.remove(0);
        assert_eq!(
            (first.name.as_str(), first.colour.as_str()),
            ("Stretching", "#abcde0")
        );
        assert!(reorder_categories(&mut conn, &ids[1..]).is_err());

        delete_category(&conn, 1).unwrap();
        assert_eq!(
            get(&conn, 2).unwrap().category_id,
            None,
            "bench press stays"
        );
    }
}
