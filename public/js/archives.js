import { h, api, avatar, confetti, formatBudget } from './festive.js';

// Papier cadeau et ruban, à tour de rôle
const WRAPS = [
  ['#c8213a', '#f5c451'],
  ['#1f8a55', '#ffffff'],
  ['#2b6cb0', '#f5c451'],
  ['#d99a1e', '#c8213a'],
  ['#0f766e', '#ffe08a'],
  ['#a23b8f', '#ffffff']
];

const archiveEl = document.getElementById('archive');
const tabsEl = document.getElementById('yearTabs');
let archives = [];

function note(icon, text, tone = '') {
  return h(
    'div',
    { class: `note ${tone ? `note--${tone}` : ''}`.trim() },
    h('span', { class: 'note__icon', 'aria-hidden': 'true' }, icon),
    h('p', {}, text)
  );
}

// Regroupe les participants en boucles : A offre à B, qui offre à C… jusqu'à revenir à A.
function findCycles(participants) {
  const byId = new Map(participants.map((p) => [p.id, p]));
  const seen = new Set();
  const cycles = [];
  for (const start of participants) {
    if (seen.has(start.id)) continue;
    const cycle = [];
    let current = start;
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      cycle.push(current);
      current = byId.get(current.giftTo);
    }
    cycles.push(cycle);
  }
  return cycles.sort((a, b) => b.length - a.length);
}

// ---------- Cadeaux à retourner ----------

function presentCard(person, giver, [wrap, ribbon], onOpen) {
  const back = h(
    'span',
    { class: 'present__face present__back', 'aria-hidden': 'true' },
    h('span', { class: 'present__label' }, 'Son Père Noël secret'),
    giver ? avatar(giver, 84) : null,
    h('span', { class: 'present__name' }, giver ? giver.name : '?'),
    h('span', { class: 'present__for' }, `a gâté ${person.name} 🎁`)
  );
  const button = h(
    'button',
    {
      type: 'button',
      class: 'present',
      style: `--wrap:${wrap};--ribbon:${ribbon}`,
      'aria-pressed': 'false',
      'aria-label': `Qui était le Père Noël secret de ${person.name} ?`
    },
    h(
      'span',
      { class: 'present__inner' },
      h(
        'span',
        { class: 'present__face present__front' },
        h('span', { class: 'present__bow' }),
        h(
          'span',
          { class: 'present__tag' },
          avatar(person, 60),
          h('span', { class: 'present__label' }, 'Pour'),
          h('span', { class: 'present__name' }, person.name),
          h('span', { class: 'present__hint' }, 'Qui était son Père Noël ?')
        )
      ),
      back
    )
  );
  button.open = (silent = false) => {
    if (button.classList.contains('is-open')) return;
    button.classList.add('is-open');
    button.setAttribute('aria-pressed', 'true');
    button.setAttribute('aria-label', `${giver ? giver.name : 'Quelqu’un'} était le Père Noël secret de ${person.name}`);
    back.removeAttribute('aria-hidden');
    onOpen(button, silent);
  };
  button.addEventListener('click', () => button.open());
  return button;
}

// ---------- La ronde des cadeaux ----------

function ring(cycle, index) {
  const n = cycle.length;
  const mutual = n === 2;
  const size = mutual ? 270 : Math.min(440, 210 + n * 34);
  const radius = 37;
  const start = mutual ? 180 : -90;
  const angle = (i) => ((start + (i * 360) / n) * Math.PI) / 180;
  const nodePct = mutual ? 26 : Math.min(23, 2 * radius * Math.sin(Math.PI / n) * 0.62);
  const trim = (nodePct / 2 + 4) / radius;
  const point = (a) => `${(50 + radius * Math.cos(a)).toFixed(2)} ${(50 + radius * Math.sin(a)).toFixed(2)}`;
  const markerId = `arrow-${index}`;
  const closed = cycle[n - 1].giftTo === cycle[0].id;

  let arcs = '';
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a0 = angle(i) + trim;
    const a1 = angle(i + 1) - trim;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    arcs += `<path class="ring__arc" d="M${point(a0)} A${radius} ${radius} 0 ${large} 1 ${point(a1)}" marker-end="url(#${markerId})"/>`;
  }

  const stage = h('div', {
    class: 'ring__stage',
    html: `<svg viewBox="0 0 100 100" aria-hidden="true">
      <defs><marker id="${markerId}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path class="ring__arrow" d="M0 0 L10 5 L0 10 z"/></marker></defs>${arcs}</svg>`
  });
  stage.append(
    h(
      'div',
      { class: 'ring__center', 'aria-hidden': 'true' },
      h('span', {}, mutual ? '💞' : '🎁'),
      mutual ? null : `Ronde de ${n}`
    )
  );
  cycle.forEach((person, i) => {
    const a = angle(i);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    // Le prénom est placé côté extérieur du cercle, pour ne jamais cacher une flèche.
    const label = `left:${(50 + cos * 60).toFixed(1)}%;top:${(50 + sin * 60).toFixed(1)}%;transform:translate(${(-50 + cos * 50).toFixed(1)}%,${(-50 + sin * 50).toFixed(1)}%)`;
    stage.append(
      h(
        'div',
        {
          class: 'ring__node',
          style: `left:${50 + radius * cos}%;top:${50 + radius * sin}%;--pct:${nodePct.toFixed(2)}`
        },
        avatar(person, 0),
        h('span', { class: 'ring__name', style: label }, person.name)
      )
    );
  });

  return h(
    'figure',
    { class: `ring${mutual ? ' ring--mutual' : ''}`, style: `--ring-size:${size}px` },
    stage,
    h(
      'figcaption',
      { class: 'ring__caption' },
      mutual
        ? `💞 ${cycle[0].name} et ${cycle[1].name} se sont tirés l'un l'autre !`
        : `Une ronde de ${n} copains`
    )
  );
}

function chainItem(cycle) {
  const items = [];
  const loop = cycle[cycle.length - 1].giftTo === cycle[0].id ? [...cycle, cycle[0]] : cycle;
  loop.forEach((person, i) => {
    if (i > 0) items.push(h('span', { class: 'chain__arrow', 'aria-hidden': 'true' }, '→'));
    items.push(avatar(person, 30), h('span', {}, person.name));
  });
  const label = loop.map((p) => p.name).join(' offre à ');
  return h('li', { 'aria-label': label }, items);
}

// ---------- Page ----------

function renderTabs(selected) {
  tabsEl.replaceChildren(
    ...(archives.length > 1
      ? archives.map((archive) =>
          h(
            'button',
            {
              type: 'button',
              class: 'year-tab',
              'aria-pressed': String(archive.id === selected.id),
              title: archive.title,
              onclick: () => select(archive)
            },
            String(archive.year)
          )
        )
      : [])
  );
}

function select(archive) {
  const url = new URL(window.location.href);
  url.searchParams.set('draw', archive.id);
  window.history.replaceState(null, '', url);
  renderTabs(archive);
  render(archive);
}

function render(archive) {
  const giverOf = new Map(archive.participants.filter((p) => p.giftTo).map((p) => [p.giftTo, p]));
  const cycles = findCycles(archive.participants);
  const mutualPairs = cycles.filter((c) => c.length === 2);
  const budget = formatBudget(archive.budget);
  let openedCount = 0;

  const rondeCard = h(
    'section',
    { class: 'card', hidden: true },
    h('h2', {}, h('span', { class: 'h-icon', 'aria-hidden': 'true' }, '🔁'), 'La ronde des cadeaux'),
    h('p', { class: 'muted' }, 'Chaque flèche part de celui qui offre vers celui qui reçoit.'),
    h('div', { class: 'rings' }, cycles.map((cycle, i) => ring(cycle, i))),
    mutualPairs.map((pair) =>
      note(
        '🙈',
        `Le bug de ${archive.year} : ${pair[0].name} et ${pair[1].name} se sont tirés l'un l'autre ! Promis, ça n'arrivera plus : désormais, tout le monde forme une seule grande ronde.`,
        'red'
      )
    ),
    h('ol', { class: 'chain' }, cycles.map(chainItem))
  );

  const showRonde = () => {
    if (!rondeCard.hidden) return;
    rondeCard.hidden = false;
    setTimeout(() => rondeCard.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
  };

  const presents = archive.participants.map((person, i) =>
    presentCard(person, giverOf.get(person.id), WRAPS[i % WRAPS.length], (button, silent) => {
      openedCount++;
      if (!silent) {
        const rect = button.getBoundingClientRect();
        confetti({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 3, count: 50 });
      }
      if (openedCount === presents.length) {
        revealAllBtn.hidden = true;
        showRonde();
      }
    })
  );

  const revealAllBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn btn-gold btn-lg',
      onclick: () => {
        presents.forEach((present, i) => setTimeout(() => present.open(true), i * 90));
        setTimeout(() => confetti(), presents.length * 90);
      }
    },
    '✨ Tout dévoiler d’un coup'
  );

  archiveEl.replaceChildren(
    h(
      'section',
      { class: 'card' },
      h(
        'div',
        { class: 'archive-head' },
        h('div', { class: 'year-badge', 'aria-hidden': 'true' }, String(archive.year)),
        h(
          'div',
          {},
          h('h2', {}, archive.title),
          h(
            'div',
            { class: 'chips' },
            h('span', { class: 'chip' }, `👥 ${archive.participants.length} participants`),
            budget ? h('span', { class: 'chip' }, `💰 ${budget}`) : null
          )
        )
      ),
      h('p', { class: 'muted' }, 'Touche un cadeau pour découvrir qui était le Père Noël secret de chacun.'),
      h('div', { class: 'presents' }, presents),
      h('div', { class: 'actions' }, revealAllBtn)
    ),
    rondeCard
  );
}

async function load() {
  try {
    archives = await api('/api/archives');
  } catch (err) {
    archiveEl.replaceChildren(
      h('section', { class: 'card waiting' }, h('h2', { style: 'justify-content:center' }, 'Oups !'), h('p', { class: 'muted' }, err.message))
    );
    return;
  }
  if (archives.length === 0) {
    archiveEl.replaceChildren(
      h(
        'section',
        { class: 'card waiting' },
        h('div', { class: 'waiting__icon', 'aria-hidden': 'true' }, '🎄'),
        h('h2', { style: 'justify-content:center' }, 'Aucun secret dévoilé pour l’instant'),
        h('p', { class: 'muted' }, 'Reviens après la remise des cadeaux !')
      )
    );
    return;
  }
  const wanted = new URLSearchParams(window.location.search).get('draw');
  select(archives.find((a) => a.id === wanted) || archives[0]);
}

load();
