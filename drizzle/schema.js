import {
  bigint,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";

export const klaroAccounts = pgTable("klaro_accounts", {
  id: text("id").primaryKey(),
  phone: text("phone").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export const klaroSessions = pgTable("klaro_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  accountId: text("account_id")
    .notNull()
    .references(() => klaroAccounts.id, { onDelete: "cascade" }),
  expiresAt: bigint("expires_at", { mode: "number" }).notNull(),
});

export const klaroData = pgTable("klaro_data", {
  accountId: text("account_id")
    .primaryKey()
    .references(() => klaroAccounts.id, { onDelete: "cascade" }),
  state: text("state").notNull(),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
});

export const klaroDemoScanLimits = pgTable(
  "klaro_demo_scan_limits",
  {
    bucket: text("bucket").notNull(),
    windowStartedAt: bigint("window_started_at", { mode: "number" }).notNull(),
    count: integer("count").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.bucket, table.windowStartedAt] }),
    index("klaro_demo_scan_limits_window_idx").on(table.windowStartedAt),
  ],
);
