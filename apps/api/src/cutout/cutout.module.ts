import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CutoutController } from './cutout.controller.js';
import { CutoutService } from './cutout.service.js';

@Module({
  imports: [AuthModule],
  controllers: [CutoutController],
  providers: [CutoutService],
})
export class CutoutModule {}
