//! Food presets, meal presets and the daily food journal.

use rusqlite::{Connection, OptionalExtension, Row, Transaction, params};

use super::check_text;
use super::plan::check_date;
use crate::error::{AppError, AppResult};
use crate::models::{Food, FoodDetails, FoodEntry, FoodEntryInput, Meal, MealFood, MealInput};

const MAX_TEXT: usize = 120;
const MAX_SERVINGS: f64 = 1000.0;
const MAX_MEAL_FOODS: usize = 100;

pub(super) fn details(r: &Row<'_>, first: usize) -> rusqlite::Result<FoodDetails> {
    Ok(FoodDetails {
        name: r.get(first)?,
        serving: r.get(first + 1)?,
        calories: r.get(first + 2)?,
        protein: r.get(first + 3)?,
        carbohydrates: r.get(first + 4)?,
        fat: r.get(first + 5)?,
        fibre: r.get(first + 6)?,
    })
}

/// Trimmed texts, and nutrients within the limits of the tables.
fn check_details(food: FoodDetails) -> AppResult<FoodDetails> {
    for (label, value, max, unit) in [
        ("Calories", food.calories, 20_000.0, "kcal"),
        ("Protein", food.protein, 5_000.0, "g"),
        ("Carbohydrates", food.carbohydrates, 5_000.0, "g"),
        ("Fat", food.fat, 5_000.0, "g"),
        ("Fibre", food.fibre, 5_000.0, "g"),
    ] {
        if !(0.0..=max).contains(&value) {
            return Err(AppError::Rejected(format!(
                "{label} must be from 0 to {max} {unit} per serving."
            )));
        }
    }
    Ok(FoodDetails {
        name: check_text("Name", &food.name, 1, MAX_TEXT)?,
        serving: check_text("Serving", &food.serving, 0, MAX_TEXT)?,
        ..food
    })
}

fn check_servings(servings: f64) -> AppResult<()> {
    if servings > 0.0 && servings <= MAX_SERVINGS {
        return Ok(());
    }
    Err(AppError::Rejected(format!(
        "Servings must be more than 0 and at most {MAX_SERVINGS}."
    )))
}

pub fn list(conn: &Connection) -> AppResult<Vec<Food>> {
    Ok(conn
        .prepare(
            "SELECT id, name, serving, calories, protein, carbohydrates, fat, fibre
             FROM foods ORDER BY name COLLATE NOCASE, id",
        )?
        .query_map([], |r| {
            Ok(Food {
                id: r.get(0)?,
                details: details(r, 1)?,
            })
        })?
        .collect::<Result<_, _>>()?)
}

/// Create a preset, or change the one with this id. Returns its id.
pub fn save(conn: &Connection, id: Option<i64>, food: FoodDetails) -> AppResult<i64> {
    let f = check_details(food)?;
    let Some(id) = id else {
        conn.execute(
            "INSERT INTO foods (name, serving, calories, protein, carbohydrates, fat, fibre)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                f.name,
                f.serving,
                f.calories,
                f.protein,
                f.carbohydrates,
                f.fat,
                f.fibre
            ],
        )?;
        return Ok(conn.last_insert_rowid());
    };
    let changed = conn.execute(
        "UPDATE foods SET name = ?2, serving = ?3, calories = ?4, protein = ?5,
           carbohydrates = ?6, fat = ?7, fibre = ?8 WHERE id = ?1",
        params![
            id,
            f.name,
            f.serving,
            f.calories,
            f.protein,
            f.carbohydrates,
            f.fat,
            f.fibre
        ],
    )?;
    if changed == 0 {
        return Err(AppError::Rejected("This preset no longer exists.".into()));
    }
    Ok(id)
}

/// Entries made from the preset keep their own copy of it.
pub fn delete(conn: &Connection, id: i64) -> AppResult<()> {
    conn.execute("DELETE FROM foods WHERE id = ?1", [id])?;
    Ok(())
}

const ENTRY_SQL: &str = "SELECT id, food_id, entry_date, kind, servings,
    name, serving, calories, protein, carbohydrates, fat, fibre FROM food_entries";

fn entry(r: &Row<'_>) -> rusqlite::Result<FoodEntry> {
    Ok(FoodEntry {
        id: r.get(0)?,
        entry: FoodEntryInput {
            food_id: r.get(1)?,
            date: r.get(2)?,
            kind: r.get(3)?,
            servings: r.get(4)?,
            details: details(r, 5)?,
        },
    })
}

/// Everything logged on a day, in the order it was added.
pub fn day(conn: &Connection, date: &str) -> AppResult<Vec<FoodEntry>> {
    check_date(conn, date)?;
    Ok(conn
        .prepare(&format!("{ENTRY_SQL} WHERE entry_date = ?1 ORDER BY id"))?
        .query_map([date], entry)?
        .collect::<Result<_, _>>()?)
}

fn entry_gone() -> AppError {
    AppError::Rejected("This entry no longer exists.".into())
}

pub fn get_entry(conn: &Connection, id: i64) -> AppResult<FoodEntry> {
    conn.query_row(&format!("{ENTRY_SQL} WHERE id = ?1"), [id], entry)
        .optional()?
        .ok_or_else(entry_gone)
}

/// Log a food, or change the entry with this id. Returns its id. The link to a preset that was
/// deleted in the meantime is dropped.
pub fn save_entry(conn: &Connection, id: Option<i64>, input: FoodEntryInput) -> AppResult<i64> {
    check_date(conn, &input.date)?;
    check_servings(input.servings)?;
    let f = check_details(input.details)?;
    let Some(id) = id else {
        conn.execute(
            "INSERT INTO food_entries (food_id, entry_date, kind, servings,
               name, serving, calories, protein, carbohydrates, fat, fibre)
             VALUES ((SELECT id FROM foods WHERE id = ?1), ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                input.food_id,
                input.date,
                input.kind.as_str(),
                input.servings,
                f.name,
                f.serving,
                f.calories,
                f.protein,
                f.carbohydrates,
                f.fat,
                f.fibre
            ],
        )?;
        return Ok(conn.last_insert_rowid());
    };
    let changed = conn.execute(
        "UPDATE food_entries SET food_id = (SELECT id FROM foods WHERE id = ?2), entry_date = ?3,
           kind = ?4, servings = ?5, name = ?6, serving = ?7, calories = ?8, protein = ?9,
           carbohydrates = ?10, fat = ?11, fibre = ?12 WHERE id = ?1",
        params![
            id,
            input.food_id,
            input.date,
            input.kind.as_str(),
            input.servings,
            f.name,
            f.serving,
            f.calories,
            f.protein,
            f.carbohydrates,
            f.fat,
            f.fibre
        ],
    )?;
    if changed == 0 {
        return Err(entry_gone());
    }
    Ok(id)
}

pub fn delete_entry(conn: &Connection, id: i64) -> AppResult<()> {
    conn.execute("DELETE FROM food_entries WHERE id = ?1", [id])?;
    Ok(())
}

/// Meal presets by name, each with its foods in order.
pub fn list_meals(conn: &Connection) -> AppResult<Vec<Meal>> {
    let mut foods = conn.prepare(
        "SELECT kind, servings, name, serving, calories, protein, carbohydrates, fat, fibre
         FROM meal_foods WHERE meal_id = ?1 ORDER BY position, id",
    )?;
    let heads: Vec<(i64, String)> = conn
        .prepare("SELECT id, name FROM meals ORDER BY name COLLATE NOCASE, id")?
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<Result<_, _>>()?;
    heads
        .into_iter()
        .map(|(id, name)| {
            let foods = foods
                .query_map([id], |r| {
                    Ok(MealFood {
                        kind: r.get(0)?,
                        servings: r.get(1)?,
                        details: details(r, 2)?,
                    })
                })?
                .collect::<Result<_, _>>()?;
            Ok(Meal {
                id,
                meal: MealInput { name, foods },
            })
        })
        .collect()
}

fn meal_gone() -> AppError {
    AppError::Rejected("This meal preset no longer exists.".into())
}

/// Create a meal preset, or replace the one with this id. Returns its id. The caller owns the
/// transaction.
pub(super) fn write_meal(
    tx: &Transaction<'_>,
    id: Option<i64>,
    input: MealInput,
) -> AppResult<i64> {
    let name = check_text("Name", &input.name, 1, MAX_TEXT)?;
    if input.foods.is_empty() {
        return Err(AppError::Rejected("Add at least one food.".into()));
    }
    if input.foods.len() > MAX_MEAL_FOODS {
        return Err(AppError::Rejected(format!(
            "A meal can have at most {MAX_MEAL_FOODS} foods."
        )));
    }
    let id = match id {
        None => {
            tx.execute("INSERT INTO meals (name) VALUES (?1)", [name])?;
            tx.last_insert_rowid()
        }
        Some(id) => {
            if tx.execute(
                "UPDATE meals SET name = ?2 WHERE id = ?1",
                params![id, name],
            )? == 0
            {
                return Err(meal_gone());
            }
            tx.execute("DELETE FROM meal_foods WHERE meal_id = ?1", [id])?;
            id
        }
    };
    let mut insert = tx.prepare(
        "INSERT INTO meal_foods (meal_id, position, kind, servings,
           name, serving, calories, protein, carbohydrates, fat, fibre)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
    )?;
    for (position, food) in (0_i64..).zip(input.foods) {
        check_servings(food.servings)?;
        let f = check_details(food.details)?;
        insert.execute(params![
            id,
            position,
            food.kind.as_str(),
            food.servings,
            f.name,
            f.serving,
            f.calories,
            f.protein,
            f.carbohydrates,
            f.fat,
            f.fibre
        ])?;
    }
    Ok(id)
}

pub fn save_meal(conn: &mut Connection, id: Option<i64>, input: MealInput) -> AppResult<i64> {
    let tx = conn.transaction()?;
    let id = write_meal(&tx, id, input)?;
    tx.commit()?;
    Ok(id)
}

/// Days it was logged on stay as they are.
pub fn delete_meal(conn: &Connection, id: i64) -> AppResult<()> {
    conn.execute("DELETE FROM meals WHERE id = ?1", [id])?;
    Ok(())
}

/// Add every food of a meal preset to a day.
pub fn log_meal(conn: &Connection, id: i64, date: &str) -> AppResult<()> {
    check_date(conn, date)?;
    // One statement, so a day gets all of the foods or none.
    let added = conn.execute(
        "INSERT INTO food_entries (entry_date, kind, servings,
           name, serving, calories, protein, carbohydrates, fat, fibre)
         SELECT ?2, kind, servings, name, serving, calories, protein, carbohydrates, fat, fibre
         FROM meal_foods WHERE meal_id = ?1 ORDER BY position, id",
        params![id, date],
    )?;
    if added == 0 {
        return Err(meal_gone());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::testing::{db, rejected};
    use crate::models::FoodKind;

    const DAY: &str = "2027-01-04";

    fn oats() -> FoodDetails {
        FoodDetails {
            name: "Oats".into(),
            serving: "50 g".into(),
            calories: 190.5,
            protein: 6.5,
            carbohydrates: 30.0,
            fat: 3.5,
            fibre: 5.0,
        }
    }

    fn log(date: &str, food_id: Option<i64>, details: FoodDetails) -> FoodEntryInput {
        FoodEntryInput {
            food_id,
            date: date.into(),
            kind: FoodKind::Meal,
            servings: 1.5,
            details,
        }
    }

    #[test]
    fn presets_are_created_changed_listed_by_name_and_deleted() {
        let conn = db();
        let named = |name: &str| FoodDetails {
            name: name.into(),
            ..oats()
        };
        let id = save(&conn, None, named("  oats ")).unwrap();
        save(&conn, None, named("Milk")).unwrap();
        save(&conn, None, named("apple")).unwrap();
        let names = || -> Vec<String> {
            let foods = list(&conn).unwrap();
            foods.into_iter().map(|f| f.details.name).collect()
        };
        assert_eq!(names(), ["apple", "Milk", "oats"]);

        let bread = FoodDetails {
            fibre: 7.5,
            ..named("Bread")
        };
        assert_eq!(save(&conn, Some(id), bread.clone()).unwrap(), id);
        assert_eq!(names(), ["apple", "Bread", "Milk"]);
        assert_eq!(list(&conn).unwrap()[1].details, bread);
        delete(&conn, id).unwrap();
        assert_eq!(names(), ["apple", "Milk"]);
        assert!(rejected(save(&conn, Some(id), oats())).contains("no longer"));
    }

    #[test]
    fn past_entries_keep_the_preset_as_it_was() {
        let conn = db();
        let food = save(&conn, None, oats()).unwrap();
        let id = save_entry(&conn, None, log(DAY, Some(food), oats())).unwrap();
        let before = get_entry(&conn, id).unwrap();
        assert_eq!(before.entry.food_id, Some(food));

        let changed = FoodDetails {
            name: "Muesli".into(),
            calories: 400.0,
            ..oats()
        };
        save(&conn, Some(food), changed).unwrap();
        assert_eq!(get_entry(&conn, id).unwrap(), before);

        delete(&conn, food).unwrap();
        let after = get_entry(&conn, id).unwrap();
        assert_eq!(after.entry, log(DAY, None, oats()));
        // Saving with the link to the deleted preset still works.
        save_entry(&conn, Some(id), before.entry.clone()).unwrap();
        let new = save_entry(&conn, None, before.entry).unwrap();
        assert_eq!(get_entry(&conn, new).unwrap().entry.food_id, None);
    }

    #[test]
    fn a_day_lists_its_entries_in_the_order_they_were_added() {
        let conn = db();
        let add = |date: &str, kind| {
            let input = FoodEntryInput {
                kind,
                ..log(date, None, oats())
            };
            save_entry(&conn, None, input).unwrap()
        };
        let drink = add(DAY, FoodKind::Drink);
        let meal = add(DAY, FoodKind::Meal);
        let other = add("2027-01-05", FoodKind::Snack);
        let ids = |date| -> Vec<i64> { day(&conn, date).unwrap().iter().map(|e| e.id).collect() };
        assert_eq!(ids(DAY), [drink, meal]);

        // Change every field of one, which moves it to the other day.
        let input = FoodEntryInput {
            food_id: None,
            date: "2027-01-05".into(),
            kind: FoodKind::Snack,
            servings: 0.25,
            details: FoodDetails {
                name: "Tea".into(),
                serving: String::new(),
                calories: 1.0,
                protein: 2.0,
                carbohydrates: 3.0,
                fat: 4.0,
                fibre: 6.0,
            },
        };
        save_entry(&conn, Some(drink), input.clone()).unwrap();
        assert_eq!(get_entry(&conn, drink).unwrap().entry, input);
        assert_eq!(ids(DAY), [meal]);
        assert_eq!(ids("2027-01-05"), [drink, other]);

        delete_entry(&conn, drink).unwrap();
        assert_eq!(ids("2027-01-05"), [other]);
        assert!(rejected(get_entry(&conn, drink)).contains("no longer"));
        assert!(rejected(save_entry(&conn, Some(drink), input)).contains("no longer"));
    }

    #[test]
    fn limits_are_checked() {
        let conn = db();
        let max = FoodDetails {
            name: "é".repeat(120),
            serving: "é".repeat(120),
            calories: 20_000.0,
            protein: 5_000.0,
            carbohydrates: 5_000.0,
            fat: 5_000.0,
            fibre: 5_000.0,
        };
        save(&conn, None, max.clone()).unwrap();
        save_entry(
            &conn,
            None,
            FoodEntryInput {
                servings: 1000.0,
                ..log("2028-02-29", None, max)
            },
        )
        .unwrap();

        let bad: [fn(&mut FoodDetails); 9] = [
            |f| f.name = "  ".into(),
            |f| f.name = "x".repeat(121),
            |f| f.serving = "x".repeat(121),
            |f| f.calories = -0.1,
            |f| f.calories = f64::NAN,
            |f| f.protein = 5_000.1,
            |f| f.carbohydrates = -1.0,
            |f| f.fat = f64::INFINITY,
            |f| f.fibre = 5_000.1,
        ];
        for change in bad {
            let mut food = oats();
            change(&mut food);
            rejected(save(&conn, None, food.clone()));
            rejected(save_entry(&conn, None, log(DAY, None, food)));
        }
        for servings in [0.0, -1.0, 1000.1, f64::NAN] {
            let input = FoodEntryInput {
                servings,
                ..log(DAY, None, oats())
            };
            rejected(save_entry(&conn, None, input));
        }
        for date in ["2027-02-29", "2027-1-4", "today", ""] {
            assert!(day(&conn, date).is_err());
            assert!(save_entry(&conn, None, log(date, None, oats())).is_err());
        }
        assert_eq!(list(&conn).unwrap().len(), 1);
        assert!(day(&conn, DAY).unwrap().is_empty());
    }

    #[test]
    fn json_is_flat_for_the_frontend() {
        let entry = FoodEntry {
            id: 7,
            entry: log(DAY, Some(2), oats()),
        };
        let json = serde_json::to_value(&entry).unwrap();
        assert_eq!(
            json,
            serde_json::json!({
                "id": 7, "foodId": 2, "date": DAY, "kind": "meal", "servings": 1.5,
                "name": "Oats", "serving": "50 g", "calories": 190.5, "protein": 6.5,
                "carbohydrates": 30.0, "fat": 3.5, "fibre": 5.0,
            })
        );
        assert_eq!(
            serde_json::from_value::<FoodEntryInput>(json).unwrap(),
            entry.entry
        );
    }

    fn breakfast() -> MealInput {
        let food = |kind, servings, name: &str| MealFood {
            kind,
            servings,
            details: FoodDetails {
                name: name.into(),
                ..oats()
            },
        };
        MealInput {
            name: "Breakfast".into(),
            foods: vec![
                food(FoodKind::Meal, 1.5, "Oats"),
                food(FoodKind::Drink, 1.0, "Coffee"),
                food(FoodKind::Meal, 0.5, "Apple"),
            ],
        }
    }

    #[test]
    fn meals_are_saved_whole_listed_by_name_and_deleted() {
        let mut conn = db();
        let id = save_meal(&mut conn, None, breakfast()).unwrap();
        let other = MealInput {
            name: " apple pie ".into(),
            ..breakfast()
        };
        save_meal(&mut conn, None, other).unwrap();
        let meals = list_meals(&conn).unwrap();
        assert_eq!(meals[0].meal.name, "apple pie");
        assert_eq!((meals[1].id, &meals[1].meal), (id, &breakfast()));

        let mut changed = breakfast();
        changed.name = "Brunch".into();
        changed.foods.remove(0);
        changed.foods.reverse();
        assert_eq!(save_meal(&mut conn, Some(id), changed.clone()).unwrap(), id);
        assert_eq!(list_meals(&conn).unwrap()[1].meal, changed);

        delete_meal(&conn, id).unwrap();
        assert_eq!(list_meals(&conn).unwrap().len(), 1);
        let left: i64 = conn
            .query_row("SELECT count(*) FROM meal_foods", [], |r| r.get(0))
            .unwrap();
        assert_eq!(left, 3);
        assert!(rejected(save_meal(&mut conn, Some(id), changed)).contains("no longer"));
    }

    #[test]
    fn a_logged_meal_does_not_change_with_its_preset() {
        let mut conn = db();
        let id = save_meal(&mut conn, None, breakfast()).unwrap();
        log_meal(&conn, id, DAY).unwrap();
        let logged = || -> Vec<MealFood> {
            let entries = day(&conn, DAY).unwrap();
            entries
                .into_iter()
                .map(|e| MealFood {
                    kind: e.entry.kind,
                    servings: e.entry.servings,
                    details: e.entry.details,
                })
                .collect()
        };
        assert_eq!(logged(), breakfast().foods);
        delete_meal(&conn, id).unwrap();
        assert_eq!(logged(), breakfast().foods);

        assert!(rejected(log_meal(&conn, id, DAY)).contains("no longer"));
        assert!(log_meal(&conn, id, "2027-02-30").is_err());
        assert_eq!(logged().len(), 3);
    }

    #[test]
    fn a_meal_that_is_not_possible_changes_nothing() {
        let mut conn = db();
        let id = save_meal(&mut conn, None, breakfast()).unwrap();
        let bad: [fn(&mut MealInput); 6] = [
            |m| m.name = " ".into(),
            |m| m.name = "x".repeat(121),
            |m| m.foods.clear(),
            |m| m.foods = vec![m.foods[0].clone(); 101],
            |m| m.foods[2].servings = 0.0,
            |m| m.foods[2].details.fibre = f64::NAN,
        ];
        for change in bad {
            let mut meal = breakfast();
            change(&mut meal);
            rejected(save_meal(&mut conn, None, meal.clone()));
            rejected(save_meal(&mut conn, Some(id), meal));
        }
        let meals = list_meals(&conn).unwrap();
        assert_eq!(meals.len(), 1);
        assert_eq!(meals[0].meal, breakfast());
    }
}
