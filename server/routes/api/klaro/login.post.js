import { eq } from "drizzle-orm";
import { defineEventHandler, readBody } from "h3";

import { getDb, schema } from "../../../db";
import {
  fail,
  normalizePhone,
  startSession,
  verifyPassword,
} from "../../../lib/klaro-account";

export default defineEventHandler(async (event) => {
  const body = await readBody(event);
  const phone =
    typeof body?.phone === "string" ? normalizePhone(body.phone) : null;
  const password = typeof body?.password === "string" ? body.password : "";
  if (!phone) return fail(event, 400, "phone_invalid");

  const [account] = await getDb()
    .select()
    .from(schema.klaroAccounts)
    .where(eq(schema.klaroAccounts.phone, phone))
    .limit(1);
  if (!account || !(await verifyPassword(password, account.passwordHash)))
    return fail(event, 401, "wrong_login");

  await startSession(event, account.id);
  return { ok: true };
});
