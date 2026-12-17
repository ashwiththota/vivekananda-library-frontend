import express from "express";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";

const digest = value => createHash("sha256").update(value).digest();

export function adminRouter(pool, categories) {
    const router = express.Router();
    const key = process.env.ADMIN_ACCESS_KEY;
    const enabled = Boolean(key && key.length >= 32);
    const secure = process.env.NODE_ENV === "production";
    const cookie = { httpOnly: true, secure, sameSite: "strict", path: "/admin", maxAge: 3600000 };
    const sessions = new Map();
    let windowEnds = 0;
    let attempts = 0;

    router.use((_req, res, next) => {
        res.set("Cache-Control", "no-store");
        res.set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'");
        if (!enabled) return res.status(404).end();
        next();
    });
    router.use(express.json({ limit: "10kb" }));
    router.use(express.static(fileURLToPath(new URL("../admin/", import.meta.url)), { cacheControl: false }));

    router.post("/session", (req, res) => {
        const now = Date.now();
        if (now >= windowEnds) {
            windowEnds = now + 60000;
            attempts = 0;
        }
        if (++attempts > 20) return res.status(429).json({ error: "Try again in a minute." });
        const supplied = req.body?.key;
        if (typeof supplied !== "string" || !timingSafeEqual(digest(supplied), digest(key))) {
            return res.status(401).json({ error: "Incorrect staff access key." });
        }
        for (const [session, expires] of sessions) {
            if (expires <= now) sessions.delete(session);
        }
        if (sessions.size >= 100) sessions.delete(sessions.keys().next().value);
        const token = randomBytes(32).toString("hex");
        sessions.set(token, now + cookie.maxAge);
        res.cookie("library_staff", token, cookie).status(204).end();
    });

    router.use((req, res, next) => {
        const token = /(?:^|;\s*)library_staff=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? "")?.[1];
        if (!token || !(sessions.get(token) > Date.now())) {
            return res.status(401).json({ error: "Staff sign-in required." });
        }
        res.locals.token = token;
        next();
    });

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

    router.get("/members", list(`SELECT id, full_name, mobile, village, occupation, created_at
        FROM members WHERE id < $1 ORDER BY id DESC LIMIT 51`));
    router.get("/books", list(`SELECT id, title, author, category, available
        FROM books WHERE id < $1 ORDER BY id DESC LIMIT 51`));

    function validId(id) {
        return typeof id === "string" && /^[1-9][0-9]{0,18}$/.test(id) && BigInt(id) <= 9223372036854775807n;
    }

    function saveBook(edit) {
        return async (req, res, next) => {
            const { title, author, category, available } = req.body ?? {};
            if (typeof title !== "string" || !title.trim() || title.trim().length > 250 ||
                typeof author !== "string" || author.trim().length > 250 ||
                !categories.has(category) || typeof available !== "boolean") {
                return res.status(400).json({ error: "Enter a title, valid category and availability. Titles and authors may contain up to 250 characters." });
            }
            const values = [title.trim(), author.trim() || null, category, available];
            if (edit && !validId(req.params.id)) return res.status(400).json({ error: "Invalid book ID." });
            try {
                const result = edit
                    ? await pool.query(`UPDATE books SET title=$1, author=$2, category=$3, available=$4
                        WHERE id=$5 RETURNING id`, [...values, req.params.id])
                    : await pool.query(`INSERT INTO books (title, author, category, available)
                        VALUES ($1,$2,$3,$4) RETURNING id`, values);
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
