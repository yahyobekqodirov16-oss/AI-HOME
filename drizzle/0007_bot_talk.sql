CREATE TABLE "bot_talks" (
	"user_id" bigint PRIMARY KEY NOT NULL,
	"agreed_at" timestamp with time zone,
	"messages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"house" jsonb,
	"acts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"waiting" jsonb,
	"album" jsonb,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bot_talks" ADD CONSTRAINT "bot_talks_user_id_users_telegram_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("telegram_id") ON DELETE cascade ON UPDATE no action;