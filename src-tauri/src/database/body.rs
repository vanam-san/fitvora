//! Body measurements: their types, values and goals. Body weight is a type like any other.

use rusqlite::{Connection, OptionalExtension, Row, params};

use super::plan::check_date;
use super::{check_order, check_text, unique_name};
use crate::error::{AppError, AppResult};
use crate::models::{
    GoalDirection, MeasuredValue, Measurement, MeasurementGoal, MeasurementInput, MeasurementType,
    WeighIn,
};

const MAX_NAME: usize = 60;
const MAX_UNIT: usize = 12;
const MAX_NOTES: usize = 500;

const WEIGHT_KEY: &str = "weight";
/// Values with this unit are stored in kilograms and shown in the chosen weight unit.
const KILOGRAMS: &str = "kg";

fn type_gone() -> AppError {
    AppError::Rejected("This measurement no longer exists.".into())
}

fn entry_gone() -> AppError {
    AppError::Rejected("This entry no longer exists.".into())
}

/// The limits of a value. Kilograms are left out of the message: people may use pounds.
fn check_value(unit: &str, value: f64) -> AppResult<()> {
    let (ok, message) = match unit {
        KILOGRAMS => (
            value > 0.0 && value <= 2_000.0,
            "This weight is not possible.",
        ),
        "%" => (
            (0.0..=100.0).contains(&value),
            "A percentage must be from 0 to 100.",
        ),
        _ => (
            (0.0..=100_000.0).contains(&value),
            "The value must be from 0 to 100,000.",
        ),
    };
    if ok {
        Ok(())
    } else {
        Err(AppError::Rejected(message.into()))
    }
}

fn unit_of(conn: &Connection, type_id: i64) -> AppResult<String> {
    conn.query_row(
        "SELECT unit FROM measurement_types WHERE id = ?1",
        [type_id],
        |r| r.get(0),
    )
    .optional()?
    .ok_or_else(type_gone)
}

fn measured(r: &Row<'_>, first: usize) -> rusqlite::Result<Option<MeasuredValue>> {
    let date: Option<String> = r.get(first)?;
    date.map(|date| {
        Ok(MeasuredValue {
            date,
            value: r.get(first + 1)?,
        })
    })
    .transpose()
}

/// Every type in its order, hidden ones included, with the two newest values and the goal.
pub fn types(conn: &Connection) -> AppResult<Vec<MeasurementType>> {
    Ok(conn
        .prepare(
            "WITH ranked AS (
               SELECT type_id, measured_on, value,
                 row_number() OVER (PARTITION BY type_id ORDER BY measured_on DESC, id DESC) AS n,
                 count(*) OVER (PARTITION BY type_id) AS entries
               FROM measurements
             )
             SELECT t.id, t.key, t.name, t.unit, t.visible, coalesce(a.entries, 0),
               a.measured_on, a.value, b.measured_on, b.value, g.direction, g.target
             FROM measurement_types t
             LEFT JOIN ranked a ON a.type_id = t.id AND a.n = 1
             LEFT JOIN ranked b ON b.type_id = t.id AND b.n = 2
             LEFT JOIN measurement_goals g ON g.type_id = t.id
             ORDER BY t.position, t.id",
        )?
        .query_map([], |r| {
            let direction: Option<GoalDirection> = r.get(10)?;
            let target = r.get(11)?;
            Ok(MeasurementType {
                id: r.get(0)?,
                key: r.get(1)?,
                name: r.get(2)?,
                unit: r.get(3)?,
                visible: r.get(4)?,
                entries: r.get(5)?,
                latest: measured(r, 6)?,
                previous: measured(r, 8)?,
                goal: direction.map(|direction| MeasurementGoal { direction, target }),
            })
        })?
        .collect::<Result<_, _>>()?)
}

/// Create a type at the end, or change the one with this id. Returns its id. The unit stays
/// once values or a goal use it, and always for a built-in type.
pub fn save_type(conn: &Connection, id: Option<i64>, name: &str, unit: &str) -> AppResult<i64> {
    let name = check_text("Name", name, 1, MAX_NAME)?;
    let mut unit = check_text("Unit", unit, 1, MAX_UNIT)?;
    if unit.eq_ignore_ascii_case(KILOGRAMS) {
        unit = KILOGRAMS.into();
    }
    let taken = |e| unique_name(e, "a measurement", &name);
    let Some(id) = id else {
        conn.execute(
            "INSERT INTO measurement_types (name, unit, position)
             VALUES (?1, ?2, (SELECT coalesce(max(position), 0) + 1 FROM measurement_types))",
            [&name, &unit],
        )
        .map_err(taken)?;
        return Ok(conn.last_insert_rowid());
    };
    if unit_of(conn, id)? != unit {
        let fixed: bool = conn.query_row(
            "SELECT key IS NOT NULL
               OR EXISTS (SELECT 1 FROM measurements WHERE type_id = ?1)
               OR EXISTS (SELECT 1 FROM measurement_goals WHERE type_id = ?1)
             FROM measurement_types WHERE id = ?1",
            [id],
            |r| r.get(0),
        )?;
        if fixed {
            return Err(AppError::Rejected(
                "The unit cannot change any more: it is already in use.".into(),
            ));
        }
    }
    conn.execute(
        "UPDATE measurement_types SET name = ?2, unit = ?3 WHERE id = ?1",
        params![id, name, unit],
    )
    .map_err(taken)?;
    Ok(id)
}

pub fn show_type(conn: &Connection, id: i64, visible: bool) -> AppResult<()> {
    let changed = conn.execute(
        "UPDATE measurement_types SET visible = ?2 WHERE id = ?1",
        params![id, visible],
    )?;
    if changed == 0 {
        return Err(type_gone());
    }
    Ok(())
}

pub fn reorder_types(conn: &mut Connection, ids: &[i64]) -> AppResult<()> {
    let tx = conn.transaction()?;
    check_order(&tx, "SELECT id FROM measurement_types", ids)?;
    for (position, id) in (1_i64..).zip(ids) {
        tx.execute(
            "UPDATE measurement_types SET position = ?2 WHERE id = ?1",
            [*id, position],
        )?;
    }
    tx.commit()?;
    Ok(())
}

/// Delete one of the user's own types with its values and goal.
pub fn delete_type(conn: &Connection, id: i64) -> AppResult<()> {
    let built_in: Option<bool> = conn
        .query_row(
            "SELECT key IS NOT NULL FROM measurement_types WHERE id = ?1",
            [id],
            |r| r.get(0),
        )
        .optional()?;
    if built_in == Some(true) {
        return Err(AppError::Rejected(
            "Built-in measurements can be hidden, but not deleted.".into(),
        ));
    }
    conn.execute("DELETE FROM measurement_types WHERE id = ?1", [id])?;
    Ok(())
}

/// Set, replace or (with `None`) remove the goal of a type.
pub fn set_goal(
    conn: &Connection,
    type_id: i64,
    goal: Option<MeasurementGoal>,
    today: &str,
) -> AppResult<()> {
    let unit = unit_of(conn, type_id)?;
    let Some(goal) = goal else {
        conn.execute(
            "DELETE FROM measurement_goals WHERE type_id = ?1",
            [type_id],
        )?;
        return Ok(());
    };
    check_date(conn, today)?;
    match goal.target {
        Some(target) => {
            check_value(&unit, target)?;
            if target <= 0.0 {
                return Err(AppError::Rejected("The goal must be more than 0.".into()));
            }
        }
        None if goal.direction == GoalDirection::Reach => {
            return Err(AppError::Rejected("Enter the value to reach.".into()));
        }
        None => {}
    }
    conn.execute(
        "INSERT INTO measurement_goals (type_id, direction, target, created_on)
         VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT (type_id) DO UPDATE SET
           direction = excluded.direction, target = excluded.target,
           created_on = excluded.created_on",
        params![type_id, goal.direction.as_str(), goal.target, today],
    )?;
    Ok(())
}

/// Every value of a type, newest first.
pub fn list(conn: &Connection, type_id: i64) -> AppResult<Vec<Measurement>> {
    Ok(conn
        .prepare(
            "SELECT id, measured_on, value, notes FROM measurements
             WHERE type_id = ?1 ORDER BY measured_on DESC, id DESC",
        )?
        .query_map([type_id], |r| {
            Ok(Measurement {
                id: r.get(0)?,
                entry: MeasurementInput {
                    date: r.get(1)?,
                    value: r.get(2)?,
                    notes: r.get(3)?,
                },
            })
        })?
        .collect::<Result<_, _>>()?)
}

/// Checks an entry and returns its trimmed notes.
fn check_entry(conn: &Connection, unit: &str, input: &MeasurementInput) -> AppResult<String> {
    check_date(conn, &input.date)?;
    check_value(unit, input.value)?;
    check_text("Notes", &input.notes, 0, MAX_NOTES)
}

pub fn add(conn: &Connection, type_id: i64, input: MeasurementInput) -> AppResult<i64> {
    let notes = check_entry(conn, &unit_of(conn, type_id)?, &input)?;
    conn.execute(
        "INSERT INTO measurements (type_id, measured_on, value, notes) VALUES (?1, ?2, ?3, ?4)",
        params![type_id, input.date, input.value, notes],
    )?;
    Ok(conn.last_insert_rowid())
}

pub fn update(conn: &Connection, id: i64, input: MeasurementInput) -> AppResult<()> {
    let type_id = conn
        .query_row(
            "SELECT type_id FROM measurements WHERE id = ?1",
            [id],
            |r| r.get(0),
        )
        .optional()?
        .ok_or_else(entry_gone)?;
    let notes = check_entry(conn, &unit_of(conn, type_id)?, &input)?;
    conn.execute(
        "UPDATE measurements SET measured_on = ?2, value = ?3, notes = ?4 WHERE id = ?1",
        params![id, input.date, input.value, notes],
    )?;
    Ok(())
}

pub fn delete(conn: &Connection, id: i64) -> AppResult<()> {
    conn.execute("DELETE FROM measurements WHERE id = ?1", [id])?;
    Ok(())
}

pub fn last_weigh_in(conn: &Connection) -> AppResult<WeighIn> {
    Ok(conn.query_row(
        "SELECT t.id, m.measured_on, m.value FROM measurement_types t
         LEFT JOIN measurements m ON m.type_id = t.id
         WHERE t.key = ?1 ORDER BY m.measured_on DESC, m.id DESC LIMIT 1",
        [WEIGHT_KEY],
        |r| {
            Ok(WeighIn {
                type_id: r.get(0)?,
                latest: measured(r, 1)?,
            })
        },
    )?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::testing::{db, rejected};

    const DAY: &str = "2027-01-04";

    fn value(date: &str, value: f64) -> MeasurementInput {
        MeasurementInput {
            date: date.into(),
            value,
            notes: String::new(),
        }
    }

    fn goal(direction: GoalDirection, target: Option<f64>) -> Option<MeasurementGoal> {
        Some(MeasurementGoal { direction, target })
    }

    fn get(conn: &Connection, id: i64) -> MeasurementType {
        let all = types(conn).unwrap();
        all.into_iter().find(|t| t.id == id).unwrap()
    }

    fn id_of(conn: &Connection, key: &str) -> i64 {
        let all = types(conn).unwrap();
        all.iter()
            .find(|t| t.key.as_deref() == Some(key))
            .unwrap()
            .id
    }

    #[test]
    fn types_show_the_two_newest_values_by_day_then_by_entry() {
        let conn = db();
        let weight = id_of(&conn, "weight");
        assert_eq!(types(&conn).unwrap().len(), 15);
        assert_eq!(types(&conn).unwrap()[0].id, weight);
        assert_eq!(get(&conn, weight).latest, None);

        add(&conn, weight, value("2027-01-05", 80.0)).unwrap();
        assert_eq!(get(&conn, weight).previous, None);
        add(&conn, weight, value("2027-01-05", 79.5)).unwrap();
        // Logged last, but for an earlier day.
        add(&conn, weight, value(DAY, 81.0)).unwrap();
        add(&conn, id_of(&conn, "waist"), value(DAY, 90.0)).unwrap();

        let t = get(&conn, weight);
        assert_eq!(t.entries, 3);
        assert_eq!(t.latest.unwrap().value, 79.5);
        assert_eq!(t.previous.unwrap().value, 80.0);
        let values: Vec<f64> = list(&conn, weight)
            .unwrap()
            .iter()
            .map(|m| m.entry.value)
            .collect();
        assert_eq!(values, [79.5, 80.0, 81.0]);
    }

    #[test]
    fn entries_are_changed_and_deleted() {
        let conn = db();
        let weight = id_of(&conn, "weight");
        let id = add(&conn, weight, value(DAY, 80.0)).unwrap();
        let changed = MeasurementInput {
            notes: "  after breakfast ".into(),
            ..value("2027-01-06", 80.4)
        };
        update(&conn, id, changed).unwrap();
        let entry = list(&conn, weight).unwrap().remove(0).entry;
        assert_eq!(
            (entry.date.as_str(), entry.value, entry.notes.as_str()),
            ("2027-01-06", 80.4, "after breakfast")
        );
        delete(&conn, id).unwrap();
        assert!(list(&conn, weight).unwrap().is_empty());
        assert!(rejected(update(&conn, id, value(DAY, 80.0))).contains("no longer"));
    }

    #[test]
    fn own_types_are_created_renamed_and_deleted_with_their_data() {
        let conn = db();
        let id = save_type(&conn, None, " Wrist ", "cm").unwrap();
        assert_eq!(types(&conn).unwrap().last().unwrap().id, id);
        assert!(rejected(save_type(&conn, None, "wrist", "cm")).contains("“wrist”"));
        assert!(rejected(save_type(&conn, Some(id), "Weight", "cm")).contains("“Weight”"));

        // The unit is free until something uses it.
        save_type(&conn, Some(id), "Vest", "KG").unwrap();
        assert_eq!(get(&conn, id).unit, "kg");
        set_goal(&conn, id, goal(GoalDirection::Increase, None), DAY).unwrap();
        assert!(rejected(save_type(&conn, Some(id), "Vest", "cm")).contains("unit"));
        set_goal(&conn, id, None, DAY).unwrap();
        save_type(&conn, Some(id), "Vest", "cm").unwrap();
        add(&conn, id, value(DAY, 10.0)).unwrap();
        assert!(rejected(save_type(&conn, Some(id), "Vest", "in")).contains("unit"));
        save_type(&conn, Some(id), "Left wrist", "cm").unwrap();
        assert_eq!(get(&conn, id).name, "Left wrist");

        delete_type(&conn, id).unwrap();
        assert!(list(&conn, id).unwrap().is_empty());
        assert_eq!(types(&conn).unwrap().len(), 15);
        assert!(rejected(save_type(&conn, Some(id), "Wrist", "cm")).contains("no longer"));
        assert!(rejected(add(&conn, id, value(DAY, 1.0))).contains("no longer"));
        assert!(rejected(show_type(&conn, id, true)).contains("no longer"));
    }

    #[test]
    fn built_in_types_can_be_renamed_and_hidden_only() {
        let conn = db();
        let waist = id_of(&conn, "waist");
        save_type(&conn, Some(waist), "Belly", "cm").unwrap();
        show_type(&conn, waist, false).unwrap();
        let t = get(&conn, waist);
        assert_eq!((t.name.as_str(), t.visible), ("Belly", false));
        rejected(save_type(&conn, Some(waist), "Belly", "in"));
        assert!(rejected(delete_type(&conn, waist)).contains("hidden"));
    }

    #[test]
    fn types_are_reordered() {
        let mut conn = db();
        let order =
            |conn: &Connection| -> Vec<i64> { types(conn).unwrap().iter().map(|t| t.id).collect() };
        let mut ids = order(&conn);
        ids.rotate_right(1);
        reorder_types(&mut conn, &ids).unwrap();
        assert_eq!(order(&conn), ids);
        assert!(reorder_types(&mut conn, &ids[1..]).is_err());
    }

    #[test]
    fn goals_are_set_replaced_and_removed() {
        let conn = db();
        let weight = id_of(&conn, "weight");
        for g in [
            goal(GoalDirection::Decrease, None),
            goal(GoalDirection::Increase, Some(85.0)),
            goal(GoalDirection::Reach, Some(75.5)),
            None,
        ] {
            set_goal(&conn, weight, g.clone(), DAY).unwrap();
            assert_eq!(get(&conn, weight).goal, g);
        }
        rejected(set_goal(
            &conn,
            weight,
            goal(GoalDirection::Reach, None),
            DAY,
        ));
        for target in [0.0, -1.0, 2_000.1, f64::NAN] {
            rejected(set_goal(
                &conn,
                weight,
                goal(GoalDirection::Increase, Some(target)),
                DAY,
            ));
        }
        let fat = id_of(&conn, "body_fat");
        rejected(set_goal(
            &conn,
            fat,
            goal(GoalDirection::Decrease, Some(0.0)),
            DAY,
        ));
        rejected(set_goal(&conn, 999, None, DAY));
    }

    #[test]
    fn values_dates_and_notes_are_checked() {
        let conn = db();
        let [weight, fat, neck] = ["weight", "body_fat", "neck"].map(|k| id_of(&conn, k));
        for (id, bad) in [
            (weight, 0.0),
            (weight, 2_000.1),
            (weight, f64::NAN),
            (fat, 100.1),
            (fat, -0.1),
            (neck, 100_000.1),
            (neck, f64::INFINITY),
        ] {
            rejected(add(&conn, id, value(DAY, bad)));
        }
        for (id, good) in [(weight, 2_000.0), (fat, 0.0), (fat, 100.0), (neck, 0.0)] {
            add(&conn, id, value(DAY, good)).unwrap();
        }
        for date in ["2027-02-29", "2027-1-4", ""] {
            assert!(add(&conn, weight, value(date, 80.0)).is_err());
        }
        let long = MeasurementInput {
            notes: "x".repeat(501),
            ..value(DAY, 80.0)
        };
        rejected(add(&conn, weight, long));
        for (name, unit) in [("", "cm"), ("Wrist", " "), ("Wrist", "centimetres!!")] {
            rejected(save_type(&conn, None, name, unit));
        }
    }

    #[test]
    fn the_last_weigh_in_is_the_newest_body_weight() {
        let conn = db();
        let weight = id_of(&conn, "weight");
        let empty = last_weigh_in(&conn).unwrap();
        assert_eq!((empty.type_id, empty.latest), (weight, None));
        add(&conn, weight, value("2027-01-05", 80.0)).unwrap();
        add(&conn, weight, value(DAY, 81.0)).unwrap();
        add(&conn, id_of(&conn, "neck"), value("2027-01-09", 40.0)).unwrap();
        // Also found when weight was renamed and hidden.
        save_type(&conn, Some(weight), "Body weight", "kg").unwrap();
        show_type(&conn, weight, false).unwrap();
        let latest = last_weigh_in(&conn).unwrap().latest.unwrap();
        assert_eq!((latest.date.as_str(), latest.value), ("2027-01-05", 80.0));
    }

    #[test]
    fn json_matches_the_frontend() {
        let conn = db();
        let weight = id_of(&conn, "weight");
        let id = add(&conn, weight, value(DAY, 80.0)).unwrap();
        set_goal(&conn, weight, goal(GoalDirection::Decrease, None), DAY).unwrap();
        assert_eq!(
            serde_json::to_value(get(&conn, weight)).unwrap(),
            serde_json::json!({
                "id": weight, "key": "weight", "name": "Weight", "unit": "kg", "visible": true,
                "entries": 1, "latest": { "date": DAY, "value": 80.0 }, "previous": null,
                "goal": { "direction": "decrease", "target": null },
            })
        );
        assert_eq!(
            serde_json::to_value(&list(&conn, weight).unwrap()[0]).unwrap(),
            serde_json::json!({ "id": id, "date": DAY, "value": 80.0, "notes": "" })
        );
    }
}
