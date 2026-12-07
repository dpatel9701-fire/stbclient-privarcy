/**
 * Interaction rules: what happens when X is dropped on Y, or tapped.
 * Rules are keyed by data tags (see ItemDef.tags), never by hard-coded item ids,
 * so new catalog rows pick up behaviours automatically.
 */
import type { CharacterDef, Entity } from '../data/schemas';
import { potionColor, surfaceLevels, type RoomScene } from './scene';
import { getItem, parts, rewardPool } from './catalog';
import { newUid, store, today } from './store';
import { sfx } from './audio';
import { openMicroscope, openUnbox, openUnwrap, toast } from '../ui/modals';
import boards from '../data/boards.json';

const tagValue = (tags: string[], prefix: string) => tags.find((t) => t === prefix || t.startsWith(prefix + ':'));
const isLittle = (c?: CharacterDef) => c?.age === 'baby' || c?.age === 'toddler';
const isBig = (c?: CharacterDef) => c?.age === 'teen' || c?.age === 'adult';

/** Children currently attached to `uid` in a given slot. */
const ridersOf = (room: { entities: Entity[] }, uid: string, slot?: string) =>
  room.entities.filter((e) => e.parent === uid && (!slot || e.slot === slot));

function attach(room: { entities: Entity[] }, e: Entity, parent: Entity, slot: Entity['slot'], exclusive = true) {
  if (exclusive) for (const r of ridersOf(room, parent.uid, slot)) { delete r.parent; delete r.slot; r.x = parent.x + 60; r.y = Math.min(615, parent.y + 10); }
  e.parent = parent.uid;
  e.slot = slot;
}

function restore(e: Entity, orig: { x: number; y: number; parent?: string; slot?: Entity['slot'] }) {
  e.x = orig.x; e.y = orig.y;
  if (orig.parent) { e.parent = orig.parent; e.slot = orig.slot; }
}

const potionNames: Record<string, string> = { '': 'Sparkly clear', r: 'Red', y: 'Yellow', b: 'Blue', ry: 'Orange', rb: 'Purple', yb: 'Green', ryb: 'RAINBOW' };
const sortMix = (m: string) => ['r', 'y', 'b'].filter((c) => m.includes(c)).join('');

/** Returns true if the drop was handled (entity attached, consumed, or restored). */
export function handleDrop(scene: RoomScene, e: Entity, target: Entity, orig: { x: number; y: number; parent?: string; slot?: Entity['slot']; st?: any }): boolean {
  const room = store.getRoom(scene.roomId);
  const tItem = target.type === 'item' ? getItem(target.ref) : undefined;
  const tChar = target.type === 'char' ? store.character(target.ref) : undefined;
  const box = scene.boxOf(target.uid);
  const fxAt = (glyphs: string[], n = 8) => box && scene.fx(box.x + box.w / 2, box.y + box.h * 0.3, glyphs, n);

  // ---- Character dropped on something -----------------------------------
  if (e.type === 'char') {
    const me = store.character(e.ref);
    if (tItem) {
      const tags = tItem.tags;
      if (tags.includes('bath')) { attach(room, e, target, 'swim'); sfx.bubble(); fxAt(['🫧', '💧']); return true; }
      if (tags.includes('crib') && !isLittle(me)) return false;
      if (tags.includes('bed')) { attach(room, e, target, 'bed'); sfx.snap(); return true; }
      if (tags.includes('seat')) { attach(room, e, target, 'seat'); sfx.snap(); return true; }
    }
    if (tChar && isLittle(me) && isBig(tChar)) { attach(room, e, target, 'held'); sfx.snap(); scene.say(target.uid, '💞'); return true; }
    return false;
  }

  // ---- Item dropped on something ----------------------------------------
  const item = getItem(e.ref);
  if (!item) return false;
  const tags = item.tags;

  if (tChar) {
    const c = { ...tChar, };
    const mood = (m: string, ms = 2200) => {
      target.st = { ...target.st, mood: m };
      setTimeout(() => store.room(scene.roomId, () => { if (target.st) delete target.st.mood; }), ms);
    };
    // Eat / drink
    if (tags.includes('food') || tags.includes('drink')) {
      room.entities = room.entities.filter((x) => x.uid !== e.uid);
      mood('yum'); sfx.chomp(); fxAt(tags.includes('drink') ? ['💧', '✨'] : ['✨', '💖', '·'], 6);
      scene.say(target.uid, tags.includes('drink') ? 'Slurp!' : 'Yum!');
      return true;
    }
    // Makeup: makeup:<field>:<value>
    const mk = tagValue(tags, 'makeup');
    if (mk) {
      const [, field, value] = mk.split(':');
      (c as any)[field] = (c as any)[field] === value ? '' : value;
      store.updateCharacter(c); restore(e, orig); sfx.sparkle(); fxAt(['✨', '💗']);
      return true;
    }
    const dye = tagValue(tags, 'dye');
    if (dye) { c.hairColor = dye.split(':')[1]; if (c.species !== 'human' && c.species !== 'unicorn') c.skin = c.hairColor; store.updateCharacter(c); restore(e, orig); sfx.sparkle(); fxAt(['🫧', '✨']); return true; }
    const hairtool = tagValue(tags, 'hairtool');
    if (hairtool) {
      const styles = parts.hairStyles.map((h) => h.id).filter((h) => h !== 'none' && h !== 'beard');
      const set = hairtool.split(':')[1];
      c.hair = set ?? styles[(styles.indexOf(c.hair) + 1) % styles.length];
      store.updateCharacter(c); restore(e, orig); sfx.sparkle(); fxAt(['💇', '✨'], 5);
      return true;
    }
    for (const [prefix, field] of [['outfit', 'outfit'], ['hat', 'hat'], ['wings', 'wings']] as const) {
      const t = tagValue(tags, prefix);
      if (t) { const v = t.split(':')[1]; (c as any)[field] = (c as any)[field] === v ? (field === 'outfit' ? 'tee' : 'none') : v; store.updateCharacter(c); restore(e, orig); sfx.sparkle(); fxAt(['✨']); return true; }
    }
    if (tags.includes('beaker')) {
      const mix = e.st?.mix ?? item.mix ?? '';
      if (mix === 'ryb') c.outfit = 'tiedye'; else c.outfitColor = potionColor(mix);
      store.updateCharacter(c); restore(e, orig); sfx.bubble(); fxAt(['🫧', '✨', '🌈'], 10); mood('o');
      scene.say(target.uid, 'Magic!');
      return true;
    }
    const wear = tagValue(tags, 'wear');
    if (wear) { attach(room, e, target, wear.split(':')[1] as Entity['slot']); sfx.snap(); return true; }
    if (tags.includes('holdable')) {
      attach(room, e, target, 'hand');
      sfx.snap();
      if (tags.includes('plush')) { mood('grin'); scene.say(target.uid, '💕'); }
      if (tags.includes('tech')) mood('o', 1500);
      return true;
    }
    return false;
  }

  if (tItem) {
    // Science: pour one potion into another
    if (tags.includes('beaker') && tItem.tags.includes('beaker')) {
      const mixed = sortMix((target.st?.mix ?? tItem.mix ?? '') + (e.st?.mix ?? item.mix ?? ''));
      target.st = { ...target.st, mix: mixed, fizz: true };
      e.st = { ...e.st, mix: '' };
      restore(e, orig);
      sfx.bubble(); fxAt(['🫧', '°', '✨'], 12);
      scene.say(target.uid, mixed === 'ryb' ? '🌈 RAINBOW potion!' : `${potionNames[mixed]} potion!`);
      setTimeout(() => store.room(scene.roomId, () => { if (target.st) delete target.st.fizz; }), 2500);
      return true;
    }
    if (tItem.tags.includes('surface') || tItem.tags.includes('container')) {
      if (item.layer === 'small') {
        const b = scene.boxOf(target.uid)!;
        e.parent = target.uid; e.slot = undefined;
        const levels = surfaceLevels(tItem);
        const rel = (b.y + b.h - e.y) / b.h; // drop height as a fraction from the bottom
        const lvl = levels.reduce((best, l, i) => (Math.abs(l - rel) < Math.abs(levels[best] - rel) ? i : best), 0);
        e.st = { ...e.st, dx: Math.max(-b.w / 2.4, Math.min(b.w / 2.4, e.x - (b.x + b.w / 2))), lvl };
        sfx.snap();
        return true;
      }
    }
    if (tItem.tags.includes('seat') && item.layer === 'small' && tags.includes('plush')) { attach(room, e, target, 'seat'); sfx.snap(); return true; }
  }
  return false;
}

export function handleTap(scene: RoomScene, e: Entity) {
  const box = scene.boxOf(e.uid);
  const cx = box ? box.x + box.w / 2 : e.x, cy = box ? box.y + box.h * 0.4 : e.y;

  if (e.type === 'char') {
    const c = store.character(e.ref);
    if (!c) return;
    const moods = ['grin', 'cat', 'tongue', 'o', 'happy-wink'];
    const next = moods[Math.floor(Math.random() * moods.length)];
    store.room(scene.roomId, () => { e.st = { ...e.st, mood: next === 'happy-wink' ? 'grin' : next }; });
    sfx.tap();
    scene.say(e.uid, ['Hi!', '♡', 'Hehe!', '✨', 'Yay!', `I'm ${c.name}!`][Math.floor(Math.random() * 6)]);
    setTimeout(() => store.room(scene.roomId, () => { if (e.st) delete e.st.mood; }), 1800);
    return;
  }

  const item = getItem(e.ref);
  if (!item) return;
  switch (item.tap) {
    case 'toggle':
      store.room(scene.roomId, () => { e.st = { ...e.st, on: !e.st?.on }; });
      sfx.tap();
      break;
    case 'board': {
      const n = ((boards as Record<string, string[]>)[scene.roomId] ?? item.lines ?? ['']).length;
      store.room(scene.roomId, () => { e.st = { ...e.st, line: ((e.st?.line ?? 0) + 1) % n }; });
      sfx.tap();
      break;
    }
    case 'music': sfx.jingle(); scene.fx(cx, cy, ['🎵', '🎶'], 6); break;
    case 'erupt': sfx.bubble(); scene.fx(cx, cy - 20, ['🫧', '💜', '💗', '🫧', '✨'], 18); break;
    case 'microscope': sfx.tap(); openMicroscope(); break;
    case 'dispense': dispenseDailyGift(scene, e); break;
    case 'unwrap': {
      const machine = item.layer === 'floor';
      openUnwrap(item, (reward) => {
        store.room(scene.roomId, (room) => {
          if (!machine) room.entities = room.entities.filter((x) => x.uid !== e.uid);
          room.entities.push({ uid: newUid(), type: 'item', ref: reward.id, x: machine ? e.x + 90 : e.x, y: machine ? Math.min(615, e.y + 10) : e.y, z: 0 });
        });
        scene.fx(cx, cy, ['🎉', '✨', '🎀', '💖'], 14);
      }, machine ? 'plush' : undefined);
      break;
    }
    case 'unbox':
      openUnbox(item, (deviceId) => {
        store.room(scene.roomId, (room) => {
          room.entities = room.entities.filter((x) => x.uid !== e.uid);
          room.entities.push({ uid: newUid(), type: 'item', ref: deviceId, x: e.x, y: e.y, z: 0 });
          room.entities.push({ uid: newUid(), type: 'item', ref: 'gift_phone_case', x: e.x + 50, y: e.y, z: 0 });
        });
        store.meta((s) => { if (!s.unlocked.includes('gift_phone_case')) s.unlocked.push('gift_phone_case'); });
      });
      break;
    default:
      sfx.sparkle();
      scene.fx(cx, cy, ['✨', '💖', '⭐'], 7);
      scene.root.querySelector(`[data-uid="${e.uid}"]`)?.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.15) rotate(-4deg)' }, { transform: 'scale(1)' }], { duration: 350 });
  }
}

export function dispenseDailyGift(scene: RoomScene, machine: Entity) {
  if (store.state.lastDailyGift === today()) {
    toast('Today’s present is already out! Come back tomorrow for another 💝');
    sfx.tap();
    return;
  }
  store.meta((s) => { s.lastDailyGift = today(); if (!s.unlocked.includes('gift_box_daily')) s.unlocked.push('gift_box_daily'); });
  store.room(scene.roomId, (room) => {
    room.entities.push({ uid: newUid(), type: 'item', ref: 'gift_box_daily', x: machine.x + 110, y: Math.min(612, machine.y + 4), z: 0 });
  });
  sfx.fanfare();
  const b = scene.boxOf(machine.uid);
  if (b) scene.fx(b.x + b.w / 2, b.y + 20, ['🎁', '✨', '🎀', '💝'], 14);
  toast('A Daily Present dropped out! Tap it to open 🎁');
}

/** Picks a reward for presents & mystery boxes (40% chance of a gift-only exclusive). */
export function pickReward(prefer?: 'plush') {
  const pool = rewardPool(store.state.enabledPacks);
  const exclusive = pool.filter((i) => i.giftOnly);
  const plush = pool.filter((i) => i.tags.includes('plush'));
  const from = prefer === 'plush' && plush.length ? plush : Math.random() < 0.4 && exclusive.length ? exclusive : pool;
  const reward = from[Math.floor(Math.random() * from.length)];
  if (reward.giftOnly) store.meta((s) => { if (!s.unlocked.includes(reward.id)) s.unlocked.push(reward.id); });
  return reward;
}
