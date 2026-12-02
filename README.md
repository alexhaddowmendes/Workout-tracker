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

### 4b. Automatic health data from Google Health (Pixel Watch / Fitbit)
The Sheet script pulls weight, body fat, resting heart rate, sleep and steps from the [Google Health API](https://developers.google.com/health/about) every morning. It writes one row per day (ID `gh-<date>`) to the **Health** tab, and the app picks those rows up when it opens. Values you type into the app yourself always win over Google's. Muscle mass isn't in the Google Health API, so keep importing that from a Renpho CSV.

The setup is one-off and takes about 15 minutes:

1. Make sure the **Fitbit app** on your phone is signed in with the same Google account as the Sheet. Google Health data lives there.
2. In [Google Cloud console](https://console.cloud.google.com/), create a project (e.g. `workout-tracker`).
3. **APIs & Services → Library**: search **Google Health API** and enable it.
4. **Google Auth Platform → Get started**: app name `Workout Tracker`, your email, Audience **External**.
   - **Data Access → Add or remove scopes**: add `.../auth/googlehealth.health_metrics_and_measurements.readonly`, `.../auth/googlehealth.sleep.readonly` and `.../auth/googlehealth.activity_and_fitness.readonly`.
   - **Audience**: add your Gmail as a test user, then **Publish app**. In *Testing* mode Google expires sign-ins after 7 days, which would stop the daily sync. Publishing doesn't need verification for your own use; you'll just see an "unverified app" warning once.
5. Copy the **project number** (Cloud console → Project settings).
6. In the Sheet's Apps Script editor, open **Project Settings**:
   - Tick *Show "appsscript.json" manifest file in editor*.
   - Under *Google Cloud Platform (GCP) Project*, choose **Change project** and paste the project number.
7. In the editor:
   - Replace `appsscript.json` with [`apps-script/appsscript.json`](apps-script/appsscript.json). Change `timeZone` if you're not in the UK.
   - Add a new script file `GoogleHealth` and paste in [`apps-script/GoogleHealth.gs`](apps-script/GoogleHealth.gs).
   - Update `Code.gs` to the latest version.
8. **Give the script its own Google Health sign-in.** Google Health rejects the script's built-in token because it also carries Sheets permissions.
   1. In Cloud console → Google Auth Platform → **Clients → Create client**, choose **Web application**.
   2. Under *Authorized redirect URIs*, add `https://script.google.com/macros/d/<SCRIPT_ID>/usercallback`. The script ID is in Apps Script → Project Settings → IDs; running `authorizeGoogleHealth` also prints the full URI.
   3. Click **Create** and copy the client ID and client secret.
   4. In Apps Script → Project Settings → **Script properties**, add `GH_CLIENT_ID` and `GH_CLIENT_SECRET`. They're kept out of the code on purpose.
   5. Run **authorizeGoogleHealth**, open the link it logs, approve every box, then close the tab.
   6. Run **setupGoogleHealth**. The log should say it backfilled up to 90 days and scheduled a daily run at about 6am.
9. **Deploy → Manage deployments → ✎ → Version: New version → Deploy**, so the web app gets the new health actions. The URL stays the same.

After that, the app's **Health** tab has a *Sync from Google Health* button for an on-demand refresh. Resting HR and sleep feed the fatigue flags automatically. Renpho readings also come through if Renpho writes to Health Connect and that syncs into Google Health. Otherwise keep using the CSV import.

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
| `apps-script/GoogleHealth.gs`, `apps-script/appsscript.json` | Daily Google Health API pull into the Sheet |
| `js/ai.js` | AI context, structured suggestions, applying them |
| `js/timer.js` | Rest timer, vibration, wake lock |
| `sw.js`, `manifest.webmanifest` | Offline + installable app |

No build step. To run it locally: `python3 -m http.server`, then open `http://localhost:8000`.
