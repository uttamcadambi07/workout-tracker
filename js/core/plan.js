// Plan logic: rep targets, rotation and plan progress. Pure functions only.

// "10" -> {min:10,max:10}; "8-12" -> {min:8,max:12}; anything else -> null
export function parseReps(text) {
  const m = String(text).trim().match(/^(\d+)\s*(?:-\s*(\d+))?$/);
  if (!m) return null;
  const min = Number(m[1]);
  const max = m[2] === undefined ? min : Number(m[2]);
  if (min < 1 || max < min) return null;
  return { min, max };
}

export function formatReps(reps) {
  return reps.min === reps.max ? String(reps.min) : `${reps.min}-${reps.max}`;
}

// Rotation: the session after the most recently completed one in this plan.
export function nextSession(plan, workouts) {
  const sessions = plan.sessions;
  if (!sessions.length) return null;
  const doneHere = workouts.filter(w => w.planId === plan.id && w.status === 'done' && w.end);
  if (!doneHere.length) return sessions[0];
  const last = doneHere.reduce((a, b) => (a.end > b.end ? a : b));
  const idx = sessions.findIndex(s => s.id === last.sessionId);
  if (idx === -1) return sessions[0];
  return sessions[(idx + 1) % sessions.length];
}

const DAY = 24 * 60 * 60 * 1000;
const toUtc = d => Date.parse(d + 'T00:00:00Z');

// Which week of the plan "today" falls in, and whether the plan has run out.
export function planStatus(plan, today) {
  const days = Math.floor((toUtc(today) - toUtc(plan.startDate)) / DAY);
  const finished = days >= plan.weeks * 7;
  const week = Math.min(plan.weeks, Math.max(1, Math.floor(days / 7) + 1));
  return { week, totalWeeks: plan.weeks, finished };
}

// ----- Per-set targets -----
// A planned exercise holds one target per set: targets: [{ reps: {min,max}, weight: kg|null }].
// Older plans stored a single target (sets, reps, weight); targetsOf converts those.
export function targetsOf(pe) {
  if (Array.isArray(pe.targets)) return structuredClone(pe.targets);
  return Array.from({ length: pe.sets ?? 0 }, () => ({ reps: { ...pe.reps }, weight: pe.weight ?? null }));
}

export function normalisePlanned(pe) {
  const { sets, reps, weight, targets, ...rest } = pe;
  return { exerciseId: pe.exerciseId, targets: targetsOf(pe), ...rest };
}

export function normalisePlan(plan) {
  return { ...plan, sessions: plan.sessions.map(s => ({ ...s, exercises: s.exercises.map(normalisePlanned) })) };
}

// Short text for a list of targets, e.g. "3 × 8-12 @ 60 kg" or "8×18, 7×20, 5×22 kg".
export function targetSummary(targets, kind) {
  if (!targets.length) return 'No sets';
  const same = targets.every(t => t.reps.min === targets[0].reps.min && t.reps.max === targets[0].reps.max && t.weight === targets[0].weight);
  const t0 = targets[0];
  if (kind === 'timed') {
    return same ? `${targets.length} × ${t0.reps.max} s` : `${targets.map(t => t.reps.max).join(', ')} s`;
  }
  if (same) return `${targets.length} × ${formatReps(t0.reps)}${t0.weight != null ? ` @ ${t0.weight} kg` : ''}`;
  const anyWeight = targets.some(t => t.weight != null);
  if (!anyWeight) return `${targets.map(t => formatReps(t.reps)).join(', ')} reps`;
  return `${targets.map(t => (t.weight != null ? `${formatReps(t.reps)}×${t.weight}` : formatReps(t.reps))).join(', ')} kg`;
}
