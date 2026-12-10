import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workoutToIcs } from '../js/core/ics.js';

const w = { id: 'w1', sessionName: 'Push; heavy, day', start: '2026-12-10T18:00:00.000Z', end: '2026-12-10T18:45:30.000Z',
  exercises: [{ exerciseId: 'bp', sets: [{ reps: 10, weight: 60, done: true }, { reps: 10, weight: 60, done: true }, { reps: 8, weight: 60, done: true }, { reps: 9, weight: 60, done: false }] },
              { exerciseId: 'pl', sets: [{ reps: null, weight: null, seconds: 60, done: true }] }] };
const ics = workoutToIcs(w, { bp: 'Bench Press', pl: 'Plank' });

test('has calendar structure and CRLF', () => {
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.includes('BEGIN:VEVENT\r\n'));
  assert.ok(ics.trimEnd().endsWith('END:VCALENDAR'));
  assert.ok(!/[^\r]\n/.test(ics));
});
test('UTC times', () => {
  assert.ok(ics.includes('DTSTART:20261210T180000Z'));
  assert.ok(ics.includes('DTEND:20261210T184530Z'));
});
test('summary escaped', () => assert.ok(ics.includes('SUMMARY:Workout: Push\\; heavy\\, day')));
test('description lists done sets', () => {
  assert.ok(ics.includes('Bench Press: 10×60 kg\\, 10×60 kg\\, 8×60 kg'));
  assert.ok(ics.includes('Plank: 60 s'));
});
