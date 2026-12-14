ALTER TABLE "profiles" ADD COLUMN "height_in" numeric(4, 1);
--> statement-breakpoint
UPDATE "profiles" SET "height_in" = round("height_cm" / 2.54, 1);
