import { eq } from "drizzle-orm";
import { defineEventHandler } from "h3";

import { getDb, schema } from "../../../db";
import { currentAccount, fail } from "../../../lib/klaro-account";

export default defineEventHandler(async (event) => {
  const account = await currentAccount(event);
  if (!account) return fail(event, 401, "signed_out");
  const [row] = await getDb()
    .select({ state: schema.klaroData.state })
    .from(schema.klaroData)
    .where(eq(schema.klaroData.accountId, account.id))
    .limit(1);
  return { state: row ? JSON.parse(row.state) : null };
});
