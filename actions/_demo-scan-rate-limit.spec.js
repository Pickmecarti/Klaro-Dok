import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { getDb } from "../server/db.js";
import {
  assertDemoScanQuota,
  withinDemoScanLimit,
} from "./_demo-scan-rate-limit.js";

describe("public demo prescription scan quota", () => {
  const now = Date.UTC(2026, 0, 15, 12);
  const originalSecret = process.env.BETTER_AUTH_SECRET;

  beforeEach(async () => {
    process.env.BETTER_AUTH_SECRET = "test-only-demo-scan-secret";
    await getDb().execute(sql`
      CREATE TABLE IF NOT EXISTS klaro_demo_scan_limits (
        bucket text NOT NULL,
        window_started_at bigint NOT NULL,
        count integer NOT NULL,
        PRIMARY KEY (bucket, window_started_at)
      )
    `);
    await getDb().execute(sql`DELETE FROM klaro_demo_scan_limits`);
  });

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.BETTER_AUTH_SECRET;
    else process.env.BETTER_AUTH_SECRET = originalSecret;
  });

  it("allows the third scan and rejects any scan above the per-visitor limit", () => {
    expect(withinDemoScanLimit(3, 3)).toBe(true);
    expect(withinDemoScanLimit(4, 3)).toBe(false);
  });

  it("allows the app-wide cap exactly, then rejects the next scan", () => {
    expect(withinDemoScanLimit(20, 20)).toBe(true);
    expect(withinDemoScanLimit(21, 20)).toBe(false);
  });

  it("enforces the visitor quota with atomic database increments", async () => {
    const headers = new Headers({ "cf-connecting-ip": "203.0.113.10" });
    await assertDemoScanQuota(headers, now);
    await assertDemoScanQuota(headers, now);
    await assertDemoScanQuota(headers, now);
    await expect(assertDemoScanQuota(headers, now)).rejects.toMatchObject({
      errorCode: "demo_scan_rate_limited",
    });

    await expect(
      assertDemoScanQuota(
        new Headers({ "cf-connecting-ip": "203.0.113.11" }),
        now,
      ),
    ).resolves.toBeUndefined();
  });

  it("enforces the shared hourly cap across different visitor addresses", async () => {
    for (let i = 1; i <= 20; i += 1) {
      await assertDemoScanQuota(
        new Headers({ "cf-connecting-ip": `198.51.100.${i}` }),
        now,
      );
    }

    await expect(
      assertDemoScanQuota(
        new Headers({ "cf-connecting-ip": "198.51.100.21" }),
        now,
      ),
    ).rejects.toMatchObject({ errorCode: "demo_scan_rate_limited" });
  });
});
