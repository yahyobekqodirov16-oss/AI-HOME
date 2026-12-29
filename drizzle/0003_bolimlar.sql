CREATE TYPE "public"."media_kind" AS ENUM('rasm', 'video');--> statement-breakpoint
CREATE TYPE "public"."photo_stage" AS ENUM('oldin', 'keyin');--> statement-breakpoint
CREATE TYPE "public"."story_status" AS ENUM('yangi', 'chiqdi', 'yashirin');--> statement-breakpoint
ALTER TYPE "public"."material_role" ADD VALUE 'raw';--> statement-breakpoint
CREATE TABLE "stories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" bigint NOT NULL,
	"name" text NOT NULL,
	"city" text NOT NULL,
	"text" text NOT NULL,
	"rating" integer,
	"video_url" text DEFAULT '' NOT NULL,
	"status" "story_status" DEFAULT 'yangi' NOT NULL,
	"consent_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "story_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"story_id" uuid NOT NULL,
	"kind" "media_kind" NOT NULL,
	"stage" "photo_stage",
	"data" "bytea",
	"file_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "ai_design" jsonb;--> statement-breakpoint
ALTER TABLE "stories" ADD CONSTRAINT "stories_user_id_users_telegram_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("telegram_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "story_media" ADD CONSTRAINT "story_media_story_id_stories_id_fk" FOREIGN KEY ("story_id") REFERENCES "public"."stories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "stories_status_idx" ON "stories" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "stories_user_idx" ON "stories" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "story_media_story_idx" ON "story_media" USING btree ("story_id");