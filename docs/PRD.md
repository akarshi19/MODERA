# Modera: Product Requirements Document

Status: **Phase 1 in progress** · Last updated: 2026-12-14

Related: [Architecture](SYSTEM_ARCHITECTURE.md) · [Database](DATABASE_DESIGN.md) · [API](API_SPECIFICATION.md) · [Roadmap](DEVELOPMENT_ROADMAP.md)

## 1. Vision

Modera is a personal wardrobe manager and styling assistant. I photograph what I own, and Modera helps me wear more of it: it suggests outfits, prepares virtual try-on prompts, shows my closet in 3D and points out which single purchase would unlock the most new outfits.

Modera is also how I am learning backend development. A design that teaches a backend concept clearly wins over a clever one, as long as it stays correct and secure.

## 2. Users

| Stage | User | Needs |
|---|---|---|
| v1 | Me (one person) | Catalogue a full wardrobe, get outfit ideas, keep photos private |
| Later | Invited users | Own isolated data, own AI API key (BYOK) |

Every table and query is multi-user from day one, even though only one account exists at first. Adding `user_id` later is far harder than having it from the start.

## 3. Problem statement

- People forget what they own and wear a small part of it repeatedly.
- Choosing an outfit for an occasion and the weather takes time.
- Purchases are made without knowing whether they match existing pieces.
- Existing tools often require paid subscriptions or send all photos to third parties.

## 4. Functional requirements

Priority: **M** = in MVP, **P** = post-MVP.

### Accounts and profile
| ID | Requirement | Priority |
|---|---|---|
| FR-ACC-1 | Register, log in, log out, log out of all devices | M |
| FR-ACC-2 | Public registration can be switched off by configuration | M |
| FR-PRO-1 | Store height, optional measurements, self-selected body shape and fit preference | M |
| FR-PRO-2 | Store skin tone and undertone as the user describes them | M |
| FR-PRO-3 | Store preferred styles, preferred and avoided colours, brands, budget, lifestyle notes, home city | M |
| FR-PRO-4 | No body or skin attribute is ever inferred from a photo and saved as fact | M |

### Digital wardrobe
| ID | Requirement | Priority |
|---|---|---|
| FR-WAR-1 | Upload photos, including several at once; each becomes a draft item | M |
| FR-WAR-2 | Keep the uploaded original unchanged; create display, thumbnail and cut-out copies separately | M |
| FR-WAR-3 | Item fields: name, category, colours, pattern, fabric, style, formality, warmth, seasons, occasions, brand, size, price, purchase date, notes | M |
| FR-WAR-4 | Add, edit, delete (restorable), permanently purge | M |
| FR-WAR-5 | Search by text; filter by category, colour, season, occasion, favourite, availability | M |
| FR-WAR-6 | Mark favourites; log wears; show wear count and last-worn date | M |
| FR-WAR-7 | Mark availability: available, laundry, repair, stored | M |

### AI analysis
| ID | Requirement | Priority |
|---|---|---|
| FR-AI-1 | Remove the background from an item photo | M |
| FR-AI-2 | Suggest dominant colours and category | M |
| FR-AI-3 | Suggest pattern, fabric appearance, style, seasons | P |
| FR-AI-4 | Suggestions never overwrite user-entered values; the user applies them | M |
| FR-AI-5 | The wardrobe is fully usable by manual entry when AI is not running | M |

### Outfits
| ID | Requirement | Priority |
|---|---|---|
| FR-OUT-1 | Generate outfits only from owned, available items for an occasion and weather | M |
| FR-OUT-2 | Show why each outfit scored as it did | M |
| FR-OUT-3 | Save outfits, create them manually, like or dislike with optional reasons | M |
| FR-OUT-4 | Feedback changes later rankings | M |
| FR-OUT-5 | Fetch weather for the home city, with manual override | P |

### Manual virtual try-on
| ID | Requirement | Priority |
|---|---|---|
| FR-TRY-1 | Store full-body photos | M |
| FR-TRY-2 | Build a prompt and a single reference board of the outfit's items | M |
| FR-TRY-3 | Copy the prompt; download the body photo and board with location metadata removed | M |
| FR-TRY-4 | Upload the externally generated result and link it to the outfit | M |
| FR-TRY-5 | Rate results, add notes, browse and compare | M |
| FR-TRY-6 | The interface states that generation happens on a third-party service and that Modera does not generate the image | M |

### 3D closet (P)
| ID | Requirement |
|---|---|
| FR-3D-1 | U-shaped room built from Three.js primitives, no Blender |
| FR-3D-2 | Orbit 360°, zoom, move between sections |
| FR-3D-3 | Open and close drawers and doors; view garments on hangers |
| FR-3D-4 | Select a garment to see its real database record |
| FR-3D-5 | A 2D list shows the same items when WebGL is unavailable |

### Shopping assistant (P)
| ID | Requirement |
|---|---|
| FR-SHP-1 | Suggest missing pieces (category + colour) ranked by new outfits enabled and versatility |
| FR-SHP-2 | List which owned items each suggestion pairs with |
| FR-SHP-3 | Respect the budget only where a price is known (see gap G7) |

## 5. Non-functional requirements

| ID | Area | Requirement |
|---|---|---|
| NFR-1 | Security | Argon2id password hashing; secrets only on the server; every request validated |
| NFR-2 | Isolation | A user can never read or change another user's data; covered by automated tests |
| NFR-3 | Privacy | Storage buckets are private; images are served by short-lived signed URLs |
| NFR-4 | Performance | List requests under 500 ms on a warm server with 500 items. Free-tier cold starts are excluded and shown in the UI |
| NFR-5 | Outfit speed | Generation under 2 s for 300 items |
| NFR-6 | Mobile | Web UI usable at 360 px width; 3D closet targets 30 fps on a mid-range phone |
| NFR-7 | Cost | ₹0 recurring; at most ₹300 one-time |
| NFR-8 | Recoverability | A documented backup and restore of database and photos |
| NFR-9 | Maintainability | Modular monolith; business rules covered by unit tests |

## 6. MVP scope

**MVP = Phases 1 to 6**, reached in two milestones.

- **M1 "My wardrobe is online"** (Phases 1–3): auth, profile, upload, edit, search, filter, favourites, wear tracking.
- **M2 "Modera styles me"** (Phases 4–6): background removal, colour and category suggestions, rule-based outfits, feedback, manual try-on.

**In the MVP on purpose:** bulk upload, availability status, formality and warmth fields, Indian wear categories.

**Not in the MVP:** 3D closet (Phase 7), shopping assistant (Phase 8), mobile app (Phase 9), BYOK and public sign-up (Phase 10), any LLM call, automatic try-on, social features, price scraping.

The 3D closet is the signature feature but comes after the MVP, because it only becomes interesting once it can show real wardrobe data.

## 7. Future scope

LLM explanations through the user's own key, packing lists for travel, outfit calendar, cost-per-wear analytics, multiple photos per item, wishlist, sharing an outfit by link.

## 8. Gaps I found in my first idea

| # | Gap | What I will do |
|---|---|---|
| G1 | No way to say an item is in the laundry | `availability` field |
| G2 | The outfit engine needs to compare how dressy and how warm items are | `formality` 1–5 and `warmth` 1–5 |
| G3 | Cataloguing a whole wardrobe one item at a time is tedious | Bulk upload creating drafts |
| G4 | Sarees, kurtas, lehengas, dupattas and similar are not listed | Seed them as categories |
| G5 | No backup plan; free tiers keep little or no history | Backup script in Phase 3 |
| G6 | No password reset; Render free blocks SMTP ports | A local reset script for v1; email API in Phase 10 |
| G7 | "Budget-aware shopping" needs prices, and there is no price source | Estimated price band per category, entered by me, in Phase 8 |
| G8 | Weather source unspecified | Open-Meteo (free, non-commercial, attribution required), manual override |
| G9 | iPhone HEIC photos are often not decodable by common server libraries | MVP accepts JPEG, PNG, WebP. Set the iPhone camera to "Most Compatible" or convert first |
| G10 | Photos carry GPS location (EXIF) | All derived and exported copies strip metadata |

## 9. Technical risks

| Risk | Impact | Mitigation |
|---|---|---|
| Image models do not fit free hosting | No AI in the cloud | Python worker runs on my laptop and pulls jobs |
| Supabase free storage is 1 GB | Uploads stop | 10 MB per-file cap, usage check, optimise later |
| Supabase free projects pause after 1 week idle | App appears broken | Document the restore step; regular use avoids it |
| Render free sleeps after 15 min | About 1 minute first load | "Waking up" state in the UI |
| A synced folder such as OneDrive | File locks, very slow installs, corrupted `node_modules` | Keep the repo outside it |
| Docker is not installed and WSL reports an error | Docker-based setup fails | Native PostgreSQL for local development; Docker optional |
| Newest major versions (NestJS 12, TypeScript 7, Drizzle 1.0 RC) differ from most tutorials | Confusing errors | Use stable releases, pin versions |
| Model licences differ from library licences | Legal problem if shared | Choose models explicitly and record each licence |
| Skin-tone and body-shape styling rules are subjective | Bad or insensitive advice | Soft, low-weight, user-controlled preferences only |
| Scope is large for a first backend project | Loss of momentum | Ship M1 before anything advanced |

## 10. Decisions (2026-12-14)

- **Originals and storage:** store the upload untouched (max 10 MB). Storage can be optimised later without sacrificing originals. At about 3–4 MB per item, 1 GB holds roughly 250 items.
- **Indian wear categories:** seed them (G4).
- **Usage:** non-commercial for now, which suits Vercel Hobby and Open-Meteo's free API.

## 11. MVP success criteria

- 50 or more real items catalogued.
- Outfit generation returns at least 3 wearable outfits for an occasion that has suitable items.
- One try-on round trip completed end to end.
- Automated tests prove one user cannot access another's data.
- I can explain every request flow without reading the code.
