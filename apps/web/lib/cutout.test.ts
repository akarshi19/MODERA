import { describe, expect, it } from 'vitest';
import {
  applyMask,
  hasTransparency,
  keepMainPieces,
  removeThinParts,
  suggestColor,
  visibleBounds,
} from './cutout';

const filled = (w: number, h: number, rgb: [number, number, number], alpha = 255) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([...rgb, alpha], i * 4);
  return data;
};

describe('cutout', () => {
  it('keeps the garment and drops a small stray object', () => {
    const size = 20;
    const mask = new Uint8Array(size * size);
    for (let y = 2; y < 12; y++) for (let x = 2; x < 12; x++) mask[y * size + x] = 255; // 100 px
    mask[17 * size + 17] = 255; // a 1 px speck
    const kept = keepMainPieces(mask, size);
    expect(kept[5 * size + 5]).toBe(255);
    expect(kept[17 * size + 17]).toBe(0);
  });

  it('keeps every piece of a set when they are of similar size', () => {
    const size = 20;
    const mask = new Uint8Array(size * size);
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) mask[y * size + x] = 255;
    for (let y = 12; y < 18; y++) for (let x = 12; x < 18; x++) mask[y * size + x] = 255;
    const kept = keepMainPieces(mask, size);
    expect(kept[2 * size + 2]).toBe(255);
    expect(kept[14 * size + 14]).toBe(255);
  });

  it('removes a thin hook but keeps the wide body', () => {
    const size = 40;
    const mask = new Uint8Array(size * size);
    for (let y = 15; y < 35; y++) for (let x = 5; x < 35; x++) mask[y * size + x] = 255; // body
    for (let y = 2; y < 15; y++) mask[y * size + 20] = 255; // 1 px wire
    const out = removeThinParts(mask, size, 3);
    expect(out[5 * size + 20]).toBe(0);
    expect(out[25 * size + 10]).toBe(255);
    expect(out[15 * size + 5]).toBe(255); // corners survive
  });

  it('writes only the alpha channel, never the colour', () => {
    const rgba = filled(4, 4, [10, 20, 30]);
    const mask = new Uint8Array(16).fill(255);
    mask.fill(0, 0, 8); // top half is background
    applyMask(rgba, 4, 4, mask, 4);
    expect([rgba[0], rgba[1], rgba[2]]).toEqual([10, 20, 30]);
    expect(rgba[3]).toBe(0);
    expect(rgba[(3 * 4) * 4 + 3]).toBe(255);
  });

  it('finds the box around what is visible, with a margin', () => {
    const rgba = filled(10, 10, [0, 0, 0], 0);
    for (let y = 3; y < 6; y++) for (let x = 2; x < 8; x++) rgba[(y * 10 + x) * 4 + 3] = 255;
    expect(visibleBounds(rgba, 10, 10, { margin: 0 })).toEqual({ x: 2, y: 3, width: 6, height: 3 });
    expect(visibleBounds(filled(4, 4, [0, 0, 0], 0), 4, 4)).toBeUndefined();
  });

  it('tells a flat photo from a cut-out', () => {
    expect(hasTransparency(filled(4, 4, [1, 2, 3]))).toBe(false);
    expect(hasTransparency(filled(4, 4, [1, 2, 3], 0))).toBe(true);
  });

  it('suggests the nearest palette colour', () => {
    expect(suggestColor(filled(4, 4, [30, 40, 80]))).toBe('navy');
    expect(suggestColor(filled(4, 4, [20, 20, 20]))).toBe('black');
    expect(suggestColor(filled(4, 4, [180, 50, 50]))).toBe('red');
  });
});
