# Vivekananda Library API

Express and PostgreSQL backend for the existing static HTML/CSS/JavaScript site.

## Requirements

- Node.js 20 or newer
- PostgreSQL database

## Run locally

From this directory:

```sh
npm install
cp .env.example .env
```

Set `DATABASE_URL` in `.env` to your PostgreSQL connection string and create that database. Run `schema.sql` against it using your PostgreSQL client. If you also set `DATABASE_URL` in your terminal environment, you can run:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f schema.sql
npm run dev
```

The API listens on `http://localhost:3000`. Add the frontend's local origin to `FRONTEND_ORIGINS` if it differs from the defaults.

## API

- `GET /api/health` checks the database connection.
- `GET /api/books?search=history&category=history&page=1` returns up to 10 books per page, plus `total`, `page`, and `totalPages`. Categories: `telangana`, `history`, `spiritual`, `exams`, `gk`, or `all`.
- `POST /api/members` accepts JSON with `fullName`, `mobile`, `village`, and `occupation`. A valid new registration returns `201`. Malformed JSON and invalid registration fields return `400`. An already registered mobile number returns `409`.

The schema starts with an empty catalog. Add real titles to the `books` table; the UI will display them from the API. The current website has only category descriptions, not individual book records, so add the library's real catalog before expecting title search results.

## Staff dashboard

Apply `schema.sql` to create the staff and audit tables. Set `STAFF_BOOTSTRAP_PASSWORD` in your private shell environment to a unique password of 15 to 128 characters, then run `node src/create-staff-owner.js library-owner` from this directory. Clear the bootstrap password from the shell after use. Set `ADMIN_ENABLED=true` in the backend environment and open `http://localhost:3000/admin/` locally. Use the backend HTTPS address for hosted access.

The owner creates individual staff accounts and assigns unique initial passwords. Staff can review registrations and manage books. Owners can revoke regular staff accounts and review the actor, timestamp and values for book changes. Revoked accounts lose existing sessions and cannot sign in again. Owner accounts are provisioned through the bootstrap command and are outside the dashboard's revoke controls.

The old `ADMIN_ACCESS_KEY` can be removed from your local configuration. Sessions and login rate limits are stored in one backend process. Sessions expire after an hour or when that process restarts. Direct connections are limited by their source IP. Behind a reverse proxy, configure `ADMIN_TRUSTED_PROXIES` only with the addresses or CIDRs of trusted proxies and verify that distinct client IPs reach the application before enabling hosted access.

## Frontend API URL

The frontend uses `http://localhost:3000` when served from a loopback address. Hosted pages use the public Render API URL in `data-production-url`. Both settings are in this tag in `index.html`:

```html
<meta name="library-api-base-url" content="" data-production-url="https://vivekananda-library-api.onrender.com">
```

Set `content` to override the API URL for a different local port. Leave `content` empty when publishing the frontend. Add the website's origin to `FRONTEND_ORIGINS` on the backend. Origins include the scheme and any non-default port, with no path or trailing slash. The development defaults allow `http://localhost:5500` and `http://127.0.0.1:5500`. A production server with an unset allowlist permits requests without an `Origin` header, including Render health checks.

## Render deployment

Create a Node Web Service pointing to a branch that contains `backend/`.

| Render setting | Value |
| --- | --- |
| Root Directory | `backend` |
| Build Command | `npm ci` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| `NODE_ENV` | `production` |
| `NODE_VERSION` | A supported version such as `24.x` |
| `FRONTEND_ORIGINS` | Comma-separated exact HTTPS origins for the website |
| `DATABASE_URL` | PostgreSQL connection URL stored in Render's environment settings |

Render supplies `PORT`. For Render Postgres in the same region, use its internal connection URL and follow Render's [TLS settings](https://render.com/docs/postgresql-creating-connecting#ssl-modes-for-internal-connections). Set `DATABASE_SSL=true` only for connections where the server certificate can be verified. Keep `DATABASE_URL` and the real `.env` on the backend.

Before starting this version, apply `schema.sql` to the production database. If it already has members, check for repeated mobile numbers by counting groups without displaying the numbers:

```sql
SELECT count(*) AS duplicate_phone_groups
FROM (SELECT 1 FROM members GROUP BY mobile HAVING count(*) > 1) AS duplicates;
```

Resolve any existing duplicates with the library before applying the unique index. The schema leaves membership records in place. Update `data-production-url` in `index.html` if the Render API origin changes.
