CREATE TABLE "categories" (
	"id" smallint PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"slot" text NOT NULL,
	CONSTRAINT "categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "wardrobe_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"category_id" smallint NOT NULL,
	"name" text NOT NULL,
	"colors" text[] DEFAULT '{}'::text[] NOT NULL,
	"seasons" text[] DEFAULT '{}'::text[] NOT NULL,
	"occasions" text[] DEFAULT '{}'::text[] NOT NULL,
	"pattern" text,
	"brand" text,
	"notes" text,
	"formality" smallint DEFAULT 3 NOT NULL,
	"warmth" smallint DEFAULT 3 NOT NULL,
	"availability" text DEFAULT 'available' NOT NULL,
	"purchase_price" numeric(10, 2),
	"is_favorite" boolean DEFAULT false NOT NULL,
	"image_id" uuid,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wardrobe_items_formality" CHECK ("wardrobe_items"."formality" between 1 and 5),
	CONSTRAINT "wardrobe_items_warmth" CHECK ("wardrobe_items"."warmth" between 1 and 5),
	CONSTRAINT "wardrobe_items_availability" CHECK ("wardrobe_items"."availability" in ('available', 'laundry', 'repair', 'stored'))
);
--> statement-breakpoint
CREATE TABLE "wear_logs" (
	"item_id" uuid NOT NULL,
	"worn_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wear_logs_item_id_worn_on_pk" PRIMARY KEY("item_id","worn_on")
);
--> statement-breakpoint
ALTER TABLE "wardrobe_items" ADD CONSTRAINT "wardrobe_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wardrobe_items" ADD CONSTRAINT "wardrobe_items_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wear_logs" ADD CONSTRAINT "wear_logs_item_id_wardrobe_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."wardrobe_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wardrobe_items_user_created_index" ON "wardrobe_items" USING btree ("user_id","created_at");