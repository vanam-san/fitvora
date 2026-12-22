-- 0005: workouts. Names and types are copied from the routine and the exercise, so history
-- stays readable after either is changed or deleted.

CREATE TABLE workouts (
    id              INTEGER PRIMARY KEY,
    name            TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
    routine_id      INTEGER REFERENCES routines(id) ON DELETE SET NULL,
    workout_date    TEXT NOT NULL CHECK (workout_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    status          TEXT NOT NULL CHECK (status IN ('planned', 'active', 'paused', 'completed')),
    notes           TEXT NOT NULL DEFAULT '',
    started_at_ms   INTEGER,
    completed_at_ms INTEGER,
    -- Workout clock: time counted before `resumed_at_ms`, which is set while it is running.
    elapsed_ms      INTEGER NOT NULL DEFAULT 0 CHECK (elapsed_ms >= 0),
    resumed_at_ms   INTEGER,
    -- When the current rest ends, so the timer survives the app being closed.
    rest_ends_at_ms INTEGER,
    CHECK (status = 'planned' OR started_at_ms IS NOT NULL),
    CHECK ((status = 'completed') = (completed_at_ms IS NOT NULL))
) STRICT;
-- Only one workout can be in progress.
CREATE UNIQUE INDEX one_workout_in_progress ON workouts ((1)) WHERE status IN ('active', 'paused');
CREATE INDEX workouts_by_date ON workouts (workout_date, id);

CREATE TABLE workout_exercises (
    id             INTEGER PRIMARY KEY,
    workout_id     INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
    exercise_id    INTEGER REFERENCES exercises(id) ON DELETE SET NULL,
    exercise_name  TEXT NOT NULL,
    exercise_type  TEXT NOT NULL CHECK (exercise_type IN ('weight_reps', 'reps', 'distance_time', 'time')),
    position       INTEGER NOT NULL,
    superset_group INTEGER CHECK (superset_group > 0),
    rest_seconds   INTEGER CHECK (rest_seconds BETWEEN 0 AND 3600),
    notes          TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE INDEX workout_exercises_in_order ON workout_exercises (workout_id, position);
CREATE INDEX workout_exercises_by_exercise ON workout_exercises (exercise_id, workout_id);

-- A field is NULL when the exercise type does not use it or it is not filled in yet.
CREATE TABLE workout_sets (
    id                  INTEGER PRIMARY KEY,
    workout_exercise_id INTEGER NOT NULL REFERENCES workout_exercises(id) ON DELETE CASCADE,
    position            INTEGER NOT NULL,
    weight_kg           REAL CHECK (weight_kg BETWEEN 0 AND 2000),
    reps                INTEGER CHECK (reps BETWEEN 0 AND 9999),
    distance_m          REAL CHECK (distance_m BETWEEN 0 AND 1000000),
    duration_seconds    INTEGER CHECK (duration_seconds BETWEEN 0 AND 604800),
    done                INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
    notes               TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE INDEX workout_sets_in_order ON workout_sets (workout_exercise_id, position);
