# Modera: AI Integration Design

Last updated: 2026-12-14 · Related: [Architecture](SYSTEM_ARCHITECTURE.md) · [Database](DATABASE_DESIGN.md) · [API](API_SPECIFICATION.md)

## 1. Principles

1. The app works without AI.
2. AI output is a suggestion with a confidence, stored apart from user data.
3. No paid API and no automatic image generation in v1.
4. Body and skin attributes are never inferred.
5. Rules first, models where rules cannot work, LLMs last.

## 2. Image analysis

```mermaid
flowchart LR
    Q[queued job] --> C[worker claims]
    C --> D[download display copy]
    D --> R[remove background]
    R --> K[cluster colours]
    R --> T[zero-shot category]
    K --> U[upload cut-outs]
    T --> U
    U --> F[report suggestions]
```

| Step | Tool | Licence and caveat |
|---|---|---|
| Background removal | `rembg` with `isnet-general-use`; compare `birefnet-general-lite` | rembg is MIT. IS-Net code is Apache-2.0 (no separate licence statement found for the weights). BiRefNet repository is MIT |
| Dominant colours | k-means on visible pixels in Lab colour space, then map to a named family | Written by us |
| Category | Zero-shot with `Marqo/marqo-fashionSigLIP` against our category names | Model card says Apache-2.0 |
| Pattern, fabric, style (post-MVP) | Same model, separate label sets | Expect low accuracy for fabric |

**Important:** rembg's default model is `bria-rmbg`, which needs a paid agreement for commercial use. Always pass the model name explicitly. Re-check licences before sharing the app.

Zero-shot means the model compares a picture with text labels ("a photo of a saree") without being trained on our categories. Accuracy on Indian wear is unknown; I need to test it on my own photos.

### Worker behaviour
- Runs on the laptop (15 GB RAM, no NVIDIA GPU detected, so CPU only). Measure time per image in Phase 4.
- **Runs on demand and exits when the queue is empty.** Constant polling would keep the database awake and use up free compute hours.
- Holds only the API URL and worker token; no database or storage keys.
- Python 3.13 is installed; if a model library lacks support, use 3.12 in a virtual environment.

### Reliability
| Problem | Handling |
|---|---|
| Worker crashes mid-job | Lease (`locked_until`) expires and the job is claimable again |
| Same result sent twice | `complete` is idempotent |
| Repeated failure | Stops after `max_attempts`; user can re-queue |
| Poor cut-out | Original and display copies remain; user can re-run or ignore |

## 3. Outfit recommendation engine

A pure function in the API: same input, same output. Easy to test.

```mermaid
flowchart TD
    A[Items: active, available, not deleted] --> B[Hard filters: season, weather]
    B --> C[Build from templates]
    C --> D[Score]
    D --> E[Keep best cores]
    E --> F[Add outerwear, bag, jewellery]
    F --> G[Diversify and explain]
```

**Templates:** `top + bottom + footwear` or `one_piece + footwear`; optional `outerwear` (when cool), `bag`, `jewellery`, `accessory`. Sarees and dupattas need category-specific pairing rules, designed in Phase 5.

**Hard filters** remove items; **soft scores** rank them. Too many hard filters give empty results, so occasion is mostly soft (formality distance).

**Score** (each 0–1; starting weights to tune):

| Factor | Weight | Meaning |
|---|---|---|
| color | 0.30 | Neutrals go with anything; analogous and complementary pairs score well; many strong colours score low |
| formality | 0.25 | Close to the occasion and consistent across items |
| weather | 0.15 | Warmth and season suit the temperature |
| preference | 0.10 | Profile styles, preferred and avoided colours, favourites |
| feedback | 0.15 | Learned from likes and dislikes |
| freshness | 0.05 | Items not worn recently |

**Performance:** score core combinations first (for example 60 × 40 × 30 = 72,000), keep the best, then add extras greedily. This avoids multiplying every accessory with every core.

**Diversity:** one item appears in at most two returned outfits.

**Explanations** come from templates tied to the highest factors. No LLM needed.

### Skin tone, body shape and height
These only nudge the ranking through preferences I choose (colours I feel good in, fit I like). The app does not say what "suits" a body.

## 4. Personalization from feedback

For each item and each item pair seen in rated outfits:

```
affinity = (likes - dislikes) / (likes + dislikes + 2)      range -1 to 1
score    = (affinity + 1) / 2                               0.5 means "no information"
```

The `+2` is smoothing: a single dislike should not bury an item. Try-on reactions count too. Computed at request time from `outfit_feedback` and `tryon_results`; no training, fully explainable.

## 5. Manual virtual try-on

```mermaid
sequenceDiagram
    actor U as Me
    participant M as Modera
    participant X as External AI site
    U->>M: choose outfit and body photo
    M-->>U: prompt, body photo, reference board
    U->>X: upload both images, paste prompt
    X-->>U: generated image
    U->>M: upload result
    M-->>U: saved, linked to outfit
```

- The **reference board** is composed in the browser from item cut-outs, each labelled A, B, C.
- The **prompt** comes from a versioned template on the server.

Draft template (`tryon-1`):

```
Image 1 is a photo of me. Image 2 is a reference board of clothing items labelled by letter.
Create a realistic full-length photo of the person in Image 1 wearing these items:
{for each: "A: {colour} {pattern} {fabric} {category}, worn as {slot}"}
Keep my face, body proportions, skin tone, hair, pose and background unchanged.
Match each item's colour, pattern, length and details to the reference.
Do not add clothing or accessories that are not listed. Do not slim or reshape the body.
```

Item names and notes are the user's own text and are inserted as plain descriptions. Personal notes are never put in the prompt.

The UI must say: "Modera does not generate this image. You are about to share your photo with a third-party service under its own privacy terms."

Results vary and may not be faithful to the garment or the body. They are previews, not fit predictions.

## 6. Future BYOK (Phase 10)

- Keys are entered once, encrypted with AES-256-GCM using a master key from the server environment, and never returned or logged.
- Only the server calls providers; the browser never holds the key.
- One small provider interface; per-user usage records and a monthly limit.
- LLMs are used only for explanations or advanced advice, with the rule engine still deciding what is wearable.
- Treat LLM output as untrusted: validate that it references only the user's own item ids.

## 7. Privacy

| Data | Where it goes |
|---|---|
| Item photos | Private storage; my laptop for analysis |
| Body photos | Private storage; a third party only when I upload them myself |
| Measurements, skin tone | Database only; optional; deletable |
| Weather lookup | Rounded coordinates to Open-Meteo |
| Future LLM calls | Only with explicit opt-in; text attributes by default, not photos |
