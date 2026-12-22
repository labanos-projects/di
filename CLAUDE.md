# CLAUDE.md — Damsgaard Invitational (di)

Annual Ryder Cup–style golf tournament tracker. Static HTML/JS frontend hosted on
GitHub Pages with a custom domain (`CNAME`), backed by PHP endpoints on `labanos.dk`
that talk to a shared MySQL database.

## Stack
- **Frontend:** plain HTML/JS at the repo root. No build step. Entry pages: `index.html` (public site) and `admin.html` (admin console, large monolith).
- **Backend:** PHP under `php/`. Each endpoint is a self-contained `*.php` file that `require_once`s `db_connect.php`, returns JSON, and sets permissive CORS.
- **Database:** Cloud SQL MySQL 8.4, database `di_prod` (own database since 2026-12-19; the old one.com schema shared with investtracker/fitness_buddy is frozen). See "Database" below.
- **Phone apps (2026-12-22):** `app/` wraps the website's own root files with Capacitor 9 (iOS + Android, app id `dk.labanos.di`), like
  Cellar. See `app/README.md`. Vite/npm exist **only** in `app/`; the website keeps loading its files directly. Rules: phone-only code
  goes in `app/src/native.js`; the root files must work both in the browser and bundled, so add new scripts to `index.html` as before (the
  app reads the list from there), use `SITE` for links that leave the app, and don't rely on page reloads. Players' installed apps are
  older than the site: keep the API backwards compatible. Workflows: `ios-testflight.yml`, `android-play.yml`.
  `.nojekyll` makes GitHub Pages serve the repo as plain files. Don't add a Jekyll `exclude: app`: it also hides `app.js` and
  blanks the site (2026-12-22). After a merge that touches the site, open di.labanos.dk in a browser; a green deploy isn't proof.
- **Default branch:** `main`.
- **API on Google Cloud (since 2026-12-19):** one.com's bot wall blocks calls from other sites, so the live API is Cloud Run
  `di-prod` at `https://di-prod-nqmkadep6q-ew.a.run.app/di/` (frontend: `API` in constants.js, admin.html, shop-admin.html,
  accounts.html). `.github/workflows/cloud-run.yml`: push to `main` touching `php/` or `docker/` → `di-staging`, then `di-prod`
  (only if staging's smoke test passed). Container = `docker/Dockerfile` (files under `/di/`), `db_connect.php` filled from env at
  start (`docker/render-config.php`), DB = Cloud SQL `labanos-mysql` database `di_<env>` over the unix socket. Platform:
  `labanos-projects/labanos-platform`. `sync.yml` (manual) copied one.com's tables in — run against prod it **overwrites live data**.
  The one.com deploy below is legacy (no longer used by the site).
- **Deploy (legacy, one.com — manual runs only now):** static files served from GitHub Pages. PHP was served from one.com's web root `/customers/2/3/7/cib30a83y/webroots/www/di` (= `labanos.dk/di`). `.github/workflows/deploy-php.yml` uploads every file in its `DEPLOY_FILES` list there over SFTP on pushes to `main` that touch `php/` — **add new endpoints to that list**. `db_connect.php` (real DB credentials) is never deployed; it's managed by hand on the server. Each deploy first reports which live files differ from the repo (run annotations) and backs up the live versions to `~/di-backups/<timestamp>/`. (Before 2026-10-23 the workflow uploaded to the SFTP user's home, which is not served.)

## File layout
- `index.html`, `admin.html` — entry points
- `accounts.html` — admin page for player accounts / invite links (server-checked admin login via `php/auth.php`)
- `shop-admin.html` — admin page for the team shop: settings (allowance, deadline, open), product catalogue, orders, GolfExperten summary + CSV
- `shop.js` — player shop (`ShopPanel`), shown only on your own profile page when logged in
- `app.js`, `components.js`, `constants.js` — shared UI/state
- `leaderboard.js`, `player.js`, `history.js`, `thisyear.js` — page modules
- `privacy.html`, `delete-account.html` — required by the app stores; keep them true when data handling changes (bundled in the apps too)
- `auth.js` — player login, invite activation (`#invite/<token>`), My account (`#account`)
- `php/db_connect.php` — shared PDO connection (template; the live copy with real credentials is hand-managed on the server)
- `php/auth_lib.php` — shared login checks: `require_di_admin($pdo)` / `require_di_account($pdo)`
- `php/*.php` — REST-ish endpoints (`auth`, `shop`, `leaderboard`, `matches`, `players`, `roster`, `results`, `year_schedule`, `player_stats`, `pair_suggest`, `pairing_analysis`, `admin`)
- `migrate/` — one-off Python + SQL scripts that imported historical Excel data. Not part of the runtime; safe to ignore unless re-importing.
- `TODO.md` — current backlog. Read before suggesting new work.

## Tables this app owns
- `players` — roster (blue/red, active flag)
- `tournaments` — one row per year, plus `legacy`/score override columns for years we don't have match-level data for (e.g. 2018)
- `rounds` — fourball / greensome / foursome / singles per tournament
- `matches` — one or more per round
- `match_results` — per-player result rows (`points`, `ups`, optional `partner_id`); `NULL` points/ups means "scheduled, not yet played"
- `roster_assignments` — per-year roster; if a year has no rows it falls back to "all active players"
- `di_accounts` — one login per player (email, password_hash, invite_token, is_admin). Auto-created for every player by `ensure_player_accounts()`. Deliberately NOT the shared `users` table, so golf players get no access to investtracker/fitness_buddy.
- `di_sessions` — player login sessions (SHA-256 of the bearer token, 180-day expiry)
- `shop_config` — per year: `allowance` (DKK, against the discounted price), `deadline` (Danish time; orders lock after it), `is_open` (closed = admins-only preview)
- `shop_products` — catalogue per year: `price` (our discounted price) + `list_price` (shown struck through), `sizes` (comma list, NULL = one size), `team_colored`, `has_logo`, `max_qty`, `active`
- `shop_orders` / `shop_order_items` — one order per player per year (`draft`/`submitted`), lines with size, qty and a `unit_price` snapshot. Anything above the allowance is billed to the player by GolfExperten; unused allowance is lost. Only rostered players can order.

Schema lives in `php/db_migrate.php` (idempotent — re-runs are safe).

## Conventions
- PHP endpoints use **PDO** with `utf8mb4`, exception mode, fetch-assoc.
- All responses are **JSON**; CORS is wide open (`Access-Control-Allow-Origin: *`).
- Auth: logins go through `php/auth.php`; the session is a bearer token in `Authorization`, checked against `di_sessions`. **Every write route must check the session** via `php/auth_lib.php`: `require_di_admin($pdo)` for admin writes (admin.php, players.php, matches.php, shop.php admin actions), `require_di_account($pdo)` where a player writes their own data (shop.php `save_order`). Public GETs stay open; anything personal (shop orders) requires a session. Endpoints that take the header must list `Authorization` in `Access-Control-Allow-Headers`. Frontend: `admin.html` and `accounts.html` log in with a DI account with `is_admin = 1` and share the session in `localStorage['di_session']` with the public site. The shared `users.api_token` is investtracker/fitness_buddy's, not DI's.
- Frontend is vanilla JS — no framework, no bundler (except inside `app/`). Keep it that way unless we explicitly agree to introduce one.
- Don't touch `migrate/` files casually; they were one-off importers.

## Database — how I (Claude) work with it
- Live data: Cloud SQL `di_prod`. The app's password comes from Secret Manager at runtime (the repo copy of `db_connect.php` has `%%PLACEHOLDERS%%`). **Never commit real credentials to this repo.**
- For my own ad-hoc access I use the platform's `claude-sql` service (`https://claude-sql-nqmkadep6q-ew.a.run.app/`, body `{"db": "di_prod", "sql": …}`, its own MySQL user `claude`; token in Secret Manager `claude-sql-token`). The old one.com database is frozen.
- **Safety rule (I follow this every session):**
  - `SELECT` queries — I run them freely.
  - `INSERT` / `UPDATE` / `DELETE` — I first show you the matching rows (`SELECT … WHERE …` preview) and the exact write statement, and wait for your explicit "yes" in chat before executing.
  - `DROP` / `ALTER` / `TRUNCATE` / `GRANT` — I refuse to run these from chat; raise as a PR or migration instead.
- Schema changes go in `php/db_migrate.php` as idempotent `CREATE TABLE IF NOT EXISTS` / guarded `ALTER`s, matching the existing pattern.

## Working agreements
- **Branch & PR flow:** I branch from `main` as `claude/<short-topic>`, commit small focused changes, open a PR, and wait for your review. I never push directly to `main`.
- **Issues:** if I find something worth doing but out of scope, I open a GitHub issue rather than expanding the PR.
- **TODO.md:** I read it at the start of any non-trivial session and update it (move done items, add discoveries) at the end.
- **Don't break the public site:** `index.html` is the live tournament page. For risky changes, branch + PR + your eyeball.

## Quick start for me
1. Read `TODO.md` and `README.md` for current state.
2. If the task touches the DB, peek at `php/db_migrate.php` for the schema and `php/<relevant-endpoint>.php` for query patterns.
3. Open a branch, make the change, push, open a PR.
