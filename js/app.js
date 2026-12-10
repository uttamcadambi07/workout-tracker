// App entry point: loads data, routes between screens and handles taps.
//
// Each screen module exports:
//   render(app, params) -> HTML string
//   actions: { name: (app, element, event) => ... }  triggered by data-act="name"
// Inputs use data-change="name" and are handled by the same actions table.

import { openStore } from './store.js';
import { LIBRARY } from './core/library.js';
import { startTimer, remaining } from './core/timer.js';
import { normalisePlan } from './core/plan.js';
import * as today from './ui/today.js';
import * as workout from './ui/workout.js';
import * as plans from './ui/plans.js';
import * as history from './ui/history.js';
import * as settings from './ui/settings.js';
import { closeSheet, toast } from './ui/components.js';

const ROUTES = [
  [/^#\/today$/, today, 'today'],
  [/^#\/workout$/, workout, 'today'],
  [/^#\/plans$/, plans, 'plans'],
  [/^#\/plans\/(.+)$/, plans, 'plans'],
  [/^#\/history$/, history, 'history'],
  [/^#\/history\/(.+)$/, history, 'history'],
  [/^#\/settings$/, settings, 'settings'],
];

const app = {
  store: null,
  plans: [],
  workouts: [],
  custom: [],
  meta: {},
  timer: null,
  screen: null,
  sheetActions: {},

  exercises() { return [...LIBRARY, ...this.custom]; },
  exercise(id) { return this.exercises().find(e => e.id === id) ?? { id, name: id, primary: 'full body', secondary: [], equipment: [], kind: 'weight' }; },
  activePlan() { return this.plans.find(p => p.id === this.meta.activePlanId) ?? null; },
  activeWorkout() { return this.workouts.find(w => w.status === 'active') ?? null; },
  doneWorkouts() { return this.workouts.filter(w => w.status === 'done').sort((a, b) => (a.end < b.end ? 1 : -1)); },

  async savePlan(plan) {
    const i = this.plans.findIndex(p => p.id === plan.id);
    if (i === -1) this.plans.push(plan); else this.plans[i] = plan;
    await this.store.put('plans', plan);
  },
  async deletePlan(id) {
    this.plans = this.plans.filter(p => p.id !== id);
    await this.store.delete('plans', id);
    if (this.meta.activePlanId === id) await this.setMeta('activePlanId', this.plans[0]?.id ?? null);
  },
  async saveWorkout(w) {
    const i = this.workouts.findIndex(x => x.id === w.id);
    if (i === -1) this.workouts.push(w); else this.workouts[i] = w;
    await this.store.put('workouts', w);
  },
  async deleteWorkout(id) {
    this.workouts = this.workouts.filter(w => w.id !== id);
    await this.store.delete('workouts', id);
  },
  async saveCustom(ex) {
    const i = this.custom.findIndex(x => x.id === ex.id);
    if (i === -1) this.custom.push(ex); else this.custom[i] = ex;
    await this.store.put('exercises', ex);
  },
  async setMeta(key, value) {
    this.meta[key] = value;
    await this.store.setMeta(key, value);
  },
  async reload() {
    [this.plans, this.workouts, this.custom, this.meta] = await Promise.all([
      this.store.getAll('plans'), this.store.getAll('workouts'), this.store.getAll('exercises'), this.store.allMeta()]);
    this.plans = this.plans.map(normalisePlan); // older plans had one target per exercise
    this.timer = this.meta.timer ?? null;
  },

  // Rest timer
  async startRest(seconds, label) {
    this.timer = { ...startTimer(seconds, Date.now()), label, alerted: false };
    await this.setMeta('timer', this.timer);
    tickTimer();
  },
  async setTimer(timer) {
    this.timer = timer;
    await this.setMeta('timer', timer);
    tickTimer();
  },

  go(hash) {
    if (location.hash === hash) render(); else location.hash = hash;
  },
  render() { render(); },
};

function render() {
  const hash = location.hash || '#/today';
  const match = ROUTES.map(([re, mod, tab]) => [hash.match(re), mod, tab]).find(([m]) => m);
  if (!match) { location.hash = '#/today'; return; }
  const [m, mod, tab] = match;
  app.screen = mod;
  document.getElementById('app').innerHTML = mod.render(app, m.slice(1));
  document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  mod.afterRender?.(app);
  tickTimer();
}

// One handler for every button and input on every screen.
async function dispatch(event, attr) {
  const el = event.target.closest(`[${attr}]`);
  if (!el) return;
  const name = el.getAttribute(attr);
  const inSheet = el.closest('.sheet');
  const handler = (inSheet ? app.sheetActions[name] : null) ?? app.screen?.actions?.[name] ?? timerActions[name];
  if (!handler) return;
  event.preventDefault?.();
  try {
    await handler(app, el, event);
  } catch (err) {
    console.error(err);
    toast('Something went wrong: ' + err.message);
  }
}
document.addEventListener('click', e => {
  if (e.target.classList.contains('overlay')) { closeSheet(app); return; }
  if (e.target.closest('[data-act]')) dispatch(e, 'data-act');
});
document.addEventListener('change', e => dispatch(e, 'data-change'));
document.addEventListener('input', e => dispatch(e, 'data-input'));

// ---------- Rest timer bar ----------
const timerActions = {
  async 'timer-plus'(app) { await app.setTimer({ ...app.timer, endsAt: app.timer.endsAt + 15000, alerted: false }); },
  async 'timer-minus'(app) { await app.setTimer({ ...app.timer, endsAt: Math.max(Date.now(), app.timer.endsAt - 15000) }); },
  async 'timer-skip'(app) { await app.setTimer(null); },
};

let audio = null;
export function unlockAudio() {
  // iOS only allows sound after a tap, so this is called from the tick button.
  if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { audio = null; } }
  audio?.resume?.();
}
function beep() {
  if (!audio) return;
  for (const [delay, freq] of [[0, 880], [0.25, 880], [0.5, 1320]]) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.25, audio.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + delay + 0.2);
    osc.connect(gain).connect(audio.destination);
    osc.start(audio.currentTime + delay);
    osc.stop(audio.currentTime + delay + 0.22);
  }
}

const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function tickTimer() {
  const bar = document.getElementById('timer');
  const t = app.timer;
  if (!t) { bar.hidden = true; return; }
  const left = remaining(t, Date.now());
  bar.hidden = false;
  bar.classList.toggle('over', left === 0);
  const label = t.label ? `<small>${t.label.replace(/</g, '&lt;')}</small>` : '';
  const html = left > 0
    ? `<div class="t">${label}Rest ${fmt(left)}</div>
       <button data-act="timer-minus" aria-label="15 seconds less">−15</button>
       <button data-act="timer-plus" aria-label="15 seconds more">+15</button>
       <button data-act="timer-skip">Skip</button>`
    : `<div class="t">${label}Rest over</div><button data-act="timer-skip">OK</button>`;
  if (bar.dataset.html !== html) { bar.innerHTML = html; bar.dataset.html = html; }
  if (left === 0 && !t.alerted) {
    t.alerted = true;
    app.store.setMeta('timer', t);
    navigator.vibrate?.([300, 150, 300]);
    beep();
  }
}
setInterval(tickTimer, 250);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tickTimer(); });

// ---------- Keep screen on during a workout ----------
let wakeLock = null;
export async function updateWakeLock() {
  const want = app.meta.keepAwake && app.activeWorkout() && !document.hidden;
  try {
    if (want && !wakeLock && navigator.wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!want && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch { wakeLock = null; }
}
document.addEventListener('visibilitychange', updateWakeLock);

// ---------- Boot ----------
async function boot() {
  try {
    app.store = await openStore();
    await app.reload();
  } catch (err) {
    document.getElementById('app').innerHTML =
      `<h1>Workouts</h1><div class="banner">Storage could not be opened: ${err.message}. Private browsing can cause this.</div>`;
    return;
  }
  window.addEventListener('hashchange', () => { closeSheet(app); render(); window.scrollTo(0, 0); });
  render();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
window.app = app; // handy for debugging in Safari's Web Inspector
boot();
