import { h, api, avatar, toast, copyText, timeUntilChristmas, treeSvg } from './festive.js';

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
