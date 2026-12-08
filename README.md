# Eason Chan MoreTickets dashboard

A read-only Cloudflare Pages dashboard with starting-price trends and historical listing snapshots for the 26 Recording Sessions shows.

- Live site: https://eason-moretickets-dashboard.pages.dev/
- The Pages build directory is `public/`. It uses the advanced-mode `_worker.js`.
- Bind a Cloudflare D1 database to `DB`. Run the SQL migrations in order for a new database. The SQL excludes inserts before Dec 8, 2026, 13:00 Hong Kong time.
- The Worker accepts only GET requests to the production hostname. Change `hostname` at the bottom of the Worker for a different host. Preview hostnames are intentionally rejected.
- Monitoring writes directly to D1 using an authorized connection. This repo contains no monitoring credentials, Telegram configuration, or price/snapshot dumps.
- Run `node --input-type=module --check <public/_worker.js` to check Worker syntax.

## Adjacent pairs

The explorer switches between 1 ticket and 2 tickets together. Pair snapshots
have their own archive at `/pairs` and keep per-ticket prices separate from
pre-fee pair totals. Compare only recent complete snapshots when marking tickets
that cannot be matched against the pair view.

Bind a second D1 database as `PAIRS_DB` and apply
`pairs-migrations/0001_pairs.sql` to it. Do not apply it to the single-ticket
database. The pair writer uses verified public listing-card data only. It runs
on a staggered 30-minute per-show cycle; the original single-ticket schedule and
price alerts are independent. No observation data is tracked by Git.

Run the pair fixtures with `node --test test/pairs.test.mjs` (Node 24+).
