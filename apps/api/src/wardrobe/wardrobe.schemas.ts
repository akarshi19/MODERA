import { z } from 'zod';
import { CAPTURE_CATEGORIES } from './image-prompt.service.js';

export const COLORS = [
  'black',
  'white',
  'grey',
  'beige',
  'brown',
  'navy',
  'blue',
  'green',
  'yellow',
  'orange',
  'red',
  'maroon',
  'pink',
  'purple',
  'gold',
  'silver',
] as const;
export const SEASONS = [
  'summer',
  'monsoon',
  'autumn',
  'winter',
  'spring',
] as const;
export const OCCASIONS = [
  'office',
  'casual',
  'college',
  'party',
  'wedding',
  'date',
  'travel',
  'formal',
  'festival',
] as const;
export const SLOTS = [
  'top',
  'bottom',
  'outerwear',
  'one_piece',
  'footwear',
  'bag',
  'jewellery',
  'accessory',
] as const;
export const WEAR_CONTEXTS = ['homewear', 'outwear'] as const;
export const WEAR_PREFERENCES = ['love', 'neutral', 'avoid'] as const;
// How an avoided garment would still be worn: under something, open, or never.
export const AVOID_STYLES = ['inner', 'open', 'never'] as const;
export const AVAILABILITY = [
  'available',
  'laundry',
  'repair',
  'stored',
] as const;

const colorName = z.string().trim().toLowerCase().min(1).max(24);
const list = <T extends z.ZodType>(item: T, max: number) =>
  z
    .array(item)
    .max(max)
    .transform((values) => [...new Set(values)]);
const optionalText = (max: number) =>
  z.string().trim().max(max).nullable().optional();
const level = z.number().int().min(1).max(5).optional();

// No defaults here: the database supplies them, and an update must only
// change the fields that were actually sent.
export const GARMENT_LENGTHS = [
  // Tops and outerwear.
  'short',
  'medium',
  'long',
  'extra_long',
  // Dresses and sarees.
  'mini',
  'above_knee',
  'knee',
  'below_knee',
  'midi',
  'maxi',
  'floor',
] as const;

const itemFields = {
  name: z.string().trim().min(1).max(120),
  categoryId: z.number().int().positive(),
  // Palette colours or the person's own; the service checks which.
  colors: list(colorName, 3).optional(),
  seasons: list(z.enum(SEASONS), SEASONS.length).optional(),
  occasions: list(z.enum(OCCASIONS), OCCASIONS.length).optional(),
  // Size as the person knows it: M, 32, UK 8, 7.5.
  size: optionalText(20),
  // How long a dress or top is. Cleared with null.
  garmentLength: z.enum(GARMENT_LENGTHS).nullable().optional(),
  notes: optionalText(1000),
  formality: level,
  warmth: level,
  availability: z.enum(AVAILABILITY).optional(),
  isFavorite: z.boolean().optional(),
  wearContext: z.enum(WEAR_CONTEXTS).optional(),
  wearPreference: z.enum(WEAR_PREFERENCES).optional(),
  avoidStyle: z.enum(AVOID_STYLES).nullable().optional(),
  material: optionalText(40),
};

// An avoided garment needs to say how it would be worn.
const needsStyle = (body: {
  wearPreference?: string;
  avoidStyle?: string | null;
}) => body.wearPreference !== 'avoid' || !!body.avoidStyle;
const STYLE_MESSAGE = {
  message: 'Say how you would wear an item you avoid',
  path: ['avoidStyle'],
};

export const createItemSchema = z
  .strictObject(itemFields)
  .refine(needsStyle, STYLE_MESSAGE);

export const updateItemSchema = z
  .strictObject(itemFields)
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field')
  .refine(needsStyle, STYLE_MESSAGE);

export const listItemsSchema = z.strictObject({
  q: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  slot: z.string().max(20).optional(),
  color: colorName.optional(),
  season: z.enum(SEASONS).optional(),
  occasion: z.enum(OCCASIONS).optional(),
  material: z.string().trim().max(40).optional(),
  availability: z.enum(AVAILABILITY).optional(),
  favorite: z.stringbool().optional(),
  deleted: z.stringbool().optional(),
  sort: z.enum(['newest', 'name', 'lastWorn', 'wearCount']).default('newest'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(24),
});

export const createCategorySchema = z.strictObject({
  name: z.string().trim().min(1).max(40),
  slot: z.enum(SLOTS),
});
export const createColorSchema = z.strictObject({
  name: colorName,
  hex: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour such as #a1b2c3'),
});
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type CreateColorInput = z.infer<typeof createColorSchema>;

export const dateSchema = z.iso.date();
export const imageSizeSchema = z
  .enum(['display', 'thumbnail', 'processed', 'original'])
  .default('display');

export const enhancePromptSchema = z.strictObject({
  category: z.enum(CAPTURE_CATEGORIES),
  subcategory: z.string().trim().max(40).optional(),
  note: z.string().trim().max(200).optional(),
});

export const photoNoteSchema = z.string().trim().max(200).optional();
export const MAX_WEARING_PHOTOS = 8;

export type EnhancePromptQuery = z.infer<typeof enhancePromptSchema>;
export type CreateItemInput = z.infer<typeof createItemSchema>;
export type UpdateItemInput = z.infer<typeof updateItemSchema>;
export type ListItemsQuery = z.infer<typeof listItemsSchema>;
