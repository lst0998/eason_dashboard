-- Exclude reviewed wrong-show quotes without altering the original observations.
CREATE TABLE IF NOT EXISTS piaoniu_observation_corrections (
  show_date TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity IN (1, 2)),
  observed_at TEXT NOT NULL,
  cny_cents INTEGER NOT NULL CHECK (cny_cents > 0),
  flagged_at TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason = 'previous_show_carryover'),
  PRIMARY KEY (show_date, quantity, observed_at, cny_cents)
);

CREATE VIEW IF NOT EXISTS piaoniu_dashboard_observations AS
SELECT p.* FROM piaoniu_price_observations p
WHERE NOT EXISTS (
  SELECT 1 FROM piaoniu_observation_corrections c
  WHERE c.show_date = p.show_date AND c.quantity = p.quantity
  AND c.observed_at = p.observed_at AND c.cny_cents = p.cny_cents
);
