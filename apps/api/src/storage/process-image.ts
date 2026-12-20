import {
  UnprocessableEntityException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import sharp from 'sharp';

const EXTENSIONS: Record<string, string> = {
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
};

const resize = (source: Buffer, size: number) =>
  sharp(source)
    // Apply the camera's rotation, because the metadata is dropped next.
    .autoOrient()
    .resize(size, size, { fit: 'inside', withoutEnlargement: true })
    // sharp writes no metadata unless asked, so GPS location is removed.
    // Transparency is kept, and kept sharp, for cut-outs.
    .webp({ quality: 82, alphaQuality: 100 })
    .toBuffer();

async function readableFormat(source: Buffer) {
  try {
    const { format } = await sharp(source).metadata();
    return EXTENSIONS[format ?? ''] ? format : undefined;
  } catch {
    return undefined;
  }
}

// A cut-out must be a real image with a transparent background and something
// visible in it. The client says "processed"; the contents decide.
async function checkCutout(cutout: Buffer) {
  const format = await readableFormat(cutout);
  if (format !== 'png' && format !== 'webp') {
    throw new UnsupportedMediaTypeException(
      'The cut-out must be a PNG or WebP image',
    );
  }
  const image = sharp(cutout);
  const { hasAlpha } = await image.metadata();
  if (!hasAlpha) {
    throw new UnprocessableEntityException(
      'The cut-out has no transparent background',
    );
  }
  const alpha = (await image.stats()).channels[3];
  if (!alpha || alpha.max === 0 || alpha.mean < 5) {
    throw new UnprocessableEntityException('The cut-out is empty');
  }
  if (alpha.min > 250) {
    throw new UnprocessableEntityException(
      'The cut-out has no transparent background',
    );
  }
}

// Returns the files to store. The original is never changed. With a cut-out,
// the display and thumbnail copies come from it, so the closet and the lists
// show the clean garment; without one they come from the photo.
// The type comes from the file's contents, not from what the client claims.
export async function processImage(source: Buffer, cutout?: Buffer) {
  const format = await readableFormat(source);
  if (!format) {
    throw new UnsupportedMediaTypeException(
      'Upload a JPEG, PNG or WebP photo',
    );
  }
  const files: Record<string, Buffer> = {
    [`original.${EXTENSIONS[format]}`]: source,
  };
  let shown = source;
  if (cutout) {
    await checkCutout(cutout);
    shown = cutout;
    files['processed.webp'] = await resize(cutout, 2000);
  }
  files['display.webp'] = await resize(shown, 1600);
  files['thumbnail.webp'] = await resize(shown, 400);
  return files;
}
