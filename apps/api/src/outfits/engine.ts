// The outfit engine: plain functions with no database or HTTP, so the same
// input always gives the same output and every rule can be unit tested.

export interface Garment {
  id: string;
  name: string;
  slot: string;
  category: string;
  colors: string[];
  seasons: string[];
  occasions: string[];
  formality: number;
  warmth: number;
  isFavorite: boolean;
  lastWornOn: string | null;
  hasImage?: boolean;
}

export interface Rating {
  itemIds: string[];
  reaction: number;
}

export interface Request {
  occasion: string;
  season?: string;
  today: string;
  limit: number;
  preferredColors?: string[];
  avoidedColors?: string[];
}

const WEIGHTS = {
  color: 0.3,
  formality: 0.25,
  weather: 0.15,
  preference: 0.1,
  feedback: 0.15,
  freshness: 0.05,
};
type Scores = Record<keyof typeof WEIGHTS, number>;

const OCCASION_FORMALITY: Record<string, number> = {
  office: 3,
  casual: 2,
  college: 2,
  party: 4,
  wedding: 5,
  date: 4,
  travel: 2,
  formal: 5,
  festival: 4,
};
const SEASON_WARMTH: Record<string, number> = {
  summer: 1,
  monsoon: 2,
  spring: 2,
  autumn: 3,
  winter: 4,
};
const NEUTRALS = new Set([
  'black',
  'white',
  'grey',
  'beige',
  'brown',
  'navy',
  'gold',
  'silver',
]);
// Pairs of strong colours that sit well together.
const HARMONIES = new Set(
  [
    'blue+green',
    'blue+purple',
    'pink+purple',
    'pink+red',
    'red+maroon',
    'maroon+pink',
    'orange+yellow',
    'orange+red',
    'blue+orange',
    'yellow+purple',
    'green+maroon',
    'green+pink',
    'green+yellow',
  ].map((pair) => pair.split('+').sort().join('+')),
);
const MAX_PER_SLOT = 40;
const MAX_USES_PER_ITEM = 2;

const average = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

export const signatureOf = (itemIds: string[]) => [...itemIds].sort().join(',');

export function colorScore(garments: Garment[]): number {
  const strong = [
    ...new Set(
      garments.flatMap((g) => g.colors).filter((c) => !NEUTRALS.has(c)),
    ),
  ].sort();
  if (strong.length === 0) return 0.85;
  if (strong.length === 1) return 1;
  if (strong.length === 2) {
    return HARMONIES.has(strong.join('+')) ? 0.75 : 0.35;
  }
  return 0.2;
}

function formalityScore(garments: Garment[], occasion: string): number {
  const target = OCCASION_FORMALITY[occasion] ?? 3;
  const closeness = average(
    garments.map((g) => 1 - Math.abs(g.formality - target) / 4),
  );
  const tagged = average(
    garments.map((g) => (g.occasions.includes(occasion) ? 1 : 0)),
  );
  return 0.7 * closeness + 0.3 * tagged;
}

function weatherScore(garments: Garment[], season?: string): number {
  if (!season) return 0.5;
  const target = SEASON_WARMTH[season] ?? 2;
  return average(garments.map((g) => 1 - Math.abs(g.warmth - target) / 4));
}

// How much the user has liked this pair of items before, from -1 to 1.
// The +2 stops a single dislike from burying an item.
function pairAffinities(ratings: Rating[]) {
  const tally = new Map<string, { sum: number; total: number }>();
  for (const { itemIds, reaction } of ratings) {
    for (const pair of pairsOf(itemIds)) {
      const entry = tally.get(pair) ?? { sum: 0, total: 0 };
      entry.sum += reaction;
      entry.total += 1;
      tally.set(pair, entry);
    }
  }
  return (pair: string) => {
    const entry = tally.get(pair);
    return entry ? entry.sum / (entry.total + 2) : 0;
  };
}

function pairsOf(ids: string[]): string[] {
  const sorted = [...ids].sort();
  return sorted.flatMap((a, i) => sorted.slice(i + 1).map((b) => `${a},${b}`));
}

function freshness(garment: Garment, today: string): number {
  if (!garment.lastWornOn) return 1;
  const days =
    (Date.parse(today) - Date.parse(garment.lastWornOn)) / 86_400_000;
  return Math.min(Math.max(days, 0) / 30, 1);
}

// A nudge from the user's own choices; it never removes an item.
function preference(garment: Garment, request: Request): number {
  const has = (colors?: string[]) =>
    garment.colors.some((color) => colors?.includes(color));
  let value = garment.isFavorite ? 1 : 0.5;
  if (has(request.preferredColors)) value += 0.25;
  if (has(request.avoidedColors)) value -= 0.5;
  return Math.min(Math.max(value, 0), 1);
}

function score(
  garments: Garment[],
  request: Request,
  affinity: (pair: string) => number,
) {
  const pairs = pairsOf(garments.map((g) => g.id));
  const parts: Scores = {
    color: colorScore(garments),
    formality: formalityScore(garments, request.occasion),
    weather: weatherScore(garments, request.season),
    preference: average(garments.map((g) => preference(g, request))),
    feedback: pairs.length ? (average(pairs.map(affinity)) + 1) / 2 : 0.5,
    freshness: average(garments.map((g) => freshness(g, request.today))),
  };
  const total = (Object.keys(WEIGHTS) as (keyof Scores)[]).reduce(
    (sum, key) => sum + WEIGHTS[key] * parts[key],
    0,
  );
  return { total, parts };
}

function reasonsFor(garments: Garment[], parts: Scores, request: Request) {
  const reasons: string[] = [];
  if (parts.color >= 0.85) reasons.push('The colours go well together');
  if (parts.formality >= 0.7) reasons.push(`Suits a ${request.occasion} look`);
  if (request.season && parts.weather >= 0.75) {
    reasons.push(`Comfortable for ${request.season}`);
  }
  if (parts.feedback > 0.5) reasons.push('Similar to outfits you liked');
  if (parts.freshness >= 0.9) reasons.push('Not worn recently');
  const favorite = garments.find((g) => g.isFavorite);
  if (favorite) reasons.push(`Includes your favourite ${favorite.name}`);
  return reasons;
}

// A dupatta only makes sense with some garments.
function fits(extra: Garment, core: Garment[]): boolean {
  if (extra.category !== 'dupatta') return true;
  return core.some((g) =>
    ['kurta', 'anarkali', 'lehenga'].includes(g.category),
  );
}

export function generateOutfits(
  wardrobe: Garment[],
  ratings: Rating[],
  request: Request,
) {
  const warnings: string[] = [];
  const affinity = pairAffinities(ratings);
  const disliked = new Set(
    ratings.filter((r) => r.reaction < 0).map((r) => signatureOf(r.itemIds)),
  );
  const inSeason = wardrobe.filter(
    (g) =>
      !request.season ||
      g.seasons.length === 0 ||
      g.seasons.includes(request.season),
  );
  // Keep only the most suitable items per slot, to bound the combinations.
  const slot = (name: string) =>
    inSeason
      .filter((g) => g.slot === name)
      .map((g) => ({ g, rank: score([g], request, affinity).total }))
      .sort((a, b) => b.rank - a.rank || a.g.id.localeCompare(b.g.id))
      .slice(0, MAX_PER_SLOT)
      .map(({ g }) => g);

  const bottoms = slot('bottom');
  const cores: Garment[][] = [
    ...slot('top').flatMap((top) => bottoms.map((bottom) => [top, bottom])),
    ...slot('one_piece').map((piece) => [piece]),
  ];
  if (cores.length === 0) {
    warnings.push('Add a top and a bottom, or a one-piece such as a dress');
    return { outfits: [], warnings };
  }
  const footwear = slot('footwear');
  if (footwear.length === 0) warnings.push('No footwear is available');

  const ranked = cores
    .flatMap((core) =>
      footwear.length ? footwear.map((shoe) => [...core, shoe]) : [core],
    )
    .map((garments) => ({ garments, ...score(garments, request, affinity) }))
    .sort(
      (a, b) =>
        b.total - a.total ||
        signatureOf(a.garments.map((g) => g.id)).localeCompare(
          signatureOf(b.garments.map((g) => g.id)),
        ),
    );

  const uses = new Map<string, number>();
  const extraSlots = ['bag', 'jewellery', 'accessory'];
  if (request.season === 'winter' || request.season === 'autumn') {
    extraSlots.unshift('outerwear');
  }
  const extras = extraSlots.map(slot);
  const outfits = [];
  for (const candidate of ranked) {
    if (outfits.length === request.limit) break;
    // Shoes may repeat: many people own only one or two pairs.
    const core = candidate.garments.filter((g) => g.slot !== 'footwear');
    if (core.some((g) => (uses.get(g.id) ?? 0) >= MAX_USES_PER_ITEM)) continue;

    const garments = [...candidate.garments];
    for (const options of extras) {
      const best = options
        .filter((extra) => fits(extra, garments))
        .map((extra) => ({
          extra,
          color: colorScore([...garments, extra]),
          rank: score([...garments, extra], request, affinity).total,
        }))
        .filter((option) => option.color >= 0.75)
        .sort((a, b) => b.rank - a.rank)[0];
      if (best) garments.push(best.extra);
    }
    const ids = garments.map((g) => g.id);
    if (disliked.has(signatureOf(ids))) continue;

    core.forEach((g) => uses.set(g.id, (uses.get(g.id) ?? 0) + 1));
    const { total, parts } = score(garments, request, affinity);
    outfits.push({
      items: garments.map((g) => ({
        itemId: g.id,
        name: g.name,
        slot: g.slot,
        hasImage: g.hasImage ?? false,
      })),
      score: Math.round(total * 100) / 100,
      reasons: reasonsFor(garments, parts, request),
    });
  }
  return { outfits, warnings };
}
