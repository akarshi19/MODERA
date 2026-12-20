// Plain colour adjustments for a photo, done on the pixels themselves so they
// work in every browser. Alpha is never touched.
export interface Adjust {
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  saturation: number; // -100 to 100
  warmth: number; // -100 (cooler) to 100 (warmer)
  auto: boolean; // stretch the tones to use the full range
}

export const NEUTRAL: Adjust = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, auto: false };

export const isNeutral = (a: Adjust) =>
  !a.auto && !a.brightness && !a.contrast && !a.saturation && !a.warmth;

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

// The darkest and lightest tones, ignoring the extreme 1% at each end.
export function toneRange(data: Uint8ClampedArray) {
  const bins = new Array<number>(256).fill(0);
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! < 8) continue;
    bins[Math.round(0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!)]!++;
    count++;
  }
  const cut = count * 0.01;
  let low = 0;
  let sum = 0;
  while (low < 255 && sum + bins[low]! <= cut) sum += bins[low++]!;
  let high = 255;
  sum = 0;
  while (high > 0 && sum + bins[high]! <= cut) sum += bins[high--]!;
  return { low, high };
}

export function adjustPixels(data: Uint8ClampedArray, a: Adjust) {
  if (isNeutral(a)) return;
  let low = 0;
  let scale = 1;
  if (a.auto) {
    const range = toneRange(data);
    // A photo that already spans the range, or is flat, is left alone.
    if (range.high - range.low >= 30) {
      low = range.low;
      scale = 255 / (range.high - range.low);
    }
  }
  const add = a.brightness * 2.55;
  const c = a.contrast * 2.55;
  const factor = (259 * (c + 255)) / (255 * (259 - c));
  const sat = 1 + a.saturation / 100;
  const warm = a.warmth * 0.4;
  for (let i = 0; i < data.length; i += 4) {
    let r = (data[i]! - low) * scale + add;
    let g = (data[i + 1]! - low) * scale + add;
    let b = (data[i + 2]! - low) * scale + add;
    r = (r - 128) * factor + 128;
    g = (g - 128) * factor + 128;
    b = (b - 128) * factor + 128;
    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    r = gray + (r - gray) * sat + warm;
    g = gray + (g - gray) * sat;
    b = gray + (b - gray) * sat - warm;
    data[i] = clamp(r);
    data[i + 1] = clamp(g);
    data[i + 2] = clamp(b);
  }
}
