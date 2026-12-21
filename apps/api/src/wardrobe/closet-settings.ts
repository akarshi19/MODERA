import { Body, Controller, Get, HttpCode, Inject, Injectable, Put, UseGuards } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AuthContext } from '../auth/auth.service.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DB, type Database } from '../database/database.module.js';
import { closetSettings } from '../database/schema.js';

// The sections of the 3D closet, as the web app names them.
const ZONE = z.enum([
  'left',
  'bottoms',
  'sets',
  'long',
  'drawers',
  'display',
  'bags',
  'right',
  'shoes',
]);

// What each section shows, and the order it is in.
export const closetSettingsSchema = z.strictObject({
  filters: z.partialRecord(ZONE, z.array(z.string().max(60)).max(100)),
  arrange: z.partialRecord(
    ZONE,
    z.strictObject({
      sort: z.enum(['light', 'dark', 'short', 'long', 'manual']),
      order: z.array(z.uuid()).max(2000).optional(),
    }),
  ),
});
export type ClosetSettings = z.infer<typeof closetSettingsSchema>;

@Injectable()
export class ClosetSettingsService {
  constructor(@Inject(DB) private readonly db: Database) {}

  // null until the person has arranged something.
  async get(userId: string) {
    const [row] = await this.db
      .select({ settings: closetSettings.settings })
      .from(closetSettings)
      .where(eq(closetSettings.userId, userId));
    return { settings: (row?.settings ?? null) as ClosetSettings | null };
  }

  async save(userId: string, settings: ClosetSettings) {
    await this.db
      .insert(closetSettings)
      .values({ userId, settings })
      .onConflictDoUpdate({
        target: closetSettings.userId,
        set: { settings, updatedAt: new Date() },
      });
  }
}

// Kept with the account, so the closet looks the same on every device.
@Controller('closet/settings')
@UseGuards(SessionGuard)
export class ClosetSettingsController {
  constructor(private readonly service: ClosetSettingsService) {}

  @Get()
  get(@CurrentAuth() { user }: AuthContext) {
    return this.service.get(user.id);
  }

  @Put()
  @HttpCode(204)
  save(
    @CurrentAuth() { user }: AuthContext,
    @Body(new ZodValidationPipe(closetSettingsSchema)) body: ClosetSettings,
  ) {
    return this.service.save(user.id, body);
  }
}
