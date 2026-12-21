import {
  Body,
  Controller,
  Get,
  Inject,
  Injectable,
  Module,
  Patch,
  UnprocessableEntityException,
  UseGuards,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { AuthModule } from '../auth/auth.module.js';
import type { AuthContext } from '../auth/auth.service.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DB, type Database } from '../database/database.module.js';
import { profiles } from '../database/schema.js';
import { COLORS } from '../wardrobe/wardrobe.schemas.js';

const text = (max: number) => z.string().trim().max(max).nullable();
const colors = z.array(z.enum(COLORS)).max(COLORS.length);
const money = z.number().int().min(0).max(10_000_000).nullable();

const updateSchema = z
  .strictObject({
    heightIn: z.number().min(20).max(100).nullable(),
    bodyShape: text(40),
    // One or more of fitted, regular, relaxed, joined by commas.
    fitPreference: z
      .string()
      .regex(/^(fitted|regular|relaxed)(,(fitted|regular|relaxed)){0,2}$/)
      .nullable(),
    skinTone: text(40),
    undertone: z.enum(['warm', 'cool', 'neutral']).nullable(),
    preferredStyles: z.array(z.string().trim().min(1).max(30)).max(12),
    preferredColors: colors,
    avoidedColors: colors,
    budgetMin: money,
    budgetMax: money,
    lifestyleNotes: text(500),
    homeCity: text(80),
  })
  .partial();
type ProfileInput = z.infer<typeof updateSchema>;

const EMPTY = {
  heightIn: null,
  bodyShape: null,
  fitPreference: null,
  skinTone: null,
  undertone: null,
  preferredStyles: [] as string[],
  preferredColors: [] as string[],
  avoidedColors: [] as string[],
  budgetMin: null,
  budgetMax: null,
  lifestyleNotes: null,
  homeCity: null,
};

@Injectable()
export class ProfileService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async get(userId: string) {
    const [row] = await this.db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId));
    if (!row) return EMPTY;
    const { userId: _userId, updatedAt: _updatedAt, ...profile } = row;
    return profile;
  }

  async update(userId: string, input: ProfileInput) {
    // Checked against the merged result, since only one end may be sent.
    const next = { ...(await this.get(userId)), ...input };
    if (
      next.budgetMin !== null &&
      next.budgetMax !== null &&
      next.budgetMin > next.budgetMax
    ) {
      throw new UnprocessableEntityException(
        'Minimum budget is larger than the maximum',
      );
    }
    await this.db
      .insert(profiles)
      .values({ ...next, userId })
      .onConflictDoUpdate({
        target: profiles.userId,
        set: { ...next, updatedAt: new Date() },
      });
    return next;
  }
}

@Controller('profile')
@UseGuards(SessionGuard)
export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  @Get()
  get(@CurrentAuth() { user }: AuthContext) {
    return this.profile.get(user.id);
  }

  @Patch()
  update(
    @CurrentAuth() { user }: AuthContext,
    @Body(new ZodValidationPipe(updateSchema)) body: ProfileInput,
  ) {
    return this.profile.update(user.id, body);
  }
}

@Module({
  imports: [AuthModule],
  controllers: [ProfileController],
  providers: [ProfileService],
  exports: [ProfileService],
})
export class ProfileModule {}
