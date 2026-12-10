// History: finished workouts, one workout's details, and progress per exercise.
import { esc, fmtDate, fmtTime, minutes, openSheet, closeSheet } from './components.js';
import { addToCalendar } from './calendar.js';
import { exerciseHistory, personalBests } from '../core/progress.js';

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

// Line chart of session volume over time; the personal-best session is ringed.
function chart(rows, unit) {
  if (rows.length < 2) return '<p class="muted small">Do this exercise twice to see a chart.</p>';
  const W = 340, H = 190, L = 44, R = 12, T = 14, B = 24;
  const vals = rows.map(r => r.volume);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi === lo) { hi += 1; lo = Math.max(0, lo - 1); }
  const pad = (hi - lo) * 0.1; hi += pad; lo = Math.max(0, lo - pad);
  const x = i => L + (i * (W - L - R)) / (rows.length - 1);
  const y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const best = vals.indexOf(Math.max(...vals));
  const label = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const mid = (hi + lo) / 2;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Volume per session">
    ${[hi, mid, lo].map(v => `<line x1="${L}" y1="${y(v)}" x2="${W - R}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/>
      <text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`).join('')}
    <text x="${L}" y="${H - 6}">${label(rows[0].date)}</text>
    <text x="${W - R}" y="${H - 6}" text-anchor="end">${label(rows.at(-1).date)}</text>
    <polyline points="${rows.map((r, i) => `${x(i).toFixed(1)},${y(r.volume).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round"/>
    ${rows.map((r, i) => `<circle cx="${x(i)}" cy="${y(r.volume)}" r="4" fill="var(--accent)"/>`).join('')}
    <circle cx="${x(best)}" cy="${y(vals[best])}" r="8" fill="none" stroke="var(--done)" stroke-width="2.5"/>
  </svg><p class="small muted">${unit} per session · green ring = personal best</p>`;
}

function exerciseView(app, id) {
  const info = app.exercise(id);
  const rows = exerciseHistory(id, app.workouts, info.kind);
  const pb = personalBests(rows);
  const u = info.kind === 'timed' ? ' s' : info.kind === 'reps' ? ' reps' : ' kg';
  const unit = info.kind === 'timed' ? 'Total time (s)' : info.kind === 'reps' ? 'Total reps' : 'Volume (reps × kg)';
  const pbCard = (title, rec, suffix) => rec ? `<div class="card grow" style="margin:0;min-width:100px">
      <p class="small muted">${title}</p><h2>${+rec.value.toFixed(1)}${suffix}</h2><p class="small muted">${fmtDate(rec.date)}</p></div>` : '';
  const pbs = !pb ? '' : `<h3>Personal bests</h3><div class="row wrap" style="gap:8px">
      ${pbCard(info.kind === 'weight' ? 'Best session volume' : info.kind === 'timed' ? 'Most total time' : 'Most total reps', pb.volume, u)}
      ${info.kind === 'weight' ? pbCard('Heaviest weight', pb.topWeight, ' kg') : ''}
      ${pbCard(info.kind === 'weight' ? 'Best set (reps × kg)' : info.kind === 'timed' ? 'Longest hold' : 'Most reps in a set', pb.bestSet, u)}</div>`;
  const sessions = rows.slice().reverse().map(r => `<div class="list-item" style="display:block">
      <div class="row between"><strong>${fmtDate(r.date)}</strong><span>${+r.volume.toFixed(1)}${u}</span></div>
      <p class="small muted">${r.sets.map(st => setText(st, info.kind)).join(' · ')}</p></div>`).join('');
  return `<a class="btn link" href="#/history">‹ History</a><h1>${esc(info.name)}</h1>
    <div class="card"><p class="small muted">${unit}</p>${chart(rows, unit)}</div>
    ${pbs}
    <h3>Sessions</h3><div class="card">${sessions || '<p class="muted">No sessions yet.</p>'}</div>`;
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
