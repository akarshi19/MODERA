import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { StorageService } from '../storage/storage.service.js';
import { WardrobeController } from './wardrobe.controller.js';
import { WardrobeService } from './wardrobe.service.js';

@Module({
  imports: [AuthModule],
  controllers: [WardrobeController],
  providers: [WardrobeService, StorageService],
  exports: [WardrobeService],
})
export class WardrobeModule {}
