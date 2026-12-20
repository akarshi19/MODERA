import {
  BadRequestException,
  Controller,
  HttpCode,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { SessionGuard } from '../auth/session.guard.js';
import { CutoutService } from './cutout.service.js';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

@Controller()
@UseGuards(SessionGuard)
export class CutoutController {
  constructor(private readonly cutout: CutoutService) {}

  // Nothing is stored: the photo comes in, a mask goes out.
  @Post('wardrobe/cutout-mask')
  @HttpCode(200)
  @UseInterceptors(
    FileInterceptor('photo', {
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0 },
    }),
  )
  async mask(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (!file)
      throw new BadRequestException('Send a file in the "photo" field');
    response.set('Cache-Control', 'private, no-store');
    return new StreamableFile(await this.cutout.mask(file.buffer), {
      type: 'image/png',
    });
  }
}
