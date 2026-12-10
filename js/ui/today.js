// Today: what's next in the plan, start or resume a workout.
import { nextSession, planStatus, formatReps } from '../core/plan.js';
import { startWorkout } from '../core/workout.js';
import { needsBackupReminder } from '../core/backup.js';
import { esc, todayIso, fmtDate, newId, openSheet, closeSheet } from './components.js';
import { updateWakeLock } from '../app.js';
import { actions as planActions } from './plans.js';

function targetText(app, pe) {
  const ex = app.exercise(pe.exerciseId);
  if (ex.kind === 'timed') return `${pe.sets} × ${pe.reps.max} s`;
  return `${pe.sets} × ${formatReps(pe.reps)}${pe.weight != null ? ` @ ${pe.weight} kg` : ''}`;
}

export function sessionSummary(app, session) {
  if (session.logged === false) return '<p class="muted">Tick off when done, no sets to log.</p>';
  if (!session.exercises.length) return '<p class="muted">No exercises yet.</p>';
  return session.exercises.map(pe =>
    `<div class="row between small"><span>${esc(app.exercise(pe.exerciseId).name)}</span><span class="muted">${targetText(app, pe)}</span></div>`).join('');
}

export function render(app) {
  const active = app.activeWorkout();
  const plan = app.activePlan();
  const out = [`<h1>Today</h1><p class="muted">${fmtDate(new Date().toISOString())}</p>`];

  if (needsBackupReminder(app.meta.lastExport ?? null, Date.now()) && app.doneWorkouts().length >= 3) {
    out.push(`<div class="banner">You haven't backed up for a while. <a href="#/settings">Export a backup</a></div>`);
  }
  if (active) {
    out.push(`<div class="card"><h2>Workout in progress</h2><p>${esc(active.sessionName)}</p>
      <button class="primary big" data-act="resume">Resume workout</button></div>`);
    return out.join('');
  }
  if (!plan) {
    out.push(`<div class="card"><h2>No plan yet</h2><p class="muted">Create a plan with your own split, then start your first workout.</p>
      <button class="primary big" data-act="new-plan">Create a plan</button></div>`);
    return out.join('');
  }

  const status = planStatus(plan, todayIso());
  if (status.finished) {
    out.push(`<div class="banner"><strong>${esc(plan.name)} has finished</strong> (${plan.weeks} weeks).
      <div class="row" style="margin-top:8px"><button class="primary" data-act="repeat-plan">Repeat plan</button>
      <a class="btn" href="#/plans">New plan</a></div></div>`);
  }
  const next = nextSession(plan, app.workouts);
  out.push(`<h3>${esc(plan.name)} · Week ${status.week} of ${status.totalWeeks}</h3>`);
  if (!next) {
    out.push(`<div class="card"><p>This plan has no sessions.</p><a class="btn" href="#/plans/${esc(plan.id)}">Edit plan</a></div>`);
    return out.join('');
  }
  out.push(`<div class="card"><p class="muted small">Next up</p><h2>${esc(next.name)}</h2>
    ${sessionSummary(app, next)}
    <button class="primary big" data-act="start" data-session="${esc(next.id)}">Start workout</button>
    ${plan.sessions.length > 1 ? '<button class="link" data-act="choose" style="margin-top:6px">Do a different session</button>' : ''}
  </div>`);

  const last = app.doneWorkouts()[0];
  if (last) out.push(`<p class="muted small" style="text-align:center">Last workout: ${esc(last.sessionName)}, ${fmtDate(last.end)}</p>`);
  return out.join('');
}

async function start(app, sessionId) {
  const plan = app.activePlan();
  const session = plan.sessions.find(s => s.id === sessionId);
  const w = startWorkout(plan, session, new Date().toISOString());
  await app.saveWorkout(w);
  updateWakeLock();
  app.go('#/workout');
}

export const actions = {
  resume: app => app.go('#/workout'),
  'new-plan': app => planActions.new(app),
  start: (app, el) => start(app, el.dataset.session),
  choose(app) {
    const plan = app.activePlan();
    openSheet(app, `<div class="row between"><h2>Choose a session</h2><button class="link" data-act="close">Close</button></div>
      <div class="card">${plan.sessions.map(s => `<a class="list-item" href="#" data-act="pick" data-id="${esc(s.id)}">${esc(s.name)}<span>›</span></a>`).join('')}</div>`, {
      close: () => closeSheet(app),
      pick: (app, el) => { closeSheet(app); return start(app, el.dataset.id); },
    });
  },
  async 'repeat-plan'(app) {
    const plan = app.activePlan();
    const copy = { ...structuredClone(plan), id: newId(), startDate: todayIso() };
    await app.savePlan(copy);
    await app.setMeta('activePlanId', copy.id);
    app.render();
  },
};
