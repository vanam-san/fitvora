-- 0002: exercise library.
-- Conventions for all tables: weights in kilograms, distances in metres, durations in
-- seconds, calendar days as local YYYY-MM-DD text, instants as Unix milliseconds (`*_at_ms`).

CREATE TABLE exercise_categories (
    id       INTEGER PRIMARY KEY,
    name     TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) BETWEEN 1 AND 60),
    colour   TEXT NOT NULL CHECK (length(colour) = 7 AND colour GLOB '#[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]'),
    position INTEGER NOT NULL
) STRICT;

CREATE TABLE exercises (
    id                INTEGER PRIMARY KEY,
    name              TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) BETWEEN 1 AND 120),
    -- NULL when the category was deleted: shown as uncategorised.
    category_id       INTEGER REFERENCES exercise_categories(id) ON DELETE SET NULL,
    -- Decides which fields a set has and which graphs and records apply.
    exercise_type     TEXT NOT NULL CHECK (exercise_type IN ('weight_reps', 'reps', 'distance_time', 'time')),
    primary_muscle    TEXT NOT NULL DEFAULT '',
    secondary_muscles TEXT NOT NULL DEFAULT '',
    equipment         TEXT NOT NULL DEFAULT '',
    instructions      TEXT NOT NULL DEFAULT '',
    favourite         INTEGER NOT NULL DEFAULT 0 CHECK (favourite IN (0, 1)),
    built_in          INTEGER NOT NULL DEFAULT 0 CHECK (built_in IN (0, 1))
) STRICT;
CREATE INDEX exercises_by_category ON exercises (category_id, name);
