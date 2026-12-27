import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { defineEventHandler, readBody } from "h3";

import { getDb, schema } from "../../../db";
import {
  MAX_STATE_CHARS,
  fail,
  hashPassword,
  hasProfile,
  normalizePhone,
  startSession,
} from "../../../lib/klaro-account";

export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const phone =
    typeof body?.phone === "string" ? normalizePhone(body.phone) : null;
  const password = typeof body?.password === "string" ? body.password : "";
  const stateJson = JSON.stringify(body?.state ?? null);
  if (!phone) return fail(event, 400, "phone_invalid");
  if (password.length < 6) return fail(event, 400, "password_short");
  if (stateJson.length > MAX_STATE_CHARS || !hasProfile(body?.state))
    return fail(event, 400, "state_invalid");

  const db = getDb();
  const [existing] = await db
    .select({ id: schema.klaroAccounts.id })
    .from(schema.klaroAccounts)
    .where(eq(schema.klaroAccounts.phone, phone))
    .limit(1);
  if (existing) return fail(event, 409, "phone_taken");

  const id = randomUUID();
  const now = Date.now();
  await db.insert(schema.klaroAccounts).values({
    id,
    phone,
    passwordHash: await hashPassword(password),
    createdAt: now,
  });
  await db.insert(schema.klaroData).values({
    accountId: id,
    state: stateJson,
    updatedAt: now,
  });
  await startSession(event, id);
  return { ok: true };
});
