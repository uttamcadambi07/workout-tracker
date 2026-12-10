# Workout Tracker: Design

Date: 2026-12-10. Status: draft, awaiting approval.

## Intent

A personal workout tracker for Uttam's iPhone. He sets up his own splits and plans, logs every session at the gym, times rest periods, and records completed workouts in his calendar. It must work with no internet at the gym and stay simple to use.

## Goals

1. **Custom splits.** Sessions are named by the user (e.g. "Push A", "Legs", "Pilates"), each with an ordered list of exercises.
2. **Plans with a duration.** A plan is an ordered rotation of sessions plus a start date and a length in weeks. The app always offers the next session in the rotation, whatever the date. Missed days never put the plan behind. When the plan's length runs out, the app says so and offers to repeat the plan or start a new one.
3. **Targets and logging.** In the plan, each exercise has a target number of sets and target reps (a single number, e.g. 10, or a range, e.g. 8-12), plus an optional target weight. During the session, each set is pre-filled from the target and the actual reps and weight are logged against it, so target and actual are both kept. Extra sets can be added and planned sets skipped. While logging, last time's actuals for that exercise are shown. Exercises can be added or removed during a session without changing the plan.
4. **Exercise library and swaps.** A built-in library of common exercises (roughly 100), shipped inside the app so it works offline. Each entry has a primary muscle group, secondary muscle groups and the equipment it needs (barbell, dumbbell, cable, machine, bodyweight, bench, etc.). The user can add custom exercises with the same tags. During a workout, tapping "Swap" on an exercise lists alternatives that train the same primary muscle group, with filter buttons to hide equipment that is currently in use (e.g. "barbell taken"). The swapped exercise keeps the original's set and rep targets. A swap applies to that session only, with an option to make it permanent in the plan. History records what was actually done and that it was a swap.
5. **Rest timer.** Starts automatically when a set is ticked off. Each exercise has two rest times: between sets and after its last set (before the next exercise). Both are set in the plan, with defaults of 90 s and 120 s. During the rest, +15 s / -15 s and skip buttons are available.
6. **Calendar.** When a workout is finished, an "Add to calendar" button creates a calendar event (title, start and end time, summary of exercises) that the user confirms in the iPhone Calendar app.
7. **History and progress.** A list of past workouts, plus a simple chart per exercise (top-set weight over time, with the target shown for comparison).
8. **Offline on iPhone.** Installed from Safari to the home screen. After the first load it works fully offline.
9. **Backup.** Export all data to a file, and import it again.

## Non-goals

- No accounts, server or sync between devices.
- No Apple Health integration.
- No videos, images or technique instructions in the exercise library: names and tags only.
- No automatic progression (the app does not raise targets by itself).
- No automatic calendar writing (not possible for a web app, see Constraints).

## Anti-goals (would count as failure even if it works)

- Logging a set takes more than a tap or two at the gym.
- Data is lost without warning.
- Cluttered screens, small tap targets.

## Constraints and known risks

- **Platform:** a Progressive Web App (one HTML/CSS/JS app, no external libraries, no build step), hosted on GitHub Pages under github.com/uttamcadambi07. Data is stored on the phone (IndexedDB).
- **Timer while locked (risk):** the countdown is computed from timestamps, so it stays correct after the phone is locked or the app is in the background. Sound or vibration while the phone is locked is NOT expected to work reliably. A "keep screen on during workout" option uses the Screen Wake Lock API; whether this works in a home-screen web app depends on the iOS version (to be verified on the device).
- **Calendar (risk):** the event is delivered as an .ics file. Whether iOS opens this directly in Calendar from a home-screen web app must be verified on the device. Fallback: open the same file in Safari.
- **Storage eviction (risk):** iOS may delete web-app data in some circumstances. Home-screen apps are believed to be exempt from Safari's 7-day eviction rule, but this is not certain. Mitigation: the app asks for persistent storage and reminds the user to export a backup if none has been made for 14 days.

## Approaches considered

| Approach | Trade-offs | Decision |
|---|---|---|
| Native SwiftUI app | Automatic calendar writes and lock-screen alerts. Cannot be compiled or tested in Claude's environment. Needs Xcode and re-signing (about every 7 days on a free Apple account). | Rejected by Uttam |
| Installable web app (PWA) | Offline, testable here, free hosting, no re-signing. Calendar needs one confirmation tap. Lock-screen alerts unreliable. | **Chosen** |
| Existing app (Strong, Hevy) | Already does most of this. Not his own, less control. | Not pursued |

## Decided by Uttam

- Custom splits, not only Push/Pull/Legs.
- Plans with a set duration.
- Rest timer between sets and between exercises.
- Calendar shows workouts done.
- Simple UI, offline, iPhone.
- Web app (PWA), not native.
- Rotation scheduling, not fixed weekdays.
- Target sets and reps per exercise, with actual sets and reps logged.
- Offline exercise library by muscle group, used to swap in an alternative when equipment is taken.

## Claude's calls (correct any of these)

- Rep targets can be a range; target weight is optional.
- Swaps match on primary muscle group, filtered by equipment in use; swap is for this session unless made permanent.
- Library contents (about 100 exercises) and their muscle and equipment tags are written by Claude; user can edit and add.
- Units: kg. Rest defaults 90 s between sets, 120 s between exercises.
- Exercise types: weight and reps (default), reps only, and timed (e.g. plank). A session can also be marked "non-logged" (e.g. Pilates): tick it done, no sets.
- Screens: Today (next session, Start button), Workout (logging + timer), Plans (edit splits and rotation), History (list + per-exercise chart), Settings (backup, keep screen on).
- Light and dark mode follow the phone setting.
- Unfinished workouts survive the app being closed and can be resumed.

## Left to the builder

File layout, data schema, styling details, chart drawing, test approach.
