// Programme maths and the "assumptions" engine: weights for today,
// next-session targets, e1RM, training-max checks and fatigue flags.
import { WEEKS, TM_INCREMENT, LIFT_EX } from './seed.js';
import { exercise, allExercises } from './store.js';

export const roundTo = (x, inc) => Math.round(x / inc) * inc;
export const fmtKg = (w) => (w == null ? '–' : (Math.round(w * 100) / 100).toString());
const workingSets = (item) => (item.sets || []).filter((s) => s.done && s.type !== 'warmup');

// Epley, counting reps in reserve as reps you could have done.
// Unreliable above ~12 reps, so those sets are skipped.
export function e1rm(w, r, rir) {
  const reps = (r || 0) + (rir || 0);
  if (!w || !r || reps > 12) return null;
  return reps === 1 ? w : w * (1 + reps / 30);
}

export function mainSets(tm, week, barInc) {
  return WEEKS[week].map(([pct, reps]) => ({ w: roundTo(tm * pct, barInc), r: reps, label: `${Math.round(pct * 100)}% × ${reps}` }));
}

// ---- Injuries ----
export function exFlags(state, exId) {
  const ex = exercise(exId);
  const tags = ex.tags || [];
  const out = [];
  for (const inj of state.injuries.filter((i) => i.active)) {
    if ((inj.avoid || []).some((t) => tags.includes(t))) out.push({ level: 'avoid', injury: inj });
    else if ((inj.caution || []).some((t) => tags.includes(t))) out.push({ level: 'caution', injury: inj });
  }
  return out;
}

export function alternatives(state, exId) {
  const ex = exercise(exId);
  const rank = (e) => { const f = exFlags(state, e.id); return f.some((x) => x.level === 'avoid') ? 2 : f.length ? 1 : 0; };
  return allExercises()
    .filter((e) => e.id !== exId && e.pattern === ex.pattern)
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

// ---- History helpers ----
// Most recent completed occurrence of an exercise, newest first.
export function history(state, exId, { kind, limit = 10, before } = {}) {
  const out = [];
  const ws = [...state.workouts].sort((a, b) => b.date.localeCompare(a.date));
  for (const w of ws) {
    if (before && w.date >= before) continue;
    for (const item of w.items) {
      if (item.ex !== exId) continue;
      if (kind && item.kind && item.kind !== kind) continue;
      const sets = workingSets(item);
      if (sets.length) out.push({ workout: w, item, sets });
    }
    if (out.length >= limit) break;
  }
  return out;
}

// ---- Next-session target (double progression) ----
export function nextTarget(state, planItem) {
  const ex = exercise(planItem.ex);
  const [lo, hi] = planItem.reps;
  const inc = ex.inc || 0;
  const unit = ex.unit === 'sec' ? 's' : '';
  const prev = history(state, planItem.ex, { kind: planItem.kind === 'rehab' ? undefined : 'acc', limit: 2 });
  const prevAny = prev.length ? prev : history(state, planItem.ex, { limit: 2 });
  if (!prevAny.length) {
    return { w: planItem.weight ?? 0, r: lo, why: 'Starting weight from the plan.' };
  }
  // A weight set by hand (or an accepted AI suggestion) after the last session wins.
  if (planItem.weightSetAt && planItem.weightSetAt > prevAny[0].workout.date) {
    return { w: planItem.weight ?? 0, r: lo, why: `Weight set to ${fmtKg(planItem.weight)} kg in the plan.` };
  }
  const last = prevAny[0].sets;
  const topW = Math.max(...last.map((s) => s.w || 0));
  const atTop = last.filter((s) => (s.w || 0) === topW);
  const rirs = last.map((s) => s.rir).filter((x) => x != null && x !== '');
  const avgRir = rirs.length ? rirs.reduce((a, b) => a + Number(b), 0) / rirs.length : null;
  const minReps = Math.min(...atTop.map((s) => s.r || 0));
  const allTop = atTop.length >= planItem.sets && atTop.every((s) => (s.r || 0) >= hi);
  const lastStr = `${atTop.length}×${fmtKg(topW)}${ex.equip === 'bodyweight' && !topW ? 'BW' : ''} (${atTop.map((s) => s.r + unit).join('/')})`;

  if (allTop && (avgRir == null || avgRir >= 1)) {
    if (inc > 0) return { w: topW + inc, r: lo, why: `Last: ${lastStr}. All sets at the top of ${lo}–${hi}, so add ${inc} kg and go back to ${lo}.`, up: true };
    return { w: topW, r: hi, why: `Last: ${lastStr}. Top of range on bodyweight: add load or use a harder variation.`, up: true };
  }
  if (allTop) return { w: topW, r: hi, why: `Last: ${lastStr}. Top of range but close to failure: repeat before adding weight.` };
  if (minReps < lo - 1) {
    const prev2 = prevAny[1] && prevAny[1].sets;
    const alsoLow = prev2 && Math.min(...prev2.map((s) => s.r || 0)) < lo - 1;
    if (alsoLow && inc > 0) return { w: Math.max(0, roundTo(topW * 0.9, inc)), r: lo, why: `Below ${lo} reps two sessions running: drop ~10% and rebuild.`, down: true };
    return { w: topW, r: lo, why: `Last: ${lastStr}. Below the range: hold the weight and aim for ${lo}.` };
  }
  return { w: topW, r: Math.min(hi, Math.max(lo, minReps + 1)), why: `Last: ${lastStr}. Same weight, add a rep where you can.` };
}

// ---- Build today's session from the plan ----
export function buildSession(state, dayId, week) {
  const day = state.plan.days.find((d) => d.id === dayId);
  const { barInc } = state.settings;
  const items = [];
  for (const p of day.items) {
    if (p.kind === 'fsl' && week === 4) continue;
    const base = { uid: p.uid, ex: p.ex, kind: p.kind, group: p.group || null, rest: p.rest || null, reps: p.reps, notes: '', lift: p.lift || null };
    if (p.kind === 'main') {
      const sets = mainSets(state.tms[p.lift], week, barInc);
      items.push({ ...base, targetNote: `Week ${week} · TM ${fmtKg(state.tms[p.lift])} kg · leave 1–2 reps in reserve`, sets: sets.map((s) => ({ tw: s.w, tr: s.r, label: s.label, w: s.w, r: null, rir: null, done: false })) });
    } else if (p.kind === 'fsl') {
      const w = mainSets(state.tms[p.lift], week, barInc)[0].w;
      items.push({ ...base, targetNote: `First set last: ${p.sets} × 5 @ ${fmtKg(w)} kg`, sets: Array.from({ length: p.sets }, () => ({ tw: w, tr: 5, w, r: null, rir: null, done: false })) });
    } else {
      const t = nextTarget(state, p);
      items.push({ ...base, targetNote: t.why, trend: t.up ? 'up' : t.down ? 'down' : null, sets: Array.from({ length: p.sets }, () => ({ tw: t.w, tr: t.r, w: t.w, r: null, rir: null, done: false })) });
    }
  }
  // Rehab from active injuries.
  for (const inj of state.injuries.filter((i) => i.active)) {
    for (const r of inj.rehab || []) {
      if (!(r.days || []).includes(dayId)) continue;
      if (items.some((i) => i.ex === r.ex)) continue;
      const p = { ex: r.ex, kind: 'rehab', sets: r.sets, reps: r.reps, weight: r.weight };
      const t = nextTarget(state, p);
      items.push({ uid: `rh_${inj.id}_${r.ex}`, ex: r.ex, kind: 'rehab', group: null, rest: null, reps: r.reps, notes: '', injury: inj.name, targetNote: `Rehab for ${inj.name}. ${t.why}`, sets: Array.from({ length: r.sets }, () => ({ tw: t.w, tr: t.r, w: t.w, r: null, rir: null, done: false })) });
    }
  }
  return { dayId, dayName: day.name, focus: day.focus, items };
}

// ---- Training max check ----
export function tmCheck(state) {
  const { n } = state.cycle;
  const res = {};
  for (const lift of Object.keys(state.tms)) {
    const tm = state.tms[lift];
    const weeks = {};
    for (const w of state.workouts.filter((x) => x.cycle === n)) {
      const main = w.items.find((i) => i.kind === 'main' && i.lift === lift);
      if (!main) continue;
      const done = workingSets(main);
      if (done.length < 3) continue;
      const top = done[2];
      const target = WEEKS[w.week] ? WEEKS[w.week][2][1] : null;
      weeks[w.week] = { reps: top.r, target, met: top.r >= target, rir: top.rir, w: top.w };
    }
    const logged = [1, 2, 3].filter((k) => weeks[k]);
    const missed = logged.filter((k) => !weeks[k].met);
    let status, next = tm, msg;
    if (missed.length) { status = 'repeat'; msg = `Missed the top set in week ${missed.join(', ')}. Repeat ${fmtKg(tm)} kg.`; }
    else if (logged.length === 3) { status = 'bump'; next = tm + TM_INCREMENT[lift]; msg = `All top sets hit. Raise to ${fmtKg(next)} kg.`; }
    else { status = 'pending'; msg = `${logged.length}/3 weeks logged this cycle.`; }
    // Sanity check against recent strength.
    const best = bestE1rm(state, LIFT_EX[lift], 42);
    if (best && tm > best * 0.95) { msg += ` TM is ${Math.round((tm / best) * 100)}% of recent e1RM (${fmtKg(Math.round(best))} kg): consider resetting to 90%.`; if (status === 'bump') status = 'repeat', next = tm; }
    res[lift] = { tm, next, status, msg, weeks };
  }
  return res;
}

export function bestE1rm(state, exId, days, endDate = new Date()) {
  const from = new Date(endDate.getTime() - days * 864e5).toISOString();
  let best = null;
  for (const w of state.workouts) {
    if (w.date < from || w.date > endDate.toISOString()) continue;
    for (const i of w.items) if (i.ex === exId) for (const s of workingSets(i)) {
      const v = e1rm(s.w, s.r, s.rir);
      if (v && (!best || v > best)) best = v;
    }
  }
  return best;
}

// Best e1RM per workout for a lift, oldest first.
export function e1rmSeries(state, exId) {
  const pts = [];
  for (const w of state.workouts) {
    let best = null;
    for (const i of w.items) if (i.ex === exId) for (const s of workingSets(i)) {
      const v = e1rm(s.w, s.r, s.rir);
      if (v && (!best || v > best.v)) best = { v, s };
    }
    if (best) pts.push({ date: w.date, v: Math.round(best.v * 10) / 10, note: `${fmtKg(best.s.w)} × ${best.s.r}` });
  }
  return pts.sort((a, b) => a.date.localeCompare(b.date));
}

// ---- Fatigue flags ----
export function fatigueFlags(state) {
  const flags = [];
  const ws = [...state.workouts].sort((a, b) => b.date.localeCompare(a.date));
  // Main lift top sets missed.
  for (const lift of Object.keys(state.tms)) {
    const recent = ws.filter((w) => w.items.some((i) => i.kind === 'main' && i.lift === lift && workingSets(i).length >= 3)).slice(0, 2);
    const misses = recent.filter((w) => {
      const i = w.items.find((x) => x.kind === 'main' && x.lift === lift);
      const top = workingSets(i)[2];
      return WEEKS[w.week] && top.r < WEEKS[w.week][2][1];
    });
    if (misses.length === 2) flags.push({ level: 'serious', text: `${cap(lift)}: top set missed two sessions running. Cut FSL to 2 sets (or drop it for deadlift) and consider repeating the TM.` });
    else if (misses.length === 1 && misses[0] === recent[0]) flags.push({ level: 'warning', text: `${cap(lift)}: top set fell short last time. Keep the next top set crisp, not a grind.` });
  }
  // e1RM trend down.
  for (const [lift, exId] of Object.entries(LIFT_EX)) {
    // Compare a full cycle (4 weeks) against the 6 weeks before it, so deload
    // and light weeks don't trigger it. Sets with RIR left underestimate e1RM.
    const recent = bestE1rm(state, exId, 28);
    const earlier = bestE1rm(state, exId, 42, new Date(Date.now() - 28 * 864e5));
    if (recent && earlier && recent < earlier * 0.92) flags.push({ level: 'warning', text: `${cap(lift)}: best estimated 1RM over the last 4 weeks is ${Math.round((1 - recent / earlier) * 100)}% below the 6 weeks before. Normal after dropping volume or leaving reps in reserve; worth a look if sessions feel harder.` });
  }
  // Accessories too close to failure.
  const last2 = ws.slice(0, 2);
  const accRirs = last2.flatMap((w) => w.items.filter((i) => i.kind === 'acc').flatMap((i) => workingSets(i).map((s) => s.rir))).filter((x) => x != null && x !== '');
  if (accRirs.length >= 6) {
    const avg = accRirs.reduce((a, b) => a + Number(b), 0) / accRirs.length;
    if (avg < 1) flags.push({ level: 'warning', text: `Accessories averaged ${avg.toFixed(1)} reps in reserve over the last 2 sessions. Aim for 1–3.` });
  }
  // Health signals.
  const h = [...state.health].sort((a, b) => b.date.localeCompare(a.date));
  const rhr = h.filter((x) => x.restingHr).map((x) => +x.restingHr);
  if (rhr.length >= 5) {
    const recent = avg(rhr.slice(0, 3)), base = avg(rhr.slice(3, 17));
    if (recent - base >= 5) flags.push({ level: 'warning', text: `Resting HR is up ${Math.round(recent - base)} bpm on your baseline. Consider an easier session.` });
  }
  const sleep = h.filter((x) => x.sleepH).slice(0, 3).map((x) => +x.sleepH);
  if (sleep.length === 3 && avg(sleep) < 6) flags.push({ level: 'warning', text: `Sleep averaged ${avg(sleep).toFixed(1)} h over the last 3 nights.` });
  return flags;
}

const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// Days done in the current cycle/week.
export function weekProgress(state) {
  const { n, week } = state.cycle;
  const done = new Set(state.workouts.filter((w) => w.cycle === n && w.week === week && w.source !== 'hevy').map((w) => w.dayId));
  return { done, complete: state.plan.days.every((d) => done.has(d.id)) };
}

export function suggestDay(state) {
  const { done } = weekProgress(state);
  const next = state.plan.days.find((d) => !done.has(d.id));
  return (next || state.plan.days[0]).id;
}

export function volume(w) {
  let v = 0;
  for (const i of w.items) for (const s of workingSets(i)) v += (s.w || 0) * (s.r || 0);
  return v;
}
