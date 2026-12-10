// Plans: list of plans and the plan editor (sessions in rotation order, exercises with targets).
import { parseReps, formatReps, planStatus, targetsOf } from '../core/plan.js';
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
  const targets = targetsOf(pe);
  const repsLabel = ex.kind === 'timed' ? 'Seconds' : 'Reps';
  const cell = (ti, field, value, mode, label) =>
    `<td><input inputmode="${mode}" value="${esc(value ?? '')}" aria-label="Set ${ti + 1} ${label}"
      data-change="target-field" data-field="${field}" data-t="${ti}" ${d}></td>`;
  const rows = targets.map((t, ti) => `<tr><td class="n">${ti + 1}</td>
      ${cell(ti, 'reps', ex.kind === 'timed' ? t.reps.max : formatReps(t.reps), ex.kind === 'timed' ? 'numeric' : 'text', repsLabel)}
      ${ex.kind === 'weight' ? cell(ti, 'weight', t.weight, 'decimal', 'kg') : ''}
      <td><button class="icon danger" data-act="target-del" data-t="${ti}" ${d} aria-label="Remove set ${ti + 1}">✕</button></td></tr>`).join('');
  return `<div class="pe">
    <div class="row between"><strong class="grow">${esc(ex.name)}</strong>
      <button class="icon" data-act="ex-up" ${d} ${ei === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
      <button class="icon" data-act="ex-down" ${d} ${ei === count - 1 ? 'disabled' : ''} aria-label="Move down">↓</button>
      <button class="icon danger" data-act="ex-del" ${d} aria-label="Remove exercise">✕</button></div>
    <table class="sets"><thead><tr><th></th><th>${repsLabel}${ex.kind === 'timed' ? '' : ' (e.g. 8 or 8-12)'}</th>${ex.kind === 'weight' ? '<th>kg</th>' : ''}<th></th></tr></thead>
      <tbody>${rows}</tbody></table>
    <div class="row wrap" style="margin-top:6px">
      <button data-act="target-add" ${d}>＋ Set</button>
      <label class="small muted">Rest between sets (s)<input inputmode="numeric" value="${pe.restSet}" data-change="ex-field" data-field="restSet" ${d} style="width:80px"></label>
      <label class="small muted">Rest after (s)<input inputmode="numeric" value="${pe.restAfter}" data-change="ex-field" data-field="restAfter" ${d} style="width:80px"></label>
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
    <h1>Edit plan</h1>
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
    const n = parseInt(el.value.trim(), 10);
    if (n >= 0 && n <= 3600) pe[el.dataset.field] = n; else toast('Please enter a whole number of seconds');
  }),
  // Per-set targets
  'target-field': (app, el) => change(app, p => {
    const pe = p.sessions[si(el)].exercises[ei(el)];
    pe.targets = targetsOf(pe);
    const t = pe.targets[Number(el.dataset.t)];
    const v = el.value.trim().replace(',', '.');
    if (el.dataset.field === 'reps') {
      const r = parseReps(v);
      if (r) t.reps = r; else toast(app.exercise(pe.exerciseId).kind === 'timed' ? 'Seconds must be a whole number' : 'Reps must be a number like 10 or a range like 8-12');
    } else if (v === '') t.weight = null;
    else if (Number(v) >= 0) t.weight = Number(v);
    else toast('Weight must be a number');
  }),
  'target-add': (app, el) => change(app, p => {
    const pe = p.sessions[si(el)].exercises[ei(el)];
    pe.targets = targetsOf(pe);
    const last = pe.targets.at(-1) ?? { reps: { min: 10, max: 10 }, weight: null };
    pe.targets.push(structuredClone(last));
  }),
  'target-del': (app, el) => change(app, p => {
    const pe = p.sessions[si(el)].exercises[ei(el)];
    pe.targets = targetsOf(pe);
    pe.targets.splice(Number(el.dataset.t), 1);
  }),
  'delete-plan'(app) {
    openSheet(app, `<h2>Delete this plan?</h2><p class="muted">Your workout history is kept.</p>
      <button class="big danger" data-act="yes">Delete plan</button><button class="big" data-act="no">Keep</button>`, {
      no: () => closeSheet(app),
      yes: async () => { const id = planOf(app).id; closeSheet(app); await app.deletePlan(id); app.go('#/plans'); },
    });
  },
};
