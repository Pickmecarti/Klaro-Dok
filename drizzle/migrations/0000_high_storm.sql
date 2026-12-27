CREATE TABLE "klaro_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"phone" text NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" bigint NOT NULL,
	CONSTRAINT "klaro_accounts_phone_unique" UNIQUE("phone")
);
--> statement-breakpoint
CREATE TABLE "klaro_data" (
	"account_id" text PRIMARY KEY NOT NULL,
	"state" text NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "klaro_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "klaro_data" ADD CONSTRAINT "klaro_data_account_id_klaro_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."klaro_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "klaro_sessions" ADD CONSTRAINT "klaro_sessions_account_id_klaro_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."klaro_accounts"("id") ON DELETE cascade ON UPDATE no action;