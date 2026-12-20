CREATE TABLE "profile_photo" (
	"id" text PRIMARY KEY NOT NULL,
	"profile_id" text NOT NULL,
	"key" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "profile_photo" ADD CONSTRAINT "profile_photo_profile_id_profile_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "profile_photo_profile_idx" ON "profile_photo" USING btree ("profile_id");--> statement-breakpoint
ALTER TABLE "conversation" DROP COLUMN "a_shares_horoscope";--> statement-breakpoint
ALTER TABLE "conversation" DROP COLUMN "b_shares_horoscope";