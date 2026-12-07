/** Overlays: toasts, the present-unwrapping ceremony, tech unboxing and the microscope. */
import type { ItemDef } from '../data/schemas';
import { sfx } from '../engine/audio';
import { getItem } from '../engine/catalog';
import { pickReward } from '../engine/interactions';

export function toast(text: string) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = text;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('out'), 2400);
  setTimeout(() => t.remove(), 2900);
}

export function modal(inner: string, cls = ''): { el: HTMLElement; close: () => void } {
  const el = document.createElement('div');
  el.className = `modal-back ${cls}`;
  el.innerHTML = `<div class="modal">${inner}<button class="modal-x" aria-label="Close">✕</button></div>`;
  document.body.appendChild(el);
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 200); };
  el.querySelector('.modal-x')!.addEventListener('click', close);
  el.addEventListener('click', (ev) => { if (ev.target === el) close(); });
  return { el, close };
}

function confetti(host: HTMLElement, n = 40) {
  const colors = ['#ff8fb8', '#ffd166', '#9ad8ff', '#c4a7ff', '#9df0c0', '#ff5c7a'];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i');
    c.className = 'confetti';
    c.style.cssText = `left:${50 + (Math.random() - 0.5) * 20}%;background:${colors[i % colors.length]};--dx:${(Math.random() - 0.5) * 520}px;--dy:${-120 - Math.random() * 260}px;--r:${Math.random() * 720}deg;animation-delay:${Math.random() * 0.15}s`;
    host.appendChild(c);
    setTimeout(() => c.remove(), 1800);
  }
}

/** Tap-tap-tap to tear the paper, then reveal a reward. */
export function openUnwrap(box: ItemDef, onReward: (reward: ItemDef) => void, prefer?: 'plush') {
  const color = box.color ?? '#ff8fb8';
  const isMachine = box.layer === 'floor';
  const { el, close } = modal(`
    <h2>${isMachine ? 'Claw Machine!' : box.name}</h2>
    <p class="hint">${isMachine ? 'Tap to drop the claw!' : 'Tap the present to tear it open!'}</p>
    <div class="unwrap-stage">
      <div class="present" style="--g:${color}" data-step="0">
        <div class="paper p1"></div><div class="paper p2"></div><div class="paper p3"></div>
        <div class="present-ribbon"></div><div class="present-bow">🎀</div>
        <div class="reveal"></div>
      </div>
    </div>
    <button class="btn keep" hidden>Keep it! 💖</button>`, 'unwrap');
  const present = el.querySelector<HTMLElement>('.present')!;
  const keep = el.querySelector<HTMLButtonElement>('.keep')!;
  let step = 0;
  let reward: ItemDef | null = null;
  present.addEventListener('click', () => {
    if (reward) return;
    step++;
    present.dataset.step = String(step);
    present.animate([{ transform: 'rotate(-6deg) scale(1.04)' }, { transform: 'rotate(6deg)' }, { transform: 'none' }], { duration: 280 });
    sfx.tear();
    if (step >= 3) {
      reward = pickReward(prefer);
      present.querySelector('.reveal')!.innerHTML = `<span class="reveal-emoji">${reward.emoji}</span><b>${reward.name}</b>${reward.giftOnly ? '<em>✨ Exclusive! Added to My Gifts</em>' : ''}`;
      present.classList.add('opened');
      confetti(el.querySelector('.unwrap-stage')!);
      sfx.fanfare();
      keep.hidden = false;
    }
  });
  const finish = () => { if (reward) onReward(reward); close(); };
  keep.addEventListener('click', finish);
  el.querySelector('.modal-x')!.addEventListener('click', () => { if (reward) onReward(reward); });
}

/** Layered tech unboxing: sleeve → lid → device → accessories. */
export function openUnbox(box: ItemDef, onDone: (deviceId: string) => void) {
  const deviceId = box.lines?.[0] ?? 'phone';
  const device = getItem(deviceId)!;
  const steps = ['Slide off the shiny sleeve', 'Lift the lid', `Peel the film off your new ${device.name}`, 'Open the accessory pouch', 'All done!'];
  const { el, close } = modal(`
    <h2>Unboxing: ${device.name}</h2>
    <p class="hint step-label">Tap: ${steps[0]}</p>
    <div class="unbox-stage" data-step="0">
      <div class="ubox"><div class="ubox-base"><div class="device">${device.emoji}<div class="film"></div></div></div>
        <div class="ubox-lid">🎀</div><div class="ubox-sleeve"><span>✨ NEW ✨</span></div></div>
      <div class="accessories"><span>🎀 Bow case</span><span>🔌 Charger</span><span>⭐ Stickers</span></div>
    </div>
    <button class="btn keep" hidden>Put it in the room 📱</button>`, 'unbox');
  const stage = el.querySelector<HTMLElement>('.unbox-stage')!;
  const label = el.querySelector<HTMLElement>('.step-label')!;
  const keep = el.querySelector<HTMLButtonElement>('.keep')!;
  let step = 0;
  stage.addEventListener('click', () => {
    if (step >= 4) return;
    step++;
    stage.dataset.step = String(step);
    label.textContent = step >= 4 ? steps[4] : `Tap: ${steps[step]}`;
    step >= 4 ? (sfx.fanfare(), confetti(stage), (keep.hidden = false)) : step === 2 ? sfx.tear() : sfx.pick();
  });
  keep.addEventListener('click', () => { onDone(deviceId); close(); });
}

const slides = [
  { emoji: '🦠', text: 'Tiny friendly microbes waving hello!' },
  { emoji: '❄️', text: 'A snowflake crystal — no two are the same.' },
  { emoji: '🌸', text: 'Flower pollen up close — so fluffy!' },
  { emoji: '🧬', text: 'A twisty DNA ladder.' },
  { emoji: '🍃', text: 'Leaf cells, packed like tiny bricks.' },
  { emoji: '🧂', text: 'Salt crystals are perfect little cubes.' },
];

export function openMicroscope() {
  let i = Math.floor(Math.random() * slides.length);
  const { el } = modal(`<h2>🔬 Microscope</h2><div class="scope"><div class="lens"><span></span></div></div><p class="scope-text"></p><button class="btn next">Next slide ➜</button>`, 'scope-modal');
  const show = () => {
    el.querySelector('.lens span')!.textContent = slides[i].emoji;
    el.querySelector('.scope-text')!.textContent = slides[i].text;
  };
  show();
  el.querySelector('.next')!.addEventListener('click', () => { i = (i + 1) % slides.length; show(); sfx.tap(); });
}

/** In-page yes/no dialog (native confirm() is blocked in sandboxed frames). */
export function ask(question: string, yes = 'Yes', no = 'Cancel'): Promise<boolean> {
  return new Promise((resolve) => {
    const { el, close } = modal(`<h2>${question}</h2><div class="design-actions"><button class="pill no">${no}</button><button class="btn yes">${yes}</button></div>`);
    let done = false;
    const finish = (v: boolean) => { if (done) return; done = true; close(); resolve(v); };
    el.querySelector('.yes')!.addEventListener('click', () => finish(true));
    el.querySelector('.no')!.addEventListener('click', () => finish(false));
    el.querySelector('.modal-x')!.addEventListener('click', () => finish(false));
  });
}
