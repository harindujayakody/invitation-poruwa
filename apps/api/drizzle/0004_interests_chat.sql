CREATE TABLE "conversation" (
	"id" text PRIMARY KEY NOT NULL,
	"profile_a" text NOT NULL,
	"profile_b" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "interest" (
	"id" text PRIMARY KEY NOT NULL,
	"from_profile_id" text NOT NULL,
	"to_profile_id" text NOT NULL,
	"note" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"responded_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "message" (
	"id" text PRIMARY KEY NOT NULL,
	"conversation_id" text NOT NULL,
	"sender_profile_id" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	"read_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_profile_a_profile_id_fk" FOREIGN KEY ("profile_a") REFERENCES "public"."profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_profile_b_profile_id_fk" FOREIGN KEY ("profile_b") REFERENCES "public"."profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interest" ADD CONSTRAINT "interest_from_profile_id_profile_id_fk" FOREIGN KEY ("from_profile_id") REFERENCES "public"."profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interest" ADD CONSTRAINT "interest_to_profile_id_profile_id_fk" FOREIGN KEY ("to_profile_id") REFERENCES "public"."profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_conversation_id_conversation_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_sender_profile_id_profile_id_fk" FOREIGN KEY ("sender_profile_id") REFERENCES "public"."profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "conversation_pair_unique" ON "conversation" USING btree ("profile_a","profile_b");--> statement-breakpoint
CREATE INDEX "conversation_b_idx" ON "conversation" USING btree ("profile_b");--> statement-breakpoint
CREATE UNIQUE INDEX "interest_pair_unique" ON "interest" USING btree ("from_profile_id","to_profile_id");--> statement-breakpoint
CREATE INDEX "interest_to_idx" ON "interest" USING btree ("to_profile_id");--> statement-breakpoint
CREATE INDEX "message_conversation_idx" ON "message" USING btree ("conversation_id","created_at");