import { h, api, avatar, toast, copyText, timeUntilChristmas } from './festive.js';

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

function treeSvg() {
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

  return `<svg class="tree" viewBox="0 0 320 380" role="img" aria-label="Sapin de Noël décoré">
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

document.getElementById('heroTree').innerHTML = treeSvg();

// ---------- Compte à rebours ----------

const countdown = document.getElementById('countdown');

function renderCountdown() {
  const t = timeUntilChristmas();
  if (t.isChristmas) {
    countdown.previousElementSibling.hidden = true;
    countdown.replaceChildren(h('div', { class: 'merry' }, 'Joyeux Noël ! 🎄'));
    return;
  }
  const units = [
    [t.days, t.days > 1 ? 'jours' : 'jour'],
    [t.hours, 'heures'],
    [t.minutes, 'min'],
    [t.seconds, 'sec']
  ];
  countdown.replaceChildren(
    ...units.map(([value, unit]) =>
      h(
        'div',
        { class: 'countdown__tile' },
        h('span', { class: 'countdown__num' }, String(value).padStart(2, '0')),
        h('span', { class: 'countdown__unit' }, unit)
      )
    )
  );
}

renderCountdown();
setInterval(renderCountdown, 1000);

// ---------- Archives ----------

async function loadArchiveTeaser() {
  let archives;
  try {
    archives = await api('/api/archives');
  } catch {
    return;
  }
  if (!archives.length) return;
  const latest = archives[0];
  const teaser = document.getElementById('archiveTeaser');
  teaser.replaceChildren(
    h(
      'div',
      { class: 'teaser' },
      h('div', { class: 'year-badge', 'aria-hidden': 'true' }, String(latest.year)),
      h(
        'div',
        {},
        h('h2', {}, `Les secrets de ${latest.year} sont dévoilés !`),
        h(
          'p',
          { class: 'muted' },
          'Qui était le Père Noël secret de qui ? Retourne les cadeaux un par un pour le découvrir.'
        ),
        h('div', { class: 'avatar-stack' }, latest.participants.slice(0, 9).map((p) => avatar(p, 46))),
        h(
          'a',
          { class: 'btn btn-gold', href: `/archives.html?draw=${encodeURIComponent(latest.id)}` },
          '🎁 Découvrir qui offrait à qui'
        )
      )
    )
  );
  teaser.hidden = false;
}

loadArchiveTeaser();

// ---------- Création d'un tirage ----------

const form = document.getElementById('createForm');
const createResult = document.getElementById('createResult');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submit = form.querySelector('button[type="submit"]');
  const title = document.getElementById('titleInput').value.trim();
  const budgetRaw = document.getElementById('budgetInput').value;
  if (!title) return;

  submit.disabled = true;
  try {
    const draw = await api('/api/draws', {
      method: 'POST',
      body: { title, budget: budgetRaw === '' ? null : Number(budgetRaw) }
    });
    const origin = window.location.origin;
    const adminUrl = `${origin}/admin.html?code=${draw.adminCode}`;
    document.getElementById('createdTitle').textContent = draw.title;
    document.getElementById('adminUrlInput').value = adminUrl;
    document.getElementById('publicUrlInput').value = `${origin}/draw.html?code=${draw.publicCode}`;
    document.getElementById('goAdminLink').href = adminUrl;
    form.hidden = true;
    createResult.hidden = false;
    toast('Tirage créé !', { type: 'success', icon: '🎄' });
  } catch (err) {
    toast(err.message, { type: 'error' });
  } finally {
    submit.disabled = false;
  }
});

createResult.addEventListener('click', (event) => {
  const button = event.target.closest('[data-copy]');
  if (button) copyText(document.getElementById(button.dataset.copy).value);
});
