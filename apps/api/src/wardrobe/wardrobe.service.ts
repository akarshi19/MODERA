import {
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
  wardrobeItems as items,
  wearLogs,
} from '../database/schema.js';
import { processImage } from '../storage/process-image.js';
import { StorageService } from '../storage/storage.service.js';
import type {
  CreateItemInput,
  ListItemsQuery,
  UpdateItemInput,
} from './wardrobe.schemas.js';

const NOT_FOUND = 'Item not found';

@Injectable()
export class WardrobeService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly storage: StorageService,
  ) {}

  listCategories() {
    return this.db.select().from(categories).orderBy(asc(categories.id));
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
          ilike(items.brand, pattern),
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

  async get(userId: string, id: string) {
    const [row] = await this.itemQuery().select.where(
      and(this.owned(userId, id), isNull(items.deletedAt)),
    );
    if (!row) throw new NotFoundException(NOT_FOUND);
    return toResponse(row);
  }

  async create(userId: string, input: CreateItemInput) {
    await this.requireCategory(input.categoryId);
    const [{ id }] = await this.db
      .insert(items)
      .values({ ...input, userId })
      .returning({ id: items.id });
    return this.get(userId, id);
  }

  async update(userId: string, id: string, input: UpdateItemInput) {
    if (input.categoryId) await this.requireCategory(input.categoryId);
    await this.change(userId, id, input);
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

  async setImage(userId: string, id: string, source: Buffer) {
    // Check ownership before doing any work on the file.
    await this.get(userId, id);
    const imageId = randomUUID();
    await this.storage.save(userId, imageId, await processImage(source));
    // Files first, then the row: a failure leaves a spare file, not a
    // row that points to nothing.
    await this.change(userId, id, { imageId });
    return this.get(userId, id);
  }

  async getImage(userId: string, id: string, size: 'display' | 'thumbnail') {
    const [row] = await this.db
      .select({ imageId: items.imageId })
      .from(items)
      .where(this.owned(userId, id));
    if (!row?.imageId) throw new NotFoundException('Photo not found');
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

  private async requireCategory(id: number) {
    const [found] = await this.db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, id));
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
  } = row.item;
  return {
    ...item,
    category: row.category,
    hasImage: imageId !== null,
    wearCount: row.wearCount ?? 0,
    lastWornOn: row.lastWornOn,
  };
}
