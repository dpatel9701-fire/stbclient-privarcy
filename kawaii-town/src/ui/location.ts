/** A location screen: room tabs, the interactive stage, builder tools and the item drawer. */
import type { JobDef, LocationDef } from '../data/schemas';
import { RoomScene, tintFilter } from '../engine/scene';
import {
  categoryLabels, categoryPack, drawerItems, floors, getItem, getRoom, jobs, packEnabled, surfacesFor, wallpapers,
} from '../engine/catalog';
import { presetRoom, store } from '../engine/store';
import { characterSVG } from '../render/character';
import { sfx } from '../engine/audio';
import { modal, toast } from './modals';

export interface LocationView { el: HTMLElement; scene: () => RoomScene | null; destroy: () => void; roomId: () => string }

const lastRoom: Record<string, string> = {};

export function locationView(loc: LocationDef, openCreator: (id?: string) => void, initialRoom?: string): LocationView {
  const el = document.createElement('div');
  el.className = 'location';
  el.style.setProperty('--loc', loc.color);
  el.innerHTML = `
    <div class="room-bar">
      <div class="room-tabs"></div>
      <div class="room-tools">
        ${loc.id === 'home' ? '<button class="pill jobs-btn">📋 Decorate for People</button>' : ''}
        <button class="pill design-btn">🎨 Design</button>
      </div>
    </div>
    <div class="job-banner" hidden></div>
    <div class="stage-host"><div class="design-panel" hidden></div></div>
    <div class="drawer">
      <div class="drawer-tabs"></div>
      <div class="drawer-items"></div>
    </div>`;
  const tabs = el.querySelector<HTMLElement>('.room-tabs')!;
  const host = el.querySelector<HTMLElement>('.stage-host')!;
  const dTabs = el.querySelector<HTMLElement>('.drawer-tabs')!;
  const dItems = el.querySelector<HTMLElement>('.drawer-items')!;
  const design = el.querySelector<HTMLElement>('.design-panel')!;
  const banner = el.querySelector<HTMLElement>('.job-banner')!;

  let scene: RoomScene | null = null;
  let roomId = initialRoom ?? lastRoom[loc.id] ?? loc.rooms[0].id;
  let category = '';

  const visibleRooms = () => loc.rooms.filter((r) => r.id !== 'home_job' || store.state.activeJob);

  function renderTabs() {
    tabs.innerHTML = visibleRooms().map((r) => `<button class="tab ${r.id === roomId ? 'active' : ''}" data-room="${r.id}">${r.emoji} <span>${r.name}</span></button>`).join('');
  }

  function openRoom(id: string) {
    roomId = id;
    lastRoom[loc.id] = id;
    scene?.destroy();
    scene = new RoomScene(host, id);
    const def = getRoom(id)!.room;
    const cats = [...new Set(def.drawer)].filter((c) => !categoryPack[c] || packEnabled(categoryPack[c], store.state.enabledPacks));
    if (category !== '@cast') category = cats[0];
    renderTabs();
    renderDrawerTabs();
    renderDrawer();
    renderBanner();
    design.hidden = true;
  }

  function renderDrawerTabs() {
    const def = getRoom(roomId)!.room;
    const cats = [...new Set(def.drawer)].filter((c) => !categoryPack[c] || packEnabled(categoryPack[c], store.state.enabledPacks));
    dTabs.innerHTML = `<button class="dtab ${category === '@cast' ? 'active' : ''}" data-cat="@cast">👫 Cast</button>` +
      cats.map((c) => `<button class="dtab ${c === category ? 'active' : ''}" data-cat="${c}">${categoryLabels[c] ?? c}</button>`).join('');
  }

  function renderDrawer() {
    if (category === '@cast') {
      const chars = store.state.characters.filter((c) => packEnabled(c.pack, store.state.enabledPacks));
      dItems.innerHTML = `<button class="ditem new-char" title="Create a character"><span class="plus">＋</span><small>New</small></button>` +
        chars.map((c) => {
          const where = store.whereIs(c.id);
          const here = where === roomId;
          return `<div class="ditem cast ${here ? 'here' : ''}" data-char="${c.id}" title="${c.name}">
            <div class="mini">${characterSVG(c)}</div><small>${c.name}</small>
            <button class="edit" data-edit="${c.id}" title="Edit">✎</button>
            ${where && !here ? `<i class="where">${getRoom(where)?.room.emoji ?? ''}</i>` : ''}</div>`;
        }).join('');
      return;
    }
    const list = drawerItems(loc.id, category, store.state.enabledPacks, store.state.unlocked);
    dItems.innerHTML = list.length
      ? list.map((i) => `<div class="ditem" data-item="${i.id}" title="${i.name}"><span class="demoji" style="${tintFilter(i.hue)}">${i.render === 'beaker' ? '⚗️' : i.emoji}</span><small>${i.name}</small></div>`).join('')
      : `<div class="empty">${category === 'gifts' ? 'Open presents & mystery boxes to collect exclusive gifts here! 🎁' : 'Nothing here yet — try switching on more packs ✨'}</div>`;
  }

  // Drawer drag: an upward pull (or any drag on mouse) lifts the item into the room;
  // a sideways swipe scrolls the drawer.
  dItems.addEventListener('pointerdown', (ev) => {
    const card = (ev.target as HTMLElement).closest<HTMLElement>('.ditem');
    if (!card || (ev.target as HTMLElement).closest('.edit')) return;
    if (card.classList.contains('new-char')) return;
    const sx = ev.clientX, sy = ev.clientY;
    let started = false;
    const move = (e: PointerEvent) => {
      if (started) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      const lift = ev.pointerType === 'mouse' ? Math.hypot(dx, dy) > 6 : dy < -12 && Math.abs(dy) > Math.abs(dx);
      if (lift && scene) {
        started = true;
        cleanup();
        if (card.dataset.char) scene.spawnAndDrag(e, 'char', card.dataset.char);
        else scene.spawnAndDrag(e, 'item', card.dataset.item!);
      }
    };
    const up = () => {
      cleanup();
      if (!started && card.dataset.char) { sfx.tap(); toast(`Drag ${store.character(card.dataset.char)?.name} up into the room!`); }
      if (!started && card.dataset.item) { sfx.tap(); toast(`Drag the ${getItem(card.dataset.item)?.name} up into the room!`); }
    };
    const cleanup = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  });

  dItems.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    const edit = t.closest<HTMLElement>('[data-edit]');
    if (edit) { openCreator(edit.dataset.edit); return; }
    if (t.closest('.new-char')) openCreator();
  });

  dTabs.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('.dtab');
    if (!b) return;
    category = b.dataset.cat!;
    sfx.tap();
    renderDrawerTabs();
    renderDrawer();
  });

  tabs.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('.tab');
    if (b) { sfx.tap(); openRoom(b.dataset.room!); }
  });

  // ---- Design panel: wallpaper, floor, reset ------------------------------
  el.querySelector('.design-btn')!.addEventListener('click', () => {
    design.hidden = !design.hidden;
    if (!design.hidden) renderDesign();
  });

  function renderDesign() {
    const room = store.getRoom(roomId);
    const def = getRoom(roomId)!.room;
    const sw = (list: typeof wallpapers, kind: string, current: string) => surfacesFor(list, store.state.enabledPacks)
      .map((s) => `<button class="swatch ${s.id === current ? 'active' : ''}" data-${kind}="${s.id}" title="${s.name}" style="background:${s.css}"></button>`).join('');
    design.innerHTML = `<h4>Wallpaper</h4><div class="swatches">${sw(wallpapers, 'wall', room.wallpaper)}</div>
      <h4>Floor</h4><div class="swatches">${sw(floors, 'floor', room.floor)}</div>
      <div class="design-actions"><button class="pill clear">🧹 Empty room</button>${def.preset.length > 1 ? '<button class="pill restore">🏠 Pre-built</button>' : ''}</div>`;
  }

  design.addEventListener('click', (ev) => {
    const t = (ev.target as HTMLElement).closest<HTMLElement>('button');
    if (!t) return;
    sfx.tap();
    if (t.dataset.wall) store.room(roomId, (r) => { r.wallpaper = t.dataset.wall!; });
    if (t.dataset.floor) store.room(roomId, (r) => { r.floor = t.dataset.floor!; });
    if (t.classList.contains('clear')) store.room(roomId, (r) => { r.entities = r.entities.filter((e) => getItem(e.ref)?.render === 'window' || e.type === 'char').map((e) => ({ ...e, parent: undefined, slot: undefined })); });
    if (t.classList.contains('restore')) {
      const fresh = presetRoom(roomId);
      fresh.entities = fresh.entities.filter((e) => e.type !== 'char' || !store.whereIs(e.ref, roomId));
      const keepChars = store.getRoom(roomId).entities.filter((e) => e.type === 'char' && !fresh.entities.some((f) => f.ref === e.ref)).map((e) => ({ ...e, parent: undefined, slot: undefined }));
      fresh.entities.push(...keepChars);
      store.replaceRoom(fresh, 'local');
    }
    renderDesign();
  });

  // ---- Decorate-for-People jobs ------------------------------------------
  const jobAvailable = (j: JobDef) => j.needs.every((n) => !n.item || packEnabled(getItem(n.item)?.pack, store.state.enabledPacks)) && (!j.wallpaperPack || packEnabled(j.wallpaperPack, store.state.enabledPacks));

  function jobProgress(j: JobDef) {
    const room = store.getRoom('home_job');
    return j.needs.map((n) => {
      const have = room.entities.filter((e) => {
        if (e.type !== 'item') return false;
        const it = getItem(e.ref);
        if (!it) return false;
        return n.item ? it.id === n.item : n.tag ? it.tags.includes(n.tag) : it.category === n.category;
      }).length;
      return { ...n, have, ok: have >= n.count };
    });
  }

  el.querySelector('.jobs-btn')?.addEventListener('click', () => {
    const { el: m, close } = modal(`<h2>📋 Decorate for People</h2><p class="hint">Neighbours need your design magic! Pick a job, decorate the Job Site, then show them.</p>
      <div class="jobs">${jobs.filter(jobAvailable).map((j) => `<div class="job ${store.state.jobsDone.includes(j.id) ? 'done' : ''}">
        <div class="job-client">${j.clientEmoji}</div><div class="job-text"><b>${j.client}</b><p>${j.request}</p></div>
        <button class="btn start" data-job="${j.id}">${store.state.jobsDone.includes(j.id) ? `Again ${j.reward}` : 'Take job'}</button></div>`).join('')}</div>
      <p class="hint">Stickers earned: ${store.state.stickers.join(' ') || '—'}</p>`);
    m.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-job]');
      if (!b) return;
      store.meta((s) => { s.activeJob = b.dataset.job; });
      store.replaceRoom({ ...presetRoom('home_job', true) }, 'local');
      close();
      openRoom('home_job');
      sfx.fanfare();
    });
  });

  function renderBanner() {
    const j = jobs.find((x) => x.id === store.state.activeJob);
    if (roomId !== 'home_job' || !j) { banner.hidden = true; return; }
    banner.hidden = false;
    const prog = jobProgress(j);
    banner.innerHTML = `<span class="jc">${j.clientEmoji}</span><span class="jr"><b>${j.client}:</b> “${j.request}”</span>
      <span class="checks">${prog.map((p) => `<i class="${p.ok ? 'ok' : ''}">${p.ok ? '✅' : '⬜'} ${p.label} (${Math.min(p.have, p.count)}/${p.count})</i>`).join('')}</span>
      <button class="btn show">Show ${j.client.split(' ')[0]}! ✨</button><button class="pill quit">✕</button>`;
  }

  banner.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    const j = jobs.find((x) => x.id === store.state.activeJob);
    if (!j) return;
    if (t.closest('.quit')) { store.meta((s) => { s.activeJob = undefined; }); openRoom('home_living'); return; }
    if (!t.closest('.show')) return;
    const missing = jobProgress(j).filter((p) => !p.ok);
    if (missing.length) { sfx.tap(); toast(`${j.clientEmoji} “Almost! I'd still love ${missing.map((m) => m.label).join(', ')}.”`); return; }
    sfx.fanfare();
    store.meta((s) => { if (!s.jobsDone.includes(j.id)) s.jobsDone.push(j.id); s.stickers.push(j.reward); s.activeJob = undefined; });
    scene?.fx(500, 300, ['🎉', '💖', j.reward, '✨', '🎀'], 24);
    modal(`<h2>${j.clientEmoji} ${j.client} loves it!</h2><p class="big-emoji">${j.reward}</p><p>You earned a <b>${j.reward}</b> sticker. The room is theirs to keep — come back for more jobs anytime!</p>`);
    renderTabs();
  });

  const unsub = store.on((e) => {
    if (e.type === 'room' && e.roomId === 'home_job') renderBanner();
    if (e.type === 'characters' || (e.type === 'room' && category === '@cast')) renderDrawer();
    if (e.type === 'meta') { renderDrawerTabs(); renderDrawer(); renderBanner(); }
  });

  openRoom(roomId);
  return { el, scene: () => scene, roomId: () => roomId, destroy: () => { unsub(); scene?.destroy(); } };
}
