# Workout Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An installable, offline web app for iPhone that runs custom rotation plans, logs target vs actual sets, times rest, swaps exercises from a built-in library, and exports workouts to Calendar.

**Architecture:** Plain HTML/CSS/JavaScript ES modules, no build step and no runtime dependencies. All logic that can be pure lives in `js/core/` and is unit-tested with `node --test`. Persistence is an IndexedDB wrapper behind a small interface. Screens in `js/ui/` render into one `<main>` via a hash router. A service worker caches every file for offline use.

**Tech Stack:** Vanilla JS (ES2022 modules), IndexedDB, Service Worker, Web App Manifest, `node --test` for unit tests, Playwright (Chromium, iPhone 13 viewport) for UI checks.

**Spec:** `docs/superpowers/specs/2026-12-10-workout-tracker-design.md`

## Global Constraints

- No external libraries or CDNs at runtime; everything is served from the app's own folder.
- Works fully offline after first load.
- Units: kg. Rest defaults: 90 s between sets, 120 s between exercises.
- Rep target: integer or range "min-max". Target weight optional.
- Scheduling is a rotation: next session = the one after the last completed session in the plan's order, regardless of date.
- Plan length in weeks; when `today >= startDate + weeks*7 days` the plan is reported as finished.
- Swap matches on primary muscle group; equipment filters hide busy equipment; swap is session-only unless made permanent.
- Backup reminder after 14 days without an export.
- Tap targets at least 44 px. Light and dark mode follow the system setting.
- British English in all UI copy.

## Review Focus

1. Closing the app mid-workout: the in-progress workout must resume with every logged set intact.
2. Locking the phone during rest: on return the timer shows the correct remaining time (or "Rest over"), not a frozen value.
3. A plan with only one session, or with an empty session: rotation must not crash and must keep offering that session.
4. Importing a backup file that is malformed or from another app: refuse with a message, existing data untouched.
5. Swapping when every alternative is filtered out by busy equipment: show "No alternatives with free equipment" and allow clearing filters.

---

## File Structure

```
index.html                 app shell, <main id="app">, bottom tab bar
manifest.webmanifest       name, icons, display: standalone
sw.js                      cache-first service worker, versioned cache name
icons/icon-192.png, icon-512.png, apple-touch-icon.png
css/app.css
js/app.js                  router, boot, service-worker registration
js/core/library.js         built-in exercise list (data only)
js/core/plan.js            rotation + plan status + rep-target parsing
js/core/workout.js         create workout from session, log sets, swap, finish
js/core/swap.js            alternative lookup and equipment filtering
js/core/timer.js           timestamp-based rest timer maths
js/core/ics.js             calendar event text
js/core/backup.js          export/import validation
js/store.js                IndexedDB wrapper
js/ui/today.js, workout.js, plans.js, history.js, settings.js, components.js
tests/*.test.mjs           node unit tests
tests/ui.spec.mjs          Playwright smoke test
```

## Data shapes (used by every task)

```js
Exercise   { id, name, primary: MuscleGroup, secondary: MuscleGroup[], equipment: Equipment[], kind: 'weight'|'reps'|'timed', custom?: true }
MuscleGroup = 'chest'|'back'|'shoulders'|'biceps'|'triceps'|'quads'|'hamstrings'|'glutes'|'calves'|'core'|'cardio'|'full body'
Equipment   = 'barbell'|'dumbbell'|'cable'|'machine'|'bodyweight'|'bench'|'kettlebell'|'band'|'pull-up bar'|'mat'
PlannedExercise { exerciseId, sets: number, reps: {min, max}, weight?: number, restSet: number, restAfter: number }
Session    { id, name, logged: boolean, exercises: PlannedExercise[] }
Plan       { id, name, startDate: 'YYYY-MM-DD', weeks: number, sessions: Session[], active: boolean }
SetLog     { targetReps: {min,max}, targetWeight?: number, reps: number|null, weight: number|null, seconds?: number|null, done: boolean }
WorkoutExercise { exerciseId, swappedFrom?: string, planned: PlannedExercise, sets: SetLog[] }
Workout    { id, planId, sessionId, sessionName, start: ISOString, end?: ISOString, exercises: WorkoutExercise[], status: 'active'|'done' }
Timer      { endsAt: epochMs, duration: number } | null
```

### Task 1: Core plan logic

**Files:** Create `js/core/plan.js`, `tests/plan.test.mjs`, `package.json` (`"type": "module"`, script `"test": "node --test tests/"`).

**Interfaces:** Produces `parseReps(str) -> {min,max}|null`, `formatReps({min,max}) -> string`, `nextSession(plan, workouts) -> Session|null`, `planStatus(plan, today: 'YYYY-MM-DD') -> {week, totalWeeks, finished}`.

- [ ] Step 1: tests: `parseReps('10')` → `{min:10,max:10}`; `parseReps('8-12')` → `{min:8,max:12}`; `parseReps('12-8')`, `parseReps('')`, `parseReps('abc')` → `null`. `nextSession` with no done workouts → first session; after a done workout of session[1] in a 3-session plan → session[2]; after session[2] → session[0]; one-session plan always returns it; workouts from other plans ignored; empty `sessions` → `null`. `planStatus` start 2026-12-01, 8 weeks: on 2026-12-10 → `{week:2,totalWeeks:8,finished:false}`; on 2027-01-26 → `finished:true`.
- [ ] Step 2: run `npm test`, expect failures.
- [ ] Step 3: implement. "Last completed" = done workout with this `planId` and the latest `end`.
- [ ] Step 4: `npm test` passes.
- [ ] Step 5: commit.

### Task 2: Exercise library and swap

**Files:** Create `js/core/library.js`, `js/core/swap.js`, `tests/swap.test.mjs`.

**Interfaces:** Produces `LIBRARY: Exercise[]`, `MUSCLES`, `EQUIPMENT`, `alternatives(exerciseId, allExercises, busy: Equipment[]) -> Exercise[]`.

- [ ] Step 1: tests: library has ≥ 90 entries, unique ids, every `primary` in `MUSCLES`, every equipment in `EQUIPMENT`, every muscle except 'full body' has ≥ 3 entries. `alternatives('barbell-bench-press', LIBRARY, [])` all have primary 'chest' and exclude itself; with `busy=['barbell']` none needs a barbell; unknown id → `[]`; result sorted by name.
- [ ] Step 2: fail. Step 3: write library (about 100 common gym exercises, including Pilates-style mat work and cardio) and `alternatives` (an exercise is hidden if any of its equipment is busy). Step 4: pass. Step 5: commit.

### Task 3: Workout logging

**Files:** Create `js/core/workout.js`, `tests/workout.test.mjs`.

**Interfaces:** Consumes Task 1 types. Produces `startWorkout(plan, session, now) -> Workout`, `logSet(w, exIdx, setIdx, {reps, weight, seconds}) -> Workout`, `addSet(w, exIdx)`, `removeSet(w, exIdx, setIdx)`, `addExercise(w, exerciseId)`, `removeExercise(w, exIdx)`, `swapExercise(w, exIdx, newId) -> Workout`, `finishWorkout(w, now) -> Workout`, `lastPerformance(exerciseId, workouts) -> SetLog[]|null`, `applySwapToPlan(plan, sessionId, oldId, newId) -> Plan`. All return new objects (no mutation).

- [ ] Step 1: tests: `startWorkout` creates `planned.sets` SetLogs, each pre-filled `reps = targetReps.max`, `weight = planned.weight ?? null`, `done:false`; logged session (`logged:true`) gets zero exercises. `logSet` marks done and stores actuals; original unchanged. `swapExercise` keeps `planned` and existing set targets, sets `swappedFrom`, resets undone sets' weight to null. `finishWorkout` sets `status:'done'`, `end`. `lastPerformance` returns sets of the most recent done workout containing that exercise, else null. `applySwapToPlan` replaces `exerciseId` only in that session.
- [ ] Step 2–5: fail, implement, pass, commit.

### Task 4: Timer, calendar and backup

**Files:** Create `js/core/timer.js`, `js/core/ics.js`, `js/core/backup.js`, tests for each.

**Interfaces:** Produces `startTimer(seconds, now) -> Timer`, `remaining(timer, now) -> number` (whole seconds, ≥ 0), `adjust(timer, deltaSec, now) -> Timer`, `restFor(workout, exIdx, setIdx) -> number` (restSet if more sets remain in the exercise, else restAfter); `workoutToIcs(workout, exerciseNames: Record<id,string>) -> string`; `exportData(db) -> string`, `parseBackup(text) -> {ok:true,data}|{ok:false,error}`, `needsBackupReminder(lastExport: ISOString|null, now) -> boolean`.

- [ ] Step 1: tests: `remaining` after locking (now jumps 200 s on a 90 s timer) → 0; `adjust(+15)` extends; `adjust(-15)` never below 0. ICS contains `BEGIN:VCALENDAR`, `BEGIN:VEVENT`, `DTSTART`/`DTEND` in UTC `YYYYMMDDTHHMMSSZ`, `SUMMARY:Workout: <session name>`, a DESCRIPTION line listing "Bench Press: 3×10 @ 60 kg", CRLF line endings, commas/semicolons escaped. `parseBackup('{bad')` and `parseBackup('{"foo":1}')` → `ok:false`; round-trip of `exportData` → `ok:true`. Reminder true when null or > 14 days.
- [ ] Step 2–5: fail, implement, pass, commit.

### Task 5: Storage

**Files:** Create `js/store.js`.

**Interfaces:** Produces `openStore() -> Promise<Store>` with `getAll(name)`, `put(name, obj)`, `delete(name, id)`, `getMeta(key)`, `setMeta(key, val)`, `replaceAll(data)`. Object stores: `plans`, `workouts`, `exercises` (custom only), `meta`. Calls `navigator.storage.persist()` once if available.

- [ ] Step 1: covered by the Playwright test in Task 7 (IndexedDB is browser-only). Step 2: implement. Step 3: commit.

### Task 6: UI screens

**Files:** Create `index.html`, `css/app.css`, `js/app.js`, `js/ui/*.js`.

**Interfaces:** Consumes everything above. Routes: `#/today`, `#/workout`, `#/plans`, `#/plans/<id>`, `#/history`, `#/history/<exerciseId>`, `#/settings`.

- [ ] Today: active plan name, "Week n of N", next session card with Start; "Resume workout" if one is active; banner when plan finished (Repeat plan / New plan); backup reminder banner.
- [ ] Workout: each exercise card with target ("3 × 8-12 @ 60 kg"), last time's actuals, set rows with steppers for reps and weight and a tick; ticking starts the rest timer (`restFor`); sticky timer bar with −15, +15, Skip; vibrate via `navigator.vibrate` where available and a short WebAudio beep at zero; Swap button opens sheet with equipment filter chips and `alternatives`, plus "Make permanent" toggle; add exercise; Finish → summary with "Add to calendar" (download `.ics` via Blob). Active workout and timer are saved to store after every change. "Keep screen on" uses `navigator.wakeLock` when the setting is on.
- [ ] Plans: list, create/edit plan (name, start date, weeks), sessions in order with reorder up/down, each session's exercises picked from library (search + muscle filter) with sets, reps, weight, rest fields; "Pilates-style (no logging)" toggle; set active plan.
- [ ] History: done workouts newest first; per-exercise page with an inline SVG line chart of top-set weight per workout plus target line.
- [ ] Settings: export (download JSON), import (file input, confirm before replace), keep-screen-on toggle, add custom exercise.
- [ ] Commit.

### Task 7: Offline, install and end-to-end check

**Files:** Create `sw.js`, `manifest.webmanifest`, `icons/*`, `tests/ui.spec.mjs`, `README.md` (GitHub Pages and Add-to-Home-Screen steps).

- [ ] Playwright (iPhone 13 device profile, served by a local static server): create a 2-session plan → Start → log a set → timer shows ~1:30 → reload page → workout resumes with set intact → finish → history lists it → Today offers session 2. Swap with `busy=['barbell']` shows no barbell exercises. Import of malformed file shows error. Set context offline after first load → reload still renders Today.
- [ ] Screenshots of each screen in light and dark mode reviewed by eye.
- [ ] Commit.
