CREATE TABLE "profile" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"created_by" text NOT NULL,
	"subject_phone" text NOT NULL,
	"confirmed_at" timestamp,
	"status" text DEFAULT 'draft' NOT NULL,
	"display_name" text NOT NULL,
	"gender" text NOT NULL,
	"birth_date" date NOT NULL,
	"city" text NOT NULL,
	"abroad_country" text,
	"religion" text NOT NULL,
	"mother_tongue" text NOT NULL,
	"marital_status" text NOT NULL,
	"education" text,
	"profession" text,
	"height_cm" integer,
	"about" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profile_prompt" (
	"profile_id" text NOT NULL,
	"prompt" text NOT NULL,
	"answer" text NOT NULL,
	CONSTRAINT "profile_prompt_profile_id_prompt_pk" PRIMARY KEY("profile_id","prompt")
);
--> statement-breakpoint
ALTER TABLE "profile" ADD CONSTRAINT "profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile" ADD CONSTRAINT "profile_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_prompt" ADD CONSTRAINT "profile_prompt_profile_id_profile_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "profile_user_unique" ON "profile" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "profile_subject_phone_unique" ON "profile" USING btree ("subject_phone");--> statement-breakpoint
CREATE INDEX "profile_created_by_idx" ON "profile" USING btree ("created_by");