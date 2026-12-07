/** Character Studio: build your own humans & animals. */
import type { CharacterDef, Option } from '../data/schemas';
import { packEnabled, parts } from '../engine/catalog';
import { store } from '../engine/store';
import { characterSVG, speciesOf } from '../render/character';
import { sfx } from '../engine/audio';
import { ask, toast } from './modals';

type Field = keyof CharacterDef;
interface Section { label: string; fields: { field: Field; label: string; kind: 'color' | 'chips' | 'emoji'; options: () => (string | Option)[]; when?: (c: CharacterDef) => boolean }[] }

const isHuman = (c: CharacterDef) => speciesOf(c.species).kind === 'human';
const pk = () => store.state.enabledPacks;
const opts = (list: Option[]) => () => list.filter((o) => packEnabled(o.pack, pk()));

const sections: Section[] = [
  { label: '🐾 Type', fields: [
    { field: 'species', label: 'Who are you?', kind: 'chips', options: () => parts.species.filter((s) => packEnabled(s.pack, pk())).map((s) => ({ id: s.id, name: `${s.emoji} ${s.name}` })) },
    { field: 'age', label: 'Age', kind: 'chips', options: () => parts.ages.map((a) => ({ id: a.id, name: a.name })) },
  ] },
  { label: '🎨 Body', fields: [
    { field: 'skin', label: 'Skin tone', kind: 'color', options: () => parts.skinTones, when: isHuman },
    { field: 'skin', label: 'Fur colour', kind: 'color', options: () => parts.furColors, when: (c) => !isHuman(c) },
    { field: 'pattern', label: 'Fur pattern', kind: 'chips', options: opts(parts.patterns), when: (c) => !isHuman(c) },
    { field: 'ears', label: 'Ear shape', kind: 'chips', options: opts(parts.ears), when: (c) => !isHuman(c) },
  ] },
  { label: '💇 Hair', fields: [
    { field: 'hair', label: 'Hairstyle', kind: 'chips', options: opts(parts.hairStyles), when: (c) => isHuman(c) || c.species === 'unicorn' },
    { field: 'hairColor', label: 'Hair dye', kind: 'color', options: () => parts.hairColors },
    { field: 'highlight', label: 'Highlights', kind: 'color', options: () => ['', ...parts.hairColors] },
  ] },
  { label: '😊 Face', fields: [
    { field: 'eyes', label: 'Eyes', kind: 'chips', options: opts(parts.eyes) },
    { field: 'eyeColor', label: 'Eye colour', kind: 'color', options: () => parts.eyeColors },
    { field: 'expression', label: 'Expression', kind: 'chips', options: opts(parts.expressions) },
  ] },
  { label: '💄 Makeup', fields: [
    { field: 'blush', label: 'Blush', kind: 'color', options: () => parts.blush },
    { field: 'lipstick', label: 'Lipstick', kind: 'color', options: () => parts.lipstick },
    { field: 'eyeshadow', label: 'Eyeshadow', kind: 'color', options: () => parts.eyeshadow },
    { field: 'sticker', label: 'Face sticker', kind: 'emoji', options: () => parts.stickers },
  ] },
  { label: '👗 Outfit', fields: [
    { field: 'outfit', label: 'Outfit', kind: 'chips', options: opts(parts.outfits) },
    { field: 'outfitColor', label: 'Outfit colour', kind: 'color', options: () => parts.outfitColors },
    { field: 'shoes', label: 'Shoes', kind: 'chips', options: opts(parts.shoes) },
  ] },
  { label: '🎀 Extras', fields: [
    { field: 'bow', label: 'Bow', kind: 'color', options: () => parts.bows },
    { field: 'hat', label: 'Hats & headbands', kind: 'chips', options: opts(parts.hats) },
    { field: 'glasses', label: 'Glasses', kind: 'chips', options: opts(parts.glasses) },
    { field: 'backpack', label: 'Backpack', kind: 'color', options: () => parts.backpacks },
    { field: 'collar', label: 'Collar / scarf', kind: 'color', options: () => parts.collars },
    { field: 'wings', label: 'Wings', kind: 'chips', options: opts(parts.wings) },
  ] },
];

const names = ['Mochi', 'Peaches', 'Bubbles', 'Sprinkle', 'Daisy', 'Pudding', 'Taro', 'Kiki', 'Nori', 'Yuzu', 'Biscuit', 'Clover', 'Pom', 'Luna', 'Cocoa', 'Miso', 'Jelly', 'Sunny'];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export function creatorView(editId: string | undefined, onDone: (savedId?: string) => void): { el: HTMLElement; destroy: () => void } {
  const base = editId ? store.character(editId) : undefined;
  let c: CharacterDef = base ? { ...base } : { ...parts.presets[1], id: `c${Date.now().toString(36)}`, name: pick(names), pack: undefined };
  let tab = 0;

  const el = document.createElement('div');
  el.className = 'creator';
  el.innerHTML = `
    <div class="creator-left">
      <div class="preview-stage"><div class="cpreview"></div><div class="sparkles">✨</div></div>
      <div class="name-row"><input class="name" maxlength="16" aria-label="Name"/><button class="pill dice" title="Randomize">🎲</button></div>
      <div class="presets"><h4>Start from a friend</h4><div class="preset-list"></div></div>
    </div>
    <div class="creator-right">
      <div class="ctabs"></div>
      <div class="cpanel"></div>
      <div class="creator-actions">
        ${base ? '<button class="pill del">🗑️ Delete</button>' : ''}
        <button class="pill cancel">Cancel</button>
        <button class="btn save">💖 Save character</button>
      </div>
    </div>`;
  const preview = el.querySelector<HTMLElement>('.cpreview')!;
  const nameIn = el.querySelector<HTMLInputElement>('.name')!;
  const ctabs = el.querySelector<HTMLElement>('.ctabs')!;
  const panel = el.querySelector<HTMLElement>('.cpanel')!;
  const presetList = el.querySelector<HTMLElement>('.preset-list')!;

  const draw = () => { preview.innerHTML = characterSVG(c); nameIn.value = c.name; };

  function renderTabs() {
    ctabs.innerHTML = sections.map((s, i) => `<button class="ctab ${i === tab ? 'active' : ''}" data-i="${i}">${s.label}</button>`).join('');
  }
  function renderPanel() {
    panel.innerHTML = sections[tab].fields.filter((f) => !f.when || f.when(c)).map((f) => {
      const cur = String(c[f.field] ?? '');
      const items = f.options().map((o) => {
        if (typeof o === 'string') {
          if (f.kind === 'color') return `<button class="cswatch ${o === cur ? 'active' : ''}" data-f="${f.field}" data-v="${o}" style="background:${o || 'repeating-linear-gradient(45deg,#fff 0 4px,#eee 4px 8px)'}" title="${o || 'None'}">${o ? '' : '∅'}</button>`;
          return `<button class="chip ${o === cur ? 'active' : ''}" data-f="${f.field}" data-v="${o}">${o || '∅ None'}</button>`;
        }
        return `<button class="chip ${o.id === cur ? 'active' : ''}" data-f="${f.field}" data-v="${o.id}">${o.name}</button>`;
      }).join('');
      return `<div class="cfield"><h4>${f.label}</h4><div class="copts">${items}</div></div>`;
    }).join('');
  }
  function renderPresets() {
    presetList.innerHTML = parts.presets.filter((p) => packEnabled(p.pack, pk())).map((p) =>
      `<button class="preset" data-p="${p.id}" title="${p.name}">${characterSVG(p)}</button>`).join('');
  }

  panel.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-f]');
    if (!b) return;
    const f = b.dataset.f as Field;
    (c as any)[f] = b.dataset.v;
    if (f === 'species') {
      const sp = speciesOf(c.species);
      c.skin = sp.defaultSkin;
      c.ears = '';
      if (sp.kind !== 'human') { c.hair = c.species === 'unicorn' ? 'long' : 'none'; }
      else if (c.hair === 'none') c.hair = 'bob';
    }
    if (f === 'age' && c.age === 'baby' && isHuman(c)) c.outfit = 'onesie';
    sfx.tap();
    draw();
    renderPanel();
    preview.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 250 });
  });
  ctabs.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('.ctab');
    if (b) { tab = Number(b.dataset.i); sfx.tap(); renderTabs(); renderPanel(); }
  });
  presetList.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-p]');
    if (!b) return;
    const p = parts.presets.find((x) => x.id === b.dataset.p)!;
    c = { ...p, id: c.id, name: base ? c.name : p.name, pack: undefined };
    sfx.sparkle(); draw(); renderPanel();
  });
  nameIn.addEventListener('input', () => { c.name = nameIn.value || 'Friend'; });
  el.querySelector('.dice')!.addEventListener('click', () => {
    const sp = pick(parts.species.filter((s) => packEnabled(s.pack, pk())));
    const human = sp.kind === 'human';
    c = {
      ...c, species: sp.id, age: pick(parts.ages).id, skin: human ? pick(parts.skinTones) : pick([sp.defaultSkin, ...parts.furColors]),
      pattern: human ? 'none' : pick(parts.patterns).id, ears: '', hair: human ? pick(parts.hairStyles.filter((h) => h.id !== 'beard')).id : sp.id === 'unicorn' ? 'long' : 'none',
      hairColor: pick(parts.hairColors), highlight: Math.random() < 0.3 ? pick(parts.hairColors) : '', eyes: pick(parts.eyes).id, eyeColor: pick(parts.eyeColors),
      expression: pick(parts.expressions.filter((e) => e.id !== 'sad')).id, blush: pick(parts.blush), lipstick: Math.random() < 0.3 ? pick(parts.lipstick) : '',
      eyeshadow: Math.random() < 0.25 ? pick(parts.eyeshadow) : '', sticker: Math.random() < 0.3 ? pick(parts.stickers) : '',
      outfit: pick(opts(parts.outfits)().filter((o) => o.id !== 'none')).id, outfitColor: pick(parts.outfitColors), shoes: pick(parts.shoes).id,
      bow: Math.random() < 0.6 ? pick(parts.bows) : '', glasses: Math.random() < 0.25 ? pick(parts.glasses).id : 'none', hat: Math.random() < 0.3 ? pick(opts(parts.hats)()).id : 'none',
      backpack: Math.random() < 0.3 ? pick(parts.backpacks) : '', collar: !human && Math.random() < 0.4 ? pick(parts.collars) : '', wings: Math.random() < 0.12 ? pick(opts(parts.wings)()).id : 'none',
      name: pick(names),
    };
    sfx.sparkle(); draw(); renderPanel();
  });
  el.querySelector('.save')!.addEventListener('click', () => {
    store.updateCharacter(c);
    sfx.fanfare();
    toast(`${c.name} joined Kawaii Town! Find them in the 👫 Cast drawer.`);
    onDone(c.id);
  });
  el.querySelector('.cancel')!.addEventListener('click', () => onDone());
  el.querySelector('.del')?.addEventListener('click', async () => {
    if (!(await ask(`Say goodbye to ${c.name}?`, 'Bye-bye 👋'))) return;
    store.deleteCharacter(c.id);
    onDone();
  });

  draw(); renderTabs(); renderPanel(); renderPresets();
  return { el, destroy: () => {} };
}
