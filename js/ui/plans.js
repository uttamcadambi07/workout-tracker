// Plans: list of plans and the plan editor (sessions in rotation order, exercises with targets).
import { parseReps, formatReps, planStatus } from '../core/plan.js';
import { defaultPlanned } from '../core/workout.js';
import { esc, newId, todayIso, openSheet, closeSheet, openExercisePicker, toast } from './components.js';

function listView(app) {
  const items = app.plans.map(p => {
    const st = planStatus(p, todayIso());
    const active = p.id === app.meta.activePlanId;
    return `<a class="list-item" href="#/plans/${esc(p.id)}"><span class="grow">${esc(p.name)} ${active ? '<span class="badge">Active</span>' : ''}<br>
      <span class="small muted">${p.sessions.length} sessions · ${st.finished ? 'finished' : `week ${st.week} of ${st.totalWeeks}`}</span></span><span>›</span></a>`;
  }).join('');
  return `<h1>Plans</h1>
    ${items ? `<div class="card">${items}</div>` : '<p class="muted">No plans yet.</p>'}
    <button class="primary big" data-act="new">＋ New plan</button>`;
}

function exerciseRow(app, pe, si, ei, count) {
  const ex = app.exercise(pe.exerciseId);
  const d = `data-s="${si}" data-e="${ei}"`;
  const field = (name, label, value, mode = 'numeric') =>
    `<label>${label}<input inputmode="${mode}" value="${esc(value ?? '')}" data-change="ex-field" data-field="${name}" ${d}></label>`;
  return `<div class="pe">
    <div class="row between"><strong class="grow">${esc(ex.name)}</strong>
      <button class="icon" data-act="ex-up" ${d} ${ei === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
      <button class="icon" data-act="ex-down" ${d} ${ei === count - 1 ? 'disabled' : ''} aria-label="Move down">↓</button>
      <button class="icon danger" data-act="ex-del" ${d} aria-label="Remove">✕</button></div>
    <div class="pe-grid">
      ${field('sets', 'Sets', pe.sets)}
      ${field('reps', ex.kind === 'timed' ? 'Seconds' : 'Reps', formatReps(pe.reps), 'text')}
      ${field('weight', 'kg', pe.weight, 'decimal')}
      ${field('restSet', 'Rest (s)', pe.restSet)}
      ${field('restAfter', 'Rest after', pe.restAfter)}
    </div></div>`;
}

function sessionCard(app, s, si, count) {
  const d = `data-s="${si}"`;
  return `<div class="card">
    <div class="row"><input class="grow" value="${esc(s.name)}" data-change="session-name" ${d} aria-label="Session name">
      <button class="icon" data-act="s-up" ${d} ${si === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
      <button class="icon" data-act="s-down" ${d} ${si === count - 1 ? 'disabled' : ''} aria-label="Move down">↓</button></div>
    <label class="row small" style="margin:8px 0"><input type="checkbox" data-change="session-logged" ${d} ${s.logged === false ? 'checked' : ''}>
      No set logging (e.g. a class like Pilates)</label>
    ${s.logged === false ? '' : s.exercises.map((pe, ei) => exerciseRow(app, pe, si, ei, s.exercises.length)).join('') +
      `<button data-act="add-ex" ${d} style="margin-top:8px">＋ Add exercise</button>`}
    <div class="row between" style="margin-top:8px"><span class="small muted">Session ${si + 1} of ${count}</span>
      <button class="link danger" data-act="s-del" ${d}>Delete session</button></div>
  </div>`;
}

function editorView(app, plan) {
  const active = plan.id === app.meta.activePlanId;
  return `<div class="row between"><a class="btn link" href="#/plans">‹ Plans</a>
      ${active ? '<span class="badge">Active</span>' : '<button class="primary" data-act="activate">Make active</button>'}</div>
    <div class="card">
      <label class="field">Plan name<input value="${esc(plan.name)}" data-change="plan-field" data-field="name"></label>
      <div class="row"><label class="field grow">Start date<input type="date" value="${esc(plan.startDate)}" data-change="plan-field" data-field="startDate"></label>
        <label class="field grow">Length (weeks)<input inputmode="numeric" value="${plan.weeks}" data-change="plan-field" data-field="weeks"></label></div>
    </div>
    <h3>Sessions, in rotation order</h3>
    <p class="small muted" style="margin:0 4px">The app always offers the session after the last one you did, whatever the day.</p>
    ${plan.sessions.map((s, si) => sessionCard(app, s, si, plan.sessions.length)).join('')}
    <button class="big" data-act="add-session">＋ Add session</button>
    <button class="big link danger" data-act="delete-plan">Delete plan</button>`;
}

export function render(app, [id] = []) {
  if (!id) return listView(app);
  const plan = app.plans.find(p => p.id === id);
  if (!plan) return `<h1>Plan not found</h1><a class="btn" href="#/plans">Back to plans</a>`;
  return editorView(app, plan);
}

// Current plan from the URL
const planOf = app => app.plans.find(p => location.hash === `#/plans/${p.id}`);
async function change(app, fn, rerender = true) {
  const plan = structuredClone(planOf(app));
  fn(plan);
  await app.savePlan(plan);
  if (rerender) app.render();
}
const move = (arr, i, by) => { const j = i + by; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };
const si = el => Number(el.dataset.s);
const ei = el => Number(el.dataset.e);

export const actions = {
  async new(app) {
    const plan = { id: newId(), name: 'My plan', startDate: todayIso(), weeks: 8,
      sessions: [{ id: newId(), name: 'Session 1', logged: true, exercises: [] }] };
    await app.savePlan(plan);
    if (!app.activePlan()) await app.setMeta('activePlanId', plan.id);
    app.go(`#/plans/${plan.id}`);
  },
  async activate(app) { await app.setMeta('activePlanId', planOf(app).id); app.render(); toast('This is now your active plan'); },
  'plan-field': (app, el) => change(app, p => {
    const f = el.dataset.field;
    if (f === 'weeks') { const n = parseInt(el.value, 10); if (n >= 1 && n <= 104) p.weeks = n; else toast('Length must be 1 to 104 weeks'); }
    else if (f === 'startDate') { if (el.value) p.startDate = el.value; }
    else p.name = el.value.trim() || 'My plan';
  }, el.dataset.field !== 'name'),
  'session-name': (app, el) => change(app, p => { p.sessions[si(el)].name = el.value.trim() || `Session ${si(el) + 1}`; }, false),
  'session-logged': (app, el) => change(app, p => { p.sessions[si(el)].logged = !el.checked; }),
  'add-session': app => change(app, p => p.sessions.push({ id: newId(), name: `Session ${p.sessions.length + 1}`, logged: true, exercises: [] })),
  's-up': (app, el) => change(app, p => move(p.sessions, si(el), -1)),
  's-down': (app, el) => change(app, p => move(p.sessions, si(el), 1)),
  's-del'(app, el) {
    const s = planOf(app).sessions[si(el)];
    openSheet(app, `<h2>Delete “${esc(s.name)}”?</h2><button class="big danger" data-act="yes">Delete session</button><button class="big" data-act="no">Keep</button>`, {
      no: () => closeSheet(app),
      yes: () => { closeSheet(app); return change(app, p => p.sessions.splice(si(el), 1)); },
    });
  },
  'add-ex': (app, el) => openExercisePicker(app, 'Add to session', id =>
    change(app, p => p.sessions[si(el)].exercises.push({ ...defaultPlanned(app.exercise(id).kind), exerciseId: id }))),
  'ex-up': (app, el) => change(app, p => move(p.sessions[si(el)].exercises, ei(el), -1)),
  'ex-down': (app, el) => change(app, p => move(p.sessions[si(el)].exercises, ei(el), 1)),
  'ex-del': (app, el) => change(app, p => p.sessions[si(el)].exercises.splice(ei(el), 1)),
  'ex-field': (app, el) => change(app, p => {
    const pe = p.sessions[si(el)].exercises[ei(el)];
    const f = el.dataset.field;
    const v = el.value.trim().replace(',', '.');
    if (f === 'reps') {
      const r = parseReps(v);
      if (r) pe.reps = r; else toast('Reps must be a number like 10 or a range like 8-12');
    } else if (f === 'weight') {
      if (v === '') pe.weight = null;
      else if (Number(v) >= 0) pe.weight = Number(v); else toast('Weight must be a number');
    } else {
      const n = parseInt(v, 10);
      const min = f === 'sets' ? 1 : 0;
      if (n >= min && n <= 3600) pe[f] = n; else toast('Please enter a whole number');
    }
  }),
  'delete-plan'(app) {
    openSheet(app, `<h2>Delete this plan?</h2><p class="muted">Your workout history is kept.</p>
      <button class="big danger" data-act="yes">Delete plan</button><button class="big" data-act="no">Keep</button>`, {
      no: () => closeSheet(app),
      yes: async () => { const id = planOf(app).id; closeSheet(app); await app.deletePlan(id); app.go('#/plans'); },
    });
  },
};
