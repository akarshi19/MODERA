# Modera: Database Design

PostgreSQL · managed with Drizzle migrations · Last updated: 2026-12-14
Related: [API](API_SPECIFICATION.md) · [Architecture](SYSTEM_ARCHITECTURE.md)

This document describes the target design. Tables are **created phase by phase**, not all at once.

## 1. Conventions

- Table and column names: `snake_case`, plural tables.
- Primary keys: `uuid` default `gen_random_uuid()`; small lookup tables use `smallint`.
- Every table has `created_at timestamptz not null default now()`; editable tables also `updated_at`.
- Money: `numeric(10,2)` plus `char(3)` currency. Never floating point.
- Fixed lists: `text` with a `CHECK` constraint (easier to change than a Postgres enum type).

## 2. ER diagram

```mermaid
erDiagram
    users ||--|| profiles : has
    users ||--o{ sessions : has
    users ||--o{ images : owns
    users ||--o{ wardrobe_items : owns
    users ||--o{ outfits : owns
    users ||--o{ body_photos : owns
    categories ||--o{ categories : parent_of
    categories ||--o{ wardrobe_items : classifies
    images ||--o| wardrobe_items : pictures
    wardrobe_items ||--o{ item_colors : has
    wardrobe_items ||--o{ item_occasions : suits
    occasions ||--o{ item_occasions : tagged
    wardrobe_items ||--o{ wear_logs : worn
    wardrobe_items ||--o{ outfit_items : part_of
    outfits ||--o{ outfit_items : contains
    occasions |o--o{ outfits : intended_for
    outfits ||--o| outfit_feedback : rated
    images ||--o{ analysis_jobs : analysed_by
    analysis_jobs ||--o| analysis_results : produces
    images ||--o| body_photos : pictures
    outfits ||--o{ tryon_sessions : tried
    body_photos ||--o{ tryon_sessions : used_in
    tryon_sessions ||--o{ tryon_results : yields
    images ||--o| tryon_results : pictures
```

## 3. Tables

Legend: PK primary key · FK foreign key · NN not null · U unique.

### users (Phase 2)
| Column | Type | Rules |
|---|---|---|
| id | uuid | PK |
| email | text | NN; unique on `lower(email)` |
| password_hash | text | NN (argon2id) |
| display_name | text | NN |
| created_at, updated_at | timestamptz | NN |

### sessions (Phase 2)
| Column | Type | Rules |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | NN, FK users, on delete cascade |
| token_hash | text | NN, U |
| expires_at | timestamptz | NN |
| last_used_at | timestamptz | NN |
| user_agent | text | |
| created_at | timestamptz | NN |

### profiles (Phase 2): one-to-one with users
| Column | Type | Rules |
|---|---|---|
| user_id | uuid | PK and FK users, cascade |
| height_in | numeric(4,1) | inches, 20–100, checked by the API |
| chest_cm, waist_cm, hip_cm, inseam_cm | numeric(5,1) | optional, CHECK > 0 |
| body_shape, fit_preference | text | self-selected |
| skin_tone, undertone | text | self-described |
| preferred_styles, preferred_colors, avoided_colors, favorite_brands | text[] | NN default `{}` |
| budget_min, budget_max | numeric(10,2) | CHECK min ≤ max |
| currency | char(3) | NN default `INR` |
| lifestyle_notes | text | |
| home_city | text | |
| home_lat, home_lon | numeric(5,2) | rounded to about 1 km on purpose |
| created_at, updated_at | timestamptz | NN |

### images (Phase 3): one row per uploaded photograph
| Column | Type | Rules |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | NN, FK users, cascade |
| purpose | text | NN, CHECK `item`, `body`, `tryon` |
| status | text | NN, CHECK `pending`, `ready`, `failed` |
| original_key | text | NN, U |
| display_key, thumbnail_key | text | set when ready |
| cutout_key, cutout_thumbnail_key | text | set by the AI worker |
| mime_type | text | NN |
| byte_size | integer | NN, CHECK > 0 |
| width, height | integer | |
| sha256 | text | used to warn about duplicate uploads |
| created_at, updated_at | timestamptz | NN |

Also `UNIQUE (id, user_id)` (see section 4).

### categories (Phase 3): seeded lookup
| Column | Type | Rules |
|---|---|---|
| id | smallint | PK |
| parent_id | smallint | FK categories, null for top level |
| slug | text | NN, U |
| name | text | NN |
| slot | text | NN, CHECK `top`, `bottom`, `one_piece`, `outerwear`, `footwear`, `bag`, `jewellery`, `accessory` |

`slot` tells the outfit engine where a garment goes. A "kurta" and a "T-shirt" are different categories but both fill `top`.

### occasions (Phase 3): seeded lookup
`id smallint PK`, `slug text U NN`, `name text NN`, `formality smallint NN CHECK 1–5`.
Seeds: office, casual, college, party, wedding, date, travel, formal, festival.

### wardrobe_items (Phase 3)
| Column | Type | Rules |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | NN, FK users, cascade |
| image_id | uuid | U; FK `(image_id, user_id)` → images. Null after purge |
| category_id | smallint | FK categories |
| status | text | NN default `draft`, CHECK `draft`, `active` |
| name | text | |
| pattern, fabric, style | text | |
| formality, warmth | smallint | CHECK 1–5 |
| seasons | text[] | NN default `{}`, CHECK subset of `summer`, `monsoon`, `autumn`, `winter`, `spring` |
| availability | text | NN default `available`, CHECK `available`, `laundry`, `repair`, `stored` |
| brand, size | text | |
| purchase_price | numeric(10,2) | CHECK ≥ 0 |
| purchase_currency | char(3) | |
| purchase_date | date | |
| notes | text | |
| is_favorite | boolean | NN default false |
| deleted_at | timestamptz | null = not deleted |
| purged_at | timestamptz | set when files and personal fields are removed |
| created_at, updated_at | timestamptz | NN |

Table check: `status = 'draft' OR purged_at IS NOT NULL OR (name IS NOT NULL AND category_id IS NOT NULL)`.
Also `UNIQUE (id, user_id)`.

### item_colors (Phase 3)
`item_id uuid FK cascade`, `position smallint CHECK 1–3`, `hex char(7) NN`, `family text NN`, `share numeric(4,3)`, `source text CHECK user|ai`.
PK `(item_id, position)`. Position 1 is the dominant colour.

### item_occasions (Phase 3): many-to-many
`item_id uuid FK cascade`, `occasion_id smallint FK`. PK `(item_id, occasion_id)`.

### wear_logs (Phase 3)
| Column | Type | Rules |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | NN |
| item_id | uuid | NN; FK `(item_id, user_id)` → wardrobe_items, cascade |
| outfit_id | uuid | FK outfits, set null on delete (added in Phase 5) |
| worn_on | date | NN |
| created_at | timestamptz | NN |

`UNIQUE (item_id, worn_on)`: logging the same day twice changes nothing.

### analysis_jobs (Phase 4): the queue
| Column | Type | Rules |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | NN |
| image_id | uuid | NN; FK `(image_id, user_id)` → images, cascade |
| status | text | NN, CHECK `queued`, `processing`, `succeeded`, `failed` |
| attempts | smallint | NN default 0 |
| max_attempts | smallint | NN default 3 |
| locked_until | timestamptz | lease expiry |
| claimed_by | text | worker name |
| error_message | text | |
| created_at, updated_at | timestamptz | NN |

Partial unique index on `(image_id)` where `status in ('queued','processing')`: at most one active job per image.

### analysis_results (Phase 4)
`id uuid PK`, `job_id uuid NN U FK cascade`, `models jsonb NN` (names and versions), `suggestions jsonb NN` (values with confidence), `created_at`.

`jsonb` is right here: the shape varies between model versions and we do not filter on it.

### outfits (Phase 5)
| Column | Type | Rules |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | NN, FK users, cascade |
| name | text | |
| occasion_id | smallint | FK occasions |
| source | text | NN, CHECK `generated`, `manual` |
| item_signature | text | NN; hash of sorted item ids |
| is_saved | boolean | NN default true |
| score | numeric(4,3) | |
| score_breakdown | jsonb | snapshot at generation time |
| engine_version | text | |
| deleted_at | timestamptz | |
| created_at, updated_at | timestamptz | NN |

`UNIQUE (user_id, item_signature)` and `UNIQUE (id, user_id)`.
Saving the same combination again returns the existing row (and un-deletes it).

### outfit_items (Phase 5)
`outfit_id`, `item_id`, `user_id uuid NN`, `slot text NN`.
PK `(outfit_id, item_id)`. FK `(outfit_id, user_id)` → outfits, cascade. FK `(item_id, user_id)` → wardrobe_items.

### outfit_feedback (Phase 5)
| Column | Type | Rules |
|---|---|---|
| outfit_id | uuid | PK |
| user_id | uuid | NN; FK `(outfit_id, user_id)` → outfits, cascade |
| reaction | smallint | NN, CHECK in (-1, 1) |
| reasons | text[] | NN default `{}` (colour, fit, comfort, occasion, other) |
| comment | text | |
| created_at, updated_at | timestamptz | NN |

### body_photos (Phase 6)
`id uuid PK`, `user_id NN`, `image_id uuid NN U` (FK `(image_id, user_id)` → images), `label text NN`, `is_default boolean NN default false`, timestamps. `UNIQUE (id, user_id)`.
Partial unique index on `(user_id)` where `is_default`: only one default.

### tryon_sessions (Phase 6)
`id uuid PK`, `user_id NN`, `outfit_id NN` (FK `(outfit_id, user_id)`), `body_photo_id uuid` (FK body_photos, set null on delete), `prompt_text text NN`, `prompt_version text NN`, `created_at`. `UNIQUE (id, user_id)`.
The prompt is stored as a snapshot so history stays true when templates change.

### tryon_results (Phase 6)
`id uuid PK`, `user_id NN`, `session_id NN` (FK `(session_id, user_id)`, cascade), `image_id uuid NN U` (FK `(image_id, user_id)`), `platform text`, `reaction smallint CHECK in (-1,1)`, `notes text`, timestamps.

A session with no results is "waiting"; the status is derived, not stored.

### Later phases (not designed in detail)
- Phase 8: `price_bands` (user_id, category_id, min, max).
- Phase 10: `api_keys` (user_id, provider, ciphertext, iv, auth_tag, key_hint) and `usage_events`.

## 4. Ownership enforced by the database

The service layer always filters by `user_id`. As a second lock, child tables reference the parent with **two columns**:

```sql
FOREIGN KEY (item_id, user_id) REFERENCES wardrobe_items (id, user_id)
```

Even with a bug in the API, the database refuses to put user A's shirt into user B's outfit. This is why parents declare `UNIQUE (id, user_id)`.

## 5. Indexes

Postgres indexes primary keys and unique constraints automatically, but **not** foreign keys.

| Index | Serves |
|---|---|
| `sessions (user_id)` | log out everywhere |
| `images (user_id)` | storage usage |
| `wardrobe_items (user_id, created_at desc) WHERE deleted_at IS NULL` | wardrobe list |
| `wardrobe_items (user_id, category_id) WHERE deleted_at IS NULL` | category filter |
| `item_occasions (occasion_id)` | occasion filter |
| `wear_logs (user_id, worn_on desc)` | history |
| `analysis_jobs (created_at) WHERE status = 'queued'` | claiming the next job |
| `outfits (user_id, created_at desc) WHERE deleted_at IS NULL` | outfit list |
| `outfit_items (item_id)` | "which outfits use this item?" |
| `tryon_sessions (user_id, created_at desc)`, `tryon_results (session_id)` | history |

Text search starts with `ILIKE` on name, brand and notes. With a few hundred rows no search index is needed. Measure with `EXPLAIN ANALYZE` before adding more.

## 6. Normalization decisions

| Decision | Reasoning |
|---|---|
| Colours and occasions in their own tables | They are filtered and joined on (1NF, many-to-many) |
| `seasons`, preference lists as arrays | Small fixed or free lists, always read with the row. A deliberate, documented exception |
| Wear count not stored | `COUNT(*)` from `wear_logs`; a stored counter can drift |
| Personalization weights not stored | Computed from feedback; add a table only if measured as slow |
| `score_breakdown`, `prompt_text` stored | Historical snapshots, not duplicates |
| AI suggestions separate from item columns | Guess and fact have different owners |

## 7. Transactions

| Operation | Why it must be all-or-nothing |
|---|---|
| Register: user + profile | No user without a profile |
| Create or update item with colours and occasions | No half-saved item |
| Create outfit + outfit_items | No empty outfit |
| Log an outfit as worn | All items get the log, or none |
| Claim a job (`FOR UPDATE SKIP LOCKED`) | Two workers never take the same job |
| Complete a job: result + image keys + status | Result and status cannot disagree |

Storage is **not** part of a database transaction. Order the steps so a failure leaves an orphan file (harmless, cleanable) rather than a row pointing to nothing.

## 8. Deletion

- Delete item: set `deleted_at`. It disappears from lists and generation; history stays.
- Purge item: delete its files, clear `image_id` and personal fields, set `purged_at`. Outfits containing it are marked deleted.
- Delete account (Phase 10): delete storage folder `{userId}/`, then the user row; cascades remove the rest.

## 9. Migration rules

Generate with drizzle-kit, **read the SQL**, commit it. Never edit an applied migration. Seeds for `categories` and `occasions` are idempotent (`ON CONFLICT DO NOTHING`).

## 10. Current implementation

I simplified these for the first version:

- `colors`, `seasons` and `occasions` are `text[]` columns on `wardrobe_items`, not separate tables.
- A photo is a folder id (`image_id`) on the item; there is no `images` table yet.
- `categories` is flat (no `parent_id`), and there are no `profiles` yet.
- Items are created complete; there is no draft status.
