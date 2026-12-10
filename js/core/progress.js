// Progress maths: volume per session and personal bests for an exercise.
//   weight exercises: volume = sum of reps × kg; bestSet = best single reps × kg
//   reps-only:        volume = total reps;       bestSet = most reps in one set
//   timed:            volume = total seconds;    bestSet = longest hold

const setScore = (s, kind) => {
  if (kind === 'timed') return s.seconds ?? 0;
  if (kind === 'reps') return s.reps ?? 0;
  return s.reps != null && s.weight != null ? s.reps * s.weight : 0;
};

export function sessionStats(sets, kind) {
  const done = sets.filter(s => s.done);
  const scores = done.map(s => setScore(s, kind));
  const weights = done.map(s => s.weight).filter(w => w != null);
  return {
    volume: scores.reduce((a, b) => a + b, 0),
    topWeight: kind === 'weight' && weights.length ? Math.max(...weights) : null,
    bestSet: scores.length ? Math.max(...scores) : 0,
  };
}

// One row per finished workout that has done sets of this exercise, oldest first.
export function exerciseHistory(exerciseId, workouts, kind) {
  return workouts
    .filter(w => w.status === 'done')
    .sort((a, b) => (a.end < b.end ? -1 : 1))
    .flatMap(w => {
      const sets = w.exercises.filter(e => e.exerciseId === exerciseId).flatMap(e => e.sets).filter(s => s.done);
      if (!sets.length) return [];
      return [{ workoutId: w.id, date: w.end, sets, ...sessionStats(sets, kind) }];
    });
}

const RECORDS = ['volume', 'topWeight', 'bestSet'];

export function personalBests(history) {
  if (!history.length) return null;
  const pb = {};
  for (const key of RECORDS) {
    let best = null;
    for (const row of history) if (row[key] != null && (best === null || row[key] > best.value)) best = { value: row[key], date: row.date };
    pb[key] = best;
  }
  return pb;
}

// Records this workout beat, compared with earlier finished workouts only.
// The first time an exercise is done does not count as a record.
export function newPersonalBests(workout, workouts, kindOf) {
  const earlier = workouts.filter(w => w.status === 'done' && w.end < workout.end);
  const out = [];
  for (const id of [...new Set(workout.exercises.map(e => e.exerciseId))]) {
    const kind = kindOf(id);
    const before = personalBests(exerciseHistory(id, earlier, kind));
    if (!before) continue;
    const now = sessionStats(workout.exercises.filter(e => e.exerciseId === id).flatMap(e => e.sets), kind);
    const records = RECORDS.filter(k => now[k] != null && now[k] > 0 && (before[k] === null || now[k] > before[k].value));
    if (records.length) out.push({ exerciseId: id, records });
  }
  return out;
}
