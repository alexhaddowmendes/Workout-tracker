# Workout Tracker

A phone-first web app for running a four-day 5/3/1 programme. It installs to the Android home screen, works offline in the gym, and syncs every set to a Google Sheet.

## What it does

- **Today:** pick the week (1–3 or deload) and the session (Lower A, Upper A, Lower B, Upper B). The app suggests the next session you haven't done this week.
- **Workout:** 5/3/1 weights come from your training maxes, and FSL sets are dropped in deload week. Accessory targets use double progression from your last session. Log weight, reps and reps in reserve (RIR) per set, and add notes per workout or per exercise.
- **Rest timer:** 3:00 for main lifts, 2:00 for FSL and 1:30 for accessories (editable). Supersets rest only after the last exercise of each round. The timer vibrates and beeps, and keeps the screen awake during a workout.
- **Swaps:** each exercise lists alternatives with the same movement pattern. Ones that clash with your injuries are flagged. A swap can be for today only or saved to the plan.
- **Injuries and rehab:** each injury lists "avoid" and "caution" movement tags. Rehab exercises are added to the days you choose while the injury is active.
- **AI coach:** type a note about a workout or an exercise. The AI gets your plan, history, injuries and health data, and returns suggested changes with **Accept / Reject** buttons. Accepted changes update the plan.
- **What it works out from your data:**
  - next-session targets
  - whether to raise or repeat each training max at the end of a cycle
  - e1RM trend charts
  - fatigue flags: missed top sets, e1RM drop, accessories close to failure, resting HR up, short sleep
- **Health:** log weight, body fat, muscle mass, resting HR, sleep, steps and cardio. You can also import a CSV from Renpho, Health Connect or Fitbit, or Hevy measurements.
- **Data:**
  - one-off Hevy CSV import
  - JSON backup and restore
  - Google Sheet sync through Apps Script

Dumbbell weights are logged as the **pair total** (2 × 32 kg = 64), the same as your Hevy history.

## Set up

### 1. Host it on GitHub Pages
Settings → Pages → Source: *Deploy from a branch* → `main` / `(root)`. The site appears at `https://<user>.github.io/workout-tracker/`.

> GitHub Pages for a **private** repo needs GitHub Pro. Otherwise make the repo public. The code contains the default programme and injury list, but none of your logged data: that stays on your phone and in your Sheet.

### 2. Install on your phone
Open the Pages URL in Chrome on Android → ⋮ → *Add to Home screen* / *Install app*.

### 3. Import your Hevy history
Settings → Data → *Import Hevy workouts CSV*. Re-importing the same file skips workouts already imported.

### 4. Connect the Google Sheet
1. Open the Sheet → Extensions → Apps Script.
2. Paste in [`apps-script/Code.gs`](apps-script/Code.gs) and set `TOKEN` to a long random phrase.
3. Deploy → New deployment → *Web app*, with Execute as **Me** and access set to **Anyone**. Copy the `/exec` URL.
4. In the app, go to Settings → Google Sheet. Paste the URL and the same token, then tap **Test**.

Workouts go to a **Log** tab and health entries to a **Health** tab. The "Todays Weights" calculator tab is not touched.

### 5. AI key
Claude Pro doesn't include API access. Create a key at console.anthropic.com and paste it into Settings → AI. The key stays on your phone and is sent only to the AI provider. The provider can also be set to any OpenAI-compatible API (base URL + key + model).

## Files

| Path | What |
| --- | --- |
| `index.html`, `css/styles.css` | Page shell and styles (light/dark) |
| `js/app.js` | Views: Today, Workout, History, Progress, Health, Settings |
| `js/seed.js` | Default programme, exercise library, injuries |
| `js/calc.js` | 5/3/1 maths, targets, e1RM, TM check, fatigue flags |
| `js/importers.js` | Hevy and health CSV import |
| `js/sync.js`, `apps-script/Code.gs` | Google Sheet sync |
| `js/ai.js` | AI context, structured suggestions, applying them |
| `js/timer.js` | Rest timer, vibration, wake lock |
| `sw.js`, `manifest.webmanifest` | Offline + installable app |

No build step. To run it locally: `python3 -m http.server`, then open `http://localhost:8000`.
