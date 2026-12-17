import "dotenv/config";
import pg from "pg";
import { hashPassword, normalizeUsername, validUsername, validPassword } from "./staff-password.js";

const username = normalizeUsername(process.argv[2]);
const password = process.env.STAFF_BOOTSTRAP_PASSWORD;
if (!process.env.DATABASE_URL || !validUsername(username) || !validPassword(password)) {
    console.error("Set DATABASE_URL and STAFF_BOOTSTRAP_PASSWORD and supply a valid username.");
    process.exit(1);
}

const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined
});
try {
    const hash = await hashPassword(password);
    await pool.query("INSERT INTO staff_accounts (username, password_hash, is_owner) VALUES ($1, $2, TRUE)", [username, hash]);
    console.log("Staff owner created.");
} catch {
    console.error("Could not create the owner. Check the schema, connection and username.");
    process.exitCode = 1;
} finally {
    await pool.end();
}
