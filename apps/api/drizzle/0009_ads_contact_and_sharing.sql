ALTER TABLE "conversation" ADD COLUMN "started_by" text;--> statement-breakpoint
ALTER TABLE "conversation" ADD COLUMN "a_shares_photos" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "conversation" ADD COLUMN "b_shares_photos" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "conversation" ADD COLUMN "a_shares_horoscope" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "conversation" ADD COLUMN "b_shares_horoscope" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "contact_email" text;--> statement-breakpoint
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_started_by_profile_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."profile"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conversation_started_idx" ON "conversation" USING btree ("started_by","created_at");