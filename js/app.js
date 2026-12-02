import * as store from './store.js';
import { get, update, exercise, allExercises, uid } from './store.js';
import { h, add, $, toast, sheet, confirmSheet, num, fmtDuration, dateLabel, download, pickFile } from './ui.js';
import { buildSession, mainSets, fmtKg, exFlags, alternatives, tmCheck, fatigueFlags, weekProgress, suggestDay, e1rmSeries, history, volume, nextTarget, e1rm } from './calc.js';
import * as timer from './timer.js';
import { importHevy, importHealth } from './importers.js';
import * as sync from './sync.js';
import * as ai from './ai.js';
import { lineChart } from './chart.js';
import { TM_INCREMENT } from './seed.js';

const main = $('#main');
let tab = 'today';
let progressEx = 'squat';

const PROVIDERS = {
  anthropic: { label: 'Anthropic (Claude)', model: 'claude-opus-5-5' },
  deepseek: { label: 'DeepSeek', model: 'deepseek-chat', baseUrl: 'https://api.deepseek.com' },
  openai: { label: 'OpenAI-compatible', model: 'gpt-5', baseUrl: 'https://api.openai.com/v1' },
};
const KIND_LABEL = { main: '5/3/1', fsl: 'FSL', acc: 'Accessory', rehab: 'Rehab' };
const DAY_IDS = () => get().plan.days.map((d) => d.id);

// ---------- Navigation ----------
function render() {
  document.querySelectorAll('.nav button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  main.innerHTML = '';
  const s = get();
  if (tab === 'today') (s.active ? renderWorkout : renderToday)();
  else if (tab === 'history') renderHistory();
  else if (tab === 'progress') renderProgress();
  else if (tab === 'health') renderHealth();
  else if (tab === 'settings') renderSettings();
  window.scrollTo(0, 0);
}

document.querySelectorAll('.nav button').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; render(); }));

// ---------- Today ----------
function renderToday() {
  const s = get();
  const { done, complete } = weekProgress(s);
  let chosenDay = suggestDay(s);
  let week = s.cycle.week;

  const flags = fatigueFlags(s);
  const dayButtons = h('div', { class: 'day-grid' });
  const weekButtons = h('div', { class: 'seg' });
  const preview = h('div', { class: 'card' });

  const drawPreview = () => {
    preview.innerHTML = '';
    const sess = buildSession(s, chosenDay, week);
    add(preview, h('h3', null, `${sess.dayName} · ${sess.focus}`),
      h('ul', { class: 'preview' }, sess.items.map((i) => {
        const ex = exercise(i.ex);
        const first = i.sets[0];
        const desc = i.kind === 'main' ? i.sets.map((x) => `${fmtKg(x.tw)}×${x.tr}`).join(' · ') : `${i.sets.length} × ${first.tr}${ex.unit === 'sec' ? 's' : ''} @ ${fmtKg(first.tw)} kg`;
        const fl = exFlags(s, i.ex);
        return h('li', null, h('span', null, ex.name, i.group ? h('span', { class: 'pill' }, `SS ${i.group}`) : null, fl.map((f) => h('span', { class: `pill ${f.level}` }, f.level === 'avoid' ? 'avoid' : 'caution'))),
          h('span', { class: 'muted' }, desc, i.trend === 'up' ? h('span', { class: 'up' }, ' ▲') : i.trend === 'down' ? h('span', { class: 'down' }, ' ▼') : null));
      })));
  };
  const drawDays = () => {
    dayButtons.innerHTML = '';
    for (const d of s.plan.days) add(dayButtons, h('button', { class: `day ${d.id === chosenDay ? 'sel' : ''} ${done.has(d.id) ? 'done' : ''}`, onclick: () => { chosenDay = d.id; drawDays(); drawPreview(); } },
      h('strong', null, d.name), h('span', null, d.focus), done.has(d.id) ? h('span', { class: 'tick' }, '✓ done') : null));
    weekButtons.innerHTML = '';
    for (const w of [1, 2, 3, 4]) add(weekButtons, h('button', { class: w === week ? 'sel' : '', onclick: () => { week = w; drawDays(); drawPreview(); } }, w === 4 ? 'Deload' : `Week ${w}`));
  };
  drawDays(); drawPreview();

  add(main, 
    h('header', { class: 'page-head' }, h('h1', null, 'Today'), h('span', { class: 'muted' }, `Cycle ${s.cycle.n} · Week ${s.cycle.week}`)),
    complete ? weekDoneCard() : null,
    flags.length ? h('div', { class: 'card flags' }, flags.map((f) => h('p', { class: `flag ${f.level}` }, h('span', { class: 'flag-icon', 'aria-hidden': 'true' }, f.level === 'serious' ? '⚠' : '!'), f.text))) : null,
    h('section', null, h('h2', { class: 'label' }, 'Week'), weekButtons),
    h('section', null, h('h2', { class: 'label' }, 'Session'), dayButtons),
    preview,
    h('button', { class: 'btn primary big', onclick: () => startWorkout(chosenDay, week) }, 'Start workout'),
    h('div', { class: 'row gap' },
      h('button', { class: 'btn', onclick: () => openAI({ day: chosenDay }) }, 'Ask AI about training'),
      h('button', { class: 'btn', onclick: quickHealth }, 'Log weight / health')),
    tmCard(true),
  );
}

function weekDoneCard() {
  const s = get();
  if (s.cycle.week < 4) {
    return h('div', { class: 'card accent' }, h('p', null, `All four sessions done for week ${s.cycle.week}.`),
      h('button', { class: 'btn primary', onclick: () => { update((st) => { st.cycle.week += 1; }); render(); } }, `Start week ${s.cycle.week + 1}`));
  }
  return h('div', { class: 'card accent' }, h('p', null, `Cycle ${s.cycle.n} is complete. Check the training max suggestions below, then start the next cycle.`),
    h('button', { class: 'btn primary', onclick: newCycle }, `Start cycle ${s.cycle.n + 1}`));
}

async function newCycle() {
  const s = get();
  const check = tmCheck(s);
  const next = Object.fromEntries(Object.entries(check).map(([k, v]) => [k, v.status === 'bump' ? v.next : s.tms[k]]));
  const text = Object.entries(next).map(([k, v]) => `${k}: ${fmtKg(s.tms[k])} → ${fmtKg(v)} kg`).join(', ');
  if (!(await confirmSheet(`Start cycle ${s.cycle.n + 1}`, `New training maxes: ${text}. You can edit them in Settings.`, 'Start cycle'))) return;
  update((st) => {
    st.tms = next;
    st.cycle = { n: st.cycle.n + 1, week: 1, startDate: new Date().toISOString().slice(0, 10) };
    st.tmHistory.push({ cycle: st.cycle.n, date: st.cycle.startDate, tms: { ...next } });
  });
  render();
}

function tmCard(compact = false) {
  const s = get();
  const check = tmCheck(s);
  return h('div', { class: 'card' }, h('h3', null, 'Training maxes'),
    h('table', { class: 'tbl' },
      h('thead', null, h('tr', null, h('th', null, 'Lift'), h('th', null, 'TM (kg)'), h('th', null, 'Next cycle'))),
      h('tbody', null, Object.entries(check).map(([lift, c]) => h('tr', null,
        h('td', null, lift[0].toUpperCase() + lift.slice(1)), h('td', null, fmtKg(c.tm)),
        h('td', null, h('span', { class: `pill ${c.status === 'bump' ? 'good' : c.status === 'repeat' ? 'warning' : ''}` }, c.status === 'bump' ? `+${TM_INCREMENT[lift]} → ${fmtKg(c.next)}` : c.status === 'repeat' ? 'Repeat' : 'In progress')))))),
    compact ? null : h('ul', { class: 'small' }, Object.entries(check).map(([lift, c]) => h('li', null, h('strong', null, lift + ': '), c.msg))));
}

// ---------- Workout ----------
function startWorkout(dayId, week) {
  const s = get();
  const sess = buildSession(s, dayId, week);
  timer.unlockAudio();
  update((st) => {
    st.active = { id: uid(), date: new Date().toISOString(), cycle: st.cycle.n, week, notes: '', ...sess };
  }, true);
  timer.keepAwake(true);
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  render();
}

function restFor(item) {
  const s = get();
  return item.rest || s.settings.rest[item.kind] || s.settings.rest.acc;
}

function renderWorkout() {
  const s = get();
  const w = s.active;
  const elapsed = h('span', { class: 'muted' });
  const tickElapsed = () => { elapsed.textContent = fmtDuration(Math.floor((Date.now() - new Date(w.date)) / 1000)); };
  tickElapsed();
  clearInterval(renderWorkout.iv); renderWorkout.iv = setInterval(() => { if (!document.body.contains(elapsed)) return clearInterval(renderWorkout.iv); tickElapsed(); }, 1000);

  const doneSets = w.items.reduce((a, i) => a + i.sets.filter((x) => x.done).length, 0);
  const allSets = w.items.reduce((a, i) => a + i.sets.length, 0);

  add(main, 
    h('header', { class: 'page-head sticky' },
      h('div', null, h('h1', null, w.dayName), h('span', { class: 'muted' }, `C${w.cycle} · ${w.week === 4 ? 'Deload' : `Week ${w.week}`} · `, elapsed, ` · ${doneSets}/${allSets} sets`)),
      h('button', { class: 'btn primary', onclick: finishWorkout }, 'Finish')),
    h('div', { class: 'row gap wrap' },
      h('button', { class: 'btn small', onclick: () => editNote('Workout notes', w.notes, (v) => update((st) => { st.active.notes = v; })) }, w.notes ? '✎ Workout note' : '+ Workout note'),
      h('button', { class: 'btn small', onclick: () => openAI({ day: w.dayId, workout: w, items: w.items }) }, 'Ask AI'),
      h('button', { class: 'btn small', onclick: addExerciseToWorkout }, '+ Exercise'),
      h('button', { class: 'btn small ghost', onclick: discardWorkout }, 'Discard')),
    w.notes ? h('p', { class: 'note' }, w.notes) : null,
    w.items.map((item, idx) => itemCard(item, idx)),
  );
}

function itemCard(item, idx) {
  const s = get();
  const w = s.active;
  const ex = exercise(item.ex);
  const flags = exFlags(s, item.ex);
  const isSec = ex.unit === 'sec';
  const last = history(s, item.ex, { limit: 1, before: w.date })[0];
  const pair = ex.equip === 'dumbbell' && !ex.perSide;
  const groupItems = item.group ? w.items.filter((i) => i.group === item.group) : [];

  const card = h('article', { class: `card item ${item.sets.every((x) => x.done) ? 'complete' : ''}` },
    h('div', { class: 'item-head' },
      h('div', null,
        h('h3', null, ex.name),
        h('div', { class: 'pills' },
          h('span', { class: `pill kind-${item.kind}` }, KIND_LABEL[item.kind] || item.kind),
          item.group ? h('span', { class: 'pill' }, `Superset ${item.group}`) : null,
          pair ? h('span', { class: 'pill' }, 'pair total') : null,
          ex.perSide ? h('span', { class: 'pill' }, 'per side') : null,
          flags.map((f) => h('span', { class: `pill ${f.level}`, title: f.injury.notes }, `${f.level === 'avoid' ? 'Avoid' : 'Caution'}: ${f.injury.name}`)))),
      h('button', { class: 'icon-btn', 'aria-label': 'More', onclick: () => itemMenu(item, idx) }, '⋯')),
    h('p', { class: 'small muted' }, item.targetNote),
    last ? h('p', { class: 'small muted' }, `Last time (${new Date(last.workout.date).toLocaleDateString()}): ${last.sets.map((x) => `${fmtKg(x.w)}×${x.r}${x.rir != null ? `@${x.rir}` : ''}`).join(', ')}`) : null,
    flags.some((f) => f.level === 'avoid') ? h('p', { class: 'flag serious small' }, 'This exercise conflicts with an injury. ', h('button', { class: 'link', onclick: () => swapSheet(item) }, 'Swap it')) : null,
    item.notes ? h('p', { class: 'note' }, item.notes) : null,
    h('div', { class: 'sets' },
      h('div', { class: 'set-row head' }, h('span', null, 'Set'), h('span', null, 'kg'), h('span', null, isSec ? 'sec' : 'reps'), h('span', null, 'RIR'), h('span', null, '')),
      item.sets.map((set, si) => setRow(item, set, si, isSec, groupItems))),
    h('div', { class: 'row gap' },
      h('button', { class: 'btn small ghost', onclick: () => update((st) => { const it = st.active.items[idx]; const l = it.sets[it.sets.length - 1] || { tw: 0, tr: 8 }; it.sets.push({ tw: l.tw, tr: l.tr, w: l.w ?? l.tw, r: null, rir: null, done: false }); }) || render() }, '+ Set'),
      item.sets.length > 1 ? h('button', { class: 'btn small ghost', onclick: () => update((st) => { st.active.items[idx].sets.pop(); }) || render() }, '− Set') : null),
  );
  return card;
}

function setRow(item, set, si, isSec, groupItems) {
  const wIn = h('input', { type: 'number', inputmode: 'decimal', step: 'any', value: set.w ?? '', placeholder: fmtKg(set.tw), 'aria-label': 'Weight kg' });
  const rIn = h('input', { type: 'number', inputmode: 'numeric', value: set.r ?? '', placeholder: set.tr ?? '', 'aria-label': isSec ? 'Seconds' : 'Reps' });
  const rirIn = h('select', { 'aria-label': 'Reps in reserve' }, h('option', { value: '' }, '–'), [0, 1, 2, 3, 4, 5].map((v) => h('option', { value: v, selected: set.rir === v ? true : null }, v === 5 ? '5+' : v)));
  const save = () => update((st) => {
    const it = st.active.items.find((i) => i.uid === item.uid);
    const x = it.sets[si];
    x.w = num(wIn.value); x.r = num(rIn.value); x.rir = num(rirIn.value);
  });
  wIn.addEventListener('change', save); rIn.addEventListener('change', save); rirIn.addEventListener('change', save);
  const check = h('button', { class: `check ${set.done ? 'on' : ''}`, 'aria-label': set.done ? 'Mark set not done' : 'Complete set', onclick: () => {
    timer.unlockAudio();
    let startRest = false, nextName = null;
    update((st) => {
      const it = st.active.items.find((i) => i.uid === item.uid);
      const x = it.sets[si];
      x.w = num(wIn.value) ?? x.tw; x.r = num(rIn.value) ?? x.tr; x.rir = num(rirIn.value);
      x.done = !x.done; x.t = new Date().toISOString();
      if (x.done) {
        // In a superset, rest only after the last exercise of the round.
        const g = groupItems.map((i) => i.uid);
        const pos = g.indexOf(item.uid);
        if (g.length > 1 && pos < g.length - 1) nextName = exercise(groupItems[pos + 1].ex).name;
        else startRest = true;
      }
    }, true);
    if (startRest) timer.start(restFor(item), `${exercise(item.ex).name} · set ${si + 1} done`);
    else if (nextName) toast(`Superset: go to ${nextName}`);
    render();
    keepScroll(item.uid);
  } }, '✓');
  return h('div', { class: `set-row ${set.done ? 'done' : ''}` },
    h('span', { class: 'set-n' }, set.label ? h('span', null, si + 1, h('small', null, set.label)) : si + 1),
    wIn, rIn, rirIn, check);
}

function keepScroll(uid) {
  // After re-render, bring the card being worked on back into view.
  const cards = [...document.querySelectorAll('.item')];
  const idx = get().active ? get().active.items.findIndex((i) => i.uid === uid) : -1;
  if (cards[idx]) cards[idx].scrollIntoView({ block: 'center' });
}

function itemMenu(item, idx) {
  sheet(exercise(item.ex).name, (b, close) => {
    add(b, h('div', { class: 'stack' },
      h('button', { class: 'btn', onclick: () => { close(); swapSheet(item); } }, 'Swap exercise'),
      h('button', { class: 'btn', onclick: () => { close(); editNote('Exercise note', item.notes, (v) => update((st) => { st.active.items[idx].notes = v; })); } }, 'Add / edit note'),
      h('button', { class: 'btn', onclick: () => { close(); openAI({ exId: item.ex, day: get().active.dayId, workout: get().active }); } }, 'Ask AI about this exercise'),
      h('button', { class: 'btn', onclick: () => { close(); setRest(item, idx); } }, `Rest time (${restFor(item)}s)`),
      idx > 0 ? h('button', { class: 'btn', onclick: () => { update((st) => { const a = st.active.items; [a[idx - 1], a[idx]] = [a[idx], a[idx - 1]]; }); close(); render(); } }, 'Move up') : null,
      h('button', { class: 'btn danger', onclick: () => { update((st) => { st.active.items.splice(idx, 1); }); close(); render(); } }, 'Remove from today')));
  });
}

function setRest(item, idx) {
  sheet('Rest time', (b, close) => {
    const inp = h('input', { type: 'number', inputmode: 'numeric', value: restFor(item) });
    const keep = h('input', { type: 'checkbox', checked: true });
    add(b, h('label', { class: 'field' }, 'Seconds', inp), h('label', { class: 'check-label' }, keep, 'Also save to the plan'),
      h('button', { class: 'btn primary', onclick: () => {
        const v = num(inp.value);
        update((st) => {
          st.active.items[idx].rest = v;
          if (keep.checked) for (const d of st.plan.days) for (const p of d.items) if (p.uid === item.uid) p.rest = v;
        });
        close(); render();
      } }, 'Save'));
  });
}

function swapSheet(item) {
  const s = get();
  const alts = alternatives(s, item.ex);
  sheet(`Swap ${exercise(item.ex).name}`, (b, close) => {
    const permanent = h('input', { type: 'checkbox' });
    const choose = (exId) => {
      const nx = exercise(exId);
      update((st) => {
        const it = st.active.items.find((i) => i.uid === item.uid);
        it.ex = exId; it.swapped = !permanent.checked;
        // Re-target from this exercise's own history.
        const t = nextTarget(st, { ex: exId, kind: it.kind === 'rehab' ? 'rehab' : 'acc', sets: it.sets.length, reps: it.reps || [8, 12], weight: 0 });
        it.targetNote = `Swapped in. ${t.why}`;
        it.sets = it.sets.map((x) => (x.done ? x : { ...x, tw: t.w, tr: t.r, w: t.w, r: null }));
        if (permanent.checked) for (const d of st.plan.days) for (const p of d.items) if (p.uid === item.uid) { p.ex = exId; }
      });
      close(); toast(`Swapped to ${nx.name}${permanent.checked ? ' (plan updated)' : ' for today'}`); render();
    };
    add(b, h('label', { class: 'check-label' }, permanent, 'Also change it in the plan'),
      h('p', { class: 'small muted' }, `Same movement pattern (${exercise(item.ex).pattern}). Exercises that clash with your injuries are marked.`),
      h('div', { class: 'stack' }, alts.length ? alts.map((a) => {
        const fl = exFlags(s, a.id);
        return h('button', { class: 'btn left', onclick: () => choose(a.id) }, a.name, fl.map((f) => h('span', { class: `pill ${f.level}` }, `${f.level}: ${f.injury.name}`)));
      }) : h('p', null, 'No alternatives in the library for this pattern.')),
      h('details', null, h('summary', null, 'Any exercise…'), h('div', { class: 'stack' }, pickerList((id) => choose(id)))),
      h('button', { class: 'btn ghost', onclick: () => { close(); openAI({ exId: item.ex, day: get().active.dayId, preset: `Suggest an alternative to ${exercise(item.ex).name} that suits my injuries.` }); } }, 'Ask AI for an alternative'));
  });
}

function pickerList(onPick) {
  const q = h('input', { type: 'search', placeholder: 'Search exercises' });
  const list = h('div', { class: 'stack' });
  const draw = () => {
    list.innerHTML = '';
    const term = q.value.toLowerCase();
    allExercises().filter((e) => e.name.toLowerCase().includes(term)).slice(0, 40).forEach((e) => add(list, h('button', { class: 'btn left', onclick: () => onPick(e.id) }, e.name, h('span', { class: 'muted small' }, ` · ${e.pattern}`))));
  };
  q.addEventListener('input', draw); draw();
  return [q, list];
}

function addExerciseToWorkout() {
  sheet('Add exercise', (b, close) => {
    add(b, ...pickerList((id) => {
      update((st) => {
        const t = nextTarget(st, { ex: id, kind: 'acc', sets: 3, reps: [8, 12], weight: 0 });
        st.active.items.push({ uid: uid(), adhoc: true, ex: id, kind: 'acc', reps: [8, 12], notes: '', targetNote: t.why, sets: Array.from({ length: 3 }, () => ({ tw: t.w, tr: t.r, w: t.w, r: null, rir: null, done: false })) });
      });
      close(); render();
    }));
  });
}

function editNote(title, value, onSave) {
  sheet(title, (b, close) => {
    const ta = h('textarea', { rows: 5, placeholder: 'How did it feel? Any pain, form cues, ideas…' }, value || '');
    add(b, ta, h('button', { class: 'btn primary', onclick: () => { onSave(ta.value.trim()); close(); render(); } }, 'Save'));
    setTimeout(() => ta.focus(), 50);
  });
}

async function finishWorkout() {
  const s = get();
  const w = s.active;
  const done = w.items.reduce((a, i) => a + i.sets.filter((x) => x.done).length, 0);
  if (!done) { if (await confirmSheet('Nothing logged', 'No sets are ticked. Discard this workout?', 'Discard', true)) discardWorkout(true); return; }
  if (!(await confirmSheet('Finish workout?', `${done} sets logged. Unticked sets will be dropped.`, 'Finish'))) return;
  const record = { ...w, title: w.dayName, end: new Date().toISOString(), source: 'app', synced: false, items: w.items.map((i) => ({ ...i, sets: i.sets.filter((x) => x.done) })).filter((i) => i.sets.length) };
  // PRs against everything before today.
  const prs = [];
  for (const i of record.items) {
    const best = Math.max(0, ...i.sets.map((x) => e1rm(x.w, x.r, x.rir) || 0));
    const prev = Math.max(0, ...history(s, i.ex, { limit: 50, before: w.date }).flatMap((hh) => hh.sets.map((x) => e1rm(x.w, x.r, x.rir) || 0)));
    if (best && prev && best > prev) prs.push(`${exercise(i.ex).name}: e1RM ${Math.round(best)} kg`);
  }
  update((st) => { st.workouts.push(record); st.active = null; st.syncQueue.push(record.id); }, true);
  timer.stop(); timer.keepAwake(false);
  sheet('Workout saved', (b, close) => {
    add(b, h('p', null, `${record.items.length} exercises · ${done} sets · ${Math.round(volume(record)).toLocaleString()} kg volume · ${fmtDuration(Math.floor((new Date(record.end) - new Date(record.date)) / 1000))}`),
      prs.length ? h('div', { class: 'card accent' }, h('h3', null, 'New estimated bests'), h('ul', null, prs.map((p) => h('li', null, p)))) : null,
      h('button', { class: 'btn primary', onclick: close }, 'Done'));
  }, { onClose: render });
  trySync();
}

async function discardWorkout(skipConfirm) {
  if (skipConfirm !== true && !(await confirmSheet('Discard workout?', 'Everything logged in this session will be lost.', 'Discard', true))) return;
  update((st) => { st.active = null; }, true);
  timer.stop(); timer.keepAwake(false);
  render();
}

// ---------- Rest timer bar ----------
const bar = $('#timer');
timer.onTick((st) => {
  if (!st) { bar.hidden = true; return; }
  bar.hidden = false;
  bar.classList.toggle('done', st.done);
  bar.innerHTML = '';
  const pct = st.total ? (1 - st.left / st.total) * 100 : 100;
  add(bar, 
    h('div', { class: 'timer-fill', style: `width:${pct}%` }),
    h('button', { class: 'icon-btn', onclick: () => timer.adjust(-15), 'aria-label': 'Minus 15 seconds' }, '−15'),
    h('div', { class: 'timer-mid' }, h('strong', null, st.done ? 'Go!' : fmtDuration(st.left)), h('span', { class: 'small' }, st.label)),
    h('button', { class: 'icon-btn', onclick: () => timer.adjust(15), 'aria-label': 'Plus 15 seconds' }, '+15'),
    h('button', { class: 'icon-btn', onclick: () => timer.stop(), 'aria-label': 'Skip rest' }, 'Skip'));
});

// ---------- AI ----------
function openAI(scope) {
  sheet(scope.exId ? `AI · ${exercise(scope.exId).name}` : 'AI coach', (b) => {
    const ta = h('textarea', { rows: 4, placeholder: scope.exId ? 'e.g. "Shoulder felt pinchy on the last set — what should I change?"' : 'e.g. "Feeling beat up this week, should I trim anything?"' }, scope.preset || '');
    const out = h('div');
    const send = h('button', { class: 'btn primary', onclick: async () => {
      send.disabled = true; send.textContent = 'Thinking…';
      out.innerHTML = '';
      try {
        const entry = await ai.ask(ta.value.trim(), scope);
        add(out, aiEntry(entry));
      } catch (e) {
        add(out, h('p', { class: 'flag serious' }, e.message || String(e)));
      }
      send.disabled = false; send.textContent = 'Ask';
    } }, 'Ask');
    const s = get();
    const past = s.aiLog.filter((e) => (scope.exId ? e.scope.exId === scope.exId : true)).slice(0, 5);
    add(b, 
      s.settings.ai.key ? null : h('p', { class: 'flag warning small' }, 'Add an API key in Settings → AI to use this.'),
      ta, send, out,
      past.length ? h('details', null, h('summary', null, `Earlier answers (${past.length})`), past.map(aiEntry)) : null);
  });
}

function aiEntry(entry) {
  return h('div', { class: 'card ai' },
    h('p', { class: 'small muted' }, `${dateLabel(entry.date)}${entry.note ? ` · "${entry.note}"` : ''}`),
    h('p', null, entry.summary),
    entry.suggestions.filter((g) => g.type !== 'advice' || g.reason).map((g) => {
      const box = h('div', { class: `suggestion ${g.status}` },
        h('strong', null, g.type === 'advice' ? 'Advice' : ai.describe(g)), h('p', { class: 'small' }, g.reason));
      if (g.type !== 'advice' && g.status === 'pending') {
        add(box, h('div', { class: 'row gap' },
          h('button', { class: 'btn small primary', onclick: () => {
            try {
              const msg = ai.apply(g);
              ai.setStatus(entry.id, g.id, 'accepted'); g.status = 'accepted';
              refreshActiveFromPlan();
              toast(`Applied: ${msg}`);
              box.className = 'suggestion accepted'; box.querySelector('.row')?.remove();
              add(box, h('span', { class: 'pill good' }, 'accepted'));
            } catch (e) { toast(e.message); }
          } }, 'Accept'),
          h('button', { class: 'btn small', onclick: () => { ai.setStatus(entry.id, g.id, 'rejected'); g.status = 'rejected'; box.className = 'suggestion rejected'; box.querySelector('.row')?.remove(); add(box, h('span', { class: 'pill' }, 'rejected')); } }, 'Reject')));
      } else if (g.type !== 'advice') add(box, h('span', { class: 'pill' }, g.status));
      return box;
    }));
}

// If a plan change hits an exercise in today's session that hasn't been started, rebuild it.
function refreshActiveFromPlan() {
  const s = get();
  if (!s.active) return;
  const fresh = buildSession(s, s.active.dayId, s.active.week);
  update((st) => {
    const a = st.active;
    const items = [];
    for (const f of fresh.items) {
      const cur = a.items.find((i) => i.uid === f.uid);
      items.push(cur && (cur.sets.some((x) => x.done) || cur.swapped) ? cur : f);
    }
    // Keep items added by hand today.
    for (const i of a.items) if (!items.some((x) => x.uid === i.uid) && (i.sets.some((x) => x.done) || i.adhoc)) items.push(i);
    a.items = items;
  });
  if (tab === 'today') render();
}

// ---------- History ----------
function renderHistory() {
  const s = get();
  const ws = [...s.workouts].sort((a, b) => b.date.localeCompare(a.date));
  add(main, h('header', { class: 'page-head' }, h('h1', null, 'History'), h('span', { class: 'muted' }, `${ws.length} workouts`)));
  if (!ws.length) { add(main, h('p', { class: 'muted' }, 'No workouts yet. Import your Hevy history in Settings → Data.')); return; }
  let shown = 30;
  const list = h('div');
  const draw = () => {
    list.innerHTML = '';
    for (const w of ws.slice(0, shown)) {
      add(list, h('details', { class: 'card hist' },
        h('summary', null, h('div', null, h('strong', null, w.title || w.dayName || 'Workout'), h('div', { class: 'small muted' }, dateLabel(w.date), w.cycle ? ` · C${w.cycle} W${w.week}` : '', w.source === 'hevy' ? ' · Hevy' : '', w.synced ? '' : ' · not synced')),
          h('span', { class: 'muted small' }, `${Math.round(volume(w)).toLocaleString()} kg`)),
        w.notes ? h('p', { class: 'note' }, w.notes) : null,
        h('table', { class: 'tbl small' }, h('tbody', null, w.items.map((i) => h('tr', null,
          h('td', null, exercise(i.ex).name, i.notes ? h('div', { class: 'muted' }, i.notes) : null),
          h('td', null, i.sets.map((x) => `${fmtKg(x.w)}×${x.r}${x.rir != null ? `@${x.rir}` : ''}`).join(', ')))))),
        h('button', { class: 'btn small ghost danger-text', onclick: async () => {
          if (!(await confirmSheet('Delete workout?', 'This removes it from the app and the Sheet log.', 'Delete', true))) return;
          update((st) => { st.workouts = st.workouts.filter((x) => x.id !== w.id); });
          if (s.settings.sheetUrl) sync.deleteRemote(w.id);
          render();
        } }, 'Delete')));
    }
    if (shown < ws.length) add(list, h('button', { class: 'btn', onclick: () => { shown += 30; draw(); } }, 'Show more'));
  };
  draw();
  add(main, list);
}

// ---------- Progress ----------
function renderProgress() {
  const s = get();
  const flags = fatigueFlags(s);
  const chartBox = h('div', { class: 'chart-box' });
  const used = [...new Set(s.workouts.flatMap((w) => w.items.map((i) => i.ex)))];
  const sel = h('select', { 'aria-label': 'Exercise', onchange: () => { progressEx = sel.value; draw(); } },
    used.map((id) => exercise(id)).sort((a, b) => a.name.localeCompare(b.name)).map((e) => h('option', { value: e.id, selected: e.id === progressEx ? true : null }, e.name)));
  const chips = h('div', { class: 'seg' });
  const title = h('h3');
  const draw = () => {
    chips.innerHTML = '';
    for (const [id, n] of [['squat', 'Squat'], ['bench', 'Bench'], ['deadlift', 'Deadlift']]) add(chips, h('button', { class: id === progressEx ? 'sel' : '', onclick: () => { progressEx = id; sel.value = id; draw(); } }, n));
    title.textContent = `${exercise(progressEx).name}: estimated 1RM (kg)`;
    lineChart(chartBox, e1rmSeries(s, progressEx));
  };

  const targets = h('div');
  for (const d of s.plan.days) {
    add(targets, h('details', { class: 'card' }, h('summary', null, h('strong', null, `${d.name} next targets`)),
      h('table', { class: 'tbl small' }, h('tbody', null, d.items.filter((i) => i.kind === 'acc').map((i) => {
        const t = nextTarget(s, i);
        return h('tr', null, h('td', null, exercise(i.ex).name), h('td', null, `${i.sets} × ${t.r} @ ${fmtKg(t.w)}`, t.up ? h('span', { class: 'up' }, ' ▲') : t.down ? h('span', { class: 'down' }, ' ▼') : null), h('td', { class: 'muted' }, t.why));
      })))));
  }

  add(main, 
    h('header', { class: 'page-head' }, h('h1', null, 'Progress')),
    h('div', { class: 'card' }, title, chips, h('label', { class: 'field inline' }, 'Other: ', sel), chartBox,
      h('p', { class: 'small muted' }, 'Best set per session, Epley formula, counting reps in reserve. Sets over 12 reps are left out.')),
    tmCard(false),
    h('div', { class: 'card' }, h('h3', null, 'Fatigue check'), flags.length ? flags.map((f) => h('p', { class: `flag ${f.level}` }, h('span', { class: 'flag-icon', 'aria-hidden': 'true' }, f.level === 'serious' ? '⚠' : '!'), f.text)) : h('p', { class: 'muted' }, 'Nothing flagged. Recovery looks fine.')),
    targets,
  );
  requestAnimationFrame(draw);
}

// ---------- Health ----------
function quickHealth() {
  sheet('Log health', (b, close) => {
    const fields = [['weight', 'Weight (kg)'], ['bodyFat', 'Body fat (%)'], ['muscleMass', 'Muscle mass (kg)'], ['restingHr', 'Resting HR (bpm)'], ['avgHr', 'Avg HR (bpm)'], ['sleepH', 'Sleep (h)'], ['steps', 'Steps']];
    const date = h('input', { type: 'date', value: new Date().toISOString().slice(0, 10) });
    const ins = Object.fromEntries(fields.map(([k]) => [k, h('input', { type: 'number', inputmode: 'decimal', step: 'any' })]));
    const cardio = h('input', { type: 'text', placeholder: 'e.g. 15 min stairs + 15 min incline walk' });
    add(b, h('label', { class: 'field' }, 'Date', date), h('div', { class: 'grid2' }, fields.map(([k, l]) => h('label', { class: 'field' }, l, ins[k]))), h('label', { class: 'field' }, 'Cardio', cardio),
      h('button', { class: 'btn primary', onclick: () => {
        const entry = { date: date.value, source: 'manual' };
        for (const [k] of fields) if (num(ins[k].value) != null) entry[k] = num(ins[k].value);
        if (cardio.value.trim()) entry.cardio = cardio.value.trim();
        update((st) => {
          const ex = st.health.find((x) => x.date === entry.date);
          if (ex) Object.assign(ex, entry, { synced: false }); else st.health.push({ id: uid(), ...entry });
        });
        close(); toast('Saved'); trySync(); if (tab === 'health') render();
      } }, 'Save'));
  });
}

function renderHealth() {
  const s = get();
  const hs = [...s.health].sort((a, b) => b.date.localeCompare(a.date));
  const chartBox = h('div', { class: 'chart-box' });
  add(main, 
    h('header', { class: 'page-head' }, h('h1', null, 'Health'), h('button', { class: 'btn primary', onclick: quickHealth }, '+ Log')),
    h('div', { class: 'card' }, h('h3', null, 'Bodyweight (kg)'), chartBox),
    googleHealthCard(),
    h('div', { class: 'card' },
      h('h3', null, 'Import'),
      h('p', { class: 'small muted' }, 'Renpho: in the Renpho app, Me → Export data, then pick the CSV here. Fitbit/Pixel and Renpho both write to Health Connect; any CSV export with a date column plus weight, body fat, muscle mass, resting HR, sleep or steps works.'),
      h('button', { class: 'btn', onclick: async () => {
        const text = await pickFile('.csv,text/csv');
        if (!text) return;
        try { let r; update((st) => { r = importHealth(st, text); }); toast(`Imported ${r.added} new, ${r.updated} updated (${r.fields.join(', ')})`); trySync(); render(); }
        catch (e) { toast(e.message, 4000); }
      } }, 'Import health CSV')),
    h('div', { class: 'card' }, h('h3', null, 'Entries'),
      hs.length ? h('table', { class: 'tbl small' },
        h('thead', null, h('tr', null, ['Date', 'kg', 'Fat %', 'Muscle', 'RHR', 'Sleep', 'Steps'].map((x) => h('th', null, x)))),
        h('tbody', null, hs.slice(0, 60).map((x) => h('tr', null, [new Date(x.date + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), x.weight, x.bodyFat, x.muscleMass, x.restingHr, x.sleepH, x.steps != null ? x.steps.toLocaleString() : null].map((v) => h('td', null, v ?? '–')))))) : h('p', { class: 'muted' }, 'No entries yet.')));
  requestAnimationFrame(() => lineChart(chartBox, hs.filter((x) => x.weight).map((x) => ({ date: x.date, v: x.weight })).reverse()));
}

function googleHealthCard() {
  const s = get();
  const last = s.settings.lastHealthPull;
  const btn = h('button', { class: 'btn', onclick: async () => {
    if (!s.settings.sheetUrl) { toast('Connect the Google Sheet first (Settings → Google Sheet).', 4000); return; }
    btn.disabled = true; btn.textContent = 'Syncing…';
    try { const r = await sync.pullHealth({ fresh: true }); toast(`Google Health: ${r.added} new days, ${r.updated} updated`); render(); }
    catch (e) { toast(e.message, 5000); btn.disabled = false; btn.textContent = 'Sync from Google Health'; }
  } }, 'Sync from Google Health');
  return h('div', { class: 'card' }, h('h3', null, 'Google Health'),
    h('p', { class: 'small muted' }, 'Weight, body fat, resting HR, sleep and steps from your Pixel Watch / Fitbit, pulled by the Sheet script every morning. Values you entered by hand are kept.'),
    btn, h('p', { class: 'small muted' }, last ? `Last pulled ${new Date(last).toLocaleString()}` : 'Not pulled yet.'));
}

// ---------- Settings ----------
function field(label, input, hint) { return h('label', { class: 'field' }, label, input, hint ? h('span', { class: 'small muted' }, hint) : null); }
function numIn(value, onchange, step = 'any') { return h('input', { type: 'number', inputmode: 'decimal', step, value: value ?? '', onchange: (e) => onchange(num(e.target.value)) }); }
function textIn(value, onchange, type = 'text', ph = '') { return h('input', { type, value: value ?? '', placeholder: ph, autocomplete: 'off', onchange: (e) => onchange(e.target.value.trim()) }); }

function renderSettings() {
  const s = get();
  add(main, h('header', { class: 'page-head' }, h('h1', null, 'Settings')));

  add(main, h('details', { class: 'card', open: true }, h('summary', null, h('strong', null, 'Programme')),
    h('div', { class: 'grid2' },
      Object.keys(s.tms).map((k) => field(`${k[0].toUpperCase() + k.slice(1)} TM (kg)`, numIn(s.tms[k], (v) => update((st) => { if (v) st.tms[k] = v; })))),
      field('Cycle', numIn(s.cycle.n, (v) => update((st) => { if (v) st.cycle.n = v; }), 1)),
      field('Week (1–4)', numIn(s.cycle.week, (v) => update((st) => { if (v >= 1 && v <= 4) st.cycle.week = v; }), 1)),
      field('Barbell increment (kg)', numIn(s.settings.barInc, (v) => update((st) => { if (v) st.settings.barInc = v; })))),
    h('p', { class: 'small muted' }, `Today's weights: ${Object.keys(s.tms).map((k) => `${k} ${mainSets(s.tms[k], s.cycle.week, s.settings.barInc).map((x) => fmtKg(x.w)).join('/')}`).join(' · ')}`)));

  add(main, h('details', { class: 'card' }, h('summary', null, h('strong', null, 'Rest timer')),
    h('div', { class: 'grid2' }, [['main', '5/3/1 sets'], ['fsl', 'FSL sets'], ['acc', 'Accessories'], ['rehab', 'Rehab']].map(([k, l]) => field(`${l} (s)`, numIn(s.settings.rest[k], (v) => update((st) => { if (v) st.settings.rest[k] = v; }), 1)))),
    h('label', { class: 'check-label' }, h('input', { type: 'checkbox', checked: s.settings.sound, onchange: (e) => { update((st) => { st.settings.sound = e.target.checked; }); timer.setSound(e.target.checked); } }), 'Beep when rest ends'),
    'Notification' in window ? h('button', { class: 'btn small', onclick: () => Notification.requestPermission().then((p) => toast(`Notifications: ${p}`)) }, `Notifications: ${Notification.permission}`) : null));

  add(main, planEditor(), injuryEditor());

  add(main, h('details', { class: 'card' }, h('summary', null, h('strong', null, 'Google Sheet')),
    h('p', { class: 'small muted' }, 'Paste the web app URL from the Apps Script deployment (see apps-script/Code.gs in the repo) and the same token you put in the script.'),
    field('Web app URL', textIn(s.settings.sheetUrl, (v) => update((st) => { st.settings.sheetUrl = v; }), 'url', 'https://script.google.com/macros/s/…/exec')),
    field('Token', textIn(s.settings.sheetToken, (v) => update((st) => { st.settings.sheetToken = v; }), 'password')),
    h('div', { class: 'row gap wrap' },
      h('button', { class: 'btn small', onclick: () => sync.testSheet().then(() => toast('Sheet connected ✓')).catch((e) => toast(e.message, 4000)) }, 'Test'),
      h('button', { class: 'btn small', onclick: () => trySync(true) }, 'Sync now'),
      h('button', { class: 'btn small', onclick: () => sync.flush({ all: true }).then((r) => toast(`Sent ${r.sent} workouts, ${r.health} health rows`)).catch((e) => toast(e.message, 4000)) }, 'Re-send everything')),
    h('p', { class: 'small muted' }, `${s.workouts.filter((w) => !w.synced).length} workouts waiting to sync.`)));

  const ai_ = s.settings.ai;
  add(main, h('details', { class: 'card' }, h('summary', null, h('strong', null, 'AI')),
    h('p', { class: 'small muted' }, 'Claude Pro does not include API access. Create a key at console.anthropic.com (pay as you go). The key is stored only on this phone and sent only to the AI provider.'),
    field('Provider', h('select', { onchange: (e) => { update((st) => { const p = PROVIDERS[e.target.value]; Object.assign(st.settings.ai, { provider: e.target.value, model: p.model, baseUrl: p.baseUrl || st.settings.ai.baseUrl }); }); render(); } },
      Object.entries(PROVIDERS).map(([k, p]) => h('option', { value: k, selected: ai_.provider === k ? true : null }, p.label)))),
    field('Model', textIn(ai_.model, (v) => update((st) => { st.settings.ai.model = v; }))),
    ai_.provider !== 'anthropic' ? field('Base URL', textIn(ai_.baseUrl, (v) => update((st) => { st.settings.ai.baseUrl = v; }), 'url')) : null,
    field('API key', textIn(ai_.key, (v) => update((st) => { st.settings.ai.key = v; }), 'password', ai_.provider === 'anthropic' ? 'sk-ant-…' : 'sk-…'))));

  add(main, h('details', { class: 'card' }, h('summary', null, h('strong', null, 'Data')),
    h('div', { class: 'stack' },
      h('button', { class: 'btn', onclick: async () => {
        const text = await pickFile('.csv,text/csv');
        if (!text) return;
        try { let r; update((st) => { r = importHevy(st, text); }, true); toast(`Hevy: ${r.added} workouts (${r.sets} sets) imported, ${r.skipped} already here`, 4000); }
        catch (e) { toast(e.message, 4000); }
      } }, 'Import Hevy workouts CSV'),
      h('button', { class: 'btn', onclick: async () => {
        const text = await pickFile('.csv,text/csv');
        if (!text) return;
        try { let r; update((st) => { r = importHealth(st, text); }); toast(`Imported ${r.added} new, ${r.updated} updated`); } catch (e) { toast(e.message, 4000); }
      } }, 'Import Hevy measurements / health CSV'),
      h('button', { class: 'btn', onclick: () => { download(`workout-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(get())); update((st) => { st.lastBackup = new Date().toISOString(); }); } }, 'Export backup (JSON)'),
      h('button', { class: 'btn', onclick: async () => {
        const text = await pickFile('.json,application/json');
        if (!text) return;
        try { const data = JSON.parse(text); if (!data.workouts) throw new Error('Not a backup file'); if (await confirmSheet('Restore backup?', `Replaces everything on this phone with the backup (${data.workouts.length} workouts).`, 'Restore', true)) { store.replaceAll(data); render(); toast('Restored'); } }
        catch (e) { toast(e.message, 4000); }
      } }, 'Restore backup'),
      h('button', { class: 'btn danger', onclick: async () => { if (await confirmSheet('Reset everything?', 'Deletes all workouts, health data and settings on this phone. Export a backup first.', 'Reset', true)) { store.reset(); render(); } } }, 'Reset app')),
    h('p', { class: 'small muted' }, `${s.workouts.length} workouts · ${s.health.length} health entries · last backup ${s.lastBackup ? dateLabel(s.lastBackup) : 'never'}`)));

  add(main, h('p', { class: 'small muted center' }, 'Workout Tracker · data stays on this phone unless you sync it. ', h('a', { href: 'privacy.html' }, 'Privacy policy')));
}

function planEditor() {
  const s = get();
  const wrap = h('details', { class: 'card' }, h('summary', null, h('strong', null, 'Plan')));
  for (const [di, d] of s.plan.days.entries()) {
    const box = h('div', { class: 'plan-day' }, h('h3', null, `${d.name} · ${d.focus}`));
    d.items.forEach((p, pi) => {
      const ex = exercise(p.ex);
      const fixed = p.kind === 'main' || p.kind === 'fsl';
      add(box, h('div', { class: 'plan-item' },
        h('div', { class: 'row between' }, h('strong', null, ex.name, h('span', { class: 'pill' }, KIND_LABEL[p.kind])),
          h('span', null,
            pi > 0 ? h('button', { class: 'icon-btn', 'aria-label': 'Move up', onclick: () => { update((st) => { const a = st.plan.days[di].items; [a[pi - 1], a[pi]] = [a[pi], a[pi - 1]]; }); render(); } }, '↑') : null,
            h('button', { class: 'icon-btn', 'aria-label': 'Remove', onclick: async () => { if (await confirmSheet('Remove exercise?', `Remove ${ex.name} from ${d.name}?`, 'Remove', true)) { update((st) => { st.plan.days[di].items.splice(pi, 1); }); render(); } } }, '✕'))),
        fixed ? h('p', { class: 'small muted' }, p.kind === 'main' ? 'Weights from the training max.' : `FSL: ${p.sets} × 5 at the first working weight.`) : null,
        h('div', { class: 'grid5' },
          field('Sets', numIn(p.sets, (v) => update((st) => { if (v) st.plan.days[di].items[pi].sets = v; }), 1)),
          fixed ? null : field('Reps low', numIn(p.reps[0], (v) => update((st) => { if (v) st.plan.days[di].items[pi].reps[0] = v; }), 1)),
          fixed ? null : field('Reps high', numIn(p.reps[1], (v) => update((st) => { if (v) st.plan.days[di].items[pi].reps[1] = v; }), 1)),
          fixed ? null : field('kg', numIn(p.weight, (v) => update((st) => { const x = st.plan.days[di].items[pi]; x.weight = v; x.weightSetAt = new Date().toISOString(); }))),
          field('SS', textIn(p.group || '', (v) => update((st) => { st.plan.days[di].items[pi].group = v ? v.toUpperCase() : null; }))))));
    });
    add(box, h('button', { class: 'btn small', onclick: () => sheet(`Add to ${d.name}`, (b, close) => add(b, ...pickerList((id) => {
      update((st) => { st.plan.days[di].items.push({ uid: uid(), ex: id, kind: 'acc', sets: 3, reps: [8, 12], weight: 0 }); });
      close(); render();
    }))) }, '+ Add exercise'));
    add(wrap, box);
  }
  add(wrap, h('details', null, h('summary', null, 'Add a custom exercise'), customExerciseForm()));
  return wrap;
}

function customExerciseForm() {
  const name = h('input', { type: 'text', placeholder: 'Name' });
  const patterns = [...new Set(allExercises().map((e) => e.pattern))].sort();
  const pattern = h('select', null, patterns.map((p) => h('option', { value: p }, p)));
  const equip = h('select', null, ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'other'].map((p) => h('option', { value: p }, p)));
  const tags = ['overhead', 'hang', 'abduction', 'seated-curl', 'ham-load', 'neck-load'].map((t) => [t, h('input', { type: 'checkbox' })]);
  return h('div', { class: 'stack' }, name, h('div', { class: 'grid2' }, field('Pattern', pattern), field('Equipment', equip)),
    h('div', { class: 'row wrap gap' }, tags.map(([t, c]) => h('label', { class: 'check-label' }, c, t))),
    h('button', { class: 'btn small', onclick: () => {
      if (!name.value.trim()) return;
      update((st) => { st.customExercises.push({ id: 'c_' + uid(), name: name.value.trim(), pattern: pattern.value, equip: equip.value, inc: equip.value === 'dumbbell' ? 4 : equip.value === 'machine' ? 5 : 2.5, tags: tags.filter(([, c]) => c.checked).map(([t]) => t), custom: true }); });
      toast('Added'); render();
    } }, 'Add exercise'));
}

function injuryEditor() {
  const s = get();
  const TAGS = ['overhead', 'hang', 'abduction', 'seated-curl', 'ham-load', 'neck-load'];
  const wrap = h('details', { class: 'card' }, h('summary', null, h('strong', null, 'Injuries & rehab')),
    h('p', { class: 'small muted' }, 'Avoid = flagged red and you are prompted to swap. Caution = flagged amber. Rehab exercises are added to the chosen days while the injury is active.'));
  s.injuries.forEach((inj, ii) => {
    const set = (fn) => update((st) => fn(st.injuries[ii]));
    const tagRow = (key) => h('div', { class: 'row wrap gap' }, TAGS.map((t) => h('label', { class: 'check-label' }, h('input', { type: 'checkbox', checked: inj[key].includes(t), onchange: (e) => set((x) => { x[key] = e.target.checked ? [...x[key], t] : x[key].filter((y) => y !== t); }) }), t)));
    add(wrap, h('div', { class: 'plan-day' },
      h('div', { class: 'row between' }, textIn(inj.name, (v) => set((x) => { x.name = v; })),
        h('label', { class: 'check-label' }, h('input', { type: 'checkbox', checked: inj.active, onchange: (e) => set((x) => { x.active = e.target.checked; }) }), 'Active')),
      h('textarea', { rows: 3, onchange: (e) => set((x) => { x.notes = e.target.value; }) }, inj.notes),
      h('p', { class: 'small' }, 'Avoid'), tagRow('avoid'),
      h('p', { class: 'small' }, 'Caution'), tagRow('caution'),
      h('p', { class: 'small' }, 'Rehab'),
      inj.rehab.map((r, ri) => h('div', { class: 'plan-item' },
        h('div', { class: 'row between' }, h('strong', null, exercise(r.ex).name), h('button', { class: 'icon-btn', 'aria-label': 'Remove', onclick: () => { set((x) => x.rehab.splice(ri, 1)); render(); } }, '✕')),
        h('div', { class: 'grid5' },
          field('Sets', numIn(r.sets, (v) => set((x) => { if (v) x.rehab[ri].sets = v; }), 1)),
          field('Reps/sec', numIn(r.reps[0], (v) => set((x) => { if (v) x.rehab[ri].reps = [v, Math.max(v, x.rehab[ri].reps[1])]; }), 1)),
          field('kg', numIn(r.weight, (v) => set((x) => { x.rehab[ri].weight = v || 0; })))),
        h('div', { class: 'row wrap gap' }, DAY_IDS().map((d) => h('label', { class: 'check-label' }, h('input', { type: 'checkbox', checked: r.days.includes(d), onchange: (e) => set((x) => { const rr = x.rehab[ri]; rr.days = e.target.checked ? [...rr.days, d] : rr.days.filter((y) => y !== d); }) }), d))))),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn small', onclick: () => sheet('Add rehab exercise', (b, close) => add(b, ...pickerList((id) => { set((x) => x.rehab.push({ ex: id, sets: 2, reps: [12, 15], weight: 0, days: [] })); close(); render(); }))) }, '+ Rehab exercise'),
        h('button', { class: 'btn small ghost danger-text', onclick: async () => { if (await confirmSheet('Delete injury?', inj.name, 'Delete', true)) { update((st) => st.injuries.splice(ii, 1)); render(); } } }, 'Delete'))));
  });
  add(wrap, h('button', { class: 'btn small', onclick: () => { update((st) => st.injuries.push({ id: uid(), name: 'New injury', active: true, notes: '', avoid: [], caution: [], rehab: [] })); render(); } }, '+ Add injury'));
  return wrap;
}

// ---------- One-time setup link ----------
// A link ending in #setup=<base64 JSON> fills in the Sheet and AI settings.
// The part after # never leaves the phone, and it is wiped from the address
// bar as soon as it has been read.
function applySetupLink() {
  const m = location.hash.match(/^#setup=([A-Za-z0-9_-]+)/);
  if (!m) return;
  window.history.replaceState(null, '', location.pathname + location.search);
  let cfg;
  try { cfg = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))))); }
  catch (e) { setTimeout(() => toast('That setup link is not valid.'), 300); return; }
  const lines = [];
  if (cfg.sheetUrl) lines.push(`Google Sheet: ${cfg.sheetUrl.slice(0, 60)}…`);
  if (cfg.ai && cfg.ai.key) lines.push(`AI: ${(PROVIDERS[cfg.ai.provider] || {}).label || cfg.ai.provider}, key ending …${cfg.ai.key.slice(-4)}`);
  setTimeout(async () => {
    if (!(await confirmSheet('Apply setup?', `This link sets: ${lines.join('; ')}. Only accept links you made yourself.`, 'Apply'))) return;
    update((st) => {
      if (cfg.sheetUrl && /^https:\/\/script\.google\.com\//.test(cfg.sheetUrl)) st.settings.sheetUrl = cfg.sheetUrl;
      if (cfg.sheetToken) st.settings.sheetToken = cfg.sheetToken;
      if (cfg.ai) for (const k of ['provider', 'model', 'baseUrl', 'key']) if (cfg.ai[k]) st.settings.ai[k] = cfg.ai[k];
    }, true);
    toast('Settings saved on this phone');
    render();
    sync.testSheet().then(() => { toast('Google Sheet connected ✓'); trySync(); }).catch((e) => toast(`Sheet: ${e.message}`, 5000));
  }, 300);
}

// ---------- Sync ----------
async function trySync(verbose) {
  if (!get().settings.sheetUrl) { if (verbose) toast('Set the Google Sheet URL first.'); return; }
  try {
    const r = await sync.flush();
    if (verbose) toast(`Synced ${r.sent} workouts, ${r.health} health rows`);
  } catch (e) {
    if (verbose) toast(e.message, 4000);
    else console.warn('Sync failed', e);
  }
}
window.addEventListener('online', () => trySync());

// ---------- Boot ----------
store.load();
applySetupLink();
timer.setSound(get().settings.sound);
if (get().active) timer.keepAwake(true);
document.addEventListener('visibilitychange', () => { if (!document.hidden && get().active) timer.keepAwake(true); });
render();
trySync();
// Read Google Health rows from the Sheet at most every 6 hours (cheap: no Google API call).
{
  const st = get();
  const last = st.settings.lastHealthPull ? new Date(st.settings.lastHealthPull).getTime() : 0;
  if (st.settings.sheetUrl && Date.now() - last > 6 * 3600e3) sync.pullHealth().then((r) => { if ((r.added || r.updated) && tab !== 'today') render(); }).catch((e) => console.warn('Health pull', e));
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
