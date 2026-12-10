// Workout: log sets against targets, rest timer, swaps, finish.
import { formatReps, targetSummary } from '../core/plan.js';
import { newPersonalBests } from '../core/progress.js';
import { logSet, unlogSet, editSet, addSet, removeSet, addExercise, removeExercise,
  swapExercise, finishWorkout, lastPerformance, applySwapToPlan, defaultPlanned } from '../core/workout.js';
import { alternatives } from '../core/swap.js';
import { restFor } from '../core/timer.js';
import { esc, fmtTime, minutes, openSheet, updateSheet, closeSheet, openExercisePicker, toast } from './components.js';
import { unlockAudio, updateWakeLock } from '../app.js';
import { addToCalendar } from './calendar.js';

let busy = []; // equipment marked as in use; kept for the whole visit to the gym

function lastText(sets, kind) {
  if (!sets) return '';
  const parts = sets.map(s => kind === 'timed' ? `${s.seconds ?? s.reps} s` : s.weight != null ? `${s.reps}×${s.weight}` : `${s.reps}`);
  return `<p class="small muted">Last time: ${parts.join(', ')}${kind === 'weight' ? ' kg' : ''}</p>`;
}

const targetText = (ex, kind) => targetSummary(ex.sets.map(s => ({ reps: s.targetReps, weight: s.targetWeight ?? null })), kind);

function setRow(ex, kind, i, s, exIdx) {
  const cls = s.done ? 'done' : '';
  const num = (field, value, step, label) =>
    `<input type="number" inputmode="${step < 1 ? 'decimal' : 'numeric'}" step="${step}" min="0" value="${value ?? ''}"
      aria-label="${label}" data-change="edit" data-ex="${exIdx}" data-set="${i}" data-field="${field}">`;
  const target = kind === 'timed' ? `${s.targetReps.max} s` : formatReps(s.targetReps) + (s.targetWeight != null ? ` @ ${s.targetWeight}` : '');
  let cells;
  if (kind === 'timed') cells = `<td colspan="2">${num('seconds', s.seconds ?? s.targetReps.max, 1, 'Seconds')}</td>`;
  else if (kind === 'reps') cells = `<td colspan="2">${num('reps', s.reps, 1, 'Reps')}</td>`;
  else cells = `<td>${num('reps', s.reps, 1, 'Reps')}</td><td>${num('weight', s.weight, 0.5, 'Weight in kg')}</td>`;
  return `<tr class="${cls}"><td class="n">${i + 1}</td><td class="small muted">${target}</td>${cells}
    <td><button class="tick" data-act="tick" data-ex="${exIdx}" data-set="${i}" aria-label="Set done">✓</button></td></tr>`;
}

function exerciseCard(app, w, ex, exIdx) {
  const info = app.exercise(ex.exerciseId);
  const heads = info.kind === 'timed' ? '<th colspan="2">Seconds</th>' : info.kind === 'reps' ? '<th colspan="2">Reps</th>' : '<th>Reps</th><th>kg</th>';
  return `<div class="card" id="ex-${exIdx}">
    <div class="ex-head"><div class="grow"><h2>${esc(info.name)}</h2>
      ${ex.swappedFrom ? `<p class="small muted">Swapped for ${esc(app.exercise(ex.swappedFrom).name)}</p>` : ''}
      <p class="target">${targetText(ex, info.kind)}</p>
      ${lastText(lastPerformance(ex.exerciseId, app.workouts), info.kind)}</div></div>
    <table class="sets"><thead><tr><th></th><th>Target</th>${heads}<th></th></tr></thead>
      <tbody>${ex.sets.map((s, i) => setRow(ex, info.kind, i, s, exIdx)).join('')}</tbody></table>
    <div class="ex-actions">
      <button data-act="swap" data-ex="${exIdx}">⇄ Swap</button>
      <button data-act="add-set" data-ex="${exIdx}">＋ Set</button>
      <button data-act="remove-set" data-ex="${exIdx}" ${ex.sets.length ? '' : 'disabled'}>− Set</button>
      <button class="link danger" data-act="remove-ex" data-ex="${exIdx}">Remove</button>
    </div></div>`;
}

export function render(app) {
  const w = app.activeWorkout();
  if (!w) return `<h1>Workout</h1><div class="card"><p>No workout in progress.</p><a class="btn primary" href="#/today">Go to Today</a></div>`;
  const done = w.exercises.reduce((n, e) => n + e.sets.filter(s => s.done).length, 0);
  const total = w.exercises.reduce((n, e) => n + e.sets.length, 0);
  const head = `<div class="row between"><div><h1>${esc(w.sessionName)}</h1>
      <p class="muted small">Started ${fmtTime(w.start)} · ${w.logged ? `${done}/${total} sets` : 'no sets to log'}</p></div>
    <button class="primary" data-act="finish">Finish</button></div>`;
  if (!w.logged) {
    return head + `<div class="card"><p>Enjoy the session. Tap Finish when you're done.</p></div>
      <button class="big" data-act="cancel">Cancel workout</button>`;
  }
  return head + w.exercises.map((ex, i) => exerciseCard(app, w, ex, i)).join('') +
    `<button class="big" data-act="add-ex">＋ Add exercise</button>
     <button class="big link danger" data-act="cancel">Cancel workout</button>`;
}

const current = app => app.activeWorkout();
const save = async (app, w) => { await app.saveWorkout(w); app.render(); };
const idx = el => [Number(el.dataset.ex), Number(el.dataset.set)];

function readNumber(el) {
  const v = el.value.trim().replace(',', '.');
  if (v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function swapSheet(app, exIdx, permanent) {
  const w = current(app);
  const ex = w.exercises[exIdx];
  const original = app.exercise(ex.exerciseId);
  const sameMuscle = app.exercises().filter(e => e.primary === original.primary);
  const equipment = [...new Set(sameMuscle.flatMap(e => e.equipment))].sort();
  const alts = alternatives(ex.exerciseId, app.exercises(), busy);
  return `<div class="sheet-head"><div class="row between"><h2>Swap ${esc(original.name)}</h2><button class="link" data-act="close">Close</button></div>
    <p class="small muted">Alternatives for ${esc(original.primary)}. Tap equipment that's taken to hide it.</p>
    <div class="row wrap">${equipment.map(q => `<button class="chip ${busy.includes(q) ? 'busy' : ''}" data-act="busy" data-q="${q}">${q}</button>`).join('')}</div>
    <label class="row small" style="margin-top:10px"><input type="checkbox" data-change="permanent" ${permanent ? 'checked' : ''}> Also change it in the plan</label></div>
    <div class="card">${alts.length ? alts.map(e => `<a class="list-item" href="#" data-act="choose" data-id="${esc(e.id)}">
        <span class="grow">${esc(e.name)}<br><span class="small muted">${esc(e.equipment.join(', '))}</span></span><span>›</span></a>`).join('')
      : `<p>No alternatives with free equipment.</p><button data-act="clear">Clear equipment filters</button>`}</div>`;
}

export const actions = {
  async edit(app, el) {
    const [e, s] = idx(el);
    await app.saveWorkout(editSet(current(app), e, s, { [el.dataset.field]: readNumber(el) }));
  },
  async tick(app, el) {
    unlockAudio();
    const [e, s] = idx(el);
    let w = current(app);
    const set = w.exercises[e].sets[s];
    if (set.done) { await save(app, unlogSet(w, e, s)); return; }
    // Read the row's current inputs in case the change event has not fired yet
    const row = el.closest('tr');
    const values = {};
    row.querySelectorAll('input[data-field]').forEach(i => { values[i.dataset.field] = readNumber(i); });
    w = logSet(w, e, s, values);
    await app.saveWorkout(w);
    const isLastSet = s === w.exercises[e].sets.length - 1;
    const nextName = isLastSet ? (w.exercises[e + 1] ? app.exercise(w.exercises[e + 1].exerciseId).name : null) : null;
    const label = isLastSet ? (nextName ? `Next: ${nextName}` : 'Last exercise done') : `${app.exercise(w.exercises[e].exerciseId).name}, set ${s + 2} next`;
    if (!(isLastSet && !nextName)) await app.startRest(restFor(w, e, s), label);
    app.render();
  },
  'add-set': (app, el) => save(app, addSet(current(app), Number(el.dataset.ex))),
  'remove-set': (app, el) => {
    const e = Number(el.dataset.ex);
    const w = current(app);
    return save(app, removeSet(w, e, w.exercises[e].sets.length - 1));
  },
  'remove-ex': (app, el) => save(app, removeExercise(current(app), Number(el.dataset.ex))),
  'add-ex': app => openExercisePicker(app, 'Add exercise', id => save(app, addExercise(current(app), id, defaultPlanned(app.exercise(id).kind)))),

  swap(app, el) {
    const exIdx = Number(el.dataset.ex);
    let permanent = false;
    openSheet(app, swapSheet(app, exIdx, permanent), {
      close: () => closeSheet(app),
      busy: (app, b) => {
        const q = b.dataset.q;
        busy = busy.includes(q) ? busy.filter(x => x !== q) : [...busy, q];
        updateSheet(swapSheet(app, exIdx, permanent));
      },
      clear: () => { busy = []; updateSheet(swapSheet(app, exIdx, permanent)); },
      permanent: (app, b) => { permanent = b.checked; },
      choose: async (app, b) => {
        const w = current(app);
        const oldId = w.exercises[exIdx].exerciseId;
        const newId = b.dataset.id;
        if (permanent) {
          const plan = app.plans.find(p => p.id === w.planId);
          // The plan may hold either the current exercise or the one it originally replaced
          let updated = plan && applySwapToPlan(plan, w.sessionId, oldId, newId);
          if (updated && w.exercises[exIdx].swappedFrom) updated = applySwapToPlan(updated, w.sessionId, w.exercises[exIdx].swappedFrom, newId);
          if (updated) await app.savePlan(updated);
        }
        closeSheet(app);
        await save(app, swapExercise(w, exIdx, newId));
        toast(permanent ? 'Swapped, and plan updated' : 'Swapped for this workout');
      },
    });
  },

  finish(app) {
    const w = current(app);
    const left = w.exercises.reduce((n, e) => n + e.sets.filter(s => !s.done).length, 0);
    openSheet(app, `<h2>Finish workout?</h2>
      ${left ? `<p class="muted">${left} planned set${left > 1 ? 's' : ''} not ticked. They'll be saved as skipped.</p>` : ''}
      <button class="primary big" data-act="yes">Finish</button><button class="big" data-act="no">Keep going</button>`, {
      no: () => closeSheet(app),
      yes: async () => {
        const done = finishWorkout(w, new Date().toISOString());
        await app.saveWorkout(done);
        await app.setTimer(null);
        updateWakeLock();
        const sets = done.exercises.reduce((n, e) => n + e.sets.filter(s => s.done).length, 0);
        const names = { volume: 'session volume', topWeight: 'heaviest weight', bestSet: 'best set' };
        const pbs = newPersonalBests(done, app.workouts, id => app.exercise(id).kind);
        const pbHtml = pbs.length ? `<div class="card"><strong>New personal best${pbs.length > 1 ? 's' : ''} 🏆</strong>${pbs.map(p =>
          `<p class="small">${esc(app.exercise(p.exerciseId).name)}: ${p.records.map(r => names[r]).join(', ')}</p>`).join('')}</div>` : '';
        openSheet(app, `<h2>Well done</h2><p>${esc(done.sessionName)}: ${minutes(done.start, done.end)} min${done.logged ? `, ${sets} set${sets === 1 ? '' : 's'}` : ''}.</p>${pbHtml}
          <button class="primary big" data-act="cal">Add to calendar</button>
          <button class="big" data-act="ok">Done</button>`, {
          cal: () => addToCalendar(app, done),
          ok: () => { closeSheet(app); app.go('#/today'); },
        });
      },
    });
  },
  cancel(app) {
    openSheet(app, `<h2>Cancel this workout?</h2><p class="muted">Nothing from it will be saved.</p>
      <button class="big danger" data-act="yes">Cancel workout</button><button class="big" data-act="no">Keep it</button>`, {
      no: () => closeSheet(app),
      yes: async () => {
        await app.deleteWorkout(current(app).id);
        await app.setTimer(null);
        updateWakeLock();
        closeSheet(app);
        app.go('#/today');
      },
    });
  },
};

export function afterRender(app) { updateWakeLock(); }
