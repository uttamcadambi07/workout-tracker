// Settings: backup export/import, keep screen on, calendar method, custom exercises.
import { exportData, parseBackup } from '../core/backup.js';
import { MUSCLES, EQUIPMENT } from '../core/library.js';
import { esc, newId, fmtDate, openSheet, closeSheet, toast } from './components.js';
import { updateWakeLock } from '../app.js';

export function render(app) {
  const last = app.meta.lastExport;
  return `<h1>Settings</h1>
    <h3>Backup</h3>
    <div class="card">
      <p class="small muted">Your data lives only on this phone. ${last ? `Last backup: ${fmtDate(last)}.` : 'No backup yet.'}</p>
      <button class="primary big" data-act="export">Export backup</button>
      <label class="btn big" style="margin-top:10px;width:100%">Import backup<input type="file" accept=".json,application/json" data-change="import" hidden></label>
    </div>
    <h3>During workouts</h3>
    <div class="card">
      <label class="row between"><span>Keep screen on</span><input type="checkbox" data-change="keep-awake" ${app.meta.keepAwake ? 'checked' : ''}></label>
      <p class="small muted">Stops the phone locking mid-workout so the rest timer can beep. Uses more battery. ${'wakeLock' in navigator ? '' : 'Not supported on this device.'}</p>
    </div>
    <h3>Calendar</h3>
    <div class="card">
      <label class="field">"Add to calendar" should
        <select data-change="cal-mode">
          <option value="open" ${app.meta.calendarMode !== 'share' ? 'selected' : ''}>Open the event in Calendar</option>
          <option value="share" ${app.meta.calendarMode === 'share' ? 'selected' : ''}>Use the share sheet</option>
        </select></label>
      <p class="small muted">If one doesn't work on your phone, try the other.</p>
    </div>
    <h3>My exercises</h3>
    <div class="card">
      ${app.custom.map(e => `<div class="list-item"><span class="grow">${esc(e.name)}<br><span class="small muted">${esc(e.primary)} · ${esc(e.equipment.join(', '))}</span></span></div>`).join('') || '<p class="small muted">Exercises you add appear here and in the library.</p>'}
      <button class="big" data-act="add-custom">＋ Add exercise</button>
    </div>
    <p class="small muted" style="text-align:center">Workout Tracker · built-in library of ${app.exercises().length - app.custom.length} exercises</p>`;
}

function download(text, filename, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function customForm(state) {
  return `<div class="row between"><h2>New exercise</h2><button class="link" data-act="close">Close</button></div>
    <label class="field">Name<input value="${esc(state.name)}" data-input="name"></label>
    <label class="field">Main muscle group<select data-change="primary">${MUSCLES.map(m => `<option ${m === state.primary ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
    <label class="field">Logged as<select data-change="kind">
      <option value="weight" ${state.kind === 'weight' ? 'selected' : ''}>Reps and weight</option>
      <option value="reps" ${state.kind === 'reps' ? 'selected' : ''}>Reps only</option>
      <option value="timed" ${state.kind === 'timed' ? 'selected' : ''}>Time (seconds)</option></select></label>
    <p class="small muted">Equipment needed</p>
    <div class="row wrap">${EQUIPMENT.map(q => `<button class="chip ${state.equipment.includes(q) ? 'on' : ''}" data-act="eq" data-q="${q}">${q}</button>`).join('')}</div>
    <button class="primary big" data-act="save">Save exercise</button>`;
}

export const actions = {
  async export(app) {
    const data = { plans: app.plans, workouts: app.workouts, exercises: app.custom,
      meta: Object.fromEntries(Object.entries(app.meta).filter(([k]) => k !== 'timer')) };
    const stamp = new Date().toISOString().slice(0, 10);
    download(exportData(data), `workouts-backup-${stamp}.json`, 'application/json');
    await app.setMeta('lastExport', new Date().toISOString());
    app.render();
  },
  async import(app, el) {
    const file = el.files?.[0];
    if (!file) return;
    const result = parseBackup(await file.text());
    el.value = '';
    if (!result.ok) { toast(result.error); return; }
    const d = result.data;
    openSheet(app, `<h2>Replace all data?</h2>
      <p>The backup has ${d.plans.length} plan(s) and ${d.workouts.length} workout(s). Everything currently on this phone will be replaced.</p>
      <button class="big danger" data-act="yes">Replace with backup</button><button class="big" data-act="no">Cancel</button>`, {
      no: () => closeSheet(app),
      yes: async () => {
        await app.store.replaceAll(d);
        await app.reload();
        closeSheet(app);
        toast('Backup restored');
        app.go('#/today');
      },
    });
  },
  async 'keep-awake'(app, el) { await app.setMeta('keepAwake', el.checked); updateWakeLock(); },
  async 'cal-mode'(app, el) { await app.setMeta('calendarMode', el.value); },
  'add-custom'(app) {
    const state = { name: '', primary: 'chest', kind: 'weight', equipment: [] };
    const refresh = () => openSheet(app, customForm(state), handlers);
    const handlers = {
      close: () => closeSheet(app),
      name: (app, el) => { state.name = el.value; },
      primary: (app, el) => { state.primary = el.value; },
      kind: (app, el) => { state.kind = el.value; },
      eq: (app, el) => {
        const q = el.dataset.q;
        state.equipment = state.equipment.includes(q) ? state.equipment.filter(x => x !== q) : [...state.equipment, q];
        refresh();
      },
      save: async () => {
        const name = state.name.trim();
        if (!name) { toast('Please give the exercise a name'); return; }
        if (app.exercises().some(e => e.name.toLowerCase() === name.toLowerCase())) { toast('An exercise with that name already exists'); return; }
        await app.saveCustom({ id: 'custom-' + newId(), name, primary: state.primary, secondary: [],
          equipment: state.equipment.length ? state.equipment : ['bodyweight'], kind: state.kind, custom: true });
        closeSheet(app);
        app.render();
        toast('Exercise added');
      },
    };
    refresh();
  },
};
