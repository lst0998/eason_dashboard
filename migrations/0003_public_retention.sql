CREATE INDEX IF NOT EXISTS detail_latest_by_show ON detailed_observations (show_date, scheduled_for DESC);
CREATE TRIGGER IF NOT EXISTS public_retention_observations
BEFORE INSERT ON observations
WHEN NEW.observed_at < '2026-12-08T05:00:00.000Z'
BEGIN
  SELECT RAISE(IGNORE);
END;
CREATE TRIGGER IF NOT EXISTS public_retention_detailed_observations
BEFORE INSERT ON detailed_observations
WHEN NEW.observed_at < '2026-12-08T05:00:00.000Z'
BEGIN
  SELECT RAISE(IGNORE);
END;
