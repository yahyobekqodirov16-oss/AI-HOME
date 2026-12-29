CREATE TYPE "public"."labour_role" AS ENUM('demolition', 'waterproofing', 'tiling', 'ceiling', 'plumbing', 'electric');--> statement-breakpoint
CREATE TYPE "public"."level" AS ENUM('tejamkor', 'ortacha', 'premium');--> statement-breakpoint
CREATE TYPE "public"."material_role" AS ENUM('wall_tile', 'floor_tile', 'glue', 'grout', 'waterproofing', 'waterproof_tape', 'primer', 'silicone', 'tile_spacers', 'ceiling_panel', 'ceiling_profile', 'lamp', 'fan', 'door', 'sewer_set', 'water_set', 'floor_drain', 'siphon', 'toilet', 'basin', 'basin_mixer', 'shower_mixer', 'shower_enclosure', 'bathtub');--> statement-breakpoint
CREATE TYPE "public"."usage_kind" AS ENUM('catalog', 'recalculate', 'pdf', 'ai');--> statement-breakpoint
CREATE TABLE "labour_rates" (
	"id" "labour_role" PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"unit" text NOT NULL,
	"min" integer NOT NULL,
	"max" integer NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "materials" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"role" "material_role" NOT NULL,
	"level" "level",
	"unit" text NOT NULL,
	"pack_name" text NOT NULL,
	"pack_size" real NOT NULL,
	"tile" jsonb,
	"sort" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "prices" (
	"material_id" text NOT NULL,
	"shop_id" uuid NOT NULL,
	"price" integer NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prices_material_id_shop_id_pk" PRIMARY KEY("material_id","shop_id")
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" bigint NOT NULL,
	"input" jsonb NOT NULL,
	"result" jsonb NOT NULL,
	"photo_file_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"ai_notes" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"city" text NOT NULL,
	"phone" text NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usage_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" bigint NOT NULL,
	"kind" "usage_kind" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"telegram_id" bigint PRIMARY KEY NOT NULL,
	"first_name" text NOT NULL,
	"username" text,
	"source" text,
	"ai_consent" boolean,
	"ai_consent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "prices" ADD CONSTRAINT "prices_material_id_materials_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."materials"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prices" ADD CONSTRAINT "prices_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_user_id_users_telegram_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("telegram_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_events" ADD CONSTRAINT "usage_events_user_id_users_telegram_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("telegram_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "projects_user_idx" ON "projects" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "usage_user_idx" ON "usage_events" USING btree ("user_id","kind","created_at");