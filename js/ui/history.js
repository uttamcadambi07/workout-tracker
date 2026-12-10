// History: finished workouts, one workout's details, and progress per exercise.
import { esc, fmtDate, fmtTime, minutes, openSheet, closeSheet } from './components.js';
import { addToCalendar } from './calendar.js';

function setText(s, kind) {
  if (kind === 'timed') return `${s.seconds ?? s.reps} s`;
  return s.weight != null ? `${s.reps} × ${s.weight} kg` : `${s.reps} reps`;
}

function listView(app) {
  const done = app.doneWorkouts();
  if (!done.length) return `<h1>History</h1><p class="muted">Finished workouts will appear here.</p>`;
  const used = new Map();
  for (const w of done) for (const ex of w.exercises) if (ex.sets.some(s => s.done)) used.set(ex.exerciseId, (used.get(ex.exerciseId) ?? 0) + 1);
  const progress = [...used.keys()].map(id => app.exercise(id)).sort((a, b) => a.name.localeCompare(b.name));
  return `<h1>History</h1>
    <h3>Workouts</h3>
    <div class="card">${done.map(w => {
      const sets = w.exercises.reduce((n, e) => n + e.sets.filter(s => s.done).length, 0);
      return `<a class="list-item" href="#/history/w-${esc(w.id)}"><span class="grow">${esc(w.sessionName)}<br>
        <span class="small muted">${fmtDate(w.end)} · ${minutes(w.start, w.end)} min${w.logged === false ? '' : ` · ${sets} set${sets === 1 ? "" : "s"}`}</span></span><span>›</span></a>`;
    }).join('')}</div>
    ${progress.length ? `<h3>Progress by exercise</h3><div class="card">${progress.map(e =>
      `<a class="list-item" href="#/history/e-${esc(e.id)}"><span class="grow">${esc(e.name)}</span><span class="muted small">${used.get(e.id)}×</span><span>›</span></a>`).join('')}</div>` : ''}`;
}

function workoutView(app, w) {
  if (!w) return `<h1>Not found</h1><a class="btn" href="#/history">Back</a>`;
  return `<a class="btn link" href="#/history">‹ History</a>
    <h1>${esc(w.sessionName)}</h1>
    <p class="muted">${fmtDate(w.end)}, ${fmtTime(w.start)} to ${fmtTime(w.end)} (${minutes(w.start, w.end)} min)</p>
    ${w.exercises.map(ex => {
      const info = app.exercise(ex.exerciseId);
      const done = ex.sets.filter(s => s.done);
      const skipped = ex.sets.length - done.length;
      return `<div class="card"><h2>${esc(info.name)}</h2>
        ${ex.swappedFrom ? `<p class="small muted">Swapped for ${esc(app.exercise(ex.swappedFrom).name)}</p>` : ''}
        ${done.map((s, i) => `<div class="row between small"><span>Set ${i + 1}</span><span>${setText(s, info.kind)}
          <span class="muted">(target ${info.kind === 'timed' ? s.targetReps.max + ' s' : s.targetReps.min === s.targetReps.max ? s.targetReps.min : s.targetReps.min + '-' + s.targetReps.max}${s.targetWeight != null ? ' @ ' + s.targetWeight : ''})</span></span></div>`).join('')}
        ${skipped ? `<p class="small muted">${skipped} set${skipped > 1 ? 's' : ''} skipped</p>` : ''}</div>`;
    }).join('')}
    <button class="primary big" data-act="cal">Add to calendar</button>
    <button class="big link danger" data-act="delete">Delete workout</button>`;
}

// Line chart of the heaviest set (or most reps / longest hold) per workout, with the target as a dashed line.
function chart(points) {
  if (points.length < 2) return '<p class="muted small">Do this exercise twice to see a chart.</p>';
  const W = 340, H = 180, L = 36, R = 10, T = 12, B = 24;
  const ys = points.flatMap(p => [p.value, p.target]).filter(v => v != null);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (hi === lo) { hi += 1; lo = Math.max(0, lo - 1); }
  const x = i => L + (i * (W - L - R)) / (points.length - 1);
  const y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const line = key => points.map((p, i) => (p[key] == null ? null : `${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`)).filter(Boolean).join(' ');
  const targetLine = line('target');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Progress chart">
    <line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" stroke="var(--line)" stroke-width="2"/>
    <text x="${L - 6}" y="${y(hi) + 4}" text-anchor="end">${+hi.toFixed(1)}</text>
    <text x="${L - 6}" y="${y(lo) + 4}" text-anchor="end">${+lo.toFixed(1)}</text>
    <text x="${L}" y="${H - 6}">${points[0].label}</text>
    <text x="${W - R}" y="${H - 6}" text-anchor="end">${points.at(-1).label}</text>
    ${targetLine ? `<polyline points="${targetLine}" fill="none" stroke="var(--muted)" stroke-width="2" stroke-dasharray="5 5"/>` : ''}
    <polyline points="${line('value')}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round"/>
    ${points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.value)}" r="4" fill="var(--accent)"/>`).join('')}
  </svg>`;
}

function exerciseView(app, id) {
  const info = app.exercise(id);
  const rows = [...app.doneWorkouts()].reverse().flatMap(w => {
    const ex = w.exercises.find(e => e.exerciseId === id);
    const done = ex?.sets.filter(s => s.done) ?? [];
    if (!done.length) return [];
    const metric = s => info.kind === 'timed' ? (s.seconds ?? 0) : info.kind === 'reps' ? (s.reps ?? 0) : (s.weight ?? 0);
    const best = done.reduce((a, b) => (metric(b) > metric(a) ? b : a));
    const target = info.kind === 'weight' ? best.targetWeight ?? null : info.kind === 'reps' ? best.targetReps.max : best.targetReps.max;
    return [{ w, best, value: metric(best), target, label: new Date(w.end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }];
  });
  const unit = info.kind === 'timed' ? 'longest hold (s)' : info.kind === 'reps' ? 'most reps' : 'heaviest set (kg)';
  return `<a class="btn link" href="#/history">‹ History</a><h1>${esc(info.name)}</h1>
    <div class="card"><p class="small muted">${unit}; dashed line is the target</p>${chart(rows)}</div>
    <div class="card">${rows.slice().reverse().map(r => `<div class="row between small list-item"><span>${fmtDate(r.w.end)}</span><span>${setText(r.best, info.kind)}</span></div>`).join('')}</div>`;
}

export function render(app, [param] = []) {
  if (!param) return listView(app);
  if (param.startsWith('w-')) return workoutView(app, app.workouts.find(w => w.id === param.slice(2)));
  if (param.startsWith('e-')) return exerciseView(app, param.slice(2));
  return listView(app);
}

const shown = app => app.workouts.find(w => location.hash === `#/history/w-${w.id}`);
export const actions = {
  cal: app => addToCalendar(app, shown(app)),
  delete(app) {
    openSheet(app, `<h2>Delete this workout?</h2><p class="muted">This can't be undone.</p>
      <button class="big danger" data-act="yes">Delete</button><button class="big" data-act="no">Keep</button>`, {
      no: () => closeSheet(app),
      yes: async () => { const id = shown(app).id; closeSheet(app); await app.deleteWorkout(id); app.go('#/history'); },
    });
  },
};
