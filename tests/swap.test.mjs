import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY, MUSCLES, EQUIPMENT } from '../js/core/library.js';
import { alternatives } from '../js/core/swap.js';

test('library is large with unique ids', () => {
  assert.ok(LIBRARY.length >= 90, `only ${LIBRARY.length}`);
  assert.equal(new Set(LIBRARY.map(e => e.id)).size, LIBRARY.length);
});
test('library tags are valid', () => {
  for (const e of LIBRARY) {
    assert.ok(MUSCLES.includes(e.primary), `${e.id} primary ${e.primary}`);
    e.secondary.forEach(m => assert.ok(MUSCLES.includes(m), `${e.id} secondary ${m}`));
    e.equipment.forEach(q => assert.ok(EQUIPMENT.includes(q), `${e.id} equipment ${q}`));
    assert.ok(['weight', 'reps', 'timed'].includes(e.kind), e.id);
  }
});
test('every muscle group has at least 3 exercises', () => {
  for (const m of MUSCLES.filter(m => m !== 'full body'))
    assert.ok(LIBRARY.filter(e => e.primary === m).length >= 3, m);
});
test('alternatives share primary muscle and exclude the original', () => {
  const alts = alternatives('barbell-bench-press', LIBRARY, []);
  assert.ok(alts.length > 0);
  assert.ok(alts.every(e => e.primary === 'chest'));
  assert.ok(!alts.some(e => e.id === 'barbell-bench-press'));
});
test('alternatives hide busy equipment', () => {
  const alts = alternatives('barbell-bench-press', LIBRARY, ['barbell']);
  assert.ok(alts.length > 0);
  assert.ok(alts.every(e => !e.equipment.includes('barbell')));
});
test('alternatives sorted by name', () => {
  const names = alternatives('barbell-bench-press', LIBRARY, []).map(e => e.name);
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)));
});
test('unknown id gives no alternatives', () => assert.deepEqual(alternatives('nope', LIBRARY, []), []));
