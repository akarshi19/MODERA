# Modera: System Architecture

Last updated: 2026-12-14 · Related: [PRD](PRD.md) · [Database](DATABASE_DESIGN.md) · [API](API_SPECIFICATION.md) · [AI](AI_INTEGRATION_DESIGN.md)

## 1. Overview

Think of a restaurant. The **web app** is the dining room, the **API** is the kitchen that applies the rules, **PostgreSQL** is the order book, **storage** is the pantry, and the **AI worker** is a specialist who comes in to do one slow job and leaves.

```mermaid
flowchart LR
    U[Browser / later mobile app]
    subgraph Vercel
      W[Next.js web app]
    end
    subgraph Render
      A[NestJS API<br/>modular monolith]
    end
    DB[(PostgreSQL<br/>Neon)]
    S[(Supabase Storage<br/>private bucket)]
    subgraph Laptop
      P[Python AI worker]
    end
    X[ChatGPT / Gemini / Claude<br/>used manually by the user]

    U --> W
    U -- "/api/* (proxied by Next.js)" --> A
    A --> DB
    A -- "create signed URLs" --> S
    U -- "PUT / GET with signed URL" --> S
    P -- "claim job, report result (HTTPS)" --> A
    P -- "signed URLs" --> S
    U -. "copy prompt, upload images by hand" .-> X
```

Rules that keep the design clean:

1. Only the API talks to the database.
2. Only the API holds the storage secret key. Everyone else gets signed URLs.
3. Business rules live in the API, never only in the frontend.
4. The AI worker suggests; it does not decide.

## 2. Request flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant M as Middleware
    participant G as Auth guard
    participant P as Validation pipe
    participant C as Controller
    participant S as Service
    participant R as Drizzle
    participant D as PostgreSQL
    B->>M: PATCH /api/v1/wardrobe/items/:id
    M->>M: assign request id, log
    M->>G: check session token
    G->>P: userId attached to request
    P->>C: body validated and typed
    C->>S: updateItem(userId, id, dto)
    S->>R: update where id AND user_id
    R->>D: parameterised SQL
    D-->>R: row (or none)
    R-->>S: result
    S-->>C: item or NotFound
    C-->>B: 200 JSON (or error from exception filter)
```

| Component | Responsibility | Must not |
|---|---|---|
| Middleware | Request id, logging, cookie parsing | Make business decisions |
| Guard | "Who are you, and may you call this?" | Read the body for rules |
| Pipe | "Is the input well formed?" | Query the database |
| Controller | Translate HTTP to a method call and back | Contain business logic or SQL |
| Service | Business rules, ownership, transactions | Know about HTTP |
| Drizzle | Turn typed calls into SQL | Decide what is allowed |
| Exception filter | Turn thrown errors into one response shape | Leak stack traces |

There is no separate "repository" layer at the start: services use Drizzle directly. Add one only when queries are duplicated or hard to test. That is the "no unnecessary abstractions" rule in practice.

## 3. Backend modules

```mermaid
flowchart TD
    Auth --> Users
    Profile --> Users
    Wardrobe --> Images
    Analysis --> Wardrobe
    Analysis --> Images
    Outfits --> Wardrobe
    Outfits --> Profile
    TryOn --> Outfits
    TryOn --> Images
    Closet --> Wardrobe
    Shopping --> Outfits
```

An arrow means "uses the exported service of". Modules do not query each other's tables directly, and no cycles are allowed. Shared infrastructure: `config`, `database`, `storage`, `common`.

A **modular monolith** is one deployable program with clear internal walls. It gives simple deployment, one database and real transactions, and a module can still be split out later.

## 4. Technology choices

| Choice | Why | Alternative and trade-off |
|---|---|---|
| Next.js + React + Tailwind | Familiar stack; good routing and free hosting | Plain Vite SPA is simpler but has no built-in proxy in production |
| NestJS | Teaches modules, dependency injection, guards, pipes | Express is smaller but leaves structure to me |
| Drizzle | Queries look like SQL, so I learn SQL | Prisma is friendlier but hides more |
| `pg` (node-postgres) driver | Works the same locally and on Neon, supports interactive transactions | Neon's HTTP driver does not support interactive transactions |
| Zod schemas in `packages/shared` | One definition gives runtime validation and TypeScript types to web and API | `class-validator` DTOs are the classic Nest style but cannot be shared as easily |
| Own session-based auth | I learn hashing, sessions, cookies, guards | Supabase Auth is quicker but hides the lesson |
| Supabase Storage (storage only) | 1 GB free, signed URLs | Cloudflare R2 offers more but usually needs a payment card |
| pnpm workspaces | Shared packages, fast installs | Turborepo can be added later if builds get slow |
| Python worker | The image-model ecosystem is Python | Running models in the browser avoids a worker but is slow on phones |

**Choices worth noting:**
1. Local development uses native PostgreSQL, not Docker (Docker is not installed on this machine).
2. Zod for validation.
3. The AI part is a pull-based worker, not an always-on HTTP service.

### Versions to use (npm registry, checked 2026-12-14)

| Package | Current | Note |
|---|---|---|
| next | 16.5.1 | |
| react | 19.3.x | `@react-three/fiber` 9.8.2 requires `>=19 <19.4` |
| @nestjs/core | 12.6.3 | ESM; Node 20 or newer (I use 24) |
| drizzle-orm / drizzle-kit | 0.45.4 / 0.31.11 | Stable. 1.0 is still a release candidate with API changes |
| typescript | 7.0.2 | Do **not** force it; keep the version the NestJS and Next scaffolds install |

## 5. Authentication

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant D as DB
    B->>A: POST /auth/login (email, password)
    A->>D: find user by email
    A->>A: verify argon2id hash
    A->>A: generate 32 random bytes = token
    A->>D: insert session (SHA-256 of token, expiry)
    A-->>B: Set-Cookie (HttpOnly, Secure, SameSite=Lax)
    B->>A: later request with cookie
    A->>D: find session by hash, not expired
```

- **Sessions rather than JWT:** logout takes effect immediately and no Redis is needed. The cost is one indexed lookup per request. JWT is covered as a learning topic.
- **Mobile (Phase 9):** the same token is sent as `Authorization: Bearer`.
- **Same origin:** Next.js rewrites `/api/*` to the API, so the cookie is first-party. A `vercel.app` page calling `onrender.com` directly would be cross-site and browsers may block the cookie.
- **CSRF:** `SameSite=Lax` plus an `Origin` header check on state-changing requests.

## 6. Storage architecture

One private bucket. Object keys never contain user-supplied names:

```
{userId}/{imageId}/original.{ext}
{userId}/{imageId}/display.webp            (max 1600 px, metadata removed, correctly rotated)
{userId}/{imageId}/thumbnail.webp          (max 400 px)
{userId}/{imageId}/cutout.webp             (max 1600 px, transparent)
{userId}/{imageId}/cutout-thumbnail.webp   (max 512 px, used by the 3D closet)
```

`original` is written once and never overwritten. The API never issues a second upload URL for a completed image.

### Upload flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant S as Storage
    participant D as DB
    B->>A: POST /uploads {purpose, mimeType, byteSize}
    A->>D: insert images (status = pending)
    A->>S: create signed upload URL
    A-->>B: imageId + URL
    B->>S: PUT file bytes
    B->>A: POST /uploads/:imageId/complete
    A->>S: download, check real file type and size
    A->>A: make display + thumbnail (sharp)
    A->>S: upload derived copies
    A->>D: status = ready
    A-->>B: image with signed view URLs
```

Why not send the file through the API? Vercel Functions reject bodies over 4.5 MB and the free API server has 512 MB of memory. Signed URLs act like a single-use cloakroom ticket: permission for one object, for a short time.

Never trust the client's stated type or size: verify after upload. Calling `complete` twice returns the same result (idempotent).

## 7. AI processing architecture

A `analysis_jobs` table is the queue. The worker claims a job through the API, processes it and posts the result. Details are in [AI_INTEGRATION_DESIGN.md](AI_INTEGRATION_DESIGN.md).

```mermaid
stateDiagram-v2
    [*] --> queued
    queued --> processing: claimed (lease set)
    processing --> succeeded
    processing --> queued: failed or lease expired, attempts left
    processing --> failed: attempts exhausted
```

**When would Redis or a message broker be needed?** When there are several workers with high job volume, when jobs must start within milliseconds, or when several API instances must share rate limits or cache. None of that applies to one user.

## 8. Cross-cutting concerns

- **Errors:** one format (RFC 9457 problem details), produced by a global filter.
- **Logging:** structured, with request id. Never log passwords, tokens, cookies, signed URLs or photos.
- **Configuration:** environment variables validated at start-up; the app refuses to start if one is missing.
- **Health:** `/health` (process alive) is separate from `/health/ready` (database reachable), so monitoring does not keep the database awake.
- **Rate limiting:** login and registration, in memory.

## 9. Deployment

| Part | Local | Hosted |
|---|---|---|
| Web | `next dev` :3000 | Vercel Hobby |
| API | Nest :4000 | Render free web service |
| Database | Native PostgreSQL | Neon free |
| Storage | Supabase project `modera-dev` | Supabase project `modera-prod` |
| AI worker | Laptop | Laptop (on demand) |

Details and limits: [COST_AND_DEPLOYMENT.md](COST_AND_DEPLOYMENT.md).

## 10. Major decisions in plain language

1. **One backend, several rooms.** Easier to run and debug than many small services.
2. **The database stores facts, storage stores files.** A database is bad at holding large photos; it holds the file's address.
3. **Originals are sacred.** Every processing step writes a new file, so a bad model can never destroy a photo.
4. **Slow work goes in a queue.** The user is not kept waiting, and a crashed job can be retried.
5. **Rules before AI.** Rules are free, fast, testable and explainable.
6. **The AI's opinion is stored apart from mine.** I can always tell a guess from a fact.
