-- 0008: goals for exercises, body measurements, training frequency and nutrition.

CREATE TABLE exercise_goals (
    id          INTEGER PRIMARY KEY,
    exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
    metric      TEXT NOT NULL CHECK (metric IN ('estimated_1rm', 'weight', 'reps', 'volume', 'distance', 'time')),
    -- In the metric's stored unit: kilograms, repetitions, metres or seconds.
    target      REAL NOT NULL CHECK (target > 0),
    created_on  TEXT NOT NULL CHECK (created_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    UNIQUE (exercise_id, metric)
) STRICT;

CREATE TABLE measurement_goals (
    type_id     INTEGER PRIMARY KEY REFERENCES measurement_types(id) ON DELETE CASCADE,
    direction   TEXT NOT NULL CHECK (direction IN ('increase', 'decrease', 'reach')),
    -- "Reach" needs a value; "increase" and "decrease" can be a direction only.
    target      REAL CHECK (target > 0),
    created_on  TEXT NOT NULL CHECK (created_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    CHECK (direction <> 'reach' OR target IS NOT NULL)
) STRICT;

-- One row; NULL means that goal is not set.
CREATE TABLE targets (
    id                INTEGER PRIMARY KEY CHECK (id = 1),
    workouts_per_week INTEGER CHECK (workouts_per_week BETWEEN 1 AND 14),
    calories          REAL CHECK (calories BETWEEN 1 AND 20000),
    protein           REAL CHECK (protein BETWEEN 1 AND 5000),
    carbohydrates     REAL CHECK (carbohydrates BETWEEN 1 AND 5000),
    fat               REAL CHECK (fat BETWEEN 1 AND 5000)
) STRICT;
INSERT INTO targets (id) VALUES (1);
