CREATE TABLE "profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"height_cm" numeric(5, 1),
	"body_shape" text,
	"fit_preference" text,
	"skin_tone" text,
	"undertone" text,
	"preferred_styles" text[] DEFAULT '{}'::text[] NOT NULL,
	"preferred_colors" text[] DEFAULT '{}'::text[] NOT NULL,
	"avoided_colors" text[] DEFAULT '{}'::text[] NOT NULL,
	"budget_min" integer,
	"budget_max" integer,
	"lifestyle_notes" text,
	"home_city" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;