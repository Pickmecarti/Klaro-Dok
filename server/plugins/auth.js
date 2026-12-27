import { createAuthPlugin } from "@agent-native/core/server";

// Framework auth is separate from the patient-facing Supabase Auth flow.
export default createAuthPlugin({
  rootAuth: false,
});
