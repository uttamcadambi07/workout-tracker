// Shared UI helpers: escaping, bottom sheets, toasts, exercise picker.
import { MUSCLES } from '../core/library.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const fmtDate = iso => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
export const fmtTime = iso => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const minutes = (a, b) => Math.max(1, Math.round((Date.parse(b) - Date.parse(a)) / 60000));

// Bottom sheet. `actions` handles data-act / data-change / data-input inside it.
export function openSheet(app, html, actions) {
  app.sheetActions = actions;
  document.getElementById('sheet-root').innerHTML = `<div class="overlay"><div class="sheet">${html}</div></div>`;
}
export function updateSheet(html) {
  const sheet = document.querySelector('.sheet');
  if (sheet) sheet.innerHTML = html;
}
export function closeSheet(app) {
  app.sheetActions = {};
  document.getElementById('sheet-root').innerHTML = '';
}

export function toast(message) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  document.body.append(el);
  setTimeout(() => el.remove(), 2600);
}

// Pick an exercise from the library (and custom ones). Calls onPick(id).
export function openExercisePicker(app, title, onPick) {
  const state = { query: '', muscle: null };
  const body = () => {
    const q = state.query.toLowerCase();
    const list = app.exercises()
      .filter(e => !state.muscle || e.primary === state.muscle)
      .filter(e => !q || e.name.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
    return `
      <div class="sheet-head">
        <div class="row between"><h2>${esc(title)}</h2><button class="link" data-act="close">Close</button></div>
        <input type="search" placeholder="Search exercises" value="${esc(state.query)}" data-input="search" autocomplete="off">
        <div class="row wrap" style="margin-top:8px">
          ${MUSCLES.map(m => `<button class="chip ${state.muscle === m ? 'on' : ''}" data-act="muscle" data-m="${m}">${m}</button>`).join('')}
        </div>
      </div>
      <div class="card" id="pick-list">
        ${list.map(e => `<a class="list-item" href="#" data-act="pick" data-id="${esc(e.id)}">
            <span class="grow">${esc(e.name)}<br><span class="small muted">${esc(e.primary)} · ${esc(e.equipment.join(', '))}</span></span><span>＋</span></a>`).join('')
          || '<p class="muted">No exercises match.</p>'}
      </div>`;
  };
  const refreshList = () => {
    // Re-render only the list so the search box keeps focus while typing
    const tmp = document.createElement('div');
    tmp.innerHTML = body();
    document.getElementById('pick-list').replaceWith(tmp.querySelector('#pick-list'));
  };
  openSheet(app, body(), {
    close: () => closeSheet(app),
    search: (app, el) => { state.query = el.value; refreshList(); },
    muscle: (app, el) => { state.muscle = state.muscle === el.dataset.m ? null : el.dataset.m; updateSheet(body()); },
    pick: async (app, el) => { closeSheet(app); await onPick(el.dataset.id); },
  });
}
