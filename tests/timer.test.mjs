import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTimer, remaining, adjust, restFor } from '../js/core/timer.js';

test('remaining counts down from timestamps', () => {
  const t = startTimer(90, 1_000_000);
  assert.equal(remaining(t, 1_000_000), 90);
  assert.equal(remaining(t, 1_030_400), 60);
});
test('remaining after phone locked past the end is 0', () => assert.equal(remaining(startTimer(90, 0), 200_000), 0));
test('adjust +15 and -15 never below 0', () => {
  const t = startTimer(90, 0);
  assert.equal(remaining(adjust(t, 15, 0), 0), 105);
  assert.equal(remaining(adjust(startTimer(10, 0), -15, 0), 0), 0);
});
const w = { exercises: [{ planned: { restSet: 90, restAfter: 150 }, sets: [{}, {}, {}] }, { planned: { restSet: 60, restAfter: 120 }, sets: [{}] }] };
test('restFor between sets', () => assert.equal(restFor(w, 0, 0), 90));
test('restFor after last set', () => assert.equal(restFor(w, 0, 2), 150));
test('restFor single-set exercise', () => assert.equal(restFor(w, 1, 0), 120));
