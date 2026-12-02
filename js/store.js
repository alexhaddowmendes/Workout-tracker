// Local state, persisted to localStorage. One JSON document.
import { EXERCISES, PLAN, INJURIES, DEFAULT_TMS } from './seed.js';

const KEY = 'wt.state.v1';
const clone = (x) => JSON.parse(JSON.stringify(x));

export function defaultState() {
  return {
    version: 1,
    settings: {
      barInc: 2.5,
      rest: { main: 180, fsl: 120, acc: 90, rehab: 60 },
      sheetUrl: '',
      sheetToken: '',
      ai: { provider: 'anthropic', model: 'claude-opus-5-5', key: '', baseUrl: 'https://api.openai.com/v1' },
      sound: true,
      lastHealthPull: null,
    },
    tms: { ...DEFAULT_TMS },
    cycle: { n: 1, week: 1, startDate: new Date().toISOString().slice(0, 10) },
    tmHistory: [{ cycle: 1, date: new Date().toISOString().slice(0, 10), tms: { ...DEFAULT_TMS } }],
    plan: clone(PLAN),
    customExercises: [],
    injuries: clone(INJURIES),
    workouts: [],
    health: [],
    active: null,
    aiLog: [],
    syncQueue: [],
    lastBackup: null,
  };
}

let state;
let saveTimer = null;
const listeners = new Set();

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? migrate(JSON.parse(raw)) : defaultState();
  } catch (e) {
    console.warn('State load failed, starting fresh', e);
    state = defaultState();
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  return state;
}

function migrate(s) {
  const d = defaultState();
  // Fill in any keys added since the state was saved.
  for (const k of Object.keys(d)) if (s[k] === undefined) s[k] = d[k];
  s.settings = { ...d.settings, ...s.settings, rest: { ...d.settings.rest, ...(s.settings || {}).rest }, ai: { ...d.settings.ai, ...(s.settings || {}).ai } };
  return s;
}

export const get = () => state;

export function save(immediate = false) {
  clearTimeout(saveTimer);
  const write = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { alert('Could not save: storage is full. Export a backup and clear old data.'); }
  };
  if (immediate) write(); else saveTimer = setTimeout(write, 250);
  listeners.forEach((fn) => fn(state));
}

export function update(fn, immediate = false) {
  fn(state);
  save(immediate);
}

export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export function replaceAll(next) {
  state = migrate(next);
  save(true);
}

export function reset() {
  state = defaultState();
  save(true);
}

// ---- Exercise lookups ----
export function allExercises() {
  return [...EXERCISES, ...(state ? state.customExercises : [])];
}

export function exercise(id) {
  return allExercises().find((e) => e.id === id) || { id, name: id, equip: 'other', pattern: 'other', inc: 2.5 };
}

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Find an exercise by id, name, or Hevy title. Returns null when unknown.
export function findExercise(nameOrId) {
  const q = norm(nameOrId);
  if (!q) return null;
  const all = allExercises();
  return all.find((e) => e.id === nameOrId)
    || all.find((e) => norm(e.name) === q)
    || all.find((e) => (e.hevy || []).some((h) => norm(h) === q))
    || all.find((e) => norm(e.name).includes(q) || q.includes(norm(e.name)))
    || null;
}

// Find or create a custom exercise for an unknown name.
export function ensureExercise(name, pattern = 'other', equip = 'other') {
  const found = findExercise(name);
  if (found) return found;
  let id = 'c_' + norm(name).replace(/ /g, '_').slice(0, 40);
  const ex = { id, name: String(name).trim(), equip, pattern, inc: equip === 'machine' ? 5 : 2.5, custom: true };
  state.customExercises.push(ex);
  return ex;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
