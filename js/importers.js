// CSV importers: Hevy workout export, and body/health measurements
// (Hevy measurements, Renpho export, Health Connect / Fitbit CSVs).
import { HEVY_DAY_TITLES, LIFT_EX } from './seed.js';
import { ensureExercise, uid } from './store.js';

export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const header = rows.shift() || [];
  return rows.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

// Accepts "30 Nov 2026, 11:20", ISO strings, "2026-11-30 11:20:00", "30/11/2026".
export function parseDate(s) {
  if (!s) return null;
  let m = s.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4}),? ?(\d{1,2})?:?(\d{2})?/);
  if (m) return new Date(+m[3], MONTHS[m[2].toLowerCase()], +m[1], +(m[4] || 0), +(m[5] || 0));
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ ,T]+(\d{1,2}):(\d{2}))?/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0));
  const d = new Date(s.replace(' ', 'T'));
  return isNaN(d) ? null : d;
}

const num = (v) => (v === '' || v == null || isNaN(+v) ? null : +v);

export function importHevy(state, text) {
  const rows = parseCsv(text);
  if (!rows.length || !('exercise_title' in rows[0])) throw new Error('This does not look like a Hevy workout export (no exercise_title column).');
  const existing = new Set(state.workouts.map((w) => w.importKey).filter(Boolean));
  const groups = new Map();
  for (const r of rows) {
    const key = `${r.title}|${r.start_time}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  let added = 0, skipped = 0, sets = 0;
  for (const [key, rs] of groups) {
    if (existing.has(key)) { skipped++; continue; }
    const start = parseDate(rs[0].start_time), end = parseDate(rs[0].end_time);
    if (!start) continue;
    const items = [];
    let cur = null, prevTitle = null, prevIdx = -1;
    const mainSeen = {};
    for (const r of rs) {
      const idx = +r.set_index;
      // A new item starts when the exercise changes or the set index restarts.
      if (!cur || r.exercise_title !== prevTitle || idx <= prevIdx) {
        const ex = ensureExercise(r.exercise_title);
        const lift = Object.keys(LIFT_EX).find((k) => LIFT_EX[k] === ex.id) || null;
        let kind = 'acc';
        if (lift) { kind = mainSeen[lift] ? 'fsl' : 'main'; mainSeen[lift] = true; }
        cur = { uid: uid(), ex: ex.id, kind, lift, notes: r.exercise_notes || '', group: r.superset_id || null, sets: [] };
        items.push(cur);
      }
      prevTitle = r.exercise_title; prevIdx = idx;
      const dur = num(r.duration_seconds);
      const rpe = num(r.rpe);
      cur.sets.push({
        w: num(r.weight_kg) ?? 0,
        r: num(r.reps) ?? dur ?? 0,
        rir: rpe != null ? Math.max(0, 10 - rpe) : null,
        type: r.set_type === 'warmup' ? 'warmup' : 'normal',
        failure: r.set_type === 'failure',
        done: true,
      });
      sets++;
    }
    state.workouts.push({
      id: uid(), importKey: key, source: 'hevy', title: rs[0].title,
      dayId: HEVY_DAY_TITLES[rs[0].title] || null, cycle: null, week: null,
      date: start.toISOString(), end: end ? end.toISOString() : null,
      notes: rs[0].description || '', items, synced: false,
    });
    added++;
  }
  return { added, skipped, sets };
}

// Column name patterns -> health field.
const HEALTH_COLS = [
  [/^(date|time|timestamp|time of measurement|measurement time|day)/i, 'date'],
  [/fat[ _-]?free/i, null],
  [/subcutaneous/i, null],
  [/^weight|body ?weight/i, 'weight'],
  [/visceral/i, 'visceralFat'],
  [/body ?fat|fat[ _]?percent|fat ?\(%\)|^fat/i, 'bodyFat'],
  [/skeletal muscle/i, 'skeletalMusclePct'],
  [/muscle ?mass|^muscle/i, 'muscleMass'],
  [/body ?water|water/i, 'waterPct'],
  [/bone/i, 'boneMass'],
  [/protein/i, 'proteinPct'],
  [/bmr/i, 'bmr'],
  [/bmi/i, 'bmi'],
  [/resting/i, 'restingHr'],
  [/heart|^hr|avg_hr|bpm/i, 'avgHr'],
  [/sleep/i, 'sleep'],
  [/steps/i, 'steps'],
];

export function importHealth(state, text) {
  const rows = parseCsv(text);
  if (!rows.length) throw new Error('No rows found.');
  const map = {};
  for (const col of Object.keys(rows[0])) {
    for (const [re, field] of HEALTH_COLS) if (re.test(col)) { if (field && !Object.values(map).includes(field)) map[col] = field; break; }
  }
  if (!Object.values(map).includes('date')) throw new Error('Could not find a date column.');
  let added = 0, updated = 0;
  for (const r of rows) {
    const entry = { source: 'import' };
    for (const [col, field] of Object.entries(map)) {
      if (field === 'date') { const d = parseDate(r[col]); if (d) entry.date = d.toISOString().slice(0, 10); continue; }
      const v = num(String(r[col]).replace(/[^0-9.\-]/g, ''));
      if (v == null) continue;
      if (field === 'sleep') entry.sleepH = /min/i.test(col) || v > 24 ? Math.round((v / 60) * 10) / 10 : v;
      else entry[field] = v;
    }
    if (!entry.date || Object.keys(entry).length <= 2) continue;
    const ex = state.health.find((h) => h.date === entry.date);
    if (ex) { Object.assign(ex, entry); updated++; } else { state.health.push({ id: uid(), ...entry }); added++; }
  }
  return { added, updated, fields: [...new Set(Object.values(map))].filter((f) => f !== 'date') };
}
