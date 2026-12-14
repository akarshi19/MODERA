# Modera: Project Conventions

Last updated: 2026-12-14

## 1. How I work
- I write the application code myself.
- Each step: concept → request flow → terms → build → review → notebook notes.
- Finish one phase before starting the next.
- New packages and any paid service need a written reason.

## 2. Folder structure (created in Phase 1 and later)

```
modera/
├─ apps/
│  ├─ api/                 NestJS
│  │  ├─ src/
│  │  │  ├─ main.ts
│  │  │  ├─ app.module.ts
│  │  │  ├─ config/        validated environment
│  │  │  ├─ database/      Drizzle connection and schema/
│  │  │  ├─ storage/       Supabase storage wrapper
│  │  │  ├─ common/        guards, pipes, filters, decorators
│  │  │  └─ modules/
│  │  │     └─ wardrobe/   wardrobe.module|controller|service.ts
│  │  ├─ drizzle/          generated SQL migrations
│  │  └─ test/             e2e tests
│  ├─ web/                 Next.js
│  ├─ worker/              Python AI worker (Phase 4)
│  └─ mobile/              Expo (Phase 9)
├─ packages/
│  └─ shared/              Zod schemas, types, constants
├─ docs/
├─ .env.example
└─ pnpm-workspace.yaml
```

`packages/shared` must not import from `apps/`. Secrets and database code never go in it.

## 3. Naming
| Thing | Style | Example |
|---|---|---|
| Files | kebab-case | `wardrobe-items.service.ts` |
| Classes, types, components | PascalCase | `WardrobeService` |
| Variables, functions | camelCase | `findItemById` |
| Constants | UPPER_SNAKE | `MAX_UPLOAD_BYTES` |
| DB tables, columns | snake_case | `wardrobe_items.user_id` |
| API paths | plural kebab-case | `/body-photos` |
| Env variables | UPPER_SNAKE | `DATABASE_URL` |

## 4. Coding standards
- TypeScript `strict`; no `any` without a comment saying why.
- Controllers thin; rules in services; engine logic in pure functions.
- Every query on user data filters by `userId`, taken from the session, never from the request body.
- Validate all input, including ids in the path and query strings.
- Throw meaningful errors; never swallow them.
- Never log secrets, tokens, cookies, signed URLs or personal data.
- ESLint and Prettier (or what the scaffold provides); fix warnings before committing.
- Comments explain *why*.

## 5. Git
- `main` always runs. One short branch per task: `feat/auth-login`, `fix/upload-size`, `docs/api`.
- Conventional Commits: `feat(api): add login endpoint`.
- Small commits at working points; review my own diff first.
- Merge with a pull request to practise review.
- Never commit `.env`, photos, backups, model files or `node_modules`. A committed secret must be replaced, not just deleted.

## 6. Environment configuration
- `.env` is local and ignored; `.env.example` lists every variable with a fake value.
- Validate at start-up.
- Separate development and production projects and keys.

## 7. Testing
| Level | Tool | Covers |
|---|---|---|
| Unit | the runner the Nest scaffold installs | services, rules, engine |
| Integration / e2e | same + Supertest, separate test database | HTTP, validation, auth, SQL |
| Manual | checklist | upload on phone, 3D |

Test behaviour, not implementation. Write a failing test for each bug before fixing it.

## 8. Documentation rules
- Docs live in `docs/` and change in the same commit as the behaviour.
- One source of truth: columns in `DATABASE_DESIGN.md`, endpoints in `API_SPECIFICATION.md`; link instead of copying.
- Diagrams in Mermaid.
- A changed decision gets a line below.

## 9. Decision log
| Date | Decision | Status |
|---|---|---|
| 2026-12-14 | Modular monolith + pull-based Python worker | accepted |
| 2026-12-14 | Database-backed sessions, not JWT | accepted |
| 2026-12-14 | Zod for validation, shared with web | accepted |
| 2026-12-14 | Direct-to-storage uploads with signed URLs | accepted |
| 2026-12-14 | Native PostgreSQL locally, Neon hosted | accepted |
| 2026-12-14 | Drizzle stable 0.45.x, not 1.0 RC | accepted |
| 2026-12-14 | Keep uploaded originals untouched; optimise storage later | accepted |
| 2026-12-14 | Seed Indian wear categories | accepted |
| 2026-12-14 | Non-commercial use for now | accepted |
