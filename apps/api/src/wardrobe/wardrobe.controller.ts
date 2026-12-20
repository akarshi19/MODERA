import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import type { AuthContext } from '../auth/auth.service.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  type CreateCategoryInput,
  createCategorySchema,
  type CreateColorInput,
  createColorSchema,
  type CreateItemInput,
  createItemSchema,
  dateSchema,
  type EnhancePromptQuery,
  enhancePromptSchema,
  imageSizeSchema,
  type ListItemsQuery,
  listItemsSchema,
  type UpdateItemInput,
  updateItemSchema,
} from './wardrobe.schemas.js';
import { ImagePromptService } from './image-prompt.service.js';
import { WardrobeService } from './wardrobe.service.js';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

// Copies are WebP; the original is whatever the user uploaded.
function contentType(size: string, data: Buffer) {
  if (size !== 'original') return 'image/webp';
  if (data[0] === 0x89) return 'image/png';
  if (data[0] === 0xff) return 'image/jpeg';
  return 'image/webp';
}

@Controller()
@UseGuards(SessionGuard)
export class WardrobeController {
  constructor(
    private readonly wardrobe: WardrobeService,
    private readonly prompts: ImagePromptService,
  ) {}

  // The image-editing prompt for the ChatGPT hand-off, written for the kind of
  // item being added. Nothing is sent anywhere.
  @Get('wardrobe/enhance-prompt')
  enhancePrompt(
    @Query(new ZodValidationPipe(enhancePromptSchema)) query: EnhancePromptQuery,
  ) {
    return this.prompts.build(query.category, query);
  }

  @Get('categories')
  categories(@CurrentAuth() { user }: AuthContext) {
    return this.wardrobe.listCategories(user.id);
  }

  @Post('categories')
  createCategory(
    @CurrentAuth() { user }: AuthContext,
    @Body(new ZodValidationPipe(createCategorySchema)) body: CreateCategoryInput,
  ) {
    return this.wardrobe.createCategory(user.id, body);
  }

  @Delete('categories/:id')
  @HttpCode(204)
  removeCategory(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.wardrobe.removeCategory(user.id, id);
  }

  @Get('colors')
  colors(@CurrentAuth() { user }: AuthContext) {
    return this.wardrobe.listColors(user.id);
  }

  @Post('colors')
  createColor(
    @CurrentAuth() { user }: AuthContext,
    @Body(new ZodValidationPipe(createColorSchema)) body: CreateColorInput,
  ) {
    return this.wardrobe.createColor(user.id, body);
  }

  @Delete('colors/:id')
  @HttpCode(204)
  removeColor(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.wardrobe.removeColor(user.id, id);
  }

  @Get('closet')
  closet(@CurrentAuth() { user }: AuthContext) {
    return this.wardrobe.closet(user.id);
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
    // "photo" is the original; "processed" is its optional transparent cut-out.
    FileFieldsInterceptor(
      [
        { name: 'photo', maxCount: 1 },
        { name: 'processed', maxCount: 1 },
      ],
      { limits: { fileSize: MAX_UPLOAD_BYTES, files: 2, fields: 0 } },
    ),
  )
  setImage(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles()
    files:
      | { photo?: Express.Multer.File[]; processed?: Express.Multer.File[] }
      | undefined,
  ) {
    const photo = files?.photo?.[0];
    if (!photo)
      throw new BadRequestException('Send a file in the "photo" field');
    return this.wardrobe.setImage(
      user.id,
      id,
      photo.buffer,
      files?.processed?.[0]?.buffer,
    );
  }

  @Get('wardrobe/items/:id/image')
  async getImage(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('size', new ZodValidationPipe(imageSizeSchema))
    size: 'display' | 'thumbnail' | 'processed' | 'original',
    @Res({ passthrough: true }) response: Response,
  ) {
    const data = await this.wardrobe.getImage(user.id, id, size);
    // Private: shared caches must not keep a user's photos.
    response.set('Cache-Control', 'private, no-cache');
    return new StreamableFile(data, { type: contentType(size, data) });
  }
}
