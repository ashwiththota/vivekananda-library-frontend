import "dotenv/config";
import express from "express";
import cors from "cors";
import pg from "pg";
import { adminRouter } from "./admin.js";

const { Pool } = pg;
const app = express();
if (process.env.ADMIN_TRUSTED_PROXIES) {
    app.set("trust proxy", process.env.ADMIN_TRUSTED_PROXIES.split(",").map(value => value.trim()).filter(Boolean));
}
const port = Number(process.env.PORT || 3000);
const disallowedOrigin = new Error("Origin is not allowed.");

const allowedOrigins = (
    process.env.FRONTEND_ORIGINS ??
    (process.env.NODE_ENV === "production" ? "" : "http://localhost:5500,http://127.0.0.1:5500")
)
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

const categories = new Set([
    "telangana",
    "history",
    "spiritual",
    "exams",
    "gk"
]);

const occupations = new Set([
    "Student",
    "Job Aspirant",
    "Employee",
    "Other"
]);

// Database configuration

if (!process.env.DATABASE_URL) {
    throw new Error(
        "DATABASE_URL is required. Configure backend/.env."
    );
}

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === "true"
        ? { rejectUnauthorized: true }
        : undefined,
});

pool.on("error", () => {
    console.error("An idle PostgreSQL connection failed.");
});

// Middleware

app.use("/admin", adminRouter(pool, categories));

app.use(cors({
    origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(disallowedOrigin);
    },
}));

app.use(express.json({ limit: "10kb" }));

// ========================================
// HEALTH CHECK API
// ========================================

app.get("/api/health", async (_req, res, next) => {
    try {
        await pool.query("SELECT 1");

        res.json({
            status: "ok"
        });

    } catch (error) {
        next(error);
    }
});

// ========================================
// BOOK SEARCH API WITH PAGINATION
// ========================================

app.get("/api/books", async (req, res, next) => {

    const search = typeof req.query.search === "string"
        ? req.query.search.trim().slice(0, 100)
        : "";

    const category = typeof req.query.category === "string"
        ? req.query.category
        : "all";

    // Maximum 10 books per page

    const page = Number(req.query.page ?? 1);
    const limit = 10;

    // Validate page number

    if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        page > Math.floor(Number.MAX_SAFE_INTEGER / limit)
    ) {
        return res.status(400).json({
            error: "Invalid page number."
        });
    }

    const offset = (page - 1) * limit;

    // Validate category

    if (category !== "all" && !categories.has(category)) {
        return res.status(400).json({
            error: "Unknown book category."
        });
    }

    try {

        const values = [];
        const filters = [];

        // Search by book title

        if (search) {
            values.push(search);

            filters.push(
                `strpos(lower(title), lower($${values.length})) > 0`
            );
        }

        // Filter by category

        if (category !== "all") {
            values.push(category);

            filters.push(
                `category = $${values.length}`
            );
        }

        const where = filters.length
            ? `WHERE ${filters.join(" AND ")}`
            : "";

        // Count total matching books

        const countResult = await pool.query(
            `SELECT COUNT(*) AS total
             FROM books
             ${where}`,
            values
        );

        const total = Number(countResult.rows[0].total);

        // Retrieve only 10 books per page

        const result = await pool.query(
            `SELECT
                id,
                title,
                author,
                category,
                available
             FROM books
             ${where}
             ORDER BY lower(title), id
             LIMIT $${values.length + 1}
             OFFSET $${values.length + 2}`,
            [...values, limit, offset]
        );

        // Send books and pagination details

        res.json({
            books: result.rows,
            total: total,
            page: page,
            totalPages: Math.ceil(total / limit)
        });

    } catch (error) {
        next(error);
    }
});

// ========================================
// MEMBERSHIP REGISTRATION API
// ========================================

app.post("/api/members", async (req, res, next) => {

    const fullName = typeof req.body?.fullName === "string"
        ? req.body.fullName.trim()
        : "";

    const mobile = typeof req.body?.mobile === "string"
        ? req.body.mobile.trim()
        : "";

    const village = typeof req.body?.village === "string"
        ? req.body.village.trim()
        : "";

    const occupation = typeof req.body?.occupation === "string"
        ? req.body.occupation.trim()
        : "";

    // Validate full name

    if (fullName.length < 2 || fullName.length > 100) {
        return res.status(400).json({
            error: "Name must be between 2 and 100 characters."
        });
    }

    // Validate mobile number

    if (!/^[0-9]{10}$/.test(mobile)) {
        return res.status(400).json({
            error: "Enter a valid 10-digit mobile number."
        });
    }

    // Validate village

    if (village.length < 2 || village.length > 100) {
        return res.status(400).json({
            error: "Village or town must be between 2 and 100 characters."
        });
    }

    // Validate occupation

    if (!occupations.has(occupation)) {
        return res.status(400).json({
            error: "Choose a valid occupation."
        });
    }

    try {

        const result = await pool.query(
            `INSERT INTO members
             (full_name, mobile, village, occupation)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (mobile) DO NOTHING
             RETURNING id`,
            [fullName, mobile, village, occupation]
        );

        if (result.rowCount === 0) {
            return res.status(409).json({
                error: "A membership already exists for this mobile number."
            });
        }

        res.status(201).json({
            message: "Registration received.",
            memberId: result.rows[0].id
        });

    } catch (error) {
        next(error);
    }
});

// ========================================
// ERROR HANDLING
// ========================================

app.use((error, req, res, _next) => {
    if (res.headersSent) {
        // Express's default handler would log the original error.
        console.error("API response failed after headers were sent.");
        return req.socket.destroy();
    }

    if (error === disallowedOrigin) {
        return res.status(403).json({ error: disallowedOrigin.message });
    }

    if (error.type === "entity.parse.failed" && error.status === 400) {
        return res.status(400).json({ error: "Request body contains invalid JSON." });
    }

    if (error.type === "entity.too.large" && error.status === 413) {
        return res.status(413).json({ error: "Request body is too large." });
    }

    // Error objects can contain submitted form data or database details.
    console.error("Unexpected API error.", req.route?.path ?? "Before route");
    res.status(500).json({
        error: "The server could not complete the request."
    });
});

// ========================================
// START SERVER
// ========================================

const server = app.listen(port, "0.0.0.0", () => {
    console.log(`Library API listening on port ${port}`);
});

// Graceful shutdown

async function shutdown() {
    server.close();
    await pool.end();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
