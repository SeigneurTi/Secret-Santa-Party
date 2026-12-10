import { h, fill, api, toast, confirmDialog, confetti, formatBudget, christmasLabel, avatar } from './festive.js';
import { secretCard } from './secret.js';
import { createFigure } from './village-art.js';

const publicCode = new URLSearchParams(window.location.search).get('code');
const villageUrl = (arrive) =>
  `/village.html?code=${encodeURIComponent(publicCode)}${arrive ? '&arrive=1' : ''}`;

const $ = (id) => document.getElementById(id);
const els = {
  title: $('drawTitle'),
  chips: $('drawChips'),
  banner: $('revealedBanner'),
  bannerLink: $('revealedLink'),
  errorCard: $('errorCard'),
  errorText: $('errorText'),
  waitingCard: $('waitingCard'),
  chooser: $('chooser'),
  grid: $('grid'),
  drawBtn: $('drawBtn'),
  stage: $('stage'),
  gift: $('gift'),
  giftTag: $('giftTag'),
  stageText: $('stageText'),
  result: $('result')
};

let draw = null;
let selectedId = null;
let secret = null;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function showError(message) {
  els.title.textContent = 'Oups !';
  els.errorText.textContent = message;
  els.errorCard.hidden = false;
}

function chip(text, extraClass = '') {
  return h('span', { class: `chip ${extraClass}`.trim() }, text);
}

function renderChips() {
  const total = draw.participants.length;
  const drawn = draw.participants.filter((p) => p.hasDrawn).length;
  const budget = formatBudget(draw.budget);
  fill(
    els.chips,
    budget ? chip(`💰 ${budget}`) : null,
    chip(`👥 ${total} participants`),
    draw.status === 'ready' ? chip(`🏘️ ${drawn} / ${total} au village`) : null,
    chip(`🎄 ${christmasLabel()}`)
  );
}

function renderGrid() {
  fill(
    els.grid,
    ...draw.participants.map((person) => {
      const done = person.hasDrawn;
      const selected = person.id === selectedId;
      const suggested = person.id === draw.suggestedId;
      let tag = 'Disponible';
      if (done) tag = 'Déjà au village ✓';
      else if (suggested) tag = "C'est toi ? 👋";
      return h(
        'button',
        {
          type: 'button',
          class: ['bauble', done ? 'is-done' : 'is-free', selected ? 'is-selected' : '', suggested ? 'is-suggested' : '']
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim(),
          disabled: done,
          'aria-pressed': String(selected),
          onclick: () => {
            selectedId = person.id;
            renderGrid();
          }
        },
        h('span', { class: 'bauble__cap', 'aria-hidden': 'true' }),
        avatar(person, 76),
        h('span', { class: 'bauble__name' }, person.name),
        h('span', { class: 'bauble__tag' }, tag)
      );
    })
  );

  const person = draw.participants.find((p) => p.id === selectedId);
  els.drawBtn.disabled = !person;
  els.drawBtn.textContent = person ? `🎁 Je suis ${person.name} : ouvrir !` : '🎁 Ouvrir mon cadeau';
}

async function load() {
  if (!publicCode) {
    showError('Il manque le code du tirage dans le lien.');
    return;
  }
  try {
    draw = await api(`/api/draws/by-public/${encodeURIComponent(publicCode)}`);
  } catch (err) {
    showError(
      err.status === 404 ? "Vérifie que tu utilises bien le lien envoyé par l'organisateur." : err.message
    );
    return;
  }

  // Cet appareil a déjà pioché : direction le village, où l'attend son personnage.
  if (draw.meId) {
    window.location.replace(villageUrl(false));
    return;
  }

  document.title = `${draw.title} · Père Noël Secret 🎁`;
  els.title.textContent = draw.title;
  renderChips();
  if (draw.revealed) {
    els.bannerLink.href = `/archives.html?draw=${encodeURIComponent(draw.id)}`;
    els.banner.hidden = false;
  }
  if (draw.status !== 'ready') {
    els.waitingCard.hidden = false;
    return;
  }
  if (!draw.participants.some((p) => p.id === selectedId && !p.hasDrawn)) {
    selectedId = draw.suggestedId;
  }
  renderGrid();
  els.chooser.hidden = false;
}

async function openGift(person) {
  els.chooser.hidden = true;
  els.stage.hidden = false;
  els.gift.className = 'gift is-shaking';
  els.stageText.textContent = 'Les lutins mélangent tous les prénoms…';
  els.stage.scrollIntoView({ behavior: 'smooth', block: 'center' });

  const names = draw.participants.map((p) => p.name);
  let index = 0;
  const spin = setInterval(() => {
    els.giftTag.textContent = names[index++ % names.length];
  }, 110);

  let data;
  try {
    [data] = await Promise.all([
      api(`/api/draws/${encodeURIComponent(publicCode)}/draw`, {
        method: 'POST',
        body: { participantId: person.id }
      }),
      wait(2600)
    ]);
  } catch (err) {
    clearInterval(spin);
    els.stage.hidden = true;
    toast(err.message, { type: 'error' });
    // L'état a pu changer entre-temps (prénom pris, appareil déjà utilisé…) : on recharge.
    els.chooser.hidden = true;
    await load();
    return;
  }
  clearInterval(spin);

  draw.participants = draw.participants.map((p) => (p.id === person.id ? { ...p, hasDrawn: true } : p));

  els.giftTag.textContent = '🎉';
  els.stageText.textContent = 'Et ta personne est…';
  els.gift.className = 'gift is-open';
  const rect = els.gift.getBoundingClientRect();
  confetti({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 3 });
  await wait(800);
  showResult(data);
}

async function enterVillage(event) {
  if (!secret?.isDirty()) return;
  // Liste d'envies modifiée : on l'enregistre avant de partir.
  event.preventDefault();
  if (await secret.save()) window.location.href = villageUrl(true);
}

function showResult(data) {
  const index = draw.participants.findIndex((p) => p.id === data.participant.id);
  secret = secretCard({ data, budget: draw.budget, publicCode });

  const figure = createFigure(data.participant, index, { me: true, tag: 'div' });
  figure.classList.add('is-greeting');

  fill(
    els.result,
    secret.node,
    h(
      'div',
      { class: 'teaser' },
      h('div', { class: 'teaser__stage', 'aria-hidden': 'true' }, figure),
      h(
        'div',
        { class: 'teaser__text' },
        h('h3', {}, "🏘️ Ton personnage t'attend au village !"),
        h(
          'p',
          {},
          'Avec ta tête dessus ! Les copains te rejoindront au village au fil de leurs tirages.'
        ),
        h('a', { class: 'btn btn-primary btn-lg', href: villageUrl(true), onclick: enterVillage }, 'Entrer dans le village →')
      )
    )
  );

  els.stage.hidden = true;
  els.result.hidden = false;
  renderChips();
  els.result.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

els.drawBtn.addEventListener('click', async () => {
  const person = draw.participants.find((p) => p.id === selectedId);
  if (!person) return;
  const confirmed = await confirmDialog({
    title: `Tu es bien ${person.name} ?`,
    message: 'Ton appareil s’en souviendra : à chaque visite, tu arriveras directement au village.',
    confirmLabel: "Oui, c'est moi !",
    cancelLabel: 'Oups, non',
    icon: '🎅'
  });
  if (confirmed) openGift(person);
});

window.addEventListener('beforeunload', (event) => {
  if (secret?.isDirty()) event.preventDefault();
});

load();
