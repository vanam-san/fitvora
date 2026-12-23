-- 0010: steps, taken over from the step counter's own store (StepStore.kt).

CREATE TABLE step_hours (
    day   TEXT NOT NULL CHECK (day GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    hour  INTEGER NOT NULL CHECK (hour BETWEEN 0 AND 23),
    steps INTEGER NOT NULL CHECK (steps BETWEEN 0 AND 1000000),
    PRIMARY KEY (day, hour)
) STRICT, WITHOUT ROWID;

-- Only days that need a remark. The total of a day is its hours plus the correction.
CREATE TABLE step_days (
    day        TEXT PRIMARY KEY CHECK (day GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    correction INTEGER NOT NULL DEFAULT 0 CHECK (correction BETWEEN -1000000 AND 1000000),
    -- Steps from a time the counter did not run may belong to an earlier hour or day.
    estimated  INTEGER NOT NULL DEFAULT 0 CHECK (estimated IN (0, 1))
) STRICT, WITHOUT ROWID;

ALTER TABLE targets ADD COLUMN steps_per_day INTEGER CHECK (steps_per_day BETWEEN 100 AND 100000);
