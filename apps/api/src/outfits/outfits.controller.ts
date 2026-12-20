import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import type { AuthContext } from '../auth/auth.service.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { OCCASIONS, SEASONS } from '../wardrobe/wardrobe.schemas.js';
import { OutfitsService } from './outfits.service.js';

const reaction = z.union([z.literal(1), z.literal(-1)]);

const generateSchema = z.strictObject({
  occasion: z.enum(OCCASIONS),
  season: z.enum(SEASONS).optional(),
  limit: z.number().int().min(1).max(10).default(5),
});
const saveSchema = z.strictObject({
  itemIds: z
    .array(z.uuid())
    .min(1)
    .max(8)
    .transform((ids) => [...new Set(ids)]),
  occasion: z.enum(OCCASIONS).optional(),
  reaction: reaction.optional(),
  // False records an opinion without adding it to the saved list.
  isSaved: z.boolean().default(true),
});
const rateSchema = z.strictObject({
  itemIds: z.array(z.uuid()).min(1).max(8),
  occasion: z.enum(OCCASIONS).default('casual'),
  season: z.enum(SEASONS).optional(),
});
const feedbackSchema = z.strictObject({ reaction });

export type GenerateInput = z.infer<typeof generateSchema>;
export type RateInput = z.infer<typeof rateSchema>;
export type SaveInput = z.infer<typeof saveSchema>;

@Controller('outfits')
@UseGuards(SessionGuard)
export class OutfitsController {
  constructor(private readonly outfits: OutfitsService) {}

  @Post('generate')
  @HttpCode(200)
  generate(
    @CurrentAuth() { user }: AuthContext,
    @Body(new ZodValidationPipe(generateSchema)) body: GenerateInput,
  ) {
    return this.outfits.generate(user.id, body);
  }

  // The stylist's opinion of an outfit the person put together.
  @Post('rate')
  @HttpCode(200)
  rateOwn(
    @CurrentAuth() { user }: AuthContext,
    @Body(new ZodValidationPipe(rateSchema)) body: RateInput,
  ) {
    return this.outfits.rateOwn(user.id, body);
  }

  @Get('taste')
  taste(@CurrentAuth() { user }: AuthContext) {
    return this.outfits.taste(user.id);
  }

  @Get()
  list(@CurrentAuth() { user }: AuthContext) {
    return this.outfits.list(user.id);
  }

  @Post()
  save(
    @CurrentAuth() { user }: AuthContext,
    @Body(new ZodValidationPipe(saveSchema)) body: SaveInput,
  ) {
    return this.outfits.save(user.id, body);
  }

  @Put(':id/feedback')
  @HttpCode(204)
  rate(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(feedbackSchema)) body: { reaction: 1 | -1 },
  ) {
    return this.outfits.rate(user.id, id, body.reaction);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.outfits.remove(user.id, id);
  }
}
