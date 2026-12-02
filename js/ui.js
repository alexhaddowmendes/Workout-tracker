// Tiny DOM helpers shared by the views.
export function h(tag, props, ...children) {
  const e = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'value') e.value = v;
    else if (k === 'checked') e.checked = !!v;
    else if (k === 'dataset') Object.assign(e.dataset, v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  append(e, children);
  return e;
}

export const add = (e, ...children) => append(e, children);

function append(e, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export const $ = (sel, root = document) => root.querySelector(sel);

export function toast(msg, ms = 2600) {
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  // An open modal <dialog> sits in the top layer and would hide a toast on <body>.
  const host = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
  host.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, ms);
}

// Bottom sheet built on <dialog>. Returns {close, body}.
export function sheet(title, build, { onClose } = {}) {
  const body = h('div', { class: 'sheet-body' });
  const d = h('dialog', { class: 'sheet' },
    h('div', { class: 'sheet-head' }, h('h2', null, title), h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: () => close() }, '✕')),
    body);
  document.body.append(d);
  const close = () => { d.close(); d.remove(); onClose && onClose(); };
  d.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  d.addEventListener('click', (e) => { if (e.target === d) close(); });
  build(body, close);
  d.showModal();
  return { close, body };
}

export function confirmSheet(title, text, okLabel = 'OK', danger = false) {
  return new Promise((resolve) => {
    let answered = false;
    sheet(title, (b, close) => {
      b.append(h('p', null, text), h('div', { class: 'row gap' },
        h('button', { class: 'btn', onclick: () => { answered = true; close(); resolve(false); } }, 'Cancel'),
        h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, onclick: () => { answered = true; close(); resolve(true); } }, okLabel)));
    }, { onClose: () => { if (!answered) resolve(false); } });
  });
}

export const num = (v) => (v === '' || v == null || isNaN(+v) ? null : +v);
export const fmtDuration = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export const dateLabel = (iso) => new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export function download(name, text, type = 'application/json') {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove();
}

export function pickFile(accept) {
  return new Promise((resolve) => {
    const i = h('input', { type: 'file', accept, onchange: async () => resolve(i.files[0] ? await i.files[0].text() : null) });
    i.click();
  });
}
