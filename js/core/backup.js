// Backup export/import. Import is checked before anything is replaced.

const APP = 'workout-tracker';
const DAY = 24 * 60 * 60 * 1000;

export function exportData(db) {
  return JSON.stringify({ app: APP, version: 1, exportedAt: new Date().toISOString(), ...db }, null, 1);
}

export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not a valid backup (it could not be read).' };
  }
  if (!data || typeof data !== 'object' || data.app !== APP)
    return { ok: false, error: 'This file is not a Workout Tracker backup.' };
  for (const key of ['plans', 'workouts', 'exercises'])
    if (!Array.isArray(data[key])) return { ok: false, error: `The backup is damaged (missing ${key}).` };
  return { ok: true, data: { plans: data.plans, workouts: data.workouts, exercises: data.exercises, meta: data.meta ?? {} } };
}

export function needsBackupReminder(lastExport, now) {
  if (!lastExport) return true;
  return now - Date.parse(lastExport) > 14 * DAY;
}
