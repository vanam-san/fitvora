-- 0009: what BMI and the daily calorie estimate need besides the weight. One row; NULL is not given.

CREATE TABLE profile (
    id        INTEGER PRIMARY KEY CHECK (id = 1),
    height_cm REAL CHECK (height_cm BETWEEN 50 AND 280),
    -- The formula has one constant for each.
    sex       TEXT CHECK (sex IN ('female', 'male')),
    born_on   TEXT CHECK (born_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    activity  TEXT CHECK (activity IN ('sedentary', 'light', 'moderate', 'active', 'very_active')),
    aim       TEXT NOT NULL DEFAULT 'maintain' CHECK (aim IN ('lose', 'maintain', 'gain'))
) STRICT;
INSERT INTO profile (id) VALUES (1);
