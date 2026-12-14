# Modera: Development Roadmap

Last updated: 2026-12-14 · Related: [PRD](PRD.md) · [Learning](BACKEND_LEARNING_ROADMAP.md)

## Dependencies

```mermaid
flowchart LR
    P0[0 Docs] --> P1[1 Foundation] --> P2[2 Auth and profile] --> P3[3 Wardrobe]
    P3 --> P4[4 AI analysis] --> P5[5 Outfits] --> P6[6 Try-on]
    P3 --> P7[7 3D closet]
    P5 --> P8[8 Shopping]
    P6 --> MVP((MVP))
    MVP --> P7
    P7 --> P8
    P8 --> P9[9 Mobile] --> P10[10 Multi-user]
```

Phase 5 works with manual attributes, so a problem in Phase 4 does not block it.

**Milestones:** M1 = end of Phase 3 · M2 (MVP) = end of Phase 6.

No calendar dates: a phase ends when its criteria pass and I can explain it.

## Definition of done (every feature)
- Acceptance criteria pass.
- Input validated; ownership enforced; errors use the standard format.
- Tests for business rules; isolation test for every user-owned resource.
- Docs updated if behaviour differs.
- Reviewed, and committed.

## Phase 0: Documentation
**Accept:** ten documents written and consistent with each other.

## Phase 1: Foundation
**Scope:** move repo out of OneDrive; pnpm workspace with `apps/api`, `apps/web`, `packages/shared`; NestJS; native PostgreSQL; Drizzle and first migration; config validation; logging; error filter; `/health`, `/health/ready`; lint, format, test.
**Accept:** fresh clone runs by following the README; missing variable stops start-up with a clear message; readiness returns 503 when the database is stopped.
**Tests:** health e2e test.

## Phase 2: Authentication and profiles
**Scope:** `users`, `sessions`, `profiles`; auth and profile endpoints; guard; rate limit; minimal web pages.
**Accept:** passwords stored only as hashes; logout invalidates immediately; expired session gives 401; registration can be disabled; duplicate email gives 409.
**Tests:** auth e2e; guard unit tests; cross-user access.

## Phase 3: Digital wardrobe
**Scope:** `images`, `categories`, `occasions`, `wardrobe_items`, `item_colors`, `item_occasions`, `wear_logs`; upload flow; CRUD; bulk upload; search and filters; web UI; backup script; first deployment.
**Accept:** original bytes identical after processing (same hash); derived copies have no GPS data; oversized or disguised files rejected; `complete` is idempotent; deleted items vanish and can be restored; 500 items list under 500 ms; backup restored once.
**Tests:** upload validation; filters; ownership; wear-log idempotency.

## Phase 4: AI analysis
**Scope:** `analysis_jobs`, `analysis_results`; worker endpoints; Python worker; cut-outs; colours; category; apply-suggestion UI.
**Accept:** app works with the worker off; no job processed twice concurrently; crashed job recovers; user values never overwritten without "apply".
**Tests:** queue claim concurrency; retry limit; apply logic; a small fixed photo set to judge accuracy.

## Phase 5: Outfit engine
**Scope:** `outfits`, `outfit_items`, `outfit_feedback`; engine; generate, save, rate; weather optional.
**Accept:** only owned, available, non-deleted items; valid templates; clear warning when impossible; same input gives same output; dislikes lower ranking; under 2 s with 300 items.
**Tests:** thorough unit tests of scoring and templates; e2e for save and feedback.

## Phase 6: Manual try-on
**Scope:** `body_photos`, `tryon_sessions`, `tryon_results`; prompt template; reference board; result upload; compare view.
**Accept:** full round trip; exported images carry no location data; disclosure text shown; history unchanged when the template changes.
**Tests:** prompt building; ownership of photos and results.

## Phase 7: 3D closet
**Scope:** as in [THREE_D_CLOSET_DESIGN.md](THREE_D_CLOSET_DESIGN.md).
**Accept:** all FR-3D requirements; 30 fps on my phone; 2D fallback.
**Tests:** placement function; manual device checklist.

## Phase 8: Shopping assistant
**Scope:** `price_bands`; gap analysis that simulates adding a virtual item and counts new good outfits.
**Accept:** each suggestion names pairing items and a count; budget applied where a band exists.
**Tests:** fixed wardrobe with a known best suggestion.

## Phase 9: Mobile (Expo)
**Scope:** login, wardrobe, camera upload, outfits, try-on. 3D on mobile is evaluated separately.
**Accept:** same API, no backend forks; token in secure storage.

## Phase 10: Multi-user and BYOK
**Scope:** open registration with email verification and reset, quotas, account deletion and export, `api_keys`, `usage_events`, CI/CD, security review, licence and hosting terms re-check.
**Accept:** account deletion removes rows and files; keys unreadable from a database dump alone.
