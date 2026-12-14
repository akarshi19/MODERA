import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import type { AuthContext } from '../auth/auth.service.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  type CreateItemInput,
  createItemSchema,
  dateSchema,
  imageSizeSchema,
  type ListItemsQuery,
  listItemsSchema,
  type UpdateItemInput,
  updateItemSchema,
} from './wardrobe.schemas.js';
import { WardrobeService } from './wardrobe.service.js';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

@Controller()
@UseGuards(SessionGuard)
export class WardrobeController {
  constructor(private readonly wardrobe: WardrobeService) {}

  @Get('categories')
  categories() {
    return this.wardrobe.listCategories();
  }

  @Get('wardrobe/items')
  list(
    @CurrentAuth() { user }: AuthContext,
    @Query(new ZodValidationPipe(listItemsSchema)) query: ListItemsQuery,
  ) {
    return this.wardrobe.list(user.id, query);
  }

  @Post('wardrobe/items')
  create(
    @CurrentAuth() { user }: AuthContext,
    @Body(new ZodValidationPipe(createItemSchema)) body: CreateItemInput,
  ) {
    return this.wardrobe.create(user.id, body);
  }

  @Get('wardrobe/items/:id')
  get(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.wardrobe.get(user.id, id);
  }

  @Patch('wardrobe/items/:id')
  update(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateItemSchema)) body: UpdateItemInput,
  ) {
    return this.wardrobe.update(user.id, id, body);
  }

  @Delete('wardrobe/items/:id')
  @HttpCode(204)
  remove(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.wardrobe.remove(user.id, id);
  }

  @Post('wardrobe/items/:id/restore')
  @HttpCode(200)
  restore(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.wardrobe.restore(user.id, id);
  }

  @Put('wardrobe/items/:id/wears/:date')
  @HttpCode(204)
  logWear(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('date', new ZodValidationPipe(dateSchema)) date: string,
  ) {
    return this.wardrobe.logWear(user.id, id, date);
  }

  @Delete('wardrobe/items/:id/wears/:date')
  @HttpCode(204)
  removeWear(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('date', new ZodValidationPipe(dateSchema)) date: string,
  ) {
    return this.wardrobe.removeWear(user.id, id, date);
  }

  @Put('wardrobe/items/:id/image')
  @UseInterceptors(
    FileInterceptor('photo', {
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0 },
    }),
  )
  setImage(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file)
      throw new BadRequestException('Send a file in the "photo" field');
    return this.wardrobe.setImage(user.id, id, file.buffer);
  }

  @Get('wardrobe/items/:id/image')
  async getImage(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('size', new ZodValidationPipe(imageSizeSchema))
    size: 'display' | 'thumbnail',
    @Res({ passthrough: true }) response: Response,
  ) {
    const data = await this.wardrobe.getImage(user.id, id, size);
    // Private: shared caches must not keep a user's photos.
    response.set('Cache-Control', 'private, no-cache');
    return new StreamableFile(data, { type: 'image/webp' });
  }
}
