ALTER TABLE "daily_match" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "interest" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "profile_view" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "daily_match" CASCADE;--> statement-breakpoint
DROP TABLE "interest" CASCADE;--> statement-breakpoint
DROP TABLE "profile_view" CASCADE;--> statement-breakpoint
ALTER TABLE "profile" DROP CONSTRAINT "profile_created_by_user_id_fk";
--> statement-breakpoint
DROP INDEX "profile_subject_phone_unique";--> statement-breakpoint
DROP INDEX "profile_created_by_idx";--> statement-breakpoint
-- Family-made profiles nobody confirmed have no owner; they go with family mode.
DELETE FROM "profile" WHERE "user_id" IS NULL;--> statement-breakpoint
ALTER TABLE "profile" ALTER COLUMN "user_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "profile" DROP COLUMN "created_by";--> statement-breakpoint
ALTER TABLE "profile" DROP COLUMN "subject_phone";--> statement-breakpoint
ALTER TABLE "profile" DROP COLUMN "confirmed_at";--> statement-breakpoint
ALTER TABLE "profile" DROP COLUMN "incognito";--> statement-breakpoint
ALTER TABLE "profile" DROP COLUMN "boosted_until";