const { randomInt } = require('node:crypto');

const MIN_PARTICIPANTS = 3;

// Mélange de Fisher-Yates avec un générateur cryptographique.
function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Vérifie qu'une attribution est valide :
 * - chaque participant offre à exactement une personne et reçoit d'exactement une personne ;
 * - personne ne se tire soi-même ;
 * - aucun couple ne se tire mutuellement (A -> B et B -> A).
 */
function validateAssignment(participantIds, map) {
  const ids = new Set(participantIds);
  const receivers = new Set();
  for (const giver of participantIds) {
    const receiver = map[giver];
    if (!ids.has(receiver)) throw new Error(`Attribution invalide pour ${giver}.`);
    if (receiver === giver) throw new Error('Un participant se serait tiré lui-même.');
    if (map[receiver] === giver) throw new Error('Deux participants se seraient tirés mutuellement.');
    if (receivers.has(receiver)) throw new Error('Une personne recevrait deux cadeaux.');
    receivers.add(receiver);
  }
}

/**
 * Génère l'attribution sous forme d'une seule grande boucle :
 * on mélange les participants puis chacun offre au suivant, le dernier au premier.
 * A -> B -> C -> ... -> A
 * Avec au moins 3 participants, il est impossible par construction de se tirer
 * soi-même ou de se tirer mutuellement.
 */
function generateAssignment(participantIds) {
  if (new Set(participantIds).size !== participantIds.length) {
    throw new Error('Participants en double.');
  }
  if (participantIds.length < MIN_PARTICIPANTS) {
    throw new Error(
      `Il faut au moins ${MIN_PARTICIPANTS} participants (à 2, les deux se tireraient forcément mutuellement).`
    );
  }
  const order = shuffle(participantIds);
  const map = {};
  for (let i = 0; i < order.length; i++) {
    map[order[i]] = order[(i + 1) % order.length];
  }
  validateAssignment(participantIds, map);
  return map;
}

module.exports = { MIN_PARTICIPANTS, generateAssignment, validateAssignment };
