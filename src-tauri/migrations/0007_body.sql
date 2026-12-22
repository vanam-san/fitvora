-- 0007: body measurements. Body weight and body fat are measurement types like any other.

CREATE TABLE measurement_types (
    id       INTEGER PRIMARY KEY,
    -- Fixed name the app uses to find a built-in type; NULL for the user's own.
    key      TEXT UNIQUE,
    name     TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) BETWEEN 1 AND 60),
    -- 'kg' is shown in the weight unit chosen in Settings; other units are shown as written.
    unit     TEXT NOT NULL CHECK (length(trim(unit)) BETWEEN 1 AND 12),
    position INTEGER NOT NULL,
    visible  INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1))
) STRICT;

INSERT INTO measurement_types (key, name, unit, position) VALUES
    ('weight', 'Weight', 'kg', 1),
    ('body_fat', 'Body fat', '%', 2),
    ('neck', 'Neck', 'cm', 3),
    ('shoulders', 'Shoulders', 'cm', 4),
    ('chest', 'Chest', 'cm', 5),
    ('waist', 'Waist', 'cm', 6),
    ('hips', 'Hips', 'cm', 7),
    ('left_arm', 'Left arm', 'cm', 8),
    ('right_arm', 'Right arm', 'cm', 9),
    ('left_forearm', 'Left forearm', 'cm', 10),
    ('right_forearm', 'Right forearm', 'cm', 11),
    ('left_thigh', 'Left thigh', 'cm', 12),
    ('right_thigh', 'Right thigh', 'cm', 13),
    ('left_calf', 'Left calf', 'cm', 14),
    ('right_calf', 'Right calf', 'cm', 15);

CREATE TABLE measurements (
    id          INTEGER PRIMARY KEY,
    type_id     INTEGER NOT NULL REFERENCES measurement_types(id) ON DELETE CASCADE,
    measured_on TEXT NOT NULL CHECK (measured_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    value       REAL NOT NULL CHECK (value BETWEEN 0 AND 100000),
    notes       TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE INDEX measurements_by_type ON measurements (type_id, measured_on, id);
