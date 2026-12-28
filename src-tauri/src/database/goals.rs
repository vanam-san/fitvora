//! Goals for exercises, workouts per week and daily nutrition. Goals of body measurements are in
//! `body.rs`, next to their values.

use rusqlite::{Connection, OptionalExtension, params};

use super::in_range;
use super::plan::check_date;
use crate::error::{AppError, AppResult};
use crate::models::{ExerciseGoal, ExerciseType, GoalMetric, Goals, Targets};

fn rejected(message: &str) -> AppError {
    AppError::Rejected(message.into())
}

pub fn all(conn: &Connection) -> AppResult<Goals> {
    Ok(Goals {
        exercises: conn
            .prepare(
                "SELECT g.exercise_id, g.metric, g.target FROM exercise_goals g
                 JOIN exercises e ON e.id = g.exercise_id ORDER BY e.name, g.id",
            )?
            .query_map([], |r| {
                Ok(ExerciseGoal {
                    exercise_id: r.get(0)?,
                    metric: r.get(1)?,
                    target: r.get(2)?,
                })
            })?
            .collect::<Result<_, _>>()?,
        targets: conn.query_row(
            "SELECT workouts_per_week, calories, protein, carbohydrates, fat, steps_per_day, fibre FROM targets",
            [],
            |r| {
                Ok(Targets {
                    workouts_per_week: r.get(0)?,
                    calories: r.get(1)?,
                    protein: r.get(2)?,
                    carbohydrates: r.get(3)?,
                    fat: r.get(4)?,
                    steps_per_day: r.get(5)?,
                    fibre: r.get(6)?,
                })
            },
        )?,
    })
}

fn applies(metric: GoalMetric, kind: ExerciseType) -> bool {
    use GoalMetric::{Distance, EstimatedOneRepMax, Reps, Time, Volume, Weight};
    match kind {
        ExerciseType::WeightReps => matches!(metric, EstimatedOneRepMax | Weight | Reps | Volume),
        ExerciseType::Reps => metric == Reps,
        ExerciseType::DistanceTime => matches!(metric, Distance | Time),
        ExerciseType::Time => metric == Time,
    }
}

/// Set, replace or (with `None`) remove one goal of an exercise.
pub fn set_exercise(
    conn: &Connection,
    exercise_id: i64,
    metric: GoalMetric,
    target: Option<f64>,
    today: &str,
) -> AppResult<()> {
    let Some(target) = target else {
        conn.execute(
            "DELETE FROM exercise_goals WHERE exercise_id = ?1 AND metric = ?2",
            params![exercise_id, metric.as_str()],
        )?;
        return Ok(());
    };
    check_date(conn, today)?;
    let kind: ExerciseType = conn
        .query_row(
            "SELECT exercise_type FROM exercises WHERE id = ?1",
            [exercise_id],
            |r| r.get(0),
        )
        .optional()?
        .ok_or_else(|| rejected("This exercise no longer exists."))?;
    if !applies(metric, kind) {
        return Err(AppError::Invalid(
            "this goal does not fit the exercise type".into(),
        ));
    }
    // The limits of a set; volume is a whole workout.
    let max = match metric {
        GoalMetric::EstimatedOneRepMax | GoalMetric::Weight => 2_000.0,
        GoalMetric::Reps => 9_999.0,
        GoalMetric::Volume | GoalMetric::Distance => 1_000_000.0,
        GoalMetric::Time => 604_800.0,
    };
    if !(target > 0.0 && target <= max) {
        return Err(rejected("This goal is not possible."));
    }
    conn.execute(
        "INSERT INTO exercise_goals (exercise_id, metric, target, created_on)
         VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT (exercise_id, metric) DO UPDATE SET
           target = excluded.target, created_on = excluded.created_on",
        params![exercise_id, metric.as_str(), target, today],
    )?;
    Ok(())
}

/// Replace the weekly and daily goals; `None` removes one.
pub fn set_targets(conn: &Connection, targets: &Targets) -> AppResult<()> {
    if let Some(count) = targets.workouts_per_week {
        in_range("Workouts per week", count, 1, 14)?;
    }
    if let Some(steps) = targets.steps_per_day {
        in_range("Steps", steps, 100, 100_000)?;
    }
    for (name, value, max) in [
        ("Calories", targets.calories, 20_000.0),
        ("Protein", targets.protein, 5_000.0),
        ("Carbs", targets.carbohydrates, 5_000.0),
        ("Fat", targets.fat, 5_000.0),
        ("Fibre", targets.fibre, 5_000.0),
    ] {
        if value.is_some_and(|v| !(1.0..=max).contains(&v)) {
            return Err(AppError::Rejected(format!(
                "{name} must be from 1 to {max}."
            )));
        }
    }
    conn.execute(
        "UPDATE targets SET workouts_per_week = ?1, calories = ?2, protein = ?3,
           carbohydrates = ?4, fat = ?5, steps_per_day = ?6, fibre = ?7",
        params![
            targets.workouts_per_week,
            targets.calories,
            targets.protein,
            targets.carbohydrates,
            targets.fat,
            targets.steps_per_day,
            targets.fibre
        ],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::testing::{db, exercise_of, rejected};

    const DAY: &str = "2027-01-04";

    #[test]
    fn exercise_goals_are_set_replaced_and_removed() {
        let conn = db();
        let bench = exercise_of(&conn, "weight_reps");
        let set = |metric, target| set_exercise(&conn, bench, metric, target, DAY).unwrap();
        set(GoalMetric::Weight, Some(100.0));
        set(GoalMetric::EstimatedOneRepMax, Some(120.0));
        set(GoalMetric::Weight, Some(105.0));
        let goals = all(&conn).unwrap().exercises;
        let shown: Vec<_> = goals.iter().map(|g| (g.metric, g.target)).collect();
        assert_eq!(
            shown,
            [
                (GoalMetric::Weight, 105.0),
                (GoalMetric::EstimatedOneRepMax, 120.0)
            ]
        );
        set(GoalMetric::Weight, None);
        assert_eq!(all(&conn).unwrap().exercises.len(), 1);
        conn.execute("DELETE FROM exercises WHERE id = ?1", [bench])
            .unwrap();
        assert!(all(&conn).unwrap().exercises.is_empty());
    }

    #[test]
    fn goals_must_fit_the_exercise_and_be_possible() {
        let conn = db();
        let plank = exercise_of(&conn, "time");
        let set = |id, metric, target| set_exercise(&conn, id, metric, Some(target), DAY);
        set(plank, GoalMetric::Time, 120.0).unwrap();
        assert!(set(plank, GoalMetric::Weight, 100.0).is_err());
        for bad in [0.0, -1.0, f64::NAN, 604_801.0] {
            rejected(set(plank, GoalMetric::Time, bad));
        }
        rejected(set(9999, GoalMetric::Time, 60.0));
    }

    #[test]
    fn targets_are_saved_and_checked() {
        let conn = db();
        let none = all(&conn).unwrap().targets;
        assert_eq!(none.workouts_per_week, None);
        let targets = Targets {
            workouts_per_week: Some(4),
            calories: Some(2500.0),
            protein: Some(160.0),
            steps_per_day: Some(8000),
            fibre: Some(30.0),
            ..none.clone()
        };
        set_targets(&conn, &targets).unwrap();
        assert_eq!(all(&conn).unwrap().targets, targets);
        for bad in [
            Targets {
                workouts_per_week: Some(15),
                ..none.clone()
            },
            Targets {
                steps_per_day: Some(50),
                ..none.clone()
            },
            Targets {
                calories: Some(0.0),
                ..none.clone()
            },
            Targets {
                fibre: Some(0.5),
                ..none.clone()
            },
            Targets {
                fat: Some(f64::NAN),
                ..none.clone()
            },
        ] {
            rejected(set_targets(&conn, &bad));
        }
        assert_eq!(all(&conn).unwrap().targets, targets);
        set_targets(&conn, &none).unwrap();
        assert_eq!(all(&conn).unwrap().targets, none);
    }
}
