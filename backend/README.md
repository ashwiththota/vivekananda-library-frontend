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

Generate a staff access key with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and save it as `ADMIN_ACCESS_KEY` in the backend environment. Open `http://localhost:3000/admin/` for local use or the backend's HTTPS URL followed by `/admin/` after deployment. Staff can review registrations and add or edit books. The dashboard is disabled until a key of at least 32 characters is configured.

This first version uses one shared staff key and one backend instance. Sign-ins expire after an hour or when the server restarts. Rotate the key in the backend environment and restart the server when staff access changes.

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
