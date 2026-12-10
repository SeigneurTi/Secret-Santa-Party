import { h, fill, api, avatar, toast, confetti, christmasLabel } from './festive.js';
import { WORLD, BAND, villageBackground, cornerSvg, snowbankSvg, updateClock, createFigure } from './village-art.js';
import { secretCard } from './secret.js';

const params = new URLSearchParams(window.location.search);
const publicCode = params.get('code');
// Arrivée juste après le tirage : le personnage fait son entrée dans le village.
const arriving = params.get('arrive') === '1';
if (arriving && publicCode) {
  history.replaceState(null, '', `/village.html?code=${encodeURIComponent(publicCode)}`);
}

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SEEN_KEY = `pns_village_${publicCode}`;
const FULL_KEY = `pns_village_full_${publicCode}`;
const SPEED = 85; // unités du décor par seconde
const POLL_MS = 8000;

const CHATTER = [
  'Joyeux Noël ! 🎄',
  'Ho ho ho ! 🎅',
  "Chut… c'est un secret 🤫",
  "Qui m'a pioché ? 🤔",
  "J'ai déjà une idée de cadeau 😏",
  'Un vin chaud ? 🍷',
  'Il neige ! ❄️',
  'Vivement le 25 ! 🎁',
  'On fait un bonhomme de neige ? ⛄',
  "Tu as écrit ta liste d'envies ? ✍️",
  "J'adore ce village ! ✨",
  "Quelqu'un a vu mon renne ? 🦌",
  'Encore un pain d’épices ? 🍪'
];
const ALONE = ["Il y a quelqu'un ? 👀", 'Premier arrivé, premier servi ! 🥇', "J'attends les copains… ⏳", 'Youhou ! Les copains ? 📣'];

const $ = (id) => document.getElementById(id);
const els = {
  title: $('villageTitle'),
  chips: $('villageChips'),
  banner: $('revealedBanner'),
  bannerLink: $('revealedLink'),
  errorCard: $('errorCard'),
  errorText: $('errorText'),
  frame: $('villageFrame'),
  scene: $('scene'),
  bg: $('villageBg'),
  people: $('villagePeople'),
  labels: $('villageLabels'),
  status: $('villageStatus'),
  hint: $('villageHint'),
  joinCard: $('joinCard'),
  joinIcon: $('joinIcon'),
  joinTitle: $('joinTitle'),
  joinText: $('joinText'),
  joinActions: $('joinActions'),
  joinLink: $('joinLink'),
  secretCard: $('secretCard'),
  secretBtn: $('showSecretBtn'),
  secretBody: $('secretBody'),
  residentsCard: $('residentsCard'),
  residents: $('residents'),
  awaiting: $('awaiting')
};

let draw = null;
const villagers = new Map();
const view = { s: 1, ox: 0, oy: 0, minX: 0, maxX: WORLD.w, boost: 1 };
let loopId = null;
let last = 0;
let pollTimer = null;
let failures = 0;
let secret = null;
let hintTimer = null;

const rand = (min, max) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// ---------- Repère du décor ----------

function measure() {
  const W = els.scene.clientWidth;
  const H = els.scene.clientHeight;
  const s = Math.max(W / WORLD.w, H / WORLD.h);
  view.W = W;
  view.s = s;
  view.ox = (W - WORLD.w * s) / 2;
  view.oy = H - WORLD.h * s;
  view.boost = W < 640 ? 1.2 : 1;
  const margin = 72;
  view.minX = Math.max(margin, -view.ox / s + margin);
  view.maxX = Math.min(WORLD.w - margin, (W - view.ox) / s - margin);
}

// Plus on est devant, plus on est grand.
function scaleAt(y) {
  const depth = clamp((y - BAND.top) / (BAND.bottom - BAND.top), 0, 1);
  return view.s * view.boost * (0.84 + 0.22 * depth);
}

function place(v) {
  const X = view.ox + v.x * view.s;
  const Y = view.oy + v.y * view.s;
  const k = scaleAt(v.y);
  v.el.style.transform = `translate(${X.toFixed(1)}px, ${Y.toFixed(1)}px) translate(-50%, -100%) scale(${k.toFixed(3)})`;
  v.el.style.zIndex = String(Math.round(v.y));
  v.label.style.transform = `translate(${X.toFixed(1)}px, ${(Y - 160 * k).toFixed(1)}px) translate(-50%, -100%)`;
  v.label.style.zIndex = String(Math.round(v.y));
  // Une bulle près du bord se décale pour rester entière ; sa pointe vise toujours la tête.
  if (!v.bubble.hidden) {
    const half = v.bubbleWidth / 2 + 6;
    const shift = half * 2 < view.W ? clamp(X, half, view.W - half) - X : 0;
    v.bubble.style.setProperty('--shift', `${shift.toFixed(1)}px`);
  }
}

// ---------- Habitants ----------

function myVillager() {
  for (const v of villagers.values()) if (v.me && !v.leaving) return v;
  return null;
}

function addVillager(person, index, spot) {
  const me = person.id === draw.meId;
  const el = createFigure(person, index, { me });
  const bubble = h('span', { class: 'village-label__bubble', hidden: true });
  const label = h(
    'div',
    { class: `village-label${me ? ' is-me' : ''}` },
    bubble,
    h('span', { class: 'village-label__tag' }, me ? `⭐ ${person.name}` : person.name)
  );
  const v = { id: person.id, person, index, me, el, label, bubble, x: spot.x, y: spot.y, target: null, dir: 1 };
  el.style.setProperty('--delay', `${(-Math.random() * 3).toFixed(2)}s`);
  el.addEventListener('click', (event) => {
    event.stopPropagation();
    poke(v);
  });
  els.people.append(el);
  els.labels.append(label);
  villagers.set(person.id, v);
  place(v);
  return v;
}

function removeVillager(v) {
  clearTimeout(v.timer);
  clearTimeout(v.sayTimer);
  clearTimeout(v.moveTimer);
  v.el.remove();
  v.label.remove();
  if (villagers.get(v.id) === v) villagers.delete(v.id);
}

function setDir(v, dir) {
  v.dir = dir;
  v.el.style.setProperty('--dir', String(dir));
}

function walkTo(v, x, y, then) {
  clearTimeout(v.timer);
  if (Math.abs(x - v.x) > 2) setDir(v, x > v.x ? 1 : -1);
  if (reduceMotion) {
    v.x = x;
    v.y = y;
    v.target = null;
    place(v);
    if (then) then(v);
    else if (!v.me) scheduleWander(v);
    return;
  }
  v.target = { x, y, then };
  v.el.classList.add('is-walking');
  if (loopId == null) {
    last = performance.now();
    loopId = requestAnimationFrame(frame);
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const v of [...villagers.values()]) {
    if (!v.target) continue;
    const dx = v.target.x - v.x;
    const dy = v.target.y - v.y;
    const dist = Math.hypot(dx, dy);
    const step = SPEED * dt;
    if (dist <= step) {
      const then = v.target.then;
      v.x = v.target.x;
      v.y = v.target.y;
      v.target = null;
      v.el.classList.remove('is-walking');
      place(v);
      if (then) then(v);
      else if (!v.me) scheduleWander(v);
    } else {
      v.x += (dx / dist) * step;
      v.y += (dy / dist) * step;
      place(v);
    }
  }
  const moving = [...villagers.values()].some((v) => v.target);
  loopId = moving ? requestAnimationFrame(frame) : null;
}

// Un endroit libre de la place, loin des autres habitants (front : au premier rang)
function freeSpot(v = null, { range = Infinity, front = false } = {}) {
  const center = v ? v.x : (view.minX + view.maxX) / 2;
  let minX = Math.max(view.minX, center - range);
  let maxX = Math.min(view.maxX, center + range);
  if (minX >= maxX) {
    minX = view.minX;
    maxX = view.maxX;
  }
  const minY = front ? (BAND.top + BAND.bottom) / 2 : BAND.top;
  let best = null;
  for (let i = 0; i < 16; i++) {
    const p = { x: rand(minX, maxX), y: rand(minY, BAND.bottom) };
    let clearance = Infinity;
    for (const other of villagers.values()) {
      if (other === v || other.leaving) continue;
      // Les personnages sont plus hauts que larges : c'est l'écart horizontal qui évite qu'ils se cachent.
      const ref = other.target || other;
      clearance = Math.min(clearance, Math.hypot(ref.x - p.x, (ref.y - p.y) * 0.5));
    }
    if (!best || clearance > best.clearance) best = { ...p, clearance };
    if (clearance > 120) break;
  }
  return best;
}

function scheduleWander(v) {
  clearTimeout(v.timer);
  if (reduceMotion || v.me || v.leaving) return;
  v.timer = setTimeout(() => {
    if (!villagers.has(v.id) || v.leaving || v.target) return;
    const spot = freeSpot(v, { range: 240 });
    walkTo(v, spot.x, spot.y);
  }, rand(2500, 9000));
}

function say(v, text, ms = 3400) {
  clearTimeout(v.sayTimer);
  v.bubble.textContent = text;
  v.bubble.hidden = false;
  v.bubble.classList.remove('is-in');
  v.bubbleWidth = v.bubble.offsetWidth;
  v.bubble.classList.add('is-in');
  place(v);
  v.sayTimer = setTimeout(() => {
    v.bubble.hidden = true;
  }, ms);
}

function gesture(v, className, ms) {
  v.el.classList.remove(className);
  void v.el.offsetWidth;
  v.el.classList.add(className);
  setTimeout(() => v.el.classList.remove(className), ms);
}

const wave = (v) => gesture(v, 'is-waving', 1700);
const hop = (v) => gesture(v, 'is-hopping', 1000);

function poke(v) {
  wave(v);
  if (v.me) say(v, pick(["C'est moi ! 😄", 'Coucou ! 👋', 'Joyeux Noël ! 🎄']));
  else say(v, Math.random() < 0.5 ? `Coucou, c'est ${v.person.name} ! 👋` : pick(CHATTER));
}

function others(v) {
  return [...villagers.values()].filter((o) => o !== v && !o.leaving && !o.entering);
}

// Un habitant entre dans le village par un côté de la place
function enter(person, index, { isMe = false, delay = 0, announce = true } = {}) {
  const fromLeft = isMe || Math.random() < 0.5;
  const spot = freeSpot(null, { front: isMe });
  const v = addVillager(person, index, { x: fromLeft ? view.minX - 150 : view.maxX + 150, y: spot.y });
  v.entering = true;
  setDir(v, fromLeft ? 1 : -1);
  v.moveTimer = setTimeout(() => {
    walkTo(v, spot.x, spot.y, () => {
      v.entering = false;
      welcome(v, announce);
      if (!v.me) scheduleWander(v);
    });
  }, delay);
  return v;
}

function welcome(v, announce) {
  const crowd = others(v);
  if (v.me) {
    hop(v);
    if (announce) toast(`Bienvenue au village, ${v.person.name} !`, { type: 'success', icon: '🏘️' });
    const rect = v.el.getBoundingClientRect();
    confetti({ x: rect.left + rect.width / 2, y: rect.top, count: 90 });
    setTimeout(() => say(v, crowd.length ? 'Coucou tout le monde ! 👋' : "Il y a quelqu'un ? 👀"), 600);
  } else {
    wave(v);
    if (announce) toast(`${v.person.name} vient de rejoindre le village !`, { type: 'success', icon: '🎉' });
  }
  crowd.forEach((o, i) => setTimeout(() => wave(o), 200 + i * 120));
  if (crowd.length) {
    const host = pick(crowd);
    setTimeout(() => say(host, `Bienvenue ${v.person.name} ! 🎉`), v.me ? 2200 : 900);
  }
}

// Quelqu'un quitte le village (prénom débloqué par l'organisateur, tirage réinitialisé…)
function leave(v) {
  v.leaving = true;
  clearTimeout(v.timer);
  clearTimeout(v.moveTimer);
  v.bubble.hidden = true;
  const exitX = v.x < (view.minX + view.maxX) / 2 ? view.minX - 160 : view.maxX + 160;
  walkTo(v, exitX, v.y, () => removeVillager(v));
}

function chatter() {
  if (document.hidden) return;
  const present = [...villagers.values()].filter((v) => !v.leaving && !v.entering);
  const quiet = present.filter((v) => v.bubble.hidden);
  if (present.length === 1 && present[0].me) {
    if (quiet.length && Math.random() < 0.45) say(present[0], pick(ALONE));
    return;
  }
  const talkers = quiet.filter((v) => !v.me);
  if (talkers.length && Math.random() < 0.7) say(pick(talkers), pick(CHATTER));
}

// ---------- Se promener ----------

function showMarker(x, y) {
  const marker = h('span', {
    class: 'village__marker',
    style: `left:${(view.ox + x * view.s).toFixed(1)}px;top:${(view.oy + y * view.s).toFixed(1)}px`
  });
  els.people.append(marker);
  setTimeout(() => marker.remove(), 700);
}

function hideHint() {
  clearTimeout(hintTimer);
  els.hint.hidden = true;
}

els.scene.addEventListener('click', (event) => {
  const me = myVillager();
  if (!me || me.entering) return;
  const rect = els.scene.getBoundingClientRect();
  const x = clamp((event.clientX - rect.left - view.ox) / view.s, view.minX, view.maxX);
  const y = clamp((event.clientY - rect.top - view.oy) / view.s, BAND.top, BAND.bottom);
  showMarker(x, y);
  walkTo(me, x, y);
  hideHint();
});

els.scene.addEventListener('keydown', (event) => {
  const me = myVillager();
  const moves = { ArrowLeft: [-70, 0], ArrowRight: [70, 0], ArrowUp: [0, -28], ArrowDown: [0, 28] };
  const move = moves[event.key];
  if (!me || me.entering || !move) return;
  event.preventDefault();
  const from = me.target || me;
  walkTo(me, clamp(from.x + move[0], view.minX, view.maxX), clamp(from.y + move[1], BAND.top, BAND.bottom));
  hideHint();
});

// ---------- État du tirage ----------

function loadSeen() {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    return raw ? new Set(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function saveSeen(ids) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...ids]));
  } catch {
    // stockage indisponible (navigation privée) : tant pis
  }
}

function listNames(names) {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`;
}

function applyState(fresh, { first = false } = {}) {
  draw = fresh;
  const ready = draw.status === 'ready';
  const residents = ready ? draw.participants.filter((p) => p.hasDrawn) : [];
  const residentIds = new Set(residents.map((p) => p.id));

  for (const v of [...villagers.values()]) {
    if (!residentIds.has(v.id) && !v.leaving) leave(v);
  }

  const seen = first ? loadSeen() : null;
  const arrivals = [];
  draw.participants.forEach((person, index) => {
    if (!residentIds.has(person.id)) return;
    const isMe = person.id === draw.meId;
    const existing = villagers.get(person.id);
    if (existing && !existing.leaving) {
      const changed =
        existing.me !== isMe || existing.person.name !== person.name || existing.person.photoUrl !== person.photoUrl;
      if (changed) {
        const spot = { x: existing.x, y: existing.y };
        removeVillager(existing);
        const v = addVillager(person, index, spot);
        if (!v.me) scheduleWander(v);
      }
      return;
    }
    if (existing) removeVillager(existing);

    const isNew = first ? (isMe ? arriving : seen !== null && !seen.has(person.id)) : true;
    if (isNew) {
      arrivals.push({ person, index, isMe });
    } else {
      const v = addVillager(person, index, freeSpot(null, { front: isMe }));
      if (!v.me) scheduleWander(v);
    }
  });

  // Le personnage de l'appareil entre en premier, les autres suivent.
  arrivals.sort((a, b) => Number(b.isMe) - Number(a.isMe));
  const groupToast = first && arrivals.some((a) => !a.isMe);
  arrivals.forEach((a, i) => {
    enter(a.person, a.index, { isMe: a.isMe, delay: (first ? 500 : 0) + i * 900, announce: a.isMe || !groupToast });
  });
  if (groupToast) {
    const names = arrivals.filter((a) => !a.isMe).map((a) => a.person.name);
    const verb = names.length > 1 ? 'ont rejoint' : 'a rejoint';
    setTimeout(() => toast(`Depuis ta dernière visite, ${listNames(names)} ${verb} le village !`, { icon: '🏘️' }), 900);
  }

  if (first && draw.meId && !arriving) {
    const me = myVillager();
    if (me) setTimeout(() => say(me, pick(['Me revoilà ! 👋', 'Coucou ! 👋'])), 900);
  }

  saveSeen(residentIds);
  render(residents);

  const total = draw.participants.length;
  if (ready && !draw.revealed && total > 0 && residents.length === total && !localStorage.getItem(FULL_KEY)) {
    localStorage.setItem(FULL_KEY, '1');
    setTimeout(() => {
      confetti();
      toast('Tout le monde est arrivé au village !', { type: 'success', icon: '🎉' });
      for (const v of villagers.values()) hop(v);
    }, first ? 2600 : 1400);
  }
}

// ---------- Affichage autour du village ----------

function chip(text) {
  return h('span', { class: 'chip' }, text);
}

function since(iso) {
  if (!iso) return 'au village';
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (minutes < 2) return "vient d'arriver";
  if (minutes < 60) return `là depuis ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `là depuis ${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'là depuis hier' : `là depuis ${days} jours`;
}

function render(residents) {
  const total = draw.participants.length;
  const ready = draw.status === 'ready';
  const me = draw.participants.find((p) => p.id === draw.meId);
  const full = total > 0 && residents.length === total;
  const waiting = ready && !draw.revealed ? draw.participants.filter((p) => !p.hasDrawn) : [];

  document.title = `Le village · ${draw.title} 🏘️`;
  els.title.textContent = draw.title;
  fill(els.chips, chip(`🏘️ ${residents.length} / ${total} au village`), chip(`🎄 ${christmasLabel()}`));

  if (draw.revealed) {
    els.bannerLink.href = `/archives.html?draw=${encodeURIComponent(draw.id)}`;
    els.banner.hidden = false;
  }

  let status;
  if (!ready) status = "⏳ Le tirage n'est pas encore lancé : le village attend ses habitants.";
  else if (draw.revealed) status = '🎁 Les secrets sont dévoilés : joyeux Noël au village !';
  else if (residents.length === 0) status = '❄️ Le village est encore vide… Qui viendra en premier ?';
  else if (full) status = '🎉 Tout le monde est au village ! Rendez-vous le 25 décembre.';
  else if (me && residents.length === 1) status = "Pour l'instant, il n'y a que toi au village… Les copains arrivent dès qu'ils ont pioché !";
  else status = `🏘️ ${residents.length} sur ${total} au village`;
  els.status.textContent = status;

  els.scene.classList.toggle('has-me', Boolean(me));
  els.scene.setAttribute(
    'aria-label',
    me
      ? 'Le village de Noël. Touche la neige, ou utilise les flèches du clavier, pour déplacer ton personnage.'
      : 'Le village de Noël'
  );

  // Rejoindre le village. Quand tout le monde a pioché, il ne reste rien à piocher : un copain qui ne se
  // voit pas ici regarde sans doute depuis un autre appareil que celui qui a servi au tirage.
  els.joinCard.hidden = !ready || Boolean(me) || draw.revealed;
  els.joinActions.hidden = full;
  els.joinLink.href = `/draw.html?code=${encodeURIComponent(publicCode)}`;
  els.joinIcon.textContent = full ? '👀' : '🎁';
  els.joinTitle.textContent = full ? 'Tu ne te vois pas au village ?' : 'Rejoins le village !';
  els.joinText.textContent = full
    ? "Tout le monde a déjà pioché. Ton personnage t'attend sur l'appareil qui t'a servi à piocher. Si tu l'as changé, l'organisateur peut te débloquer pour que tu pioches à nouveau ici : tu retrouveras la même personne à gâter."
    : residents.length
      ? `${listNames(residents.map((p) => p.name))} ${residents.length > 1 ? 'sont déjà là' : 'est déjà là'} ! Pioche ton prénom pour découvrir ton secret… et rejoindre le village avec ta photo.`
      : 'Pioche ton prénom pour découvrir ton secret… et rejoindre le village avec ta photo.';

  // Revoir son secret
  els.secretCard.hidden = !me;
  if (!me && secret) {
    secret = null;
    fill(els.secretBody);
    els.secretBody.hidden = true;
    els.secretBtn.textContent = '🎁 Revoir mon secret';
  }

  // Habitants et retardataires
  els.residentsCard.hidden = !ready;
  const sorted = [...residents].sort(
    (a, b) => (a.drawnAt ? Date.parse(a.drawnAt) : Infinity) - (b.drawnAt ? Date.parse(b.drawnAt) : Infinity)
  );
  fill(
    els.residents,
    sorted.length
      ? sorted.map((p, i) =>
          h(
            'li',
            { class: `resident${p.id === draw.meId ? ' is-me' : ''}` },
            avatar(p, 44),
            h(
              'div',
              {},
              h('div', { class: 'resident__name' }, p.name, p.id === draw.meId ? ' (toi)' : '', i === 0 && p.drawnAt ? ' 🥇' : ''),
              h('div', { class: 'resident__since' }, since(p.drawnAt))
            )
          )
        )
      : h('li', { class: 'resident resident--empty' }, 'Personne pour l’instant…')
  );
  fill(
    els.awaiting,
    waiting.length
      ? [
          h('h3', {}, '⏳ On attend encore'),
          h(
            'div',
            { class: 'awaiting__list' },
            waiting.map((p) => h('span', { class: 'awaiting__person' }, avatar(p, 30), p.name))
          )
        ]
      : null
  );
}

els.secretBtn.addEventListener('click', async () => {
  if (secret) {
    if (secret.isDirty() && !(await secret.save())) return;
    secret = null;
    fill(els.secretBody);
    els.secretBody.hidden = true;
    els.secretBtn.textContent = '🎁 Revoir mon secret';
    return;
  }
  els.secretBtn.disabled = true;
  try {
    const data = await api(`/api/draws/${encodeURIComponent(publicCode)}/me`);
    secret = secretCard({ data, budget: draw.budget, publicCode });
    fill(els.secretBody, secret.node);
    els.secretBody.hidden = false;
    els.secretBtn.textContent = '🙈 Cacher mon secret';
  } catch (err) {
    toast(err.message, { type: 'error' });
  } finally {
    els.secretBtn.disabled = false;
  }
});

window.addEventListener('beforeunload', (event) => {
  if (secret?.isDirty()) event.preventDefault();
});

// ---------- Chargement et mises à jour ----------

function showError(message) {
  els.title.textContent = 'Oups !';
  els.errorText.textContent = message;
  els.errorCard.hidden = false;
}

function schedulePoll(delay = POLL_MS) {
  clearTimeout(pollTimer);
  if (document.hidden) return;
  pollTimer = setTimeout(poll, delay);
}

async function poll() {
  clearTimeout(pollTimer);
  try {
    const fresh = await api(`/api/draws/by-public/${encodeURIComponent(publicCode)}`);
    failures = 0;
    applyState(fresh);
  } catch {
    failures++;
  }
  schedulePoll(failures ? Math.min(60000, POLL_MS * 2 ** failures) : POLL_MS);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearTimeout(pollTimer);
  else if (draw) poll();
});

async function load() {
  if (!publicCode) {
    showError('Il manque le code du tirage dans le lien.');
    return;
  }
  let fresh;
  try {
    fresh = await api(`/api/draws/by-public/${encodeURIComponent(publicCode)}`);
  } catch (err) {
    showError(err.status === 404 ? "Vérifie que tu utilises bien le lien envoyé par l'organisateur." : err.message);
    return;
  }

  els.bg.innerHTML = villageBackground();
  $('cornerLeft').innerHTML = cornerSvg();
  $('cornerRight').innerHTML = cornerSvg();
  els.scene.insertAdjacentHTML('beforeend', snowbankSvg());
  els.frame.hidden = false;
  measure();
  new ResizeObserver(() => {
    measure();
    for (const v of villagers.values()) {
      if (!v.entering && !v.leaving) {
        v.x = clamp(v.x, view.minX, view.maxX);
        if (v.target) v.target.x = clamp(v.target.x, view.minX, view.maxX);
      }
      place(v);
    }
  }).observe(els.scene);

  applyState(fresh, { first: true });

  if (fresh.meId) {
    els.hint.hidden = false;
    hintTimer = setTimeout(hideHint, 9000);
  }
  updateClock(els.bg);
  setInterval(() => updateClock(els.bg), 20000);
  setInterval(chatter, 5200);
  schedulePoll();
}

load();
