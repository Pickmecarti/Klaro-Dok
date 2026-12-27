import { describe, expect, it } from "vitest";

import { hashPassword, normalizePhone, verifyPassword } from "./klaro-account";

describe("normalizePhone", () => {
  it("removes spaces, dashes and brackets", () => {
    expect(normalizePhone("+63 917 123-4567")).toBe("+639171234567");
    expect(normalizePhone("(02) 8123 4567")).toBe("0281234567");
  });

  it("treats 09, 639 and +639 forms of one number as the same", () => {
    expect(normalizePhone("0917 123 4567")).toBe("+639171234567");
    expect(normalizePhone("639171234567")).toBe("+639171234567");
    expect(normalizePhone("+639171234567")).toBe("+639171234567");
  });

  it("rejects text and too-short numbers", () => {
    expect(normalizePhone("abc")).toBeNull();
    expect(normalizePhone("12345")).toBeNull();
    expect(normalizePhone("")).toBeNull();
  });
});

describe("password hashing", () => {
  it("accepts the right password and rejects a wrong one", async () => {
    const stored = await hashPassword("secret1");
    expect(stored).not.toContain("secret1");
    expect(await verifyPassword("secret1", stored)).toBe(true);
    expect(await verifyPassword("secret2", stored)).toBe(false);
  });

  it("salts each hash", async () => {
    expect(await hashPassword("secret1")).not.toBe(
      await hashPassword("secret1"),
    );
  });
});
