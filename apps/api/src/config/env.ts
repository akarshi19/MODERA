import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  // Web addresses allowed to send state-changing requests, comma separated.
  ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:3100')
    .transform((list) => list.split(',').map((origin) => origin.trim())),
  ALLOW_REGISTRATION: z.stringbool().default(true),
  // Where photos are kept, relative to the folder the API runs in.
  STORAGE_DIR: z.string().min(1).default('uploads'),
  // Where the background-removal model is kept once downloaded.
  MODEL_DIR: z.string().min(1).default('models'),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    // Names and reasons only: values may be secrets.
    const problems = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration. ${problems}`);
  }
  return result.data;
}

// Loads the nearest .env at or above the working directory. Variables that are
// already set (as on a hosting service) take priority over the file.
export function loadEnvFile(start = process.cwd()): void {
  let directory = start;
  while (true) {
    const file = join(directory, '.env');
    if (existsSync(file)) {
      process.loadEnvFile(file);
      return;
    }
    const parent = dirname(directory);
    if (parent === directory) return;
    directory = parent;
  }
}
