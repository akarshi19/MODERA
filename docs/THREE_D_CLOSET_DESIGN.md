# Modera: 3D Closet Design (Phase 7)

Three.js + React Three Fiber + Drei, primitives only · Last updated: 2026-12-14
Related: [API](API_SPECIFICATION.md) (`GET /closet`) · [PRD](PRD.md)

## 1. Ideas in one minute

A 3D scene is a stage. A **mesh** is an actor (shape + surface), **lights** make it visible, the **camera** is the viewer's eye, and the **renderer** takes a picture up to 60 times a second. React Three Fiber lets me describe the stage as React components.

## 2. Coordinate system

- Right-handed: **X** right, **Y** up, **Z** toward the viewer.
- 1 unit = 1 metre.
- Origin at the centre of the floor.

## 3. Room dimensions

| Part | Size (w × h × d, m) | Position |
|---|---|---|
| Floor | 3.2 × 0.05 × 2.4 | centre at origin |
| Back wall | 3.2 × 2.6 × 0.05 | z = -1.2 |
| Side walls | 0.05 × 2.6 × 2.4 | x = ±1.6 |
| Cabinet depth | 0.55 | against walls |
| Hanging rod | cylinder, radius 0.015 | height 1.75 (long hang 1.95) |
| Shelf | 0.03 thick | spaced 0.35 |
| Drawer | 0.8 × 0.2 × 0.5 | lower back unit |

Top view (U shape, open at the front):

```
        z = -1.2   [ long hang | drawers + shelves | bags ]
   x=-1.6 [ tops and                        bottoms and ] x=+1.6
          [ outerwear                       shoe rack   ]
                         (open front, z = +1.2)
```

## 4. Item to zone mapping

| Slot | Zone | Shown as |
|---|---|---|
| top, outerwear | left rail | hanger with image plane |
| one_piece | back long hang | hanger with image plane |
| bottom | right rail | hanger with image plane |
| footwear | right shoe shelves | small standing image |
| bag | back shelves | standing image |
| jewellery, accessory | drawers | flat image, visible when open |

Placement is **computed** from slot and order, not stored. A rail shows about 16 hangers and has next/previous arrows. Items in laundry are dimmed.

The mapping is a pure function `(items) -> placements` with unit tests, separate from the 3D components.

## 5. Scene hierarchy

```mermaid
flowchart TD
    Canvas --> Camera[Camera + controls]
    Canvas --> Lights
    Canvas --> Room
    Room --> Floor
    Room --> Walls
    Room --> Left[Left unit] --> Rail1[Rod] --> H1[Hangers]
    Room --> Back[Back unit] --> Drawers
    Back --> Shelves
    Back --> Long[Long hang]
    Room --> Right[Right unit] --> Rail2[Rod]
    Right --> Shoes[Shoe shelves]
    Canvas -.-> Panel[HTML details panel outside the canvas]
```

A child's position is relative to its parent group: move a cabinet and its shelves move with it.

## 6. Camera and navigation

- Perspective camera, field of view 50°.
- Overview: position (0, 2.0, 3.2), target (0, 1.1, -0.3).
- Drei `OrbitControls` / `CameraControls`: full 360° rotation; distance 1.2–5; polar angle limited so the view cannot go under the floor.
- "Dollhouse" view: a wall between the camera and the room is hidden, so 360° rotation never blocks sight.
- "Navigate": click a section and the camera glides to a preset in front of it; a button returns to the overview. Free walking is a later enhancement.

## 7. Geometry and materials

- `boxGeometry` for cabinets, shelves, drawers; `cylinderGeometry` for rods; `planeGeometry` for garments; a hanger is a thin torus hook plus two thin boxes.
- Reuse geometries and materials; use instancing for hangers.
- `meshStandardMaterial` for furniture; `meshBasicMaterial` for garment images so colours stay true.
- One ambient/hemisphere light and one directional light. No real-time shadows at first.

## 8. Interaction and raycasting

**Raycasting:** an invisible line from the camera through the pointer; the first object it hits is "clicked". R3F exposes this as `onClick`, `onPointerOver`.

- Call `stopPropagation()` so a click does not pass through to the wall behind.
- Ignore clicks that moved more than a few pixels (that was a drag).
- Invisible boxes slightly larger than thin objects make touch targets usable.
- State: `selectedItemId`, `openDrawerIds`, `focusedZone`. Drawers slide on Z; doors rotate around a hinge group.

## 9. Database integration

```mermaid
sequenceDiagram
    participant C as Closet page
    participant A as API
    participant S as Storage
    C->>A: GET /closet
    A-->>C: compact items + texture URLs
    C->>S: load textures (lazy, per visible zone)
    C->>C: compute placements, render
    C->>A: click garment: GET /wardrobe/items/:id
    A-->>C: details for the HTML panel
```

Every mesh carries its `itemId`. Textures need CORS enabled on storage, and are cached by image id because signed URLs change.

## 10. Mobile performance budget

| Rule | Target |
|---|---|
| Textures | 512 px cut-out thumbnails, at most about 60 loaded |
| Draw calls | under 150 |
| Pixel ratio | `dpr={[1, 1.5]}` |
| Rendering | `frameloop="demand"` (draw only when something changes) |
| Loading | 3D code loaded only on the closet page (dynamic import, client only) |
| Fallback | 2D grid by zone |

## 11. Build order

1. One box, camera, orbit.
2. Room shell and dimensions.
3. One cabinet component, reused three times.
4. Rods and hangers with fake data.
5. Click and camera focus.
6. Drawers and doors.
7. Real data and textures.
8. Performance pass on a phone, then visual polish.

No physics, no imported models, no post-processing.
