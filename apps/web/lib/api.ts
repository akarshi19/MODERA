// One place for talking to the API. These lists mirror the API's validation
// schemas; they belong in packages/shared once that package is set up.
export const COLORS: Record<string, string> = {
  black: '#1c1a19',
  white: '#f7f5f0',
  grey: '#8d8a86',
  beige: '#d9c6a8',
  brown: '#6f4a32',
  navy: '#1f2a4d',
  blue: '#4d7fb8',
  green: '#4f7a4c',
  yellow: '#e2bd45',
  orange: '#d9772f',
  red: '#b9312f',
  maroon: '#6d1a36',
  pink: '#d97a9a',
  purple: '#74508f',
  gold: '#b8923f',
  silver: '#b9bcc0',
};
export const SEASONS = ['summer', 'monsoon', 'autumn', 'winter', 'spring'];
export const OCCASIONS = [
  'casual',
  'office',
  'college',
  'party',
  'date',
  'travel',
  'festival',
  'wedding',
  'formal',
];
export const AVAILABILITY = ['available', 'laundry', 'repair', 'stored'];

export const SLOTS: Record<string, string> = {
  top: 'Top',
  bottom: 'Bottom',
  outerwear: 'Jacket or coat',
  one_piece: 'Dress or one-piece',
  footwear: 'Footwear',
  bag: 'Bag',
  jewellery: 'Jewellery',
  accessory: 'Accessory',
};
// The lengths offered for each kind of garment, by where it is worn. The 3D
// closet hangs the item to the chosen length.
// What each length is called, with where it ends on the body.
export const LENGTH_LABELS: Record<GarmentLength, string> = {
  short: 'Short (crop)',
  medium: 'Medium (waist)',
  long: 'Long (below waist)',
  extra_long: 'Long long (knee or below)',
  mini: 'Mini',
  above_knee: 'Above knee',
  knee: 'Till knee',
  below_knee: 'Below knee',
  midi: 'Midi',
  maxi: 'Maxi',
  floor: 'Floor',
};

export const GARMENT_LENGTHS: Record<string, readonly GarmentLength[]> = {
  top: ['short', 'medium', 'long', 'extra_long'],
  outerwear: ['short', 'medium', 'long', 'extra_long'],
  one_piece: ['mini', 'above_knee', 'knee', 'below_knee', 'midi', 'maxi', 'floor'],
};
export type GarmentLength = 'short' | 'medium' | 'long' | 'extra_long' | 'mini' | 'above_knee' | 'knee' | 'below_knee' | 'midi' | 'maxi' | 'floor';

// Common sizes offered as suggestions; any text is accepted.
export const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '28', '30', '32', '34', '36', '38', '40', 'Free size'];

export const MATERIALS = [
  'cotton',
  'linen',
  'silk',
  'wool',
  'denim',
  'leather',
  'polyester',
  'rayon',
  'knit',
  'velvet',
  'satin',
  'chiffon',
  'synthetic blend',
];

export interface Category {
  id: number;
  name: string;
  slug?: string;
  slot: string;
  // True for a category the person added themselves.
  custom?: boolean;
}

export interface CustomColor {
  id: string;
  name: string;
  hex: string;
}

export interface Item {
  id: string;
  name: string;
  category: Category;
  colors: string[];
  seasons: string[];
  occasions: string[];
  size: string | null;
  garmentLength: GarmentLength | null;
  notes: string | null;
  formality: number;
  warmth: number;
  availability: string;
  isFavorite: boolean;
  wearContext: 'homewear' | 'outwear';
  wearPreference: 'love' | 'neutral' | 'avoid';
  avoidStyle: 'inner' | 'open' | 'never' | null;
  material: string | null;
  hasImage: boolean;
  imageProcessed: boolean;
  wearCount: number;
  lastWornOn: string | null;
  updatedAt: string;
}

export interface ItemPage {
  data: Item[];
  page: number;
  pageSize: number;
  total: number;
}

export interface Taste {
  rated: number;
  likedColors: string[];
  dislikedColors: string[];
  likedCategories: string[];
  dislikedCategories: string[];
}

export interface StylistRating {
  score: number;
  verdict: string;
  strengths: string[];
  tips: string[];
}

export interface OutfitItem {
  itemId: string;
  name: string;
  slot: string;
  hasImage: boolean;
}

export interface User {
  id: string;
  email: string;
  displayName: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  { method = 'GET', body }: { method?: string; body?: unknown } = {},
): Promise<T> {
  const isForm = body instanceof FormData;
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers:
      body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
    body: isForm ? body : body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}));
    const fields = problem.errors
      ?.map((e: { field: string; message: string }) =>
        e.field ? `${e.field}: ${e.message}` : e.message,
      )
      .join(', ');
    throw new ApiError(
      response.status,
      fields || problem.detail || 'Something went wrong. Is the API running?',
    );
  }
  return (response.status === 204 ? undefined : response.json()) as T;
}

export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong';

// A picture of an item besides its product photo: a wearing photo, or the one
// chosen to stand for it in the 3D closet.
export interface ItemPhoto {
  id: string;
  kind: 'wearing' | 'closet_display';
  processed: boolean;
  note: string | null;
  createdAt: string;
}

export const photoUrl = (itemId: string, photoId: string, size = 'thumbnail') =>
  `/api/v1/wardrobe/items/${itemId}/photos/${photoId}?size=${size}`;

export const imageUrl = (id: string, size = 'thumbnail', version = '') =>
  `/api/v1/wardrobe/items/${id}/image?size=${size}&v=${version}`;
