/**
 * Google Health API -> "Health" tab.
 *
 * Pulls weight, body fat, resting heart rate, sleep and steps (from your
 * Pixel Watch / Fitbit, plus anything else that syncs into Google Health)
 * and writes one row per day to the Health tab. The workout tracker app
 * reads those rows back.
 *
 * One-off setup is in the README (Google Cloud project + appsscript.json).
 * Then run setupGoogleHealth() once from the Apps Script editor.
 */
const GH_BASE = 'https://health.googleapis.com/v4/users/me';
const GH_DAYS = 10; // how many days back each run refreshes

// Run once from the editor: tests access, backfills 90 days, and schedules a daily run.
function setupGoogleHealth() {
  const id = ghFetch_('GET', '/identity');
  Logger.log('Connected to Google Health as user ' + id.healthUserId);
  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === 'syncGoogleHealth'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('syncGoogleHealth').timeBased().everyDays(1).atHour(6).create();
  const n = syncGoogleHealth(90);
  Logger.log('Backfilled ' + n + ' days. Daily sync scheduled for ~6am.');
}

// Called by the daily trigger, or by the app ("Sync from Google Health").
function syncGoogleHealth(days) {
  days = typeof days === 'number' ? days : GH_DAYS;
  const tz = Session.getScriptTimeZone();
  const end = new Date();
  const start = new Date(end.getTime() - days * 864e5);
  const startDay = Utilities.formatDate(start, tz, 'yyyy-MM-dd');
  const byDay = {};
  const day = function (d) { return byDay[d] || (byDay[d] = {}); };

  // Weight and body fat: latest reading of each day.
  ghList_('weight', 'weight.sample_time.civil_time >= "' + startDay + 'T00:00:00"').forEach(function (p) {
    const v = p.weight;
    if (v && v.weightGrams != null) day(civilDate_(v.sampleTime.civilTime.date)).weight = Math.round(v.weightGrams / 100) / 10;
  });
  ghList_('body-fat', 'body_fat.sample_time.civil_time >= "' + startDay + 'T00:00:00"').forEach(function (p) {
    const v = p.bodyFat;
    if (v && v.percentage != null) day(civilDate_(v.sampleTime.civilTime.date)).bodyFat = Math.round(v.percentage * 10) / 10;
  });
  // Resting heart rate: one value per day.
  ghList_('daily-resting-heart-rate', 'daily_resting_heart_rate.date >= "' + startDay + '"').forEach(function (p) {
    const v = p.dailyRestingHeartRate;
    if (v && v.beatsPerMinute != null) day(civilDate_(v.date)).restingHr = Number(v.beatsPerMinute);
  });
  // Sleep: minutes asleep, credited to the day you woke up (naps included).
  ghList_('sleep', 'sleep.interval.civil_end_time >= "' + startDay + 'T00:00:00"').forEach(function (p) {
    const v = p.sleep;
    if (!v || !v.summary || v.summary.minutesAsleep == null) return;
    const d = day(civilDate_(v.interval.civilEndTime.date));
    d.sleepMin = (d.sleepMin || 0) + Number(v.summary.minutesAsleep);
  });
  // Steps: daily totals, in 30-day chunks (the API allows at most 90 days per request).
  const stepsEnd = new Date(end.getTime() + 864e5);
  for (let from = start; from < stepsEnd; from = new Date(from.getTime() + 30 * 864e5)) {
    const to = new Date(Math.min(from.getTime() + 30 * 864e5, stepsEnd.getTime()));
    const req = { range: { start: { date: ymd_(from, tz) }, end: { date: ymd_(to, tz) } }, windowSizeDays: 1, pageSize: 90 };
    (ghFetch_('POST', '/dataTypes/steps/dataPoints:dailyRollUp', req).rollupDataPoints || []).forEach(function (p) {
      if (p.steps && p.steps.countSum != null) day(civilDate_(p.civilStartTime.date)).steps = Number(p.steps.countSum);
    });
  }

  const rows = Object.keys(byDay).sort().map(function (d) {
    const x = byDay[d];
    return ['gh-' + d, d, val_(x.weight), val_(x.bodyFat), '', val_(x.restingHr), '',
      x.sleepMin != null ? Math.round(x.sleepMin / 6) / 10 : '', val_(x.steps), '', 'Google Health'];
  });
  if (rows.length) upsert('Health', HEALTH_HEADERS, rows, 0);
  return rows.length;
}

// Rows the app should merge: Google Health rows from the last `days` days.
function googleHealthRows(days) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Health');
  if (!sh || sh.getLastRow() < 2) return [];
  const since = Utilities.formatDate(new Date(Date.now() - (days || 30) * 864e5), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return sh.getRange(2, 1, sh.getLastRow() - 1, HEALTH_HEADERS.length).getDisplayValues()
    .filter(function (r) { return String(r[0]).indexOf('gh-') === 0 && r[1] >= since; });
}

// ---- helpers ----
function ghList_(dataType, filter) {
  const out = [];
  let token = '';
  for (let page = 0; page < 20; page++) {
    let q = '?pageSize=' + (dataType === 'sleep' ? 25 : 1000) + '&filter=' + encodeURIComponent(filter);
    if (token) q += '&pageToken=' + encodeURIComponent(token);
    const res = ghFetch_('GET', '/dataTypes/' + dataType + '/dataPoints' + q);
    (res.dataPoints || []).forEach(function (p) { out.push(p); });
    token = res.nextPageToken;
    if (!token) break;
  }
  return out;
}

function ghFetch_(method, path, body) {
  const opts = {
    method: method,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), Accept: 'application/json' },
    muteHttpExceptions: true,
  };
  if (body) { opts.contentType = 'application/json'; opts.payload = JSON.stringify(body); }
  const res = UrlFetchApp.fetch(GH_BASE + path, opts);
  const code = res.getResponseCode();
  const text = res.getContentText();
  if (code >= 300) {
    if (text.indexOf('ACCOUNT_NOT_LINKED') >= 0) throw new Error('Your Google account is not linked to Google Health yet. Open the Fitbit app and sign in with this Google account, then try again.');
    throw new Error('Google Health API ' + code + ' on ' + path + ': ' + text.slice(0, 300));
  }
  return text ? JSON.parse(text) : {};
}

function civilDate_(d) {
  return d.year + '-' + ('0' + d.month).slice(-2) + '-' + ('0' + d.day).slice(-2);
}

function ymd_(date, tz) {
  const p = Utilities.formatDate(date, tz, 'yyyy-M-d').split('-');
  return { year: Number(p[0]), month: Number(p[1]), day: Number(p[2]) };
}

function val_(x) { return x == null ? '' : x; }
