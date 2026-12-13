import "dotenv/config";
import express from "express";
import cors from "cors";
import pg from "pg";

const { Pool } = pg;
const app = express();
const port = Number(process.env.PORT || 3000);
const allowedOrigins = (process.env.FRONTEND_ORIGINS || "http://localhost:5500,http://127.0.0.1:5500")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const categories = new Set(["telangana", "history", "spiritual", "exams", "gk"]);
const occupations = new Set(["Student", "Job Aspirant", "Employee", "Other"]);

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required. Copy backend/.env.example to backend/.env and configure it.");
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
});

app.use(cors({
  origin(origin, callback) {
    // Allow non-browser tools such as curl, and browsers from configured site origins.
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by CORS."));
  },
}));
app.use(express.json({ limit: "10kb" }));

app.get("/api/health", async (_req, res, next) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok" });
  } catch (error) {
    next(error);
  }
});

app.get("/api/books", async (req, res, next) => {
  const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
  const category = typeof req.query.category === "string" ? req.query.category : "all";

  if (category !== "all" && !categories.has(category)) {
    return res.status(400).json({ error: "Unknown book category." });
  }

  try {
    const values = [];
    const filters = [];
    if (search) {
      values.push(`%${search.replace(/[\\%_]/g, "\\$&")}%`);
      filters.push(`title ILIKE $1 ESCAPE E'\\\\'`);
    }
    if (category !== "all") {
      values.push(category);
      filters.push(`category = $${values.length}`);
    }

    const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
    const result = await pool.query(
      `SELECT id, title, author, category, available FROM books ${where} ORDER BY lower(title), id LIMIT 200`,
      values,
    );
    res.json({ books: result.rows });
  } catch (error) {
    next(error);
  }
});

app.post("/api/members", async (req, res, next) => {
  const fullName = typeof req.body?.fullName === "string" ? req.body.fullName.trim() : "";
  const mobile = typeof req.body?.mobile === "string" ? req.body.mobile.trim() : "";
  const village = typeof req.body?.village === "string" ? req.body.village.trim() : "";
  const occupation = typeof req.body?.occupation === "string" ? req.body.occupation.trim() : "";

  if (fullName.length < 2 || fullName.length > 100) {
    return res.status(400).json({ error: "Name must be between 2 and 100 characters." });
  }
  if (!/^[0-9]{10}$/.test(mobile)) {
    return res.status(400).json({ error: "Enter a valid 10-digit mobile number." });
  }
  if (village.length < 2 || village.length > 100) {
    return res.status(400).json({ error: "Village or town must be between 2 and 100 characters." });
  }
  if (!occupations.has(occupation)) {
    return res.status(400).json({ error: "Choose a valid occupation." });
  }

  try {
    const result = await pool.query(
      "INSERT INTO members (full_name, mobile, village, occupation) VALUES ($1, $2, $3, $4) RETURNING id, created_at",
      [fullName, mobile, village, occupation],
    );
    res.status(201).json({ message: "Registration received.", memberId: result.rows[0].id });
  } catch (error) {
    next(error);
  }
});

app.use((error, _req, res, _next) => {
  console.error(error);
  if (res.headersSent) return;
  res.status(500).json({ error: "The server could not complete the request." });
});

const server = app.listen(port, () => {
  console.log(`Library API listening on port ${port}`);
});

async function shutdown() {
  server.close();
  await pool.end();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);