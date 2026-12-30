// Eigene, schlanke SVG-Diagramme. Jedes zeichnet sich in der wahren Breite
// seines Behälters und bekommt eine Ablesehilfe für Maus, Finger und Tastatur.
import { h, s } from './dom.js';
import { isNum } from './metrics.js';
import { dShort, dMonthShort, num, diffDays, dayRange, addDays, weekStart } from './format.js';

const tip = h('div', { class: 'tip', role: 'status', hidden: true });
export const mountTip = () => document.body.append(tip);
export const hideTip = () => { tip.hidden = true; };
export function showTip(x, y, title, rows) {
  tip.replaceChildren(h('p', null, title), ...rows.map((r) => h('div', null, r.color ? h('span', { class: 'key line', style: { background: r.color } }) : h('span'), h('b', null, r.value), h('span', null, r.name))));
  tip.hidden = false;
  const b = tip.getBoundingClientRect(), left = x + 16 + b.width > innerWidth - 8 ? x - b.width - 16 : x + 16;
  tip.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, Math.min(y - b.height / 2, innerHeight - b.height - 8))}px)`;
}

const resize = new ResizeObserver((entries) => { for (const e of entries) e.target.draw?.(); });
export function responsive(height, label, draw) {
  const box = h('div', { class: 'chart', style: { height: `${height}px` } });
  let last = 0;
  box.draw = () => {
    const w = Math.floor(box.clientWidth);
    if (!w || w === last) return;
    last = w;
    const svg = s('svg', { width: w, height, role: 'img', 'aria-label': label });
    draw(svg, w, box);
    box.replaceChildren(svg);
  };
  resize.observe(box);
  return box;
}

export function ticks(lo, hi, n = 4) {
  const raw = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((m) => m * p).find((x) => x >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(Number(v.toFixed(6)));
  return out;
}
export const pathOf = (pts) => {
  let d = '', pen = false;
  for (const p of pts) { if (!p) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`; pen = true; }
  return d;
};
function timeTicks(dates, w) {
  const n = dates.length, max = Math.max(2, Math.floor(w / 74));
  if (n > 75) {
    const firsts = dates.map((d, i) => [d, i]).filter(([d]) => d.endsWith('-01'));
    const k = Math.ceil(firsts.length / max);
    return firsts.filter((_, i) => i % k === 0).map(([d, i]) => [i, dMonthShort(d)]);
  }
  const k = Math.max(1, Math.ceil(n / max));
  return dates.map((d, i) => [i, dShort(d)]).filter(([i]) => (n - 1 - i) % k === 0);
}

/** Ablesen per Zeiger oder Pfeiltasten */
export function reader(svg, { n, xAt, left, right, top, bottom, onPick, onLeave }) {
  let at = n - 1;
  const pick = (i, cx, cy) => { at = Math.max(0, Math.min(n - 1, i)); onPick(at, cx, cy); };
  const near = (e) => { const r = svg.getBoundingClientRect(), x = e.clientX - r.left; let b = 0, bd = Infinity; for (let i = 0; i < n; i++) { const d = Math.abs(xAt(i) - x); if (d < bd) { bd = d; b = i; } } return b; };
  const hit = s('rect', { x: left, y: top, width: Math.max(0, right - left), height: bottom - top, fill: 'transparent', tabindex: '0', class: 'hit', 'aria-label': 'Werte mit den Pfeiltasten ablesen' });
  hit.addEventListener('pointermove', (e) => pick(near(e), e.clientX, e.clientY));
  hit.addEventListener('pointerdown', (e) => pick(near(e), e.clientX, e.clientY));
  hit.addEventListener('pointerleave', onLeave);
  hit.addEventListener('blur', onLeave);
  const byKey = (i) => { const r = svg.getBoundingClientRect(); pick(i, r.left + xAt(Math.max(0, Math.min(n - 1, i))), r.top + (top + bottom) / 2); };
  hit.addEventListener('focus', () => { if (hit.matches(':focus-visible')) byKey(at); });
  hit.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); byKey(at + d); } if (e.key === 'Escape') onLeave(); });
  svg.append(hit);
}

/**
 * Zeitreihen in einer oder mehreren übereinanderliegenden Flächen mit gemeinsamer Ablesehilfe.
 * panels: [{ height, series: [{ name, color, values, fmt, area, dots, thin }], band, refs, min, max, zero, fmt }]
 */
export function timeChart({ dates, panels, label, futureFrom = null, title = dShort }) {
  const PAD = 22, AX = 24, total = panels.reduce((a, p) => a + p.height, 0) + (panels.length - 1) * PAD + AX + 8;
  return responsive(total, label, (svg, w) => {
    const left = 38, right = w - 12, n = dates.length, xAt = (i) => (n < 2 ? (left + right) / 2 : left + (i / (n - 1)) * (right - left));
    let y0 = 8; const marks = [];
    for (const p of panels) {
      const top = y0, bottom = y0 + p.height; y0 = bottom + PAD;
      const all = [...p.series.flatMap((x) => x.values), ...(p.refs || []).map((r) => r.value), ...(p.band ? p.band.flatMap((b) => (b ? [b.lo, b.hi] : [])) : [])].filter(isNum);
      let lo = p.min ?? Math.min(...all), hi = p.max ?? Math.max(...all);
      if (!all.length) { lo = 0; hi = 1; }
      if (lo === hi) { lo -= 1; hi += 1; }
      const pad = (hi - lo) * 0.08; if (p.min === undefined) lo -= pad; if (p.max === undefined) hi += pad;
      const y = (v) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
      for (const t of ticks(lo, hi, p.height > 110 ? 4 : 2)) svg.append(s('line', { x1: left, x2: right, y1: y(t), y2: y(t), class: t === 0 && p.zero ? 'axis' : 'raster' }), s('text', { x: left - 8, y: y(t) + 4, class: 'tick', 'text-anchor': 'end' }, (p.fmt || num)(t)));
      if (p.band) {
        const idx = p.band.map((b, i) => (b ? i : -1)).filter((i) => i >= 0);
        if (idx.length > 1) svg.append(s('path', { d: `${pathOf(idx.map((i) => [xAt(i), y(p.band[i].hi)]))}L${idx.toReversed().map((i) => `${xAt(i).toFixed(1)} ${y(p.band[i].lo).toFixed(1)}`).join('L')}Z`, class: 'band' }));
      }
      for (const r of p.refs || []) svg.append(s('line', { x1: left, x2: right, y1: y(r.value), y2: y(r.value), class: 'ref' }), s('text', { x: right, y: y(r.value) - 5, class: 'tick', 'text-anchor': 'end' }, r.name));
      for (const x of p.series) {
        const pts = x.values.map((v, i) => (isNum(v) ? [xAt(i), y(v)] : null));
        if (x.dots) { pts.forEach((q) => q && svg.append(s('circle', { cx: q[0], cy: q[1], r: n > 100 ? 1.5 : 2.5, fill: x.color, opacity: 0.55 }))); continue; }
        const cut = futureFrom === null ? n : futureFrom, joined = x.dense ? pts : pts.filter(Boolean);
        const past = x.dense ? joined.slice(0, cut) : joined;
        if (x.area && past.length > 1) { const v = past.filter(Boolean), b = y(Math.max(lo, Math.min(hi, 0))); if (v.length > 1) svg.append(s('path', { d: `${pathOf(v)}L${v.at(-1)[0]} ${b}L${v[0][0]} ${b}Z`, fill: x.color, opacity: 0.13 })); }
        svg.append(s('path', { d: pathOf(past), class: 'line', stroke: x.color }));
        if (cut < n && x.dense) svg.append(s('path', { d: pathOf(joined.slice(cut - 1)), class: 'line future', stroke: x.color }));
        const end = past.findLast(Boolean); if (end && x.end !== false) svg.append(s('circle', { cx: end[0], cy: end[1], r: 4, fill: x.color, class: 'ring' }));
      }
      marks.push({ p, y });
    }
    const bottom = y0 - PAD;
    for (const [i, t] of timeTicks(dates, right - left)) { const x = xAt(i); svg.append(s('text', { x, y: bottom + 18, class: 'tick', 'text-anchor': x < left + 20 ? 'start' : x > right - 20 ? 'end' : 'middle' }, t)); }
    if (futureFrom) { const x = xAt(futureFrom - 1); svg.append(s('line', { x1: x, x2: x, y1: 8, y2: bottom, class: 'axis' }), s('text', { x: x + 6, y: 16, class: 'tick' }, 'Heute')); }
    const cross = s('g', { class: 'cross' }); svg.append(cross);
    reader(svg, { n, xAt, left, right, top: 0, bottom,
      onPick: (i, cx, cy) => {
        cross.replaceChildren(s('line', { x1: xAt(i), x2: xAt(i), y1: 8, y2: bottom }), ...marks.flatMap(({ p, y }) => p.series.filter((q) => isNum(q.values[i])).map((q) => s('circle', { cx: xAt(i), cy: y(q.values[i]), r: 4, fill: q.color, class: 'ring' }))));
        const rows = marks.flatMap(({ p }) => [...p.series.map((q) => ({ name: q.name, color: q.color, value: isNum(q.values[i]) ? (q.fmt || p.fmt || num)(q.values[i]) : 'keine Daten' })), ...(p.band?.[i] ? [{ name: 'dein Normalbereich', value: `${num(p.band[i].lo)} bis ${num(p.band[i].hi)}` }] : [])]);
        showTip(cx, cy, title(dates[i]), rows);
      },
      onLeave: () => { cross.replaceChildren(); hideTip(); } });
  });
}

/** Säulen, gestapelt oder als Spanne (lo/hi). columns: [{ title, tick, parts: [{ name, color, value }], lo, hi, soft }] */
export function columnChart({ columns, height = 170, label, fmt = (v) => num(v), ref = null, range = null, color, min = 0 }) {
  return responsive(height + 34, label, (svg, w) => {
    const left = 38, right = w - 6, top = 10, bottom = top + height, n = columns.length, slot = (right - left) / n, bw = Math.max(2, Math.min(24, slot - Math.max(2, slot * 0.28)));
    const sums = columns.map((c) => (range ? c.hi : c.parts.reduce((a, p) => a + (p.value || 0), 0)));
    const hi = range ? range[1] : Math.max(1e-9, ...sums.filter(isNum), ref?.value || 0) * 1.06, lo = range ? range[0] : min;
    const y = (v) => bottom - ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * height, xAt = (i) => left + slot * (i + 0.5);
    for (const t of ticks(lo, hi)) svg.append(s('line', { x1: left, x2: right, y1: y(t), y2: y(t), class: 'raster' }), s('text', { x: left - 8, y: y(t) + 4, class: 'tick', 'text-anchor': 'end' }, fmt(t, true)));
    const bars = columns.map((c, i) => {
      const g = s('g', { opacity: c.soft ? 0.5 : 1 }), x = xAt(i) - bw / 2;
      if (range) { if (isNum(c.lo) && isNum(c.hi)) g.append(s('rect', { x, width: bw, y: y(c.hi), height: Math.max(2, y(c.lo) - y(c.hi)), rx: Math.min(4, bw / 2), fill: color })); } else {
        let base = 0; const parts = c.parts.filter((p) => p.value > 0);
        parts.forEach((p, k) => {
          const y1 = y(base + p.value), y2 = y(base) - (k ? 2 : 0), hh = Math.max(1, y2 - y1), r = k === parts.length - 1 ? Math.min(4, bw / 2, hh) : 0;
          g.append(s('path', { d: `M${x} ${y1 + hh}V${y1 + r}Q${x} ${y1} ${x + r} ${y1}H${x + bw - r}Q${x + bw} ${y1} ${x + bw} ${y1 + r}V${y1 + hh}Z`, fill: p.color })); base += p.value;
        });
      }
      svg.append(g); return g;
    });
    if (ref) svg.append(s('line', { x1: left, x2: right, y1: y(ref.value), y2: y(ref.value), class: 'ref' }), s('text', { x: right, y: y(ref.value) - 5, class: 'tick', 'text-anchor': 'end' }, `${ref.name} ${fmt(ref.value)}`));
    const k = Math.max(1, Math.ceil(n / Math.max(1, Math.floor((right - left) / 58))));
    columns.forEach((c, i) => { if ((n - 1 - i) % k === 0) svg.append(s('text', { x: xAt(i), y: bottom + 18, class: 'tick', 'text-anchor': i === n - 1 && slot < 50 ? 'end' : 'middle', dx: i === n - 1 && slot < 50 ? slot / 2 : 0 }, c.tick)); });
    reader(svg, { n, xAt, left, right, top, bottom,
      onPick: (i, cx, cy) => {
        bars.forEach((b, j) => b.classList.toggle('dim', j !== i)); const c = columns[i];
        const rows = range ? [{ value: isNum(c.hi) ? `${fmt(c.lo)} bis ${fmt(c.hi)}` : 'keine Daten', name: 'Tiefst- bis Höchstwert' }] : [...(c.parts.length !== 1 ? [{ value: fmt(sums[i]), name: 'gesamt' }] : []), ...c.parts.filter((p) => p.value > 0).map((p) => ({ value: fmt(p.value), name: p.name, color: p.color }))];
        showTip(cx, cy, c.title, rows);
      },
      onLeave: () => { bars.forEach((b) => b.classList.remove('dim')); hideTip(); } });
  });
}

export function donut({ parts, size = 150, center, sub, label }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1, r = size / 2 - 11, C = 2 * Math.PI * r;
  const svg = s('svg', { viewBox: `0 0 ${size} ${size}`, width: size, height: size, class: 'donut', role: 'img', 'aria-label': label });
  let at = 0;
  for (const p of parts) {
    const len = (p.value / total) * C, seg = s('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: p.color, 'stroke-width': 15, 'stroke-dasharray': `${Math.max(1, len - (parts.length > 1 ? 2.5 : 0))} ${C}`, 'stroke-dashoffset': -at, transform: `rotate(-90 ${size / 2} ${size / 2})` });
    seg.addEventListener('pointermove', (e) => showTip(e.clientX, e.clientY, p.name, [{ value: p.text, name: `${num((p.value / total) * 100)} %`, color: p.color }]));
    seg.addEventListener('pointerleave', hideTip); svg.append(seg); at += len;
  }
  svg.append(s('text', { x: size / 2, y: size / 2 + 3, class: 'donut-big', 'text-anchor': 'middle' }, center), s('text', { x: size / 2, y: size / 2 + 21, class: 'tick', 'text-anchor': 'middle' }, sub));
  return svg;
}

export function spark(values, color) {
  const v = values.map((x, i) => [i, x]).filter((p) => isNum(p[1])); if (v.length < 2) return null;
  const lo = Math.min(...v.map((p) => p[1])), hi = Math.max(...v.map((p) => p[1])), W = 120, H = 34;
  const pts = v.map(([i, x]) => [4 + (i / (values.length - 1)) * (W - 8), H - 5 - ((x - lo) / (hi - lo || 1)) * (H - 10)]);
  return s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'spark', 'aria-hidden': 'true' }, s('path', { d: pathOf(pts), class: 'line', stroke: color }), s('circle', { cx: pts.at(-1)[0], cy: pts.at(-1)[1], r: 3, fill: color }));
}

const HEAT = ['rgba(255,255,255,.06)', '#0f4a96', '#2370cd', '#6aabf1', '#cce3fd'];
/** Ein Jahr als Kacheln, eine Spalte je Woche */
export function yearHeat({ end, values, label, onPick }) {
  const from = weekStart(addDays(end, -364)), days = dayRange(from, end), max = [0, 40, 80, 120], cell = 15, weeks = Math.ceil(days.length / 7);
  const lvl = (v) => (v > 0 ? max.filter((m) => v > m).length : 0);
  const svg = s('svg', { width: weeks * cell + 30, height: 7 * cell + 20, role: 'group', 'aria-label': label });
  ['Mo', 'Mi', 'Fr', 'So'].forEach((t, i) => svg.append(s('text', { x: 0, y: 28 + i * 2 * cell, class: 'tick' }, t)));
  let col = -9;
  days.forEach((d) => {
    const n = diffDays(from, d), c = Math.floor(n / 7), v = values.get(d) || 0;
    if (d.endsWith('-01') && c - col > 2) { svg.append(s('text', { x: 28 + c * cell, y: 10, class: 'tick' }, dMonthShort(d))); col = c; }
    const r = s('rect', { x: 28 + c * cell, y: 16 + (n % 7) * cell, width: cell - 2, height: cell - 2, rx: 3, fill: HEAT[lvl(v)], class: 'cell' });
    r.addEventListener('pointermove', (e) => showTip(e.clientX, e.clientY, dShort(d), [{ value: num(v), name: 'Belastung' }]));
    r.addEventListener('pointerleave', hideTip); r.addEventListener('click', () => onPick(d)); svg.append(r);
  });
  const key = h('p', { class: 'heat-key' }, 'weniger', HEAT.map((c) => h('span', { style: { background: c } })), 'mehr Belastung');
  const wrap = h('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': label }, svg);
  requestAnimationFrame(() => { wrap.scrollLeft = 9999; });
  return h('div', null, wrap, key);
}
