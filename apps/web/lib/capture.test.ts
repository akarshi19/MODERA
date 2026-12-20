import { describe, expect, it } from 'vitest';
import type { Category } from './api';
import { CAPTURE, categoriesIn, groupOf } from './capture';

const cat = (id: number, slug: string, slot: string): Category => ({ id, name: slug, slug, slot });
const all = [
  cat(1, 'shirt', 'top'),
  cat(2, 'coat', 'outerwear'),
  cat(3, 'watch', 'accessory'),
  cat(4, 'belt', 'accessory'),
  cat(5, 'sunglasses', 'accessory'),
  cat(6, 'sneakers', 'footwear'),
];

describe('capture groups', () => {
  it('offers the ten kinds of item', () => {
    expect(CAPTURE).toHaveLength(10);
  });

  it('maps an item to its group', () => {
    expect(groupOf('footwear')?.key).toBe('shoes');
    expect(groupOf('outerwear')?.key).toBe('tops_outerwear');
    expect(groupOf('accessory', 'watch')?.key).toBe('watches');
    expect(groupOf('accessory', 'belt')?.key).toBe('belts');
    expect(groupOf('accessory', 'sunglasses')?.key).toBe('accessories');
  });

  it('lists only the categories of the chosen group', () => {
    const of = (key: string) =>
      categoriesIn(CAPTURE.find((g) => g.key === key)!, all).map((c) => c.slug);
    expect(of('tops_outerwear')).toEqual(['shirt', 'coat']);
    expect(of('watches')).toEqual(['watch']);
    expect(of('accessories')).toEqual(['sunglasses']);
    expect(of('shoes')).toEqual(['sneakers']);
  });
});
