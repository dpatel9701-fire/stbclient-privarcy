# 🎀 Kawaii Town

An open-ended pastel kawaii dollhouse and life-simulation sandbox. There are no
timers and no fail states: you drag, drop, tap and play.

**Phase 1 vertical slice:** Character Studio · Home Designer (with Kawaii &
Christmas packs, plus Decorate-for-People jobs) · Elementary School K–5 with a
Science Lab · Kawaii Gift Shop (Daily Gift, mystery boxes, phone and tablet
unboxing) · Time & Weather bar. Working expansion hooks: Movie Studio recorder,
Join-a-Friend co-op, and data-only Airport and Hotel previews.

```bash
cd kawaii-town
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build into dist/
```

## How to play
* **Drag** characters and props around. Pull items **up** out of the drawer into the room.
* Drop a character on a **chair, sofa or bed** to sit or sleep. Drop a **baby** on a grown-up to carry them.
* Drop **food** on someone to feed them, and **makeup, dye, hairbrushes and outfits** to restyle them.
* In the **Science Lab**, pour potions into each other to mix colours.
* **Tap** lamps, boards, presents, the microscope, the volcano and the Daily Gift Dispenser.
* Use 🎨 **Design** to change wallpaper and floors, empty a room or restore the pre-built layout.
* Use the world bar to change the **time 🌅☀️🌇🌙** and **weather 🌤️🌧️❄️🌈**, film a movie 🎬, play with a friend 👯 and switch content packs 🧩.

## Project layout
```
src/data/       JSON catalog (packs, items, surfaces, characters, locations, jobs) + schemas.ts
src/engine/     catalog queries, store/save, scene renderer + drag & drop, interactions, environment, audio
src/render/     procedural SVG character renderer
src/ui/         app shell & map, location view (drawer, design, jobs), creator, modals
src/expansion/  recorder.ts (Movie Studio), coop.ts (Join a Friend)
docs/DESIGN.md  full game design + technical roadmap
```

## Screenshots
| | |
|---|---|
| ![World map](docs/screenshots/01-world-map.png) | ![Christmas lounge at night](docs/screenshots/03-christmas-lounge-night-snow.png) |
| ![Science Lab](docs/screenshots/06-science-lab-mixing.png) | ![Character Studio](docs/screenshots/10-character-studio.png) |

More in [`docs/screenshots/`](docs/screenshots/).
