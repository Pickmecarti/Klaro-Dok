import { defineEventHandler } from "h3";

import { currentAccount, fail } from "../../../lib/klaro-account";

export default defineEventHandler(async (event) => {
  const account = await currentAccount(event);
  if (!account) return fail(event, 401, "signed_out");
  return { phone: account.phone };
});
