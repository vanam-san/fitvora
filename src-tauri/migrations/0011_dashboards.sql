-- 0011: dashboards. The app writes and checks `cards`; see src/lib/dashboard.ts.

CREATE TABLE dashboards (
    id       INTEGER PRIMARY KEY,
    name     TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 40),
    position INTEGER NOT NULL,
    cards    TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(cards) AND json_type(cards) = 'array')
) STRICT;
INSERT INTO dashboards (id, name, position, cards) VALUES (1, 'My dashboard', 1,
    '[{"kind":"steps","period":"7","size":"wide"},{"kind":"training","period":"30","size":"wide","measure":"workouts"},{"kind":"measurement","period":"90","size":"half"},{"kind":"food","period":"7","size":"half","measure":"calories"},{"kind":"categories","period":"30","size":"half"},{"kind":"goals","period":"7","size":"half"}]');
