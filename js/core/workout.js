// Workout logging. Every function returns a new workout; nothing is mutated.

export const DEFAULT_PLANNED = { sets: 3, reps: { min: 8, max: 12 }, restSet: 90, restAfter: 120 };

// Starting targets for a newly added exercise; timed ones (e.g. plank) get a 30 s hold.
export function defaultPlanned(kind) {
  if (kind === 'timed') return { sets: 3, reps: { min: 30, max: 30 }, restSet: 60, restAfter: 90 };
  return structuredClone(DEFAULT_PLANNED);
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clone = x => structuredClone(x);

function setFromTarget(planned) {
  const set = { targetReps: { ...planned.reps }, reps: planned.reps.max, weight: planned.weight ?? null, done: false };
  if (planned.weight != null) set.targetWeight = planned.weight;
  return set;
}

function exerciseFromPlan(planned) {
  return {
    exerciseId: planned.exerciseId,
    planned: clone(planned),
    sets: Array.from({ length: planned.sets }, () => setFromTarget(planned)),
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
    const fresh = last ? { ...clone(last), done: false } : setFromTarget(ex.planned);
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

export function addExercise(w, exerciseId, planned = DEFAULT_PLANNED) {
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
    planned: { ...ex.planned, exerciseId: newId, weight: null },
    // weights from a different exercise are meaningless, so clear them on sets not yet done
    sets: ex.sets.map(s => (s.done ? s : { ...s, weight: null })),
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
