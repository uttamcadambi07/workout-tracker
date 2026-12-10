import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startWorkout, logSet, addSet, removeSet, addExercise, removeExercise, swapExercise,
  finishWorkout, lastPerformance, applySwapToPlan } from '../js/core/workout.js';

const pe = (exerciseId, extra = {}) => ({ exerciseId, sets: 3, reps: { min: 8, max: 12 }, restSet: 90, restAfter: 120, ...extra });
const session = { id: 's1', name: 'Push', logged: true, exercises: [pe('barbell-bench-press', { weight: 60 }), pe('dumbbell-lateral-raise')] };
const plan = { id: 'p1', sessions: [session, { id: 's2', name: 'Pull', logged: true, exercises: [pe('barbell-bench-press')] }] };
const NOW = '2026-12-10T18:00:00.000Z';

test('startWorkout pre-fills sets from targets', () => {
  const w = startWorkout(plan, session, NOW);
  assert.equal(w.status, 'active');
  assert.equal(w.planId, 'p1');
  assert.equal(w.sessionName, 'Push');
  assert.equal(w.start, NOW);
  assert.equal(w.exercises.length, 2);
  assert.equal(w.exercises[0].sets.length, 3);
  assert.deepEqual(w.exercises[0].sets[0], { targetReps: { min: 8, max: 12 }, targetWeight: 60, reps: 12, weight: 60, done: false });
  assert.equal(w.exercises[1].sets[0].weight, null);
});
test('startWorkout for a non-logged session has no exercises', () => {
  const w = startWorkout(plan, { id: 's3', name: 'Pilates', logged: false, exercises: [] }, NOW);
  assert.equal(w.exercises.length, 0);
});
test('logSet stores actuals without mutating', () => {
  const w = startWorkout(plan, session, NOW);
  const w2 = logSet(w, 0, 1, { reps: 9, weight: 62.5 });
  assert.equal(w2.exercises[0].sets[1].reps, 9);
  assert.equal(w2.exercises[0].sets[1].weight, 62.5);
  assert.equal(w2.exercises[0].sets[1].done, true);
  assert.equal(w.exercises[0].sets[1].done, false);
});
test('addSet copies the last set targets and removeSet removes', () => {
  const w = addSet(startWorkout(plan, session, NOW), 0);
  assert.equal(w.exercises[0].sets.length, 4);
  assert.equal(w.exercises[0].sets[3].done, false);
  assert.equal(w.exercises[0].sets[3].weight, 60);
  assert.equal(removeSet(w, 0, 0).exercises[0].sets.length, 3);
});
test('addExercise and removeExercise', () => {
  const w = addExercise(startWorkout(plan, session, NOW), 'plank');
  assert.equal(w.exercises.length, 3);
  assert.equal(w.exercises[2].exerciseId, 'plank');
  assert.equal(w.exercises[2].sets.length, 3);
  assert.equal(removeExercise(w, 0).exercises[0].exerciseId, 'dumbbell-lateral-raise');
});
test('swapExercise keeps targets, records the original, clears weight on undone sets', () => {
  let w = logSet(startWorkout(plan, session, NOW), 0, 0, { reps: 10, weight: 60 });
  w = swapExercise(w, 0, 'dumbbell-bench-press');
  const ex = w.exercises[0];
  assert.equal(ex.exerciseId, 'dumbbell-bench-press');
  assert.equal(ex.swappedFrom, 'barbell-bench-press');
  assert.equal(ex.sets.length, 3);
  assert.equal(ex.sets[0].weight, 60);
  assert.equal(ex.sets[1].weight, null);
  assert.deepEqual(ex.sets[1].targetReps, { min: 8, max: 12 });
});
test('swapping twice keeps the very first original', () => {
  let w = swapExercise(startWorkout(plan, session, NOW), 0, 'dumbbell-bench-press');
  w = swapExercise(w, 0, 'machine-chest-press');
  assert.equal(w.exercises[0].swappedFrom, 'barbell-bench-press');
});
test('finishWorkout', () => {
  const w = finishWorkout(startWorkout(plan, session, NOW), '2026-12-10T18:45:00.000Z');
  assert.equal(w.status, 'done');
  assert.equal(w.end, '2026-12-10T18:45:00.000Z');
});
test('lastPerformance returns done sets from the latest done workout', () => {
  const a = finishWorkout(logSet(startWorkout(plan, session, '2026-12-01T18:00Z'), 0, 0, { reps: 8, weight: 55 }), '2026-12-01T19:00Z');
  const b = finishWorkout(logSet(startWorkout(plan, session, '2026-12-05T18:00Z'), 0, 0, { reps: 10, weight: 60 }), '2026-12-05T19:00Z');
  const active = logSet(startWorkout(plan, session, NOW), 0, 0, { reps: 1, weight: 1 });
  const last = lastPerformance('barbell-bench-press', [b, a, active]);
  assert.deepEqual(last.map(s => [s.reps, s.weight]), [[10, 60]]);
  assert.equal(lastPerformance('plank', [a, b]), null);
});
test('applySwapToPlan changes only that session', () => {
  const p = applySwapToPlan(plan, 's1', 'barbell-bench-press', 'dumbbell-bench-press');
  assert.equal(p.sessions[0].exercises[0].exerciseId, 'dumbbell-bench-press');
  assert.equal(p.sessions[1].exercises[0].exerciseId, 'barbell-bench-press');
  assert.equal(plan.sessions[0].exercises[0].exerciseId, 'barbell-bench-press');
});
import { editSet } from '../js/core/workout.js';
test('editSet changes values but not done state', () => {
  const w = startWorkout(plan, session, NOW);
  const w2 = editSet(w, 0, 0, { weight: 70 });
  assert.equal(w2.exercises[0].sets[0].weight, 70);
  assert.equal(w2.exercises[0].sets[0].done, false);
  assert.equal(w.exercises[0].sets[0].weight, 60);
});
import { defaultPlanned } from '../js/core/workout.js';
test('defaultPlanned gives three per-set targets (30 s holds for timed)', () => {
  assert.deepEqual(defaultPlanned('timed').targets, Array(3).fill({ reps: { min: 30, max: 30 }, weight: null }));
  assert.deepEqual(defaultPlanned('weight').targets, Array(3).fill({ reps: { min: 8, max: 12 }, weight: null }));
  assert.equal(defaultPlanned('weight').restSet, 90);
});
test('startWorkout uses each set\'s own target', () => {
  const pyramid = { exerciseId: 'dumbbell-bench-press', restSet: 90, restAfter: 120, targets: [
    { reps: { min: 8, max: 8 }, weight: 18 }, { reps: { min: 7, max: 7 }, weight: 20 }, { reps: { min: 5, max: 5 }, weight: 22 }] };
  const w = startWorkout(plan, { id: 's9', name: 'P', exercises: [pyramid] }, NOW);
  assert.deepEqual(w.exercises[0].sets.map(s => [s.reps, s.weight, s.targetWeight]), [[8, 18, 18], [7, 20, 20], [5, 22, 22]]);
});
test('swap clears target weights on sets not yet done', () => {
  const w = swapExercise(logSet(startWorkout(plan, session, NOW), 0, 0, { reps: 10, weight: 60 }), 0, 'dumbbell-bench-press');
  assert.equal(w.exercises[0].sets[0].targetWeight, 60);
  assert.equal(w.exercises[0].sets[1].targetWeight, undefined);
  assert.ok(w.exercises[0].planned.targets.every(t => t.weight === null));
});
