// The pixel work of "Clean with MODÉRA", kept free of the browser and the model
// so it can be tested. The API's model gives a soft mask of what is the garment;
// these functions turn that mask into a transparent cut-out. Nothing here changes a
// garment's own pixels: colour, texture and shape come from the photo as it is,
// and only the alpha channel is written.

import { COLORS } from './api';

// The model works on a 1024 x 1024 square; its mask comes back that size.
export const MODEL_SIZE = 1024;

// Keeps the garment and drops stray objects the model also picked up (a coat
// hook, a chair, a second item in the corner). Parts of a set stay together
// because any piece at least `minShare` as big as the largest one is kept.
// Pieces that touch each other, like a hanger on a shirt, are one piece.
export function keepMainPieces(
  mask: Uint8Array,
  size: number,
  { threshold = 40, minShare = 0.08 } = {},
): Uint8Array {
  const label = new Int32Array(mask.length); // 0 = none yet
  const areas: number[] = [0];
  const stack = new Int32Array(mask.length);
  for (let start = 0; start < mask.length; start++) {
    if (label[start] || mask[start]! < threshold) continue;
    const id = areas.length;
    let area = 0;
    let top = 0;
    stack[top++] = start;
    label[start] = id;
    while (top) {
      const at = stack[--top]!;
      area++;
      const x = at % size;
      const y = (at - x) / size;
      const near = [
        x > 0 ? at - 1 : -1,
        x < size - 1 ? at + 1 : -1,
        y > 0 ? at - size : -1,
        y < size - 1 ? at + size : -1,
      ];
      for (const n of near) {
        if (n >= 0 && !label[n] && mask[n]! >= threshold) {
          label[n] = id;
          stack[top++] = n;
        }
      }
    }
    areas.push(area);
  }
  const biggest = Math.max(0, ...areas);
  const keep = areas.map((area) => area > 0 && area >= biggest * minShare);
  const out = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i++) {
    // Soft edge pixels below the threshold stay if they border a kept piece.
    if (label[i] ? keep[label[i]!] : false) out[i] = mask[i]!;
  }
  // Re-add the faint edge pixels next to what was kept.
  for (let i = 0; i < mask.length; i++) {
    if (out[i] || !mask[i]) continue;
    const x = i % size;
    const y = (i - x) / size;
    const touches =
      (x > 0 && out[i - 1]! >= threshold) ||
      (x < size - 1 && out[i + 1]! >= threshold) ||
      (y > 0 && out[i - size]! >= threshold) ||
      (y < size - 1 && out[i + size]! >= threshold);
    if (touches) out[i] = mask[i]!;
  }
  return out;
}

// Slides a (2r+1)-wide window along rows then columns, taking the smallest
// (erode) or largest (dilate) value in it.
function slide(src: Uint8Array, size: number, radius: number, pick: 'min' | 'max') {
  const better = pick === 'min' ? Math.min : Math.max;
  const along = (input: Uint8Array, horizontal: boolean) => {
    const out = new Uint8Array(input.length);
    for (let a = 0; a < size; a++) {
      for (let b = 0; b < size; b++) {
        let value = pick === 'min' ? 255 : 0;
        const from = Math.max(0, b - radius);
        const to = Math.min(size - 1, b + radius);
        for (let k = from; k <= to; k++) {
          value = better(value, horizontal ? input[a * size + k]! : input[k * size + a]!);
        }
        out[horizontal ? a * size + b : b * size + a] = value;
      }
    }
    return out;
  };
  return along(along(src, true), false);
}

// Removes parts narrower than about 2r pixels: the wire of a hanger, its hook, a
// loose thread of background. A morphological opening: shrink, grow back, and
// keep only what was there in the first place. Wider parts such as sleeves and
// straps come back exactly.
export function removeThinParts(mask: Uint8Array, size: number, radius = 6): Uint8Array {
  const opened = slide(slide(mask, size, radius, 'min'), size, radius, 'max');
  const out = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i++) out[i] = Math.min(mask[i]!, opened[i]! + 0);
  return out;
}

const smooth = (low: number, high: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

// Writes the mask into the alpha channel of a width x height picture. The mask
// is stretched to the picture's size, then its edge is tightened a little so
// the garment does not keep a halo of the old background.
export function applyMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  mask: Uint8Array,
  size = MODEL_SIZE,
) {
  for (let y = 0; y < height; y++) {
    const fy = Math.min(size - 1, Math.max(0, ((y + 0.5) / height) * size - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(size - 1, y0 + 1);
    const wy = fy - y0;
    for (let x = 0; x < width; x++) {
      const fx = Math.min(size - 1, Math.max(0, ((x + 0.5) / width) * size - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(size - 1, x0 + 1);
      const wx = fx - x0;
      const top = mask[y0 * size + x0]! * (1 - wx) + mask[y0 * size + x1]! * wx;
      const bottom = mask[y1 * size + x0]! * (1 - wx) + mask[y1 * size + x1]! * wx;
      const value = (top * (1 - wy) + bottom * wy) / 255;
      rgba[(y * width + x) * 4 + 3] = Math.round(smooth(0.3, 0.7, value) * 255);
    }
  }
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

// The smallest box around everything that is visible, plus a little breathing
// room. Undefined when nothing is visible.
export function visibleBounds(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
  { minAlpha = 12, margin = 0.02 } = {},
): Box | undefined {
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3]! >= minAlpha) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  if (right < 0) return undefined;
  const pad = Math.round(Math.max(right - left, bottom - top) * margin);
  const x = Math.max(0, left - pad);
  const y = Math.max(0, top - pad);
  return {
    x,
    y,
    width: Math.min(width, right + pad + 1) - x,
    height: Math.min(height, bottom + pad + 1) - y,
  };
}

// True when a good part of the picture is see-through. A flat photo has none.
export function hasTransparency(rgba: ArrayLike<number>, share = 0.02) {
  const pixels = rgba.length / 4;
  let clear = 0;
  for (let i = 0; i < pixels; i++) if (rgba[i * 4 + 3]! < 250) clear++;
  return clear / pixels >= share;
}

// The visible share of the picture that is garment, used to warn about a
// cut-out that lost most of it or kept everything.
export function visibleShare(rgba: ArrayLike<number>) {
  const pixels = rgba.length / 4;
  let seen = 0;
  for (let i = 0; i < pixels; i++) if (rgba[i * 4 + 3]! > 128) seen++;
  return seen / pixels;
}

const hex = (value: string) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));

// The closest colour in MODÉRA's palette to the garment's own average colour,
// as a suggestion only. Weighted RGB distance is rough but good enough to tell
// navy from blue or beige from white.
export function suggestColor(rgba: ArrayLike<number>): string | undefined {
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  const step = Math.max(1, Math.floor(rgba.length / 4 / 40_000));
  for (let i = 0; i < rgba.length / 4; i += step) {
    if (rgba[i * 4 + 3]! < 200) continue;
    r += rgba[i * 4]!;
    g += rgba[i * 4 + 1]!;
    b += rgba[i * 4 + 2]!;
    count++;
  }
  if (!count) return undefined;
  const mean = [r / count, g / count, b / count];
  let best: string | undefined;
  let bestDistance = Infinity;
  for (const [name, value] of Object.entries(COLORS)) {
    const [pr, pg, pb] = hex(value);
    const meanR = (mean[0]! + pr!) / 2;
    const d =
      (2 + meanR / 256) * (mean[0]! - pr!) ** 2 +
      4 * (mean[1]! - pg!) ** 2 +
      (2 + (255 - meanR) / 256) * (mean[2]! - pb!) ** 2;
    if (d < bestDistance) {
      bestDistance = d;
      best = name;
    }
  }
  return best;
}
