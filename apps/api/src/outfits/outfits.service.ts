import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { outfits } from '../database/schema.js';
import { ProfileService } from '../profile/profile.js';
import { WardrobeService } from '../wardrobe/wardrobe.service.js';
import { generateOutfits, type Rating, signatureOf } from './engine.js';
import type { GenerateInput, SaveInput } from './outfits.controller.js';

@Injectable()
export class OutfitsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly wardrobe: WardrobeService,
    private readonly profile: ProfileService,
  ) {}

  async generate(userId: string, input: GenerateInput) {
    const garments = await this.wardrobe.listGarments(userId);
    const { preferredColors, avoidedColors } = await this.profile.get(userId);
    const rated = await this.db
      .select({ itemIds: outfits.itemIds, reaction: outfits.reaction })
      .from(outfits)
      .where(and(eq(outfits.userId, userId), isNotNull(outfits.reaction)));
    return generateOutfits(
      garments.filter((g) => g.availability === 'available'),
      rated as Rating[],
      {
        ...input,
        preferredColors,
        avoidedColors,
        today: new Date().toISOString().slice(0, 10),
      },
    );
  }

  async list(userId: string) {
    const rows = await this.db
      .select()
      .from(outfits)
      .where(and(eq(outfits.userId, userId), eq(outfits.isSaved, true)))
      .orderBy(desc(outfits.createdAt));
    const garments = await this.wardrobe.listGarments(userId);
    const byId = new Map(garments.map((g) => [g.id, g]));
    return rows.map((row) => ({
      id: row.id,
      occasion: row.occasion,
      reaction: row.reaction,
      // Deleted items simply drop out of the outfit.
      items: row.itemIds.flatMap((id) => {
        const item = byId.get(id);
        if (!item) return [];
        const { name, slot, hasImage } = item;
        return [{ itemId: id, name, slot, hasImage }];
      }),
    }));
  }

  async save(userId: string, input: SaveInput) {
    // Every id must be one of this user's items.
    const owned = new Set(
      (await this.wardrobe.listGarments(userId)).map((g) => g.id),
    );
    if (!input.itemIds.every((id) => owned.has(id))) {
      throw new NotFoundException('Item not found');
    }
    const [saved] = await this.db
      .insert(outfits)
      .values({ ...input, userId, signature: signatureOf(input.itemIds) })
      // Saving the same combination again updates the existing row.
      .onConflictDoUpdate({
        target: [outfits.userId, outfits.signature],
        set: {
          isSaved: input.isSaved,
          ...(input.reaction && { reaction: input.reaction }),
        },
      })
      .returning({ id: outfits.id });
    return saved;
  }

  async rate(userId: string, id: string, reaction: 1 | -1) {
    const changed = await this.db
      .update(outfits)
      .set({ reaction })
      .where(and(eq(outfits.id, id), eq(outfits.userId, userId)))
      .returning({ id: outfits.id });
    if (!changed.length) throw new NotFoundException('Outfit not found');
  }

  async remove(userId: string, id: string) {
    const removed = await this.db
      .delete(outfits)
      .where(and(eq(outfits.id, id), eq(outfits.userId, userId)))
      .returning({ id: outfits.id });
    if (!removed.length) throw new NotFoundException('Outfit not found');
  }
}
