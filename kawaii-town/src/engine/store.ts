/**
 * Single source of truth + persistence.
 *
 * Every mutation goes through `store.room(...)`, `store.setEnv(...)` etc. and is
 * broadcast as a StoreEvent. The renderer, autosave, the Movie Recorder and the
 * Friend Co-op transport all subscribe to the same event stream, which is what
 * makes those expansion modules drop-in.
 */
import type { CharacterDef, Entity, GameState, RoomState, TimeOfDay, Weather } from '../data/schemas';
import { getItem, getRoom, itemBox, locations, packs, parts } from './catalog';

const SAVE_KEY = 'kawaii-town-save';
const VERSION = 1;

export type StoreEvent =
  | { type: 'room'; roomId: string; source: 'local' | 'remote' }
  | { type: 'live'; roomId: string; uid: string; x: number; y: number; source: 'local' | 'remote' }
  | { type: 'env'; source: 'local' | 'remote' }
  | { type: 'characters'; source: 'local' | 'remote' }
  | { type: 'meta' };

type Listener = (e: StoreEvent) => void;

let uidCounter = Date.now() % 100000;
export const newUid = () => `e${(uidCounter++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export const today = () => new Date().toISOString().slice(0, 10);

function freshState(): GameState {
  return {
    version: VERSION,
    characters: parts.presets.map((c) => ({ ...c })),
    rooms: {},
    time: 'morning',
    weather: 'sunny',
    enabledPacks: packs.filter((p) => p.defaultEnabled).map((p) => p.id),
    unlocked: [],
    lastDailyGift: '',
    jobsDone: [],
    stickers: [],
    muted: false,
  };
}

/**
 * Preset small props placed over a table/shelf get attached to it, so moving the
 * furniture carries them along. Uses the same footprint maths as the renderer.
 */
function settleOnSurfaces(entities: Entity[]) {
  const surfaces = entities.filter((e) => { const i = getItem(e.ref); return e.type === 'item' && i?.layer === 'floor' && (i.tags.includes('surface') || i.tags.includes('container')); });
  // Preset characters standing on a bed / crib / seat start out using it.
  for (const e of entities) {
    if (e.type !== 'char') continue;
    const spot = entities.find((s) => {
      const i = s.type === 'item' ? getItem(s.ref) : undefined;
      if (!i || !(i.tags.includes('bed') || i.tags.includes('seat'))) return false;
      const { w, h } = itemBox(i);
      return Math.abs(e.x - s.x) < w / 3 && e.y <= s.y && e.y >= s.y - h;
    });
    if (spot) { const i = getItem(spot.ref)!; e.parent = spot.uid; e.slot = i.tags.includes('bath') ? 'swim' : i.tags.includes('bed') ? 'bed' : 'seat'; }
  }
  for (const e of entities) {
    const item = e.type === 'item' ? getItem(e.ref) : undefined;
    if (!item || item.layer !== 'small') continue;
    for (const s of surfaces) {
      const si = getItem(s.ref)!;
      const { w, h } = itemBox(si);
      if (Math.abs(e.x - s.x) < w / 2 && e.y <= s.y + 4 && e.y >= s.y - h - 10) {
        const levels = si.levels ?? (si.render === 'table' ? [0.8] : [0.62]);
        const rel = (s.y - e.y) / h;
        const lvl = levels.reduce((b, l, i) => (Math.abs(l - rel) < Math.abs(levels[b] - rel) ? i : b), 0);
        e.parent = s.uid;
        e.st = { ...e.st, dx: e.x - s.x, lvl };
        break;
      }
    }
  }
}

/** Builds a room's initial entities from its JSON preset (or empty for builder rooms). */
export function presetRoom(roomId: string, empty = false): RoomState {
  const def = getRoom(roomId)!.room;
  const entities: Entity[] = [];
  for (const p of def.preset) {
    if (empty && p.item !== 'window') continue;
    if (p.item) {
      const item = getItem(p.item);
      if (!item) continue;
      entities.push({ uid: newUid(), type: 'item', ref: p.item, x: p.x, y: p.y, z: 0, st: p.st ? { ...p.st } : undefined });
    } else if (p.character) {
      entities.push({ uid: newUid(), type: 'char', ref: p.character, x: p.x, y: p.y, z: 0 });
    }
  }
  settleOnSurfaces(entities);
  return { id: roomId, wallpaper: def.wallpaper, floor: def.floor, entities };
}

class Store {
  state: GameState;
  private listeners = new Set<Listener>();
  private saveTimer = 0;

  constructor() {
    this.state = this.load();
  }

  private load(): GameState {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as GameState;
        if (parsed.version === VERSION) {
          // Merge in presets added by newer catalog versions.
          const known = new Set(parsed.characters.map((c) => c.id));
          for (const p of parts.presets) if (!known.has(p.id)) parsed.characters.push({ ...p });
          return { ...freshState(), ...parsed };
        }
      }
    } catch { /* corrupted save → start fresh */ }
    return freshState();
  }

  on(fn: Listener) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(e: StoreEvent) {
    for (const fn of this.listeners) fn(e);
    if (e.type !== 'live') this.scheduleSave();
  }

  private scheduleSave() {
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.state)); } catch { /* quota */ }
    }, 400);
  }

  /** Lazily creates room state the first time a room is visited. */
  getRoom(roomId: string): RoomState {
    if (!this.state.rooms[roomId]) {
      const def = getRoom(roomId)!.room;
      this.state.rooms[roomId] = presetRoom(roomId, !!def.builder);
      // A preset character only appears in its first room if it isn't already elsewhere.
      const r = this.state.rooms[roomId];
      r.entities = r.entities.filter((e) => e.type !== 'char' || !this.whereIs(e.ref, roomId));
    }
    return this.state.rooms[roomId];
  }

  /** Mutate a room and notify listeners. */
  room(roomId: string, fn: (room: RoomState) => void, source: 'local' | 'remote' = 'local') {
    fn(this.getRoom(roomId));
    this.emit({ type: 'room', roomId, source });
  }

  replaceRoom(room: RoomState, source: 'local' | 'remote' = 'remote') {
    this.state.rooms[room.id] = room;
    this.emit({ type: 'room', roomId: room.id, source });
  }

  /** Room id a character currently stands in (excluding `except`). */
  whereIs(charId: string, except?: string): string | undefined {
    for (const [id, r] of Object.entries(this.state.rooms)) {
      if (id !== except && r.entities.some((e) => e.type === 'char' && e.ref === charId)) return id;
    }
    return undefined;
  }

  /** Removes a character from every room except `keep` (characters live in one place at a time). */
  pullCharacter(charId: string, keep: string) {
    for (const [id, r] of Object.entries(this.state.rooms)) {
      if (id === keep) continue;
      const before = r.entities.length;
      const gone = new Set(r.entities.filter((e) => e.type === 'char' && e.ref === charId).map((e) => e.uid));
      r.entities = r.entities.filter((e) => !gone.has(e.uid));
      for (const e of r.entities) if (e.parent && gone.has(e.parent)) { delete e.parent; delete e.slot; }
      if (r.entities.length !== before) this.emit({ type: 'room', roomId: id, source: 'local' });
    }
  }

  setEnv(time: TimeOfDay, weather: Weather, source: 'local' | 'remote' = 'local') {
    this.state.time = time;
    this.state.weather = weather;
    this.emit({ type: 'env', source });
  }

  character(id: string) { return this.state.characters.find((c) => c.id === id); }

  updateCharacter(def: CharacterDef, source: 'local' | 'remote' = 'local') {
    const i = this.state.characters.findIndex((c) => c.id === def.id);
    if (i >= 0) this.state.characters[i] = def; else this.state.characters.push(def);
    this.emit({ type: 'characters', source });
  }

  deleteCharacter(id: string) {
    this.state.characters = this.state.characters.filter((c) => c.id !== id);
    this.pullCharacter(id, '');
    this.emit({ type: 'characters', source: 'local' });
  }

  meta(fn: (s: GameState) => void) { fn(this.state); this.emit({ type: 'meta' }); }

  resetAll() {
    localStorage.removeItem(SAVE_KEY);
    this.state = freshState();
    this.emit({ type: 'meta' });
    this.emit({ type: 'characters', source: 'local' });
  }
}

export const store = new Store();
export const allRoomIds = () => locations.flatMap((l) => l.rooms.map((r) => r.id));
