# Eason Chan MoreTickets dashboard

A read-only Cloudflare Pages dashboard with starting-price trends and historical listing snapshots for the 26 Recording Sessions shows.

- Live site: https://eason-moretickets-dashboard.pages.dev/
- The Pages build directory is `public/`. It uses the advanced-mode `_worker.js`.
- Bind a Cloudflare D1 database to `DB`. Run the SQL migrations in order for a new database. The SQL excludes inserts before Dec 8, 2026, 13:00 Hong Kong time.
- The Worker accepts only GET requests to the production hostname. Change `hostname` at the bottom of the Worker for a different host. Preview hostnames are intentionally rejected.
- Monitoring writes directly to D1 using an authorized connection. This repo contains no monitoring credentials, Telegram configuration, or price/snapshot dumps.
- Run `node --input-type=module --check <public/_worker.js` to check Worker syntax.
