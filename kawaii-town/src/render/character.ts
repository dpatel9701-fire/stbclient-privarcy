/**
 * Procedural kawaii character renderer → SVG string.
 * Chibi proportions: big round head, small rounded body. All original shapes.
 * viewBox is 0 0 120 170 with feet at y≈168, horizontally centred on x=60.
 */
import type { CharacterDef, Pose } from '../data/schemas';
import { parts } from '../engine/catalog';

const shade = (hex: string, amt: number) => {
  const n = parseInt(hex.replace('#', ''), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  const r = c((n >> 16) & 255), g = c((n >> 8) & 255), b = c(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
};

export const ageScale = (age: string) => parts.ages.find((a) => a.id === age)?.scale ?? 0.8;
export const speciesOf = (id: string) => parts.species.find((s) => s.id === id) ?? parts.species[0];

function bowShape(cx: number, cy: number, color: string, s = 1) {
  const d = shade(color, -0.15);
  return `<g transform="translate(${cx} ${cy}) scale(${s})">
    <path d="M0 0 L-16 -11 Q-21 0 -16 11 Z" fill="${color}" stroke="${d}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M0 0 L16 -11 Q21 0 16 11 Z" fill="${color}" stroke="${d}" stroke-width="1.5" stroke-linejoin="round"/>
    <circle r="5.5" fill="${d}"/><circle r="3.5" fill="${color}"/></g>`;
}

function ears(kind: string, fur: string, inner: string) {
  switch (kind) {
    case 'long': return `<ellipse cx="44" cy="12" rx="9" ry="24" fill="${fur}" transform="rotate(-12 44 30)"/><ellipse cx="44" cy="14" rx="4.5" ry="17" fill="${inner}" transform="rotate(-12 44 30)"/>
      <ellipse cx="76" cy="12" rx="9" ry="24" fill="${fur}" transform="rotate(12 76 30)"/><ellipse cx="76" cy="14" rx="4.5" ry="17" fill="${inner}" transform="rotate(12 76 30)"/>`;
    case 'lop': return `<ellipse cx="26" cy="62" rx="9" ry="24" fill="${fur}" transform="rotate(20 26 50)"/><ellipse cx="94" cy="62" rx="9" ry="24" fill="${fur}" transform="rotate(-20 94 50)"/>`;
    case 'cat': return `<path d="M26 40 L32 10 L52 26 Z" fill="${fur}"/><path d="M31 34 L34 18 L45 27 Z" fill="${inner}"/>
      <path d="M94 40 L88 10 L68 26 Z" fill="${fur}"/><path d="M89 34 L86 18 L75 27 Z" fill="${inner}"/>`;
    case 'fox': return `<path d="M24 44 L28 4 L54 26 Z" fill="${fur}"/><path d="M30 36 L31 14 L45 27 Z" fill="#fff6ee"/>
      <path d="M96 44 L92 4 L66 26 Z" fill="${fur}"/><path d="M90 36 L89 14 L75 27 Z" fill="#fff6ee"/>`;
    case 'floppy': return `<ellipse cx="24" cy="56" rx="10" ry="20" fill="${shade(fur, -0.18)}" transform="rotate(18 24 46)"/><ellipse cx="96" cy="56" rx="10" ry="20" fill="${shade(fur, -0.18)}" transform="rotate(-18 96 46)"/>`;
    case 'round': return `<circle cx="30" cy="26" r="12" fill="${fur}"/><circle cx="30" cy="26" r="6" fill="${inner}"/><circle cx="90" cy="26" r="12" fill="${fur}"/><circle cx="90" cy="26" r="6" fill="${inner}"/>`;
    case 'frog': return `<circle cx="38" cy="24" r="14" fill="${fur}"/><circle cx="82" cy="24" r="14" fill="${fur}"/>`;
    case 'cloud': return `<circle cx="30" cy="34" r="14" fill="${fur}"/><circle cx="60" cy="18" r="16" fill="${fur}"/><circle cx="90" cy="34" r="14" fill="${fur}"/>`;
    case 'antlers': return `<path d="M38 26 L30 2 M32 12 L22 8 M34 18 L26 20 M82 26 L90 2 M88 12 L98 8 M86 18 L94 20" stroke="#8a5a3b" stroke-width="5" stroke-linecap="round" fill="none"/>
      <ellipse cx="26" cy="40" rx="10" ry="6" fill="${fur}" transform="rotate(-25 26 40)"/><ellipse cx="94" cy="40" rx="10" ry="6" fill="${fur}" transform="rotate(25 94 40)"/>`;
    case 'grumble': return `<path d="M24 46 L18 18 L44 30 Z" fill="${fur}"/><path d="M96 46 L102 18 L76 30 Z" fill="${fur}"/>`;
    default: return '';
  }
}

function hairBack(style: string, c: string) {
  switch (style) {
    case 'long': return `<path d="M22 56 Q18 120 34 128 L86 128 Q102 120 98 56 Z" fill="${c}"/>`;
    case 'pigtails': return `<ellipse cx="18" cy="78" rx="12" ry="22" fill="${c}"/><ellipse cx="102" cy="78" rx="12" ry="22" fill="${c}"/>`;
    case 'braids': return `<g fill="${c}">${[0, 1, 2, 3].map((i) => `<circle cx="22" cy="${72 + i * 13}" r="8"/><circle cx="98" cy="${72 + i * 13}" r="8"/>`).join('')}</g>`;
    case 'ponytail': return `<path d="M88 30 Q118 50 104 104 Q96 70 84 46 Z" fill="${c}"/>`;
    case 'puffs': return `<circle cx="24" cy="26" r="17" fill="${c}"/><circle cx="96" cy="26" r="17" fill="${c}"/>`;
    case 'buns': return `<circle cx="32" cy="22" r="13" fill="${c}"/><circle cx="88" cy="22" r="13" fill="${c}"/>`;
    case 'curly': return `<g fill="${c}">${[[24, 50], [22, 72], [96, 50], [98, 72], [30, 88], [90, 88]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="12"/>`).join('')}</g>`;
    default: return '';
  }
}

function hairFront(style: string, c: string, hl: string) {
  const streak = hl ? `<path d="M48 26 Q44 40 46 48 M70 24 Q76 36 74 46" stroke="${hl}" stroke-width="4" stroke-linecap="round" fill="none"/>` : '';
  switch (style) {
    case 'none': return '';
    case 'short': return `<path d="M22 56 Q22 18 60 18 Q98 18 98 56 Q88 36 60 38 Q34 36 22 56 Z" fill="${c}"/>${streak}`;
    case 'spiky': return `<path d="M22 54 L26 28 L36 34 L42 14 L52 28 L60 10 L68 28 L78 14 L84 34 L94 28 L98 54 Q80 36 60 38 Q38 36 22 54 Z" fill="${c}"/>${streak}`;
    case 'beard': return `<path d="M26 56 Q26 20 60 20 Q94 20 94 56 Q84 40 60 40 Q36 40 26 56 Z" fill="${c}"/>
      <path d="M28 66 Q30 112 60 116 Q90 112 92 66 Q82 86 60 86 Q38 86 28 66 Z" fill="${c}"/><path d="M48 80 Q60 74 72 80" stroke="${shade(c, -0.15)}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    case 'curly': return `<g fill="${c}">${[[30, 34], [44, 24], [60, 20], [76, 24], [90, 34], [24, 48], [96, 48]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="12"/>`).join('')}</g>${streak}`;
    case 'puffs': case 'buns':
      return `<path d="M22 56 Q22 20 60 20 Q98 20 98 56 Q86 40 60 40 Q34 40 22 56 Z" fill="${c}"/>${streak}`;
    default: // bob, long, pigtails, ponytail, braids → rounded bangs
      return `<path d="M20 64 Q16 18 60 16 Q104 18 100 64 Q96 50 90 44 Q80 52 70 40 Q60 50 48 40 Q38 52 30 44 Q24 50 20 64 Z" fill="${c}"/>${streak}`;
  }
}

function eyes(style: string, color: string, shadow: string, sleeping: boolean) {
  const L = 44, R = 76, Y = 66;
  const sh = shadow ? `<path d="M${L - 9} ${Y - 7} Q${L} ${Y - 15} ${L + 9} ${Y - 7}" stroke="${shadow}" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/>
    <path d="M${R - 9} ${Y - 7} Q${R} ${Y - 15} ${R + 9} ${Y - 7}" stroke="${shadow}" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/>` : '';
  if (sleeping || style === 'sleepy') return sh + `<path d="M${L - 7} ${Y} Q${L} ${Y + 5} ${L + 7} ${Y}" stroke="#3b2a4a" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M${R - 7} ${Y} Q${R} ${Y + 5} ${R + 7} ${Y}" stroke="#3b2a4a" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  const arc = (x: number) => `<path d="M${x - 7} ${Y + 2} Q${x} ${Y - 7} ${x + 7} ${Y + 2}" stroke="#3b2a4a" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
  const round = (x: number, r: number) => `<ellipse cx="${x}" cy="${Y}" rx="${r}" ry="${r * 1.2}" fill="${color}"/><circle cx="${x - r * 0.35}" cy="${Y - r * 0.45}" r="${r * 0.38}" fill="#fff"/><circle cx="${x + r * 0.35}" cy="${Y + r * 0.4}" r="${r * 0.18}" fill="#fff"/>`;
  const star = (x: number) => `<path d="M${x} ${Y - 8} L${x + 2.5} ${Y - 2.5} L${x + 8} ${Y - 2} L${x + 4} ${Y + 2} L${x + 5} ${Y + 8} L${x} ${Y + 5} L${x - 5} ${Y + 8} L${x - 4} ${Y + 2} L${x - 8} ${Y - 2} L${x - 2.5} ${Y - 2.5} Z" fill="${color}"/>`;
  switch (style) {
    case 'dot': return sh + `<circle cx="${L}" cy="${Y}" r="4" fill="${color}"/><circle cx="${R}" cy="${Y}" r="4" fill="${color}"/>`;
    case 'happy': return sh + arc(L) + arc(R);
    case 'big': return sh + round(L, 9) + round(R, 9);
    case 'wink': return sh + round(L, 6.5) + arc(R);
    case 'star': return sh + star(L) + star(R);
    default: return sh + round(L, 6.5) + round(R, 6.5);
  }
}

function mouth(expr: string, lip: string) {
  const s = lip || '#b8476a';
  switch (expr) {
    case 'grin': return `<path d="M51 80 Q60 92 69 80 Z" fill="${lip || '#d9567d'}" stroke="${s}" stroke-width="2" stroke-linejoin="round"/>`;
    case 'cat': return `<path d="M52 80 Q56 85 60 80 Q64 85 68 80" stroke="${s}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
    case 'o': return `<ellipse cx="60" cy="83" rx="4" ry="5" fill="${lip || '#d9567d'}"/>`;
    case 'tongue': return `<path d="M53 80 Q60 86 67 80" stroke="${s}" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M57 83 Q60 91 63 83 Z" fill="#ff8fa8"/>`;
    case 'pout': return `<circle cx="60" cy="82" r="3.5" fill="${lip || '#e07a95'}"/>`;
    case 'smirk': return `<path d="M50 82 Q62 84 70 76" stroke="${s}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case 'yum': return `<path d="M52 79 Q60 89 68 79" stroke="${s}" stroke-width="2.5" fill="${lip || '#d9567d'}" stroke-linecap="round"/><ellipse cx="66" cy="84" rx="3" ry="2" fill="#ff8fa8"/>`;
    case 'sad': return `<path d="M53 85 Q60 79 67 85" stroke="${s}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
    case 'sleep': return `<ellipse cx="60" cy="82" rx="2.5" ry="2" fill="${s}"/>`;
    default: return `<path d="M53 80 Q60 86 67 80" stroke="${s}" stroke-width="2.5" fill="${lip || 'none'}" stroke-linecap="round"/>`;
  }
}

function hat(kind: string) {
  switch (kind) {
    case 'santa': return `<path d="M24 34 Q60 -20 98 30 Q110 40 104 52 L96 36 Z" fill="#e0314f"/><rect x="20" y="28" width="80" height="13" rx="6.5" fill="#fff"/><circle cx="104" cy="54" r="7" fill="#fff"/>`;
    case 'elf': return `<path d="M26 34 Q50 -6 92 -2 Q72 10 94 34 Z" fill="#3c9a6b"/><rect x="22" y="28" width="76" height="11" rx="5.5" fill="#e0314f"/><circle cx="92" cy="-2" r="5" fill="#ffd166"/>`;
    case 'beanie': return `<path d="M22 44 Q22 8 60 8 Q98 8 98 44 Z" fill="#9ad8ff"/><rect x="20" y="38" width="80" height="10" rx="5" fill="#fff"/><circle cx="60" cy="6" r="7" fill="#fff"/>`;
    case 'crown': return `<path d="M38 26 L42 8 L51 20 L60 4 L69 20 L78 8 L82 26 Z" fill="#ffd166" stroke="#e5a93a" stroke-width="2" stroke-linejoin="round"/><circle cx="60" cy="18" r="3" fill="#ff5c8a"/>`;
    case 'party': return `<path d="M46 26 L60 -8 L74 26 Z" fill="#c4a7ff"/><path d="M50 16 L70 16 M54 6 L66 6" stroke="#fff" stroke-width="3"/><circle cx="60" cy="-9" r="5" fill="#ff9ecf"/>`;
    case 'flower': return [28, 42, 60, 78, 92].map((x, i) => `<circle cx="${x}" cy="${i % 2 ? 22 : 30}" r="7" fill="${['#ff9ecf', '#ffd166', '#9ad8ff', '#c4a7ff', '#9df0c0'][i]}"/><circle cx="${x}" cy="${i % 2 ? 22 : 30}" r="2.5" fill="#fff"/>`).join('');
    case 'halo': return `<ellipse cx="60" cy="6" rx="24" ry="6" fill="none" stroke="#ffd166" stroke-width="4"/>`;
    case 'bunnyears': return `<ellipse cx="46" cy="0" rx="7" ry="20" fill="#fff"/><ellipse cx="46" cy="2" rx="3.5" ry="14" fill="#ffb3cf"/><ellipse cx="74" cy="0" rx="7" ry="20" fill="#fff"/><ellipse cx="74" cy="2" rx="3.5" ry="14" fill="#ffb3cf"/><path d="M28 30 Q60 10 92 30" stroke="#ffb3cf" stroke-width="4" fill="none"/>`;
    case 'heartband': return `<path d="M26 34 Q60 10 94 34" stroke="#ff5c8a" stroke-width="4" fill="none"/><path d="M52 14 Q52 6 60 10 Q68 6 68 14 Q68 20 60 26 Q52 20 52 14 Z" fill="#ff5c8a"/>`;
    case 'headphones': return `<path d="M22 60 Q22 14 60 14 Q98 14 98 60" stroke="#c4a7ff" stroke-width="6" fill="none"/><rect x="14" y="54" width="14" height="22" rx="7" fill="#ff9ecf"/><rect x="92" y="54" width="14" height="22" rx="7" fill="#ff9ecf"/>`;
    default: return '';
  }
}

function glasses(kind: string) {
  switch (kind) {
    case 'round': return `<g stroke="#5b3a52" stroke-width="2.5" fill="rgba(255,255,255,.25)"><circle cx="44" cy="66" r="11"/><circle cx="76" cy="66" r="11"/><path d="M55 66 L65 66"/></g>`;
    case 'heart': return `<g fill="rgba(255,92,138,.55)" stroke="#ff5c8a" stroke-width="2">${[44, 76].map((x) => `<path d="M${x} 76 Q${x - 14} 66 ${x - 10} 58 Q${x - 4} 54 ${x} 60 Q${x + 4} 54 ${x + 10} 58 Q${x + 14} 66 ${x} 76 Z"/>`).join('')}<path d="M54 63 L66 63"/></g>`;
    case 'star': return `<g fill="rgba(255,209,102,.55)" stroke="#e5a93a" stroke-width="2"><circle cx="44" cy="66" r="11"/><circle cx="76" cy="66" r="11"/></g>`;
    case 'goggles': return `<rect x="28" y="56" width="64" height="20" rx="10" fill="rgba(160,220,255,.5)" stroke="#5ab8ff" stroke-width="3"/><path d="M20 64 L28 64 M92 64 L100 64" stroke="#5ab8ff" stroke-width="3"/>`;
    default: return '';
  }
}

function wings(kind: string) {
  const fill = kind === 'rainbow' ? 'url(#rbw)' : kind === 'fairy' ? 'rgba(201,182,255,.75)' : '#ffffff';
  if (kind === 'none' || !kind) return '';
  return `<defs><linearGradient id="rbw"><stop offset="0" stop-color="#ffb3cf"/><stop offset=".5" stop-color="#fff3a8"/><stop offset="1" stop-color="#9ad8ff"/></linearGradient></defs>
    <path d="M44 106 Q6 70 4 104 Q10 130 44 118 Z" fill="${fill}" stroke="#e5d6f5" stroke-width="2"/>
    <path d="M76 106 Q114 70 116 104 Q110 130 76 118 Z" fill="${fill}" stroke="#e5d6f5" stroke-width="2"/>`;
}

function outfit(c: CharacterDef, fur: string) {
  const col = c.outfitColor;
  const dk = shade(col, -0.12);
  const torso = (fill: string) => `<path d="M40 98 Q40 92 48 92 L72 92 Q80 92 80 98 L82 136 L38 136 Z" fill="${fill}"/>`;
  switch (c.outfit) {
    case 'none': return torso(fur) + (c.species === 'penguin' ? `<ellipse cx="60" cy="116" rx="15" ry="20" fill="#fff"/>` : '');
    case 'dress': case 'sweetheart': case 'springdress': {
      const trim = c.outfit === 'sweetheart' ? `<path d="M54 108 Q54 102 60 106 Q66 102 66 108 Q66 112 60 116 Q54 112 54 108 Z" fill="#fff"/>` :
        c.outfit === 'springdress' ? [46, 60, 74].map((x) => `<circle cx="${x}" cy="128" r="3.5" fill="#fff"/>`).join('') : bowShape(60, 100, '#fff', 0.45);
      return `<path d="M44 92 L76 92 L90 140 Q60 146 30 140 Z" fill="${col}"/><path d="M30 140 Q60 146 90 140" stroke="${dk}" stroke-width="3" fill="none"/>${trim}`;
    }
    case 'tutu': return torso(col) + `<path d="M26 122 Q60 108 94 122 Q100 132 88 134 Q76 140 60 136 Q44 140 32 134 Q20 132 26 122 Z" fill="${shade(col, 0.12)}" stroke="${dk}" stroke-width="1.5"/>`;
    case 'overalls': return torso('#fff7ef') + `<path d="M44 106 L76 106 L80 136 L40 136 Z" fill="${col}"/><path d="M46 92 L48 106 M74 92 L72 106" stroke="${col}" stroke-width="5"/><circle cx="49" cy="106" r="2.5" fill="#ffd166"/><circle cx="71" cy="106" r="2.5" fill="#ffd166"/>`;
    case 'hoodie': return torso(col) + `<path d="M44 92 Q60 104 76 92" stroke="${dk}" stroke-width="5" fill="none"/><rect x="50" y="118" width="20" height="10" rx="4" fill="${dk}"/>`;
    case 'suit': return torso(col) + `<path d="M52 92 L60 112 L68 92 Z" fill="#fff"/>${bowShape(60, 96, '#ff5c7a', 0.35)}<circle cx="60" cy="120" r="2" fill="${dk}"/><circle cx="60" cy="128" r="2" fill="${dk}"/>`;
    case 'pajamas': return torso(col) + [[48, 104], [70, 112], [54, 124], [72, 128], [46, 130]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#fff"/>`).join('');
    case 'labcoat': return torso('#9ad8ff') + `<path d="M38 96 L50 92 L56 136 L36 136 Z M82 96 L70 92 L64 136 L84 136 Z" fill="#fff" stroke="#dfe7f2" stroke-width="1.5"/><rect x="68" y="108" width="9" height="8" rx="2" fill="#dfe7f2"/>`;
    case 'tiedye': return `<defs><linearGradient id="td${c.id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9ad5"/><stop offset=".35" stop-color="#ffe08a"/><stop offset=".65" stop-color="#9dffb0"/><stop offset="1" stop-color="#8fd3ff"/></linearGradient></defs>` + torso(`url(#td${c.id})`);
    case 'santa': return torso('#e0314f') + `<rect x="38" y="118" width="44" height="7" fill="#3b2a2a"/><rect x="55" y="116" width="10" height="11" rx="2" fill="#ffd166"/><path d="M60 92 L60 116" stroke="#fff" stroke-width="5"/>`;
    case 'elf': return `<path d="M42 92 L78 92 L86 132 L76 126 L68 136 L60 128 L52 136 L44 126 L34 132 Z" fill="#3c9a6b"/><rect x="40" y="110" width="40" height="5" fill="#e0314f"/><circle cx="60" cy="100" r="3" fill="#ffd166"/>`;
    case 'swim': return torso(fur) + `<path d="M42 104 Q60 112 78 104 L80 134 L40 134 Z" fill="${col}"/>${[48, 60, 72].map((x) => `<circle cx="${x}" cy="120" r="2.5" fill="#fff"/>`).join('')}`;
    case 'onesie': return torso(col) + `<circle cx="60" cy="110" r="5" fill="#fff"/><path d="M56 109 Q60 106 64 109" stroke="${dk}" stroke-width="1.5" fill="none"/>`;
    default: return torso(col) + `<path d="M40 122 L80 122 L82 136 L38 136 Z" fill="#9ad8ff"/>`;
  }
}

function pattern(kind: string, fur: string) {
  const d = shade(fur, -0.22);
  switch (kind) {
    case 'spots': return `<circle cx="34" cy="48" r="6" fill="${d}"/><circle cx="86" cy="80" r="5" fill="${d}"/><circle cx="74" cy="34" r="4" fill="${d}"/>`;
    case 'patch': return `<ellipse cx="78" cy="64" rx="13" ry="12" fill="${d}"/>`;
    case 'stripes': return `<path d="M52 24 L54 38 M60 22 L60 38 M68 24 L66 38" stroke="${d}" stroke-width="4" stroke-linecap="round"/>`;
    case 'hearts': return `<path d="M30 46 Q30 40 35 43 Q40 40 40 46 Q40 50 35 54 Q30 50 30 46 Z M80 40 Q80 35 84 37 Q88 35 88 40 Q88 43 84 46 Q80 43 80 40 Z" fill="#ff9ecf"/>`;
    default: return '';
  }
}

function face(c: CharacterDef, fur: string, sleeping: boolean, expr: string) {
  const sp = c.species;
  let muzzle = '';
  if (['puppy', 'bear', 'fox', 'reindeer', 'grumble'].includes(sp)) muzzle = `<ellipse cx="60" cy="80" rx="15" ry="11" fill="${sp === 'grumble' ? shade(fur, 0.1) : '#fff6ee'}"/>`;
  if (sp === 'penguin') muzzle = `<path d="M30 70 Q30 40 60 46 Q90 40 90 70 Q90 96 60 96 Q30 96 30 70 Z" fill="#fff"/>`;
  let nose = '';
  if (['kitten', 'bunny', 'unicorn'].includes(sp)) nose = `<ellipse cx="60" cy="75" rx="3.4" ry="2.4" fill="#ff9ebb"/>`;
  if (['puppy', 'bear', 'fox'].includes(sp)) nose = `<ellipse cx="60" cy="74" rx="5" ry="3.5" fill="#4a3040"/>`;
  if (sp === 'reindeer') nose = `<circle cx="60" cy="75" r="6" fill="#ff3b4f"/><circle cx="58" cy="73" r="2" fill="#fff" opacity=".7"/>`;
  if (sp === 'snowman') nose = `<path d="M58 72 L80 77 L58 79 Z" fill="#ff9a3c"/>`;
  if (sp === 'penguin') nose = `<path d="M54 74 L66 74 L60 81 Z" fill="#ffb347"/>`;
  if (sp === 'grumble') nose = `<ellipse cx="60" cy="74" rx="5" ry="3.5" fill="#3d5e2a"/>`;
  const whiskers = sp === 'kitten' ? `<path d="M22 74 L38 76 M22 82 L38 80 M98 74 L82 76 M98 82 L82 80" stroke="#c9a0b4" stroke-width="1.8" stroke-linecap="round"/>` : '';
  const brows = sp === 'grumble' ? `<path d="M34 54 L52 60 M86 54 L68 60" stroke="#3d5e2a" stroke-width="4" stroke-linecap="round"/>` : '';
  const blush = c.blush ? `<ellipse cx="36" cy="78" rx="7" ry="4.5" fill="${c.blush}" opacity=".75"/><ellipse cx="84" cy="78" rx="7" ry="4.5" fill="${c.blush}" opacity=".75"/>` : '';
  const sticker = c.sticker ? `<text x="88" y="92" font-size="12" text-anchor="middle">${c.sticker}</text>` : '';
  const horn = sp === 'unicorn' ? `<path d="M54 24 L60 -4 L66 24 Z" fill="#ffd166" stroke="#e5a93a" stroke-width="1.5"/>` : '';
  return muzzle + pattern(c.pattern, fur) + eyes(c.eyes, c.eyeColor, c.eyeshadow, sleeping) + brows + nose + whiskers + mouth(sleeping ? 'sleep' : expr, c.lipstick) + blush + sticker + horn;
}

export interface RenderOpts { pose?: Pose; mood?: string; }

/** Returns an `<svg>` string for a character. */
export function characterSVG(c: CharacterDef, opts: RenderOpts = {}): string {
  const pose = opts.pose ?? 'stand';
  const sleeping = pose === 'sleep';
  const expr = opts.mood ?? c.expression;
  const sp = speciesOf(c.species);
  const isHuman = sp.kind === 'human';
  const fur = c.skin;
  const inner = '#ffc6d9';
  const earKind = isHuman ? 'none' : (c.ears || sp.ears);
  const limb = isHuman || c.outfit !== 'none' ? fur : shade(fur, -0.04);
  const shoeCol = { maryjane: '#ff5c7a', sneakers: '#ffffff', boots: '#8a5a3b', slippers: '#ffd6e7' }[c.shoes] ?? '';
  const sitting = pose === 'sit' || pose === 'swim';
  const legs = sitting
    ? `<rect x="40" y="128" width="16" height="14" rx="7" fill="${limb}"/><rect x="64" y="128" width="16" height="14" rx="7" fill="${limb}"/>` +
      (shoeCol ? `<ellipse cx="48" cy="142" rx="10" ry="6" fill="${shoeCol}" stroke="#e7c3cf" stroke-width="1"/><ellipse cx="72" cy="142" rx="10" ry="6" fill="${shoeCol}" stroke="#e7c3cf" stroke-width="1"/>` : '')
    : `<rect x="45" y="130" width="12" height="30" rx="6" fill="${limb}"/><rect x="63" y="130" width="12" height="30" rx="6" fill="${limb}"/>` +
      (shoeCol ? `<ellipse cx="50" cy="162" rx="10" ry="6.5" fill="${shoeCol}" stroke="#e7c3cf" stroke-width="1"/><ellipse cx="70" cy="162" rx="10" ry="6.5" fill="${shoeCol}" stroke="#e7c3cf" stroke-width="1"/>` +
        (c.shoes === 'slippers' ? `<circle cx="46" cy="158" r="3" fill="#fff"/><circle cx="74" cy="158" r="3" fill="#fff"/>` : '') : '');
  const pack = c.backpack ? `<rect x="30" y="94" width="60" height="40" rx="12" fill="${c.backpack}" stroke="${shade(c.backpack, -0.15)}" stroke-width="2"/>` : '';
  const straps = c.backpack ? `<path d="M46 93 L44 120 M74 93 L76 120" stroke="${shade(c.backpack, -0.2)}" stroke-width="4" stroke-linecap="round"/>` : '';
  const arms = `<rect x="27" y="96" width="13" height="30" rx="6.5" fill="${c.outfit === 'none' || c.outfit === 'swim' ? limb : c.outfitColor}" transform="rotate(14 33 98)"/><circle cx="30" cy="126" r="6.5" fill="${limb}"/>
    <rect x="80" y="96" width="13" height="30" rx="6.5" fill="${c.outfit === 'none' || c.outfit === 'swim' ? limb : c.outfitColor}" transform="rotate(-14 87 98)"/><circle cx="90" cy="126" r="6.5" fill="${limb}"/>`;
  const collar = c.collar ? `<path d="M42 92 Q60 100 78 92" stroke="${c.collar}" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="60" cy="98" r="4" fill="#ffd166"/>` : '';
  const snowBody = c.species === 'snowman' ? `<circle cx="60" cy="128" r="34" fill="#fff" stroke="#e3ecf7" stroke-width="2"/><circle cx="60" cy="116" r="3" fill="#3b3b48"/><circle cx="60" cy="130" r="3" fill="#3b3b48"/>` : '';
  const headStroke = fur.toLowerCase() === '#ffffff' || fur.toLowerCase() === '#fff7f2' || fur.toLowerCase() === '#fff4fb' ? `stroke="#f1d9e2" stroke-width="2"` : '';
  const head = c.species === 'grumble'
    ? `<path d="M22 60 Q20 24 60 22 Q100 24 98 60 Q100 96 60 98 Q20 96 22 60 Z" fill="${fur}"/><path d="M22 70 L16 76 L24 80 M98 70 L104 76 L96 80" stroke="${fur}" stroke-width="5"/>`
    : c.species === 'cloudling'
    ? `<circle cx="60" cy="60" r="36" fill="${fur}" ${headStroke}/>`
    : c.species === 'mochi'
    ? `<ellipse cx="60" cy="64" rx="40" ry="34" fill="${fur}"/>`
    : `<circle cx="60" cy="60" r="38" fill="${fur}" ${headStroke}/>`;
  const mane = c.species === 'unicorn' && c.hair === 'none' ? hairFront('bob', c.hairColor, c.highlight) : '';
  const hairStyle = isHuman || c.species === 'unicorn' ? c.hair : 'none';
  const bow = c.bow ? bowShape(isHuman ? 84 : 86, isHuman ? 28 : 30, c.bow, 1) : '';
  const lift = sitting ? 'translate(0 8)' : '';
  const zzz = sleeping ? `<text x="96" y="22" font-size="16" fill="#9a8bd8" font-weight="700">z</text><text x="106" y="10" font-size="12" fill="#9a8bd8" font-weight="700">z</text>` : '';
  return `<svg viewBox="-6 -14 132 186" xmlns="http://www.w3.org/2000/svg" class="char-svg">
    <g transform="${lift}">
    ${wings(c.wings)}
    ${hairBack(hairStyle, c.hairColor)}
    ${pack}
    ${c.species === 'snowman' ? snowBody : legs + outfit(c, fur) + arms + straps}
    ${collar}
    ${ears(earKind, fur, inner)}
    ${head}
    ${face(c, fur, sleeping, expr)}
    ${hairFront(hairStyle, c.hairColor, c.highlight)}${mane}
    ${glasses(c.glasses)}
    ${hat(c.hat)}
    ${bow}
    </g>${zzz}
  </svg>`;
}
