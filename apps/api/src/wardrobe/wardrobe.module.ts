import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { StorageService } from '../storage/storage.service.js';
import { ClosetSettingsController, ClosetSettingsService } from './closet-settings.js';
import { ImagePromptService } from './image-prompt.service.js';
import { PhotosController } from './photos.controller.js';
import { PhotosService } from './photos.service.js';
import { WardrobeController } from './wardrobe.controller.js';
import { WardrobeService } from './wardrobe.service.js';

@Module({
  imports: [AuthModule],
  controllers: [WardrobeController, PhotosController, ClosetSettingsController],
  providers: [
    WardrobeService,
    PhotosService,
    ImagePromptService,
    StorageService,
    ClosetSettingsService,
  ],
  exports: [WardrobeService],
})
export class WardrobeModule {}
