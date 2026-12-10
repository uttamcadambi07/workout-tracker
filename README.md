# Workout Tracker

A personal workout tracker that runs on an iPhone as a home-screen app and works offline.

- Custom splits and plans with a set length in weeks. Sessions run in rotation: the app always offers the session after the last one completed.
- Each set has its own target in the plan (reps or a rep range, kg, or seconds for timed exercises). Actual reps and weight are logged per set.
- Rest timer that starts when a set is ticked. It uses separate rest times between sets and between exercises.
- Built-in library of 114 exercises tagged by muscle group and equipment. Swap mid-workout, hiding equipment that is in use.
- History and a progress page per exercise: volume chart (sum of reps × kg per session) and three personal bests (best session volume, heaviest weight, best single set). New records are announced when a workout is finished.
- "Add to calendar" for finished workouts.
- Data stays on the phone. Export and import a backup from Settings.

## Put it online (GitHub Pages, free)

1. Create a new **public** repository on GitHub, e.g. `workout-tracker`.
2. Upload every file in this folder (keep the folder structure). You can drag and drop on github.com with "Add file → Upload files", or use git:
   ```bash
   git remote add origin https://github.com/<your-username>/workout-tracker.git
   git push -u origin master
   ```
3. In the repository: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, branch `master`, folder `/ (root)`, Save.
4. After a minute or two the app is at `https://<your-username>.github.io/workout-tracker/`.

The `docs/` and `tests/` folders are not needed by the app, but they do no harm.

## Install on the iPhone

1. Open the GitHub Pages address in **Safari** (it must be Safari).
2. Tap the **Share** button, then **Add to Home Screen**, then **Add**.
3. Open it from the home-screen icon once while online. After that it works with no internet.

Always open it from the home-screen icon. The copy in Safari keeps separate data.

## Things to check on your phone

These depend on iOS and could not be tested here:

- **Rest timer alert while the phone is locked.** Probably won't sound. The time shown is always correct when you look. Turn on **Settings → Keep screen on** to stop the phone locking during a workout.
- **Add to calendar.** If tapping it doesn't open Calendar, switch **Settings → Calendar** to "Use the share sheet" and try again.
- **Backups.** iOS can occasionally clear data for web apps. Export a backup now and then (the app reminds you after 14 days).

## Updating the app

After changing any file, edit `sw.js` and bump `VERSION` (e.g. `'v1'` to `'v2'`). Then upload the changes. The phone picks up the new version the next time the app is opened online (sometimes it takes a second open).

## Development

- Unit tests: `npm test` (Node 18 or newer).
- End-to-end test (needs Playwright installed): serve the folder with `python3 -m http.server 8765`, then `node tests/ui.e2e.mjs`.
- Code layout: `js/core/` holds the logic (pure functions, unit-tested), `js/ui/` holds one file per screen, `js/store.js` handles storage, and `sw.js` provides offline support.
- Exercise library: edit `js/core/library.js` (one line per exercise). Remember to bump `VERSION` in `sw.js`.
