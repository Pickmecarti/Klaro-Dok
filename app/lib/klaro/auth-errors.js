export function authErrorCode(error) {
  const code = error?.code?.toLowerCase() ?? "";
  const message = error?.message?.toLowerCase() ?? "";

  if (code === "sms_send_failed") return "phone_sms_failed";
  if (code === "phone_provider_disabled") return "phone_unconfigured";
  if (
    message.includes("already registered") ||
    message.includes("already been registered")
  )
    return "phone_taken";
  if (
    message.includes("token") &&
    (message.includes("expired") || message.includes("invalid"))
  )
    return "verification_expired";
  if (
    message.includes("phone") &&
    (message.includes("disabled") || message.includes("not configured"))
  )
    return "phone_unconfigured";
  if (
    message.includes("invalid login credentials") ||
    message.includes("invalid credentials")
  )
    return "wrong_login";
  if (
    message.includes("phone") &&
    (message.includes("invalid") || message.includes("format"))
  )
    return "phone_invalid";
  if (message.includes("password") && message.includes("least"))
    return "password_short";
  if (message.includes("rate limit") || message.includes("too many requests"))
    return "rate_limited";
  return "network";
}
