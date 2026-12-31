CREATE TABLE "web_logins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"secret_hash" text NOT NULL,
	"code" text NOT NULL,
	"number" integer NOT NULL,
	"user_id" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "web_logins_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "web_logins" ADD CONSTRAINT "web_logins_user_id_users_telegram_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("telegram_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "web_logins_created_idx" ON "web_logins" USING btree ("created_at");