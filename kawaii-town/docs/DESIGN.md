# Kawaii Town — Game Design & Technical Roadmap

An open-ended pastel digital dollhouse and life-simulation sandbox. You can't
fail, nothing is on a timer, and there are no forced quests. Every character
and prop can be touched, dragged, dropped on something else or tapped.

> **Art direction.** Soft pinks, creams and pastel rainbows, red ribbon bows,
> round chibi shapes, polka dots and gingham. Everything is an **original**
> kawaii design: the characters are drawn procedurally in SVG, props use system
> emoji plus CSS-drawn furniture, and there are no trademarked characters or
> logos. "Grumble" is an original grumpy green holiday creature.

---

## 1. Pillars

| Pillar | How it shows up |
|---|---|
| **Touch everything** | All props are entities: drag, drop onto something, tap. Drops are resolved by data tags, not per-item code. |
| **No fail states** | Jobs give you gentle hints ("Almost! I'd still love a lamp"), the daily gift says "come back tomorrow", and there are no currencies or timers. |
| **Your story** | Character Studio, the Movie Studio recorder and co-op rooms all support player-made stories. |
| **Content is data** | Packs, items, rooms, jobs and character parts are all JSON. Adding a sofa means adding one JSON row. |

## 2. Core sandbox systems (built in Phase 1)

### 2.1 Interaction grammar (`src/engine/interactions.ts`)
| Drag… | …onto | Result |
|---|---|---|
| character | `seat` | sits (seat snap and sit pose) |
| character | `bed` / `crib` (babies & toddlers only) | sleeps (lie-down pose, Zzz) |
| character | `bath` (bathtub, pool, float) | swims / bathes with bubbles |
| baby / toddler | teen / grown-up | gets carried in arms |
| `food` / `drink` | character | eats it (chomp sfx, "Yum!" face, item consumed) |
| `makeup:<field>:<value>` | character | applies blush, lipstick, eyeshadow or a sticker (tap again to remove) |
| `hairtool[:style]` | character | brush cycles styles; curler, scissors and dryer set a style |
| `dye:<color>` | character | dyes hair (or fur, for animals) |
| `outfit:` / `hat:` / `wings:` | character | changes the outfit, hat or wings |
| `wear:back/head/face` | character | backpack, headphones, goggles snap on and follow the character |
| `holdable` | character | snaps to the character's hand (plush → happy, tech → curious face) |
| small item | `surface` / `container` | sits on a table or shelf level and moves with it |
| `beaker` | `beaker` | colours mix: R+B=purple, Y+B=green, R+Y=orange, all three = 🌈 |
| `beaker` | character | a "magic" potion recolours their outfit |
| anything | 🗑️ | puts it away |

**Tap actions** (`ItemDef.tap`): `toggle` (lamps, TV, fireplace glow at
night), `board` (cycles the grade-specific chalkboard lines), `unwrap`
(presents, mystery boxes, claw machine), `unbox` (layered tech unboxing),
`dispense` (Daily Gift), `microscope`, `erupt` (volcano), `music`, `sparkle`.
Tapping a character makes them react and say hello.

### 2.2 Rendering & depth (`src/engine/scene.ts`)
* Logical stage 1000×620 (wall 0–380, floor 380–620), scaled to fit any screen.
* Entities are anchored bottom-centre. Z-order: wall layer < rugs < floor
  props and characters sorted by `y` (depth) < attachments relative to their
  parent (a backpack sits *behind* its wearer, a held item in front).
* Attachments form a tree (`parent` + `slot`), so moving a table carries its
  cake, and moving a sofa carries whoever is sitting on it.
* Pointer Events handle mouse, touch and pen in one code path. In the drawer, pulling
  an item up lifts it into the room, and swiping sideways scrolls.

### 2.3 Time & weather (`src/engine/environment.ts`)
The world bar has 4 times × 4 weathers. These are set as `data-time` and `data-weather` on
`<html>`, and CSS variables drive the sky gradients in every window and on the map, the
room tint (multiply blend) and lamp glow at night. Weather particles
(rain, snow, rainbow arc, snow ground) are generated into each sky.

### 2.4 Persistence (`src/engine/store.ts`)
Single store, versioned `localStorage` save (debounced autosave). Every
mutation emits a `StoreEvent`, and the renderer, autosave, the Movie Recorder and
co-op all subscribe to the same stream.

## 3. Character Creator

* **Species:** human, bunny, kitten, puppy, bear, frog, penguin, fox, unicorn,
  cloudling, mochi blob, plus seasonal snowman, reindeer and Grumble.
* **Ages:** baby, toddler, kid, teen, grown-up (scale and affordances differ,
  e.g. only little ones fit in cribs or get carried).
* **Humans:** 8 skin tones, 12 hairstyles, 13 dyes plus highlights, 7 eye styles,
  9 expressions, blush, lipstick, eyeshadow, face stickers, 16 outfits × 12
  colours, shoes, bows, glasses, hats and headbands, backpacks, wings.
* **Animals:** fur colours, patterns (spots, eye patch, stripes, belly, hearts),
  ear shapes, collars, mini-outfits and accessories.
* **Seasonal cast:** Santa, Jingle the Elf, Flurry the Snowman, Dasha the
  Reindeer, Grumble, Cupid and the Easter Bunny. They hide when their pack is off.

## 4. World locations

| Location | Status | Rooms |
|---|---|---|
| 🏡 Home Designer | Phase 1 | Bedroom, Lounge, Kitchen, Nursery, Bathroom, Empty Apartment, Job Site |
| 🏫 Sunny Bow Elementary | Phase 1 | Kindergarten, 1st–5th Grade (each with grade props and board lines), Science Lab |
| 🎁 Kawaii Gift Shop | Phase 1 | Gift Shop (Daily Gift Dispenser, mystery boxes, phone and tablet boxes), Candy & Toy Corner (claw machine) |
| 🎨 Character Studio | Phase 1 | — |
| ✈️ Bowtie Airport | Preview (data only) | Terminal, Airplane Cabin |
| 🏨 Grand Ribbon Hotel | Preview (data only) | Lobby, Penthouse, Spa Salon, Rooftop Pool |

**Decorate for People:** neighbours post requests ("a cozy pink bedroom with
somewhere to sleep, a lamp and two plushies"). The Job Site starts empty, a
live checklist tracks the requirements by tag, category or item, and
"Show them!" either celebrates with a sticker reward or gently says what's
missing.

## 5. Content packs (`src/data/packs.json`)
`core` (Kawaii Bow & Pastel Core, always on) · `rainbow` · `christmas` ·
`valentine` · `easter` · `seasons`. Each item, wallpaper, floor, outfit, hat,
species and preset character can carry a `pack`. Turning a pack off removes its
content from drawers, the creator, rooms and reward pools instantly, without
deleting anything from the save.

## 6. Data schemas
See `src/data/schemas.ts` for the full TypeScript types. An example item:

```json
{ "id": "bow_bed", "name": "Bow Bed", "emoji": "🛏️", "pack": "core",
  "category": "bedroom", "layer": "floor", "size": 150,
  "tags": ["bed"], "bow": true, "hue": 335 }
```

| File | Contents |
|---|---|
| `packs.json` | pack id, name, colour, default on/off |
| `items.json` | ~220 props (tags, tap action, renderer, tint, location limits, gift-only flag) |
| `surfaces.json` | wallpapers and floors as pure CSS backgrounds |
| `characterParts.json` | species, ages, every customization option and the preset cast |
| `locations.json` | map positions, rooms, drawer tabs, pre-built layouts |
| `jobs.json` | Decorate-for-People requests |
| `boards.json` | per-classroom chalkboard and smartboard lines |

**To add content:** add a row with an id, emoji, pack, category, layer, size and
tags. The interaction engine picks up behaviour from the tags automatically.

## 7. Expansion hooks

### 7.1 Movie Studio (`src/expansion/recorder.ts`), basic version working
* Records a timeline of room keyframes, live drag positions and env changes,
  plus optional microphone narration (MediaRecorder). Films are KB-sized JSON.
* Playback re-renders a read-only `RoomScene` from the frames.
* **Next:** camera pan and zoom frames, title stickers, a soundtrack picker,
  WebM export through canvas capture, and saving films to IndexedDB.

### 7.2 Join a Friend (`src/expansion/coop.ts`), protocol working locally
* Messages: `hello`, `world`, `room`, `live`, `env`, `characters`, `presence`,
  sent over a pluggable `Transport`.
* `BroadcastChannelTransport` is the working Phase 1 transport (two tabs on one device).
* `WebSocketTransport` already exists; point it at a relay server that
  fans messages out per 5-letter room code.
* **Next:** last-writer-wins per entity (`uid` + Lamport clock) instead of
  whole-room snapshots, friend avatars/cursors, and parental-gate and invite-only
  codes for child safety (no free text chat).

### 7.3 Airport & Hotel
They are already playable as data-only previews. To finish them:
* **Airport:** a luggage conveyor `tap: 'conveyor'` behaviour that loops
  suitcases, a security scanner that shows an X-ray of the contents, boarding-pass
  props, a take-off sequence (window sky scrolls) and an in-flight food cart.
* **Hotel:** an elevator that changes floors (penthouse/spa/pool as floors),
  room-service bell spawning trays, salon chair + mirror close-up mode
  reusing the creator's makeup and hair options.
* **Candy & Toy Emporium:** expand the Candy Corner with boba builder
  combos (`cup + tapioca + tea` recipes via the same tag-combine rule as
  beakers).

## 8. Platform notes
Phase 1 target: **TypeScript + Vite + DOM/SVG** (no framework, about 40 KB gzipped
JS). It runs on iPad Safari, Android Chrome and desktop, and can be wrapped with
Capacitor for the App Store. The engine is renderer-agnostic in shape:
`scene.ts` is the only DOM-specific gameplay file, so a Canvas or PixiJS
renderer, or a SwiftUI + SpriteKit port, can reuse the same JSON catalog and rule
tables.
