// Rest timer maths. The timer stores the moment it ends, so the remaining
// time is always right, even after the phone has been locked.

export function startTimer(seconds, now) {
  return { endsAt: now + seconds * 1000, duration: seconds };
}

export function remaining(timer, now) {
  return Math.max(0, Math.ceil((timer.endsAt - now) / 1000));
}

export function adjust(timer, deltaSec, now) {
  const endsAt = Math.max(now, timer.endsAt + deltaSec * 1000);
  return { endsAt, duration: Math.max(0, timer.duration + deltaSec) };
}

// Rest after finishing set setIdx: between-set rest if more sets remain, else rest before next exercise.
export function restFor(workout, exIdx, setIdx) {
  const ex = workout.exercises[exIdx];
  return setIdx < ex.sets.length - 1 ? ex.planned.restSet : ex.planned.restAfter;
}
