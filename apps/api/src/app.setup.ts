import { INestApplication } from '@nestjs/common';
import { originCheck } from './common/origin-check.js';
import { ProblemFilter } from './common/problem.filter.js';
import { ENV } from './config/config.module.js';
import type { Env } from './config/env.js';

export function configureApp(app: INestApplication) {
  app.setGlobalPrefix('api/v1');
  app.use(originCheck(app.get<Env>(ENV).ALLOWED_ORIGINS));
  app.useGlobalFilters(new ProblemFilter());
  // Lets the database pool close cleanly on Ctrl+C or a redeploy.
  app.enableShutdownHooks();
}
