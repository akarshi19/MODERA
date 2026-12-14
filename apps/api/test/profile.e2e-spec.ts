import { PGlite } from '@electric-sql/pglite';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { ENV } from '../src/config/config.module.js';
import { parseEnv } from '../src/config/env.js';
import { DB } from '../src/database/database.module.js';
import * as schema from '../src/database/schema.js';

describe('Profile (e2e)', () => {
  let app: INestApplication<App>;
  const client = new PGlite();
  const db = drizzle(client, { schema });
  const server = () => request(app.getHttpServer());
  const url = '/api/v1/profile';

  const register = async (email: string) => {
    const response = await server().post('/api/v1/auth/register').send({
      email,
      password: 'a long password',
      displayName: 'Test',
      client: 'mobile',
    });
    return { Authorization: `Bearer ${response.body.token}` };
  };

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: 'drizzle' });
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ENV)
      .useValue(parseEnv({ DATABASE_URL: 'postgresql://u:p@127.0.0.1:1/x' }))
      .overrideProvider(DB)
      .useValue(db)
      .compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await client.close();
  });

  it('saves partial updates and keeps each profile private', async () => {
    const asha = await register('asha@example.com');
    const ben = await register('ben@example.com');
    await server()
      .patch(url)
      .set(asha)
      .send({ heightIn: 65, preferredColors: ['navy'], budgetMax: 3000 })
      .expect(200);
    await server()
      .patch(url)
      .set(asha)
      .send({ fitPreference: 'relaxed' })
      .expect(200);

    const mine = await server().get(url).set(asha).expect(200);
    expect(mine.body).toMatchObject({
      heightIn: 65,
      preferredColors: ['navy'],
      fitPreference: 'relaxed',
    });
    const theirs = await server().get(url).set(ben).expect(200);
    expect(theirs.body.heightIn).toBeNull();

    await server().patch(url).set(asha).send({ budgetMin: 5000 }).expect(422);
    await server().patch(url).set(asha).send({ heightIn: 165 }).expect(422);
    await server().get(url).expect(401);
  });
});
