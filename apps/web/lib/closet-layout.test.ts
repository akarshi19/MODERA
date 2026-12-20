import { describe, expect, it } from 'vitest';
import {
  type ClosetItem,
  computePlacements,
  toggleInZone,
  toggledCategories,
  fitPhoto,
  hangerSize,
  itemsByZone,
  lightnessOf,
  pageCount,
  ROOM,
  ZONES,
  zoneAtPoint,
} from './closet-layout';

const item = (id: string, slot: string, category = slot): ClosetItem => ({
  id,
  name: id,
  slot,
  category,
  color: null,
  availability: 'available',
  hasImage: false,
  version: '1',
});
const many = (count: number, slot: string, category = slot) =>
  Array.from({ length: count }, (_, i) =>
    item(`${category}${i}`, slot, category),
  );

describe('closet layout', () => {
  it('puts each kind of item in its zone', () => {
    const placed = computePlacements(
      [
        'top',
        'outerwear',
        'one_piece',
        'bottom',
        'footwear',
        'bag',
        'jewellery',
      ].map((slot) => item(slot, slot)),
    );
    expect(Object.fromEntries(placed.map((p) => [p.item.id, p.zone]))).toEqual({
      top: 'left',
      outerwear: 'right',
      one_piece: 'long',
      bottom: 'bottoms',
      footwear: 'shoes',
      bag: 'bags',
      jewellery: 'drawers',
    });
  });

  it('puts watches, belts and ties on the island, other accessories in drawers', () => {
    const placed = computePlacements([
      item('w', 'accessory', 'watch'),
      item('b', 'accessory', 'belt'),
      item('d', 'accessory', 'dupatta'),
    ]);
    expect(Object.fromEntries(placed.map((p) => [p.item.id, p.zone]))).toEqual({
      w: 'display',
      b: 'display',
      d: 'drawers',
    });
  });

  it('keeps every island item in a drawer, watches first', () => {
    const placed = computePlacements([
      ...many(18, 'accessory', 'watch'),
      item('belt', 'accessory', 'belt'),
    ]);
    expect(placed.every((p) => p.kind === 'drawer')).toBe(true);
    expect(placed.filter((p) => p.drawer === 5)).toHaveLength(18);
    expect(placed.filter((p) => p.drawer === 6).map((p) => p.item.id)).toEqual(['belt']);
  });

  it('shows one page of a full rail at a time', () => {
    const tops = many(14, 'top');
    expect(pageCount('left', 14)).toBe(2);
    expect(computePlacements(tops)).toHaveLength(ZONES.left.capacity);
    expect(computePlacements(tops, { left: 1 }).map((p) => p.item.id)).toEqual([
      'top12',
      'top13',
    ]);
    // A page that no longer exists falls back to the last one.
    expect(computePlacements(tops, { left: 9 })).toHaveLength(2);
  });

  it('fills the top drawer first', () => {
    const placed = computePlacements(many(10, 'jewellery'));
    expect(placed[0].drawer).toBe(0);
    expect(placed[9].drawer).toBe(1);
    expect(placed[9].position[1]).toBeLessThan(placed[0].position[1]);
  });

  it('never puts two items in the same spot', () => {
    for (const [zone, { slots, capacity, categories }] of Object.entries(ZONES)) {
      const spots = computePlacements(
        many(capacity, slots[0], categories?.[0]),
      ).map((p) =>
        // Inside a drawer a position is measured from that drawer.
        [p.drawer, ...p.position].join(),
      );
      expect(new Set(spots).size, zone).toBe(spots.length);
    }
  });

  it('keeps everything inside the room', () => {
    const everything = Object.values(ZONES).flatMap(
      ({ slots, capacity, categories }) =>
        many(capacity, slots[0], categories?.[0]),
    );
    for (const { position } of computePlacements(everything)) {
      const [x, y, z] = position;
      expect(Math.abs(x)).toBeLessThan(ROOM.halfWidth);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThan(ROOM.height);
      expect(Math.abs(z)).toBeLessThan(ROOM.halfDepth);
    }
  });

  it('shows only the chosen categories in a zone', () => {
    const items = [item('a', 'top', 'shirt'), item('b', 'top', 'polo')];
    expect(computePlacements(items, {}, { left: ['polo'] }).map((p) => p.item.id)).toEqual(['b']);
    expect(computePlacements(items, {}, { left: [] })).toHaveLength(2);
  });

  it('finds the zone under a right-click', () => {
    expect(zoneAtPoint(0, 0.5, ROOM.islandZ)).toBe('display');
    expect(zoneAtPoint(-2.2, 1.5, 0)).toBe('left');
    expect(zoneAtPoint(2.2, 1.5, 0)).toBe('right');
    expect(zoneAtPoint(-2.2, 0.6, 0)).toBe('bottoms');
    expect(zoneAtPoint(0, 0.4, -1.3)).toBe('drawers');
    expect(zoneAtPoint(0, 1.3, -1.3)).toBe('bags');
    expect(zoneAtPoint(1.9, 1, -1.3)).toBe('shoes');
    expect(zoneAtPoint(0, 0, 3)).toBeUndefined();
  });

  const coloured = (id: string, slot: string, color: string, category = slot): ClosetItem => ({
    ...item(id, slot, category),
    color,
  });

  it('orders each section from light to dark by default, and can reverse it', () => {
    const list = [
      coloured('navy', 'top', 'navy'),
      coloured('white', 'top', 'white'),
      coloured('red', 'top', 'red'),
      item('plain', 'top'),
    ];
    expect(lightnessOf(list[1]!)).toBeGreaterThan(lightnessOf(list[0]!)!);
    const names = (a: ReturnType<typeof itemsByZone>) => a.left.map((i) => i.id);
    expect(names(itemsByZone(list))).toEqual(['white', 'red', 'navy', 'plain']);
    expect(names(itemsByZone(list, {}, { left: { sort: 'dark' } }))).toEqual([
      'navy',
      'red',
      'white',
      'plain',
    ]);
  });

  it('keeps a hand-made order, with new items after it', () => {
    const list = [
      coloured('a', 'top', 'white'),
      coloured('b', 'top', 'black'),
      coloured('c', 'top', 'red'),
    ];
    const order = itemsByZone(list, {}, { left: { sort: 'manual', order: ['b', 'a'] } }).left;
    expect(order.map((i) => i.id)).toEqual(['b', 'a', 'c']);
  });

  it('shows chosen categories from anywhere in a section, and only there', () => {
    const list = [
      item('tee', 'top'),
      item('jeans', 'bottom'),
      item('shoes', 'footwear'),
    ];
    const zones = itemsByZone(list, { left: ['top', 'bottom'] });
    expect(zones.left.map((i) => i.id).sort()).toEqual(['jeans', 'tee']);
    // The jeans left the bottoms section for the tops one.
    expect(zones.bottoms).toEqual([]);
    expect(zones.shoes.map((i) => i.id)).toEqual(['shoes']);
    // With nothing chosen everything is where it normally is.
    expect(itemsByZone(list).bottoms.map((i) => i.id)).toEqual(['jeans']);
  });
});

describe('garment length', () => {
  it('hangs a longer dress taller than a shorter one', () => {
    const base: [number, number] = [0.34, 1.1];
    const at = (length: string | null) => hangerSize({ ...item('d', 'one_piece'), garmentLength: length }, base)[1];
    expect(at('mini')).toBeLessThan(at('above_knee'));
    expect(at('above_knee')).toBeLessThan(at('knee'));
    expect(at('knee')).toBeLessThan(at('below_knee'));
    expect(at('below_knee')).toBeLessThan(at('midi'));
    expect(at('midi')).toBeLessThan(at('maxi'));
    expect(at('maxi')).toBeLessThan(at('floor'));
    expect(hangerSize(item('d', 'one_piece'), base)).toEqual(base);
  });

  it('makes a long top bigger than a short one', () => {
    const base: [number, number] = [0.38, 0.58];
    const at = (length: string) => hangerSize({ ...item('t', 'top'), garmentLength: length }, base);
    expect(at('short')[1]).toBeLessThan(at('medium')[1]);
    expect(at('medium')[1]).toBeLessThan(at('long')[1]);
    expect(at('medium')).toEqual(base);
    expect(at('long')[1]).toBeLessThan(at('extra_long')[1]);
  });

  it('hangs a photo to the chosen length whatever its shape', () => {
    // A square photo: with a length it reaches the bottom of its box.
    expect(fitPhoto([0.4, 1.1], 1, true)).toEqual([0.4, 1.1]);
    expect(fitPhoto([0.4, 1.1], 0.25, true)).toEqual([0.275, 1.1]);
    // Without one it keeps its proportions.
    expect(fitPhoto([0.4, 1.1], 1, false)).toEqual([0.4, 0.4]);
  });
});

describe('choosing categories for a section', () => {
  it('adds to what the section already shows instead of replacing it', () => {
    expect(toggledCategories([], ['dress', 'saree'], 'kurta')).toEqual(['dress', 'saree', 'kurta']);
    expect(toggledCategories(['dress', 'saree', 'kurta'], ['dress', 'saree'], 'kurta')).toEqual([]);
    expect(toggledCategories([], ['dress', 'saree'], 'saree')).toEqual(['dress']);
  });
});

describe('sorting by length', () => {
  const dress = (id: string, garmentLength?: string): ClosetItem => ({ ...item(id, 'one_piece'), garmentLength });
  const list = [dress('floor', 'floor'), dress('none'), dress('mini', 'mini'), dress('knee', 'knee')];
  const order = (sort: 'short' | 'long') =>
    itemsByZone(list, {}, { long: { sort } }).long.map((i) => i.id);

  it('runs either way, with unknown lengths last', () => {
    expect(order('short')).toEqual(['mini', 'knee', 'floor', 'none']);
    expect(order('long')).toEqual(['floor', 'knee', 'mini', 'none']);
  });
});

it('moves a category, so it is never in two sections', () => {
  const before = { left: ['shirt', 'hoodie'] };
  expect(toggleInZone(before, 'right', ['jacket'], 'hoodie')).toEqual({
    left: ['shirt'],
    right: ['jacket', 'hoodie'],
  });
});
