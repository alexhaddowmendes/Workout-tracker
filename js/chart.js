// Single-series SVG line chart with a hover/tap crosshair and tooltip.
// The chart title names the series, so there is no legend.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

function niceTicks(min, max, count = 4) {
  if (min === max) { min -= 1; max += 1; }
  const span = max - min, step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0);
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}

const fmtDate = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

// points: [{date: ISO, v: number, note?: string}], sorted oldest first
export function lineChart(container, points, { unit = 'kg', height = 200 } = {}) {
  container.innerHTML = '';
  if (points.length < 2) {
    container.innerHTML = `<p class="muted small">Not enough data yet (${points.length} point${points.length === 1 ? '' : 's'}).</p>`;
    return;
  }
  const W = Math.max(280, container.clientWidth || 320), H = height;
  const m = { l: 40, r: 12, t: 12, b: 26 };
  const xs = points.map((p) => new Date(p.date).getTime());
  const ys = points.map((p) => p.v);
  const ticks = niceTicks(Math.min(...ys), Math.max(...ys));
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const X = (t) => m.l + ((t - x0) / (x1 - x0 || 1)) * (W - m.l - m.r);
  const Y = (v) => H - m.b - ((v - y0) / (y1 - y0 || 1)) * (H - m.t - m.b);

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', height: H, role: 'img', class: 'chart' });
  svg.setAttribute('aria-label', `Line chart, ${points.length} points, from ${ys[0]} to ${ys[ys.length - 1]} ${unit}`);
  for (const t of ticks) {
    svg.append(el('line', { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t), class: 'grid' }));
    const lab = el('text', { x: m.l - 6, y: Y(t) + 4, 'text-anchor': 'end', class: 'axis' }); lab.textContent = t; svg.append(lab);
  }
  // Three date labels: first, middle, last.
  [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])].forEach((i) => {
    const lab = el('text', { x: X(xs[i]), y: H - 8, 'text-anchor': i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle', class: 'axis' });
    lab.textContent = fmtDate(points[i].date); svg.append(lab);
  });
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(xs[i]).toFixed(1)},${Y(p.v).toFixed(1)}`).join('');
  svg.append(el('path', { d, class: 'series-line' }));
  const last = points[points.length - 1];
  svg.append(el('circle', { cx: X(xs[xs.length - 1]), cy: Y(last.v), r: 4, class: 'series-dot' }));
  const endLab = el('text', { x: X(xs[xs.length - 1]) - 6, y: Y(last.v) < m.t + 16 ? Y(last.v) + 18 : Y(last.v) - 8, 'text-anchor': 'end', class: 'value' });
  endLab.textContent = `${last.v} ${unit}`; svg.append(endLab);

  const cross = el('line', { y1: m.t, y2: H - m.b, class: 'crosshair', visibility: 'hidden' });
  const dot = el('circle', { r: 5, class: 'series-dot hover', visibility: 'hidden' });
  svg.append(cross, dot);
  const hit = el('rect', { x: m.l, y: 0, width: W - m.l - m.r, height: H, fill: 'transparent' });
  svg.append(hit);

  const tip = document.createElement('div');
  tip.className = 'tooltip'; tip.hidden = true;
  container.style.position = 'relative';
  container.append(svg, tip);

  const show = (clientX) => {
    const r = svg.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * W;
    let best = 0;
    xs.forEach((t, i) => { if (Math.abs(X(t) - px) < Math.abs(X(xs[best]) - px)) best = i; });
    const p = points[best], cx = X(xs[best]), cy = Y(p.v);
    cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', cx); dot.setAttribute('cy', cy); dot.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.innerHTML = `<strong>${p.v} ${unit}</strong><br>${fmtDate(p.date)}${p.note ? ` · ${p.note}` : ''}`;
    const left = (cx / W) * r.width;
    tip.style.left = `${Math.min(Math.max(left - 60, 0), r.width - 130)}px`;
    tip.style.top = `${Math.max((cy / H) * r.height - 56, 0)}px`;
  };
  const hide = () => { cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  hit.addEventListener('pointermove', (e) => show(e.clientX));
  hit.addEventListener('pointerdown', (e) => show(e.clientX));
  hit.addEventListener('pointerleave', hide);
}
