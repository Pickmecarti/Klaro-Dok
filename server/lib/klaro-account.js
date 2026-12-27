import {
  createHash,
  randomBytes,
  scrypt as scryptCb,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

import { and, eq, gt } from "drizzle-orm";
import { deleteCookie, getCookie, setCookie, setResponseStatus } from "h3";

import { getDb, schema } from "../db";

const scrypt = promisify(scryptCb);

const COOKIE = "klaro_session";
const YEAR_MS = 365 * 86_400_000;

export const MAX_STATE_CHARS = 5_000_000;

export function fail(event, status, error) {
  setResponseStatus(event, status);
  return { error };
}

export function hasProfile(state) {
  return (
    typeof state === "object" &&
    state !== null &&
    "profile" in state &&
    typeof state.profile === "object" &&
    state.profile !== null
  );
}

export function normalizePhone(raw) {
  const cleaned = raw.replace(/[\s()-]/g, "");
  if (!/^\+?\d{7,15}$/.test(cleaned)) return null;
  if (/^09\d{9}$/.test(cleaned)) return `+63${cleaned.slice(1)}`;
  if (/^639\d{9}$/.test(cleaned)) return `+${cleaned}`;
  return cleaned;
}

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt:${salt.toString("hex")}:${key.toString("hex")}`;
}

export async function verifyPassword(password, stored) {
  const [, saltHex, keyHex] = stored.split(":");
  if (!saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = await scrypt(
    password,
    Buffer.from(saltHex, "hex"),
    expected.length,
  );
  return timingSafeEqual(actual, expected);
}

const hashToken = (token) => createHash("sha256").update(token).digest("hex");

export async function startSession(event, accountId) {
  const token = randomBytes(32).toString("base64url");
  await getDb()
    .insert(schema.klaroSessions)
    .values({
      tokenHash: hashToken(token),
      accountId,
      expiresAt: Date.now() + YEAR_MS,
    });
  setCookie(event, COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: YEAR_MS / 1000,
  });
}

export async function currentAccount(event) {
  const token = getCookie(event, COOKIE);
  if (!token) return null;
  const [row] = await getDb()
    .select({ id: schema.klaroAccounts.id, phone: schema.klaroAccounts.phone })
    .from(schema.klaroSessions)
    .innerJoin(
      schema.klaroAccounts,
      eq(schema.klaroSessions.accountId, schema.klaroAccounts.id),
    )
    .where(
      and(
        eq(schema.klaroSessions.tokenHash, hashToken(token)),
        gt(schema.klaroSessions.expiresAt, Date.now()),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function endSession(event) {
  const token = getCookie(event, COOKIE);
  if (token) {
    await getDb()
      .delete(schema.klaroSessions)
      .where(eq(schema.klaroSessions.tokenHash, hashToken(token)));
  }
  deleteCookie(event, COOKIE, { path: "/" });
}
