import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportData, parseBackup, needsBackupReminder } from '../js/core/backup.js';

const db = { plans: [{ id: 'p1', sessions: [] }], workouts: [], exercises: [], meta: { activePlanId: 'p1' } };
test('round trip', () => {
  const r = parseBackup(exportData(db));
  assert.equal(r.ok, true);
  assert.deepEqual(r.data.plans, db.plans);
});
test('malformed JSON refused', () => assert.equal(parseBackup('{bad').ok, false));
test('wrong shape refused', () => {
  assert.equal(parseBackup('{"foo":1}').ok, false);
  assert.equal(parseBackup('{"app":"workout-tracker","version":1,"plans":"x","workouts":[],"exercises":[]}').ok, false);
});
test('error message given', () => assert.equal(typeof parseBackup('[]').error, 'string'));
test('backup reminder', () => {
  const now = Date.parse('2026-12-20T00:00:00Z');
  assert.equal(needsBackupReminder(null, now), true);
  assert.equal(needsBackupReminder('2026-12-01T00:00:00Z', now), true);
  assert.equal(needsBackupReminder('2026-12-10T00:00:00Z', now), false);
});
