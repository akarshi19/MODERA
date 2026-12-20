// The page's side of "Clean with MODÉRA": prepares the photo, asks the worker
// for a mask, and writes it into a transparent picture. The original file is
// only ever read.
import {
  applyMask,
  type Box,
  hasTransparency,
  keepMainPieces,
  MODEL_SIZE,
  removeThinParts,
  suggestColor,
  visibleBounds,
  visibleShare,
} from '@/lib/cutout';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
// Pictures are worked on at this size at most, to spare memory.
const WORK_SIZE = 1600;
const EXPORT_SIZE = 2000;

export type Stage = 'reading' | 'cutting' | 'refining' | 'finishing';
export interface Progress {
  stage: Stage;
  // True when the server is taking long, as on the first ever photo.
  slow?: boolean;
}

// A short problem description, or nothing when the file is fine.
export function checkFile(file: File): string | undefined {
  if (!ACCEPTED.includes(file.type)) return 'Use a JPEG, PNG or WebP photo.';
  if (file.size > MAX_UPLOAD_BYTES) return 'That photo is over 10 MB. Try a smaller one.';
  if (file.size === 0) return 'That file is empty.';
}

// Reads a file at working size onto a canvas, turned the way the camera held it.
export async function loadCanvas(file: Blob): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('That image could not be read. Try another photo.');
  }
  const scale = Math.min(1, WORK_SIZE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

export const pixelsOf = (canvas: HTMLCanvasElement) =>
  canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height);

// True for a photo that already has a transparent background.
export async function isCutout(file: Blob) {
  if (file.type === 'image/jpeg') return false;
  const canvas = await loadCanvas(file);
  return hasTransparency(pixelsOf(canvas).data);
}

// Sends the photo, squared to the model's size, to the API and gets back a mask.
// The model needs more memory than a browser allows, so it runs on the server;
// the photo is not stored there. Cancelling (the signal) stops the wait.
async function segment(
  canvas: HTMLCanvasElement,
  onProgress: (progress: Progress) => void,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const small = document.createElement('canvas');
  small.width = small.height = MODEL_SIZE;
  small.getContext('2d')!.drawImage(canvas, 0, 0, MODEL_SIZE, MODEL_SIZE);
  const sent = await new Promise<Blob | null>((resolve) =>
    small.toBlob(resolve, 'image/jpeg', 0.95),
  );
  if (!sent) throw new Error('The photo could not be prepared. Try another one.');

  onProgress({ stage: 'cutting' });
  // The very first photo makes the server fetch the model; say so if it drags.
  const slow = setTimeout(() => onProgress({ stage: 'cutting', slow: true }), 12_000);
  let response: Response;
  try {
    const form = new FormData();
    form.set('photo', sent, 'photo.jpg');
    response = await fetch('/api/v1/wardrobe/cutout-mask', { method: 'POST', body: form, signal });
  } catch (failure) {
    if ((failure as Error).name === 'AbortError') throw failure;
    throw new Error('Could not reach MODÉRA. Check your connection.');
  } finally {
    clearTimeout(slow);
  }
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}));
    throw new Error(problem.detail || 'The cleaning tool could not process this photo.');
  }

  onProgress({ stage: 'refining' });
  const bitmap = await createImageBitmap(await response.blob());
  const grey = document.createElement('canvas');
  grey.width = grey.height = MODEL_SIZE;
  const context = grey.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0, MODEL_SIZE, MODEL_SIZE);
  bitmap.close();
  const rgba = context.getImageData(0, 0, MODEL_SIZE, MODEL_SIZE).data;
  const raw = new Uint8Array(MODEL_SIZE * MODEL_SIZE);
  for (let i = 0; i < raw.length; i++) raw[i] = rgba[i * 4]!;
  // Drop stray objects, then thin parts such as a hanger's hook.
  return removeThinParts(keepMainPieces(raw, MODEL_SIZE), MODEL_SIZE);
}

export interface Cut {
  // The full-frame cut-out: the photo's own pixels, with only alpha changed.
  canvas: HTMLCanvasElement;
  // The photo at the same size, for restoring parts in the editor.
  source: HTMLCanvasElement;
  suggestedColor?: string;
  // Warns when the result looks wrong (most of the garment lost, or nothing removed).
  warning?: string;
}

export async function clean(
  file: Blob,
  onProgress: (progress: Progress) => void,
  signal?: AbortSignal,
): Promise<Cut> {
  onProgress({ stage: 'reading' });
  const source = await loadCanvas(file);
  const mask = await segment(source, onProgress, signal);
  onProgress({ stage: 'finishing' });
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  const image = pixelsOf(source);
  applyMask(image.data, canvas.width, canvas.height, mask);
  context.putImageData(image, 0, 0);
  const share = visibleShare(image.data);
  return {
    canvas,
    source,
    suggestedColor: suggestColor(image.data),
    warning:
      share < 0.04
        ? 'Very little of the photo was kept. The garment may not have been found; try the Edit tool, or another photo.'
        : share > 0.97
          ? 'Almost nothing was removed. Try the Edit tool, or a photo with a plainer background.'
          : undefined,
  };
}

// Crops to the garment and encodes it: WebP where the browser can, else PNG.
export async function exportCutout(canvas: HTMLCanvasElement): Promise<Blob> {
  const image = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height);
  const box: Box | undefined = visibleBounds(image.data, canvas.width, canvas.height);
  if (!box) throw new Error('Nothing is left of the garment. Restore some of it, or start again.');
  const scale = Math.min(1, EXPORT_SIZE / Math.max(box.width, box.height));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(box.width * scale));
  out.height = Math.max(1, Math.round(box.height * scale));
  out.getContext('2d')!.drawImage(canvas, box.x, box.y, box.width, box.height, 0, 0, out.width, out.height);
  const encode = (type: string, quality?: number) =>
    new Promise<Blob | null>((resolve) => out.toBlob(resolve, type, quality));
  const webp = await encode('image/webp', 0.92);
  const blob = webp?.type === 'image/webp' ? webp : await encode('image/png');
  if (!blob) throw new Error('The image could not be saved. Try again.');
  return blob;
}

// A cut-out that arrived from outside (the ChatGPT result, or a replacement).
export async function fromFile(file: Blob): Promise<Cut> {
  const canvas = await loadCanvas(file);
  const image = pixelsOf(canvas);
  return { canvas, source: canvas, suggestedColor: suggestColor(image.data) };
}
