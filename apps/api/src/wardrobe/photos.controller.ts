import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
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
import { PhotosService, type PhotoSize } from './photos.service.js';
import { imageSizeSchema, photoNoteSchema } from './wardrobe.schemas.js';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

type Upload = { photo?: Express.Multer.File[]; processed?: Express.Multer.File[] };

const uploads = () =>
  FileFieldsInterceptor(
    [
      { name: 'photo', maxCount: 1 },
      { name: 'processed', maxCount: 1 },
    ],
    { limits: { fileSize: MAX_UPLOAD_BYTES, files: 2, fields: 2 } },
  );

function contentType(size: string, data: Buffer) {
  if (size !== 'original') return 'image/webp';
  if (data[0] === 0x89) return 'image/png';
  if (data[0] === 0xff) return 'image/jpeg';
  return 'image/webp';
}

@Controller('wardrobe/items/:id')
@UseGuards(SessionGuard)
export class PhotosController {
  constructor(private readonly photos: PhotosService) {}

  @Get('photos')
  list(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.photos.list(user.id, id);
  }

  // A photo of the owner wearing or using the item. Private, never cut out and
  // never sent anywhere.
  @Post('photos')
  @UseInterceptors(uploads())
  addWearing(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() files: Upload | undefined,
    @Body() body?: { note?: unknown },
  ) {
    const photo = files?.photo?.[0];
    if (!photo) throw new BadRequestException('Send a file in the "photo" field');
    const note = photoNoteSchema.safeParse(body?.note);
    if (!note.success) throw new BadRequestException('The note is too long');
    return this.photos.addWearing(user.id, id, photo.buffer, note.data);
  }

  @Get('photos/:photoId')
  async getImage(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
    @Query('size', new ZodValidationPipe(imageSizeSchema)) size: PhotoSize,
    @Res({ passthrough: true }) response: Response,
  ) {
    const data = await this.photos.getImage(user.id, id, photoId, size);
    response.set('Cache-Control', 'private, no-cache');
    return new StreamableFile(data, { type: contentType(size, data) });
  }

  @Delete('photos/:photoId')
  @HttpCode(204)
  remove(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
  ) {
    return this.photos.remove(user.id, id, photoId);
  }

  // The picture that stands for the item in the 3D closet: a new upload...
  @Put('closet-display')
  @UseInterceptors(uploads())
  setDisplay(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() files: Upload | undefined,
  ) {
    const photo = files?.photo?.[0];
    if (!photo) throw new BadRequestException('Send a file in the "photo" field');
    return this.photos.setDisplay(
      user.id,
      id,
      photo.buffer,
      files?.processed?.[0]?.buffer,
    );
  }

  // ...or one of the item's own pictures, used without copying any file.
  @Put('closet-display/from/:photoId')
  setDisplayFrom(
    @CurrentAuth() { user }: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
  ) {
    return this.photos.setDisplayFrom(user.id, id, photoId);
  }
}
