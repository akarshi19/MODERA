# Modera: REST API Specification

Base path: `/api/v1` · JSON · Last updated: 2026-12-14
Related: [Database](DATABASE_DESIGN.md) · [Architecture](SYSTEM_ARCHITECTURE.md)

## 1. Conventions

- JSON fields are `camelCase` (database columns are `snake_case`).
- Ids are UUIDs; timestamps are ISO-8601 UTC; dates are `YYYY-MM-DD`; money is a string such as `"1499.00"`.
- **Auth:** `Session` = cookie `modera_session` or `Authorization: Bearer <token>`. `Worker` = `Authorization: Bearer <WORKER_TOKEN>`. `None` = public.
- **Ownership:** another user's resource returns `404`, not `403`, so ids cannot be probed.
- **Pagination:** `?page=1&pageSize=24` (max 100). Response: `{ "data": [...], "page": 1, "pageSize": 24, "total": 57 }`.
- **Validation:** unknown fields are rejected.
- **CSRF:** cookie-authenticated `POST`, `PUT`, `PATCH`, `DELETE` must send an allowed `Origin`.

### HTTP methods
| Method | Meaning | Idempotent |
|---|---|---|
| GET | Read | yes |
| POST | Create or perform an action | no (unless stated) |
| PUT | Set to exactly this | yes |
| PATCH | Change some fields | not guaranteed |
| DELETE | Remove | yes |

### Errors (RFC 9457, `application/problem+json`)
```json
{
  "type": "https://modera.local/problems/validation",
  "title": "Validation failed",
  "status": 422,
  "detail": "1 field is invalid",
  "errors": [{ "field": "formality", "message": "Must be between 1 and 5" }],
  "requestId": "req_01H..."
}
```

| Status | When |
|---|---|
| 400 | Malformed request |
| 401 | Not logged in or session expired |
| 403 | Logged in but the action is disabled (e.g. registration off) |
| 404 | Not found or not yours |
| 409 | Conflict (email taken, upload already completed differently) |
| 413 | File too large |
| 415 | Unsupported file type |
| 422 | Valid JSON, invalid values |
| 429 | Too many attempts |
| 500 | Unexpected; no internal details |
| 503 | Database unavailable |

All `Session` endpoints can return 401, 422 and 500; only extra errors are listed below.

## 2. Health
| Method & path | Auth | Response |
|---|---|---|
| GET `/health` | None | `200 {"status":"ok"}`, no database call |
| GET `/health/ready` | None | `200` if the database answers, else `503` |

## 3. Authentication (Phase 2)
| Method & path | Auth | Success | Errors |
|---|---|---|---|
| POST `/auth/register` | None | 201 user + cookie | 403, 409, 429 |
| POST `/auth/login` | None | 200 user + cookie | 401, 429 |
| POST `/auth/logout` | Session | 204 | |
| POST `/auth/logout-all` | Session | 204 | |
| GET `/auth/me` | Session | 200 user | |

```http
POST /api/v1/auth/register
{ "email": "you@example.com", "password": "at least 10 characters", "displayName": "Asha" }

201 Created
{ "user": { "id": "7c1e...", "email": "you@example.com", "displayName": "Asha" } }
```
Login failures always say "Invalid email or password". A mobile client sends `"client": "mobile"` at login to receive `token` in the body instead of a cookie.

## 4. Profile (Phase 2)
| Method & path | Auth | Success |
|---|---|---|
| GET `/profile` | Session | 200 |
| PATCH `/profile` | Session | 200 |

```http
PATCH /api/v1/profile
{ "heightIn": 65, "fitPreference": "relaxed", "preferredColors": ["navy","cream"], "budgetMax": "3000.00" }
```
Send `null` to clear a field.

## 5. Reference data (Phase 3)
| Method & path | Auth | Response |
|---|---|---|
| GET `/categories` | Session | `[{id, parentId, slug, name, slot}]` |
| GET `/occasions` | Session | `[{id, slug, name, formality}]` |

## 6. Uploads (Phase 3)
| Method & path | Auth | Success | Errors |
|---|---|---|---|
| POST `/uploads` | Session | 201 | 413, 415 |
| POST `/uploads/{imageId}/complete` | Session | 200 (idempotent) | 404, 409 not uploaded yet, 413, 415 |

```http
POST /api/v1/uploads
{ "purpose": "item", "mimeType": "image/jpeg", "byteSize": 3145728 }

201
{ "imageId": "a1...", "uploadUrl": "https://...", "expiresAt": "2026-12-14T10:00:00Z" }
```
Client then `PUT`s the bytes to `uploadUrl`, then calls `complete`:

```json
{ "image": { "id": "a1...", "status": "ready",
    "urls": { "display": "https://...", "thumbnail": "https://...", "cutout": null, "cutoutThumbnail": null } } }
```
Allowed types: JPEG, PNG, WebP. Maximum 10 MB.

## 7. Wardrobe (Phase 3)
| Method & path | Auth | Success | Errors |
|---|---|---|---|
| GET `/wardrobe/items` | Session | 200 page | |
| POST `/wardrobe/items` | Session | 201 | 404 image, 409 image already used |
| GET `/wardrobe/items/{id}` | Session | 200 | 404 |
| PATCH `/wardrobe/items/{id}` | Session | 200 | 404 |
| DELETE `/wardrobe/items/{id}` | Session | 204 (soft) | 404 |
| POST `/wardrobe/items/{id}/restore` | Session | 200 | 404 |
| POST `/wardrobe/items/{id}/purge` | Session | 204 | 404 |
| PUT `/wardrobe/items/{id}/wears/{date}` | Session | 204 (idempotent) | 404 |
| DELETE `/wardrobe/items/{id}/wears/{date}` | Session | 204 | 404 |

**List query parameters:** `q`, `categoryId` (includes child categories), `slot`, `color` (family), `season`, `occasionId`, `favorite`, `availability`, `status`, `deleted=true`, `sort` (`newest`, `name`, `lastWorn`, `wearCount`), `page`, `pageSize`.

```http
POST /api/v1/wardrobe/items
{ "imageId": "a1..." }                       // creates a draft

PATCH /api/v1/wardrobe/items/{id}
{ "status": "active", "name": "Burgundy knit top", "categoryId": 12,
  "colors": [{ "hex": "#6D1A36", "family": "burgundy" }],
  "occasionIds": [1, 2], "seasons": ["winter","autumn"],
  "formality": 3, "warmth": 3 }
```
`colors` and `occasionIds` replace the whole list.

Item response:
```json
{ "id": "i1...", "status": "active", "name": "Burgundy knit top",
  "category": { "id": 12, "name": "Sweater", "slot": "top" },
  "colors": [{ "hex": "#6D1A36", "family": "burgundy", "share": null, "source": "user" }],
  "pattern": null, "fabric": null, "style": null, "formality": 3, "warmth": 3,
  "seasons": ["winter","autumn"], "occasionIds": [1,2], "availability": "available",
  "brand": null, "size": null, "purchasePrice": null, "purchaseCurrency": null,
  "purchaseDate": null, "notes": null, "isFavorite": false,
  "wearCount": 0, "lastWornOn": null,
  "image": { "id": "a1...", "urls": { "thumbnail": "https://..." } },
  "createdAt": "...", "updatedAt": "..." }
```
Signed image URLs expire after one hour; re-fetch rather than store them.

## 8. Analysis (Phase 4)
| Method & path | Auth | Success | Errors |
|---|---|---|---|
| POST `/wardrobe/items/{id}/analysis` | Session | 202 job (returns the active job if one exists) | 404 |
| GET `/wardrobe/items/{id}/analysis` | Session | 200 latest job + suggestions | 404 |
| POST `/wardrobe/items/{id}/analysis/apply` | Session | 200 item | 404, 409 no result |

```json
GET response
{ "job": { "id": "j1...", "status": "succeeded", "attempts": 1 },
  "suggestions": {
    "categoryId": { "value": 12, "confidence": 0.82 },
    "colors": { "value": [{ "hex": "#6D1A36", "family": "burgundy", "share": 0.91 }], "confidence": 0.9 } } }

POST apply
{ "fields": ["categoryId", "colors"] }
```

### Worker endpoints
| Method & path | Auth | Success | Errors |
|---|---|---|---|
| POST `/worker/jobs/claim` | Worker | 200 job, or 204 if the queue is empty | 401 |
| POST `/worker/jobs/{id}/complete` | Worker | 204 (idempotent) | 401, 404, 409 lease lost |
| POST `/worker/jobs/{id}/fail` | Worker | 204 | 401, 404, 409 |

```json
claim request   { "workerName": "laptop" }
claim response  { "jobId": "j1...", "leaseExpiresAt": "...",
                  "downloadUrl": "https://...",
                  "uploadUrls": { "cutout": "https://...", "cutoutThumbnail": "https://..." },
                  "categories": [{ "id": 12, "name": "Sweater" }] }
complete request { "workerName": "laptop", "models": { "segmentation": "isnet-general-use" },
                   "suggestions": { } }
```
The worker token can reach every user's queued images. Keep it only on a machine I control.

## 9. Outfits (Phase 5)
| Method & path | Auth | Success | Errors |
|---|---|---|---|
| POST `/outfits/generate` | Session | 200 candidates (nothing saved) | |
| GET `/outfits` | Session | 200 page (`occasionId`, `reaction`) | |
| POST `/outfits` | Session | 201, or 200 if that combination exists | 404 item, 422 invalid combination |
| GET `/outfits/{id}` | Session | 200 | 404 |
| PATCH `/outfits/{id}` | Session | 200 (`name`, `occasionId`, `isSaved`) | 404 |
| DELETE `/outfits/{id}` | Session | 204 | 404 |
| PUT `/outfits/{id}/feedback` | Session | 200 | 404 |
| DELETE `/outfits/{id}/feedback` | Session | 204 | 404 |
| PUT `/outfits/{id}/wears/{date}` | Session | 204 (idempotent) | 404 |

```http
POST /api/v1/outfits/generate
{ "occasionId": 1, "season": "winter", "temperatureC": 18,
  "mustIncludeItemIds": [], "limit": 5 }

200
{ "engineVersion": "rules-1",
  "outfits": [{
    "items": [{ "itemId": "i1...", "slot": "top" }, { "itemId": "i2...", "slot": "bottom" },
              { "itemId": "i3...", "slot": "footwear" }],
    "score": 0.81,
    "breakdown": { "color": 0.9, "formality": 0.85, "weather": 0.8, "preference": 0.7, "feedback": 0.5, "freshness": 0.9 },
    "reasons": ["Burgundy pairs well with black", "Not worn in 3 weeks"] }],
  "warnings": [] }

POST /api/v1/outfits
{ "itemIds": ["i1...","i2...","i3..."], "occasionId": 1, "source": "generated" }

PUT /api/v1/outfits/{id}/feedback
{ "reaction": -1, "reasons": ["comfort"], "comment": "Shoes hurt" }
```
An empty result is `200` with a warning such as "No footwear is available for this occasion". To dislike a suggestion, save it with `isSaved: false`, then send feedback.

For generated saves the server recomputes score and breakdown; it never trusts scores sent by the client.

## 10. Try-on (Phase 6)
| Method & path | Auth | Success | Errors |
|---|---|---|---|
| GET `/body-photos` | Session | 200 | |
| POST `/body-photos` | Session | 201 `{imageId, label, isDefault}` | 404, 409 |
| PATCH `/body-photos/{id}` | Session | 200 | 404 |
| DELETE `/body-photos/{id}` | Session | 204 (removes its files) | 404 |
| POST `/tryon/sessions` | Session | 201 | 404 |
| GET `/tryon/sessions` | Session | 200 page (`outfitId`) | |
| GET `/tryon/sessions/{id}` | Session | 200 with results | 404 |
| DELETE `/tryon/sessions/{id}` | Session | 204 | 404 |
| POST `/tryon/sessions/{id}/results` | Session | 201 `{imageId, platform}` | 404, 409 |
| PATCH `/tryon/results/{id}` | Session | 200 (`reaction`, `notes`) | 404 |
| DELETE `/tryon/results/{id}` | Session | 204 | 404 |

```http
POST /api/v1/tryon/sessions
{ "outfitId": "o1...", "bodyPhotoId": "b1..." }

201
{ "id": "s1...", "promptText": "Using the first image ...", "promptVersion": "tryon-1",
  "bodyPhotoUrl": "https://...",
  "items": [{ "itemId": "i1...", "label": "A", "imageUrl": "https://..." }],
  "results": [] }
```
The reference board is assembled in the browser from `items`. Image URLs are metadata-free copies, never originals.

## 11. Closet (Phase 7)
| Method & path | Auth | Response |
|---|---|---|
| GET `/closet` | Session | All active, non-deleted items in compact form: `{items:[{id,name,slot,categoryId,colorHex,availability,textureUrl}]}` |

`textureUrl` is the cut-out thumbnail, or the thumbnail when there is no cut-out. Details come from `GET /wardrobe/items/{id}`.

## 12. Shopping (Phase 8)
| Method & path | Auth | Response |
|---|---|---|
| GET `/shopping/suggestions?occasionId=&limit=` | Session | `[{categoryId, colorFamily, newOutfitCount, pairsWithItemIds, priceBand, reason}]` |

## 13. BYOK (Phase 10, outline only)
`GET /account/api-keys` (hints only), `PUT /account/api-keys/{provider}`, `DELETE /account/api-keys/{provider}`. A stored key is never returned.

## 14. Current implementation

Until cloud storage is added, photos are uploaded to the API and kept on local disk:

- `PUT /wardrobe/items/{id}/image` (multipart field `photo`, JPEG, PNG or WebP, 10 MB)
- `GET /wardrobe/items/{id}/image?size=display|thumbnail`

These replace the `/uploads` endpoints. Items report `hasImage` instead of signed URLs, and filters use `occasion` (a name) instead of `occasionId`.
- Outfits: `POST /outfits/generate` takes `occasion` (a name), `season` and `limit`. Feedback is stored on the outfit row (`reaction`); `DELETE /outfits/{id}` removes it. Shoes are optional, with a warning when there are none.
- Profile: `GET` and `PATCH /profile`; `budgetMin` and `budgetMax` are whole rupees. Preferred and avoided colours affect outfit ranking.
