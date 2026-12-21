import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  and,
  arrayContains,
  asc,
  count,
  desc,
  eq,
  ilike,
  isNotNull,
  isNull,
  max,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { DB, type Database } from '../database/database.module.js';
import {
  categories,
  customColors,
  itemPhotos,
  wardrobeItems as items,
  wearLogs,
} from '../database/schema.js';
import { processImage } from '../storage/process-image.js';
import { StorageService } from '../storage/storage.service.js';
import {
  COLORS,
  type CreateCategoryInput,
  type CreateColorInput,
  type CreateItemInput,
  type ListItemsQuery,
  type UpdateItemInput,
} from './wardrobe.schemas.js';

const NOT_FOUND = 'Item not found';

@Injectable()
export class WardrobeService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly storage: StorageService,
  ) {}

  // The shared categories and the person's own.
  async listCategories(userId: string) {
    const rows = await this.db
      .select()
      .from(categories)
      .where(or(isNull(categories.userId), eq(categories.userId, userId)))
      .orderBy(asc(categories.id));
    return rows.map(toCategory);
  }

  async createCategory(userId: string, input: CreateCategoryInput) {
    const existing = await this.listCategories(userId);
    const taken = (value: string) => value.toLowerCase();
    if (existing.some((c) => taken(c.name) === taken(input.name))) {
      throw new ConflictException('You already have a category with that name');
    }
    // The slug must be unique across everyone, so a clash gets a number.
    const base =
      input.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'category';
    const slugs = new Set(
      (await this.db.select({ slug: categories.slug }).from(categories)).map(
        (row) => row.slug,
      ),
    );
    let slug = base;
    for (let n = 2; slugs.has(slug); n++) slug = `${base}-${n}`;
    const [row] = await this.db
      .insert(categories)
      .values({ name: input.name, slot: input.slot, slug, userId })
      .returning();
    return toCategory(row!);
  }

  async removeCategory(userId: string, id: number) {
    const [own] = await this.db
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.id, id), eq(categories.userId, userId)));
    if (!own) throw new NotFoundException('Category not found');
    const [{ used }] = await this.db
      .select({ used: count() })
      .from(items)
      .where(eq(items.categoryId, id));
    if (used > 0) {
      throw new ConflictException(
        `${used} item${used === 1 ? ' uses' : 's use'} this category. Move them first.`,
      );
    }
    await this.db.delete(categories).where(eq(categories.id, id));
  }

  listColors(userId: string) {
    return this.db
      .select({
        id: customColors.id,
        name: customColors.name,
        hex: customColors.hex,
      })
      .from(customColors)
      .where(eq(customColors.userId, userId))
      .orderBy(asc(customColors.createdAt));
  }

  async createColor(userId: string, input: CreateColorInput) {
    if ((COLORS as readonly string[]).includes(input.name)) {
      throw new ConflictException('That colour is already in the palette');
    }
    const inserted = await this.db
      .insert(customColors)
      .values({ userId, name: input.name, hex: input.hex.toLowerCase() })
      .onConflictDoNothing()
      .returning({
        id: customColors.id,
        name: customColors.name,
        hex: customColors.hex,
      });
    if (!inserted[0]) throw new ConflictException('You already added that colour');
    return inserted[0];
  }

  async removeColor(userId: string, id: string) {
    const [own] = await this.db
      .select({ name: customColors.name })
      .from(customColors)
      .where(and(eq(customColors.id, id), eq(customColors.userId, userId)));
    if (!own) throw new NotFoundException('Colour not found');
    const [{ used }] = await this.db
      .select({ used: count() })
      .from(items)
      .where(
        and(eq(items.userId, userId), arrayContains(items.colors, [own.name])),
      );
    if (used > 0) {
      throw new ConflictException(
        `${used} item${used === 1 ? ' uses' : 's use'} this colour. Change them first.`,
      );
    }
    await this.db.delete(customColors).where(eq(customColors.id, id));
  }

  // Colours must be in the palette or be one the person added.
  private async requireColors(userId: string, wanted?: string[]) {
    if (!wanted?.length) return;
    const own = new Set((await this.listColors(userId)).map((c) => c.name));
    const unknown = wanted.find(
      (name) => !(COLORS as readonly string[]).includes(name) && !own.has(name),
    );
    if (unknown) throw new UnprocessableEntityException(`Unknown colour: ${unknown}`);
  }

  async list(userId: string, query: ListItemsQuery) {
    // Every condition is added to the ownership check, never instead of it.
    const conditions: (SQL | undefined)[] = [
      eq(items.userId, userId),
      query.deleted ? isNotNull(items.deletedAt) : isNull(items.deletedAt),
    ];
    if (query.q) {
      // Escape the wildcards so that "100%" is searched for literally.
      const pattern = `%${query.q.replace(/[\\%_]/g, '\\$&')}%`;
      conditions.push(
        or(
          ilike(items.name, pattern),
          ilike(items.material, pattern),
          ilike(items.notes, pattern),
        ),
      );
    }
    if (query.categoryId) {
      conditions.push(eq(items.categoryId, query.categoryId));
    }
    if (query.slot) conditions.push(eq(categories.slot, query.slot));
    if (query.color) {
      conditions.push(arrayContains(items.colors, [query.color]));
    }
    if (query.season) {
      conditions.push(arrayContains(items.seasons, [query.season]));
    }
    if (query.occasion) {
      conditions.push(arrayContains(items.occasions, [query.occasion]));
    }
    if (query.material) {
      // The whole word, whatever its capitals.
      conditions.push(sql`lower(${items.material}) = lower(${query.material})`);
    }
    if (query.availability) {
      conditions.push(eq(items.availability, query.availability));
    }
    if (query.favorite !== undefined) {
      conditions.push(eq(items.isFavorite, query.favorite));
    }
    const where = and(...conditions);

    const { select, wears } = this.itemQuery();
    const order = {
      newest: desc(items.createdAt),
      name: asc(items.name),
      lastWorn: sql`${wears.lastWornOn} desc nulls last`,
      wearCount: sql`${wears.wearCount} desc nulls last`,
    }[query.sort];

    const rows = await select
      .where(where)
      .orderBy(order, asc(items.id))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize);
    const [{ total }] = await this.db
      .select({ total: count() })
      .from(items)
      .innerJoin(categories, eq(categories.id, items.categoryId))
      .where(where);

    return {
      data: rows.map(toResponse),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  // Everything the user owns, flattened for the outfit engine.
  async listGarments(userId: string) {
    const rows = await this.itemQuery().select.where(
      and(eq(items.userId, userId), isNull(items.deletedAt)),
    );
    return rows.map(({ item, category, lastWornOn }) => ({
      ...item,
      slot: category.slot,
      category: category.slug,
      hasImage: item.imageId !== null,
      lastWornOn,
    }));
  }

  // Only what the 3D closet needs to draw each item.
  async closet(userId: string) {
    const garments = await this.listGarments(userId);
    const own = new Map(
      (await this.listColors(userId)).map((c) => [c.name, c.hex]),
    );
    const shown = new Map(
      (
        await this.db
          .select({ itemId: itemPhotos.itemId, id: itemPhotos.id })
          .from(itemPhotos)
          .where(
            and(
              eq(itemPhotos.userId, userId),
              eq(itemPhotos.kind, 'closet_display'),
            ),
          )
      ).map((p) => [p.itemId, p.id]),
    );
    return {
      items: garments.map((g) => ({
        id: g.id,
        name: g.name,
        slot: g.slot,
        category: g.category,
        garmentLength: g.garmentLength,
        color: g.colors[0] ?? null,
        // Only for the person's own colours; the palette is known to the page.
        colorHex: own.get(g.colors[0] ?? '') ?? null,
        availability: g.availability,
        isFavorite: g.isFavorite,
        material: g.material,
        occasions: g.occasions,
        // The owner's chosen closet picture, when there is one.
        displayPhotoId: shown.get(g.id) ?? null,
        hasImage: g.hasImage || shown.has(g.id),
        version: shown.get(g.id) ?? g.updatedAt.getTime().toString(),
      })),
    };
  }

  async get(userId: string, id: string) {
    const [row] = await this.itemQuery().select.where(
      and(this.owned(userId, id), isNull(items.deletedAt)),
    );
    if (!row) throw new NotFoundException(NOT_FOUND);
    return toResponse(row);
  }

  async create(userId: string, input: CreateItemInput) {
    await this.requireCategory(userId, input.categoryId);
    await this.requireColors(userId, input.colors);
    const [{ id }] = await this.db
      .insert(items)
      .values({
        ...input,
        userId,
        avoidStyle: input.wearPreference === 'avoid' ? input.avoidStyle : null,
      })
      .returning({ id: items.id });
    return this.get(userId, id);
  }

  async update(userId: string, id: string, input: UpdateItemInput) {
    if (input.categoryId) await this.requireCategory(userId, input.categoryId);
    await this.requireColors(userId, input.colors);
    await this.change(userId, id, {
      ...input,
      // Only an avoided item has a way of being worn.
      ...(input.wearPreference && input.wearPreference !== 'avoid'
        ? { avoidStyle: null }
        : {}),
    });
    return this.get(userId, id);
  }

  async remove(userId: string, id: string) {
    await this.change(userId, id, { deletedAt: new Date() });
  }

  async restore(userId: string, id: string) {
    const restored = await this.db
      .update(items)
      .set({ deletedAt: null })
      .where(this.owned(userId, id))
      .returning({ id: items.id });
    if (!restored.length) throw new NotFoundException(NOT_FOUND);
    return this.get(userId, id);
  }

  async logWear(userId: string, id: string, wornOn: string) {
    await this.get(userId, id);
    await this.db
      .insert(wearLogs)
      .values({ itemId: id, wornOn })
      .onConflictDoNothing();
  }

  async removeWear(userId: string, id: string, wornOn: string) {
    await this.get(userId, id);
    await this.db
      .delete(wearLogs)
      .where(and(eq(wearLogs.itemId, id), eq(wearLogs.wornOn, wornOn)));
  }

  async setImage(
    userId: string,
    id: string,
    source: Buffer,
    cutout?: Buffer,
  ) {
    // Check ownership before doing any work on the file.
    await this.get(userId, id);
    const imageId = randomUUID();
    await this.storage.save(
      userId,
      imageId,
      await processImage(source, cutout),
    );
    // Files first, then the row: a failure leaves a spare file, not a
    // row that points to nothing.
    await this.change(userId, id, {
      imageId,
      imageProcessed: cutout !== undefined,
    });
    return this.get(userId, id);
  }

  async getImage(
    userId: string,
    id: string,
    size: 'display' | 'thumbnail' | 'processed' | 'original',
  ) {
    const [row] = await this.db
      .select({ imageId: items.imageId, processed: items.imageProcessed })
      .from(items)
      .where(this.owned(userId, id));
    if (!row?.imageId) throw new NotFoundException('Photo not found');
    if (size === 'original') {
      // The original keeps its own format, so look for each in turn.
      for (const extension of ['jpg', 'png', 'webp']) {
        try {
          return await this.storage.read(
            userId,
            row.imageId,
            `original.${extension}`,
          );
        } catch {
          // Not this one.
        }
      }
      throw new NotFoundException('Photo not found');
    }
    if (size === 'processed' && !row.processed) {
      throw new NotFoundException('There is no cut-out for this item');
    }
    return this.storage.read(userId, row.imageId, `${size}.webp`);
  }

  private owned(userId: string, id: string) {
    return and(eq(items.id, id), eq(items.userId, userId));
  }

  private async change(
    userId: string,
    id: string,
    values: Partial<typeof items.$inferInsert>,
  ) {
    const changed = await this.db
      .update(items)
      .set(values)
      .where(and(this.owned(userId, id), isNull(items.deletedAt)))
      .returning({ id: items.id });
    if (!changed.length) throw new NotFoundException(NOT_FOUND);
  }

  private async requireCategory(userId: string, id: number) {
    const [found] = await this.db
      .select({ id: categories.id })
      .from(categories)
      .where(
        and(
          eq(categories.id, id),
          or(isNull(categories.userId), eq(categories.userId, userId)),
        ),
      );
    if (!found) throw new UnprocessableEntityException('Unknown category');
  }

  // Items with their category and wear totals, in one query (no N+1).
  private itemQuery() {
    const wears = this.db
      .select({
        itemId: wearLogs.itemId,
        wearCount: count().as('wear_count'),
        lastWornOn: max(wearLogs.wornOn).as('last_worn_on'),
      })
      .from(wearLogs)
      .groupBy(wearLogs.itemId)
      .as('wears');
    const select = this.db
      .select({
        item: items,
        category: categories,
        wearCount: wears.wearCount,
        lastWornOn: wears.lastWornOn,
      })
      .from(items)
      .innerJoin(categories, eq(categories.id, items.categoryId))
      .leftJoin(wears, eq(wears.itemId, items.id))
      .$dynamic();
    return { select, wears };
  }
}

// The person's id is not sent back; "custom" says it is their own.
function toCategory(row: typeof categories.$inferSelect) {
  const { userId, ...category } = row;
  return { ...category, custom: userId !== null };
}

function toResponse(row: {
  item: typeof items.$inferSelect;
  category: typeof categories.$inferSelect;
  wearCount: number | null;
  lastWornOn: string | null;
}) {
  // Internal columns are left out of what the client sees.
  const {
    userId: _userId,
    categoryId: _categoryId,
    deletedAt: _deletedAt,
    imageId,
    ...item
  } = row.item; // item still holds imageProcessed, which the client may see
  return {
    ...item,
    category: toCategory(row.category),
    hasImage: imageId !== null,
    wearCount: row.wearCount ?? 0,
    lastWornOn: row.lastWornOn,
  };
}
