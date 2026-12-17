import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const dummyHash = "0".repeat(32) + ":" + "0".repeat(128);

export const normalizeUsername = value => typeof value === "string" ? value.trim().toLowerCase() : "";
export const validUsername = value => /^[a-z0-9][a-z0-9._-]{2,39}$/.test(value);
export const validPassword = value => typeof value === "string" && value.length >= 15 && value.length <= 128;

export async function hashPassword(password) {
    const salt = randomBytes(16).toString("hex");
    const hash = await derive(password, salt, 64, options);
    return salt + ":" + hash.toString("hex");
}

export async function verifyPassword(password, stored = dummyHash) {
    const [salt, hash] = stored.split(":");
    const candidate = await derive(password, salt, 64, options);
    return timingSafeEqual(candidate, Buffer.from(hash, "hex"));
}
