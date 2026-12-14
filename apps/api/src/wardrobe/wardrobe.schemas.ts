import { z } from 'zod';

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
export const AVAILABILITY = [
  'available',
  'laundry',
  'repair',
  'stored',
] as const;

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
const itemFields = {
  name: z.string().trim().min(1).max(120),
  categoryId: z.number().int().positive(),
  colors: list(z.enum(COLORS), 3).optional(),
  seasons: list(z.enum(SEASONS), SEASONS.length).optional(),
  occasions: list(z.enum(OCCASIONS), OCCASIONS.length).optional(),
  pattern: optionalText(60),
  brand: optionalText(80),
  notes: optionalText(1000),
  formality: level,
  warmth: level,
  availability: z.enum(AVAILABILITY).optional(),
  purchasePrice: z
    .string()
    .regex(/^\d{1,8}(\.\d{1,2})?$/, 'Use a price such as 1499.00')
    .nullable()
    .optional(),
  isFavorite: z.boolean().optional(),
};

export const createItemSchema = z.strictObject(itemFields);

export const updateItemSchema = z
  .strictObject(itemFields)
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field');

export const listItemsSchema = z.strictObject({
  q: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  slot: z.string().max(20).optional(),
  color: z.enum(COLORS).optional(),
  season: z.enum(SEASONS).optional(),
  occasion: z.enum(OCCASIONS).optional(),
  availability: z.enum(AVAILABILITY).optional(),
  favorite: z.stringbool().optional(),
  deleted: z.stringbool().optional(),
  sort: z.enum(['newest', 'name', 'lastWorn', 'wearCount']).default('newest'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(24),
});

export const dateSchema = z.iso.date();
export const imageSizeSchema = z
  .enum(['display', 'thumbnail'])
  .default('display');

export type CreateItemInput = z.infer<typeof createItemSchema>;
export type UpdateItemInput = z.infer<typeof updateItemSchema>;
export type ListItemsQuery = z.infer<typeof listItemsSchema>;
