// Hand a finished workout to the iPhone Calendar as an .ics file.
import { workoutToIcs } from '../core/ics.js';
import { toast } from './components.js';

export async function addToCalendar(app, workout) {
  const names = Object.fromEntries(app.exercises().map(e => [e.id, e.name]));
  const ics = workoutToIcs(workout, names);
  const file = new File([ics], 'workout.ics', { type: 'text/calendar' });

  // Preferred: open the file directly, which on iPhone shows "Add to Calendar".
  // Fallback: the share sheet (choose Calendar or save to Files).
  if (app.meta.calendarMode === 'share' && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Workout' }); } catch { /* cancelled */ }
    return;
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  toast('Opening Calendar…');
}
