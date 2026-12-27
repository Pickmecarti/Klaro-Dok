import { defineEventHandler, readBody } from "h3";

import { getDb, schema } from "../../../db";
import {
  MAX_STATE_CHARS,
  currentAccount,
  fail,
  hasProfile,
} from "../../../lib/klaro-account";

export default defineEventHandler(async (event) => {
  const account = await currentAccount(event);
  if (!account) return fail(event, 401, "signed_out");
  const body = await readBody(event);
  const stateJson = JSON.stringify(body?.state ?? null);
  if (stateJson.length > MAX_STATE_CHARS || !hasProfile(body?.state))
    return fail(event, 400, "state_invalid");

  const now = Date.now();
  await getDb()
    .insert(schema.klaroData)
    .values({ accountId: account.id, state: stateJson, updatedAt: now })
    .onConflictDoUpdate({
      target: schema.klaroData.accountId,
      set: { state: stateJson, updatedAt: now },
    });
  return { ok: true };
});
