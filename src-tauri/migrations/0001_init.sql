-- 0001: initial schema.
-- Timestamps are ISO-8601 UTC strings produced by SQLite itself.

-- User preferences, read by the frontend storage adapter (services/storage.ts).
CREATE TABLE settings (
    key        TEXT PRIMARY KEY NOT NULL,
    value      TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
