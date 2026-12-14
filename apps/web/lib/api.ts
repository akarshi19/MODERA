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

export interface Category {
  id: number;
  name: string;
  slot: string;
}

export interface Item {
  id: string;
  name: string;
  category: Category;
  colors: string[];
  seasons: string[];
  occasions: string[];
  pattern: string | null;
  brand: string | null;
  notes: string | null;
  formality: number;
  warmth: number;
  availability: string;
  purchasePrice: string | null;
  isFavorite: boolean;
  hasImage: boolean;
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

export const imageUrl = (id: string, size = 'thumbnail', version = '') =>
  `/api/v1/wardrobe/items/${id}/image?size=${size}&v=${version}`;
