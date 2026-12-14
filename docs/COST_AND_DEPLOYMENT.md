# Modera: Cost and Deployment

**Limits checked on official pages on 2026-12-14. Free tiers change: check again before relying on them.**

Target: ₹0 per month. One-time budget of ₹200–300 is **not needed** by this plan.

## 1. Services

| Service | Free limits | Watch out for | Free alternative |
|---|---|---|---|
| [Neon](https://neon.com/pricing) (database) | 1 GB per project; 100 CU-hours per project per month; 5 GB egress; scale to zero after 5 min; 6-hour restore window | Writes blocked past 1 GB; short history, so take backups | Supabase Postgres (500 MB) |
| [Supabase](https://supabase.com/pricing) (storage) | 1 GB files; 50 MB max file; 5 GB egress; 2 active projects | Pauses after 1 week idle; no automatic backups; no image transforms | Local disk in development; Cloudflare R2 (verify terms; may need a card) |
| [Vercel Hobby](https://vercel.com/docs/plans/hobby) (web) | 1M function invocations; 100 GB transfer; [4.5 MB request body](https://vercel.com/docs/functions/limitations); 300 s max | Intended for personal, non-commercial use under Vercel's terms | Run locally; Cloudflare Pages |
| [Render free](https://render.com/docs/free) (API) | 0.1 CPU, 512 MB; 750 hours per month | Sleeps after 15 min (about 1 min to wake); disk is wiped; SMTP ports blocked; bandwidth capped | Run locally; NestJS on Vercel Functions |
| [Open-Meteo](https://open-meteo.com/en/pricing) (weather) | 10,000 calls per day | Non-commercial only; attribution required | Type the temperature by hand |
| GitHub | Free repositories | Never commit secrets or photos | |
| AI models | Run on my laptop | Disk space, CPU time, licences | |
| External try-on | My own free ChatGPT, Gemini or Claude plan | Their limits and privacy terms | |

## 2. Capacity estimates

| Resource | Assumption | Result |
|---|---|---|
| Storage | about 3–4 MB per item including copies | about 250 items in 1 GB |
| Database | a few KB per item | far below 1 GB |
| Neon compute | 0.25 CU while awake → 400 awake hours | plenty, unless something polls constantly |
| Render hours | one service, sleeps when idle | within 750 |

Storage is the first limit I will hit. The 3–4 MB figure is an assumption based on phone photos. Originals are kept untouched (see the [PRD](PRD.md)).

## 3. Local development

| Tool | Status on this machine (2026-12-14) |
|---|---|
| Node.js 24, npm 11, pnpm 12 | installed |
| Git 2.52 | installed |
| Python 3.13 | installed |
| PostgreSQL | **install in Phase 1** (same major version as the Neon project) |
| Docker / WSL | Docker missing; WSL reports an error. Optional |

The repository lives outside OneDrive, to avoid file locks and slow installs.

Why native PostgreSQL: works offline, fast tests, no compute hours used, and I learn `psql`. Docker would give a more reproducible setup and can be added later.

## 4. Environments

| Variable | Used by | Secret |
|---|---|---|
| `DATABASE_URL` | API | yes |
| `SUPABASE_URL` | API | no |
| `SUPABASE_SERVICE_ROLE_KEY` (or the new secret key) | API only | **yes** |
| `STORAGE_BUCKET` | API | no |
| `ALLOWED_ORIGINS` | API | no |
| `ALLOW_REGISTRATION` | API | no |
| `WORKER_TOKEN` | API and worker | **yes** |
| `API_URL` | web server (rewrite), worker | no |

Nothing secret may start with `NEXT_PUBLIC_`; those values are sent to the browser.

## 5. Deployment (end of Phase 3)

```mermaid
flowchart LR
    Dev[git push] --> GH[GitHub]
    GH --> V[Vercel builds web]
    GH --> R[Render builds API]
    R --> N[(Neon)]
    R --> S[(Supabase)]
```

1. Create Neon project and Supabase `modera-prod` with a private bucket; pick nearby regions.
2. Run migrations from my machine against production, on purpose, never automatically at app start.
3. Deploy the API on Render; set variables; check `/health/ready`.
4. Deploy the web on Vercel with `API_URL`.
5. Register my account, then set `ALLOW_REGISTRATION=false`.

**Rollback:** redeploy the previous commit. Write migrations so the old code still works (add first, remove later).

## 6. Backups

Weekly script: `pg_dump` of the database plus a copy of the storage bucket to my laptop, then to an external drive or personal cloud. Test a restore once. Encrypt the copy: it contains body photos.

## 7. Possible future costs

| Trigger | Likely cost |
|---|---|
| More than 1 GB of photos | Supabase Pro about $25/month, or move to object storage with a larger free tier |
| No cold starts | a paid API instance, a few dollars per month |
| Custom domain | roughly ₹800–1,500 per year |
| Commercial use | paid hosting plans and licence review |
| LLM features | paid by each user through their own key |

I add nothing paid without a clear reason.
