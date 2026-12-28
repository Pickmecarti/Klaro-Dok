CREATE TABLE "klaro_demo_scan_limits" (
	"bucket" text NOT NULL,
	"window_started_at" bigint NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "klaro_demo_scan_limits_bucket_window_started_at_pk" PRIMARY KEY("bucket","window_started_at")
);
--> statement-breakpoint
CREATE INDEX "klaro_demo_scan_limits_window_idx" ON "klaro_demo_scan_limits" USING btree ("window_started_at");