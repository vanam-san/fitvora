-- 0004: routines (saved workouts) and the repeating weekly plan.

CREATE TABLE routines (
    id       INTEGER PRIMARY KEY,
    name     TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
    notes    TEXT NOT NULL DEFAULT '',
    position INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE TABLE routine_exercises (
    id               INTEGER PRIMARY KEY,
    routine_id       INTEGER NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
    exercise_id      INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
    position         INTEGER NOT NULL,
    -- Exercises of one routine that share a number are done as a superset.
    superset_group   INTEGER CHECK (superset_group > 0),
    planned_sets     INTEGER NOT NULL CHECK (planned_sets BETWEEN 1 AND 50),
    -- NULL for exercise types without reps.
    planned_reps     INTEGER CHECK (planned_reps BETWEEN 1 AND 999),
    -- NULL uses the default rest from Settings.
    rest_seconds     INTEGER CHECK (rest_seconds BETWEEN 0 AND 3600),
    notes            TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE INDEX routine_exercises_in_order ON routine_exercises (routine_id, position);
CREATE INDEX routine_exercises_by_exercise ON routine_exercises (exercise_id);

-- The day the weekly plan starts; no row means there is no plan.
CREATE TABLE weekly_plan (
    id        INTEGER PRIMARY KEY CHECK (id = 1),
    starts_on TEXT NOT NULL CHECK (starts_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
) STRICT;

-- One routine per ISO weekday (1 = Monday); a weekday without a row is a rest day.
CREATE TABLE weekly_plan_days (
    weekday    INTEGER PRIMARY KEY CHECK (weekday BETWEEN 1 AND 7),
    routine_id INTEGER NOT NULL REFERENCES routines(id) ON DELETE CASCADE
) STRICT;
CREATE INDEX weekly_plan_days_by_routine ON weekly_plan_days (routine_id);

-- A change to one date only: skip it, or do another routine instead.
CREATE TABLE weekly_plan_changes (
    plan_date  TEXT PRIMARY KEY NOT NULL CHECK (plan_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    action     TEXT NOT NULL CHECK (action IN ('skip', 'swap')),
    routine_id INTEGER REFERENCES routines(id) ON DELETE CASCADE,
    CHECK ((action = 'swap') = (routine_id IS NOT NULL))
) STRICT;
CREATE INDEX weekly_plan_changes_by_routine ON weekly_plan_changes (routine_id);
