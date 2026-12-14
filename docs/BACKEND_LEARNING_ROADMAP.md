# Modera: Backend Learning Roadmap

Last updated: 2026-12-14 · Follows the phases in [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md)

## How I work through each task

1. Concept and analogy → 2. Request flow → 3. New terms → 4. Write the code → 5. Review → 6. Notebook notes → 7. Short exercise.

I move on only when I can explain the current step in my own words.

## Phase 0: Architecture
**Learn:** client/server, modular monolith, ER modelling, REST basics.
**Exercise:** redraw the upload flow from memory.
**Goal:** explain what each box in the architecture diagram does.

## Phase 1: Foundation
**Learn (in order):** Node.js event loop and async/await → HTTP → TypeScript strictness and ESM → NestJS modules, controllers, providers, dependency injection → environment configuration → SQL basics in `psql` → connection pools → Drizzle schema and migrations → logging and exception filters → first tests.
**Exercises:**
- Call my health endpoint with `curl -i` and explain every header.
- Write `CREATE TABLE`, `INSERT`, `SELECT` by hand before using Drizzle.
- Stop PostgreSQL and predict what `/health/ready` returns.
**Goal:** create a module from nothing and explain how a request reaches it.

## Phase 2: Authentication and profiles
**Learn:** hashing vs encryption, salt, argon2id → sessions, cookies, JWT comparison → guards, decorators, middleware → DTOs and validation pipes → authentication vs authorization → one-to-one relations → transactions → rate limiting, CSRF, XSS, SQL injection.
**Exercises:**
- Hash the same password twice and explain the different output.
- Write a test: user B cannot read user A's profile.
- On paper, design a JWT version and list what gets harder.
**Goal:** build and defend a login system.

## Phase 3: Digital wardrobe
**Learn:** REST resource design → foreign keys, one-to-many, many-to-many → JOINs and aggregates → indexes and `EXPLAIN ANALYZE` → filtering and pagination → signed URLs → file validation → image processing → soft delete → idempotency → integration tests.
**Exercises:**
- Write the "items never worn" query by hand.
- Insert 5,000 fake rows and compare plans with and without an index.
- Find the N+1 query problem in my own list endpoint.
- Restore my database from a backup.
**Goal:** design a CRUD resource with correct ownership, validation and errors.

## Phase 4: AI analysis
**Learn:** synchronous vs asynchronous work → job queues → row locks, `SKIP LOCKED`, race conditions → leases, retries, idempotency → service-to-service authentication → `202 Accepted` → Python basics for the worker.
**Exercises:**
- Run two workers and prove no job is processed twice.
- Kill a worker mid-job and watch recovery.
**Goal:** design reliable background processing without Redis.

## Phase 5: Outfit engine
**Learn:** pure functions and domain logic → unit testing and test-driven development → combinatorics and complexity → separating rules from persistence → versioning algorithms.
**Exercises:** write colour-compatibility tests before the code; time generation with 300 fake items.
**Goal:** turn fuzzy requirements into tested business rules.

## Phase 6: Manual try-on
**Learn:** multi-step workflows and state → templates and versioning → data privacy, EXIF.
**Exercise:** inspect a phone photo's metadata before and after processing.

## Phase 7: 3D closet (frontend-focused)
**Learn:** response shaping, over-fetching, CORS.
**Exercise:** explain why `/closet` differs from `/wardrobe/items`.

## Phase 8: Shopping
**Learn:** query performance, caching and invalidation, when to precompute.
**Exercise:** measure first, then decide whether a cache is justified.

## Phase 9: Mobile
**Learn:** API versioning, backward compatibility, token storage on devices.

## Phase 10: Multi-user and BYOK
**Learn:** encryption at rest, key management, quotas, audit logs, CI/CD, observability, account deletion, threat modelling.
**Exercise:** attack my own API and write a short security report.

## Skill check at the end
I should be able to, without help:
- draw the architecture and follow a request through it;
- design a normalized schema and justify indexes;
- implement authentication and authorization safely;
- debug using logs, status codes and SQL;
- say when **not** to add Redis, queues or microservices.
