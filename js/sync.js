// Google Sheet sync through an Apps Script web app (see apps-script/Code.gs).
// Requests are text/plain so the browser sends them without a CORS preflight.
import { get, update } from './store.js';
import { exercise } from './store.js';
import { e1rm } from './calc.js';

export function workoutRows(w) {
  const rows = [];
  for (const item of w.items) {
    const ex = exercise(item.ex);
    item.sets.filter((s) => s.done).forEach((s, i) => {
      const e = e1rm(s.w, s.r, s.rir);
      rows.push([
        w.id, w.date.slice(0, 10), w.date.slice(11, 16), w.title || w.dayName || '', w.dayId || '', w.cycle ?? '', w.week ?? '',
        ex.name, item.kind || '', i + 1, s.w ?? '', s.r ?? '', s.rir ?? '', e ? Math.round(e * 10) / 10 : '',
        s.type || 'normal', item.notes || '', i === 0 && item === w.items[0] ? (w.notes || '') : '', w.source || 'app',
      ]);
    });
  }
  return rows;
}

const healthRow = (h) => [h.id, h.date, h.weight ?? '', h.bodyFat ?? '', h.muscleMass ?? '', h.restingHr ?? '', h.avgHr ?? '', h.sleepH ?? '', h.steps ?? '', h.cardio ?? '', h.notes ?? ''];

async function post(payload) {
  const { sheetUrl, sheetToken } = get().settings;
  if (!sheetUrl) throw new Error('No Google Sheet link set (Settings → Google Sheet).');
  const res = await fetch(sheetUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ token: sheetToken, ...payload }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `Sheet returned ${res.status}`);
  return data;
}

export async function testSheet() {
  return post({ type: 'ping' });
}

export function queueWorkout(id) {
  update((s) => { if (!s.syncQueue.includes(id)) s.syncQueue.push(id); });
}

// Push queued workouts + unsynced health entries. Safe to call often.
export async function flush({ all = false } = {}) {
  const s = get();
  if (!s.settings.sheetUrl || !navigator.onLine) return { sent: 0 };
  const ws = all ? s.workouts : s.workouts.filter((w) => s.syncQueue.includes(w.id) || !w.synced);
  const health = all ? s.health : s.health.filter((h) => !h.synced);
  let sent = 0;
  // Send in chunks to stay well under Apps Script payload limits.
  for (let i = 0; i < ws.length; i += 20) {
    const chunk = ws.slice(i, i + 20);
    const rows = chunk.flatMap(workoutRows);
    if (rows.length) await post({ type: 'sets', rows });
    update((st) => {
      for (const w of chunk) { const x = st.workouts.find((y) => y.id === w.id); if (x) x.synced = true; }
      st.syncQueue = st.syncQueue.filter((id) => !chunk.some((w) => w.id === id));
    });
    sent += chunk.length;
  }
  if (health.length) {
    await post({ type: 'health', rows: health.map(healthRow) });
    update((st) => st.health.forEach((h) => { if (health.some((x) => x.id === h.id)) h.synced = true; }));
  }
  return { sent, health: health.length };
}

export async function deleteRemote(workoutId) {
  try { await post({ type: 'deleteWorkout', id: workoutId }); } catch (e) { /* best effort */ }
}
