CREATE TYPE "public"."order_status" AS ENUM('navbatda', 'chizilmoqda', 'yuborildi', 'xato');--> statement-breakpoint
CREATE TABLE "catalog_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" bigint NOT NULL,
	"house" jsonb NOT NULL,
	"part" text NOT NULL,
	"status" "order_status" DEFAULT 'navbatda' NOT NULL,
	"tries" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_pictures" (
	"order_id" uuid NOT NULL,
	"name" text NOT NULL,
	"scene" text NOT NULL,
	"sort" integer NOT NULL,
	"data" "bytea",
	"skipped" boolean DEFAULT false NOT NULL,
	"taken_at" timestamp with time zone,
	CONSTRAINT "catalog_pictures_order_id_name_pk" PRIMARY KEY("order_id","name")
);
--> statement-breakpoint
ALTER TABLE "catalog_orders" ADD CONSTRAINT "catalog_orders_user_id_users_telegram_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("telegram_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_pictures" ADD CONSTRAINT "catalog_pictures_order_id_catalog_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."catalog_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "catalog_orders_status_idx" ON "catalog_orders" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "catalog_orders_user_idx" ON "catalog_orders" USING btree ("user_id","created_at");