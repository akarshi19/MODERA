import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const createdAt = timestamp('created_at', { withTimezone: true })
  .notNull()
  .defaultNow();

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    displayName: text('display_name').notNull(),
    createdAt,
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex('users_email_lower_unique').on(sql`lower(${table.email})`),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // Only a hash is stored, so a leaked database cannot be used to log in.
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    userAgent: text('user_agent'),
    createdAt,
  },
  (table) => [index('sessions_user_id_index').on(table.userId)],
);

// Lookup table, filled by a seed migration. "slot" is where a garment is worn.
// The seeded rows (no user) are shared; a row with a user is that person's own
// category. Seeded ids are fixed; new ones are numbered from 1000.
export const categories = pgTable('categories', {
  id: smallint('id').primaryKey().generatedByDefaultAsIdentity({ startWith: 1000 }),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  slot: text('slot').notNull(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
});

// Colours a person adds to the built-in palette.
export const customColors = pgTable(
  'custom_colors',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    hex: text('hex').notNull(),
    createdAt,
  },
  (table) => [
    uniqueIndex('custom_colors_user_name_unique').on(table.userId, table.name),
  ],
);

// Colours, seasons and occasions are short lists always read with the item,
// so they are arrays here rather than separate tables.
const textList = (name: string) =>
  text(name)
    .array()
    .notNull()
    .default(sql`'{}'::text[]`);

export const wardrobeItems = pgTable(
  'wardrobe_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    categoryId: smallint('category_id')
      .notNull()
      .references(() => categories.id),
    name: text('name').notNull(),
    colors: textList('colors'),
    seasons: textList('seasons'),
    occasions: textList('occasions'),
    notes: text('notes'),
    formality: smallint('formality').notNull().default(3),
    warmth: smallint('warmth').notNull().default(3),
    availability: text('availability').notNull().default('available'),
    isFavorite: boolean('is_favorite').notNull().default(false),
    // Where it is worn: at home, or out of the house.
    wearContext: text('wear_context').notNull().default('outwear'),
    // How the owner feels about wearing it: love, neutral or avoid.
    wearPreference: text('wear_preference').notNull().default('neutral'),
    // For an avoided item, the only way they would wear it: inner, open, never.
    avoidStyle: text('avoid_style'),
    material: text('material'),
    // Size as the person knows it: M, 32, UK 8, 7.5.
    size: text('size'),
    // How long a dress or top is, so the 3D closet can hang it right. The column
    // kept its first name, from when only dresses had a length.
    garmentLength: text('dress_length'),
    // Name of the folder that holds this item's photo, if it has one.
    imageId: uuid('image_id'),
    // True when the photo has a transparent cut-out next to the original.
    imageProcessed: boolean('image_processed').notNull().default(false),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt,
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index('wardrobe_items_user_created_index').on(
      table.userId,
      table.createdAt,
    ),
    check('wardrobe_items_formality', sql`${table.formality} between 1 and 5`),
    check('wardrobe_items_warmth', sql`${table.warmth} between 1 and 5`),
    check(
      'wardrobe_items_availability',
      sql`${table.availability} in ('available', 'laundry', 'repair', 'stored')`,
    ),
  ],
);

// Extra pictures of an item, kept apart from its product photo (which lives in
// wardrobe_items.image_id): "wearing" is the owner wearing or using it, private
// and never drawn in the closet; "closet_display" is the one picture the owner
// chose to represent it in the 3D closet. image_id names a storage folder, and
// a display picture may point at the same folder as a wearing photo.
export const itemPhotos = pgTable(
  'item_photos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => wardrobeItems.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    imageId: uuid('image_id').notNull(),
    // True when the folder holds a transparent cut-out.
    processed: boolean('processed').notNull().default(false),
    note: text('note'),
    createdAt,
  },
  (table) => [
    index('item_photos_item_index').on(table.itemId),
    // At most one closet picture per item.
    uniqueIndex('item_photos_closet_display_unique')
      .on(table.itemId)
      .where(sql`${table.kind} = 'closet_display'`),
    check('item_photos_kind', sql`${table.kind} in ('wearing', 'closet_display')`),
  ],
);

// The primary key makes logging the same day twice harmless.
export const wearLogs = pgTable(
  'wear_logs',
  {
    itemId: uuid('item_id')
      .notNull()
      .references(() => wardrobeItems.id, { onDelete: 'cascade' }),
    wornOn: date('worn_on').notNull(),
    createdAt,
  },
  (table) => [primaryKey({ columns: [table.itemId, table.wornOn] })],
);

// A combination the user kept or rated. "signature" is the sorted item ids, so
// the same combination cannot be stored twice.
export const outfits = pgTable(
  'outfits',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    itemIds: uuid('item_ids').array().notNull(),
    signature: text('signature').notNull(),
    occasion: text('occasion'),
    reaction: smallint('reaction'),
    isSaved: boolean('is_saved').notNull().default(true),
    createdAt,
  },
  (table) => [
    uniqueIndex('outfits_user_signature_unique').on(
      table.userId,
      table.signature,
    ),
    check('outfits_reaction', sql`${table.reaction} in (-1, 1)`),
  ],
);

// One row per user, created the first time they save something. Everything here
// is described by the user; nothing is guessed from a photo.
export const profiles = pgTable('profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  heightIn: numeric('height_in', { precision: 4, scale: 1, mode: 'number' }),
  bodyShape: text('body_shape'),
  fitPreference: text('fit_preference'),
  skinTone: text('skin_tone'),
  undertone: text('undertone'),
  preferredStyles: textList('preferred_styles'),
  preferredColors: textList('preferred_colors'),
  avoidedColors: textList('avoided_colors'),
  budgetMin: integer('budget_min'),
  budgetMax: integer('budget_max'),
  lifestyleNotes: text('lifestyle_notes'),
  homeCity: text('home_city'),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

// How a person arranged their 3D closet: what each section shows, and in what
// order. One row per user.
export const closetSettings = pgTable('closet_settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  settings: jsonb('settings').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
