import { defineConfig } from 'drizzle-kit';
import { loadEnvFile } from './src/config/env.js';

loadEnvFile();

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/database/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
