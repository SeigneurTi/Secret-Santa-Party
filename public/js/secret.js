// « Ton secret » : la personne à gâter, sa liste d'envies et la tienne.
// Utilisé juste après le tirage et dans le village.
import { h, api, avatar, toast, formatBudget, christmasLabel } from './festive.js';

const WISHLIST_MAX = 1000;

function chip(text, extraClass = '') {
  return h('span', { class: `chip ${extraClass}`.trim() }, text);
}

export function secretCard({ data, budget, publicCode }) {
  const receiver = data.receiver;
  const budgetLabel = formatBudget(budget);
  let saved = data.participant.wishlist || '';

  const theirs = receiver.wishlist
    ? h('p', { class: 'wish__text' }, receiver.wishlist)
    : h(
        'p',
        { class: 'wish__empty' },
        `${receiver.name} n'a pas encore écrit sa liste. Repasse plus tard, elle apparaîtra ici !`
      );

  const textarea = h('textarea', {
    id: 'myWishlist',
    class: 'input',
    maxlength: String(WISHLIST_MAX),
    rows: '4',
    placeholder: 'Ex. : un bon livre, du chocolat noir, des chaussettes de Noël ridicules…'
  });
  textarea.value = saved;
  const counter = h('div', { class: 'counter' });
  const updateCounter = () => {
    counter.textContent = `${textarea.value.length} / ${WISHLIST_MAX}`;
  };
  textarea.addEventListener('input', updateCounter);
  updateCounter();

  const saveBtn = h('button', { type: 'button', class: 'btn btn-green' }, 'Enregistrer ma liste');

  async function save() {
    saveBtn.disabled = true;
    try {
      const result = await api(`/api/draws/${encodeURIComponent(publicCode)}/wishlist`, {
        method: 'PUT',
        body: { wishlist: textarea.value }
      });
      saved = result.wishlist;
      textarea.value = saved;
      updateCounter();
      toast("Liste d'envies enregistrée !", { type: 'success', icon: '✍️' });
      return true;
    } catch (err) {
      toast(err.message, { type: 'error' });
      return false;
    } finally {
      saveBtn.disabled = false;
    }
  }
  saveBtn.addEventListener('click', save);

  const node = h(
    'div',
    { class: 'secret' },
    h(
      'p',
      { class: 'result__kicker' },
      data.alreadyDrawn ? 'Pour rappel, tu es le Père Noël secret de…' : 'Tu es le Père Noël secret de…'
    ),
    h('div', { class: 'result__avatar' }, avatar(receiver, 140)),
    h('h2', { class: 'result__name' }, receiver.name),
    h('p', { class: 'result__secret' }, "🤫 Chut ! C'est ton secret."),
    h(
      'div',
      { class: 'chips' },
      budgetLabel ? chip(`💰 Budget : ${budgetLabel}`, 'chip--gold') : null,
      chip(`🎄 ${christmasLabel()}`, 'chip--green')
    ),
    h('div', { class: 'wish wish--theirs' }, h('h3', {}, `🎁 Les envies de ${receiver.name}`), theirs),
    h(
      'div',
      { class: 'wish' },
      h('h3', {}, h('label', { for: 'myWishlist' }, "✍️ Ta liste d'envies")),
      h('p', { class: 'muted', style: 'margin-bottom: 10px' }, 'Ton Père Noël secret la lira en découvrant ton prénom.'),
      textarea,
      counter,
      h('div', { class: 'actions' }, saveBtn)
    )
  );

  return { node, save, isDirty: () => textarea.value.trim() !== saved.trim() };
}
