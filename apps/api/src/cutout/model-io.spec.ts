import { describe, expect, it } from 'vitest';
import { MODEL_SIZE, maskFromLogits, toModelInput } from './model-io.js';

describe('model input and output', () => {
  it('turns model output into a 0-255 mask', () => {
    expect([...maskFromLogits([-20, 0, 20])]).toEqual([0, 128, 255]);
  });

  it('normalises pixels into separate colour planes', () => {
    const rgb = new Uint8Array(MODEL_SIZE * MODEL_SIZE * 3);
    rgb.set([255, 0, 0]); // the first pixel is pure red
    const input = toModelInput(rgb);
    const planeSize = MODEL_SIZE * MODEL_SIZE;
    expect(input).toHaveLength(3 * planeSize);
    expect(input[0]).toBeCloseTo((1 - 0.485) / 0.229, 4);
    expect(input[planeSize]).toBeCloseTo((0 - 0.456) / 0.224, 4);
  });
});
