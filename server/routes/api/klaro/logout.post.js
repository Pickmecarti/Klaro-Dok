import { defineEventHandler } from "h3";

import { endSession } from "../../../lib/klaro-account";

export default defineEventHandler(async (event) => {
  await endSession(event);
  return { ok: true };
});
