/** Tiny synthesized sound effects (no audio assets needed). */
import { store } from './store';

let ctx: AudioContext | null = null;
const ac = () => (ctx ??= new (window.AudioContext || (window as any).webkitAudioContext)());

function tone(freq: number, dur = 0.12, type: OscillatorType = 'sine', gain = 0.08, slide = 0, delay = 0) {
  if (store.state.muted) return;
  try {
    const a = ac();
    const t = a.currentTime + delay;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch { /* audio unavailable */ }
}

export const sfx = {
  pick: () => tone(660, 0.08, 'sine', 0.06, 200),
  drop: () => tone(380, 0.1, 'triangle', 0.07, -120),
  snap: () => { tone(520, 0.07, 'sine', 0.07); tone(780, 0.1, 'sine', 0.06, 0, 0.06); },
  tap: () => tone(880, 0.06, 'sine', 0.05),
  chomp: () => { tone(200, 0.06, 'square', 0.04); tone(170, 0.06, 'square', 0.04, 0, 0.09); tone(220, 0.06, 'square', 0.04, 0, 0.18); },
  sparkle: () => [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.12, 'sine', 0.04, 0, i * 0.05)),
  tear: () => tone(1200, 0.25, 'sawtooth', 0.025, -900),
  fanfare: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.06, 0, i * 0.09)),
  bubble: () => { for (let i = 0; i < 6; i++) tone(300 + Math.random() * 600, 0.08, 'sine', 0.04, 300, i * 0.07); },
  jingle: () => [784, 659, 784, 988, 880, 784].forEach((f, i) => tone(f, 0.16, 'triangle', 0.05, 0, i * 0.14)),
  trash: () => tone(300, 0.2, 'sawtooth', 0.03, -250),
};
