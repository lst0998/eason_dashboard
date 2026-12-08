CREATE TABLE IF NOT EXISTS pair_observations (
  show_date TEXT NOT NULL,
  scheduled_for TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  data TEXT NOT NULL CHECK(json_valid(data)),
  PRIMARY KEY (show_date, scheduled_for)
);
CREATE TRIGGER IF NOT EXISTS public_pair_retention
BEFORE INSERT ON pair_observations
WHEN NEW.observed_at < '2026-12-08T05:00:00.000Z'
BEGIN
  SELECT RAISE(IGNORE);
END;
