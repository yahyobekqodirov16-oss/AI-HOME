CREATE TABLE "old_files" (
	"key" text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
ALTER TABLE "catalog_pictures" ADD COLUMN "file_key" text;--> statement-breakpoint
ALTER TABLE "catalog_pictures" ADD COLUMN "file_bytes" integer;--> statement-breakpoint
ALTER TABLE "story_media" ADD COLUMN "file_key" text;--> statement-breakpoint
ALTER TABLE "story_media" ADD COLUMN "file_bytes" integer;--> statement-breakpoint
CREATE FUNCTION "file_is_old"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "old_files" ("key") VALUES (OLD."file_key") ON CONFLICT DO NOTHING;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER "story_media_gone" AFTER DELETE ON "story_media" FOR EACH ROW WHEN (OLD."file_key" IS NOT NULL) EXECUTE FUNCTION "file_is_old"();--> statement-breakpoint
CREATE TRIGGER "story_media_changed" AFTER UPDATE ON "story_media" FOR EACH ROW WHEN (OLD."file_key" IS NOT NULL AND OLD."file_key" IS DISTINCT FROM NEW."file_key") EXECUTE FUNCTION "file_is_old"();--> statement-breakpoint
CREATE TRIGGER "catalog_pictures_gone" AFTER DELETE ON "catalog_pictures" FOR EACH ROW WHEN (OLD."file_key" IS NOT NULL) EXECUTE FUNCTION "file_is_old"();--> statement-breakpoint
CREATE TRIGGER "catalog_pictures_changed" AFTER UPDATE ON "catalog_pictures" FOR EACH ROW WHEN (OLD."file_key" IS NOT NULL AND OLD."file_key" IS DISTINCT FROM NEW."file_key") EXECUTE FUNCTION "file_is_old"();
