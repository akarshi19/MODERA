import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { ConfigModule } from './config/config.module.js';
import { CutoutModule } from './cutout/cutout.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { ProfileModule } from './profile/profile.js';
import { OutfitsModule } from './outfits/outfits.module.js';
import { WardrobeModule } from './wardrobe/wardrobe.module.js';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    HealthModule,
    AuthModule,
    WardrobeModule,
    CutoutModule,
    OutfitsModule,
    ProfileModule,
  ],
})
export class AppModule {}
