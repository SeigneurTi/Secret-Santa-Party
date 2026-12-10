import { h, fill, api, avatar, toast, confirmDialog, copyText, confetti, formatBudget } from './festive.js';

const MIN_PARTICIPANTS = 3;
const adminCode = new URLSearchParams(window.location.search).get('code');
const base = `/api/draws/${encodeURIComponent(adminCode || '')}`;

const $ = (id) => document.getElementById(id);
const els = {
  title: $('drawTitle'),
  chips: $('statusChips'),
  errorCard: $('errorCard'),
  errorText: $('errorText'),
  content: $('content'),
  detailsForm: $('detailsForm'),
  titleInput: $('titleInput'),
  budgetInput: $('budgetInput'),
  peopleHelp: $('peopleHelp'),
  people: $('people'),
  addPersonBtn: $('addPersonBtn'),
  savePeopleBtn: $('savePeopleBtn'),
  dirtyFlag: $('dirtyFlag'),
  launchArea: $('launchArea'),
  publicUrl: $('publicUrl'),
  adminUrl: $('adminUrl'),
  revealArea: $('revealArea'),
  cropDialog: $('cropDialog'),
  cropCanvas: $('cropCanvas'),
  zoomRange: $('zoomRange'),
  cropCancel: $('cropCancel'),
  cropConfirm: $('cropConfirm'),
  fileInput: $('fileInput')
};

let draw = null; // dernière version connue du serveur
let people = []; // liste en cours d'édition
let dirty = false;
let nextKey = 1;

// ---------- Chargement ----------

function showError(message) {
  els.title.textContent = 'Oups !';
  els.errorText.textContent = message;
  els.errorCard.hidden = false;
}

function applyView(view, { keepPeople = false } = {}) {
  draw = view;
  if (keepPeople) {
    const fresh = new Map(view.participants.map((p) => [p.id, p]));
    people = people.map((p) => (p.id && fresh.has(p.id) ? { ...p, hasDrawn: fresh.get(p.id).hasDrawn } : p));
  } else {
    people = view.participants.map((p) => ({ ...p, key: nextKey++ }));
    setDirty(false);
  }
  renderHeader();
  renderDetails();
  renderPeople();
  renderLaunch();
  renderLinks();
  renderReveal();
  els.content.hidden = false;
}

async function load() {
  if (!adminCode) {
    showError("Il manque le code d'organisation dans le lien.");
    return;
  }
  try {
    applyView(await api(`/api/draws/by-admin/${encodeURIComponent(adminCode)}`));
  } catch (err) {
    showError(
      err.status === 404
        ? "Vérifie que tu utilises bien le lien d'organisation reçu à la création du tirage."
        : err.message
    );
  }
}

// ---------- En-tête et détails ----------

function renderHeader() {
  document.title = `Atelier · ${draw.title} 🛠️`;
  els.title.textContent = draw.title;
  const status = draw.revealed
    ? h('span', { class: 'chip chip--gold' }, '📜 Résultats dévoilés')
    : draw.status === 'ready'
      ? h('span', { class: 'chip chip--green' }, '✅ Tirage lancé')
      : h('span', { class: 'chip chip--red' }, '📝 Brouillon');
  const budget = formatBudget(draw.budget);
  fill(els.chips, 
    status,
    h('span', { class: 'chip' }, `👥 ${draw.participants.length} participants`),
    budget ? h('span', { class: 'chip' }, `💰 ${budget}`) : null
  );
}

function renderDetails() {
  els.titleInput.value = draw.title;
  els.budgetInput.value = draw.budget ?? '';
}

els.detailsForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = els.detailsForm.querySelector('button');
  button.disabled = true;
  try {
    const view = await api(base, {
      method: 'PATCH',
      body: {
        title: els.titleInput.value,
        budget: els.budgetInput.value === '' ? null : Number(els.budgetInput.value)
      }
    });
    applyView(view, { keepPeople: dirty });
    toast('Tirage mis à jour !', { type: 'success', icon: '📝' });
  } catch (err) {
    toast(err.message, { type: 'error' });
  } finally {
    button.disabled = false;
  }
});

// ---------- Participants ----------

function setDirty(value) {
  dirty = value;
  els.dirtyFlag.hidden = !value;
  els.savePeopleBtn.classList.toggle('is-pulsing', value);
  if (draw) renderLaunch();
}

window.addEventListener('beforeunload', (event) => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = '';
  }
});

function personRow(person, locked) {
  const nameInput = h('input', {
    class: 'input',
    type: 'text',
    value: person.name,
    placeholder: 'Prénom',
    maxlength: '60',
    'aria-label': 'Prénom',
    oninput: (event) => {
      person.name = event.target.value;
      setDirty(true);
    }
  });

  let state = null;
  if (draw.status === 'ready' && person.id) {
    state = person.hasDrawn
      ? h(
          'div',
          { class: 'person__state' },
          h('span', { class: 'chip chip--green' }, '✓ a tiré'),
          h('button', { type: 'button', class: 'link-btn', onclick: () => unlock(person) }, 'Débloquer')
        )
      : h('div', { class: 'person__state' }, h('span', { class: 'chip' }, '⏳ pas encore'));
  }

  return h(
    'li',
    { class: 'person' },
    h(
      'button',
      {
        type: 'button',
        class: 'person__photo',
        title: 'Choisir une photo',
        'aria-label': `Choisir la photo de ${person.name || 'ce participant'}`,
        onclick: () => pickPhoto(person)
      },
      avatar({ name: person.name || '?', photoUrl: person.photoUrl }, 56),
      h('span', {
        class: 'person__cam',
        'aria-hidden': 'true',
        html: '<svg viewBox="0 0 24 24" width="15" height="15"><path fill="#4a2c00" d="M9 4 7.5 6H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-2.5L15 4H9Zm3 4.5a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"/></svg>'
      })
    ),
    nameInput,
    state,
    h(
      'button',
      {
        type: 'button',
        class: 'icon-btn',
        title: locked ? 'Réinitialise le tirage pour retirer quelqu’un' : 'Retirer',
        'aria-label': `Retirer ${person.name || 'cette ligne'}`,
        disabled: locked,
        onclick: () => {
          people = people.filter((p) => p !== person);
          setDirty(true);
          renderPeople();
        }
      },
      '✕'
    )
  );
}

function renderPeople() {
  const locked = draw.status !== 'draft';
  els.peopleHelp.textContent = locked
    ? "Le tirage est lancé : tu peux encore corriger les prénoms et les photos. Pour ajouter ou retirer quelqu'un, réinitialise d'abord le tirage."
    : `Touche un rond pour ajouter une photo. Il faut au moins ${MIN_PARTICIPANTS} participants.`;
  fill(els.people, ...people.map((person) => personRow(person, locked)));
  els.addPersonBtn.disabled = locked;
}

els.addPersonBtn.addEventListener('click', () => {
  people.push({ key: nextKey++, id: null, name: '', photoUrl: null, hasDrawn: false });
  setDirty(true);
  renderPeople();
  els.people.lastElementChild?.querySelector('input')?.focus();
});

async function savePeople({ quiet = false } = {}) {
  const payload = people
    .map((p) => ({ id: p.id, name: p.name.trim(), photoUrl: p.photoUrl }))
    .filter((p) => p.name);
  if (payload.length < MIN_PARTICIPANTS) {
    toast(`Il faut au moins ${MIN_PARTICIPANTS} participants avec un prénom.`, { type: 'error' });
    return false;
  }
  els.savePeopleBtn.disabled = true;
  try {
    applyView(await api(`${base}/participants`, { method: 'POST', body: { participants: payload } }));
    if (!quiet) toast('Participants enregistrés !', { type: 'success', icon: '👫' });
    return true;
  } catch (err) {
    toast(err.message, { type: 'error' });
    return false;
  } finally {
    els.savePeopleBtn.disabled = false;
  }
}

els.savePeopleBtn.addEventListener('click', () => savePeople());

async function unlock(person) {
  const confirmed = await confirmDialog({
    title: `Débloquer ${person.name} ?`,
    message: `${person.name} pourra piocher à nouveau, depuis n'importe quel appareil (pratique après un changement de téléphone). La personne à gâter restera la même.`,
    confirmLabel: 'Débloquer',
    icon: '🔓'
  });
  if (!confirmed) return;
  try {
    applyView(await api(`${base}/participants/${encodeURIComponent(person.id)}/unlock`, { method: 'POST' }), {
      keepPeople: dirty
    });
    toast(`${person.name} peut piocher à nouveau.`, { type: 'success', icon: '🔓' });
  } catch (err) {
    toast(err.message, { type: 'error' });
  }
}

// ---------- Photos : recadrage puis envoi ----------

const crop = { image: null, zoom: 1.15, x: 0, y: 0, person: null, dragging: null };
const ctx = els.cropCanvas.getContext('2d');

function drawCrop() {
  const { width, height } = els.cropCanvas;
  ctx.clearRect(0, 0, width, height);
  if (!crop.image) return;
  const scale = Math.max(width / crop.image.width, height / crop.image.height) * crop.zoom;
  const w = crop.image.width * scale;
  const hgt = crop.image.height * scale;
  ctx.drawImage(crop.image, (width - w) / 2 + crop.x, (height - hgt) / 2 + crop.y, w, hgt);
}

function pickPhoto(person) {
  crop.person = person;
  els.fileInput.value = '';
  els.fileInput.click();
}

els.fileInput.addEventListener('change', () => {
  const file = els.fileInput.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    crop.image = image;
    crop.zoom = 1.15;
    crop.x = 0;
    crop.y = 0;
    els.zoomRange.value = crop.zoom;
    drawCrop();
    els.cropDialog.showModal();
  };
  image.onerror = () => toast("Impossible de lire cette image.", { type: 'error' });
  image.src = url;
});

els.zoomRange.addEventListener('input', () => {
  crop.zoom = Number(els.zoomRange.value);
  drawCrop();
});

els.cropCanvas.addEventListener('pointerdown', (event) => {
  crop.dragging = { x: event.clientX, y: event.clientY };
  els.cropCanvas.setPointerCapture(event.pointerId);
});

els.cropCanvas.addEventListener('pointermove', (event) => {
  if (!crop.dragging) return;
  // Le canvas est affiché plus petit que sa taille réelle : on convertit le déplacement.
  const ratio = els.cropCanvas.width / els.cropCanvas.getBoundingClientRect().width;
  crop.x += (event.clientX - crop.dragging.x) * ratio;
  crop.y += (event.clientY - crop.dragging.y) * ratio;
  crop.dragging = { x: event.clientX, y: event.clientY };
  drawCrop();
});

const stopDrag = () => {
  crop.dragging = null;
};
els.cropCanvas.addEventListener('pointerup', stopDrag);
els.cropCanvas.addEventListener('pointercancel', stopDrag);

els.cropCanvas.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault();
    crop.zoom = Math.min(4, Math.max(1, crop.zoom * (event.deltaY < 0 ? 1.06 : 1 / 1.06)));
    els.zoomRange.value = crop.zoom;
    drawCrop();
  },
  { passive: false }
);

els.cropCancel.addEventListener('click', () => els.cropDialog.close());

els.cropConfirm.addEventListener('click', () => {
  const person = crop.person;
  els.cropConfirm.disabled = true;
  els.cropCanvas.toBlob(
    async (blob) => {
      try {
        if (!blob) throw new Error("Impossible de préparer l'image.");
        const form = new FormData();
        form.append('photo', blob, 'photo.webp');
        const { url } = await api(`${base}/photos`, { method: 'POST', form });
        const wasClean = !dirty;
        person.photoUrl = url;
        els.cropDialog.close();
        if (wasClean && person.id && (await savePeople({ quiet: true }))) {
          toast('Photo enregistrée !', { type: 'success', icon: '📸' });
        } else {
          setDirty(true);
          renderPeople();
          toast('Photo prête : pense à enregistrer les participants.', { icon: '📸' });
        }
      } catch (err) {
        toast(err.message, { type: 'error' });
      } finally {
        els.cropConfirm.disabled = false;
      }
    },
    'image/webp',
    0.9
  );
});

// ---------- Lancer / réinitialiser ----------

function note(icon, text, tone = 'gold') {
  return h('div', { class: `note note--${tone}` }, h('span', { class: 'note__icon', 'aria-hidden': 'true' }, icon), h('p', {}, text));
}

function renderLaunch() {
  if (draw.status === 'draft') {
    const saved = draw.participants.length;
    fill(els.launchArea, 
      h(
        'p',
        { class: 'muted' },
        "Quand tout le monde est inscrit, lance le tirage ! Chacun aura une seule personne à gâter : personne ne se tire soi-même, et aucun duo ne se tire mutuellement."
      ),
      dirty ? note('💾', "Enregistre d'abord les participants.") : null,
      !dirty && saved < MIN_PARTICIPANTS
        ? note('👫', `Il faut au moins ${MIN_PARTICIPANTS} participants enregistrés.`)
        : null,
      h(
        'div',
        { class: 'actions' },
        h(
          'button',
          { type: 'button', class: 'btn btn-primary btn-lg', disabled: dirty || saved < MIN_PARTICIPANTS, onclick: start },
          '🎲 Lancer le tirage'
        )
      )
    );
    return;
  }

  const total = draw.participants.length;
  const drawn = draw.participants.filter((p) => p.hasDrawn).length;
  const waiting = draw.participants.filter((p) => !p.hasDrawn).map((p) => p.name);
  fill(els.launchArea, 
    h(
      'p',
      { class: 'big-number' },
      drawn === total ? '🎉 Tout le monde a découvert sa personne !' : `${drawn} sur ${total} ont découvert leur personne`
    ),
    h(
      'div',
      {
        class: 'progress',
        role: 'progressbar',
        'aria-valuemin': '0',
        'aria-valuemax': String(total),
        'aria-valuenow': String(drawn)
      },
      h('div', { class: 'progress__bar', style: `width:${Math.max(4, (drawn / total) * 100)}%` })
    ),
    waiting.length ? h('p', { class: 'muted' }, `Pas encore tiré : ${waiting.join(', ')}.`) : null,
    h(
      'div',
      { class: 'actions' },
      h(
        'a',
        { class: 'btn btn-gold', href: `/village.html?code=${encodeURIComponent(draw.publicCode)}`, target: '_blank', rel: 'noopener' },
        '🏘️ Voir le village'
      ),
      h('button', { type: 'button', class: 'btn btn-danger', onclick: reset }, '↺ Réinitialiser le tirage')
    )
  );
}

async function start() {
  const confirmed = await confirmDialog({
    title: 'Lancer le tirage ?',
    message: `Les ${draw.participants.length} participants vont former une grande ronde des cadeaux. Ensuite, il n'y aura plus qu'à partager le lien !`,
    confirmLabel: '🎲 Lancer !',
    icon: '🎲'
  });
  if (!confirmed) return;
  try {
    applyView(await api(`${base}/start`, { method: 'POST' }));
    confetti();
    toast('Tirage lancé ! Partage le lien aux copains.', { type: 'success', icon: '🎉' });
    $('linksCard').scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch (err) {
    toast(err.message, { type: 'error' });
  }
}

async function reset() {
  const drawn = draw.participants.filter((p) => p.hasDrawn).length;
  const confirmed = await confirmDialog({
    title: 'Réinitialiser le tirage ?',
    message:
      drawn > 0
        ? `${drawn} personne${drawn > 1 ? 's ont' : ' a'} déjà découvert son résultat : il ne sera plus valable et tout le monde devra refaire le tirage.`
        : 'Les attributions seront effacées. Les participants sont conservés.',
    confirmLabel: 'Réinitialiser',
    icon: '↺'
  });
  if (!confirmed) return;
  try {
    applyView(await api(`${base}/reset`, { method: 'POST' }), { keepPeople: dirty });
    toast('Tirage réinitialisé.', { icon: '↺' });
  } catch (err) {
    toast(err.message, { type: 'error' });
  }
}

// ---------- Liens ----------

function renderLinks() {
  const origin = window.location.origin;
  els.publicUrl.value = `${origin}/draw.html?code=${draw.publicCode}`;
  $('villageUrl').value = `${origin}/village.html?code=${draw.publicCode}`;
  els.adminUrl.value = `${origin}/admin.html?code=${draw.adminCode}`;
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-copy]');
  if (button) copyText($(button.dataset.copy).value);
});

// ---------- Archives ----------

function renderReveal() {
  if (draw.status !== 'ready') {
    fill(els.revealArea, 
      h(
        'p',
        { class: 'muted' },
        'Une fois le tirage lancé et les cadeaux offerts, tu pourras dévoiler à tout le monde qui offrait à qui.'
      )
    );
    return;
  }
  if (!draw.revealed) {
    fill(els.revealArea, 
      h(
        'p',
        { class: 'muted' },
        'Après la remise des cadeaux, dévoile qui offrait à qui : les résultats apparaîtront dans les archives, visibles par tout le monde.'
      ),
      h(
        'div',
        { class: 'actions' },
        h('button', { type: 'button', class: 'btn btn-gold', onclick: () => setRevealed(true) }, '📜 Dévoiler les résultats')
      )
    );
    return;
  }
  fill(els.revealArea, 
    note('✅', 'Les résultats sont visibles par tout le monde dans les archives.', 'green'),
    h(
      'div',
      { class: 'actions' },
      h('a', { class: 'btn btn-gold', href: `/archives.html?draw=${encodeURIComponent(draw.id)}` }, '📜 Voir dans les archives'),
      h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => setRevealed(false) }, '🙈 Masquer à nouveau')
    )
  );
}

async function setRevealed(revealed) {
  if (revealed) {
    const missing = draw.participants.filter((p) => !p.hasDrawn).length;
    const confirmed = await confirmDialog({
      title: 'Dévoiler les résultats ?',
      message:
        (missing > 0
          ? `Attention : ${missing} personne${missing > 1 ? 's n’ont' : ' n’a'} pas encore tiré ! `
          : '') + 'Tout le monde pourra voir qui a offert à qui. À faire après la remise des cadeaux !',
      confirmLabel: '📜 Dévoiler',
      icon: '📜',
      tone: 'gold'
    });
    if (!confirmed) return;
  }
  try {
    applyView(await api(`${base}/reveal`, { method: 'POST', body: { revealed } }), { keepPeople: dirty });
    if (revealed) confetti();
    toast(revealed ? 'Résultats dévoilés dans les archives !' : 'Résultats masqués.', {
      type: 'success',
      icon: revealed ? '📜' : '🙈'
    });
  } catch (err) {
    toast(err.message, { type: 'error' });
  }
}

load();
