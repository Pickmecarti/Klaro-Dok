import { createHmac } from "node:crypto";
import { isIP } from "node:net";

import { fail } from "@agent-native/core/action";
import { lt, sql } from "drizzle-orm";

import { getDb, schema } from "../server/db.js";

const HOUR_MS = 60 * 60 * 1000;
const VISITOR_LIMIT = 3;
// This bounds provider spend even if forwarded client-IP headers can be spoofed.
const APP_LIMIT = 20;

function getVisitorAddress(headers) {
  const candidates = [
    headers?.get("x-nf-client-connection-ip"),
    headers?.get("cf-connecting-ip"),
    headers?.get("true-client-ip"),
    headers?.get("x-real-ip"),
    headers?.get("x-forwarded-for")?.split(",")[0],
  ];

  for (const candidate of candidates) {
    const address = candidate?.trim().toLowerCase();
    if (address && isIP(address)) return address;
  }
  return "unknown";
}

export function withinDemoScanLimit(count, limit) {
  return count <= limit;
}

async function incrementBucket(tx, bucket, windowStartedAt, limit) {
  const table = schema.klaroDemoScanLimits;
  const [row] = await tx
    .insert(table)
    .values({ bucket, windowStartedAt, count: 1 })
    .onConflictDoUpdate({
      target: [table.bucket, table.windowStartedAt],
      set: {
        count: sql`least(${table.count} + 1, ${limit + 1})`,
      },
    })
    .returning({ count: table.count });
  return row.count;
}

export async function assertDemoScanQuota(headers, now = Date.now()) {
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (!secret) {
    fail("Public prescription scanning is not configured on this server.", {
      errorCode: "demo_scan_unavailable",
      statusCode: 503,
    });
  }

  const visitorHash = createHmac("sha256", secret)
    .update(getVisitorAddress(headers))
    .digest("hex");
  const windowStartedAt = Math.floor(now / HOUR_MS) * HOUR_MS;
  const db = getDb();
  const table = schema.klaroDemoScanLimits;

  await db
    .delete(table)
    .where(lt(table.windowStartedAt, windowStartedAt - HOUR_MS));

  await db.transaction(async (tx) => {
    const appCount = await incrementBucket(
      tx,
      "app",
      windowStartedAt,
      APP_LIMIT,
    );
    if (!withinDemoScanLimit(appCount, APP_LIMIT)) {
      fail(
        "The public demo has reached its hourly scan limit. Please try again later.",
        {
          errorCode: "demo_scan_rate_limited",
          statusCode: 429,
        },
      );
    }

    const visitorCount = await incrementBucket(
      tx,
      `visitor:${visitorHash}`,
      windowStartedAt,
      VISITOR_LIMIT,
    );
    if (!withinDemoScanLimit(visitorCount, VISITOR_LIMIT)) {
      fail(
        "This visitor has reached the demo limit of 3 scans per hour. Please try again later.",
        {
          errorCode: "demo_scan_rate_limited",
          statusCode: 429,
        },
      );
    }
  });
}
