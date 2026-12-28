//! Totals of finished workouts, food and body weight. Days are returned as they are; the
//! frontend puts them into weeks, months and years, because the first weekday is a setting.

use rusqlite::{Connection, OptionalExtension, Params, params};

use super::plan::check_date;
use crate::error::{AppError, AppResult};
use crate::models::{
    CategorySets, FoodDayTotal, MeasuredValue, Statistics, TrainingDay, TrainingTotals,
    WorkoutStatistics,
};

/// Sums of done sets, for `workouts w` joined with its exercises `x` and sets `s`.
const SET_SUMS: &str = "count(s.id), coalesce(sum(s.reps), 0),
    coalesce(sum(s.weight_kg * s.reps), 0.0), coalesce(sum(s.distance_m), 0.0)";
const SET_JOINS: &str = "LEFT JOIN workout_exercises x ON x.workout_id = w.id
    LEFT JOIN workout_sets s ON s.workout_exercise_id = x.id AND s.done = 1";

/// Done sets by the exercises' current categories, the most first. Sets without a category,
/// also those of deleted exercises, are counted together.
fn categories(
    conn: &Connection,
    filter: &str,
    params: impl Params,
) -> AppResult<Vec<CategorySets>> {
    Ok(conn
        .prepare(&format!(
            "SELECT c.name, c.colour, count(*) FROM workouts w
             JOIN workout_exercises x ON x.workout_id = w.id
             JOIN workout_sets s ON s.workout_exercise_id = x.id AND s.done = 1
             LEFT JOIN exercises e ON e.id = x.exercise_id
             LEFT JOIN exercise_categories c ON c.id = e.category_id
             WHERE w.status = 'completed' AND {filter}
             GROUP BY c.id ORDER BY count(*) DESC, c.position IS NULL, c.position"
        ))?
        .query_map(params, |r| {
            Ok(CategorySets {
                name: r.get(0)?,
                colour: r.get(1)?,
                sets: r.get(2)?,
            })
        })?
        .collect::<Result<_, _>>()?)
}

/// Everything from `from` to `to`, both included. Days without anything are left out.
pub fn range(conn: &Connection, from: &str, to: &str) -> AppResult<Statistics> {
    check_date(conn, from)?;
    check_date(conn, to)?;
    if from > to {
        return Err(AppError::Invalid("the range ends before it starts".into()));
    }
    // Time is summed per workout first: joining the sets would count it once for each set.
    let training = conn
        .prepare(&format!(
            "SELECT day, count(*), sum(elapsed), sum(sets), sum(reps), sum(volume), sum(distance)
             FROM (SELECT w.workout_date AS day, w.elapsed_ms AS elapsed, t.*
                   FROM workouts w JOIN (
                     SELECT w.id AS workout, count(s.id) AS sets, coalesce(sum(s.reps), 0) AS reps,
                       coalesce(sum(s.weight_kg * s.reps), 0.0) AS volume,
                       coalesce(sum(s.distance_m), 0.0) AS distance
                     FROM workouts w {SET_JOINS}
                     WHERE w.status = 'completed' AND w.workout_date BETWEEN ?1 AND ?2
                     GROUP BY w.id) t ON t.workout = w.id)
             GROUP BY day ORDER BY day"
        ))?
        .query_map([from, to], |r| {
            Ok(TrainingDay {
                date: r.get(0)?,
                totals: TrainingTotals {
                    workouts: r.get(1)?,
                    elapsed_ms: r.get(2)?,
                    sets: r.get(3)?,
                    reps: r.get(4)?,
                    volume_kg: r.get(5)?,
                    distance_m: r.get(6)?,
                },
            })
        })?
        .collect::<Result<_, _>>()?;
    let food = conn
        .prepare(
            "SELECT entry_date, sum(calories * servings), sum(protein * servings),
               sum(carbohydrates * servings), sum(fat * servings), sum(fibre * servings)
             FROM food_entries WHERE entry_date BETWEEN ?1 AND ?2
             GROUP BY entry_date ORDER BY entry_date",
        )?
        .query_map([from, to], |r| {
            Ok(FoodDayTotal {
                date: r.get(0)?,
                calories: r.get(1)?,
                protein: r.get(2)?,
                carbohydrates: r.get(3)?,
                fat: r.get(4)?,
                fibre: r.get(5)?,
            })
        })?
        .collect::<Result<_, _>>()?;
    // The last weight logged on each day, as in the Body section.
    let weights = conn
        .prepare(
            "SELECT measured_on, value FROM measurements WHERE id IN (
               SELECT max(m.id) FROM measurements m
               JOIN measurement_types t ON t.id = m.type_id AND t.key = 'weight'
               WHERE m.measured_on BETWEEN ?1 AND ?2 GROUP BY m.measured_on)
             ORDER BY measured_on",
        )?
        .query_map([from, to], |r| {
            Ok(MeasuredValue {
                date: r.get(0)?,
                value: r.get(1)?,
            })
        })?
        .collect::<Result<_, _>>()?;
    Ok(Statistics {
        training,
        categories: categories(conn, "w.workout_date BETWEEN ?1 AND ?2", [from, to])?,
        food,
        weights,
    })
}

/// Totals of one finished workout, the newest without an id, and its neighbours in time.
/// `None` when there is none.
pub fn workout(conn: &Connection, id: Option<i64>) -> AppResult<Option<WorkoutStatistics>> {
    let found = conn
        .query_row(
            &format!(
                "SELECT w.id, w.name, w.workout_date, w.elapsed_ms, {SET_SUMS}
                 FROM workouts w {SET_JOINS}
                 WHERE w.id = (SELECT id FROM workouts WHERE status = 'completed'
                   AND (?1 IS NULL OR id = ?1)
                   ORDER BY workout_date DESC, completed_at_ms DESC, id DESC LIMIT 1)
                 GROUP BY w.id"
            ),
            [id],
            |r| {
                Ok(WorkoutStatistics {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    date: r.get(2)?,
                    totals: TrainingTotals {
                        workouts: 1,
                        elapsed_ms: r.get(3)?,
                        sets: r.get(4)?,
                        reps: r.get(5)?,
                        volume_kg: r.get(6)?,
                        distance_m: r.get(7)?,
                    },
                    categories: Vec::new(),
                    previous: None,
                    next: None,
                })
            },
        )
        .optional()?;
    let Some(mut found) = found else {
        return Ok(None);
    };
    let neighbour = |sign: &str, order: &str| {
        conn.query_row(
            &format!(
                "SELECT id FROM workouts WHERE status = 'completed'
                   AND (workout_date, completed_at_ms, id) {sign}
                     (SELECT workout_date, completed_at_ms, id FROM workouts WHERE id = ?1)
                 ORDER BY workout_date {order}, completed_at_ms {order}, id {order} LIMIT 1"
            ),
            [found.id],
            |r| r.get(0),
        )
        .optional()
    };
    let (previous, next) = (neighbour("<", "DESC")?, neighbour(">", "ASC")?);
    found.categories = categories(conn, "w.id = ?1", params![found.id])?;
    Ok(Some(WorkoutStatistics {
        previous,
        next,
        ..found
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::testing::{Logged, db, exercise_of, finished};

    #[test]
    fn days_add_up_workouts_without_counting_time_twice() {
        let conn = db();
        let bench = exercise_of(&conn, "weight_reps");
        let run = exercise_of(&conn, "distance_time");
        let lifts = [Logged::lift(bench, 100.0, 5), Logged::lift(bench, 50.0, 10)];
        finished(&conn, "2027-01-04", &lifts);
        finished(
            &conn,
            "2027-01-04",
            &[Logged::effort(run, Some(5000.0), Some(1500))],
        );
        finished(&conn, "2027-01-05", &lifts);
        finished(&conn, "2027-01-06", &lifts);
        let s = range(&conn, "2027-01-04", "2027-01-05").unwrap();
        assert_eq!(s.training.len(), 2);
        let t = &s.training[0].totals;
        assert_eq!((t.workouts, t.sets, t.reps), (2, 3, 15));
        assert_eq!(t.elapsed_ms, 2 * 60_000);
        assert_eq!((t.volume_kg, t.distance_m), (1000.0, 5000.0));
        assert_eq!(s.categories.iter().map(|c| c.sets).sum::<i64>(), 5);
        assert_eq!(s.categories[0].sets, 4);
    }

    #[test]
    fn sets_of_deleted_exercises_still_count() {
        let conn = db();
        let bench = exercise_of(&conn, "weight_reps");
        finished(&conn, "2027-01-04", &[Logged::lift(bench, 100.0, 5)]);
        conn.execute("DELETE FROM exercises WHERE id = ?1", [bench])
            .unwrap();
        let s = range(&conn, "2027-01-01", "2027-12-31").unwrap();
        assert_eq!(s.training[0].totals.volume_kg, 500.0);
        assert_eq!((&s.categories[0].name, s.categories[0].sets), (&None, 1));
    }

    #[test]
    fn unfinished_workouts_and_bad_ranges_are_left_out() {
        let conn = db();
        let bench = exercise_of(&conn, "weight_reps");
        finished(&conn, "2027-01-04", &[Logged::lift(bench, 100.0, 5)]);
        conn.execute(
            "UPDATE workouts SET status = 'planned', completed_at_ms = NULL",
            [],
        )
        .unwrap();
        let s = range(&conn, "2027-01-04", "2027-01-04").unwrap();
        assert!(s.training.is_empty() && s.categories.is_empty());
        assert!(workout(&conn, None).unwrap().is_none());
        assert!(range(&conn, "2027-01-05", "2027-01-04").is_err());
        assert!(range(&conn, "2027-02-30", "2027-03-01").is_err());
    }

    #[test]
    fn food_and_weight_are_read_by_day() {
        let conn = db();
        conn.execute_batch(
            "INSERT INTO food_entries (entry_date, kind, name, servings, calories, protein, fibre) VALUES
               ('2027-01-04', 'meal', 'Rice', 2, 100, 4, 1.5), ('2027-01-04', 'snack', 'Bar', 0.5, 200, 10, 6),
               ('2027-01-06', 'meal', 'Rice', 1, 100, 4, 1.5);
             INSERT INTO measurements (type_id, measured_on, value) VALUES
               (1, '2027-01-04', 80), (1, '2027-01-04', 79.5), (1, '2027-01-07', 79),
               (2, '2027-01-05', 20);",
        )
        .unwrap();
        let s = range(&conn, "2027-01-04", "2027-01-05").unwrap();
        assert_eq!(s.food.len(), 1);
        assert_eq!((s.food[0].calories, s.food[0].protein), (300.0, 13.0));
        assert_eq!(s.food[0].fibre, 6.0);
        let weights: Vec<_> = s.weights.iter().map(|w| w.value).collect();
        assert_eq!(weights, [79.5]);
    }

    #[test]
    fn steps_through_workouts_in_the_order_they_were_done() {
        let conn = db();
        let bench = exercise_of(&conn, "weight_reps");
        let lift = [Logged::lift(bench, 100.0, 5)];
        let late = finished(&conn, "2027-01-09", &lift);
        let a = finished(&conn, "2027-01-04", &lift);
        let b = finished(&conn, "2027-01-04", &lift);
        let newest = workout(&conn, None).unwrap().unwrap();
        assert_eq!(
            (newest.id, newest.previous, newest.next),
            (late, Some(b), None)
        );
        let first = workout(&conn, Some(a)).unwrap().unwrap();
        assert_eq!((first.previous, first.next), (None, Some(b)));
        assert_eq!(first.totals.volume_kg, 500.0);
        assert_eq!(first.categories.len(), 1);
        assert!(workout(&conn, Some(999)).unwrap().is_none());
    }
}
