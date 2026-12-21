import { COLORS } from './api';

// Decides where each item goes in the closet. Pure functions with no 3D code,
// so the rules can be tested without a browser. Positions are computed from the
// item's slot and order; nothing about the room is stored in the database.
//
// Coordinates: x is right, y is up, z is towards the viewer. 1 unit = 1 metre.

export interface ClosetItem {
  id: string;
  name: string;
  slot: string;
  category: string;
  color: string | null;
  // For a colour the person added; the built-in palette needs none.
  colorHex?: string | null;
  availability: string;
  isFavorite?: boolean;
  material?: string | null;
  occasions?: string[] | null;
  hasImage: boolean;
  // The picture the owner chose for the closet, instead of the product photo.
  displayPhotoId?: string | null;
  // For a dress or top: how long it is.
  garmentLength?: string | null;
  version: string;
}

// The room and its furniture. Both the placements below and the 3D scene read
// these numbers, so garments always line up with the rails and shelves.
export const ROOM = {
  halfWidth: 2.8,
  halfDepth: 1.9,
  height: 2.9,
  unitDepth: 0.6, // how deep the wardrobes are
  cabinetTop: 2.45,
  sideX: 2.5, // centre line of the wardrobes along the left and right walls
  sideRailY: 1.95,
  lowerRailY: 1.02, // the second rail on the left wall, for bottoms
  railFrom: -1.65, // the side rails run from here to railTo along z
  railTo: 1.6,
  backZ: -1.6, // centre line of the wardrobe along the back wall
  longRailY: 2.1,
  islandZ: 0.8, // the island in the middle of the room
  islandTop: 0.8, // height of the display tray inside its top
  // x of the dividers of the back wardrobe: tall cupboard, long hang, niche
  // with drawers, shelves, shoe shelves.
  columns: [-2.2, -1.65, -0.6, 0.6, 1.65, 2.2],
};

export type ZoneId =
  | 'left'
  | 'sets'
  | 'long'
  | 'drawers'
  | 'display'
  | 'bags'
  | 'bottoms'
  | 'right'
  | 'shoes';

export const ZONES: Record<
  ZoneId,
  // An item goes to the first zone whose categories name it, otherwise to the
  // zone that holds its slot.
  { label: string; slots: string[]; capacity: number; categories?: string[] }
> = {
  // The left wall is a two-floor wardrobe: tops above, bottoms below.
  left: { label: 'Tops', slots: ['top'], capacity: 12 },
  bottoms: { label: 'Jeans & bottoms', slots: ['bottom'], capacity: 12 },
  sets: { label: 'Kurtas', slots: [], categories: ['kurta'], capacity: 5 },
  long: { label: 'Dresses & sarees', slots: ['one_piece'], capacity: 8 },
  drawers: {
    label: 'Jewellery & accessories',
    slots: ['jewellery', 'accessory'],
    capacity: 45, // five drawers of nine
  },
  display: {
    label: 'Watches, belts & ties',
    slots: ['accessory'],
    categories: ['watch', 'belt', 'tie'],
    capacity: 36, // two drawers of eighteen
  },
  bags: { label: 'Bags', slots: ['bag'], capacity: 9 },
  right: { label: 'Jackets & coats', slots: ['outerwear'], capacity: 12 },
  shoes: { label: 'Shoes', slots: ['footwear'], capacity: 6 },
};

export interface Placement {
  item: ClosetItem;
  zone: ZoneId;
  kind: 'hanger' | 'standing' | 'drawer' | 'display';
  position: [number, number, number];
  rotationY: number;
  size: [number, number];
  // Which drawer holds it, for items that are only visible when it is open.
  drawer?: number;
}

// Garments on the side rails are turned towards the open front to be seen.
const SIDE_TURN = Math.PI / 2 - 0.7;
// Listed top first, so the first items go into the top drawer.
export const DRAWER_HEIGHTS = [0.6, 0.37, 0.14];
// The two drawers in the island: watches in the first, belts and ties in the second.
export const ISLAND_DRAWERS = [0.65, 0.34];

// Every drawer, by number: how high it is, how wide and deep, and its equal
// compartments. 0-2 are under the niche, 3 and 4 under the kurta rail, 5 and 6
// in the island.
const niche = ROOM.columns[3]! - ROOM.columns[2]! - 0.04;
const underRail = ROOM.columns[2]! - ROOM.columns[1]! - 0.04;
const back = (y: number, width: number) => ({ y, width, depth: ROOM.unitDepth, cols: 3, rows: 3 });
const islandTray = (y: number) => ({ y, width: 1.6, depth: 0.7, cols: 6, rows: 3 });
export const DRAWERS = [
  ...DRAWER_HEIGHTS.map((y) => back(y, niche)),
  back(0.4, underRail),
  back(0.14, underRail),
  ...ISLAND_DRAWERS.map(islandTray),
];

// The compartments of a drawer, measured from its middle: the size of one, and
// where the dividers between them stand. The scene draws the boards from this.
export function compartments({ width, depth, cols, rows }: (typeof DRAWERS)[number]) {
  const inner = { width: width - 0.08, depth: depth - 0.14 };
  const cell = { width: inner.width / cols, depth: inner.depth / rows };
  const centre = (i: number, size: number, total: number) => -total / 2 + size * (i + 0.5);
  return {
    inner,
    cell,
    // Compartments are numbered along the back row first.
    at: (i: number): [number, number] => [
      centre(i % cols, cell.width, inner.width),
      centre(Math.floor(i / cols), cell.depth, inner.depth),
    ],
    acrossX: Array.from({ length: cols - 1 }, (_, i) => -inner.width / 2 + cell.width * (i + 1)),
    acrossZ: Array.from({ length: rows - 1 }, (_, i) => -inner.depth / 2 + cell.depth * (i + 1)),
  };
}

// The place of one item: the given compartment of the given drawer.
function inDrawer(drawer: number, index: number) {
  const box = DRAWERS[drawer]!;
  const { cell, at } = compartments(box);
  const [x, z] = at(index);
  return {
    kind: 'drawer' as const,
    drawer,
    position: [x, box.y, z] as [number, number, number],
    rotationY: 0,
    size: [cell.width * 0.86, cell.depth * 0.9] as [number, number],
  };
}
export const BAG_SHELVES = [0.95, 1.3, 1.65];
export const SHOE_SHELVES = [0.12, 0.45, 0.78, 1.11, 1.44, 1.77];
// Shoes fill the shelves from eye level outwards, not from the floor up.
const SHOE_FILL = [1.11, 0.78, 1.44, 0.45, 1.77, 0.12];

const spread = (index: number, count: number, from: number, to: number) =>
  from + ((index + 0.5) / count) * (to - from);

// How tall a dress hangs on the long rail, by its length.
const DRESS_HEIGHT: Record<string, number> = {
  mini: 0.62,
  above_knee: 0.73,
  knee: 0.85,
  below_knee: 0.97,
  midi: 1.12,
  maxi: 1.35,
  floor: 1.6,
};

// How much a top or coat grows or shrinks: [width, height]. The width changes
// too, or a squarish photo would look the same at every length.
const TOP_SCALE: Record<string, [number, number]> = {
  short: [0.84, 0.76],
  medium: [1, 1],
  long: [1.2, 1.35],
  // Trench coats and the like, down to the knee or past it.
  extra_long: [1.32, 1.85],
};

// The box a hanging item is drawn in, from the length the owner chose.
export function hangerSize(item: ClosetItem, base: [number, number]): [number, number] {
  const length = item.garmentLength ?? '';
  const scale = TOP_SCALE[length];
  if (scale) return [base[0] * scale[0], base[1] * scale[1]];
  const height = DRESS_HEIGHT[length];
  if (!height) return base;
  return [Math.min(0.5, 0.18 + 0.2 * height), height];
}

// How big a photo is drawn inside its box; ratio is width over height. It is
// not stretched, except a garment with a chosen length: that always hangs to
// exactly that length, so a wide photo is narrowed to fit.
export function fitPhoto(
  [width, height]: [number, number],
  ratio: number,
  toLength: boolean,
): [number, number] {
  if (toLength) return [Math.min(width, height * ratio), height];
  return ratio > width / height ? [width, width / ratio] : [height * ratio, height];
}

// Above the lower rail a long top stops short of the hangers under it.
const roomFor = (zone: ZoneId, [width, height]: [number, number]): [number, number] => [
  width,
  zone === 'left' ? Math.min(height, ROOM.sideRailY - ROOM.lowerRailY - 0.08) : height,
];

function place(zone: ZoneId, index: number): Omit<Placement, 'item' | 'zone'> {
  const { columns, backZ } = ROOM;
  switch (zone) {
    case 'left':
    case 'bottoms':
    case 'right': {
      const side = zone === 'right' ? 1 : -1;
      return {
        kind: 'hanger',
        position: [
          side * ROOM.sideX,
          (zone === 'bottoms' ? ROOM.lowerRailY : ROOM.sideRailY) - 0.01,
          spread(index, 12, ROOM.railFrom + 0.05, ROOM.railTo - 0.05),
        ],
        rotationY: -side * SIDE_TURN,
        size: [0.38, zone === 'left' ? 0.58 : 0.7],
      };
    }
    // Kurtas above the drawers; dresses alone in the full-height section.
    case 'sets':
    case 'long': {
      const column = zone === 'sets' ? 1 : 3;
      return {
        kind: 'hanger',
        position: [
          spread(index, ZONES[zone].capacity, columns[column] + 0.1, columns[column + 1]! - 0.1),
          ROOM.longRailY - 0.01,
          backZ + index * 0.02,
        ],
        rotationY: 0.45,
        size: [0.34, zone === 'sets' ? 0.7 : 1.1],
      };
    }
    case 'bags':
      return {
        kind: 'standing',
        position: [
          spread(index % 3, 3, columns[2] + 0.08, columns[3] - 0.08),
          BAG_SHELVES[Math.floor(index / 3)] + 0.015,
          backZ + 0.15,
        ],
        rotationY: 0,
        size: [0.24, 0.28],
      };
    case 'shoes':
      return {
        kind: 'standing',
        position: [
          // One pair to a shelf.
          (columns[4] + columns[5]) / 2,
          SHOE_FILL[index]! + 0.015, // the top of the shelf
          backZ + 0.17, // well forward, where the shelf under it can be seen
        ],
        rotationY: 0,
        size: [0.42, 0.28],
      };
    // The island's two drawers, then the wardrobe's five.
    case 'display':
      return inDrawer(5 + Math.floor(index / 18), index % 18);
    case 'drawers':
      return inDrawer(Math.floor(index / 9), index % 9);
  }
}

export const zoneOf = (item: Pick<ClosetItem, 'category' | 'slot'>) =>
  (Object.keys(ZONES) as ZoneId[]).find((id) =>
    ZONES[id].categories?.includes(item.category),
  ) ??
  (Object.keys(ZONES) as ZoneId[]).find((id) =>
    ZONES[id].slots.includes(item.slot),
  );

// For each zone, the categories to show. A zone with none chosen shows all.
export type Filters = Partial<Record<ZoneId, string[]>>;

// Which zone a point in the room belongs to, for a right-click on the wardrobe,
// a shelf or the island. Undefined for the floor, walls and anything else.
export function zoneAtPoint(x: number, y: number, z: number): ZoneId | undefined {
  const { columns, backZ, sideX, islandZ, islandTop, unitDepth } = ROOM;
  if (Math.abs(x) < 0.95 && Math.abs(z - islandZ) < 0.4 && y < islandTop + 0.1) {
    return 'display';
  }
  const backFront = backZ + unitDepth / 2;
  if (z < backFront + 0.05) {
    if (z > backZ - unitDepth / 2 - 0.05) {
      if (x < columns[1]) return 'left';
      if (x < columns[2]) return y < 0.8 ? 'drawers' : 'sets';
      if (x < columns[3]) return y < 0.8 ? 'drawers' : 'bags';
      if (x < columns[4]) return 'long';
      return 'shoes';
    }
    return undefined;
  }
  if (Math.abs(x) > sideX - unitDepth / 2 - 0.05 && Math.abs(x) < sideX + unitDepth / 2 + 0.05) {
    if (x > 0) return 'right';
    return y < ROOM.lowerRailY + 0.1 ? 'bottoms' : 'left';
  }
  return undefined;
}

// How each section orders its items: by colour from light to dark (the
// default) or dark to light, or in the order the person set by hand.
export type SortMode = 'light' | 'dark' | 'short' | 'long' | 'manual';
export interface ZoneArrange {
  sort: SortMode;
  order?: string[];
}
export type Arrange = Partial<Record<ZoneId, ZoneArrange>>;

// 0 (black) to 1 (white), from the item's colour; undefined when it has none.
export function lightnessOf(item: ClosetItem): number | undefined {
  const hex = (item.color && COLORS[item.color]) || item.colorHex;
  const match = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? '');
  if (!match) return undefined;
  const [r, g, b] = [match[1]!, match[2]!, match[3]!].map((h) => parseInt(h, 16));
  return (0.299 * r! + 0.587 * g! + 0.114 * b!) / 255;
}

// Where each length stands, shortest first, among garments of its kind.
const LENGTH_RANK: Record<string, number> = {
  short: 1,
  medium: 2,
  long: 3,
  extra_long: 4,
  mini: 1,
  above_knee: 2,
  knee: 3,
  below_knee: 4,
  midi: 5,
  maxi: 6,
  floor: 7,
};

export function sortItems(list: ClosetItem[], arrange?: ZoneArrange) {
  const mode = arrange?.sort ?? 'light';
  const byColor = (a: ClosetItem, b: ClosetItem) => {
    const la = lightnessOf(a);
    const lb = lightnessOf(b);
    // Items with no colour go last whichever way it is sorted.
    if (la === undefined || lb === undefined) {
      return la === lb ? 0 : la === undefined ? 1 : -1;
    }
    return mode === 'dark' ? la - lb : lb - la;
  };
  const rank = new Map((arrange?.order ?? []).map((id, i) => [id, i]));
  return [...list].sort((a, b) => {
    if (mode === 'short' || mode === 'long') {
      const la = LENGTH_RANK[a.garmentLength ?? ''];
      const lb = LENGTH_RANK[b.garmentLength ?? ''];
      // Items with no length go last whichever way it is sorted.
      if (la !== lb) {
        if (la === undefined || lb === undefined) return la === undefined ? 1 : -1;
        return mode === 'short' ? la - lb : lb - la;
      }
    }
    if (mode === 'manual') {
      const ra = rank.get(a.id) ?? Infinity;
      const rb = rank.get(b.id) ?? Infinity;
      if (ra !== rb) return ra === Infinity ? 1 : rb === Infinity ? -1 : ra - rb;
    }
    // Equal colours keep the order they came in.
    return byColor(a, b);
  });
}

// A section shows its own kinds of item unless categories were chosen for it.
// Then it shows exactly those categories, from any part of the wardrobe, and
// they leave the section they would normally be in.
export function itemsByZone(
  items: ClosetItem[],
  filters: Filters = {},
  arrange: Arrange = {},
) {
  const ids = Object.keys(ZONES) as ZoneId[];
  const zones: Record<ZoneId, ClosetItem[]> = {
    left: [],
    bottoms: [],
    sets: [],
    long: [],
    drawers: [],
    display: [],
    bags: [],
    right: [],
    shoes: [],
  };
  for (const item of items) {
    const claimed = ids.find((id) => filters[id]?.includes(item.category));
    let zone = claimed;
    if (!zone) {
      zone = zoneOf(item);
      // A section with its own choice hides what it did not choose.
      if (!zone || filters[zone]?.length) continue;
    }
    zones[zone].push(item);
  }
  for (const id of ids) zones[id] = sortItems(zones[id], arrange[id]);
  // Watches take the top drawer of the island, unless the order is the owner's.
  if (arrange.display?.sort !== 'manual') {
    zones.display.sort((a, b) => Number(b.category === 'watch') - Number(a.category === 'watch'));
  }
  return zones;
}

// The categories of a section after one is ticked or unticked. With nothing
// chosen a section already shows its own, so ticking another adds to them
// rather than replacing them. An empty result means "just its own".
export function toggledCategories(chosen: string[], own: string[], category: string) {
  const current = chosen.length ? chosen : own;
  const next = current.includes(category)
    ? current.filter((c) => c !== category)
    : [...current, category];
  const onlyOwn = next.length === own.length && own.every((c) => next.includes(c));
  return onlyOwn ? [] : next;
}

// Ticks or unticks a category in one section. A category is only ever in one
// place, so it is taken out of every other section's choice.
export function toggleInZone(
  filters: Filters,
  target: ZoneId,
  own: string[],
  category: string,
): Filters {
  const next = toggledCategories(filters[target] ?? [], own, category);
  const others = Object.entries(filters).map(([zone, list]) => [
    zone,
    next.includes(category) ? list.filter((c) => c !== category) : list,
  ]);
  return { ...(Object.fromEntries(others) as Filters), [target]: next };
}

export const pageCount = (zone: ZoneId, total: number) =>
  Math.max(1, Math.ceil(total / ZONES[zone].capacity));

export function computePlacements(
  items: ClosetItem[],
  pages: Partial<Record<ZoneId, number>> = {},
  filters: Filters = {},
  arrange: Arrange = {},
): Placement[] {
  const zones = itemsByZone(items, filters, arrange);
  return (Object.keys(zones) as ZoneId[]).flatMap((zone) => {
    const { capacity } = ZONES[zone];
    const last = pageCount(zone, zones[zone].length) - 1;
    const page = Math.min(Math.max(pages[zone] ?? 0, 0), last);
    const shown = zones[zone].slice(page * capacity, (page + 1) * capacity);
    return shown.map((item, index) => {
      const spot = place(zone, index);
      return {
        item,
        zone,
        ...spot,
        size: spot.kind === 'hanger' ? roomFor(zone, hangerSize(item, spot.size)) : spot.size,
      };
    });
  });
}
