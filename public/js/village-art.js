// Dessins du village de Noël : le décor et ses habitants.
import { h, avatar, pine, treeSvg } from './festive.js';

// Le décor est dessiné dans un repère de 1200 × 600, centré et recadré selon la taille de l'écran.
export const WORLD = { w: 1200, h: 600 };
// Bande de neige où se promènent les habitants (hauteur de leurs pieds dans ce repère).
export const BAND = { top: 486, bottom: 566 };

const rand = (min, max) => min + Math.random() * (max - min);
const LIGHT_COLORS = ['#ff4d5e', '#ffd34d', '#5cff9d', '#5cc8ff', '#ff86d9'];

// ---------- Petits éléments ----------

function along([x0, y0], [x1, y1], count) {
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count;
    return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
  });
}

function bulbs(points, offset = 0) {
  return points
    .map(([x, y], i) => {
      const color = LIGHT_COLORS[(i + offset) % LIGHT_COLORS.length];
      const delay = (((i + offset) * 0.37) % 1.8).toFixed(2);
      const cx = x.toFixed(1);
      const cy = y.toFixed(1);
      return `<g class="tw" style="--d:${delay}s"><circle cx="${cx}" cy="${cy}" r="6" fill="${color}" opacity=".3"/><circle cx="${cx}" cy="${cy}" r="2.6" fill="${color}"/></g>`;
    })
    .join('');
}

function smoke(x, y) {
  return ['', ' smoke--2', ' smoke--3']
    .map((extra) => `<circle class="smoke${extra}" cx="${x}" cy="${y}" r="5" fill="#e9eef7"/>`)
    .join('');
}

// Bourrelet de neige le long d'un toit à deux pans
function roofSnow(left, right, eave, cx, apex, thickness = 8) {
  return `<path d="M${left - 3} ${eave + 1} L${cx} ${apex - 5} L${right + 3} ${eave + 1} Q${right + 1} ${eave + 7} ${right - 4} ${eave + 3} L${cx} ${apex + thickness} L${left + 4} ${eave + 3} Q${left - 1} ${eave + 7} ${left - 3} ${eave + 1} Z" fill="#fff"/>`;
}

// Bord ondulé (stalactites de neige), tracé de droite à gauche
function drips(x0, x1, y, depth = 7, step = 20) {
  let d = '';
  let x = x1;
  let deep = true;
  while (x - step > x0) {
    d += ` Q${(x - step / 2).toFixed(1)} ${(y + (deep ? depth : depth * 0.35)).toFixed(1)} ${(x - step).toFixed(1)} ${y}`;
    x -= step;
    deep = !deep;
  }
  return `${d} L${x0} ${y}`;
}

function win(x, y, w, hgt, { frame = '#fffaf1', shutter = null, cross = true } = {}) {
  const sw = w * 0.42;
  return `<g>
    <ellipse cx="${x + w / 2}" cy="${y + hgt / 2}" rx="${w * 1.1}" ry="${hgt}" fill="url(#v-glow)" opacity=".55"/>
    ${shutter ? `<rect x="${x - sw - 3}" y="${y - 1}" width="${sw}" height="${hgt + 2}" rx="1.5" fill="${shutter}"/><rect x="${x + w + 3}" y="${y - 1}" width="${sw}" height="${hgt + 2}" rx="1.5" fill="${shutter}"/>` : ''}
    <rect x="${x - 2}" y="${y - 2}" width="${w + 4}" height="${hgt + 4}" rx="2.5" fill="${frame}"/>
    <rect x="${x}" y="${y}" width="${w}" height="${hgt}" rx="1.5" fill="url(#v-win)"/>
    ${cross ? `<path d="M${x + w / 2} ${y}V${y + hgt}M${x} ${y + hgt * 0.45}H${x + w}" stroke="${frame}" stroke-width="2"/>` : ''}
    <path d="M${x - 4} ${y + hgt + 3} q${(w + 8) / 2} -5 ${w + 8} 0 v2.5 h${-(w + 8)} z" fill="#fff"/>
  </g>`;
}

function door(cx, base, { w = 30, hgt = 50, color = '#6b2f22' } = {}) {
  const r = w / 2;
  return `<g>
    <path d="M${cx - r - 3} ${base} V${base - hgt + r} A${r + 3} ${r + 3} 0 0 1 ${cx + r + 3} ${base - hgt + r} V${base} Z" fill="#fffaf1"/>
    <path d="M${cx - r} ${base} V${base - hgt + r} A${r} ${r} 0 0 1 ${cx + r} ${base - hgt + r} V${base} Z" fill="${color}"/>
    <path d="M${cx} ${base - hgt + 2} V${base}" stroke="rgba(0,0,0,.25)" stroke-width="1.5"/>
    <circle cx="${cx + r - 5}" cy="${base - hgt / 2 + 4}" r="1.8" fill="#f5c451"/>
    <circle cx="${cx}" cy="${base - hgt + r + 3}" r="7.5" fill="none" stroke="#1f7a4a" stroke-width="4.5"/>
    <g fill="#d7263d"><path d="M${cx} ${base - hgt + r + 10} l-5 -3 v6 z M${cx} ${base - hgt + r + 10} l5 -3 v6 z"/></g>
  </g>`;
}

// ---------- Bâtiments ----------

function mountains() {
  const peaks = [
    [60, 300, 150], [215, 262, 170], [390, 292, 150], [565, 250, 185],
    [770, 274, 170], [945, 248, 180], [1125, 288, 160]
  ];
  return peaks
    .map(([cx, peak, half]) => {
      const base = 432;
      const capY = peak + (base - peak) * 0.3;
      const cap = half * 0.3;
      return `<path d="M${cx - half} ${base} L${cx} ${peak} L${cx + half} ${base} Z" fill="url(#v-mount)"/>
        <path d="M${cx} ${peak} L${cx + cap} ${capY} L${cx + cap * 0.5} ${capY - 7} L${cx + cap * 0.1} ${capY + 3} L${cx - cap * 0.4} ${capY - 6} L${cx - cap} ${capY} Z" fill="#e8eef9"/>`;
    })
    .join('');
}

function farHouse(x, base, w, hgt, roofH) {
  const top = base - hgt;
  return `<g>
    <rect x="${x}" y="${top}" width="${w}" height="${hgt}" fill="#4d6293"/>
    <path d="M${x - 4} ${top + 2} L${x + w / 2} ${top - roofH} L${x + w + 4} ${top + 2} Z" fill="#33466f"/>
    ${roofSnow(x - 4, x + w + 4, top + 2, x + w / 2, top - roofH, 5)}
    <rect x="${x + w * 0.22}" y="${top + hgt * 0.3}" width="${w * 0.2}" height="${hgt * 0.3}" fill="#ffd27a"/>
    <rect x="${x + w * 0.58}" y="${top + hgt * 0.3}" width="${w * 0.2}" height="${hgt * 0.3}" fill="#ffd27a" opacity=".75"/>
  </g>`;
}

function clockTower(cx, base) {
  const w = 44;
  const top = 300;
  const x = cx - w / 2;
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    const s = Math.sin(a);
    const c = -Math.cos(a);
    return `<path d="M${(s * 10.5).toFixed(2)} ${(c * 10.5).toFixed(2)} L${(s * 13).toFixed(2)} ${(c * 13).toFixed(2)}"/>`;
  }).join('');
  return `<g>
    <rect x="${x}" y="${top}" width="${w}" height="${base - top}" fill="#55689a"/>
    <path d="M${x} ${top + 52} h${w} M${x} ${top + 104} h${w}" stroke="#46598a" stroke-width="3"/>
    <path d="M${x - 7} ${top + 3} L${cx} ${top - 62} L${x + w + 7} ${top + 3} Z" fill="#2f3f6a"/>
    ${roofSnow(x - 7, x + w + 7, top + 3, cx, top - 62, 9)}
    <path d="M${cx} ${top - 64} V${top - 80}" stroke="#c9a24a" stroke-width="2.4"/>
    <circle cx="${cx}" cy="${top - 82}" r="3.6" fill="#f5c451"/>
    <g transform="translate(${cx} ${top + 26})">
      <circle r="16" fill="#fff8e1" stroke="#c9a24a" stroke-width="3"/>
      <g stroke="#8a6a2a" stroke-width="1.4" stroke-linecap="round">${ticks}</g>
      <line class="v-clock-hour" x1="0" y1="2" x2="0" y2="-7.5" stroke="#2b1c17" stroke-width="2.6" stroke-linecap="round"/>
      <line class="v-clock-minute" x1="0" y1="2" x2="0" y2="-11.5" stroke="#2b1c17" stroke-width="1.7" stroke-linecap="round"/>
      <circle r="1.9" fill="#2b1c17"/>
    </g>
    <path d="M${cx - 8} ${top + 86} v-11 a8 8 0 0 1 16 0 v11 z" fill="url(#v-win)"/>
  </g>`;
}

// Maison alsacienne à colombages, pignon sur rue
function timberHouse(x, base) {
  const w = 150;
  const wallTop = 336;
  const peak = 254;
  const floor = 402;
  const cx = x + w / 2;
  const beam = '#6b3a22';
  return `<g>
    <path d="M${x} ${base} V${wallTop} L${cx} ${peak + 12} L${x + w} ${wallTop} V${base} Z" fill="#f3e5c8"/>
    <rect x="${x}" y="${base - 12}" width="${w}" height="12" fill="#b9a58a"/>
    <g stroke="${beam}" stroke-width="4.5" stroke-linecap="square" fill="none">
      <path d="M${x + 2} ${floor} H${x + w - 2} M${x + 2} ${wallTop + 2} H${x + w - 2}"/>
      <path d="M${x + 3} ${wallTop} V${base - 12} M${x + w - 3} ${wallTop} V${base - 12} M${x + 52} ${wallTop} V${floor} M${x + 98} ${wallTop} V${floor}"/>
      <path d="M${x + 6} ${floor - 4} L${x + 18} ${floor - 18} M${x + 49} ${floor - 4} L${x + 37} ${floor - 18} M${x + 101} ${floor - 4} L${x + 113} ${floor - 18} M${x + w - 6} ${floor - 4} L${x + w - 18} ${floor - 18}"/>
      <path d="M${cx} ${wallTop} V${peak + 20} M${cx - 40} ${wallTop} L${cx - 14} ${peak + 44} M${cx + 40} ${wallTop} L${cx + 14} ${peak + 44}"/>
    </g>
    <path d="M${x - 12} ${wallTop + 8} L${cx} ${peak} L${x + w + 12} ${wallTop + 8} L${x + w + 4} ${wallTop + 12} L${cx} ${peak + 12} L${x - 4} ${wallTop + 12} Z" fill="#7a2e22"/>
    ${roofSnow(x - 12, x + w + 12, wallTop + 8, cx, peak, 9)}
    ${bulbs([...along([x - 2, wallTop + 15], [cx, peak + 16], 6), ...along([cx, peak + 16], [x + w + 2, wallTop + 15], 6)])}
    ${win(cx - 9, peak + 40, 18, 20)}
    ${win(x + 17, wallTop + 14, 20, 26, { shutter: '#2e7d5b' })}
    ${win(x + 65, wallTop + 14, 20, 26, { shutter: '#2e7d5b' })}
    ${win(x + 113, wallTop + 14, 20, 26, { shutter: '#2e7d5b' })}
    ${win(x + 16, floor + 16, 26, 30)}
    ${win(x + w - 42, floor + 16, 26, 30)}
    ${door(cx, base)}
  </g>`;
}

// Maison au toit vu de face, avec cheminée qui fume
function cottage({ x, w, base, wallTop, roofTop, wall, roof, lightsOffset = 0, sign = '', windows = true }) {
  const cx = x + w / 2;
  const chimney = x + w * 0.7;
  const boards = Array.from({ length: Math.floor(w / 14) }, (_, i) => `M${x + 7 + i * 14} ${wallTop} V${base}`).join(' ');
  return `<g>
    <rect x="${chimney}" y="${roofTop - 26}" width="16" height="40" fill="#8a4b36"/>
    <rect x="${chimney - 3}" y="${roofTop - 31}" width="22" height="6" fill="#6d3a2a"/>
    <path d="M${chimney - 4} ${roofTop - 30} q13 -9 24 0 z" fill="#fff"/>
    ${smoke(chimney + 8, roofTop - 38)}
    <rect x="${x}" y="${wallTop}" width="${w}" height="${base - wallTop}" fill="${wall}"/>
    <path d="${boards}" stroke="rgba(0,0,0,.08)" stroke-width="2"/>
    <rect x="${x}" y="${base - 10}" width="${w}" height="10" fill="rgba(0,0,0,.16)"/>
    <path d="M${x - 14} ${wallTop + 4} L${x + 12} ${roofTop} H${x + w - 12} L${x + w + 14} ${wallTop + 4} Z" fill="${roof}"/>
    <path d="M${x - 13} ${wallTop - 4} L${x + 10} ${roofTop - 5} H${x + w - 10} L${x + w + 13} ${wallTop - 4}${drips(x - 13, x + w + 13, wallTop - 4, 8, 19)} Z" fill="#fff"/>
    ${bulbs(along([x - 6, wallTop + 7], [x + w + 6, wallTop + 7], Math.round(w / 13)), lightsOffset)}
    ${sign}
    ${windows ? `${win(x + 16, wallTop + 52, 28, 30)}${win(x + w - 44, wallTop + 52, 28, 30)}` : ''}
    ${door(cx, base, { color: '#4a2518' })}
  </g>`;
}

function postOffice(x, base) {
  const w = 148;
  const wallTop = 350;
  const cx = x + w / 2;
  const sign = `<g>
    <rect x="${cx - 54}" y="${wallTop + 17}" width="108" height="22" rx="5" fill="#fff6dc" stroke="#7a4a2c" stroke-width="2"/>
    <text x="${cx}" y="${wallTop + 32.5}" text-anchor="middle" font-size="12" font-weight="700" fill="#7f1022" font-family="Fredoka, sans-serif">Poste du Père Noël</text>
  </g>`;
  return cottage({ x, w, base, wallTop, roofTop: 296, wall: '#3d6ea8', roof: '#2f3b55', lightsOffset: 2, sign });
}

function stall({ x, w, base, label, a, b, goods, lightsOffset = 0 }) {
  const cx = x + w / 2;
  const top = base - 78;
  const apex = top - 52;
  const stripes = Math.round(w / 12);
  const sw = w / stripes;
  let awning = '';
  for (let i = 0; i < stripes; i++) {
    const color = i % 2 ? b : a;
    awning += `<rect x="${(x + i * sw).toFixed(1)}" y="${top - 4}" width="${(sw + 0.6).toFixed(1)}" height="14" fill="${color}"/><circle cx="${(x + i * sw + sw / 2).toFixed(1)}" cy="${top + 10}" r="${(sw / 2).toFixed(1)}" fill="${color}"/>`;
  }
  return `<g>
    <rect x="${x + 4}" y="${top}" width="${w - 8}" height="${base - top - 30}" fill="url(#v-stall)"/>
    <rect x="${x}" y="${top}" width="7" height="${base - top}" fill="#7a4a2c"/>
    <rect x="${x + w - 7}" y="${top}" width="7" height="${base - top}" fill="#7a4a2c"/>
    ${goods}
    <rect x="${x}" y="${base - 34}" width="${w}" height="34" fill="url(#v-planks)"/>
    <rect x="${x - 4}" y="${base - 37}" width="${w + 8}" height="6" rx="2" fill="#5c3a22"/>
    <path d="M${x - 12} ${top - 2} L${cx} ${apex} L${x + w + 12} ${top - 2} Z" fill="#6d3a24"/>
    ${roofSnow(x - 12, x + w + 12, top - 2, cx, apex, 8)}
    ${awning}
    ${bulbs(along([x - 4, top + 1], [x + w + 4, top + 1], Math.round(w / 15)), lightsOffset)}
    <rect x="${cx - 38}" y="${top - 33}" width="76" height="21" rx="5" fill="#fff6dc" stroke="#7a4a2c" stroke-width="2"/>
    <text x="${cx}" y="${top - 18}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#7f1022" font-family="Fredoka, sans-serif">${label}</text>
  </g>`;
}

function mulledWine(cx, base) {
  const mug = (x) => `<rect x="${x - 5}" y="${base - 47}" width="10" height="10" rx="2" fill="#d7263d"/><path d="M${x + 5} ${base - 44} h3 a2.5 2.5 0 0 1 0 5 h-3" fill="none" stroke="#d7263d" stroke-width="2"/>`;
  return `<g>
    <path d="M${cx - 17} ${base - 37} q0 -18 17 -18 q17 0 17 18 z" fill="#b86b2a"/>
    <rect x="${cx - 19}" y="${base - 58}" width="38" height="5" rx="2.5" fill="#8a4b1d"/>
    ${smoke(cx - 4, base - 62)}
    ${mug(cx - 34)}${mug(cx + 34)}
  </g>`;
}

function gingerbread(x, y) {
  return `<g transform="translate(${x} ${y})">
    <path d="M0 -22 V-12" stroke="#f5e6c8" stroke-width="1"/>
    <circle cx="0" cy="-8" r="4.5" fill="#b8733a"/>
    <path d="M-3 -4 h6 l6 3 a2 2 0 0 1 -1 4 l-4 -1 l1 5 l3 6 a2 2 0 0 1 -4 1 l-4 -5 l-4 5 a2 2 0 0 1 -4 -1 l3 -6 l1 -5 l-4 1 a2 2 0 0 1 -1 -4 z" fill="#b8733a"/>
    <circle cx="-1.6" cy="-8.6" r=".8" fill="#fff"/><circle cx="1.6" cy="-8.6" r=".8" fill="#fff"/>
    <circle cx="0" cy="0" r=".9" fill="#fff"/><circle cx="0" cy="3.5" r=".9" fill="#fff"/>
  </g>`;
}

function gingerbreadGoods(cx, base) {
  const top = base - 78;
  const heart = (x) => `<path d="M${x} ${base - 39} l-5 -5 a3 3 0 0 1 5 -4 a3 3 0 0 1 5 4 z" fill="#d7263d"/>`;
  return `<g>
    ${gingerbread(cx - 30, top + 34)}${gingerbread(cx, top + 30)}${gingerbread(cx + 30, top + 34)}
    ${heart(cx - 16)}${heart(cx + 2)}${heart(cx + 20)}
  </g>`;
}

function lamp(x, base) {
  return `<g>
    <circle cx="${x}" cy="${base - 100}" r="46" fill="url(#v-glow)" class="lamp-glow"/>
    <rect x="${x - 2.5}" y="${base - 94}" width="5" height="94" fill="#26324a"/>
    <path d="M${x - 8} ${base} h16 l-3 -8 h-10 z" fill="#26324a"/>
    <path d="M${x - 10} ${base - 110} h20 l-4 16 h-12 z" fill="#26324a"/>
    <rect x="${x - 6.5}" y="${base - 109}" width="13" height="13" rx="1.5" fill="#ffe7a0"/>
    <path d="M${x - 13} ${base - 110} q13 -12 26 0 z" fill="#26324a"/>
    <path d="M${x - 14} ${base - 111} q14 -14 28 0 q-14 -7 -28 0 z" fill="#fff"/>
    <path d="M${x - 2} ${base - 64} l-10 -7 l1 10 z M${x + 2} ${base - 64} l10 -7 l-1 10 z" fill="#d7263d"/>
    <circle cx="${x}" cy="${base - 64}" r="3" fill="#b31b30"/>
  </g>`;
}

function signpost(x, base) {
  return `<g>
    <rect x="${x - 3}" y="${base - 74}" width="6" height="74" fill="#6d4128"/>
    <path d="M${x - 4} ${base - 70} h50 l9 9 l-9 9 h-50 z" fill="#b07d46" stroke="#6d4128" stroke-width="2"/>
    <text x="${x + 23}" y="${base - 57.5}" text-anchor="middle" font-size="10" font-weight="700" fill="#3b2416" font-family="Fredoka, sans-serif">Pôle Nord</text>
    <path d="M${x + 4} ${base - 46} h-50 l-9 9 l9 9 h50 z" fill="#b07d46" stroke="#6d4128" stroke-width="2"/>
    <text x="${x - 23}" y="${base - 33.5}" text-anchor="middle" font-size="10" font-weight="700" fill="#3b2416" font-family="Fredoka, sans-serif">Copinous</text>
    <path d="M${x - 7} ${base - 73} q7 -7 14 0 z M${x + 2} ${base - 71} q22 -6 44 0 z" fill="#fff"/>
  </g>`;
}

function mailbox(x, base) {
  return `<g>
    <rect x="${x - 2.5}" y="${base - 40}" width="5" height="40" fill="#26324a"/>
    <path d="M${x - 14} ${base - 40} v-18 a14 12 0 0 1 28 0 v18 z" fill="#d7263d"/>
    <rect x="${x - 7}" y="${base - 52}" width="14" height="2.6" rx="1" fill="#7f1022"/>
    <rect x="${x - 5}" y="${base - 60}" width="11" height="8" fill="#fffaf1" transform="rotate(-14 ${x} ${base - 56})"/>
    <path d="M${x - 15} ${base - 58} a15 13 0 0 1 30 0 q-15 -6 -30 0 z" fill="#fff"/>
    <path d="M${x - 6} ${base - 32} h12" stroke="#f5c451" stroke-width="2"/>
  </g>`;
}

function snowman(x, base) {
  return `<g transform="translate(${x} ${base})">
    <ellipse cx="0" cy="0" rx="26" ry="5" fill="#cddcee"/>
    <circle cx="0" cy="-18" r="19" fill="#fff" stroke="#dbe6f3" stroke-width="1.5"/>
    <circle cx="0" cy="-46" r="14" fill="#fff" stroke="#dbe6f3" stroke-width="1.5"/>
    <circle cx="0" cy="-68" r="10.5" fill="#fff" stroke="#dbe6f3" stroke-width="1.5"/>
    <path d="M-13 -50 L-34 -64 M-28 -60 l-4 -7 M13 -50 L33 -66 M27 -61 l2 -8" stroke="#6b4226" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M-12 -58 Q0 -52 12 -58 L12 -53 Q0 -47 -12 -53 Z" fill="#1f8a55"/>
    <path d="M5 -54 l5 14 l-6 0 l-3 -13 z" fill="#1f8a55"/>
    <circle cx="-3.8" cy="-70" r="1.5" fill="#2b2b2b"/><circle cx="3.8" cy="-70" r="1.5" fill="#2b2b2b"/>
    <path d="M0 -67 l10 2.4 l-10 1.6 z" fill="#f08a24"/>
    <circle cx="0" cy="-44" r="1.7" fill="#2b2b2b"/><circle cx="0" cy="-37" r="1.7" fill="#2b2b2b"/><circle cx="0" cy="-22" r="1.9" fill="#2b2b2b"/>
    <rect x="-12" y="-80" width="24" height="4" rx="1" fill="#1f2937"/>
    <rect x="-7.5" y="-95" width="15" height="16" rx="1.5" fill="#1f2937"/>
    <rect x="-7.5" y="-84" width="15" height="3.5" fill="#d7263d"/>
  </g>`;
}

function footprints() {
  // Traces de pas qui arrivent de l'entrée du village jusqu'au sapin
  const start = [-10, 552];
  const control = [260, 572];
  const end = [540, 496];
  let marks = '';
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const x = (1 - t) ** 2 * start[0] + 2 * (1 - t) * t * control[0] + t * t * end[0];
    const y = (1 - t) ** 2 * start[1] + 2 * (1 - t) * t * control[1] + t * t * end[1];
    const side = i % 2 ? 4 : -4;
    marks += `<ellipse cx="${x.toFixed(1)}" cy="${(y + side).toFixed(1)}" rx="3.4" ry="1.9" fill="#d3dfef"/>`;
  }
  return marks;
}

function stars() {
  let out = '';
  for (let i = 0; i < 60; i++) {
    const x = rand(0, 1200).toFixed(0);
    const y = rand(8, 250).toFixed(0);
    const r = rand(0.7, 1.9).toFixed(1);
    const twinkle = Math.random() < 0.45;
    out += `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${rand(0.45, 0.95).toFixed(2)}"${twinkle ? ` class="tw" style="--d:${rand(0, 3).toFixed(2)}s"` : ''}/>`;
  }
  return out;
}

// ---------- Décor complet ----------

export function villageBackground() {
  const base = 470;
  const farPines = [
    [22, 414, 34], [58, 410, 26], [250, 402, 30], [284, 405, 22], [318, 400, 28],
    [880, 398, 26], [912, 402, 34], [1150, 404, 30], [1186, 410, 24]
  ]
    .map(([x, y, s]) => pine(x, y, s, '#33627a', '#e2ebf7'))
    .join('');

  return `<svg viewBox="0 0 1200 600" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="v-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#081634"/><stop offset=".55" stop-color="#16305f"/><stop offset="1" stop-color="#34528a"/>
      </linearGradient>
      <radialGradient id="v-town-glow" cx=".5" cy=".8" r=".6">
        <stop offset="0" stop-color="#ffc977" stop-opacity=".38"/><stop offset="1" stop-color="#ffc977" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="v-aurora" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#5cffc8" stop-opacity="0"/><stop offset=".3" stop-color="#5cffc8" stop-opacity=".2"/>
        <stop offset=".62" stop-color="#7aa8ff" stop-opacity=".16"/><stop offset="1" stop-color="#b07aff" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="v-mount" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ea6d4"/><stop offset="1" stop-color="#5a73a6"/></linearGradient>
      <linearGradient id="v-hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d3e0f3"/><stop offset="1" stop-color="#a8bde0"/></linearGradient>
      <linearGradient id="v-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfe9f7"/><stop offset=".3" stop-color="#f1f6fd"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
      <radialGradient id="v-glow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".8"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
      <radialGradient id="v-moon" cx=".4" cy=".4" r=".7"><stop offset="0" stop-color="#fffdf0"/><stop offset=".7" stop-color="#f6e7b0"/><stop offset="1" stop-color="#e9d18a"/></radialGradient>
      <radialGradient id="v-moon-glow"><stop offset="0" stop-color="#fff2c8" stop-opacity=".45"/><stop offset="1" stop-color="#fff2c8" stop-opacity="0"/></radialGradient>
      <linearGradient id="v-win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2bd"/><stop offset="1" stop-color="#ffbf47"/></linearGradient>
      <linearGradient id="v-stall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcf73"/><stop offset="1" stop-color="#d9772f"/></linearGradient>
      <pattern id="v-planks" width="12" height="11" patternUnits="userSpaceOnUse"><rect width="12" height="11" fill="#8f5d3d"/><path d="M0 .7h12" stroke="#6e4329" stroke-width="1.4"/></pattern>
    </defs>

    <rect width="1200" height="600" fill="url(#v-sky)"/>
    ${stars()}
    <circle cx="796" cy="96" r="70" fill="url(#v-moon-glow)"/>
    <circle cx="796" cy="96" r="30" fill="url(#v-moon)"/>
    <circle cx="786" cy="88" r="5" fill="#d9c58c" opacity=".55"/><circle cx="806" cy="106" r="7" fill="#d9c58c" opacity=".45"/><circle cx="805" cy="84" r="3" fill="#d9c58c" opacity=".4"/>
    <path class="v-aurora" d="M-20 150 C200 90 380 170 600 120 S1000 60 1220 130 L1220 196 C1000 126 800 206 600 180 S200 156 -20 214 Z" fill="url(#v-aurora)"/>
    <rect width="1200" height="600" fill="url(#v-town-glow)"/>

    ${mountains()}
    <path d="M0 418 C140 382 280 404 420 396 S700 372 860 390 S1080 380 1200 392 L1200 480 L0 480 Z" fill="url(#v-hill)"/>
    ${farPines}
    ${farHouse(40, 436, 46, 34, 22)}${farHouse(118, 430, 40, 30, 20)}${farHouse(1046, 432, 44, 32, 22)}${farHouse(1126, 436, 48, 36, 24)}

    <rect x="0" y="452" width="1200" height="148" fill="url(#v-ground)"/>

    ${clockTower(515, base)}
    ${cottage({ x: 18, w: 128, base, wallTop: 360, roofTop: 312, wall: '#8a5a3b', roof: '#4a2f22', lightsOffset: 1 })}
    ${stall({ x: 168, w: 126, base, label: 'Vin chaud', a: '#d7263d', b: '#fff6ea', goods: mulledWine(231, base), lightsOffset: 3 })}
    ${timberHouse(328, base)}
    ${signpost(312, base + 4)}
    ${lamp(498, base + 2)}
    ${treeSvg(`class="village-tree" x="470" y="181" width="260" height="309" aria-hidden="true"`)}
    ${lamp(704, base + 2)}
    ${postOffice(720, base)}
    ${mailbox(882, base + 2)}
    ${stall({ x: 900, w: 126, base, label: "Pain d'épices", a: '#1f8a55', b: '#fff6ea', goods: gingerbreadGoods(963, base), lightsOffset: 1 })}
    ${snowman(1034, base + 4)}
    ${cottage({ x: 1050, w: 136, base, wallTop: 356, roofTop: 306, wall: '#b8322f', roof: '#3a2a2a', lightsOffset: 4 })}

    <path d="M0 466 Q30 458 60 466 T120 465 T180 467 T240 464 T300 467 T360 465 T420 467 T480 464 T540 467 T600 465 T660 467 T720 464 T780 467 T840 465 T900 467 T960 464 T1020 467 T1080 465 T1140 467 T1200 464 L1200 478 L0 478 Z" fill="#fbfdff"/>
    ${footprints()}
  </svg>`;
}

// Sapins enneigés au premier plan, dans les coins de la scène
export function cornerSvg() {
  return `<svg viewBox="0 0 150 160" aria-hidden="true" focusable="false">
    <path d="M0 160 V126 Q36 110 76 120 Q118 130 150 160 Z" fill="#ffffff"/>
    ${pine(40, 152, 124, '#145c3c')}
    ${pine(98, 160, 76, '#1b6b47')}
  </svg>`;
}

export function snowbankSvg() {
  return `<svg class="village__snowbank" viewBox="0 0 1200 24" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path d="M0 24 V12 Q50 2 100 10 T200 9 T300 12 T400 8 T500 11 T600 8 T700 12 T800 9 T900 11 T1000 8 T1100 11 T1200 9 V24 Z" fill="#fff"/>
  </svg>`;
}

// L'horloge du village donne l'heure (de l'appareil)
export function updateClock(root = document) {
  const now = new Date();
  const minutes = now.getMinutes();
  root.querySelector('.v-clock-hour')?.setAttribute('transform', `rotate(${(now.getHours() % 12) * 30 + minutes * 0.5})`);
  root.querySelector('.v-clock-minute')?.setAttribute('transform', `rotate(${minutes * 6})`);
}

// ---------- Habitants ----------

const OUTFITS = [
  { type: 'santa', coat: '#d7263d', dark: '#a3172b', trim: '#ffffff', pants: '#2d2a3e', boot: '#2b1d16', mitten: '#1f2937', scarf: '#ffffff', hat: 'santa', hatColor: '#d7263d', hatTrim: '#ffffff' },
  { type: 'elf', coat: '#1f8a55', dark: '#146140', trim: '#f5c451', pants: '#d7263d', boot: '#7a2e22', mitten: '#d7263d', scarf: '#d7263d', hat: 'elf', hatColor: '#1f8a55', hatTrim: '#d7263d' },
  { type: 'sweater', coat: '#2b6cb0', dark: '#1d4f86', trim: '#ffffff', pants: '#3b3355', boot: '#4a2a1a', mitten: '#f5c451', scarf: '#f5c451', hat: 'beanie', hatColor: '#d7263d', hatTrim: '#ffffff' },
  { type: 'puffy', coat: '#f0b93a', dark: '#c98f12', trim: '#ffffff', pants: '#2d2a3e', boot: '#3b2416', mitten: '#2b6cb0', scarf: '#2b6cb0', hat: 'antlers', hatColor: '#8b5a2b', hatTrim: '#5c3a1a' },
  { type: 'sweater', coat: '#9b1c31', dark: '#6e1222', trim: '#ffffff', pants: '#2d2a3e', boot: '#2b1d16', mitten: '#1f8a55', scarf: '#1f8a55', hat: 'beanie', hatColor: '#1f8a55', hatTrim: '#ffffff' },
  { type: 'puffy', coat: '#0f766e', dark: '#0a524d', trim: '#ffffff', pants: '#3b3355', boot: '#4a2a1a', mitten: '#d7263d', scarf: '#d7263d', hat: 'santa', hatColor: '#d7263d', hatTrim: '#ffffff' },
  { type: 'sweater', coat: '#6b46c1', dark: '#4c2f96', trim: '#f5c451', pants: '#2d2a3e', boot: '#2b1d16', mitten: '#f5c451', scarf: '#f5c451', hat: 'beanie', hatColor: '#f5c451', hatTrim: '#ffffff' },
  { type: 'santa', coat: '#1f8a55', dark: '#146140', trim: '#ffffff', pants: '#2d2a3e', boot: '#2b1d16', mitten: '#d7263d', scarf: '#ffffff', hat: 'santa', hatColor: '#1f8a55', hatTrim: '#ffffff' }
];

function bodySvg(o) {
  const stripes = (x) => (o.type === 'elf' ? `<path d="M${x} 58h9M${x} 64h9M${x} 70h9" stroke="#fff" stroke-width="2.4"/>` : '');
  const cuff = (x) => (o.type === 'santa' ? `<rect x="${x}" y="69" width="13" height="4.5" rx="2.2" fill="#fff"/>` : '');
  const hem = 'M16 57 Q40 64 64 57 L65 62 Q40 69 15 62 Z';
  const details = {
    santa: `<path d="M38 22h4v37h-4z" fill="#fff"/>
      <path d="M16 56 Q40 63 64 56 L65 63 Q40 71 15 63 Z" fill="#fff"/>
      <rect x="18" y="42" width="44" height="6" fill="#1f1a24"/>
      <rect x="35.5" y="40.5" width="9" height="9" rx="1.5" fill="none" stroke="#f5c451" stroke-width="2.2"/>`,
    elf: `<path d="M16 56 Q40 63 64 56 L64 60 l-4 6 l-4 -5 l-4 6 l-4 -5 l-4 6 l-4 -5 l-4 6 l-4 -5 l-4 6 l-4 -5 l-4 6 l-4 -5 l-4 6 L16 60 Z" style="fill:var(--trim)"/>
      <rect x="18" y="42" width="44" height="5" fill="#5c3a1a"/>
      <rect x="36" y="40.5" width="8" height="8" rx="1.5" fill="none" stroke="#f5c451" stroke-width="2"/>`,
    sweater: `<path d="M20 35 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4" fill="none" style="stroke:var(--trim)" stroke-width="2.4" stroke-linejoin="round"/>
      <g style="fill:var(--trim)"><circle cx="25" cy="47" r="1.8"/><circle cx="33" cy="49" r="1.8"/><circle cx="40" cy="46.5" r="1.8"/><circle cx="47" cy="49" r="1.8"/><circle cx="55" cy="47" r="1.8"/></g>
      <path d="${hem}" style="fill:var(--dark)"/>`,
    puffy: `<g fill="none" style="stroke:var(--dark)" stroke-width="1.8" stroke-linecap="round"><path d="M21 35 Q40 40 59 35"/><path d="M19 46 Q40 51 61 46"/></g>
      <path d="M40 25 V60" style="stroke:var(--dark)" stroke-width="1.6"/>
      <path d="${hem}" style="fill:var(--dark)"/>`
  };
  return `<svg viewBox="0 0 80 84" aria-hidden="true" focusable="false">
    <g class="v-leg v-leg--a"><rect x="30" y="50" width="9" height="26" rx="4" style="fill:var(--pants)"/>${stripes(30)}<rect x="26.5" y="72" width="14" height="10" rx="5" style="fill:var(--boot)"/>${cuff(27)}</g>
    <g class="v-leg v-leg--b"><rect x="41" y="50" width="9" height="26" rx="4" style="fill:var(--pants)"/>${stripes(41)}<rect x="39.5" y="72" width="14" height="10" rx="5" style="fill:var(--boot)"/>${cuff(40)}</g>
    <g class="v-arm v-arm--a"><path d="M25 25 Q15 29 13.5 47 a5 5 0 0 0 9.6 1.2 Q24 37 29 31 Z" style="fill:var(--dark)"/><circle cx="18" cy="50" r="5.6" style="fill:var(--mitten)"/></g>
    <g class="v-arm v-arm--b"><path d="M55 25 Q65 29 66.5 47 a5 5 0 0 1 -9.6 1.2 Q56 37 51 31 Z" style="fill:var(--dark)"/><circle cx="62" cy="50" r="5.6" style="fill:var(--mitten)"/></g>
    <path d="M28 20 Q40 16 52 20 Q57 22 58.5 28 L64.5 58 Q40 66 15.5 58 L21.5 28 Q23 22 28 20 Z" style="fill:var(--coat)"/>
    ${details[o.type]}
    <path d="M26 18.5 Q40 26 54 18.5 L55 25.5 Q40 33 25 25.5 Z" style="fill:var(--scarf)"/>
    ${o.type === 'santa' ? '' : '<path d="M45 27 l8.5 -1.5 l2.5 15 l-8.2 1.6 z" style="fill:var(--scarf)"/>'}
  </svg>`;
}

function hatSvg(o) {
  const hats = {
    santa: `<path d="M12 44 C13 24 26 8 44 7 C58 6 68 15 71 28 L64 31 C60 23 54 20 49 22 C56 30 62 37 66 44 Z" style="fill:var(--hat)"/>
      <path d="M38 10 C46 7 54 8 60 12" stroke="rgba(255,255,255,.25)" stroke-width="3" fill="none" stroke-linecap="round"/>
      <circle cx="69" cy="31" r="7" style="fill:var(--hat-trim)"/>
      <rect x="7" y="38" width="66" height="14" rx="7" style="fill:var(--hat-trim)"/>`,
    elf: `<path d="M15 44 L35 7 Q41 -1 51 3 Q60 7 62 15 Q55 11 50 15 L65 44 Z" style="fill:var(--hat)"/>
      <circle cx="62.5" cy="17" r="4.6" fill="#f5c451"/>
      <path d="M8 39 h64 v8 l-5.33 5 l-5.33 -5 l-5.33 5 l-5.33 -5 l-5.33 5 l-5.33 -5 l-5.33 5 l-5.33 -5 l-5.33 5 l-5.33 -5 l-5.33 5 l-5.33 -5 z" style="fill:var(--hat-trim)"/>`,
    beanie: `<path d="M10 46 C10 16 70 16 70 46 Z" style="fill:var(--hat)"/>
      <path d="M24 23 Q26 34 24 44 M40 18 V44 M56 23 Q54 34 56 44" stroke="rgba(0,0,0,.12)" stroke-width="2" fill="none"/>
      <rect x="7" y="38" width="66" height="13" rx="6" style="fill:var(--hat-trim)"/>
      <path d="M14 40 v9 M21 40 v9 M28 40 v9 M35 40 v9 M42 40 v9 M49 40 v9 M56 40 v9 M63 40 v9" stroke="rgba(0,0,0,.1)" stroke-width="2"/>
      <circle cx="40" cy="15" r="9" style="fill:var(--hat-trim)"/>`,
    antlers: `<g fill="none" style="stroke:var(--hat)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M24 44 Q18 28 22 12 M21 30 Q12 28 8 18 M21 20 Q26 14 30 8"/>
        <path d="M56 44 Q62 28 58 12 M59 30 Q68 28 72 18 M59 20 Q54 14 50 8"/>
      </g>
      <path d="M12 50 Q40 30 68 50" fill="none" style="stroke:var(--hat-trim)" stroke-width="5" stroke-linecap="round"/>
      <ellipse cx="13" cy="45" rx="8" ry="4.5" fill="#a0693a" transform="rotate(-25 13 45)"/>
      <ellipse cx="67" cy="45" rx="8" ry="4.5" fill="#a0693a" transform="rotate(25 67 45)"/>`
  };
  return `<svg viewBox="0 0 80 56" aria-hidden="true" focusable="false">${hats[o.hat]}</svg>`;
}

// Un habitant : un petit corps en tenue de Noël, avec la photo de la personne en guise de tête.
export function createFigure(person, index, { me = false, tag = 'button' } = {}) {
  const outfit = OUTFITS[Math.max(0, index) % OUTFITS.length];
  const vars = {
    coat: outfit.coat,
    dark: outfit.dark,
    trim: outfit.trim,
    pants: outfit.pants,
    boot: outfit.boot,
    mitten: outfit.mitten,
    scarf: outfit.scarf,
    hat: outfit.hatColor,
    'hat-trim': outfit.hatTrim
  };
  const attrs = {
    class: `villager${me ? ' is-me' : ''}`,
    style: Object.entries(vars)
      .map(([key, value]) => `--${key}:${value}`)
      .join(';')
  };
  if (tag === 'button') {
    attrs.type = 'button';
    attrs['aria-label'] = me ? `${person.name} (c'est toi)` : person.name;
  } else {
    attrs['aria-hidden'] = 'true';
  }
  return h(
    tag,
    attrs,
    h('span', { class: 'villager__shadow' }),
    me ? h('span', { class: 'villager__halo' }) : null,
    h(
      'span',
      { class: 'villager__bob' },
      h('span', { class: 'villager__body', html: bodySvg(outfit) }),
      avatar(person, 68, 'villager__head'),
      h('span', { class: 'villager__hat', html: hatSvg(outfit) })
    )
  );
}
