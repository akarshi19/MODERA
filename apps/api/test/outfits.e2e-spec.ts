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

describe('Outfits (e2e)', () => {
  let app: INestApplication<App>;
  const client = new PGlite();
  const db = drizzle(client, { schema });
  const server = () => request(app.getHttpServer());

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

  it('generates, saves and rates outfits, privately', async () => {
    const asha = await register('asha@example.com');
    const ben = await register('ben@example.com');
    // Categories 4, 7 and 26: kurta, jeans, sneakers.
    for (const categoryId of [4, 7, 26]) {
      await server()
        .post('/api/v1/wardrobe/items')
        .set(asha)
        .send({ name: `Item ${categoryId}`, categoryId })
        .expect(201);
    }
    const generate = (who: { Authorization: string }) =>
      server()
        .post('/api/v1/outfits/generate')
        .set(who)
        .send({ occasion: 'casual' })
        .expect(200);

    const suggested = (await generate(asha)).body.outfits;
    expect(suggested).toHaveLength(1);
    const itemIds = suggested[0].items.map((i: { itemId: string }) => i.itemId);
    expect((await generate(ben)).body.outfits).toEqual([]);

    await server()
      .post('/api/v1/outfits')
      .set(ben)
      .send({ itemIds })
      .expect(404);
    const saved = await server()
      .post('/api/v1/outfits')
      .set(asha)
      .send({ itemIds })
      .expect(201);
    const list = await server().get('/api/v1/outfits').set(asha).expect(200);
    expect(list.body[0].items).toHaveLength(3);

    const url = `/api/v1/outfits/${saved.body.id}`;
    await server()
      .put(`${url}/feedback`)
      .set(ben)
      .send({ reaction: -1 })
      .expect(404);
    await server()
      .put(`${url}/feedback`)
      .set(asha)
      .send({ reaction: -1 })
      .expect(204);
    expect((await generate(asha)).body.outfits).toEqual([]);
    await server().delete(url).set(ben).expect(404);
    await server().delete(url).set(asha).expect(204);
  });

  it('rates an outfit the person made, and learns their taste', async () => {
    const dev = await register('dev@example.com');
    const eli = await register('eli2@example.com');
    const ids: string[] = [];
    for (const [categoryId, colors] of [
      [4, ['navy']],
      [7, ['blue']],
    ] as const) {
      const made = await server()
        .post('/api/v1/wardrobe/items')
        .set(dev)
        .send({ name: `Piece ${categoryId}`, categoryId, colors })
        .expect(201);
      ids.push(made.body.id);
    }
    const rate = (who: { Authorization: string }, itemIds: string[]) =>
      server()
        .post('/api/v1/outfits/rate')
        .set(who)
        .send({ itemIds, occasion: 'casual' });

    // Nobody else's items, and nothing without a login.
    await rate(eli, ids).expect(404);
    await server().post('/api/v1/outfits/rate').send({ itemIds: ids }).expect(401);

    const rated = (await rate(dev, ids).expect(200)).body;
    expect(rated.score).toBeGreaterThan(0);
    expect(rated.verdict).toBeTruthy();
    // No shoes in this outfit, so the stylist says so.
    expect(rated.tips.join(' ')).toContain('Add shoes');

    // Liking it teaches the stylist; it shows up in the saved list and taste.
    const saved = await server()
      .post('/api/v1/outfits')
      .set(dev)
      .send({ itemIds: ids, reaction: 1 })
      .expect(201);
    const list = await server().get('/api/v1/outfits').set(dev).expect(200);
    expect(list.body[0].stylist.verdict).toBeTruthy();
    const taste = (await server().get('/api/v1/outfits/taste').set(dev).expect(200)).body;
    expect(taste.rated).toBe(1);
    expect(taste.likedColors).toEqual(expect.arrayContaining(['navy']));
    expect((await server().get('/api/v1/outfits/taste').set(eli).expect(200)).body.rated).toBe(0);
    await server().delete(`/api/v1/outfits/${saved.body.id}`).set(dev).expect(204);
  });
});
