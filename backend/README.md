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

Set `DATABASE_URL` in `.env` to your PostgreSQL connection string. Create the database named in that URL, then run the schema:

```sh
psql "$DATABASE_URL" -f schema.sql
npm run dev
```

The API listens on `http://localhost:3000`. Add the frontend's local origin to `FRONTEND_ORIGINS` if it differs from the defaults.

## API

- `GET /api/health` checks the database connection.
- `GET /api/books?search=history&category=history` returns up to 200 matching books. Categories: `telangana`, `history`, `spiritual`, `exams`, `gk`, or `all`.
- `POST /api/members` accepts JSON with `fullName`, `mobile`, `village`, and `occupation`.

The schema starts with an empty catalog. Add real titles to the `books` table; the UI will display them from the API.

## Production

Set `DATABASE_URL`, `FRONTEND_ORIGINS`, and `DATABASE_SSL` in the hosting provider's environment settings. Use HTTPS and a managed PostgreSQL database. Never commit the real `.env` file or expose member records through a public API. An authenticated admin feature is a separate future step.