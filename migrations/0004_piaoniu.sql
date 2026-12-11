CREATE TABLE IF NOT EXISTS piaoniu_price_observations (
  show_date TEXT NOT NULL CHECK(length(show_date) = 10 AND date(show_date) IS NOT NULL),
  quantity INTEGER NOT NULL CHECK(quantity IN (1, 2)),
  observed_at TEXT NOT NULL CHECK(length(observed_at) = 24 AND observed_at >= '2026-12-08T05:00:00.000Z' AND observed_at < show_date || 'T12:00:00.000Z'),
  cny_cents INTEGER NOT NULL CHECK(typeof(cny_cents) = 'integer' AND cny_cents BETWEEN 1 AND 100000000),
  fx_date TEXT NOT NULL CHECK(length(fx_date) = 10 AND date(fx_date) IS NOT NULL AND fx_date <= substr(observed_at, 1, 10)),
  eur_cny REAL NOT NULL CHECK(eur_cny > 0 AND eur_cny < 100),
  eur_hkd REAL NOT NULL CHECK(eur_hkd > 0 AND eur_hkd < 100),
  PRIMARY KEY (show_date, quantity, observed_at)
) WITHOUT ROWID;
