# Modéra

A quieter way to know your style. A personal wardrobe manager: photograph what
you own, find it again, and get outfit suggestions from it.

## What works

- Register and log in (argon2id passwords, database sessions)
- A profile with your sizes, styles and favourite colours
- Add items with photos; search, filter, edit, delete and restore
- Log when an item was worn
- Rule-based outfit suggestions that learn from likes and dislikes
- Light and dark themes, on desktop and mobile widths

Planned, not built yet: AI photo analysis, virtual try-on, 3D
closet, shopping suggestions, mobile app. See [docs/](docs/).

## Stack

Next.js, React and Tailwind · NestJS · PostgreSQL with Drizzle · Zod · sharp ·
Vitest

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
