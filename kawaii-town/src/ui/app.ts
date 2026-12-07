/** App shell: world bar, world map, routing, packs, co-op and the movie studio. */
import { applyEnvironment, skyMarkup, times, weathers } from '../engine/environment';
import { getLocation, locations, packs } from '../engine/catalog';
import { store } from '../engine/store';
import { sfx } from '../engine/audio';
import { RoomScene } from '../engine/scene';
import { locationView, type LocationView } from './location';
import { creatorView } from './creator';
import { ask, modal, toast } from './modals';
import { coop, makeRoomCode } from '../expansion/coop';
import { MAX_SECONDS, playFilm, Recorder, type Film } from '../expansion/recorder';

type Route = { view: 'map' } | { view: 'location'; id: string; room?: string } | { view: 'creator'; edit?: string; back?: Route };

export function startApp(root: HTMLElement) {
  root.innerHTML = `
    <header class="worldbar">
      <button class="wb-home" title="World map">🗺️</button>
      <div class="wb-title"><span class="logo">🎀</span><b>Kawaii Town</b><span class="where"></span></div>
      <div class="wb-group times">${times.map((t) => `<button data-time="${t.id}" title="${t.label}">${t.emoji}</button>`).join('')}</div>
      <div class="wb-group weathers">${weathers.map((w) => `<button data-weather="${w.id}" title="${w.label}">${w.emoji}</button>`).join('')}</div>
      <div class="wb-group extras">
        <button class="wb-rec" title="Movie Studio">🎬</button>
        <button class="wb-coop" title="Join a Friend">👯</button>
        <button class="wb-packs" title="Content packs">🧩</button>
        <button class="wb-mute" title="Sound">🔊</button>
      </div>
    </header>
    <main class="view"></main>
    <div class="rec-hud" hidden><span class="dot"></span><span class="rec-time">0:00</span><button class="btn stop">■ Stop</button></div>`;

  const view = root.querySelector<HTMLElement>('.view')!;
  const where = root.querySelector<HTMLElement>('.where')!;
  let current: { destroy: () => void } | null = null;
  let locView: LocationView | null = null;
  let route: Route = { view: 'map' };

  function go(r: Route) {
    current?.destroy();
    current = null;
    locView = null;
    view.innerHTML = '';
    route = r;
    if (r.view === 'map') { current = mapView(view, go); where.textContent = ''; }
    if (r.view === 'location') {
      const loc = getLocation(r.id)!;
      locView = locationView(loc, (edit) => go({ view: 'creator', edit, back: { view: 'location', id: r.id, room: locView?.roomId() } }), r.room);
      view.appendChild(locView.el);
      current = locView;
      where.textContent = `· ${loc.emoji} ${loc.name}${loc.status === 'preview' ? ' (preview)' : ''}`;
    }
    if (r.view === 'creator') {
      const back = r.back ?? { view: 'map' };
      const cv = creatorView(r.edit, () => go(back));
      view.appendChild(cv.el);
      current = cv;
      where.textContent = '· 🎨 Character Studio';
    }
    if (coop.active) coop.announce('Friend', r.view === 'location' ? r.id : r.view);
  }

  // ---- World bar --------------------------------------------------------
  const syncBar = () => {
    root.querySelectorAll<HTMLElement>('[data-time]').forEach((b) => b.classList.toggle('active', b.dataset.time === store.state.time));
    root.querySelectorAll<HTMLElement>('[data-weather]').forEach((b) => b.classList.toggle('active', b.dataset.weather === store.state.weather));
    root.querySelector('.wb-mute')!.textContent = store.state.muted ? '🔇' : '🔊';
    root.querySelector('.wb-coop')!.classList.toggle('active', coop.active);
  };
  root.querySelector('.worldbar')!.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    if (b.dataset.time) { store.setEnv(b.dataset.time as any, store.state.weather); sfx.sparkle(); }
    if (b.dataset.weather) { store.setEnv(store.state.time, b.dataset.weather as any); sfx.sparkle(); }
    if (b.classList.contains('wb-home')) { sfx.tap(); go({ view: 'map' }); }
    if (b.classList.contains('wb-mute')) store.meta((s) => { s.muted = !s.muted; });
    if (b.classList.contains('wb-packs')) packsPanel();
    if (b.classList.contains('wb-coop')) coopPanel();
    if (b.classList.contains('wb-rec')) movieStudio();
  });
  store.on((e) => { if (e.type === 'env') applyEnvironment(); if (e.type === 'env' || e.type === 'meta') syncBar(); });
  applyEnvironment();
  syncBar();

  // ---- Packs ------------------------------------------------------------
  function packsPanel() {
    const { el } = modal(`<h2>🧩 Content Packs</h2><p class="hint">Switch themed packs on or off. Their furniture, outfits, characters and wallpapers appear everywhere instantly.</p>
      <div class="packs">${packs.map((p) => `<label class="pack" style="--pc:${p.color}">
        <span class="pack-emoji">${p.emoji}</span><span class="pack-text"><b>${p.name}</b><small>${p.description}</small></span>
        <input type="checkbox" data-pack="${p.id}" ${p.core || store.state.enabledPacks.includes(p.id) ? 'checked' : ''} ${p.core ? 'disabled' : ''}/><i class="toggle"></i></label>`).join('')}</div>
      <div class="design-actions"><button class="pill reset">↺ Start a brand-new town</button></div>`);
    el.addEventListener('change', (ev) => {
      const input = ev.target as HTMLInputElement;
      const id = input.dataset.pack!;
      store.meta((s) => { s.enabledPacks = input.checked ? [...new Set([...s.enabledPacks, id])] : s.enabledPacks.filter((x) => x !== id); });
      sfx.tap();
    });
    el.querySelector('.reset')!.addEventListener('click', async () => {
      if (!(await ask('Start over with a fresh town? Your decorating and characters will be reset.', 'Start fresh'))) return;
      store.resetAll(); location.reload();
    });
  }

  // ---- Join a Friend ----------------------------------------------------
  function coopPanel() {
    const { el, close } = modal(`<h2>👯 Join a Friend</h2>
      ${coop.active ? `<p>You're in room <b class="code">${coop.code}</b>. Everything you move, decorate or create is shared live.</p>
        <p class="hint peers">Friends here: ${[...coop.peers.values()].map((p) => p.name).join(', ') || 'waiting for a friend…'}</p>
        <button class="btn leave">Leave room</button>` : `
      <p class="hint">Share a room code so a friend can visit the same house, school or shop and play together in real time.</p>
      <div class="coop-row"><button class="btn host">✨ Create a room</button></div>
      <div class="coop-row"><input class="code-in" maxlength="5" placeholder="CODE"/><button class="btn join">Join</button></div>`}
      <p class="hint small">Phase 1 connects players on the same device/browser (open a second tab or window). The protocol is transport-agnostic: plug in the WebSocket relay to play across the internet.</p>`);
    el.querySelector('.host')?.addEventListener('click', () => {
      const code = makeRoomCode();
      coop.start(code, true);
      coop.announce('Host', route.view);
      sfx.fanfare(); syncBar(); close();
      toast(`Room ${code} is open! Ask a friend to join with this code.`);
    });
    el.querySelector('.join')?.addEventListener('click', () => {
      const code = (el.querySelector<HTMLInputElement>('.code-in')!.value || '').toUpperCase().trim();
      if (code.length < 4) { toast('Type the 5-letter room code ✨'); return; }
      coop.start(code, false);
      coop.announce('Friend', route.view);
      sfx.fanfare(); syncBar(); close();
      toast(`Joined room ${code}! Say hi 👋`);
    });
    el.querySelector('.leave')?.addEventListener('click', () => { coop.stop(); syncBar(); close(); });
  }

  // ---- Movie Studio -----------------------------------------------------
  const recorder = new Recorder();
  let films: Film[] = [];
  const hud = root.querySelector<HTMLElement>('.rec-hud')!;
  let hudTimer = 0;

  function movieStudio() {
    if (recorder.recording) return;
    if (route.view !== 'location' || !locView) { toast('Open a room first, then press 🎬 to film your story!'); return; }
    const roomId = locView.roomId();
    const { el, close } = modal(`<h2>🎬 Movie Studio</h2>
      <p class="hint">Press record, then play! Every drag, outfit change, time & weather switch is captured${navigator.mediaDevices ? ', plus your voice if you turn on the mic' : ''}. Up to ${MAX_SECONDS}s.</p>
      <label class="mic"><input type="checkbox" class="use-mic"/> 🎙️ Record my voice</label>
      <div class="coop-row"><button class="btn rec">● Start recording</button></div>
      ${films.length ? `<h4>My movies</h4><div class="films">${films.map((f, i) => `<button class="pill play" data-i="${i}">▶ Movie ${i + 1} · ${(f.duration / 1000).toFixed(0)}s${f.audio ? ' 🎙️' : ''}</button>`).join('')}</div>` : ''}`);
    el.querySelector('.rec')!.addEventListener('click', async () => {
      const mic = el.querySelector<HTMLInputElement>('.use-mic')!.checked;
      close();
      await recorder.begin(roomId, mic);
      hud.hidden = false;
      sfx.tap();
      hudTimer = window.setInterval(() => {
        const s = recorder.elapsed();
        hud.querySelector('.rec-time')!.textContent = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
        if (s >= MAX_SECONDS) stopRec();
      }, 250);
    });
    el.querySelectorAll<HTMLElement>('.play').forEach((b) => b.addEventListener('click', () => { close(); playback(films[Number(b.dataset.i)]); }));
  }

  async function stopRec() {
    clearInterval(hudTimer);
    hud.hidden = true;
    const film = await recorder.end();
    films.push(film);
    sfx.fanfare();
    toast('Cut! 🎬 Your movie is saved — press 🎬 to watch it.');
  }
  hud.querySelector('.stop')!.addEventListener('click', stopRec);

  function playback(film: Film) {
    const before = { time: store.state.time, weather: store.state.weather };
    const { el, close } = modal(`<div class="theatre"><div class="screen"></div><div class="progress"><i></i></div></div>`, 'movie');
    const scene = new RoomScene(el.querySelector('.screen')!, film.roomId, { readOnly: true });
    const bar = el.querySelector<HTMLElement>('.progress i')!;
    const stop = playFilm(film, {
      room: (r) => { scene.snapshot = r; scene.render(); },
      live: (uid, x, y) => scene.moveLive(uid, x, y),
      env: (t, w) => store.setEnv(t, w, 'remote'),
      progress: (p) => { bar.style.width = `${p * 100}%`; },
      done: () => { bar.style.width = '100%'; },
    });
    const finish = () => { stop(); scene.destroy(); store.setEnv(before.time, before.weather, 'remote'); };
    el.querySelector('.modal-x')!.addEventListener('click', finish);
    el.addEventListener('click', (ev) => { if (ev.target === el) finish(); });
    void close;
  }

  go({ view: 'map' });
}

function mapView(host: HTMLElement, go: (r: Route) => void) {
  const el = document.createElement('div');
  el.className = 'map';
  el.innerHTML = `<div class="map-sky sky" data-density="24">${skyMarkup(24)}</div>
    <div class="hills"><div class="hill h1"></div><div class="hill h2"></div><div class="hill h3"></div></div>
    <svg class="paths" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M20 62 Q35 50 48 40 M48 40 Q62 50 76 60 M48 40 Q47 60 46 78 M20 62 Q18 40 16 28 M76 60 Q80 40 82 26" stroke="#fff6e0" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-dasharray="0.1 3.4"/></svg>
    ${locations.map((l) => `<button class="map-spot ${l.status}" data-loc="${l.id}" style="left:${l.map.x}%;top:${l.map.y}%;--c:${l.color}">
      <span class="spot-emoji">${l.emoji}</span><span class="spot-label"><b>${l.name}</b><small>${l.blurb}</small></span>${l.status === 'preview' ? '<i class="badge">Preview</i>' : ''}</button>`).join('')}
    <div class="map-deco">🌳</div><div class="map-deco d2">🌷</div><div class="map-deco d3">🌳</div><div class="map-deco d4">🍄</div>
    <div class="welcome"><b>Welcome to Kawaii Town!</b> Tap a place to visit. No timers, no rules — just play ♡</div>`;
  host.appendChild(el);
  el.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-loc]');
    if (!b) return;
    sfx.pick();
    const id = b.dataset.loc!;
    go(id === 'creator' ? { view: 'creator', back: { view: 'map' } } : { view: 'location', id });
  });
  return { destroy: () => el.remove() };
}
