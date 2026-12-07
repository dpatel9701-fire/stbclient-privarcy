/**
 * Time-of-day & weather "shader" layer.
 *
 * Implemented as CSS custom properties + data attributes on <html>, so every
 * window, outdoor scene and room tint updates at once with a smooth transition.
 * Particle markup (rain/snow/rainbow) is generated here and dropped into any
 * window or outdoor element via `skyMarkup()`.
 */
import type { TimeOfDay, Weather } from '../data/schemas';
import { store } from './store';

export const times: { id: TimeOfDay; label: string; emoji: string }[] = [
  { id: 'morning', label: 'Morning', emoji: '🌅' },
  { id: 'afternoon', label: 'Afternoon', emoji: '☀️' },
  { id: 'sunset', label: 'Sunset', emoji: '🌇' },
  { id: 'night', label: 'Night', emoji: '🌙' },
];
export const weathers: { id: Weather; label: string; emoji: string }[] = [
  { id: 'sunny', label: 'Sunny', emoji: '🌤️' },
  { id: 'rainy', label: 'Rainy', emoji: '🌧️' },
  { id: 'snowy', label: 'Snowy', emoji: '❄️' },
  { id: 'rainbow', label: 'Rainbow', emoji: '🌈' },
];

export function applyEnvironment() {
  const root = document.documentElement;
  root.dataset.time = store.state.time;
  root.dataset.weather = store.state.weather;
  document.querySelectorAll<HTMLElement>('.sky').forEach((el) => fillSky(el));
}

/** Inner markup for a sky: celestial body, clouds, and weather particles. */
export function skyMarkup(density = 14): string {
  const { time, weather } = store.state;
  const body = time === 'night' ? '<div class="moon">🌙</div><div class="stars">✦ ✧ ✦ ✧ ✦</div>' : `<div class="sun${time === 'sunset' ? ' low' : ''}"></div>`;
  let fx = '';
  const rand = (i: number) => ((i * 9301 + 49297) % 233280) / 233280;
  if (weather === 'rainy') for (let i = 0; i < density * 2; i++) fx += `<i class="drop" style="left:${rand(i) * 100}%;animation-delay:${-rand(i + 7) * 1.2}s"></i>`;
  if (weather === 'snowy') for (let i = 0; i < density * 1.5; i++) fx += `<i class="flake" style="left:${rand(i) * 100}%;animation-delay:${-rand(i + 3) * 6}s;font-size:${8 + rand(i + 11) * 10}px">❄</i>`;
  if (weather === 'rainbow') fx += '<div class="rainbow-arc"></div>';
  const clouds = weather === 'sunny' && time !== 'night' ? '<div class="cloud c1"></div><div class="cloud c2"></div>' : weather !== 'sunny' ? '<div class="cloud c1 grey"></div><div class="cloud c2 grey"></div><div class="cloud c3 grey"></div>' : '';
  const ground = weather === 'snowy' ? '<div class="snow-ground"></div>' : '';
  return body + clouds + fx + ground;
}

export function fillSky(el: HTMLElement) {
  el.innerHTML = skyMarkup(Number(el.dataset.density ?? 14));
}
