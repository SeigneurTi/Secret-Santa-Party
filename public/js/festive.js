// Décor de Noël commun à toutes les pages + petits utilitaires d'interface.

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SNOW_KEY = 'pns_snow';

// ---------- Création d'éléments ----------

// h('div', { class: 'x', onclick: fn, text: '...' }, enfant1, enfant2...)
export function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'html') node.innerHTML = value; // uniquement pour nos SVG statiques
    else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2), value);
    } else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

// Remplace le contenu d'un élément en ignorant les valeurs vides (null, false).
export function fill(node, ...children) {
  node.replaceChildren(...children.flat().filter((child) => child != null && child !== false));
}

const rand = (min, max) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// ---------- Personnes ----------

const AVATAR_COLORS = ['#c8213a', '#1f8a55', '#d99a1e', '#2b6cb0', '#a23b8f', '#c05621', '#0f766e'];

export function initialsOf(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function colorFor(name = '') {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

// Rond avec la photo, ou les initiales si pas de photo (ou photo introuvable).
export function avatar(person, size = 64, extraClass = '') {
  const node = h('span', {
    class: `avatar ${extraClass}`.trim(),
    style: `--size:${size}px;--avatar-bg:${colorFor(person.name)}`,
    'aria-hidden': 'true'
  });
  const showInitials = () => {
    node.replaceChildren(initialsOf(person.name));
    node.classList.add('avatar--initials');
  };
  if (person.photoUrl) {
    const img = h('img', { src: person.photoUrl, alt: '', decoding: 'async' });
    img.addEventListener('error', showInitials, { once: true });
    node.append(img);
  } else {
    showInitials();
  }
  return node;
}

export function formatBudget(budget) {
  if (budget == null) return null;
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: Number.isInteger(budget) ? 0 : 2
  }).format(budget);
}

// ---------- Appels au serveur ----------

export async function api(path, { method = 'GET', body, form } = {}) {
  const options = { method, headers: {} };
  if (form) {
    options.body = form;
  } else if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(path, options);
  } catch {
    throw new Error('Connexion impossible : vérifie ta connexion internet.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Une erreur est survenue, réessaie.');
    err.status = res.status;
    throw err;
  }
  return data;
}

// ---------- Notifications et confirmations ----------

let toastStack;

export function toast(message, { type = 'info', icon } = {}) {
  if (!toastStack) {
    toastStack = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    document.body.append(toastStack);
  }
  const icons = { info: '🔔', success: '🎁', error: '⚠️' };
  const node = h(
    'div',
    { class: `toast toast--${type}` },
    h('span', { class: 'toast__icon', 'aria-hidden': 'true' }, icon || icons[type]),
    h('span', {}, message)
  );
  toastStack.append(node);
  setTimeout(() => {
    node.classList.add('is-leaving');
    setTimeout(() => node.remove(), 400);
  }, type === 'error' ? 5500 : 3200);
}

export function confirmDialog({
  title,
  message,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  tone = 'primary',
  icon = '🎅'
}) {
  return new Promise((resolve) => {
    const close = (result) => {
      dialog.close();
      dialog.remove();
      resolve(result);
    };
    const dialog = h(
      'dialog',
      { class: 'dialog' },
      h(
        'div',
        { class: 'dialog__body' },
        h('div', { class: 'dialog__icon', 'aria-hidden': 'true' }, icon),
        h('h2', { class: 'dialog__title' }, title),
        message ? h('p', { class: 'dialog__message' }, message) : null,
        h(
          'div',
          { class: 'dialog__actions' },
          h('button', { class: 'btn btn-secondary', type: 'button', onclick: () => close(false) }, cancelLabel),
          h('button', { class: `btn btn-${tone}`, type: 'button', onclick: () => close(true) }, confirmLabel)
        )
      )
    );
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      close(false);
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) close(false);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

export async function copyText(text, message = 'Lien copié !') {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = h('textarea', { style: 'position:fixed;opacity:0' }, text);
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
  toast(message, { type: 'success', icon: '📋' });
}

// ---------- Compte à rebours ----------

export function timeUntilChristmas(now = new Date()) {
  const isChristmas = now.getMonth() === 11 && now.getDate() === 25;
  const year = now.getMonth() === 11 && now.getDate() > 25 ? now.getFullYear() + 1 : now.getFullYear();
  const ms = Math.max(0, new Date(year, 11, 25) - now);
  return {
    isChristmas,
    days: Math.floor(ms / 86_400_000),
    hours: Math.floor(ms / 3_600_000) % 24,
    minutes: Math.floor(ms / 60_000) % 60,
    seconds: Math.floor(ms / 1000) % 60
  };
}

export function christmasLabel() {
  const t = timeUntilChristmas();
  if (t.isChristmas) return 'Joyeux Noël !';
  if (t.days === 0) return "C'est ce soir !";
  return `Noël dans ${t.days + 1} jour${t.days + 1 > 1 ? 's' : ''}`;
}

// ---------- Confettis ----------

function starPath(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? r : r * 0.45;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  ctx.closePath();
}

export function confetti({ x = window.innerWidth / 2, y = window.innerHeight / 2, count = 160 } = {}) {
  if (reduceMotion) return;
  const canvas = h('canvas', { class: 'confetti', 'aria-hidden': 'true' });
  document.body.append(canvas);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const hgt = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = hgt * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const colors = ['#e8354b', '#f5c451', '#2fb36d', '#ffffff', '#5cc8ff', '#ff86d9'];
  const parts = Array.from({ length: count }, () => {
    const angle = -Math.PI / 2 + rand(-1.25, 1.25);
    const speed = rand(7, 17);
    return {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: rand(5, 11),
      color: pick(colors),
      rot: rand(0, Math.PI * 2),
      vr: rand(-0.25, 0.25),
      shape: pick(['rect', 'rect', 'circle', 'star']),
      wobble: rand(0, Math.PI * 2)
    };
  });

  let last = performance.now();
  let elapsed = 0;
  function frame(now) {
    const dt = Math.min(48, now - last) / 16.67;
    last = now;
    elapsed += dt;
    ctx.clearRect(0, 0, w, hgt);
    for (const p of parts) {
      p.vy += 0.32 * dt;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.wobble += 0.15 * dt;
      p.x += (p.vx + Math.sin(p.wobble) * 0.8) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, 1 - elapsed / 170);
      ctx.fillStyle = p.color;
      if (p.shape === 'rect') ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      else if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        starPath(ctx, p.size / 1.6);
        ctx.fill();
      }
      ctx.restore();
    }
    if (elapsed < 170) requestAnimationFrame(frame);
    else canvas.remove();
  }
  requestAnimationFrame(frame);
}

// ---------- Dessins SVG ----------

function baubleSvg(index, colors, pattern) {
  const [light, base, dark] = colors;
  const id = `bauble-${index}`;
  const patterns = {
    zigzag: `<path d="M4 50 l6.5 -7 l6.5 7 l6.5 -7 l6.5 7 l6.5 -7 l6.5 7 l6.5 -7 l6.5 7" stroke="rgba(255,255,255,.75)" stroke-width="2.6" fill="none" stroke-linejoin="round"/>`,
    dots: `<g fill="rgba(255,255,255,.8)"><circle cx="14" cy="48" r="2.6"/><circle cx="24" cy="52" r="2.6"/><circle cx="34" cy="53" r="2.6"/><circle cx="44" cy="51" r="2.6"/><circle cx="52" cy="47" r="2"/><circle cx="8" cy="45" r="2"/></g>`,
    stripes: `<g fill="none" stroke="rgba(255,255,255,.7)" stroke-width="2.2"><path d="M6 42 Q30 50 54 42"/><path d="M5 56 Q30 64 55 56"/></g>`,
    star: `<path d="M30 39 l3.2 6.6 7.2 1 -5.2 5 1.3 7.2 -6.5 -3.4 -6.5 3.4 1.3 -7.2 -5.2 -5 7.2 -1z" fill="rgba(255,255,255,.85)"/>`
  };
  return `<svg viewBox="0 0 60 80" width="60" height="80" aria-hidden="true">
    <defs>
      <radialGradient id="${id}" cx="35%" cy="32%" r="75%">
        <stop offset="0" stop-color="${light}"/><stop offset=".55" stop-color="${base}"/><stop offset="1" stop-color="${dark}"/>
      </radialGradient>
      <linearGradient id="${id}-cap" x1="0" x2="1"><stop offset="0" stop-color="#b8892a"/><stop offset=".5" stop-color="#ffe39a"/><stop offset="1" stop-color="#a87414"/></linearGradient>
      <clipPath id="${id}-clip"><circle cx="30" cy="51" r="26"/></clipPath>
    </defs>
    <circle cx="30" cy="6" r="4.5" fill="none" stroke="#e7c76a" stroke-width="2"/>
    <rect x="22" y="10" width="16" height="11" rx="2.5" fill="url(#${id}-cap)"/>
    <circle cx="30" cy="51" r="26" fill="url(#${id})"/>
    <g clip-path="url(#${id}-clip)">${patterns[pattern]}</g>
    <ellipse cx="20" cy="40" rx="5" ry="9" fill="#fff" opacity=".35" transform="rotate(35 20 40)"/>
  </svg>`;
}

const SLEIGH_SVG = `<svg viewBox="0 0 300 90" width="300" height="90" aria-hidden="true">
  <g fill="none" stroke="#fff3d6" stroke-width="2" stroke-linecap="round" opacity=".9">
    <path d="M78 52 L150 44 L232 34"/>
    <path d="M78 54 L150 47 L232 37"/>
  </g>
  <g fill="#fff3d6">
    <path d="M14 62 Q8 42 18 30 L26 31 Q28 46 44 48 L80 48 Q90 48 92 40 Q99 44 95 54 Q90 63 78 63 L24 63 Q16 63 14 62 Z"/>
    <path d="M20 32 Q16 16 28 12 Q40 10 37 31 Z"/>
    <circle cx="48" cy="38" r="10"/>
    <circle cx="55" cy="24" r="6.5"/>
    <path d="M49 21 Q54 8 66 12 L61 19 Z"/>
    <circle cx="67" cy="12" r="2.8"/>
    <path d="M55 36 L70 44" stroke="#fff3d6" stroke-width="3" stroke-linecap="round"/>
  </g>
  <g fill="none" stroke="#fff3d6" stroke-width="3" stroke-linecap="round">
    <path d="M6 66 Q12 74 26 74 L88 74 Q99 74 101 64 Q102 57 96 57"/>
    <path d="M32 74 V63 M74 74 V63"/>
  </g>
  ${[
    [150, 50],
    [230, 40]
  ]
    .map(
      ([x, y], i) => `<g fill="#fff3d6" stroke="#fff3d6" stroke-linecap="round" stroke-linejoin="round">
    <ellipse cx="${x}" cy="${y}" rx="18" ry="8" stroke="none"/>
    <path d="M${x + 12} ${y - 3} L${x + 21} ${y - 16}" stroke-width="7" fill="none"/>
    <ellipse cx="${x + 26}" cy="${y - 18}" rx="7" ry="4.5" stroke="none" transform="rotate(-12 ${x + 26} ${y - 18})"/>
    <path d="M${x + 20} ${y - 22} l-4 -9 l-5 -2 M${x + 17} ${y - 28} l3 -5 M${x + 24} ${y - 22} l1 -10 l-4 -4 M${x + 25} ${y - 29} l5 -3" stroke-width="2" fill="none"/>
    <path d="M${x + 10} ${y + 4} l9 6 l7 -3 M${x + 7} ${y + 5} l7 10 M${x - 10} ${y + 4} l-10 5 l-7 -2 M${x - 13} ${y + 2} l-11 2 M${x - 16} ${y - 3} l-6 -4" stroke-width="3" fill="none"/>
    ${i === 1 ? `<circle cx="${x + 33}" cy="${y - 18}" r="2.6" fill="#ff5a6a" stroke="none"/>` : ''}
  </g>`
    )
    .join('')}
</svg>`;

export function pine(x, base, height, fill, snow = '#ffffff') {
  const w = height * 0.62;
  const tiers = [
    [0.0, 0.42, 0.55],
    [0.26, 0.7, 0.8],
    [0.5, 1.0, 1.0]
  ];
  let shapes = `<rect x="${x - height * 0.05}" y="${base - height * 0.08}" width="${height * 0.1}" height="${height * 0.1}" fill="#4a2a1d"/>`;
  for (const [top, bottom, spread] of tiers) {
    const yTop = base - height + top * height;
    const yBottom = base - height + bottom * height - height * 0.04;
    const half = (w / 2) * spread;
    shapes += `<path d="M${x} ${yTop} L${x + half} ${yBottom} Q${x} ${yBottom + height * 0.06} ${x - half} ${yBottom} Z" fill="${fill}"/>`;
    shapes += `<path d="M${x} ${yTop} L${x + half * 0.38} ${yTop + (yBottom - yTop) * 0.36} Q${x} ${yTop + (yBottom - yTop) * 0.48} ${x - half * 0.38} ${yTop + (yBottom - yTop) * 0.36} Z" fill="${snow}" opacity=".92"/>`;
  }
  return shapes;
}

function landscapeSvg() {
  const backPines = [
    [70, 122, 46], [118, 118, 60], [520, 112, 40], [560, 116, 54], [905, 104, 44],
    [948, 102, 62], [990, 108, 40], [1240, 100, 52], [1288, 96, 66], [1395, 104, 48]
  ]
    .map(([x, y, s]) => pine(x, y, s, '#1f4d5c', '#dbe8f7'))
    .join('');
  const frontPines = [
    [28, 176, 92], [96, 182, 70], [690, 168, 58], [1345, 170, 84], [1412, 178, 104]
  ]
    .map(([x, y, s]) => pine(x, y, s, '#145c3c'))
    .join('');

  return `<svg viewBox="0 0 1440 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="ls-front" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dfe9f6"/></linearGradient>
      <linearGradient id="ls-back" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bcd0ea"/><stop offset="1" stop-color="#9fb8da"/></linearGradient>
      <radialGradient id="ls-glow"><stop offset="0" stop-color="#ffd76b" stop-opacity=".85"/><stop offset="1" stop-color="#ffd76b" stop-opacity="0"/></radialGradient>
    </defs>
    <path d="M0 122 C180 78 360 96 520 110 S860 84 1040 102 S1300 72 1440 98 L1440 200 L0 200 Z" fill="url(#ls-back)"/>
    ${backPines}
    <path d="M0 162 C200 132 420 152 600 158 S980 128 1180 150 S1360 138 1440 150 L1440 200 L0 200 Z" fill="url(#ls-front)"/>

    <!-- Lampadaire -->
    <g>
      <circle cx="812" cy="108" r="26" fill="url(#ls-glow)" class="lamp-glow"/>
      <rect x="810" y="110" width="4" height="40" fill="#2f3b4f"/>
      <path d="M803 104 h18 l-3 8 h-12 z" fill="#2f3b4f"/>
      <rect x="806" y="104" width="12" height="7" rx="1" fill="#ffe08a"/>
      <path d="M802 104 q10 -8 20 0" fill="#fff"/>
    </g>

    <!-- Chalet -->
    <g>
      <circle cx="1060" cy="132" r="34" fill="url(#ls-glow)" opacity=".7"/>
      <rect x="1072" y="86" width="10" height="20" fill="#6d3b2a"/>
      <path d="M1070 87 h14 a3 3 0 0 0 -14 0" fill="#fff"/>
      <circle class="smoke" cx="1077" cy="80" r="4" fill="#e9eef7"/>
      <circle class="smoke smoke--2" cx="1077" cy="80" r="4" fill="#e9eef7"/>
      <circle class="smoke smoke--3" cx="1077" cy="80" r="4" fill="#e9eef7"/>
      <rect x="1034" y="114" width="58" height="36" fill="#7a4430"/>
      <path d="M1034 124 h58 M1034 134 h58 M1034 144 h58" stroke="#63351f" stroke-width="1.5"/>
      <path d="M1024 117 L1063 88 L1102 117 Z" fill="#5b2f21"/>
      <path d="M1021 118 Q1022 112 1027 112 L1063 85 L1099 112 Q1104 112 1105 118 Q1100 121 1096 116 L1063 92 L1030 116 Q1026 121 1021 118 Z" fill="#ffffff"/>
      <rect x="1042" y="124" width="16" height="13" rx="1.5" fill="#ffd36b"/>
      <path d="M1050 124 v13 M1042 130.5 h16" stroke="#7a4430" stroke-width="1.6"/>
      <rect x="1068" y="128" width="13" height="22" rx="1.5" fill="#4a2518"/>
      <circle cx="1078" cy="140" r="1.2" fill="#f5c451"/>
    </g>

    <!-- Bonhomme de neige -->
    <g>
      <ellipse cx="372" cy="152" rx="24" ry="5" fill="#cddcee"/>
      <circle cx="372" cy="136" r="17" fill="#fff" stroke="#dbe6f3" stroke-width="1.5"/>
      <circle cx="372" cy="111" r="12.5" fill="#fff" stroke="#dbe6f3" stroke-width="1.5"/>
      <circle cx="372" cy="92" r="9.5" fill="#fff" stroke="#dbe6f3" stroke-width="1.5"/>
      <path d="M360 108 L340 96 M346 100 l-4 -7 M384 108 L402 94 M396 99 l2 -8" stroke="#6b4226" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M361 101 Q372 106 383 101 L383 105 Q372 110 361 105 Z" fill="#d7263d"/>
      <path d="M377 104 l5 13 l-6 0 l-3 -12 z" fill="#d7263d"/>
      <circle cx="368.5" cy="90" r="1.4" fill="#2b2b2b"/><circle cx="375.5" cy="90" r="1.4" fill="#2b2b2b"/>
      <path d="M372 93 l9 2.2 l-9 1.4 z" fill="#f08a24"/>
      <circle cx="372" cy="114" r="1.6" fill="#2b2b2b"/><circle cx="372" cy="120" r="1.6" fill="#2b2b2b"/><circle cx="372" cy="131" r="1.8" fill="#2b2b2b"/>
      <rect x="361" y="81" width="22" height="3.5" rx="1" fill="#1f2937"/>
      <rect x="365" y="68" width="14" height="14" rx="1.5" fill="#1f2937"/>
      <rect x="365" y="77" width="14" height="3" fill="#d7263d"/>
    </g>

    <!-- Cadeaux dans la neige -->
    <g>
      <rect x="436" y="146" width="18" height="14" rx="1.5" fill="#d7263d"/><rect x="443" y="146" width="4" height="14" fill="#f5c451"/>
      <rect x="455" y="150" width="13" height="10" rx="1.5" fill="#1f8a55"/><rect x="460" y="150" width="3" height="10" fill="#fff"/>
      <path d="M445 146 q-6 -6 -1 -6 q2 0 1 6 q2 -6 5 -5 q3 2 -5 5" fill="#f5c451"/>
    </g>
    ${frontPines}
  </svg>`;
}

// ---------- Sapin ----------

function tierPath(cx, top, bottom, w) {
  const height = bottom - top;
  let d = `M${cx} ${top} C${cx + w * 0.3} ${top + height * 0.45} ${cx + w * 0.72} ${bottom - height * 0.12} ${cx + w} ${bottom}`;
  const scallops = 4;
  const step = (2 * w) / scallops;
  for (let i = 0; i < scallops; i++) {
    const x0 = cx + w - i * step;
    const x1 = x0 - step;
    d += ` Q${(x0 + x1) / 2} ${bottom + 16} ${x1} ${bottom}`;
  }
  return `${d} C${cx - w * 0.72} ${bottom - height * 0.12} ${cx - w * 0.3} ${top + height * 0.45} ${cx} ${top} Z`;
}

function quadPoint([x0, y0], [cx, cy], [x1, y1], t) {
  return [
    (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1,
    (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1
  ];
}

// Sapin décoré. attrs : attributs de la balise <svg> (classe, position s'il est imbriqué…)
export function treeSvg(attrs = 'class="tree" role="img" aria-label="Sapin de Noël décoré"') {
  const cx = 160;
  const tiers = [
    [190, 318, 142],
    [140, 252, 116],
    [92, 190, 88],
    [50, 130, 58]
  ];
  const garlands = [
    [[130, 104], [158, 128], [186, 118]],
    [[104, 158], [160, 196], [218, 176]],
    [[78, 222], [160, 262], [244, 240]],
    [[52, 286], [160, 330], [270, 300]]
  ];
  const lightColors = ['#ff4d5e', '#ffd34d', '#5cff9d', '#5cc8ff', '#ff86d9'];
  const ornaments = [
    [145, 112, 'red'], [178, 98, 'gold'],
    [128, 170, 'blue'], [192, 160, 'red'],
    [110, 236, 'gold'], [160, 216, 'silver'], [212, 232, 'blue'],
    [86, 298, 'red'], [134, 284, 'blue'], [186, 300, 'gold'], [236, 290, 'silver']
  ];

  let n = 0;
  const lights = garlands
    .map(([a, c, b]) =>
      [0.12, 0.31, 0.5, 0.69, 0.88]
        .map((t) => {
          const [x, y] = quadPoint(a, c, b, t);
          const color = lightColors[n % lightColors.length];
          const delay = ((n++ * 0.43) % 1.8).toFixed(2);
          return `<g class="tw" style="--d:${delay}s"><circle cx="${x}" cy="${y}" r="9" fill="${color}" opacity=".35"/><circle cx="${x}" cy="${y}" r="4.2" fill="${color}"/></g>`;
        })
        .join('')
    )
    .join('');

  return `<svg ${attrs} viewBox="0 0 320 380">
    <defs>
      <linearGradient id="t-green" x1="0" x2="1">
        <stop offset="0" stop-color="#36b070"/><stop offset=".5" stop-color="#1f8a55"/><stop offset="1" stop-color="#0f5536"/>
      </linearGradient>
      <radialGradient id="t-star" cx=".45" cy=".4" r=".6">
        <stop offset="0" stop-color="#fffbe0"/><stop offset=".55" stop-color="#ffd34d"/><stop offset="1" stop-color="#e0a52a"/>
      </radialGradient>
      <radialGradient id="t-glow">
        <stop offset="0" stop-color="#ffe08a" stop-opacity=".9"/><stop offset="1" stop-color="#ffe08a" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="t-trunk" x1="0" x2="1">
        <stop offset="0" stop-color="#8a5634"/><stop offset="1" stop-color="#4f2c18"/>
      </linearGradient>
      <radialGradient id="o-red" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#ff9aa5"/><stop offset=".6" stop-color="#d7263d"/><stop offset="1" stop-color="#7f1022"/></radialGradient>
      <radialGradient id="o-gold" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#fff3c0"/><stop offset=".6" stop-color="#f0b93a"/><stop offset="1" stop-color="#9a6a0c"/></radialGradient>
      <radialGradient id="o-blue" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#b6dcff"/><stop offset=".6" stop-color="#2b6cb0"/><stop offset="1" stop-color="#0f2f5c"/></radialGradient>
      <radialGradient id="o-silver" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#c9d3e0"/><stop offset="1" stop-color="#7d8a9c"/></radialGradient>
    </defs>

    <circle cx="160" cy="44" r="54" fill="url(#t-glow)" class="tree-star-glow"/>
    <ellipse cx="160" cy="356" rx="150" ry="16" fill="#eef4fb"/>
    <ellipse cx="160" cy="352" rx="120" ry="9" fill="#d7e3f2"/>
    <rect x="148" y="312" width="24" height="40" rx="3" fill="url(#t-trunk)"/>

    ${tiers
      .map(
        ([top, bottom, w]) => `
      <path d="${tierPath(cx, top + 6, bottom + 6, w)}" fill="#0b3d25"/>
      <path d="${tierPath(cx, top, bottom, w)}" fill="url(#t-green)"/>`
      )
      .join('')}
    <path d="M160 50 L170 66 Q160 72 150 66 Z" fill="#fff" opacity=".9"/>

    ${garlands
      .map(
        ([a, c, b]) =>
          `<path d="M${a[0]} ${a[1]} Q${c[0]} ${c[1]} ${b[0]} ${b[1]}" fill="none" stroke="#ffd34d" stroke-width="4" stroke-linecap="round" stroke-dasharray="0.1 7"/>`
      )
      .join('')}
    ${lights}

    ${ornaments
      .map(
        ([x, y, color]) => `<g>
        <rect x="${x - 3}" y="${y - 13}" width="6" height="5" rx="1" fill="#e7c76a"/>
        <circle cx="${x}" cy="${y}" r="9" fill="url(#o-${color})"/>
        <ellipse cx="${x - 3}" cy="${y - 3}" rx="2" ry="3.4" fill="#fff" opacity=".55" transform="rotate(35 ${x - 3} ${y - 3})"/>
      </g>`
      )
      .join('')}

    <path class="tree-star" d="M160 14 L167.6 32.4 L187.4 33.6 L172.2 46.4 L177 65.6 L160 55 L143 65.6 L147.8 46.4 L132.6 33.6 L152.4 32.4 Z" fill="url(#t-star)" stroke="#e0a52a" stroke-width="2" stroke-linejoin="round"/>

    <g>
      <rect x="70" y="320" width="54" height="40" rx="3" fill="#d7263d"/>
      <rect x="66" y="312" width="62" height="12" rx="3" fill="#e8354b"/>
      <rect x="93" y="312" width="8" height="48" fill="#f5c451"/>
      <path d="M97 312 C88 298 76 304 84 312 Z M97 312 C106 298 118 304 110 312 Z" fill="#f5c451"/>
    </g>
    <g>
      <rect x="198" y="328" width="50" height="32" rx="3" fill="#1f8a55"/>
      <rect x="194" y="321" width="58" height="11" rx="3" fill="#2aa468"/>
      <rect x="219" y="321" width="8" height="39" fill="#fff"/>
      <path d="M223 321 C215 309 204 314 211 321 Z M223 321 C231 309 242 314 235 321 Z" fill="#fff"/>
    </g>
    <g>
      <rect x="128" y="336" width="40" height="26" rx="3" fill="#f5c451"/>
      <rect x="125" y="330" width="46" height="9" rx="2.5" fill="#ffd877"/>
      <rect x="144" y="330" width="7" height="32" fill="#d7263d"/>
      <path d="M147.5 330 C141 320 132 324 138 330 Z M147.5 330 C154 320 163 324 157 330 Z" fill="#d7263d"/>
    </g>
  </svg>`;
}

// ---------- Décor ----------

function buildSky() {
  const sky = h('div', { class: 'sky', 'aria-hidden': 'true' }, h('div', { class: 'moon' }));
  for (let i = 0; i < 90; i++) {
    const twinkle = Math.random() < 0.4;
    sky.append(
      h('span', {
        class: `star${twinkle ? ' star--twinkle' : ''}`,
        style: `left:${rand(0, 100).toFixed(2)}%;top:${rand(0, 72).toFixed(2)}%;--s:${rand(1, 2.6).toFixed(1)}px;--d:${rand(0, 5).toFixed(2)}s;--t:${rand(2.5, 5).toFixed(2)}s`
      })
    );
  }
  const sleigh = h('div', { class: 'sleigh', html: SLEIGH_SVG });
  sky.append(sleigh);
  document.body.prepend(sky);

  if (!reduceMotion) {
    const fly = () => {
      sleigh.style.top = `${rand(8, 26).toFixed(1)}vh`;
      sleigh.classList.remove('is-flying');
      void sleigh.offsetWidth;
      sleigh.classList.add('is-flying');
      setTimeout(fly, rand(28000, 45000));
    };
    setTimeout(fly, 3500);
  }
}

function buildGarland() {
  const garland = h('div', { class: 'garland', 'aria-hidden': 'true' });
  const colors = ['#ff4d5e', '#ffd34d', '#4dff91', '#4dc3ff', '#ff7ad9'];
  let lastWidth = 0;

  const render = () => {
    const width = document.documentElement.clientWidth;
    if (width === lastWidth) return;
    lastWidth = width;
    const span = width < 600 ? 74 : 96;
    const top = 4;
    const sag = width < 600 ? 12 : 16;
    const count = Math.ceil(width / span);
    let d = `M0 ${top}`;
    let bulbs = '';
    let n = 0;
    for (let i = 0; i < count; i++) {
      const x0 = i * span;
      const x1 = x0 + span;
      const cx = x0 + span / 2;
      d += ` Q${cx} ${top + sag * 2} ${x1} ${top}`;
      for (const t of [0.2, 0.5, 0.8]) {
        const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1;
        const y = (1 - t) ** 2 * top + 2 * (1 - t) * t * (top + sag * 2) + t * t * top;
        const color = colors[n % colors.length];
        const delay = ((n * 0.37) % 2.4).toFixed(2);
        bulbs += `<g class="bulb" style="--d:${delay}s">
          <circle cx="${x}" cy="${y + 11}" r="14" fill="url(#glow-${(n % colors.length)})" class="bulb__glow"/>
          <rect x="${x - 2.8}" y="${y - 1}" width="5.6" height="5.5" rx="1" fill="#2e4637"/>
          <ellipse cx="${x}" cy="${y + 11}" rx="4.6" ry="7" fill="${color}"/>
          <ellipse cx="${x - 1.5}" cy="${y + 8.5}" rx="1.3" ry="2.4" fill="#fff" opacity=".7"/>
        </g>`;
        n++;
      }
    }
    // Halo en dégradé plutôt qu'en flou : beaucoup moins coûteux à animer sur téléphone.
    const glows = colors
      .map(
        (color, i) => `<radialGradient id="glow-${i}"><stop offset="0" stop-color="${color}" stop-opacity=".85"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`
      )
      .join('');
    garland.innerHTML = `<svg width="${width}" height="${top + sag + 34}" viewBox="0 0 ${width} ${top + sag + 34}">
      <defs>${glows}</defs>
      <path d="${d}" fill="none" stroke="#1d3a2a" stroke-width="2.2"/>${bulbs}</svg>`;
  };

  render();
  let timer;
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(render, 150);
  });
  document.body.prepend(garland);
}

function buildOrnaments() {
  // pos : position dans la marge à côté du contenu (0 = bord de l'écran, 1 = bord du contenu)
  const specs = [
    { side: 'left', pos: 0.12, length: 120, colors: ['#ff8a96', '#d7263d', '#7d1020'], pattern: 'zigzag' },
    { side: 'left', pos: 0.5, length: 58, colors: ['#fff0b8', '#f0b93a', '#9a6a0c'], pattern: 'star' },
    { side: 'left', pos: 0.88, length: 175, colors: ['#9ae6c0', '#1f8a55', '#0c4a2c'], pattern: 'dots' },
    { side: 'right', pos: 0.1, length: 150, colors: ['#a8d8ff', '#2b6cb0', '#0f2f5c'], pattern: 'stripes' },
    { side: 'right', pos: 0.48, length: 205, colors: ['#ff8a96', '#d7263d', '#7d1020'], pattern: 'dots' },
    { side: 'right', pos: 0.86, length: 128, colors: ['#fff0b8', '#f0b93a', '#9a6a0c'], pattern: 'zigzag' }
  ];
  const wrap = h('div', { class: 'ornaments', 'aria-hidden': 'true' });
  specs.forEach((spec, index) => {
    wrap.append(
      h(
        'div',
        {
          class: 'ornament',
          style: `${spec.side}:calc(${spec.pos} * (50vw - 380px - 60px));--len:${spec.length}px;--swing:${rand(3.2, 5).toFixed(2)}s;--delay:${rand(-4, 0).toFixed(2)}s`
        },
        h('span', { class: 'ornament__string' }),
        h('span', { class: 'ornament__ball', html: baubleSvg(index, spec.colors, spec.pattern) })
      )
    );
  });
  document.body.prepend(wrap);
}

function buildLandscape() {
  document.body.append(h('div', { class: 'landscape', 'aria-hidden': 'true', html: landscapeSvg() }));
}

function buildTopbar() {
  const path = window.location.pathname;
  const link = (href, label, active) =>
    h('a', { href, class: `topbar__link${active ? ' is-active' : ''}`, 'aria-current': active ? 'page' : null }, label);

  const snowButton = h('button', {
    class: 'snow-toggle',
    type: 'button',
    title: 'Activer ou couper la neige',
    'aria-label': 'Neige'
  });

  const topbar = h(
    'header',
    { class: 'topbar' },
    h(
      'a',
      { class: 'brand', href: '/' },
      h('span', { class: 'brand__icon', 'aria-hidden': 'true' }, '🎅'),
      h('span', { class: 'brand__name' }, 'Père Noël Secret')
    ),
    h(
      'nav',
      { class: 'topbar__nav', 'aria-label': 'Navigation' },
      link('/', 'Accueil', path === '/' || path.endsWith('index.html')),
      link('/archives.html', 'Archives', path.endsWith('archives.html')),
      snowButton
    )
  );
  const garland = document.querySelector('.garland');
  garland.after(topbar);
  return snowButton;
}

function startSnow(button) {
  const canvas = h('canvas', { class: 'snow', 'aria-hidden': 'true' });
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let flakes = [];
  let frameId = null;
  let last = 0;

  const makeFlake = (anywhere) => {
    const r = rand(0.8, 3.2);
    return {
      x: rand(0, width),
      y: anywhere ? rand(0, height) : rand(-20, -4),
      r,
      vy: 0.3 + r * 0.32 + rand(0, 0.3),
      vx: rand(-0.2, 0.2),
      phase: rand(0, Math.PI * 2),
      sway: rand(0.2, 0.8),
      alpha: rand(0.45, 0.95)
    };
  };

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const target = Math.round(Math.min(170, (width * height) / 8500));
    while (flakes.length < target) flakes.push(makeFlake(true));
    flakes.length = target;
  };

  const tick = (now) => {
    const dt = last ? Math.min(50, now - last) / 16.67 : 1;
    last = now;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#ffffff';
    for (const f of flakes) {
      f.phase += 0.012 * dt;
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(f.phase) * f.sway * 0.45) * dt;
      if (f.y > height + 6) Object.assign(f, makeFlake(false));
      if (f.x > width + 6) f.x = -6;
      if (f.x < -6) f.x = width + 6;
      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    frameId = requestAnimationFrame(tick);
  };

  const setEnabled = (enabled) => {
    button.setAttribute('aria-pressed', String(enabled));
    button.textContent = enabled ? '❄️' : '☁️';
    canvas.hidden = !enabled;
    if (enabled && frameId == null) {
      last = 0;
      frameId = requestAnimationFrame(tick);
    } else if (!enabled && frameId != null) {
      cancelAnimationFrame(frameId);
      frameId = null;
    }
  };

  resize();
  window.addEventListener('resize', resize);
  const saved = localStorage.getItem(SNOW_KEY);
  setEnabled(saved ? saved === 'on' : !reduceMotion);
  button.addEventListener('click', () => {
    const enabled = button.getAttribute('aria-pressed') !== 'true';
    localStorage.setItem(SNOW_KEY, enabled ? 'on' : 'off');
    setEnabled(enabled);
  });
}

function buildFooter() {
  const page = document.querySelector('.page');
  if (!page) return;
  page.append(
    h(
      'footer',
      { class: 'footer' },
      h('span', { 'aria-hidden': 'true' }, '🎄 '),
      'Joyeux Noël à tous les copinous !',
      h('span', { 'aria-hidden': 'true' }, ' 🎁')
    )
  );
}

buildGarland();
buildSky();
buildOrnaments();
buildLandscape();
startSnow(buildTopbar());
buildFooter();
