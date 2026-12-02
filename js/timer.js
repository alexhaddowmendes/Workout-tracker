// Rest timer. Based on an end timestamp, so it stays correct if the phone
// sleeps or the tab is backgrounded. Vibrates + beeps when done.
let endAt = 0, total = 0, label = '', tick = null, audio = null;
const subs = new Set();
let wakeLock = null;
let soundOn = true;
export const setSound = (on) => { soundOn = !!on; };

export const onTick = (fn) => { subs.add(fn); return () => subs.delete(fn); };
const emit = () => subs.forEach((fn) => fn(status()));

export function status() {
  if (!endAt) return null;
  const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
  return { left, total, label, done: left === 0 };
}

// Must be called from a tap so the browser allows sound later.
export function unlockAudio() {
  if (audio) return;
  try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audio = null; }
}

export function start(seconds, text = 'Rest') {
  unlockAudio();
  total = seconds; label = text; endAt = Date.now() + seconds * 1000;
  clearInterval(tick);
  tick = setInterval(step, 250);
  emit();
}

export function adjust(delta) {
  if (!endAt) return;
  endAt = Math.max(Date.now(), endAt + delta * 1000);
  total = Math.max(total + delta, 1);
  emit();
}

export function stop() {
  clearInterval(tick); tick = null; endAt = 0; emit();
}

function step() {
  const s = status();
  if (s && s.done) {
    clearInterval(tick); tick = null;
    alertDone();
    emit();
    setTimeout(() => { if (status() && status().done) stop(); }, 4000);
    return;
  }
  emit();
}

function alertDone() {
  if (navigator.vibrate) navigator.vibrate([300, 120, 300, 120, 300]);
  if (audio && soundOn) {
    try {
      audio.resume();
      [0, 0.25, 0.5].forEach((t) => {
        const o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
        g.gain.setValueAtTime(0.0001, audio.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.4, audio.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + t + 0.18);
        o.start(audio.currentTime + t); o.stop(audio.currentTime + t + 0.2);
      });
    } catch (e) { /* no sound */ }
  }
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) {
    navigator.serviceWorker.ready.then((r) => r.showNotification('Rest over', { body: label, tag: 'rest', vibrate: [300, 120, 300] })).catch(() => {});
  }
}

// Keep the screen on during a workout.
export async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { wakeLock = null; }
}
