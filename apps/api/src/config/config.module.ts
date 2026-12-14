import { Global, Module } from '@nestjs/common';
import { loadEnvFile, parseEnv } from './env.js';

export const ENV = Symbol('ENV');

@Global()
@Module({
  providers: [
    {
      provide: ENV,
      useFactory: () => {
        loadEnvFile();
        return parseEnv(process.env);
      },
    },
  ],
  exports: [ENV],
})
export class ConfigModule {}
