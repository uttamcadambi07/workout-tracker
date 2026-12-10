import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessionStats, exerciseHistory, personalBests, newPersonalBests } from '../js/core/progress.js';

const set = (reps, weight, done = true, seconds) => ({ reps, weight, done, ...(seconds != null ? { seconds } : {}) });

test('volume is the sum of reps × kg over done sets', () => {
  const st = sessionStats([set(8, 18), set(7, 20), set(5, 22), set(10, 30, false)], 'weight');
  assert.equal(st.volume, 394);
  assert.equal(st.topWeight, 22);
  assert.equal(st.bestSet, 144);
});
test('sets with no weight add nothing to volume', () => assert.equal(sessionStats([set(10, null), set(8, 20)], 'weight').volume, 160));
test('reps-only volume is total reps', () => {
  const st = sessionStats([set(12, null), set(10, null)], 'reps');
  assert.deepEqual([st.volume, st.topWeight, st.bestSet], [22, null, 12]);
});
test('timed volume is total seconds', () => {
  const st = sessionStats([set(30, null, true, 45), set(30, null, true, 60)], 'timed');
  assert.deepEqual([st.volume, st.bestSet], [105, 60]);
});

const wk = (id, end, exerciseId, sets, status = 'done') => ({ id, end, status, exercises: [{ exerciseId, sets }] });
const ws = [
  wk('w2', '2026-12-05T19:00Z', 'bp', [set(8, 20), set(8, 20)]),
  wk('w1', '2026-12-01T19:00Z', 'bp', [set(8, 18), set(7, 20), set(5, 22)]),
  wk('w3', '2026-12-08T19:00Z', 'bp', [set(5, 25)]),
  wk('w4', '2026-12-09T19:00Z', 'bp', [set(5, 30, false)]),
  wk('w5', '2026-12-10T19:00Z', 'bp', [set(9, 99)], 'active'),
];

test('exerciseHistory: oldest first, finished workouts with done sets only', () => {
  const h = exerciseHistory('bp', ws, 'weight');
  assert.deepEqual(h.map(r => [r.workoutId, r.volume]), [['w1', 394], ['w2', 320], ['w3', 125]]);
});
test('personalBests picks the best of each record with the date first reached', () => {
  const pb = personalBests(exerciseHistory('bp', ws, 'weight'));
  assert.deepEqual(pb.volume, { value: 394, date: '2026-12-01T19:00Z' });
  assert.deepEqual(pb.topWeight, { value: 25, date: '2026-12-08T19:00Z' });
  assert.deepEqual(pb.bestSet, { value: 160, date: '2026-12-05T19:00Z' });
});
test('personalBests of no history is null', () => assert.equal(personalBests([]), null));
test('newPersonalBests compares a workout only with earlier ones', () => {
  const kind = () => 'weight';
  assert.deepEqual(newPersonalBests(ws.find(w => w.id === 'w3'), ws, kind), [{ exerciseId: 'bp', records: ['topWeight'] }]);
  assert.deepEqual(newPersonalBests(ws.find(w => w.id === 'w2'), ws, kind), [{ exerciseId: 'bp', records: ['bestSet'] }]);
  assert.deepEqual(newPersonalBests(ws.find(w => w.id === 'w1'), ws, kind), []);
});
