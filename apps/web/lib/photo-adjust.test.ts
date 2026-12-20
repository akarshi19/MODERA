import { describe, expect, it } from 'vitest';
import { adjustPixels, isNeutral, NEUTRAL } from './photo-adjust';

const px = (...v: number[]) => new Uint8ClampedArray(v);

describe('photo adjustments', () => {
  it('leaves a neutral setting alone', () => {
    const data = px(10, 120, 240, 255);
    adjustPixels(data, NEUTRAL);
    expect([...data]).toEqual([10, 120, 240, 255]);
    expect(isNeutral(NEUTRAL)).toBe(true);
  });

  it('brightens and keeps alpha', () => {
    const data = px(100, 100, 100, 77);
    adjustPixels(data, { ...NEUTRAL, brightness: 20 });
    expect(data[0]).toBeGreaterThan(100);
    expect(data[3]).toBe(77);
  });

  it('removes colour at minimum saturation', () => {
    const data = px(200, 50, 50, 255);
    adjustPixels(data, { ...NEUTRAL, saturation: -100 });
    expect(data[0]).toBe(data[1]);
    expect(data[1]).toBe(data[2]);
  });

  it('warms by raising red and lowering blue', () => {
    const data = px(100, 100, 100, 255);
    adjustPixels(data, { ...NEUTRAL, warmth: 50 });
    expect(data[0]).toBeGreaterThan(data[2]!);
  });

  it('stretches a dim photo with auto enhance', () => {
    const data = new Uint8ClampedArray(4 * 100);
    for (let i = 0; i < 100; i++) data.set([60 + i, 60 + i, 60 + i, 255], i * 4);
    adjustPixels(data, { ...NEUTRAL, auto: true });
    expect(data[0]).toBeLessThan(10);
    expect(data[99 * 4]).toBeGreaterThan(245);
  });
});
