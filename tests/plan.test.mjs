import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReps, formatReps, nextSession, planStatus } from '../js/core/plan.js';

test('parseReps single number', () => assert.deepEqual(parseReps('10'), { min: 10, max: 10 }));
test('parseReps range', () => assert.deepEqual(parseReps('8-12'), { min: 8, max: 12 }));
test('parseReps rejects bad input', () => {
  assert.equal(parseReps('12-8'), null);
  assert.equal(parseReps(''), null);
  assert.equal(parseReps('abc'), null);
});
test('formatReps', () => {
  assert.equal(formatReps({ min: 10, max: 10 }), '10');
  assert.equal(formatReps({ min: 8, max: 12 }), '8-12');
});

const plan = { id: 'p1', sessions: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };
const done = (sessionId, end, planId = 'p1') => ({ planId, sessionId, end, status: 'done' });

test('nextSession: first session when nothing done', () => assert.equal(nextSession(plan, []).id, 'a'));
test('nextSession: after b comes c', () =>
  assert.equal(nextSession(plan, [done('a', '2026-12-01T10:00Z'), done('b', '2026-12-03T10:00Z')]).id, 'c'));
test('nextSession: wraps after last', () => assert.equal(nextSession(plan, [done('c', '2026-12-03T10:00Z')]).id, 'a'));
test('nextSession: one-session plan repeats', () =>
  assert.equal(nextSession({ id: 'p1', sessions: [{ id: 'x' }] }, [done('x', '2026-12-03T10:00Z')]).id, 'x'));
test('nextSession: ignores other plans and active workouts', () => {
  const ws = [done('a', '2026-12-01T10:00Z'), done('b', '2026-12-05T10:00Z', 'p2'), { planId: 'p1', sessionId: 'b', status: 'active' }];
  assert.equal(nextSession(plan, ws).id, 'b');
});
test('nextSession: empty plan gives null', () => assert.equal(nextSession({ id: 'p1', sessions: [] }, []), null));
test('nextSession: deleted session falls back to first', () =>
  assert.equal(nextSession(plan, [done('zzz', '2026-12-01T10:00Z')]).id, 'a'));

test('planStatus mid plan', () =>
  assert.deepEqual(planStatus({ startDate: '2026-12-01', weeks: 8 }, '2026-12-10'), { week: 2, totalWeeks: 8, finished: false }));
test('planStatus finished', () => assert.equal(planStatus({ startDate: '2026-12-01', weeks: 8 }, '2027-01-26').finished, true));
test('planStatus before start is week 1', () => assert.equal(planStatus({ startDate: '2026-12-20', weeks: 4 }, '2026-12-10').week, 1));
