/**
 * Google Health API -> "Health" tab.
 *
 * Pulls weight, body fat, resting heart rate, sleep and steps (from your
 * Pixel Watch / Fitbit, plus anything else that syncs into Google Health)
 * and writes one row per day to the Health tab. The workout tracker app
 * reads those rows back.
 *
 * Google Health only accepts tokens that carry Google Health scopes alone,
 * so this file signs in separately with its own OAuth client (the script's
 * built-in token also carries Sheets/trigger scopes and is rejected).
 *
 * One-off setup (details in the README):
 *   1. Create a Web application OAuth client in the Cloud project and add
 *      the redirect URI that authorizeGoogleHealth() prints.
 *   2. Project Settings -> Script properties: GH_CLIENT_ID, GH_CLIENT_SECRET.
 *   3. Run authorizeGoogleHealth(), open the printed link, approve.
 *   4. Run setupGoogleHealth().
 */
const GH_BASE = 'https://health.googleapis.com/v4/users/me';
const GH_DAYS = 10; // how many days back each run refreshes
const GH_SCOPES = [
  'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly',
  'https://www.googleapis.com/auth/googlehealth.sleep.readonly',
  'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly',
];

// ---- Sign-in (run once) ----
function ghRedirectUri_() {
  return 'https://script.google.com/macros/d/' + ScriptApp.getScriptId() + '/usercallback';
}

function ghClient_() {
  const p = PropertiesService.getScriptProperties();
  const id = p.getProperty('GH_CLIENT_ID'), secret = p.getProperty('GH_CLIENT_SECRET');
  if (!id || !secret) throw new Error('Add GH_CLIENT_ID and GH_CLIENT_SECRET under Project Settings -> Script properties first. Redirect URI to register on the client: ' + ghRedirectUri_());
  return { id: id, secret: secret };
}

// Prints a link: open it, approve, and the script stores a long-lived sign-in.
function authorizeGoogleHealth() {
  Logger.log('Redirect URI (must be listed on the OAuth client): ' + ghRedirectUri_());
  const c = ghClient_();
  const state = ScriptApp.newStateToken().withMethod('ghAuthCallback').withTimeout(3600).createToken();
  const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + [
    'client_id=' + encodeURIComponent(c.id),
    'redirect_uri=' + encodeURIComponent(ghRedirectUri_()),
    'response_type=code',
    'access_type=offline',
    'prompt=consent',
    'scope=' + encodeURIComponent(GH_SCOPES.join(' ')),
    'state=' + encodeURIComponent(state),
  ].join('&');
  Logger.log('Open this link, sign in and approve all boxes:\n' + url);
}

function ghAuthCallback(request) {
  const p = request.parameter || {};
  if (p.error || !p.code) return HtmlService.createHtmlOutput('<p>Not connected: ' + (p.error || 'no code returned') + '. Run authorizeGoogleHealth again.</p>');
  const c = ghClient_();
  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post', muteHttpExceptions: true,
    payload: { code: p.code, client_id: c.id, client_secret: c.secret, redirect_uri: ghRedirectUri_(), grant_type: 'authorization_code' },
  });
  const tok = JSON.parse(res.getContentText());
  if (!tok.refresh_token) return HtmlService.createHtmlOutput('<p>Sign-in failed: ' + res.getContentText().slice(0, 300) + '</p>');
  PropertiesService.getUserProperties().setProperty('GH_REFRESH_TOKEN', tok.refresh_token);
  CacheService.getUserCache().put('GH_ACCESS_TOKEN', tok.access_token, 3300);
  return HtmlService.createHtmlOutput('<p style="font:18px system-ui">Google Health connected ✓ You can close this tab and run <b>setupGoogleHealth</b>.</p>');
}

function ghToken_() {
  const cache = CacheService.getUserCache();
  const cached = cache.get('GH_ACCESS_TOKEN');
  if (cached) return cached;
  const refresh = PropertiesService.getUserProperties().getProperty('GH_REFRESH_TOKEN');
  if (!refresh) throw new Error('Not signed in to Google Health yet: run authorizeGoogleHealth first.');
  const c = ghClient_();
  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post', muteHttpExceptions: true,
    payload: { client_id: c.id, client_secret: c.secret, refresh_token: refresh, grant_type: 'refresh_token' },
  });
  const tok = JSON.parse(res.getContentText());
  if (!tok.access_token) throw new Error('Google Health sign-in expired or was revoked (' + (tok.error || res.getResponseCode()) + '): run authorizeGoogleHealth again.');
  cache.put('GH_ACCESS_TOKEN', tok.access_token, Math.min(3300, (tok.expires_in || 3600) - 120));
  return tok.access_token;
}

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
  safeEach_(ghList_('weight', 'weight.sample_time.civil_time >= "' + startDay + 'T00:00:00"'), 'weight', function (p) {
    const v = p.weight;
    if (v && v.weightGrams != null) day(sampleDate_(v.sampleTime, tz)).weight = Math.round(v.weightGrams / 100) / 10;
  });
  safeEach_(ghList_('body-fat', 'body_fat.sample_time.civil_time >= "' + startDay + 'T00:00:00"'), 'body-fat', function (p) {
    const v = p.bodyFat;
    if (v && v.percentage != null) day(sampleDate_(v.sampleTime, tz)).bodyFat = Math.round(v.percentage * 10) / 10;
  });
  // Resting heart rate: one value per day.
  safeEach_(ghList_('daily-resting-heart-rate', 'daily_resting_heart_rate.date >= "' + startDay + '"'), 'daily-resting-heart-rate', function (p) {
    const v = p.dailyRestingHeartRate;
    if (v && v.beatsPerMinute != null) day(civilDate_(v.date)).restingHr = Number(v.beatsPerMinute);
  });
  // Sleep: minutes asleep, credited to the day you woke up (naps included).
  safeEach_(ghList_('sleep', 'sleep.interval.civil_end_time >= "' + startDay + 'T00:00:00"'), 'sleep', function (p) {
    const v = p.sleep;
    if (!v || !v.summary || v.summary.minutesAsleep == null) return;
    const d = day(intervalEndDate_(v.interval, tz));
    d.sleepMin = (d.sleepMin || 0) + Number(v.summary.minutesAsleep);
  });
  // Steps: daily totals, in 30-day chunks (the API allows at most 90 days per request).
  const stepsEnd = new Date(end.getTime() + 864e5);
  for (let from = start; from < stepsEnd; from = new Date(from.getTime() + 30 * 864e5)) {
    const to = new Date(Math.min(from.getTime() + 30 * 864e5, stepsEnd.getTime()));
    const req = { range: { start: { date: ymd_(from, tz) }, end: { date: ymd_(to, tz) } }, windowSizeDays: 1, pageSize: 90 };
    safeEach_(ghFetch_('POST', '/dataTypes/steps/dataPoints:dailyRollUp', req).rollupDataPoints || [], 'steps', function (p) {
      if (p.steps && p.steps.countSum != null) day(civilDate_((p.civilStartTime || {}).date)).steps = Number(p.steps.countSum);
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
  return ghListRaw_(dataType, filter);
}

// Runs fn on each item; one malformed record is logged and skipped.
function safeEach_(items, label, fn) {
  items.forEach(function (p) {
    try { fn(p); } catch (e) { Logger.log('Skipped one ' + label + ' record (' + e.message + '): ' + JSON.stringify(p).slice(0, 400)); }
  });
}

function ghListRaw_(dataType, filter) {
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
    headers: { Authorization: 'Bearer ' + ghToken_(), Accept: 'application/json' },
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

// Local date of a sample: the civil date when present, else the physical
// time shifted by the recorded UTC offset (e.g. "3600s"), else script time zone.
function sampleDate_(t, tz) {
  if (t.civilTime && t.civilTime.date) return civilDate_(t.civilTime.date);
  return localDate_(t.physicalTime, t.utcOffset, tz);
}

function intervalEndDate_(iv, tz) {
  if (iv.civilEndTime && iv.civilEndTime.date) return civilDate_(iv.civilEndTime.date);
  return localDate_(iv.endTime, iv.endUtcOffset, tz);
}

function localDate_(iso, offset, tz) {
  if (!iso) throw new Error('no timestamp');
  const t = new Date(iso);
  if (offset != null && /^-?[\d.]+s$/.test(offset)) {
    return new Date(t.getTime() + parseFloat(offset) * 1000).toISOString().slice(0, 10);
  }
  return Utilities.formatDate(t, tz, 'yyyy-MM-dd');
}

// Logs one raw record of each type: handy if Google's format differs from the docs.
function logGoogleHealthSample() {
  const since = Utilities.formatDate(new Date(Date.now() - 7 * 864e5), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  [['weight', 'weight.sample_time.civil_time >= "' + since + 'T00:00:00"'],
   ['body-fat', 'body_fat.sample_time.civil_time >= "' + since + 'T00:00:00"'],
   ['daily-resting-heart-rate', 'daily_resting_heart_rate.date >= "' + since + '"'],
   ['sleep', 'sleep.interval.civil_end_time >= "' + since + 'T00:00:00"']].forEach(function (x) {
    try {
      const pts = ghListRaw_(x[0], x[1]);
      Logger.log(x[0] + ': ' + pts.length + ' records. First: ' + JSON.stringify(pts[0] || null).slice(0, 1500));
    } catch (e) { Logger.log(x[0] + ': ERROR ' + e.message); }
  });
}

function civilDate_(d) {
  return d.year + '-' + ('0' + d.month).slice(-2) + '-' + ('0' + d.day).slice(-2);
}

function ymd_(date, tz) {
  const p = Utilities.formatDate(date, tz, 'yyyy-M-d').split('-');
  return { year: Number(p[0]), month: Number(p[1]), day: Number(p[2]) };
}

function val_(x) { return x == null ? '' : x; }
