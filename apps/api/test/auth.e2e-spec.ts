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

const account = {
  email: 'Asha@Example.com',
  password: 'correct horse battery',
  displayName: 'Asha',
};

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  const client = new PGlite();
  const db = drizzle(client, { schema });
  const server = () => request(app.getHttpServer());

  beforeAll(async () => {
    // An in-memory PostgreSQL, built from the real migration files.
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

  it('registers, stores only hashes and logs the user in', async () => {
    const response = await server()
      .post('/api/v1/auth/register')
      .send(account)
      .expect(201);
    expect(response.body.user).toMatchObject({ email: 'asha@example.com' });
    expect(response.body.user).not.toHaveProperty('passwordHash');
    const cookie = response.headers['set-cookie'][0];
    expect(cookie).toContain('HttpOnly');

    const [stored] = await db.select().from(schema.users);
    expect(stored.passwordHash).not.toContain(account.password);
    const [session] = await db.select().from(schema.sessions);
    expect(cookie).not.toContain(session.tokenHash);

    await server().get('/api/v1/auth/me').set('Cookie', cookie).expect(200);
  });

  it('rejects a duplicate email whatever its case', () => {
    return server()
      .post('/api/v1/auth/register')
      .send({ ...account, email: 'ASHA@example.com' })
      .expect(409);
  });

  it('rejects invalid and unknown fields', async () => {
    const response = await server()
      .post('/api/v1/auth/register')
      .send({
        email: 'nope',
        password: 'short',
        displayName: '',
        role: 'admin',
      })
      .expect(422);
    expect(response.body.errors.length).toBeGreaterThanOrEqual(3);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const attempt = (email: string) =>
      server()
        .post('/api/v1/auth/login')
        .send({ email, password: 'wrong password' })
        .expect(401);
    const wrongPassword = await attempt('asha@example.com');
    const unknownEmail = await attempt('nobody@example.com');
    expect(wrongPassword.body.detail).toBe(unknownEmail.body.detail);
  });

  it('logout ends the session immediately', async () => {
    const login = await server()
      .post('/api/v1/auth/login')
      .send({
        email: account.email,
        password: account.password,
        client: 'mobile',
      })
      .expect(200);
    const authorization = `Bearer ${login.body.token}`;
    await server()
      .post('/api/v1/auth/logout')
      .set('Authorization', authorization)
      .expect(204);
    await server()
      .get('/api/v1/auth/me')
      .set('Authorization', authorization)
      .expect(401);
  });

  it('rejects an expired session', async () => {
    const login = await server()
      .post('/api/v1/auth/login')
      .send({
        email: account.email,
        password: account.password,
        client: 'mobile',
      })
      .expect(200);
    await db.update(schema.sessions).set({ expiresAt: new Date(0) });
    await server()
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`)
      .expect(401);
  });

  it('blocks a request sent from another website', () => {
    return server()
      .post('/api/v1/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email: account.email, password: account.password })
      .expect(403);
  });

  it('limits repeated login attempts', async () => {
    let status = 0;
    for (let i = 0; i < 11 && status !== 429; i++) {
      status = (await server().post('/api/v1/auth/login').send({})).status;
    }
    expect(status).toBe(429);
  });
});
