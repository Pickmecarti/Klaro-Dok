import { describe, expect, it } from "vitest";

import { authErrorCode } from "./auth-errors";

describe("authErrorCode", () => {
  it("explains SMS delivery failures instead of reporting a network failure", () => {
    expect(
      authErrorCode({
        code: "sms_send_failed",
        message: "Failed to send SMS",
      }),
    ).toBe("phone_sms_failed");
  });

  it("identifies a disabled phone provider", () => {
    expect(
      authErrorCode({
        code: "phone_provider_disabled",
        message: "Phone provider is disabled",
      }),
    ).toBe("phone_unconfigured");
  });
});
