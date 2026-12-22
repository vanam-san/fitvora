//! Results of exercises over time: every set for the graphs, the bests, and the newest records.
//! Only done sets of finished workouts count. A set of a deleted exercise has no link to it any
//! more, so it is left out. Estimated 1RMs are worked out by the frontend, because the formula
//! is a setting; the heaviest weight for each number of reps is all it needs.

use std::collections::BTreeMap;

use rusqlite::{Connection, Row};

use crate::error::AppResult;
use crate::models::{Best, ExerciseBests, ExerciseType, NewRecord, ProgressSet, Records, RepBest};

/// Rep bests are kept for 1 to 15 reps (`MAX_ESTIMATE_REPS` in the frontend), and together for
/// everything above.
const REP_BESTS: usize = 16;
const NEWEST: usize = 30;

/// Done sets of finished workouts, in the order they were done.
const SETS_SQL: &str = "SELECT w.id, w.workout_date, s.weight_kg, s.reps, s.distance_m,
      s.duration_seconds, x.exercise_id, x.exercise_type
    FROM workouts w
    JOIN workout_exercises x ON x.workout_id = w.id
    JOIN workout_sets s ON s.workout_exercise_id = x.id
    WHERE w.status = 'completed' AND s.done = 1 AND x.exercise_id IS NOT NULL
      AND (?1 IS NULL OR x.exercise_id = ?1)
    ORDER BY w.workout_date, w.completed_at_ms, w.id, x.position, x.id, s.position, s.id";

fn read_set(r: &Row<'_>) -> rusqlite::Result<ProgressSet> {
    Ok(ProgressSet {
        workout_id: r.get(0)?,
        date: r.get(1)?,
        weight_kg: r.get(2)?,
        reps: r.get(3)?,
        distance_m: r.get(4)?,
        duration_seconds: r.get(5)?,
    })
}

/// Every counted set of an exercise, oldest first.
pub fn sets(conn: &Connection, exercise_id: i64) -> AppResult<Vec<ProgressSet>> {
    Ok(conn
        .prepare(SETS_SQL)?
        .query_map([exercise_id], read_set)?
        .collect::<Result<_, _>>()?)
}

/// Keeps the first set or workout that reached the highest value.
fn raise(best: &mut Option<Best>, value: f64, set: &ProgressSet) {
    if value > best.as_ref().map_or(0.0, |b| b.value) {
        *best = Some(Best {
            value,
            date: set.date.clone(),
            workout_id: set.workout_id,
        });
    }
}

struct Tally {
    bests: ExerciseBests,
    kind: ExerciseType,
    /// Heaviest weight for exactly 1, 2, … reps.
    by_reps: Vec<Option<Best>>,
    /// Of the workout being read.
    workout_id: i64,
    volume: f64,
    record: Option<Best>,
    /// The best of the earlier workouts, by the measure of the exercise type.
    earlier: Option<f64>,
}

impl Tally {
    fn new(exercise_id: i64, kind: ExerciseType, set: &ProgressSet) -> Self {
        Self {
            bests: ExerciseBests {
                exercise_id,
                workouts: 0,
                last_date: String::new(),
                weight: None,
                reps: None,
                volume: None,
                distance: None,
                time: None,
                speed: None,
                rep_bests: Vec::new(),
            },
            kind,
            by_reps: vec![None; REP_BESTS],
            workout_id: set.workout_id,
            volume: 0.0,
            record: None,
            earlier: None,
        }
    }

    fn add(&mut self, set: &ProgressSet) {
        if self.bests.last_date.is_empty() || self.workout_id != set.workout_id {
            self.workout_id = set.workout_id;
            self.volume = 0.0;
            self.bests.workouts += 1;
        }
        self.bests.last_date.clone_from(&set.date);

        let weight = set.weight_kg.unwrap_or(0.0);
        let reps = set.reps.unwrap_or(0);
        let distance = set.distance_m.unwrap_or(0.0);
        let time = set.duration_seconds.unwrap_or(0) as f64;
        self.volume += weight * reps as f64;
        raise(&mut self.bests.weight, weight, set);
        raise(&mut self.bests.reps, reps as f64, set);
        raise(&mut self.bests.volume, self.volume, set);
        raise(&mut self.bests.distance, distance, set);
        raise(&mut self.bests.time, time, set);
        if time > 0.0 {
            raise(&mut self.bests.speed, distance / time, set);
        }
        if reps > 0 {
            let index = (reps as usize).min(REP_BESTS) - 1;
            raise(&mut self.by_reps[index], weight, set);
        }
        if let Some(value) = match self.kind {
            ExerciseType::WeightReps => set.weight_kg,
            ExerciseType::Reps => set.reps.map(|v| v as f64),
            ExerciseType::DistanceTime => set.distance_m,
            ExerciseType::Time => set.duration_seconds.map(|v| v as f64),
        } && self.record.as_ref().is_none_or(|b| value > b.value)
        {
            self.record = Some(Best {
                value,
                date: set.date.clone(),
                workout_id: set.workout_id,
            });
        }
    }

    /// End the current workout. As in the workout summary, the first result is no new record.
    fn close(&mut self) -> Option<NewRecord> {
        let best = self.record.take()?;
        let earlier = self.earlier;
        self.earlier = Some(earlier.map_or(best.value, |v| v.max(best.value)));
        earlier.filter(|v| best.value > *v).map(|_| NewRecord {
            exercise_id: self.bests.exercise_id,
            best,
        })
    }

    fn finish(self) -> ExerciseBests {
        let rep_bests = (1_i64..)
            .zip(self.by_reps)
            .filter_map(|(reps, best)| Some(RepBest { reps, best: best? }))
            .collect();
        ExerciseBests {
            rep_bests,
            ..self.bests
        }
    }
}

/// The bests of every exercise that was done, and the newest records, newest first.
pub fn records(conn: &Connection) -> AppResult<Records> {
    let mut statement = conn.prepare(SETS_SQL)?;
    let mut rows = statement.query([None::<i64>])?;
    let mut tallies: BTreeMap<i64, Tally> = BTreeMap::new();
    let mut newest = Vec::new();
    // Exercises of the workout being read, in their order.
    let mut open: Vec<i64> = Vec::new();
    let mut workout = None;
    let close = |open: &mut Vec<i64>, tallies: &mut BTreeMap<i64, Tally>, out: &mut Vec<_>| {
        for id in open.drain(..) {
            out.extend(tallies.get_mut(&id).and_then(Tally::close));
        }
    };
    while let Some(row) = rows.next()? {
        let set = read_set(row)?;
        let exercise_id: i64 = row.get(6)?;
        let kind: ExerciseType = row.get(7)?;
        if workout != Some(set.workout_id) {
            close(&mut open, &mut tallies, &mut newest);
            workout = Some(set.workout_id);
        }
        if !open.contains(&exercise_id) {
            open.push(exercise_id);
        }
        tallies
            .entry(exercise_id)
            .or_insert_with(|| Tally::new(exercise_id, kind, &set))
            .add(&set);
    }
    close(&mut open, &mut tallies, &mut newest);
    newest.reverse();
    newest.truncate(NEWEST);
    Ok(Records {
        exercises: tallies.into_values().map(Tally::finish).collect(),
        newest,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::testing::{Logged, db, exercise_of, finished};
    use crate::database::workouts;

    fn of(records: &Records, id: i64) -> &ExerciseBests {
        records
            .exercises
            .iter()
            .find(|e| e.exercise_id == id)
            .unwrap()
    }

    fn lift(id: i64, weight: f64, reps: i64) -> Logged {
        Logged::lift(id, weight, reps)
    }

    #[test]
    fn nothing_logged_has_no_records() {
        let conn = db();
        let r = records(&conn).unwrap();
        assert!(r.exercises.is_empty() && r.newest.is_empty());
        assert!(sets(&conn, 1).unwrap().is_empty());
    }

    #[test]
    fn bests_keep_the_first_day_they_were_reached() {
        let conn = db();
        let bench = exercise_of(&conn, "weight_reps");
        finished(
            &conn,
            "2027-01-01",
            &[lift(bench, 100.0, 5), lift(bench, 80.0, 8)],
        );
        finished(&conn, "2027-01-03", &[lift(bench, 100.0, 5)]);
        let r = records(&conn).unwrap();
        let b = of(&r, bench);
        assert_eq!((b.workouts, b.last_date.as_str()), (2, "2027-01-03"));
        let weight = b.weight.as_ref().unwrap();
        assert_eq!((weight.value, weight.date.as_str()), (100.0, "2027-01-01"));
        // Volume belongs to a workout, not to a set.
        assert_eq!(b.volume.as_ref().unwrap().value, 1140.0);
        assert_eq!(b.reps.as_ref().unwrap().value, 8.0);
        assert!(b.distance.is_none() && b.time.is_none() && b.speed.is_none());
        assert!(r.newest.is_empty(), "the same weight is no record");
    }

    #[test]
    fn rep_bests_are_kept_for_each_number_of_reps() {
        let conn = db();
        let bench = exercise_of(&conn, "weight_reps");
        finished(
            &conn,
            "2027-01-01",
            &[
                lift(bench, 100.0, 5),
                lift(bench, 95.0, 3),
                lift(bench, 110.0, 1),
                lift(bench, 60.0, 20),
            ],
        );
        let r = records(&conn).unwrap();
        let reps: Vec<_> = of(&r, bench)
            .rep_bests
            .iter()
            .map(|b| (b.reps, b.best.value))
            .collect();
        // 16 stands for everything above 15.
        assert_eq!(reps, [(1, 110.0), (3, 95.0), (5, 100.0), (16, 60.0)]);
    }

    #[test]
    fn newest_records_match_the_workout_summaries() {
        let conn = db();
        let bench = exercise_of(&conn, "weight_reps");
        let run = exercise_of(&conn, "distance_time");
        let both = |kg, m| [lift(bench, kg, 5), Logged::effort(run, Some(m), Some(600))];
        // Logged out of order: the date decides what came earlier.
        let third = finished(&conn, "2027-01-03", &both(62.5, 3000.0));
        let first = finished(&conn, "2027-01-01", &both(60.0, 3000.0));
        let second = finished(&conn, "2027-01-02", &both(60.0, 3500.0));
        let newest = records(&conn).unwrap().newest;
        let shown: Vec<_> = newest
            .iter()
            .map(|r| (r.best.workout_id, r.exercise_id, r.best.value))
            .collect();
        assert_eq!(shown, [(third, bench, 62.5), (second, run, 3500.0)]);
        for (id, count) in [(first, 0), (second, 1), (third, 1)] {
            assert_eq!(workouts::records(&conn, id).unwrap().len(), count);
        }
    }

    #[test]
    fn deleting_a_workout_or_exercise_updates_the_records() {
        let conn = db();
        let bench = exercise_of(&conn, "weight_reps");
        finished(&conn, "2027-01-01", &[lift(bench, 60.0, 5)]);
        let heavy = finished(&conn, "2027-01-02", &[lift(bench, 70.0, 5)]);
        assert_eq!(records(&conn).unwrap().newest.len(), 1);
        workouts::delete(&conn, heavy).unwrap();
        let r = records(&conn).unwrap();
        assert!(r.newest.is_empty());
        assert_eq!(of(&r, bench).weight.as_ref().unwrap().value, 60.0);
        conn.execute("DELETE FROM exercises WHERE id = ?1", [bench])
            .unwrap();
        assert!(records(&conn).unwrap().exercises.is_empty());
    }

    #[test]
    fn only_done_sets_of_finished_workouts_count() {
        let conn = db();
        let plank = exercise_of(&conn, "time");
        let id = finished(
            &conn,
            "2027-01-01",
            &[Logged::effort(plank, None, Some(60))],
        );
        finished(
            &conn,
            "2027-01-02",
            &[Logged::effort(plank, None, Some(90))],
        );
        assert_eq!(sets(&conn, plank).unwrap().len(), 2);
        conn.execute(
            "UPDATE workouts SET status = 'planned', completed_at_ms = NULL WHERE id = ?1",
            [id],
        )
        .unwrap();
        assert_eq!(sets(&conn, plank).unwrap()[0].duration_seconds, Some(90));
        conn.execute("UPDATE workout_sets SET done = 0", [])
            .unwrap();
        assert!(sets(&conn, plank).unwrap().is_empty());
        assert!(records(&conn).unwrap().exercises.is_empty());
    }

    #[test]
    fn speed_needs_a_distance_and_a_time() {
        let conn = db();
        let run = exercise_of(&conn, "distance_time");
        finished(
            &conn,
            "2027-01-01",
            &[Logged::effort(run, Some(5000.0), None)],
        );
        assert!(of(&records(&conn).unwrap(), run).speed.is_none());
        finished(
            &conn,
            "2027-01-02",
            &[
                Logged::effort(run, Some(3000.0), Some(1000)),
                Logged::effort(run, Some(1000.0), Some(250)),
            ],
        );
        let r = records(&conn).unwrap();
        assert_eq!(of(&r, run).speed.as_ref().unwrap().value, 4.0);
    }
}
