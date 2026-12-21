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
import { CutoutService } from '../src/cutout/cutout.service.js';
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
      // The real model is hundreds of megabytes; the route is tested with a stand-in.
      .overrideProvider(CutoutService)
      .useValue({
        mask: () =>
          sharp(Buffer.alloc(1024 * 1024, 128), {
            raw: { width: 1024, height: 1024, channels: 1 },
          })
            .png()
            .toBuffer(),
      })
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

  it('stores how and where a garment is worn, and its material', async () => {
    const cara = await register('cara@example.com');
    const response = await server()
      .post(ITEMS)
      .set(as(cara))
      .send({
        name: 'Fleece',
        categoryId: 1,
        wearContext: 'homewear',
        wearPreference: 'avoid',
        avoidStyle: 'inner',
        material: 'wool',
      })
      .expect(201);
    expect(response.body).toMatchObject({
      wearContext: 'homewear',
      wearPreference: 'avoid',
      avoidStyle: 'inner',
      material: 'wool',
    });
    // Moving away from "avoid" clears how it would have been worn.
    const loved = await server()
      .patch(`${ITEMS}/${response.body.id}`)
      .set(as(cara))
      .send({ wearPreference: 'love' })
      .expect(200);
    expect(loved.body.avoidStyle).toBeNull();
    // An avoided item must say how it would be worn.
    await server()
      .post(ITEMS)
      .set(as(cara))
      .send({ name: 'x', categoryId: 1, wearPreference: 'avoid' })
      .expect(422);
  });

  it('lets a person add colours and categories of their own', async () => {
    const cara = await register('cara2@example.com');
    const colors = '/api/v1/colors';
    const categories = '/api/v1/categories';
    const teal = await server()
      .post(colors)
      .set(as(cara))
      .send({ name: 'Teal', hex: '#008080' })
      .expect(201);
    expect(teal.body).toMatchObject({ name: 'teal', hex: '#008080' });
    await server().post(colors).set(as(cara)).send({ name: 'navy', hex: '#000080' }).expect(409);
    await server().post(colors).set(as(cara)).send({ name: 'teal', hex: '#008080' }).expect(409);
    await server().post(colors).set(as(cara)).send({ name: 'x', hex: 'blue' }).expect(422);

    const body = { name: 'Teal tee', categoryId: 1, colors: ['teal'] };
    const own = await server().post(ITEMS).set(as(cara)).send(body).expect(201);
    // Another person has no "teal".
    await server().post(ITEMS).set(as(ben)).send(body).expect(422);
    await server().get(colors).set(as(ben)).expect(200).expect([]);
    // In use, so it stays.
    await server().delete(`${colors}/${teal.body.id}`).set(as(cara)).expect(409);

    const hoodie = await server()
      .post(categories)
      .set(as(cara))
      .send({ name: 'Kimono', slot: 'outerwear' })
      .expect(201);
    expect(hoodie.body).toMatchObject({ name: 'Kimono', slot: 'outerwear', custom: true });
    expect(hoodie.body).not.toHaveProperty('userId');
    await server().post(categories).set(as(cara)).send({ name: 'kimono', slot: 'top' }).expect(409);
    const mine = await server().get(categories).set(as(cara)).expect(200);
    const theirs = await server().get(categories).set(as(ben)).expect(200);
    expect(mine.body.some((c: { name: string }) => c.name === 'Kimono')).toBe(true);
    expect(theirs.body.some((c: { name: string }) => c.name === 'Kimono')).toBe(false);

    const item = await server()
      .post(ITEMS)
      .set(as(cara))
      .send({ name: 'Silk kimono', categoryId: hoodie.body.id })
      .expect(201);
    await server().post(ITEMS).set(as(ben)).send({ name: 'x', categoryId: hoodie.body.id }).expect(422);
    await server().delete(`${categories}/${hoodie.body.id}`).set(as(cara)).expect(409);
    await server().delete(`${categories}/${hoodie.body.id}`).set(as(ben)).expect(404);

    // Once nothing uses them, they can go.
    await server().delete(`${ITEMS}/${item.body.id}`).set(as(cara)).expect(204);
    await server().delete(`${categories}/1`).set(as(cara)).expect(404); // shared ones stay
    expect(own.body.id).toBeDefined();
  });

  it('stores a size, and no longer has price, pattern or brand', async () => {
    const fay = await register('fay@example.com');
    const made = await server()
      .post(ITEMS)
      .set(as(fay))
      .send({ name: 'Sized shirt', categoryId: 4, size: 'UK 10' })
      .expect(201);
    expect(made.body.size).toBe('UK 10');
    expect(made.body).not.toHaveProperty('brand');
    expect(made.body).not.toHaveProperty('purchasePrice');
    expect(made.body).not.toHaveProperty('pattern');
    await server()
      .post(ITEMS)
      .set(as(fay))
      .send({ name: 'x', categoryId: 4, brand: 'Zara' })
      .expect(422);
    const changed = await server()
      .patch(`${ITEMS}/${made.body.id}`)
      .set(as(fay))
      .send({ size: 'M' })
      .expect(200);
    expect(changed.body.size).toBe('M');
    await server().delete(`${ITEMS}/${made.body.id}`).set(as(fay)).expect(204);
  });

  it('stores a dress length and shows it to the closet', async () => {
    const gia = await register('gia@example.com');
    const made = await server()
      .post(ITEMS)
      .set(as(gia))
      .send({ name: 'Wrap dress', categoryId: 13, garmentLength: 'midi' })
      .expect(201);
    expect(made.body.garmentLength).toBe('midi');
    const closet = await server().get('/api/v1/closet').set(as(gia)).expect(200);
    expect(closet.body.items[0].garmentLength).toBe('midi');
    await server()
      .patch(`${ITEMS}/${made.body.id}`)
      .set(as(gia))
      .send({ garmentLength: 'tiny' })
      .expect(422);
    await server()
      .patch(`${ITEMS}/${made.body.id}`)
      .set(as(gia))
      .send({ garmentLength: 'long' })
      .expect(200);
    const cleared = await server()
      .patch(`${ITEMS}/${made.body.id}`)
      .set(as(gia))
      .send({ garmentLength: null })
      .expect(200);
    expect(cleared.body.garmentLength).toBeNull();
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

  it('gives the closet only the owner’s items', async () => {
    const mine = await server().get('/api/v1/closet').set(as(asha)).expect(200);
    expect(mine.body.items).toEqual([
      expect.objectContaining({ id: itemId, slot: 'top', color: 'navy' }),
    ]);
    const theirs = await server()
      .get('/api/v1/closet')
      .set(as(ben))
      .expect(200);
    expect(theirs.body.items).toEqual([]);
  });

  it('keeps each person’s closet layout with their account', async () => {
    const url = '/api/v1/closet/settings';
    const first = await server().get(url).set(as(asha)).expect(200);
    expect(first.body).toEqual({ settings: null });
    const settings = {
      filters: { right: ['hoodie'] },
      arrange: { left: { sort: 'dark' } },
    };
    await server().put(url).set(as(asha)).send(settings).expect(204);
    await server().put(url).set(as(asha)).send(settings).expect(204);
    const saved = await server().get(url).set(as(asha)).expect(200);
    expect(saved.body).toEqual({ settings });
    const other = await server().get(url).set(as(ben)).expect(200);
    expect(other.body).toEqual({ settings: null });
    await server()
      .put(url)
      .set(as(asha))
      .send({ filters: { attic: [] }, arrange: {} })
      .expect(422);
  });

  it('filters and searches', async () => {
    const total = async (query: string) =>
      (await server().get(`${ITEMS}?${query}`).set(as(asha)).expect(200)).body
        .total;
    expect(await total('color=navy&slot=top&q=KURTA')).toBe(1);
    expect(await total('color=red')).toBe(0);
    expect(await total('material=silk')).toBe(0);
    await server()
      .patch(`${ITEMS}/${itemId}`)
      .set(as(asha))
      .send({ material: 'Cotton' })
      .expect(200);
    expect(await total('material=cotton')).toBe(1);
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

  it('stores a transparent cut-out next to the untouched original', async () => {
    const photo = await sharp({
      create: { width: 800, height: 600, channels: 3, background: '#a33' },
    })
      .jpeg()
      .toBuffer();
    // A garment-sized square in the middle, clear everywhere else.
    const cutout = await sharp({
      create: {
        width: 400,
        height: 300,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([
        {
          input: await sharp({
            create: { width: 200, height: 150, channels: 4, background: '#a33' },
          })
            .png()
            .toBuffer(),
          left: 100,
          top: 75,
        },
      ])
      .png()
      .toBuffer();
    const url = `${ITEMS}/${itemId}/image`;
    const saved = await server()
      .put(url)
      .set(as(asha))
      .attach('photo', photo, 'me.jpg')
      .attach('processed', cutout, 'cutout.png')
      .expect(200);
    expect(saved.body.imageProcessed).toBe(true);

    const processed = await server()
      .get(`${url}?size=processed`)
      .set(as(asha))
      .expect('Content-Type', 'image/webp')
      .expect(200);
    expect((await sharp(processed.body as Buffer).metadata()).hasAlpha).toBe(true);
    const thumbnail = await server().get(`${url}?size=thumbnail`).set(as(asha)).expect(200);
    expect((await sharp(thumbnail.body as Buffer).metadata()).hasAlpha).toBe(true);

    // The original comes back byte for byte, in its own format.
    const original = await server()
      .get(`${url}?size=original`)
      .set(as(asha))
      .expect('Content-Type', 'image/jpeg')
      .expect(200);
    expect(original.body).toEqual(photo);
    await server().get(`${url}?size=processed`).set(as(ben)).expect(404);
  });

  it('refuses a "cut-out" with no transparency, and has none to serve', async () => {
    const flat = await sharp({
      create: { width: 100, height: 100, channels: 3, background: '#fff' },
    })
      .png()
      .toBuffer();
    const url = `${ITEMS}/${itemId}/image`;
    await server()
      .put(url)
      .set(as(asha))
      .attach('photo', flat, 'a.png')
      .attach('processed', flat, 'b.png')
      .expect(422);
    await server()
      .put(url)
      .set(as(asha))
      .attach('photo', flat, 'a.png')
      .expect(200);
    await server().get(`${url}?size=processed`).set(as(asha)).expect(404);
  });

  it('returns a mask for a photo, to signed-in users only', async () => {
    const photo = await sharp({
      create: { width: 300, height: 200, channels: 3, background: '#fff' },
    })
      .jpeg()
      .toBuffer();
    const url = '/api/v1/wardrobe/cutout-mask';
    await server().post(url).attach('photo', photo, 'a.jpg').expect(401);
    await server().post(url).set(as(asha)).expect(400);
    const response = await server()
      .post(url)
      .set(as(asha))
      .attach('photo', photo, 'a.jpg')
      .expect('Content-Type', 'image/png')
      .expect(200);
    const info = await sharp(response.body as Buffer).metadata();
    expect([info.width, info.height]).toEqual([1024, 1024]);
  });

  it('keeps wearing photos and the closet picture apart from the product photo', async () => {
    const dina = await register('dina@example.com');
    const eli = await register('eli@example.com');
    const item = (
      await server()
        .post(ITEMS)
        .set(as(dina))
        .send({ name: 'Yellow sweater', categoryId: 4, colors: ['yellow'] })
        .expect(201)
    ).body.id as string;
    const url = `${ITEMS}/${item}`;
    const jpeg = (colour: string) =>
      sharp({ create: { width: 300, height: 400, channels: 3, background: colour } })
        .jpeg()
        .toBuffer();
    const cutout = await sharp({
      create: { width: 200, height: 200, channels: 4, background: '#00000000' },
    })
      .composite([
        {
          input: await sharp({
            create: { width: 100, height: 100, channels: 4, background: '#e0b000ff' },
          })
            .png()
            .toBuffer(),
          left: 50,
          top: 50,
        },
      ])
      .png()
      .toBuffer();

    // A product photo first, so we can check it is never touched.
    const product = await jpeg('#c0a020');
    await server().put(`${url}/image`).set(as(dina)).attach('photo', product, 'p.jpg').expect(200);

    // Wearing photos are private and listed with the item.
    const worn = await server()
      .post(`${url}/photos`)
      .set(as(dina))
      .field('note', 'With white trousers')
      .attach('photo', await jpeg('#888888'), 'me.jpg')
      .expect(201);
    expect(worn.body).toMatchObject({ kind: 'wearing', note: 'With white trousers' });
    await server().post(`${url}/photos`).set(as(dina)).expect(400);
    await server()
      .post(`${url}/photos`)
      .set(as(dina))
      .attach('photo', Buffer.from('<html></html>'), 'x.jpg')
      .expect(415);

    // Nobody else can list, read or delete them.
    await server().get(`${url}/photos`).set(as(eli)).expect(404);
    await server().get(`${url}/photos/${worn.body.id}?size=display`).set(as(eli)).expect(404);
    await server().delete(`${url}/photos/${worn.body.id}`).set(as(eli)).expect(404);
    await server().get(`${url}/photos/${worn.body.id}?size=display`).expect(401);
    const ownRead = await server()
      .get(`${url}/photos/${worn.body.id}?size=thumbnail`)
      .set(as(dina))
      .expect(200);
    expect(ownRead.headers['cache-control']).toContain('private');

    // The closet shows the product photo until a closet picture is chosen.
    const before = await server().get('/api/v1/closet').set(as(dina)).expect(200);
    expect(before.body.items[0].displayPhotoId).toBeNull();

    // Upload a closet picture with a transparent background.
    const set = await server()
      .put(`${url}/closet-display`)
      .set(as(dina))
      .attach('photo', await jpeg('#222222'), 'd.jpg')
      .attach('processed', cutout, 'd.png')
      .expect(200);
    const display = set.body.find((p: { kind: string }) => p.kind === 'closet_display');
    expect(display.processed).toBe(true);
    const during = await server().get('/api/v1/closet').set(as(dina)).expect(200);
    expect(during.body.items[0].displayPhotoId).toBe(display.id);

    // The product photo and the wearing photo are exactly as before.
    const original = await server().get(`${url}/image?size=original`).set(as(dina)).expect(200);
    expect(Buffer.compare(original.body as Buffer, product)).toBe(0);
    expect(set.body.filter((p: { kind: string }) => p.kind === 'wearing')).toHaveLength(1);

    // Replacing keeps just one closet picture.
    const again = await server()
      .put(`${url}/closet-display`)
      .set(as(dina))
      .attach('photo', await jpeg('#333333'), 'e.jpg')
      .expect(200);
    expect(again.body.filter((p: { kind: string }) => p.kind === 'closet_display')).toHaveLength(1);

    // An existing wearing photo can be chosen without copying its file.
    const chosen = await server()
      .put(`${url}/closet-display/from/${worn.body.id}`)
      .set(as(dina))
      .expect(200);
    expect(chosen.body.filter((p: { kind: string }) => p.kind === 'closet_display')).toHaveLength(1);
    await server().put(`${url}/closet-display/from/${worn.body.id}`).set(as(eli)).expect(404);

    // Resetting removes only the closet picture; the wearing photo survives.
    const shown = chosen.body.find((p: { kind: string }) => p.kind === 'closet_display');
    await server().delete(`${url}/photos/${shown.id}`).set(as(dina)).expect(204);
    await server().get(`${url}/photos/${worn.body.id}?size=original`).set(as(dina)).expect(200);
    const after = await server().get('/api/v1/closet').set(as(dina)).expect(200);
    expect(after.body.items[0].displayPhotoId).toBeNull();

    // Deleting a wearing photo leaves the item and its product photo alone.
    await server().delete(`${url}/photos/${worn.body.id}`).set(as(dina)).expect(204);
    await server().get(`${url}/photos/${worn.body.id}?size=display`).set(as(dina)).expect(404);
    await server().get(`${url}/image?size=display`).set(as(dina)).expect(200);
    expect((await server().get(`${url}/photos`).set(as(dina)).expect(200)).body).toHaveLength(0);
  });

  it('writes the enhancement prompt for the kind of item', async () => {
    const url = '/api/v1/wardrobe/enhance-prompt';
    await server().get(`${url}?category=shoes`).expect(401);
    await server().get(`${url}?category=spaceships`).set(as(asha)).expect(422);
    await server().get(url).set(as(asha)).expect(422);
    const shoes = (await server().get(`${url}?category=shoes&subcategory=Sneakers`).set(as(asha)).expect(200)).body;
    const watch = (await server().get(`${url}?category=watches`).set(as(asha)).expect(200)).body;
    expect(shoes.prompt).toContain('side by side');
    expect(shoes.prompt).toContain('(Sneakers)');
    expect(watch.prompt).toContain('dial facing the viewer');
    expect(watch.prompt).not.toContain('side by side');
    expect(shoes.prompt).not.toBe(watch.prompt);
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
