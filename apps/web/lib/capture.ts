import type { Category } from './api';

// What a person says they are adding. The key is what the API's prompt builder
// understands; slots and categories say which wardrobe categories belong to it.
export type CaptureKey =
  | 'tops_outerwear'
  | 'dresses_sarees'
  | 'bottoms'
  | 'shoes'
  | 'bags'
  | 'jewellery'
  | 'watches'
  | 'belts'
  | 'ties'
  | 'accessories';

export interface CaptureGroup {
  key: CaptureKey;
  label: string;
  hint: string;
  slots: string[];
  // Set for groups that are a single kind of accessory.
  only?: string;
}

const SPECIAL = ['watch', 'belt', 'tie'];

export const CAPTURE: CaptureGroup[] = [
  { key: 'tops_outerwear', label: 'Tops & Outerwear', hint: 'Shirts, sweaters, coats', slots: ['top', 'outerwear'] },
  { key: 'dresses_sarees', label: 'Dresses & Sarees', hint: 'Dresses, sarees, lehengas', slots: ['one_piece'] },
  { key: 'bottoms', label: 'Bottoms', hint: 'Jeans, trousers, skirts', slots: ['bottom'] },
  { key: 'shoes', label: 'Shoes', hint: 'Sneakers, heels, boots', slots: ['footwear'] },
  { key: 'bags', label: 'Bags', hint: 'Handbags, backpacks, clutches', slots: ['bag'] },
  { key: 'jewellery', label: 'Jewellery', hint: 'Necklaces, rings, earrings', slots: ['jewellery'] },
  { key: 'watches', label: 'Watches', hint: 'Analogue and smart', slots: ['accessory'], only: 'watch' },
  { key: 'belts', label: 'Belts', hint: 'Leather and fabric', slots: ['accessory'], only: 'belt' },
  { key: 'ties', label: 'Ties', hint: 'Neckties and bow ties', slots: ['accessory'], only: 'tie' },
  { key: 'accessories', label: 'Accessories', hint: 'Sunglasses, scarves, hats', slots: ['accessory'] },
];

export const groupByKey = (key: CaptureKey | undefined) => CAPTURE.find((g) => g.key === key);

// Which group an existing item belongs to.
export function groupOf(slot: string, slug?: string): CaptureGroup | undefined {
  if (slot === 'accessory') {
    const special = CAPTURE.find((g) => g.only && g.only === slug);
    return special ?? CAPTURE.find((g) => g.key === 'accessories');
  }
  return CAPTURE.find((g) => g.slots.includes(slot));
}

// The categories to offer once a group is chosen.
export function categoriesIn(group: CaptureGroup, all: Category[]) {
  return all.filter((c) => {
    if (!group.slots.includes(c.slot)) return false;
    if (group.only) return c.slug === group.only;
    // "Accessories" is everything that is not a watch, belt or tie.
    if (group.key === 'accessories') return !SPECIAL.includes(c.slug ?? '');
    return true;
  });
}
