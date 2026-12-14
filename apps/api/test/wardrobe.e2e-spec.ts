import { PGlite } from '@electric-sql/pglite';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { ENV } from '../src/config/config.module.js';
import { parseEnv } from '../src/config/env.js';
import { DB } from '../src/database/database.module.js';
import * as schema from '../src/database/schema.js';

const ITEMS = '/api/v1/wardrobe/items';

describe('Wardrobe (e2e)', () => {
  let app: INestApplication<App>;
  let storage: string;
  let asha: string;
  let ben: string;
  let itemId: string;
  const client = new PGlite();
  const db = drizzle(client, { schema });
  const server = () => request(app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  const register = async (email: string) => {
    const response = await server()
      .post('/api/v1/auth/register')
      .send({
        email,
        password: 'a long password',
        displayName: 'Test',
        client: 'mobile',
      })
      .expect(201);
    return response.body.token as string;
  };

  beforeAll(async () => {
    await migrate(db, { migrationsFolder: 'drizzle' });
    storage = await mkdtemp(join(tmpdir(), 'modera-'));
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ENV)
      .useValue(
        parseEnv({
          DATABASE_URL: 'postgresql://u:p@127.0.0.1:1/x',
          STORAGE_DIR: storage,
        }),
      )
      .overrideProvider(DB)
      .useValue(db)
      .compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    asha = await register('asha@example.com');
    ben = await register('ben@example.com');
  });

  afterAll(async () => {
    await app.close();
    await client.close();
    await rm(storage, { recursive: true, force: true });
  });

  it('needs a logged-in user', () => server().get(ITEMS).expect(401));

  it('creates an item with database defaults', async () => {
    const response = await server()
      .post(ITEMS)
      .set(as(asha))
      .send({ name: 'Navy kurta', categoryId: 4, colors: ['navy'] })
      .expect(201);
    itemId = response.body.id;
    expect(response.body).toMatchObject({
      formality: 3,
      availability: 'available',
      wearCount: 0,
      hasImage: false,
      category: { name: 'Kurta', slot: 'top' },
    });
    expect(response.body).not.toHaveProperty('userId');
  });

  it('rejects unknown categories, colours and fields', async () => {
    for (const body of [
      { name: 'x', categoryId: 999 },
      { name: 'x', categoryId: 1, colors: ['rainbow'] },
      { name: 'x', categoryId: 1, userId: 'someone' },
    ]) {
      await server().post(ITEMS).set(as(asha)).send(body).expect(422);
    }
  });

  it('changes only the fields that were sent', async () => {
    const response = await server()
      .patch(`${ITEMS}/${itemId}`)
      .set(as(asha))
      .send({ formality: 4 })
      .expect(200);
    expect(response.body).toMatchObject({ formality: 4, colors: ['navy'] });
  });

  it('hides one user’s items from another', async () => {
    const list = await server().get(ITEMS).set(as(ben)).expect(200);
    expect(list.body.total).toBe(0);
    const url = `${ITEMS}/${itemId}`;
    await server().get(url).set(as(ben)).expect(404);
    await server().patch(url).set(as(ben)).send({ name: 'x' }).expect(404);
    await server().delete(url).set(as(ben)).expect(404);
    await server().post(`${url}/restore`).set(as(ben)).expect(404);
    await server().put(`${url}/wears/2026-12-01`).set(as(ben)).expect(404);
  });

  it('filters and searches', async () => {
    const total = async (query: string) =>
      (await server().get(`${ITEMS}?${query}`).set(as(asha)).expect(200)).body
        .total;
    expect(await total('color=navy&slot=top&q=KURTA')).toBe(1);
    expect(await total('color=red')).toBe(0);
    expect(await total('q=%25')).toBe(0);
    expect(await total('sort=wearCount')).toBe(1);
  });

  it('counts a day worn only once', async () => {
    const url = `${ITEMS}/${itemId}`;
    await server().put(`${url}/wears/2026-12-01`).set(as(asha)).expect(204);
    await server().put(`${url}/wears/2026-12-01`).set(as(asha)).expect(204);
    await server().put(`${url}/wears/yesterday`).set(as(asha)).expect(422);
    const item = await server().get(url).set(as(asha)).expect(200);
    expect(item.body).toMatchObject({
      wearCount: 1,
      lastWornOn: '2026-12-01',
    });
  });

  it('keeps the original photo and strips metadata from copies', async () => {
    const photo = await sharp({
      create: { width: 900, height: 600, channels: 3, background: '#123' },
    })
      .withExif({ IFD0: { Copyright: 'private' } })
      .jpeg()
      .toBuffer();
    const url = `${ITEMS}/${itemId}/image`;
    await server()
      .put(url)
      .set(as(asha))
      .attach('photo', photo, 'me.jpg')
      .expect(200);

    const files = await readdir(storage, { recursive: true });
    const original = files.find((file) => file.endsWith('original.jpg'));
    expect(await readFile(join(storage, original!))).toEqual(photo);

    const thumbnail = await server()
      .get(`${url}?size=thumbnail`)
      .set(as(asha))
      .expect('Content-Type', 'image/webp')
      .expect(200);
    const info = await sharp(thumbnail.body as Buffer).metadata();
    expect(info.width).toBe(400);
    expect(info.exif).toBeUndefined();

    await server().get(url).set(as(ben)).expect(404);
  });

  it('rejects a file that is not really a photo', () => {
    return server()
      .put(`${ITEMS}/${itemId}/image`)
      .set(as(asha))
      .attach('photo', Buffer.from('<html></html>'), 'photo.jpg')
      .expect(415);
  });

  it('rejects a file over 10 MB', () => {
    return server()
      .put(`${ITEMS}/${itemId}/image`)
      .set(as(asha))
      .attach('photo', Buffer.alloc(10 * 1024 * 1024 + 1), 'big.jpg')
      .expect(413);
  });

  it('soft deletes and restores', async () => {
    const url = `${ITEMS}/${itemId}`;
    await server().delete(url).set(as(asha)).expect(204);
    await server().get(url).set(as(asha)).expect(404);
    const deleted = await server()
      .get(`${ITEMS}?deleted=true`)
      .set(as(asha))
      .expect(200);
    expect(deleted.body.total).toBe(1);
    await server().post(`${url}/restore`).set(as(asha)).expect(200);
  });
});
