// AI coach: builds context from your data, asks the model for structured
// suggestions, and applies the ones you accept to the plan.
import { get, update, exercise, findExercise, ensureExercise, uid } from './store.js';
import { fmtKg, history, tmCheck, fatigueFlags, exFlags } from './calc.js';

const SDK_URL = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.10.0/+esm';

const TYPES = ['swap_exercise', 'change_weight', 'change_reps', 'change_sets', 'add_exercise', 'remove_exercise', 'change_rest', 'change_tm', 'advice'];

const SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    suggestions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: TYPES },
          day: { type: 'string', description: 'Day id (lowerA, upperA, lowerB, upperB) or empty' },
          exercise: { type: 'string', description: 'Existing exercise name in the plan, or empty' },
          new_exercise: { type: 'string', description: 'Replacement or added exercise name, or empty' },
          sets: { type: 'integer', description: '0 if unchanged' },
          reps_low: { type: 'integer', description: '0 if unchanged' },
          reps_high: { type: 'integer', description: '0 if unchanged' },
          weight_kg: { type: 'number', description: '0 if unchanged. Dumbbells are the pair total.' },
          rest_seconds: { type: 'integer', description: '0 if unchanged' },
          lift: { type: 'string', description: 'bench, squat or deadlift for change_tm, else empty' },
          reason: { type: 'string' },
        },
        required: ['type', 'day', 'exercise', 'new_exercise', 'sets', 'reps_low', 'reps_high', 'weight_kg', 'rest_seconds', 'lift', 'reason'],
        additionalProperties: false,
      },
    },
  },
  required: ['summary', 'suggestions'],
  additionalProperties: false,
};

const SYSTEM = `You are a strength coach helping one lifter run a four-day 5/3/1 programme (training max ~90% of e1RM, main sets with 1-2 reps in reserve, First Set Last 3x5, deload week 4, accessories by double progression at 1-3 reps in reserve).
Priorities: the main lifts come first; accessories support recovery rather than compete with it; progress conservatively.
Respect every injury constraint you are given. Never suggest an exercise the constraints say to avoid. Keep neck-loading and overhead work light and low volume.
Dumbbell weights are the pair total (2 x 32 kg is logged as 64).
Answer the lifter's note directly in "summary" (2-5 short sentences). Put each concrete change in "suggestions" so the app can apply it after the lifter accepts it. Use "advice" for anything that is not a plan change. Only use exercise names that appear in the plan for "exercise". The main lifts (bench, squat, deadlift) and their First Set Last sets are driven by the training max: to change them use "change_tm" with "lift" set to bench, squat or deadlift, never change_weight/change_reps/change_sets. Prefer 0-4 suggestions; quality over quantity.`;

export function buildContext(scope) {
  const s = get();
  const lines = [];
  lines.push(`Today: ${new Date().toISOString().slice(0, 10)}. Cycle ${s.cycle.n}, week ${s.cycle.week}.`);
  lines.push(`Training maxes (kg): ${Object.entries(s.tms).map(([k, v]) => `${k} ${fmtKg(v)}`).join(', ')}.`);
  lines.push('\nPlan:');
  for (const d of s.plan.days) {
    lines.push(`- ${d.id} (${d.name}, ${d.focus}): ` + d.items.map((i) => `${exercise(i.ex).name} [${i.kind}${i.kind === 'main' ? '' : ` ${i.sets}x${i.reps[0]}-${i.reps[1]}${i.weight ? ` @${i.weight}` : ''}`}${i.group ? ` superset ${i.group}` : ''}]`).join('; '));
  }
  lines.push('\nInjuries and constraints:');
  for (const inj of s.injuries.filter((i) => i.active)) lines.push(`- ${inj.name}: ${inj.notes}${inj.avoid.length ? ` Avoid tags: ${inj.avoid.join(', ')}.` : ''}${inj.caution.length ? ` Caution tags: ${inj.caution.join(', ')}.` : ''}`);
  const h = [...s.health].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  if (h.length) {
    lines.push('\nRecent health:');
    for (const x of h) lines.push(`- ${x.date}: ${['weight', 'bodyFat', 'muscleMass', 'restingHr', 'sleepH', 'steps'].filter((k) => x[k] != null).map((k) => `${k} ${x[k]}`).join(', ')}`);
  }
  const tm = tmCheck(s);
  lines.push('\nTraining max check: ' + Object.entries(tm).map(([k, v]) => `${k}: ${v.status} (${v.msg})`).join(' '));
  const flags = fatigueFlags(s);
  if (flags.length) lines.push('Fatigue flags: ' + flags.map((f) => f.text).join(' '));

  const exIds = scope.exId ? [scope.exId] : [...new Set((scope.items || []).map((i) => i.ex))];
  if (exIds.length) {
    lines.push('\nRecent history (newest first, weight x reps @RIR):');
    for (const id of exIds) {
      const ex = exercise(id);
      const hist = history(s, id, { limit: scope.exId ? 6 : 3 });
      const fl = exFlags(s, id).map((f) => `${f.level} for ${f.injury.name}`).join(', ');
      lines.push(`- ${ex.name}${fl ? ` (${fl})` : ''}: ` + (hist.map((x) => `${x.workout.date.slice(0, 10)} ${x.sets.map((st) => `${fmtKg(st.w)}x${st.r}${st.rir != null ? '@' + st.rir : ''}`).join(', ')}`).join(' | ') || 'no history'));
    }
  }
  if (scope.workout) {
    lines.push(`\nCurrent session: ${scope.workout.dayName}. Logged so far: ` + scope.workout.items.map((i) => `${exercise(i.ex).name} ${i.sets.filter((x) => x.done).map((x) => `${fmtKg(x.w)}x${x.r}`).join(',') || '-'}`).join('; '));
  }
  return lines.join('\n');
}

export async function ask(note, scope) {
  const s = get();
  const ai = s.settings.ai;
  if (!ai.key) throw new Error('Add an API key in Settings → AI first.');
  const context = buildContext(scope);
  const focus = scope.exId ? `The note is about ${exercise(scope.exId).name}${scope.day ? ` on ${scope.day}` : ''}.` : scope.day ? `The note is about the ${scope.day} session.` : '';
  const user = `${context}\n\n${focus}\nLifter's note: ${note || '(no note) Review my recent training and suggest any changes.'}`;

  let result;
  if (ai.provider === 'anthropic') result = await askClaude(ai, user);
  else result = await askOpenAICompatible(ai, user);

  const entry = { id: uid(), date: new Date().toISOString(), note, scope: { exId: scope.exId || null, day: scope.day || null }, summary: result.summary, suggestions: result.suggestions.map((x) => ({ ...x, id: uid(), status: 'pending' })) };
  update((st) => { st.aiLog.unshift(entry); st.aiLog = st.aiLog.slice(0, 100); });
  return entry;
}

async function askClaude(ai, user) {
  const { default: Anthropic } = await import(SDK_URL);
  const client = new Anthropic({ apiKey: ai.key, dangerouslyAllowBrowser: true });
  const model = ai.model || 'claude-opus-5-5';
  const params = {
    model,
    max_tokens: 16000,
    system: SYSTEM,
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
    messages: [{ role: 'user', content: user }],
  };
  let res;
  try {
    // Server-side fallback re-runs a declined request on another model.
    res = await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('The API key was rejected. Check it in Settings → AI.');
    if (e instanceof Anthropic.RateLimitError) throw new Error('Rate limited by the API. Try again in a minute.');
    if (e instanceof Anthropic.BadRequestError && /fallback/i.test(e.message)) res = await client.messages.create(params);
    else if (e instanceof Anthropic.APIConnectionError) throw new Error('Could not reach the AI service. Are you online?');
    else throw e;
  }
  if (res.stop_reason === 'refusal') throw new Error('The model declined this request.');
  if (res.stop_reason === 'max_tokens') throw new Error('The answer was cut off. Try a shorter note.');
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return JSON.parse(text);
}

// For other providers' keys (DeepSeek, OpenAI, OpenRouter, ...). Tries a strict
// JSON schema first; providers that only support JSON mode (e.g. DeepSeek)
// get the schema in the prompt instead.
async function askOpenAICompatible(ai, user) {
  const base = (ai.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
  const call = async (response_format, system) => {
    let res;
    try {
      res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ai.key}` },
        body: JSON.stringify({ model: ai.model, response_format, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
      });
    } catch (e) { throw new Error('Could not reach the AI service. Are you online?'); }
    const data = await res.json().catch(() => ({}));
    return { res, data };
  };
  let { res, data } = ai.provider === 'deepseek' ? { res: { ok: false, status: 400 }, data: {} }
    : await call({ type: 'json_schema', json_schema: { name: 'coach', strict: true, schema: SCHEMA } }, SYSTEM);
  if (!res.ok && (res.status === 400 || res.status === 422)) {
    ({ res, data } = await call({ type: 'json_object' }, `${SYSTEM}\n\nReply with JSON only, matching this JSON schema exactly (every field present; use "" or 0 for unused fields):\n${JSON.stringify(SCHEMA)}`));
  }
  if (res.status === 401) throw new Error('The API key was rejected. Check it in Settings → AI.');
  if (!res.ok) throw new Error((data.error && data.error.message) || `AI request failed (${res.status})`);
  const out = JSON.parse(data.choices[0].message.content);
  // JSON mode doesn't enforce the schema, so fill any missing fields.
  out.summary = out.summary || '';
  out.suggestions = (out.suggestions || []).filter((g) => TYPES.includes(g.type)).map((g) => ({
    day: '', exercise: '', new_exercise: '', sets: 0, reps_low: 0, reps_high: 0, weight_kg: 0, rest_seconds: 0, lift: '', reason: '', ...g,
  }));
  return out;
}

// ---- Applying an accepted suggestion to the plan ----
function findDay(s, day) {
  if (!day) return null;
  const q = day.toLowerCase().replace(/[^a-z]/g, '');
  return s.plan.days.find((d) => d.id.toLowerCase() === q || d.name.toLowerCase().replace(/[^a-z]/g, '') === q) || null;
}

function findItems(s, sug) {
  const ex = findExercise(sug.exercise);
  if (!ex) return [];
  const days = findDay(s, sug.day) ? [findDay(s, sug.day)] : s.plan.days;
  const out = [];
  for (const d of days) for (const i of d.items) if (i.ex === ex.id && i.kind !== 'main' && i.kind !== 'fsl') out.push({ day: d, item: i });
  return out;
}

export function describe(sug) {
  const where = sug.day ? ` (${sug.day})` : '';
  switch (sug.type) {
    case 'swap_exercise': return `Swap ${sug.exercise} → ${sug.new_exercise}${where}`;
    case 'change_weight': return `${sug.exercise}${where}: ${sug.weight_kg} kg`;
    case 'change_reps': return `${sug.exercise}${where}: ${sug.reps_low}–${sug.reps_high} reps`;
    case 'change_sets': return `${sug.exercise}${where}: ${sug.sets} sets`;
    case 'add_exercise': return `Add ${sug.new_exercise}${where}: ${sug.sets || 3}×${sug.reps_low || 8}–${sug.reps_high || sug.reps_low || 12}${sug.weight_kg ? ` @ ${sug.weight_kg} kg` : ''}`;
    case 'remove_exercise': return `Remove ${sug.exercise}${where}`;
    case 'change_rest': return `${sug.exercise}${where}: rest ${sug.rest_seconds}s`;
    case 'change_tm': return `${sug.lift} training max → ${sug.weight_kg} kg`;
    default: return 'Advice';
  }
}

// "Bench Press", "bench", "Barbell bench" -> "bench" (a key of s.tms), or null.
function liftKey(s, name, fuzzy = true) {
  const q = (name || '').toLowerCase().replace(/[^a-z]/g, '');
  if (!q) return null;
  if (q in s.tms) return q;
  const ex = findExercise(name);
  const viaPlan = ex && s.plan.days.flatMap((d) => d.items).find((i) => i.ex === ex.id && i.lift);
  if (viaPlan) return viaPlan.lift;
  return fuzzy ? Object.keys(s.tms).find((k) => q.includes(k)) || null : null;
}

// Returns a message, or throws if it cannot be applied.
export function apply(sug) {
  let msg = '';
  update((s) => {
    if (sug.type === 'change_tm') {
      const lift = liftKey(s, sug.lift) || liftKey(s, sug.exercise);
      if (!lift) throw new Error(`Unknown lift "${sug.lift || sug.exercise}".`);
      if (!(sug.weight_kg > 0)) throw new Error('The suggestion has no training max weight.');
      s.tms[lift] = sug.weight_kg; msg = `${lift} training max → ${sug.weight_kg} kg`; return;
    }
    if (sug.type === 'add_exercise') {
      const day = findDay(s, sug.day);
      if (!day) throw new Error(`Unknown day "${sug.day}".`);
      const ex = ensureExercise(sug.new_exercise);
      day.items.push({ uid: uid(), ex: ex.id, kind: 'acc', sets: sug.sets || 3, reps: [sug.reps_low || 8, sug.reps_high || sug.reps_low || 12], weight: sug.weight_kg || 0 });
      msg = describe(sug); return;
    }
    if (sug.type === 'advice') { msg = 'Noted.'; return; }
    const hits = findItems(s, sug);
    if (!hits.length) {
      const lift = liftKey(s, sug.exercise, false);
      if (lift && s.plan.days.some((d) => d.items.some((i) => i.lift === lift))) {
        throw new Error(`${sug.exercise} is a main lift, so its weights and reps come from the training max (${s.tms[lift]} kg). Change it in Settings, or ask the coach for a training max change.`);
      }
      throw new Error(`Could not find "${sug.exercise}" in the plan.`);
    }
    for (const { day, item } of hits) {
      if (sug.type === 'swap_exercise') {
        const ex = ensureExercise(sug.new_exercise, exercise(item.ex).pattern, exercise(item.ex).equip);
        item.ex = ex.id;
        if (sug.weight_kg) { item.weight = sug.weight_kg; item.weightSetAt = new Date().toISOString(); }
        if (sug.reps_low) item.reps = [sug.reps_low, sug.reps_high || sug.reps_low];
        if (sug.sets) item.sets = sug.sets;
      } else if (sug.type === 'change_weight') { item.weight = sug.weight_kg; item.weightSetAt = new Date().toISOString(); }
      else if (sug.type === 'change_reps') item.reps = [sug.reps_low, sug.reps_high || sug.reps_low];
      else if (sug.type === 'change_sets') item.sets = sug.sets;
      else if (sug.type === 'change_rest') item.rest = sug.rest_seconds;
      else if (sug.type === 'remove_exercise') day.items = day.items.filter((i) => i !== item);
    }
    msg = describe(sug) + (hits.length > 1 ? ` (${hits.length} places)` : '');
  });
  return msg;
}

export function setStatus(entryId, sugId, status) {
  update((s) => {
    const e = s.aiLog.find((x) => x.id === entryId);
    const g = e && e.suggestions.find((x) => x.id === sugId);
    if (g) g.status = status;
  });
}
