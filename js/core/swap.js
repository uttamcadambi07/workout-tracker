// Swap lookup: exercises for the same primary muscle group,
// leaving out any that need equipment marked as busy.
export function alternatives(exerciseId, allExercises, busy) {
  const original = allExercises.find(e => e.id === exerciseId);
  if (!original) return [];
  return allExercises
    .filter(e => e.id !== exerciseId && e.primary === original.primary)
    .filter(e => !e.equipment.some(q => busy.includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name));
}
