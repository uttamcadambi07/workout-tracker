// Workout logging. Every function returns a new workout; nothing is mutated.
import { targetsOf } from './plan.js';

// Starting targets for a newly added exercise: 3 sets of 8-12, or 3 × 30 s holds for timed ones.
export function defaultPlanned(kind) {
  const reps = kind === 'timed' ? { min: 30, max: 30 } : { min: 8, max: 12 };
  return {
    targets: Array.from({ length: 3 }, () => ({ reps: { ...reps }, weight: null })),
    restSet: kind === 'timed' ? 60 : 90,
    restAfter: kind === 'timed' ? 90 : 120,
  };
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clone = x => structuredClone(x);

function setFromTarget(target) {
  const set = { targetReps: { ...target.reps }, reps: target.reps.max, weight: target.weight ?? null, done: false };
  if (target.weight != null) set.targetWeight = target.weight;
  return set;
}

function exerciseFromPlan(planned) {
  return {
    exerciseId: planned.exerciseId,
    planned: clone(planned),
    sets: targetsOf(planned).map(setFromTarget),
  };
}

export function startWorkout(plan, session, now) {
  const exercises = session.logged === false ? [] : session.exercises.map(exerciseFromPlan);
  return {
    id: newId(),
    planId: plan.id,
    sessionId: session.id,
    sessionName: session.name,
    logged: session.logged !== false,
    start: now,
    exercises,
    status: 'active',
  };
}

function updateExercise(w, exIdx, fn) {
  const copy = clone(w);
  copy.exercises[exIdx] = fn(copy.exercises[exIdx]);
  return copy;
}

export function logSet(w, exIdx, setIdx, actual) {
  return updateExercise(w, exIdx, ex => {
    ex.sets[setIdx] = { ...ex.sets[setIdx], ...actual, done: true };
    return ex;
  });
}

export function editSet(w, exIdx, setIdx, values) {
  return updateExercise(w, exIdx, ex => {
    ex.sets[setIdx] = { ...ex.sets[setIdx], ...values };
    return ex;
  });
}

export function unlogSet(w, exIdx, setIdx) {
  return updateExercise(w, exIdx, ex => {
    ex.sets[setIdx] = { ...ex.sets[setIdx], done: false };
    return ex;
  });
}

export function addSet(w, exIdx) {
  return updateExercise(w, exIdx, ex => {
    const last = ex.sets[ex.sets.length - 1];
    const fresh = last ? { ...clone(last), done: false } : setFromTarget(targetsOf(ex.planned)[0] ?? { reps: { min: 10, max: 10 }, weight: null });
    ex.sets.push(fresh);
    return ex;
  });
}

export function removeSet(w, exIdx, setIdx) {
  return updateExercise(w, exIdx, ex => {
    ex.sets.splice(setIdx, 1);
    return ex;
  });
}

export function addExercise(w, exerciseId, planned = defaultPlanned('weight')) {
  const copy = clone(w);
  copy.exercises.push(exerciseFromPlan({ ...clone(planned), exerciseId }));
  return copy;
}

export function removeExercise(w, exIdx) {
  const copy = clone(w);
  copy.exercises.splice(exIdx, 1);
  return copy;
}

export function swapExercise(w, exIdx, newId) {
  return updateExercise(w, exIdx, ex => ({
    ...ex,
    exerciseId: newId,
    swappedFrom: ex.swappedFrom ?? ex.exerciseId,
    planned: { ...ex.planned, exerciseId: newId, weight: null, targets: targetsOf(ex.planned).map(t => ({ ...t, weight: null })) },
    // weights from a different exercise are meaningless, so clear them on sets not yet done
    sets: ex.sets.map(s => {
      if (s.done) return s;
      const { targetWeight, ...rest } = s;
      return { ...rest, weight: null };
    }),
  }));
}

export function finishWorkout(w, now) {
  return { ...clone(w), status: 'done', end: now };
}

// Sets actually done the last time this exercise appeared in a finished workout.
export function lastPerformance(exerciseId, workouts) {
  const done = workouts
    .filter(w => w.status === 'done')
    .sort((a, b) => (a.end < b.end ? 1 : -1));
  for (const w of done) {
    const ex = w.exercises.find(e => e.exerciseId === exerciseId);
    if (ex) {
      const sets = ex.sets.filter(s => s.done);
      if (sets.length) return sets;
    }
  }
  return null;
}

export function applySwapToPlan(plan, sessionId, oldId, newId) {
  const copy = clone(plan);
  const session = copy.sessions.find(s => s.id === sessionId);
  if (session) for (const pe of session.exercises) if (pe.exerciseId === oldId) pe.exerciseId = newId;
  return copy;
}
