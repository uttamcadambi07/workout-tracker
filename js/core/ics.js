// Calendar event (.ics) for a finished workout. iPhone Calendar opens these files.

const escape = text => String(text).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const utc = iso => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

function describeSet(s) {
  if (s.seconds != null) return `${s.seconds} s`;
  if (s.weight != null) return `${s.reps}×${s.weight} kg`;
  return `${s.reps} reps`;
}

export function workoutToIcs(workout, exerciseNames) {
  const lines = workout.exercises
    .map(ex => {
      const sets = ex.sets.filter(s => s.done).map(describeSet);
      return sets.length ? `${exerciseNames[ex.exerciseId] ?? ex.exerciseId}: ${sets.join(', ')}` : null;
    })
    .filter(Boolean);
  const event = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Workout Tracker//EN',
    'BEGIN:VEVENT',
    `UID:${workout.id}@workout-tracker`,
    `DTSTAMP:${utc(workout.end)}`,
    `DTSTART:${utc(workout.start)}`,
    `DTEND:${utc(workout.end)}`,
    `SUMMARY:${escape('Workout: ' + workout.sessionName)}`,
    `DESCRIPTION:${escape(lines.join('\n'))}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return event.join('\r\n') + '\r\n';
}
