import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';

@Controller('health')
export class HealthController {
  constructor(@Inject(DB) private readonly db: Database) {}

  // Is the process alive? Deliberately does not touch the database.
  @Get()
  getHealth(): { status: string } {
    return { status: 'ok' };
  }

  // Can the app do real work?
  @Get('ready')
  async getReady(): Promise<{ status: string }> {
    try {
      await this.db.execute(sql`select 1`);
    } catch {
      throw new ServiceUnavailableException('Database is unavailable');
    }
    return { status: 'ok' };
  }
}
