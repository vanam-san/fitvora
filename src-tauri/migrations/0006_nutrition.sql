-- 0006: food presets and the daily food journal. Nutrients are grams per serving.

CREATE TABLE foods (
    id            INTEGER PRIMARY KEY,
    name          TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
    serving       TEXT NOT NULL DEFAULT '',
    calories      REAL NOT NULL DEFAULT 0 CHECK (calories BETWEEN 0 AND 20000),
    protein       REAL NOT NULL DEFAULT 0 CHECK (protein BETWEEN 0 AND 5000),
    carbohydrates REAL NOT NULL DEFAULT 0 CHECK (carbohydrates BETWEEN 0 AND 5000),
    fat           REAL NOT NULL DEFAULT 0 CHECK (fat BETWEEN 0 AND 5000)
) STRICT;

-- Entries copy the preset, so editing or deleting a preset does not change past days.
CREATE TABLE food_entries (
    id            INTEGER PRIMARY KEY,
    food_id       INTEGER REFERENCES foods(id) ON DELETE SET NULL,
    entry_date    TEXT NOT NULL CHECK (entry_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    kind          TEXT NOT NULL CHECK (kind IN ('meal', 'snack', 'drink')),
    name          TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
    serving       TEXT NOT NULL DEFAULT '',
    servings      REAL NOT NULL DEFAULT 1 CHECK (servings > 0 AND servings <= 1000),
    calories      REAL NOT NULL DEFAULT 0 CHECK (calories BETWEEN 0 AND 20000),
    protein       REAL NOT NULL DEFAULT 0 CHECK (protein BETWEEN 0 AND 5000),
    carbohydrates REAL NOT NULL DEFAULT 0 CHECK (carbohydrates BETWEEN 0 AND 5000),
    fat           REAL NOT NULL DEFAULT 0 CHECK (fat BETWEEN 0 AND 5000)
) STRICT;
CREATE INDEX food_entries_by_date ON food_entries (entry_date, id);
CREATE INDEX food_entries_by_food ON food_entries (food_id);
