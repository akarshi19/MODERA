# Modéra

A quieter way to know your style. A personal wardrobe manager: photograph what
you own, find it again, and get outfit suggestions from it.

## What works

- Register and log in (argon2id passwords, database sessions)
- A profile with your sizes, styles and favourite colours
- Add items with photos; search, filter, edit, delete and restore
- Log when an item was worn
- Rule-based outfit suggestions that learn from likes and dislikes
- A 3D closet: walk around a small room, jump to a rail, shelf or drawer, and
  click a garment to open it
- Prepare for closet: when I add a photo, the background and hanger are removed
  with BiRefNet (runs in the API, first photo downloads the model), I compare
  it with the original, touch it up, and the original is always kept. An
  optional "Enhance with AI" step hands the photo to ChatGPT by hand
- Photos per item: the product photo, private "How it looks on me" wearing
  photos (never cut out, never sent anywhere), and a separate picture I can
  choose for the 3D closet. Each can change without touching the others
- Light and dark themes, on desktop and mobile widths

Planned, not built yet: AI photo analysis, virtual try-on, shopping
suggestions, mobile app. See [docs/](docs/).

## Stack

Next.js, React and Tailwind · three.js with React Three Fiber · NestJS ·
PostgreSQL with Drizzle · Zod · sharp · Vitest

## Run it locally

You need Node 24.7 or newer, pnpm, and a PostgreSQL database (a free
[Neon](https://neon.com) project works).

```bash
pnpm install
cp .env.example .env          # then set DATABASE_URL
pnpm --filter @modera/api db:migrate
```

In two terminals:

```bash
pnpm --filter @modera/api start:dev   # API on http://localhost:4000
pnpm --filter @modera/web dev         # web on http://localhost:3100
```

## Tests

```bash
pnpm --filter @modera/api test        # business rules
pnpm --filter @modera/api test:e2e    # HTTP + SQL, on an in-memory database
pnpm --filter @modera/web typecheck
```

## Notes

- Photos are stored on local disk in `apps/api/uploads`, which Git ignores. Back
  it up together with the database.
- After creating your account, set `ALLOW_REGISTRATION=false` in `.env`.
