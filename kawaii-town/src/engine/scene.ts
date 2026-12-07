/**
 * RoomScene — renders one room and runs the drag-and-drop engine.
 *
 *  - Logical stage is 1000 × 620 (wall 0–380, floor 380–620), scaled to fit.
 *  - Entities are anchored bottom-centre at (x, y).
 *  - Z-index: wall layer < floor layer sorted by y (depth) < attachments.
 *  - Attachments (seat, bed, hand, back, head, face, held, on) follow their parent.
 */
import type { Entity, ItemDef, Pose, RoomState } from '../data/schemas';
import { characterSVG, ageScale } from '../render/character';
import { cssFor, floors, getItem, itemBox, packEnabled, wallpapers } from './catalog';
export { itemBox };
import { newUid, store } from './store';
import { sfx } from './audio';
import { skyMarkup } from './environment';
import { handleDrop, handleTap } from './interactions';
import boards from '../data/boards.json';

export const STAGE_W = 1000;
export const STAGE_H = 620;
export const WALL_H = 380;

export interface Box { x: number; y: number; w: number; h: number; z: number }

const TAP_SLOP = 7;

/** Platform-independent pastel recolour: sepia → tint to the target hue. */
export const tintFilter = (hue?: number) => (hue === undefined ? '' : `filter:sepia(.85) saturate(2.4) hue-rotate(${hue - 38}deg) brightness(1.06)`);

/** Resting heights on a surface (fraction of its height from the bottom). */
export const surfaceLevels = (item?: ItemDef) => item?.levels ?? (item?.render === 'table' ? [0.8] : [0.62]);

/** Beaker colour from its primaries. */
export function potionColor(mix: string): string {
  const k = ['r', 'y', 'b'].filter((c) => mix.includes(c)).join('');
  return ({ '': '#ffffff', r: '#ff6b8a', y: '#ffd166', b: '#5ab8ff', ry: '#ffa45c', rb: '#b77cff', yb: '#7ed98a', ryb: 'linear-gradient(#ff9ad5, #ffe08a, #9dffb0, #8fd3ff)' } as Record<string, string>)[k];
}

export function charBox(charId: string, pose: Pose = 'stand'): { w: number; h: number } {
  const def = store.character(charId);
  const h = 190 * ageScale(def?.age ?? 'kid') * (pose === 'sit' ? 0.92 : 1);
  return { w: h * (132 / 186), h };
}

function poseFor(e: Entity): Pose {
  switch (e.slot) {
    case 'seat': return 'sit';
    case 'bed': return 'sleep';
    case 'swim': return 'swim';
    case 'held': return 'held';
    default: return 'stand';
  }
}

export class RoomScene {
  readonly root: HTMLElement;
  readonly stage: HTMLElement;
  private entLayer: HTMLElement;
  private trash: HTMLElement;
  private boxes = new Map<string, Box>();
  private els = new Map<string, HTMLElement>();
  private scale = 1;
  private drag: null | {
    uid: string; startX: number; startY: number; offX: number; offY: number; moved: boolean;
    orig: { x: number; y: number; parent?: string; slot?: Entity['slot']; st?: any };
  } = null;
  private unsub: () => void;
  private ro: ResizeObserver;
  /** When set, the scene renders this snapshot read-only (Movie Recorder playback). */
  snapshot: RoomState | null = null;

  constructor(host: HTMLElement, public roomId: string, opts: { readOnly?: boolean } = {}) {
    this.root = document.createElement('div');
    this.root.className = 'stage-wrap';
    this.root.innerHTML = `<div class="stage"><div class="wall"></div><div class="floor"></div><div class="baseboard"></div>
      <div class="ents"></div><div class="tint"></div><div class="fx-layer"></div></div>
      ${opts.readOnly ? '' : '<div class="trash" title="Drag here to put away">🗑️</div>'}`;
    host.appendChild(this.root);
    this.stage = this.root.querySelector('.stage')!;
    this.entLayer = this.root.querySelector('.ents')!;
    this.trash = this.root.querySelector('.trash') ?? document.createElement('div');
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(this.root);
    this.unsub = store.on((e) => {
      if (this.snapshot) return;
      if (e.type === 'room' && e.roomId === this.roomId && !this.drag) this.render();
      if (e.type === 'live' && e.roomId === this.roomId && e.source === 'remote') this.moveLive(e.uid, e.x, e.y);
      if (e.type === 'characters' || e.type === 'meta') this.render();
      if (e.type === 'env') this.refreshSkies();
    });
    if (!opts.readOnly) {
      this.stage.addEventListener('pointerdown', this.onDown);
    }
    this.render();
    requestAnimationFrame(() => this.fit());
  }

  destroy() {
    this.unsub();
    this.ro.disconnect();
    this.stopDrag();
    this.root.remove();
  }

  get room(): RoomState { return this.snapshot ?? store.getRoom(this.roomId); }

  private fit() {
    const r = this.root.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.scale = Math.min(r.width / STAGE_W, r.height / STAGE_H);
    this.stage.style.transform = `translate(-50%, -50%) scale(${this.scale})`;
  }

  toStage(cx: number, cy: number) {
    const r = this.stage.getBoundingClientRect();
    return { x: (cx - r.left) / this.scale, y: (cy - r.top) / this.scale };
  }

  /** Full DOM rebuild of entities (cheap: rooms hold ~10–80 entities). */
  render() {
    const room = this.room;
    (this.stage.querySelector('.wall') as HTMLElement).style.background = cssFor(wallpapers, room.wallpaper);
    (this.stage.querySelector('.floor') as HTMLElement).style.background = cssFor(floors, room.floor);
    this.entLayer.innerHTML = '';
    this.els.clear();
    const enabled = store.state.enabledPacks;
    for (const e of room.entities) {
      const el = document.createElement('div');
      el.className = 'ent';
      el.dataset.uid = e.uid;
      if (e.type === 'item') {
        const item = getItem(e.ref);
        if (!item || !packEnabled(item.pack, enabled)) continue;
        el.classList.add('item', `layer-${item.layer}`, `r-${item.render ?? 'emoji'}`);
        if (e.st?.on) el.classList.add('on');
        if (item.tags.includes('light')) el.classList.add('light');
        el.innerHTML = this.itemMarkup(item, e);
        el.title = item.name;
      } else {
        const def = store.character(e.ref);
        if (!def || !packEnabled(def.pack, enabled)) continue;
        const pose = poseFor(e);
        el.classList.add('char', `pose-${pose}`);
        el.innerHTML = characterSVG(def, { pose, mood: e.st?.mood }) + `<div class="shadow"></div>`;
        el.title = def.name;
      }
      this.entLayer.appendChild(el);
      this.els.set(e.uid, el);
    }
    this.layout();
  }

  private itemMarkup(item: ItemDef, e: Entity): string {
    const hue = tintFilter(item.hue);
    const bow = item.bow ? '<span class="bow-badge">🎀</span>' : '';
    const { h } = itemBox(item);
    switch (item.render) {
      case 'board': {
        const lines = (boards as Record<string, string[]>)[this.roomId] ?? item.lines ?? [''];
        const line = lines[(e.st?.line ?? 0) % lines.length];
        return `<div class="board" style="background:${item.color ?? '#3d7a5a'}"><span>${line}</span></div>`;
      }
      case 'window': return `<div class="window-frame"><div class="sky" data-density="8">${skyMarkup(8)}</div><div class="window-cross"></div><div class="curtain l"></div><div class="curtain r"></div></div>`;
      case 'table': return `<div class="tbl" style="--c:${item.color}"><div class="tbl-top"></div><div class="tbl-skirt"></div><div class="tbl-leg l"></div><div class="tbl-leg r"></div></div>${bow}`;
      case 'shelf': return `<div class="shelf" style="--c:${item.color}"><i></i><i></i></div>`;
      case 'machine': return `<div class="machine" style="--c:${item.color}"><div class="dome"><span>${(item.lines ?? []).join('')}</span></div><div class="mbase"><div class="knob"></div><div class="slot"></div></div></div>${bow}`;
      case 'beaker': {
        const color = potionColor(e.st?.mix ?? item.mix ?? '');
        return `<div class="beaker"><div class="liquid" style="background:${color}"></div><div class="glass"></div>${e.st?.fizz ? '<div class="fizz">°｡°</div>' : ''}</div>`;
      }
      case 'rug': return `<div class="rug" style="background:${item.color}">${item.emoji === '⚪' ? '' : `<span>${item.emoji}</span>`}</div>`;
      case 'gift': return `<div class="gift" style="--g:${item.color}"><div class="gift-lid"></div><div class="gift-box"></div><div class="gift-ribbon"></div><span class="gift-bow">🎀</span></div>`;
      default: return `<span class="emoji" style="font-size:${h * 0.86}px;${hue}">${item.emoji}</span>${bow}`;
    }
  }

  /** Compute positions/z for every entity (handles attachments recursively). */
  layout() {
    const room = this.room;
    const byUid = new Map(room.entities.map((e) => [e.uid, e]));
    const memo = new Map<string, Box>();
    const dragging = this.drag?.moved ? this.drag.uid : null;

    const compute = (e: Entity, depth = 0): Box => {
      if (memo.has(e.uid)) return memo.get(e.uid)!;
      const size = e.type === 'item' ? (getItem(e.ref) ? itemBox(getItem(e.ref)!) : { w: 40, h: 40 }) : charBox(e.ref, poseFor(e));
      let { w, h } = size;
      let x = e.x, y = e.y, z: number;
      const parent = e.parent ? byUid.get(e.parent) : undefined;
      if (parent && depth < 6) {
        const p = compute(parent, depth + 1);
        const px = p.x + p.w / 2, py = p.y + p.h; // parent anchor
        const scaleSmall = e.type === 'item' && ['hand', 'head', 'face', 'back'].includes(e.slot!) ? 0.8 : 1;
        w *= scaleSmall; h *= scaleSmall;
        switch (e.slot) {
          case 'seat': case 'swim': x = px; y = py - p.h * (e.slot === 'swim' ? 0.05 : 0.18); z = p.z + 2; break;
          case 'bed': x = px; y = py - p.h * 0.42 + h / 2; z = p.z + 2; break;
          case 'hand': x = px + p.w * 0.36; y = py - p.h * 0.2; z = p.z + 3; break;
          case 'held': x = px + p.w * 0.3; y = py - p.h * 0.12; z = p.z + 3; break;
          case 'back': x = px - p.w * 0.22; y = py - p.h * 0.28; z = p.z - 1; break;
          case 'head': x = px; y = py - p.h * 0.72; z = p.z + 4; break;
          case 'face': x = px; y = py - p.h * 0.44; z = p.z + 4; break;
          default: { // resting 'on' a surface / shelf level
            const lv = surfaceLevels(parent.type === 'item' ? getItem(parent.ref) : undefined);
            x = px + (e.st?.dx ?? 0); y = py - p.h * lv[Math.min(lv.length - 1, e.st?.lvl ?? 0)] + 2; z = p.z + 2 + (e.st?.lvl ?? 0);
          }
        }
      } else {
        const item = e.type === 'item' ? getItem(e.ref) : undefined;
        z = item?.layer === 'wall' ? 100 + Math.round(y) : item?.render === 'rug' ? 600 + Math.round(y) : 1000 + Math.round(y) * 4 + (e.type === 'char' ? 1 : 0);
      }
      if (e.uid === dragging) z = 100000;
      const box = { x: x - w / 2, y: y - h, w, h, z };
      memo.set(e.uid, box);
      return box;
    };

    this.boxes.clear();
    for (const e of room.entities) {
      const el = this.els.get(e.uid);
      if (!el) continue;
      const b = compute(e);
      // Children of a dragged entity ride on top of it.
      let anc = e.parent ? byUid.get(e.parent) : undefined;
      while (anc) { if (anc.uid === dragging) { b.z = 100001; break; } anc = anc.parent ? byUid.get(anc.parent) : undefined; }
      this.boxes.set(e.uid, b);
      el.style.cssText = `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;z-index:${b.z}`;
    }
  }

  private refreshSkies() { this.stage.querySelectorAll<HTMLElement>('.sky').forEach((s) => (s.innerHTML = skyMarkup(8))); }

  moveLive(uid: string, x: number, y: number) {
    const e = this.room.entities.find((en) => en.uid === uid);
    if (!e) return;
    e.x = x; e.y = y; delete e.parent; delete e.slot;
    this.layout();
  }

  // -------------------------------------------------------------------------
  // Drag & drop
  // -------------------------------------------------------------------------

  private onDown = (ev: PointerEvent) => {
    const el = (ev.target as HTMLElement).closest<HTMLElement>('.ent');
    if (!el || this.drag) return;
    ev.preventDefault();
    this.beginDrag(el.dataset.uid!, ev, false);
  };

  private beginDrag(uid: string, ev: PointerEvent, spawned: boolean) {
    const e = this.room.entities.find((en) => en.uid === uid);
    if (!e) return;
    const b = this.boxes.get(uid);
    const p = this.toStage(ev.clientX, ev.clientY);
    const anchorX = b ? b.x + b.w / 2 : e.x, anchorY = b ? b.y + b.h : e.y;
    this.drag = {
      uid, startX: ev.clientX, startY: ev.clientY, moved: spawned,
      offX: spawned ? 0 : anchorX - p.x, offY: spawned ? (b ? b.h / 2 : 30) : anchorY - p.y,
      orig: { x: e.x, y: e.y, parent: e.parent, slot: e.slot, st: e.st ? { ...e.st } : undefined },
    };
    if (spawned) this.liftOff(e, anchorX, anchorY);
    document.addEventListener('pointermove', this.onMove);
    document.addEventListener('pointerup', this.onUp);
    document.addEventListener('pointercancel', this.onUp);
  }

  /** Detach from whatever it is sitting on, keeping its current on-screen spot. */
  private liftOff(e: Entity, ax: number, ay: number) {
    if (e.parent) { delete e.parent; delete e.slot; if (e.st) { delete e.st.dx; delete e.st.lvl; } }
    e.x = ax; e.y = ay;
    this.els.get(e.uid)?.classList.add('dragging');
    sfx.pick();
  }

  /** Called by the drawer / cast tray: spawn a new entity under the pointer and drag it. */
  spawnAndDrag(ev: PointerEvent, kind: 'item' | 'char', ref: string) {
    const p = this.toStage(ev.clientX, ev.clientY);
    const uid = newUid();
    if (kind === 'char') store.pullCharacter(ref, this.roomId);
    const room = store.getRoom(this.roomId);
    if (kind === 'char') room.entities = room.entities.filter((e) => !(e.type === 'char' && e.ref === ref));
    room.entities.push({ uid, type: kind, ref, x: p.x, y: p.y + 40, z: 0 });
    this.render();
    this.beginDrag(uid, ev, true);
    this.onMove(ev);
  }

  private onMove = (ev: PointerEvent) => {
    const d = this.drag;
    if (!d) return;
    const e = this.room.entities.find((en) => en.uid === d.uid);
    if (!e) return this.stopDrag();
    if (!d.moved) {
      if (Math.hypot(ev.clientX - d.startX, ev.clientY - d.startY) < TAP_SLOP) return;
      d.moved = true;
      const b = this.boxes.get(e.uid)!;
      this.liftOff(e, b.x + b.w / 2, b.y + b.h);
    }
    const p = this.toStage(ev.clientX, ev.clientY);
    e.x = p.x + d.offX;
    e.y = p.y + d.offY;
    this.layout();
    this.highlightTarget(ev);
    store.emit({ type: 'live', roomId: this.roomId, uid: e.uid, x: e.x, y: e.y, source: 'local' });
  };

  private overTrash(ev: PointerEvent) {
    const r = this.trash.getBoundingClientRect();
    return r.width > 0 && ev.clientX >= r.left - 10 && ev.clientX <= r.right + 10 && ev.clientY >= r.top - 10 && ev.clientY <= r.bottom + 10;
  }

  /** Topmost entity under a stage point, excluding the dragged one and its riders. */
  targetAt(px: number, py: number, exclude: string): Entity | undefined {
    const room = this.room;
    const excluded = new Set([exclude]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const e of room.entities) if (e.parent && excluded.has(e.parent) && !excluded.has(e.uid)) { excluded.add(e.uid); grew = true; }
    }
    let best: Entity | undefined, bestZ = -1;
    for (const e of room.entities) {
      if (excluded.has(e.uid)) continue;
      const b = this.boxes.get(e.uid);
      if (!b) continue;
      const item = e.type === 'item' ? getItem(e.ref) : undefined;
      if (item?.render === 'window' || item?.layer === 'wall') continue;
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h && b.z > bestZ) { best = e; bestZ = b.z; }
    }
    return best;
  }

  private highlightTarget(ev: PointerEvent) {
    const d = this.drag!;
    this.stage.querySelectorAll('.drop-hint').forEach((n) => n.classList.remove('drop-hint'));
    this.trash.classList.toggle('hot', this.overTrash(ev));
    const p = this.toStage(ev.clientX, ev.clientY);
    const t = this.targetAt(p.x, p.y, d.uid);
    if (t) this.els.get(t.uid)?.classList.add('drop-hint');
  }

  private onUp = (ev: PointerEvent) => {
    const d = this.drag;
    if (!d) return;
    const room = store.getRoom(this.roomId);
    const e = room.entities.find((en) => en.uid === d.uid);
    this.stopDrag();
    if (!e) return;
    if (!d.moved) { handleTap(this, e); return; }

    if (this.overTrash(ev)) {
      sfx.trash();
      store.room(this.roomId, (r) => {
        const gone = new Set([e.uid]);
        r.entities = r.entities.filter((x) => !gone.has(x.uid));
        for (const x of r.entities) if (x.parent && gone.has(x.parent)) { delete x.parent; delete x.slot; }
      });
      return;
    }
    const p = this.toStage(ev.clientX, ev.clientY);
    const target = this.targetAt(p.x, p.y, e.uid);
    const handled = target ? handleDrop(this, e, target, d.orig) : false;
    store.room(this.roomId, () => {
      if (!handled && !e.parent) this.clamp(e);
      if (!handled) sfx.drop();
    });
  };

  clamp(e: Entity) {
    const item = e.type === 'item' ? getItem(e.ref) : undefined;
    e.x = Math.max(30, Math.min(STAGE_W - 30, e.x));
    if (item?.layer === 'wall') e.y = Math.max(90, Math.min(WALL_H - 10, e.y));
    else if (e.type === 'char' || item?.layer === 'floor') e.y = Math.max(WALL_H + 20, Math.min(STAGE_H - 6, e.y));
    else e.y = Math.max(70, Math.min(STAGE_H - 6, e.y));
  }

  private stopDrag() {
    document.removeEventListener('pointermove', this.onMove);
    document.removeEventListener('pointerup', this.onUp);
    document.removeEventListener('pointercancel', this.onUp);
    this.stage.querySelectorAll('.drop-hint,.dragging').forEach((n) => n.classList.remove('drop-hint', 'dragging'));
    this.trash.classList.remove('hot');
    this.drag = null;
  }

  boxOf(uid: string) { return this.boxes.get(uid); }

  /** Floating particle burst at a stage point. */
  fx(x: number, y: number, glyphs: string[], count = 8) {
    const layer = this.stage.querySelector('.fx-layer')!;
    for (let i = 0; i < count; i++) {
      const s = document.createElement('span');
      s.className = 'fx';
      s.textContent = glyphs[i % glyphs.length];
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      s.style.cssText = `left:${x}px;top:${y}px;--dx:${Math.cos(ang) * (50 + Math.random() * 50)}px;--dy:${Math.sin(ang) * 40 - 70 - Math.random() * 50}px`;
      layer.appendChild(s);
      setTimeout(() => s.remove(), 1300);
    }
  }

  /** Speech-bubble label above an entity. */
  say(uid: string, text: string) {
    const b = this.boxes.get(uid);
    if (!b) return;
    const layer = this.stage.querySelector('.fx-layer')!;
    const s = document.createElement('div');
    s.className = 'bubble';
    s.textContent = text;
    s.style.cssText = `left:${b.x + b.w / 2}px;top:${b.y - 8}px`;
    layer.appendChild(s);
    setTimeout(() => s.remove(), 1800);
  }
}
