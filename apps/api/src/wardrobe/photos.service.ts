import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, count, eq, isNull, ne } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { DB, type Database } from '../database/database.module.js';
import {
  itemPhotos as photos,
  wardrobeItems as items,
} from '../database/schema.js';
import { processImage } from '../storage/process-image.js';
import { StorageService } from '../storage/storage.service.js';
import { MAX_WEARING_PHOTOS } from './wardrobe.schemas.js';

export type PhotoSize = 'display' | 'thumbnail' | 'processed' | 'original';

// Pictures of an item besides its product photo: how it looks on the owner,
// and the one picture chosen to stand for it in the 3D closet. Every query
// names both the item and the owner, so another person's id finds nothing.
@Injectable()
export class PhotosService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly storage: StorageService,
  ) {}

  private async requireItem(userId: string, itemId: string) {
    const [item] = await this.db
      .select({ imageId: items.imageId, processed: items.imageProcessed })
      .from(items)
      .where(
        and(
          eq(items.id, itemId),
          eq(items.userId, userId),
          isNull(items.deletedAt),
        ),
      );
    if (!item) throw new NotFoundException('Item not found');
    return item;
  }

  private async find(userId: string, itemId: string, photoId: string) {
    const [photo] = await this.db
      .select()
      .from(photos)
      .where(
        and(
          eq(photos.id, photoId),
          eq(photos.itemId, itemId),
          eq(photos.userId, userId),
        ),
      );
    if (!photo) throw new NotFoundException('Photo not found');
    return photo;
  }

  async list(userId: string, itemId: string) {
    await this.requireItem(userId, itemId);
    const rows = await this.db
      .select({
        id: photos.id,
        kind: photos.kind,
        processed: photos.processed,
        note: photos.note,
        createdAt: photos.createdAt,
      })
      .from(photos)
      .where(and(eq(photos.itemId, itemId), eq(photos.userId, userId)))
      .orderBy(photos.createdAt);
    return rows;
  }

  async addWearing(
    userId: string,
    itemId: string,
    source: Buffer,
    note?: string,
  ) {
    await this.requireItem(userId, itemId);
    const [{ total }] = await this.db
      .select({ total: count() })
      .from(photos)
      .where(and(eq(photos.itemId, itemId), eq(photos.kind, 'wearing')));
    if (total! >= MAX_WEARING_PHOTOS) {
      throw new ConflictException(
        `An item can have up to ${MAX_WEARING_PHOTOS} wearing photos`,
      );
    }
    // Stored as it is (turned the right way up, location data removed), with
    // smaller copies for previews. Nothing is cut out or analysed.
    const imageId = randomUUID();
    await this.storage.save(userId, imageId, await processImage(source));
    const [row] = await this.db
      .insert(photos)
      .values({
        itemId,
        userId,
        kind: 'wearing',
        imageId,
        note: note || null,
      })
      .returning({ id: photos.id });
    return this.list(userId, itemId).then((all) =>
      all.find((p) => p.id === row!.id),
    );
  }

  // Sets or replaces the closet picture with a new upload. A transparent
  // cut-out is kept as the display image; a flat photo is shown as it is.
  async setDisplay(
    userId: string,
    itemId: string,
    source: Buffer,
    cutout?: Buffer,
  ) {
    await this.requireItem(userId, itemId);
    const imageId = randomUUID();
    await this.storage.save(userId, imageId, await processImage(source, cutout));
    await this.replaceDisplay(userId, itemId, imageId, cutout !== undefined);
    return this.list(userId, itemId);
  }

  // Uses a picture the item already has, without copying any file.
  async setDisplayFrom(userId: string, itemId: string, fromPhotoId: string) {
    await this.requireItem(userId, itemId);
    const from = await this.find(userId, itemId, fromPhotoId);
    await this.replaceDisplay(userId, itemId, from.imageId, from.processed);
    return this.list(userId, itemId);
  }

  private async replaceDisplay(
    userId: string,
    itemId: string,
    imageId: string,
    processed: boolean,
  ) {
    const [old] = await this.db
      .select({ id: photos.id, imageId: photos.imageId })
      .from(photos)
      .where(and(eq(photos.itemId, itemId), eq(photos.kind, 'closet_display')));
    await this.db.transaction(async (tx) => {
      if (old) await tx.delete(photos).where(eq(photos.id, old.id));
      await tx
        .insert(photos)
        .values({ itemId, userId, kind: 'closet_display', imageId, processed });
    });
    if (old) await this.release(userId, old.imageId);
  }

  async remove(userId: string, itemId: string, photoId: string) {
    const photo = await this.find(userId, itemId, photoId);
    await this.db.delete(photos).where(eq(photos.id, photo.id));
    if (photo.kind === 'wearing') {
      // A closet picture that was taken from this photo goes with it.
      await this.db
        .delete(photos)
        .where(
          and(
            eq(photos.imageId, photo.imageId),
            ne(photos.id, photo.id),
            eq(photos.userId, userId),
          ),
        );
    }
    await this.release(userId, photo.imageId);
  }

  // Deletes the files of a folder once no picture refers to it any more.
  private async release(userId: string, imageId: string) {
    const [{ uses }] = await this.db
      .select({ uses: count() })
      .from(photos)
      .where(eq(photos.imageId, imageId));
    const [{ owned }] = await this.db
      .select({ owned: count() })
      .from(items)
      .where(eq(items.imageId, imageId));
    if (uses === 0 && owned === 0) await this.storage.remove(userId, imageId);
  }

  async getImage(
    userId: string,
    itemId: string,
    photoId: string,
    size: PhotoSize,
  ) {
    const photo = await this.find(userId, itemId, photoId);
    if (size === 'original') {
      for (const extension of ['jpg', 'png', 'webp']) {
        try {
          return await this.storage.read(
            userId,
            photo.imageId,
            `original.${extension}`,
          );
        } catch {
          // Not this one.
        }
      }
      throw new NotFoundException('Photo not found');
    }
    if (size === 'processed' && !photo.processed) {
      throw new NotFoundException('There is no cut-out for this picture');
    }
    return this.storage.read(userId, photo.imageId, `${size}.webp`);
  }
}
