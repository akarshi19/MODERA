import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ProfileModule } from '../profile/profile.js';
import { WardrobeModule } from '../wardrobe/wardrobe.module.js';
import { OutfitsController } from './outfits.controller.js';
import { OutfitsService } from './outfits.service.js';

@Module({
  imports: [AuthModule, WardrobeModule, ProfileModule],
  controllers: [OutfitsController],
  providers: [OutfitsService],
})
export class OutfitsModule {}
