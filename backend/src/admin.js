import express from "express";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { hashPassword, normalizeUsername, validPassword, validUsername, verifyPassword } from "./staff-password.js";

const hour = 3600000;
const minute = 60000;

export function adminRouter(pool, categories) {
    const router = express.Router();
    const cookie = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/admin", maxAge: hour };
    const sessions = new Map();
    const limits = new Map();
    const takeAttempt = (source, now) => {
        let entry = limits.get(source);
        if (!entry || entry.until <= now) {
            if (limits.size >= 10000) {
                for (const [ip, record] of limits) {
                    if (record.until <= now) limits.delete(ip);
                }
                if (limits.size >= 10000) limits.delete(limits.keys().next().value);
            }
            entry = { until: now + minute, count: 0 };
            limits.set(source, entry);
        }
        return ++entry.count <= 10;
    };

    router.use((req, res, next) => {
        res.set("Cache-Control", "no-store");
        res.set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'");
        if (process.env.ADMIN_ENABLED !== "true") return res.status(404).end();
        const origin = req.get("Origin");
        const expectedOrigin = (cookie.secure ? "https" : req.protocol) + "://" + req.get("Host");
        if (origin && origin !== expectedOrigin && !["GET", "HEAD"].includes(req.method)) {
            return res.status(403).json({ error: "Cross-origin changes are blocked." });
        }
        next();
    });
    router.use(express.json({ limit: "10kb" }));
    router.use(express.static(fileURLToPath(new URL("../admin/", import.meta.url)), { cacheControl: false }));

    router.post("/session", async (req, res, next) => {
        const now = Date.now();
        if (!takeAttempt(req.ip, now)) {
            return res.set("Retry-After", "60").status(429).json({ error: "Try again in a minute." });
        }
        const username = normalizeUsername(req.body?.username);
        const password = req.body?.password;
        if (!validUsername(username) || !validPassword(password)) {
            return res.status(401).json({ error: "Incorrect username or password." });
        }
        try {
            const { rows: [staff] } = await pool.query(
                "SELECT id, password_hash, revoked_at FROM staff_accounts WHERE username = $1", [username]);
            if (!await verifyPassword(password, staff?.password_hash) || !staff || staff.revoked_at) {
                return res.status(401).json({ error: "Incorrect username or password." });
            }
            for (const [token, session] of sessions) {
                if (session.expires <= now) sessions.delete(token);
            }
            if (sessions.size >= 100) sessions.delete(sessions.keys().next().value);
            const token = randomBytes(32).toString("hex");
            sessions.set(token, { id: staff.id, expires: now + hour });
            res.cookie("library_staff", token, cookie).status(204).end();
        } catch (error) {
            next(error);
        }
    });

    router.use(async (req, res, next) => {
        const token = /(?:^|;\s*)library_staff=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? "")?.[1];
        const session = sessions.get(token);
        if (!session || session.expires <= Date.now()) {
            sessions.delete(token);
            return res.status(401).json({ error: "Staff sign-in required." });
        }
        try {
            const { rows: [staff] } = await pool.query(
                "SELECT id, username, is_owner FROM staff_accounts WHERE id = $1 AND revoked_at IS NULL", [session.id]);
            if (!staff) {
                sessions.delete(token);
                return res.status(401).json({ error: "Staff sign-in required." });
            }
            res.locals.token = token;
            res.locals.staff = staff;
            next();
        } catch (error) {
            next(error);
        }
    });

    router.get("/session", (_req, res) => res.json(res.locals.staff));
    router.delete("/session", (_req, res) => {
        sessions.delete(res.locals.token);
        const { maxAge, ...options } = cookie;
        res.clearCookie("library_staff", options).status(204).end();
    });

    function list(sql) {
        return async (req, res, next) => {
            const before = req.query.before ?? "9223372036854775807";
            if (!validId(before)) return res.status(400).json({ error: "Invalid page cursor." });
            try {
                const { rows } = await pool.query(sql, [before]);
                res.json({ items: rows.slice(0, 50), next: rows.length > 50 ? rows[49].id : null });
            } catch (error) {
                next(error);
            }
        };
    }

    function validId(id) {
        return typeof id === "string" && /^[1-9][0-9]{0,18}$/.test(id) && BigInt(id) <= 9223372036854775807n;
    }

    function ownerOnly(_req, res, next) {
        if (!res.locals.staff.is_owner) return res.status(403).json({ error: "Owner access required." });
        next();
    }

    router.get("/members", list(`SELECT id, full_name, mobile, village, occupation, created_at
        FROM members WHERE id < $1 ORDER BY id DESC LIMIT 51`));
    router.get("/books", list(`SELECT id, title, author, category, available
        FROM books WHERE id < $1 ORDER BY id DESC LIMIT 51`));
    router.get("/staff", ownerOnly, list(`SELECT id, username, is_owner, revoked_at
        FROM staff_accounts WHERE id < $1 ORDER BY id DESC LIMIT 51`));
    router.get("/audit", ownerOnly, list(`SELECT log.id, log.book_id, log.action, log.before_book,
        log.after_book, log.created_at, staff.username FROM book_audit_log log
        JOIN staff_accounts staff ON staff.id = log.staff_id
        WHERE log.id < $1 ORDER BY log.id DESC LIMIT 51`));

    router.post("/staff", ownerOnly, async (req, res, next) => {
        const username = normalizeUsername(req.body?.username);
        const password = req.body?.password;
        if (!validUsername(username) || !validPassword(password)) {
            return res.status(400).json({ error: "Use a valid username and a password of 15 to 128 characters." });
        }
        try {
            const hash = await hashPassword(password);
            const { rows: [staff] } = await pool.query(
                "INSERT INTO staff_accounts (username, password_hash) VALUES ($1, $2) ON CONFLICT (username) DO NOTHING RETURNING id",
                [username, hash]);
            if (!staff) return res.status(409).json({ error: "That username is already in use." });
            res.status(201).json(staff);
        } catch (error) {
            next(error);
        }
    });

    router.post("/staff/:id/revoke", ownerOnly, async (req, res, next) => {
        if (!validId(req.params.id)) return res.status(400).json({ error: "Invalid staff ID." });
        try {
            const result = await pool.query(`UPDATE staff_accounts SET revoked_at = NOW()
                WHERE id = $1 AND NOT is_owner AND revoked_at IS NULL`, [req.params.id]);
            if (!result.rowCount) return res.status(404).json({ error: "Active staff account not found." });
            for (const [token, session] of sessions) {
                if (session.id === req.params.id) sessions.delete(token);
            }
            res.status(204).end();
        } catch (error) {
            next(error);
        }
    });

    function saveBook(edit) {
        return async (req, res, next) => {
            const { title, author, category, available } = req.body ?? {};
            if (typeof title !== "string" || !title.trim() || title.trim().length > 250 ||
                typeof author !== "string" || author.trim().length > 250 ||
                !categories.has(category) || typeof available !== "boolean") {
                return res.status(400).json({ error: "Enter a title, valid category and availability. Titles and authors may contain up to 250 characters." });
            }
            if (edit && !validId(req.params.id)) return res.status(400).json({ error: "Invalid book ID." });
            const values = [title.trim(), author.trim() || null, category, available, res.locals.staff.id];
            try {
                const result = edit
                    ? await pool.query(`WITH actor AS (
                            SELECT id FROM staff_accounts WHERE id=$5 AND revoked_at IS NULL FOR SHARE
                        ), prior AS (
                            SELECT * FROM books WHERE id=$6 FOR UPDATE
                        ), changed AS (
                            UPDATE books b SET title=$1, author=$2, category=$3, available=$4
                            FROM prior, actor WHERE b.id=prior.id RETURNING b.*
                        )
                        INSERT INTO book_audit_log (book_id, staff_id, action, before_book, after_book)
                        SELECT changed.id, $5, 'edited', to_jsonb(prior), to_jsonb(changed)
                        FROM changed JOIN prior USING (id) RETURNING book_id AS id`, [...values, req.params.id])
                    : await pool.query(`WITH actor AS (
                            SELECT id FROM staff_accounts WHERE id=$5 AND revoked_at IS NULL FOR SHARE
                        ), created AS (
                            INSERT INTO books (title, author, category, available)
                            SELECT $1,$2,$3,$4 FROM actor RETURNING *
                        )
                        INSERT INTO book_audit_log (book_id, staff_id, action, after_book)
                        SELECT id, $5, 'created', to_jsonb(created) FROM created RETURNING book_id AS id`, values);
                if (!result.rowCount) return res.status(404).json({ error: "Book not found." });
                res.status(edit ? 200 : 201).json(result.rows[0]);
            } catch (error) {
                next(error);
            }
        };
    }

    router.post("/books", saveBook(false));
    router.put("/books/:id", saveBook(true));
    return router;
}
