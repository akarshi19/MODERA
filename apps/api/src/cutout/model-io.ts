// The numbers going into and out of the background-removal model, kept apart
// from the model itself so they can be tested.

// BiRefNet looks at a 1024 x 1024 square.
export const MODEL_SIZE = 1024;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

// RGB pixels of the 1024 x 1024 square -> the model's normalised CHW input.
export function toModelInput(rgb: Uint8Array): Float32Array {
  const pixels = MODEL_SIZE * MODEL_SIZE;
  const out = new Float32Array(3 * pixels);
  for (let i = 0; i < pixels; i++) {
    for (let c = 0; c < 3; c++) {
      out[c * pixels + i] = (rgb[i * 3 + c]! / 255 - MEAN[c]!) / STD[c]!;
    }
  }
  return out;
}

// The model's raw output -> a 0..255 mask (how sure it is that a pixel is
// garment).
export function maskFromLogits(logits: ArrayLike<number>): Uint8Array {
  const mask = new Uint8Array(logits.length);
  for (let i = 0; i < logits.length; i++) {
    mask[i] = Math.round(255 / (1 + Math.exp(-logits[i]!)));
  }
  return mask;
}
