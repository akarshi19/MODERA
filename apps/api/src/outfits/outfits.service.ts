import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { outfits } from '../database/schema.js';
import { ProfileService } from '../profile/profile.js';
import { WardrobeService } from '../wardrobe/wardrobe.service.js';
import {
  describeTaste,
  generateOutfits,
  learnTaste,
  type Garment,
  type Rating,
  rateOutfit,
  signatureOf,
} from './engine.js';
import type {
  GenerateInput,
  RateInput,
  SaveInput,
} from './outfits.controller.js';

@Injectable()
export class OutfitsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly wardrobe: WardrobeService,
    private readonly profile: ProfileService,
  ) {}

  // The outfits the person has liked or disliked.
  private async ratings(userId: string) {
    return (await this.db
      .select({ itemIds: outfits.itemIds, reaction: outfits.reaction })
      .from(outfits)
      .where(
        and(eq(outfits.userId, userId), isNotNull(outfits.reaction)),
      )) as Rating[];
  }

  async generate(userId: string, input: GenerateInput) {
    const garments = await this.wardrobe.listGarments(userId);
    const { preferredColors, avoidedColors } = await this.profile.get(userId);
    const rated = await this.ratings(userId);
    return generateOutfits(
      garments.filter((g) => g.availability === 'available'),
      rated,
      {
        ...input,
        preferredColors,
        avoidedColors,
        taste: learnTaste(garments, rated).taste,
        today: new Date().toISOString().slice(0, 10),
      },
    );
  }

  // The stylist's opinion of an outfit the person made themselves.
  async rateOwn(userId: string, input: RateInput) {
    const garments = await this.wardrobe.listGarments(userId);
    const byId = new Map(garments.map((g) => [g.id, g]));
    const chosen = input.itemIds.map((id) => byId.get(id));
    if (chosen.some((g) => !g)) throw new NotFoundException('Item not found');
    const { preferredColors, avoidedColors } = await this.profile.get(userId);
    const rated = await this.ratings(userId);
    return rateOutfit(chosen as Garment[], rated, {
      occasion: input.occasion,
      season: input.season,
      limit: 1,
      preferredColors,
      avoidedColors,
      taste: learnTaste(garments, rated).taste,
      today: new Date().toISOString().slice(0, 10),
    });
  }

  // What the stylist has learned about the person's taste from their ratings.
  async taste(userId: string) {
    const garments = await this.wardrobe.listGarments(userId);
    const rated = await this.ratings(userId);
    const { taste, rated: count } = learnTaste(garments, rated);
    return { rated: count, ...describeTaste(taste) };
  }

  async list(userId: string) {
    const rows = await this.db
      .select()
      .from(outfits)
      .where(and(eq(outfits.userId, userId), eq(outfits.isSaved, true)))
      .orderBy(desc(outfits.createdAt));
    const garments = await this.wardrobe.listGarments(userId);
    const byId = new Map(garments.map((g) => [g.id, g]));
    const { preferredColors, avoidedColors } = await this.profile.get(userId);
    const rated = await this.ratings(userId);
    const taste = learnTaste(garments, rated).taste;
    return rows.map((row) => ({
      id: row.id,
      occasion: row.occasion,
      reaction: row.reaction,
      // The stylist's own view of the combination.
      stylist: (() => {
        const parts = row.itemIds.flatMap((id) => byId.get(id) ?? []);
        if (parts.length === 0) return null;
        const { score, verdict } = rateOutfit(parts, rated, {
          occasion: row.occasion ?? 'casual',
          limit: 1,
          preferredColors,
          avoidedColors,
          taste,
          today: new Date().toISOString().slice(0, 10),
        });
        return { score, verdict };
      })(),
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
