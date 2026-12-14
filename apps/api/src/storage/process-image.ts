import { UnsupportedMediaTypeException } from '@nestjs/common';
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
    .webp({ quality: 82 })
    .toBuffer();

// Returns the files to store: the untouched original and two smaller copies.
// The type comes from the file's contents, not from what the client claims.
export async function processImage(source: Buffer) {
  try {
    const { format } = await sharp(source).metadata();
    const extension = EXTENSIONS[format ?? ''];
    if (extension) {
      return {
        [`original.${extension}`]: source,
        'display.webp': await resize(source, 1600),
        'thumbnail.webp': await resize(source, 400),
      };
    }
  } catch {
    // Not a readable image: handled below.
  }
  throw new UnsupportedMediaTypeException('Upload a JPEG, PNG or WebP photo');
}
