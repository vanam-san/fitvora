//! Dashboards and their cards. What a card means is up to the app (`src/lib/dashboard.ts`).

use rusqlite::{Connection, OptionalExtension, params};
use serde_json::Value;

use super::{check_order, check_text};
use crate::error::{AppError, AppResult};
use crate::models::Dashboard;

const MAX_CARDS: usize = 60;
const MAX_DASHBOARDS: i64 = 30;

pub fn list(conn: &Connection) -> AppResult<Vec<Dashboard>> {
    let rows: Vec<(i64, String, String)> = conn
        .prepare("SELECT id, name, cards FROM dashboards ORDER BY position, id")?
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
        .collect::<Result<_, _>>()?;
    rows.into_iter()
        .map(|(id, name, cards)| {
            let cards =
                serde_json::from_str(&cards).map_err(|e| AppError::Invalid(e.to_string()))?;
            Ok(Dashboard { id, name, cards })
        })
        .collect()
}

/// Add a dashboard at the end, or replace one.
pub fn save(conn: &Connection, id: Option<i64>, name: &str, cards: &[Value]) -> AppResult<i64> {
    let name = check_text("Name", name, 1, 40)?;
    if cards.len() > MAX_CARDS {
        return Err(AppError::Rejected(format!(
            "A dashboard can have at most {MAX_CARDS} cards."
        )));
    }
    if !cards.iter().all(Value::is_object) {
        return Err(AppError::Invalid("a card must be an object".into()));
    }
    let cards = serde_json::to_string(cards).map_err(|e| AppError::Invalid(e.to_string()))?;
    let Some(id) = id else {
        let count: i64 = conn.query_row("SELECT count(*) FROM dashboards", [], |r| r.get(0))?;
        if count >= MAX_DASHBOARDS {
            return Err(AppError::Rejected(format!(
                "You can have at most {MAX_DASHBOARDS} dashboards."
            )));
        }
        conn.execute(
            "INSERT INTO dashboards (name, position, cards)
             VALUES (?1, (SELECT coalesce(max(position), 0) + 1 FROM dashboards), ?2)",
            params![name, cards],
        )?;
        return Ok(conn.last_insert_rowid());
    };
    let changed = conn.execute(
        "UPDATE dashboards SET name = ?2, cards = ?3 WHERE id = ?1",
        params![id, name, cards],
    )?;
    if changed == 0 {
        return Err(AppError::Rejected(
            "This dashboard no longer exists.".into(),
        ));
    }
    Ok(id)
}

pub fn reorder(conn: &mut Connection, ids: &[i64]) -> AppResult<()> {
    check_order(conn, "SELECT id FROM dashboards", ids)?;
    let tx = conn.transaction()?;
    for (position, id) in (1_i64..).zip(ids) {
        tx.execute(
            "UPDATE dashboards SET position = ?2 WHERE id = ?1",
            [*id, position],
        )?;
    }
    tx.commit()?;
    Ok(())
}

/// The last dashboard stays, so there is always one to show.
pub fn delete(conn: &Connection, id: i64) -> AppResult<()> {
    let other: Option<i64> = conn
        .query_row("SELECT id FROM dashboards WHERE id <> ?1", [id], |r| {
            r.get(0)
        })
        .optional()?;
    if other.is_none() {
        return Err(AppError::Rejected("Keep at least one dashboard.".into()));
    }
    conn.execute("DELETE FROM dashboards WHERE id = ?1", [id])?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::testing::{db, rejected};
    use serde_json::json;

    #[test]
    fn starts_with_one_dashboard_that_cannot_be_deleted() {
        let conn = db();
        let start = list(&conn).unwrap();
        assert_eq!(start.len(), 1);
        assert!(!start[0].cards.is_empty());
        rejected(delete(&conn, start[0].id));
    }

    #[test]
    fn dashboards_are_added_changed_ordered_and_deleted() {
        let mut conn = db();
        let first = list(&conn).unwrap()[0].id;
        let card = json!({ "kind": "steps", "period": "7" });
        let id = save(&conn, None, " Walking ", &[card.clone(), card.clone()]).unwrap();
        save(&conn, Some(id), "Steps", std::slice::from_ref(&card)).unwrap();
        reorder(&mut conn, &[id, first]).unwrap();
        let all = list(&conn).unwrap();
        assert_eq!((all[0].id, all[0].name.as_str()), (id, "Steps"));
        assert_eq!(all[0].cards, [card]);
        assert!(reorder(&mut conn, &[id]).is_err());
        delete(&conn, first).unwrap();
        assert_eq!(list(&conn).unwrap().len(), 1);
    }

    #[test]
    fn bad_dashboards_are_refused() {
        let conn = db();
        rejected(save(&conn, None, " ", &[]));
        rejected(save(&conn, Some(99), "Gone", &[]));
        rejected(save(&conn, None, "Full", &vec![json!({}); MAX_CARDS + 1]));
        assert!(save(&conn, None, "Odd", &[json!("text")]).is_err());
    }
}
