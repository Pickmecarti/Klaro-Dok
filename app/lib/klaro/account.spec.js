import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockSupabase, stateQuery } = vi.hoisted(() => {
  const stateQuery = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
    insert: vi.fn(),
    single: vi.fn(),
  };
  stateQuery.select.mockReturnValue(stateQuery);
  stateQuery.eq.mockReturnValue(stateQuery);
  stateQuery.insert.mockReturnValue(stateQuery);

  const channel = {
    on: vi.fn(),
    subscribe: vi.fn(),
  };
  channel.on.mockReturnValue(channel);
  channel.subscribe.mockReturnValue(channel);

  return {
    stateQuery,
    mockSupabase: {
      auth: {
        signUp: vi.fn(),
        verifyOtp: vi.fn(),
        getSession: vi.fn(),
        onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      },
      from: vi.fn(() => stateQuery),
      channel: vi.fn(() => channel),
      removeChannel: vi.fn(),
      storage: {
        from: vi.fn(),
      },
    },
  };
});

vi.mock("../supabase.client", () => ({
  supabase: mockSupabase,
}));

import { register, verifyRegistration } from "./account";

describe("account registration and OTP sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stateQuery.select.mockReturnValue(stateQuery);
    stateQuery.eq.mockReturnValue(stateQuery);
    stateQuery.insert.mockReturnValue(stateQuery);
  });

  it("returns phone_taken when signUp reports an obfuscated existing user (empty identities)", async () => {
    mockSupabase.auth.signUp.mockResolvedValue({
      data: { user: { id: "u1", identities: [] }, session: null },
      error: null,
    });

    const result = await register("12025550100", "123456", { name: "Joshua" });
    expect(result).toBe("phone_taken");
  });

  it("loads existing patient state after verifyOtp instead of failing with duplicate insert", async () => {
    mockSupabase.auth.signUp.mockResolvedValue({
      data: {
        user: { id: "u1", identities: [{ provider: "phone" }] },
        session: null,
      },
      error: null,
    });
    mockSupabase.auth.verifyOtp.mockResolvedValue({
      data: { user: { id: "u1" }, session: { user: { id: "u1" } } },
      error: null,
    });
    stateQuery.maybeSingle.mockResolvedValue({
      data: {
        state: { profile: { name: "Joshua" }, medicines: [], appointments: [] },
        revision: 4,
      },
      error: null,
    });

    const regResult = await register("12025550100", "123456", { name: "Joshua" });
    expect(regResult).toBe("verification");

    const verifyResult = await verifyRegistration("246810");
    expect(verifyResult).toBeNull();
    expect(stateQuery.insert).not.toHaveBeenCalled();
  });
});
