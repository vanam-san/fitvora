-- 0012: fibre, and meal presets. What was logged before has no fibre value and counts as 0.

ALTER TABLE foods ADD COLUMN fibre REAL NOT NULL DEFAULT 0 CHECK (fibre BETWEEN 0 AND 5000);
ALTER TABLE food_entries ADD COLUMN fibre REAL NOT NULL DEFAULT 0 CHECK (fibre BETWEEN 0 AND 5000);
ALTER TABLE targets ADD COLUMN fibre REAL CHECK (fibre BETWEEN 1 AND 5000);

CREATE TABLE meals (
    id   INTEGER PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120)
) STRICT;

-- Like journal entries, the foods of a meal are copies. Nutrients are for one serving.
CREATE TABLE meal_foods (
    id            INTEGER PRIMARY KEY,
    meal_id       INTEGER NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
    position      INTEGER NOT NULL,
    kind          TEXT NOT NULL CHECK (kind IN ('meal', 'snack', 'drink')),
    name          TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
    serving       TEXT NOT NULL DEFAULT '',
    servings      REAL NOT NULL DEFAULT 1 CHECK (servings > 0 AND servings <= 1000),
    calories      REAL NOT NULL DEFAULT 0 CHECK (calories BETWEEN 0 AND 20000),
    protein       REAL NOT NULL DEFAULT 0 CHECK (protein BETWEEN 0 AND 5000),
    carbohydrates REAL NOT NULL DEFAULT 0 CHECK (carbohydrates BETWEEN 0 AND 5000),
    fat           REAL NOT NULL DEFAULT 0 CHECK (fat BETWEEN 0 AND 5000),
    fibre         REAL NOT NULL DEFAULT 0 CHECK (fibre BETWEEN 0 AND 5000)
) STRICT;
CREATE INDEX meal_foods_by_meal ON meal_foods (meal_id, position);
