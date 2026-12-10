import { h, fill, api, avatar, toast, confirmDialog, confetti, formatBudget, christmasLabel } from './festive.js';

const publicCode = new URLSearchParams(window.location.search).get('code');
// Mémorise sur cet appareil le prénom choisi, pour ne pas pouvoir voir le résultat des autres.
const lockKey = `secret_santa_lock_${publicCode}`;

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
  result: $('result'),
  resultKicker: $('resultKicker'),
  receiverAvatar: $('receiverAvatar'),
  receiverName: $('receiverName'),
  receiverFirstName: $('receiverFirstName'),
  resultChips: $('resultChips'),
  theirWishlist: $('theirWishlist'),
  myWishlist: $('myWishlist'),
  wishCounter: $('wishCounter'),
  saveWishlistBtn: $('saveWishlistBtn'),
  backBtn: $('backBtn')
};

let draw = null;
let lockedId = localStorage.getItem(lockKey);
let selectedId = lockedId;
let me = null;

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
  fill(els.chips, 
    budget ? chip(`💰 ${budget}`) : null,
    chip(`👥 ${total} participants`),
    draw.status === 'ready' ? chip(`✅ ${drawn} / ${total} ont tiré`) : null,
    chip(`🎄 ${christmasLabel()}`)
  );
}

function cardState(person) {
  if (lockedId) {
    if (person.id === lockedId) return 'me';
    return person.hasDrawn ? 'done' : 'other';
  }
  return person.hasDrawn ? 'done' : 'free';
}

const TAGS = { me: "C'est toi ✨", done: 'A déjà tiré ✓', other: '', free: 'Disponible' };

function renderGrid() {
  fill(els.grid, 
    ...draw.participants.map((person) => {
      const state = cardState(person);
      const selected = person.id === selectedId;
      return h(
        'button',
        {
          type: 'button',
          class: ['bauble', `is-${state}`, selected ? 'is-selected' : ''].join(' ').trim(),
          disabled: state === 'done' || state === 'other',
          'aria-pressed': String(selected),
          onclick: () => {
            selectedId = person.id;
            renderGrid();
          }
        },
        h('span', { class: 'bauble__cap', 'aria-hidden': 'true' }),
        avatar(person, 76),
        h('span', { class: 'bauble__name' }, person.name),
        h('span', { class: 'bauble__tag' }, TAGS[state] || ' ')
      );
    })
  );

  const person = draw.participants.find((p) => p.id === selectedId);
  els.drawBtn.disabled = !person;
  if (!person) els.drawBtn.textContent = '🎁 Ouvrir mon cadeau';
  else if (person.id === lockedId) els.drawBtn.textContent = '🎁 Revoir mon cadeau';
  else els.drawBtn.textContent = `🎁 Je suis ${person.name} : ouvrir !`;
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

  document.title = `${draw.title} · Père Noël Secret 🎁`;
  els.title.textContent = draw.title;

  // Le tirage a été réinitialisé depuis : on oublie le prénom mémorisé.
  if (lockedId && !draw.participants.some((p) => p.id === lockedId)) {
    localStorage.removeItem(lockKey);
    lockedId = null;
    selectedId = null;
  }

  renderChips();
  if (draw.revealed) {
    els.bannerLink.href = `/archives.html?draw=${encodeURIComponent(draw.id)}`;
    els.banner.hidden = false;
  }
  if (draw.status !== 'ready') {
    els.waitingCard.hidden = false;
    return;
  }
  renderGrid();
  els.chooser.hidden = false;
}

async function openGift(person) {
  const firstTime = person.id !== lockedId;
  els.chooser.hidden = true;
  els.stage.hidden = false;
  els.gift.className = 'gift is-shaking';
  els.stageText.textContent = firstTime
    ? 'Les lutins mélangent tous les prénoms…'
    : 'Les lutins retrouvent ton cadeau…';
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
      wait(firstTime ? 2600 : 1200)
    ]);
  } catch (err) {
    clearInterval(spin);
    els.stage.hidden = true;
    els.chooser.hidden = false;
    toast(err.message, { type: 'error' });
    return;
  }
  clearInterval(spin);

  if (!lockedId) {
    lockedId = person.id;
    localStorage.setItem(lockKey, person.id);
  }
  draw.participants = draw.participants.map((p) => (p.id === person.id ? { ...p, hasDrawn: true } : p));

  els.giftTag.textContent = '🎉';
  els.stageText.textContent = 'Et ta personne est…';
  els.gift.className = 'gift is-open';
  const rect = els.gift.getBoundingClientRect();
  confetti({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 3 });
  await wait(800);
  showResult(data);
}

function showResult(data) {
  me = data.participant;
  const receiver = data.receiver;
  const budget = formatBudget(draw.budget);

  els.resultKicker.textContent = data.alreadyDrawn
    ? 'Pour rappel, tu es le Père Noël secret de…'
    : 'Tu es le Père Noël secret de…';
  fill(els.receiverAvatar, avatar(receiver, 140));
  els.receiverName.textContent = receiver.name;
  els.receiverFirstName.textContent = receiver.name;
  fill(els.resultChips, 
    budget ? chip(`💰 Budget : ${budget}`, 'chip--gold') : null,
    chip(`🎄 ${christmasLabel()}`, 'chip--green')
  );

  if (receiver.wishlist) {
    els.theirWishlist.className = 'wish__text';
    els.theirWishlist.textContent = receiver.wishlist;
  } else {
    els.theirWishlist.className = 'wish__empty';
    els.theirWishlist.textContent = `${receiver.name} n'a pas encore écrit sa liste. Repasse plus tard, elle apparaîtra ici !`;
  }

  els.myWishlist.value = me.wishlist || '';
  updateCounter();

  els.stage.hidden = true;
  els.result.hidden = false;
  renderChips();
  els.result.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function updateCounter() {
  els.wishCounter.textContent = `${els.myWishlist.value.length} / 1000`;
}

els.drawBtn.addEventListener('click', async () => {
  const person = draw.participants.find((p) => p.id === selectedId);
  if (!person) return;
  if (person.id !== lockedId) {
    const confirmed = await confirmDialog({
      title: `Tu es bien ${person.name} ?`,
      message: 'Cet appareil restera associé à ce prénom pour tout le tirage.',
      confirmLabel: "Oui, c'est moi !",
      cancelLabel: 'Oups, non',
      icon: '🎅'
    });
    if (!confirmed) return;
  }
  openGift(person);
});

els.myWishlist.addEventListener('input', updateCounter);

els.saveWishlistBtn.addEventListener('click', async () => {
  if (!me) return;
  els.saveWishlistBtn.disabled = true;
  try {
    const saved = await api(`/api/draws/${encodeURIComponent(publicCode)}/wishlist`, {
      method: 'PUT',
      body: { participantId: me.id, wishlist: els.myWishlist.value }
    });
    me.wishlist = saved.wishlist;
    els.myWishlist.value = saved.wishlist;
    updateCounter();
    toast("Liste d'envies enregistrée !", { type: 'success', icon: '✍️' });
  } catch (err) {
    toast(err.message, { type: 'error' });
  } finally {
    els.saveWishlistBtn.disabled = false;
  }
});

els.backBtn.addEventListener('click', async () => {
  if (me && els.myWishlist.value.trim() !== (me.wishlist || '').trim()) {
    const leave = await confirmDialog({
      title: "Ta liste n'est pas enregistrée",
      message: "Tu as modifié ta liste d'envies sans l'enregistrer. Revenir quand même ?",
      confirmLabel: 'Revenir sans enregistrer',
      cancelLabel: 'Rester',
      icon: '✍️'
    });
    if (!leave) return;
  }
  els.result.hidden = true;
  els.chooser.hidden = false;
  renderGrid();
  els.chooser.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

load();
