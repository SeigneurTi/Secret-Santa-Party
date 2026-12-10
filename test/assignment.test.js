const test = require('node:test');
const assert = require('node:assert/strict');
const { generateAssignment, validateAssignment } = require('../lib/assignment');

const ids = (n) => Array.from({ length: n }, (_, i) => `p${i}`);

test('aucun tirage de soi-même ni mutuel, sur de nombreux tirages', () => {
  for (let n = 3; n <= 12; n++) {
    for (let run = 0; run < 2000; run++) {
      const map = generateAssignment(ids(n));
      for (const giver of ids(n)) {
        assert.notEqual(map[giver], giver);
        assert.notEqual(map[map[giver]], giver, `tirage mutuel avec ${n} participants`);
      }
      assert.equal(new Set(Object.values(map)).size, n);
    }
  }
});

test('refuse moins de 3 participants', () => {
  assert.throws(() => generateAssignment(ids(2)));
  assert.throws(() => generateAssignment(ids(1)));
});

test('refuse les participants en double', () => {
  assert.throws(() => generateAssignment(['a', 'b', 'a']));
});

test('la validation détecte un tirage mutuel', () => {
  // Le cas de l'an dernier : A <-> B et C <-> D
  assert.throws(() => validateAssignment(['a', 'b', 'c', 'd'], { a: 'b', b: 'a', c: 'd', d: 'c' }), /mutuellement/);
});

test('chaque personne peut tomber sur chacune des autres', () => {
  const seen = new Set();
  for (let run = 0; run < 2000; run++) seen.add(generateAssignment(ids(5)).p0);
  assert.deepEqual([...seen].sort(), ['p1', 'p2', 'p3', 'p4']);
});
