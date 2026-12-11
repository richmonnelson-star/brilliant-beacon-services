-- Brilliant Beacon Services — customer reviews table (Dec 2026).
-- Run once in Cloudflare: Workers & Pages → D1 → brilliant-beacon-db → Console,
-- paste this whole file and click Execute. Safe to run more than once.
CREATE TABLE IF NOT EXISTS reviews (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  email       TEXT    NOT NULL,
  location    TEXT,
  service     TEXT,
  rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT    NOT NULL,
  consent     INTEGER NOT NULL DEFAULT 0,          -- 1 = customer agreed to publish name + review
  status      TEXT    NOT NULL DEFAULT 'pending',  -- pending | approved | rejected
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_reviews_status ON reviews (status, created_at);
