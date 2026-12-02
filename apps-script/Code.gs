/**
 * Workout Tracker -> Google Sheet bridge.
 *
 * Setup (once):
 * 1. Open your WeightTracker Google Sheet -> Extensions -> Apps Script.
 * 2. Replace the contents of Code.gs with this file and save.
 * 3. Change TOKEN below to any long random phrase. Put the same phrase in
 *    the app under Settings -> Google Sheet -> Token.
 * 4. Deploy -> New deployment -> type "Web app".
 *      Execute as: Me
 *      Who has access: Anyone
 *    Authorise when asked, then copy the Web app URL (ends in /exec)
 *    into the app under Settings -> Google Sheet -> Web app URL.
 *
 * The script only touches the "Log" and "Health" tabs. Your existing
 * "Todays Weights" calculator tab is left alone.
 */
const TOKEN = 'change-me-to-a-long-random-phrase';

const LOG_HEADERS = ['Workout ID', 'Date', 'Time', 'Workout', 'Day', 'Cycle', 'Week', 'Exercise', 'Kind', 'Set', 'Weight (kg)', 'Reps', 'RIR', 'e1RM (kg)', 'Set type', 'Exercise notes', 'Workout notes', 'Source'];
const HEALTH_HEADERS = ['ID', 'Date', 'Weight (kg)', 'Body fat (%)', 'Muscle mass (kg)', 'Resting HR', 'Avg HR', 'Sleep (h)', 'Steps', 'Cardio', 'Notes'];

function doGet() {
  return json({ ok: true, message: 'Workout tracker bridge is running.' });
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (body.token !== TOKEN) return json({ ok: false, error: 'Bad token: check the token in the app matches the script.' });
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (body.type === 'ping') return json({ ok: true });
      if (body.type === 'sets') return json({ ok: true, added: upsert('Log', LOG_HEADERS, body.rows, 0) });
      if (body.type === 'health') return json({ ok: true, added: upsert('Health', HEALTH_HEADERS, body.rows, 0) });
      if (body.type === 'deleteWorkout') return json({ ok: true, removed: removeById('Log', body.id) });
      // Google Health (needs GoogleHealth.gs + setup in the README).
      if (body.type === 'getHealth') return json({ ok: true, rows: googleHealthRows(body.days) });
      if (body.type === 'pullGoogleHealth') { syncGoogleHealth(body.days || GH_DAYS); return json({ ok: true, rows: googleHealthRows(body.days || 30) }); }
      return json({ ok: false, error: 'Unknown request type' });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

function sheet(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

// Rows whose id (column idCol) already exists are replaced, so re-sending a
// workout never duplicates it.
function upsert(name, headers, rows, idCol) {
  if (!rows || !rows.length) return 0;
  const sh = sheet(name, headers);
  const ids = new Set(rows.map(function (r) { return String(r[idCol]); }));
  removeWhere(sh, function (v) { return ids.has(String(v)); }, idCol);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
  return rows.length;
}

function removeById(name, id) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh) return 0;
  return removeWhere(sh, function (v) { return String(v) === String(id); }, 0);
}

function removeWhere(sh, test, col) {
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const width = sh.getLastColumn();
  const data = sh.getRange(2, 1, last - 1, width).getValues();
  const keep = data.filter(function (r) { return !test(r[col]); });
  const removed = data.length - keep.length;
  if (!removed) return 0;
  // Rewrite the block in one go: much faster than deleting rows one by one.
  sh.getRange(2, 1, last - 1, width).clearContent();
  if (keep.length) sh.getRange(2, 1, keep.length, width).setValues(keep);
  return removed;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
