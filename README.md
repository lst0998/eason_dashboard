# Eason Chan ticket-price dashboard

A read-only Cloudflare Pages dashboard with MoreTickets and 票牛 starting-price trends and historical snapshots for the 26 Recording Sessions shows.

- Live site: https://eason-moretickets-dashboard.pages.dev/
- The Pages build directory is `public/`. It uses the advanced-mode `_worker.js`.
- Bind a Cloudflare D1 database to `DB`. Apply the SQL migrations in order. The SQL excludes inserts before Dec 8, 2026, 13:00 Hong Kong time.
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
database. MoreTickets single and adjacent-pair views are captured together on
a staggered schedule targeting 15 minutes per show. Starting-price alerts are
independent. No observation data is tracked by Git.

## 票牛 quotes and corrections

Snapshots show the latest matching one- or two-ticket 票牛 quote at or before
the snapshot time, up to one hour old, alongside MoreTickets in the same table.
The 票牛 amount is the converted HKD per-ticket starting price; its two-ticket
quote does not guarantee adjacent seats. `0007_piaoniu_corrections.sql` adds a
reviewed correction table and a dashboard read view, so wrong-show quotes can be
excluded without altering raw observations. Production correction records are
not stored in this repository.

Run the full fixture suite with `node --test test/*.test.mjs` (Node 24+).
