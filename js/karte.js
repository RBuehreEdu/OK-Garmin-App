// Malt die Landschaft eines Golfplatzes auf eine Zeichenfläche: Mähstreifen,
// Bäume, Schatten, Wasser. Licht kommt von links oben. Alle Maße in Metern,
// damit der ganze Platz und eine einzelne Bahn gleich aussehen.
import { inside } from './golf.js';

const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const leaf = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

/** Nahtlos kachelbares Rauschen in Hell und Dunkel */
let grain;
function noise() {
  if (grain) return grain;
  const N = 256, r = rng(7), sum = new Float32Array(N * N);
  for (const [cells, amp] of [[4, 0.5], [16, 0.3], [64, 0.35], [256, 0.5]]) {
    const g = Array.from({ length: cells * cells }, r), step = N / cells;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const gx = Math.floor(x / step), gy = Math.floor(y / step); let fx = x / step - gx, fy = y / step - gy;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const at = (i, j) => g[((gy + j) % cells) * cells + ((gx + i) % cells)];
      sum[y * N + x] += amp * ((at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy - 0.5);
    }
  }
  const [c, x] = leaf(N), img = x.createImageData(N, N);
  sum.forEach((v, i) => { const l = v > 0; img.data.set(l ? [214, 226, 140] : [4, 22, 14], i * 4); img.data[i * 4 + 3] = Math.min(255, Math.abs(v) * (l ? 150 : 330)); });
  x.putImageData(img, 0, 0); return (grain = c);
}

/** Baumkronen als kleine Vorlagen, einmal gemalt und dann gestempelt */
let crowns;
function trees() {
  if (crowns) return crowns;
  const r = rng(21), S = 96;
  return (crowns = [[104, 38, 25], [96, 40, 28], [118, 34, 22], [84, 38, 29], [132, 30, 20], [150, 28, 18]].map(([hue, sat, lig], n) => {
    const [c, x] = leaf(S), pine = n > 3, m = S / 2;
    const puff = (px, py, rad, l) => { const g = x.createRadialGradient(px - rad * 0.35, py - rad * 0.4, rad * 0.1, px, py, rad); g.addColorStop(0, `hsl(${hue - 14} ${sat + 8}% ${l + 13}%)`); g.addColorStop(0.55, `hsl(${hue} ${sat}% ${l}%)`); g.addColorStop(1, `hsl(${hue + 18} ${sat}% ${l * 0.42}%)`); x.fillStyle = g; x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill(); };
    if (pine) for (let i = 0; i < 4; i++) {
      const R = m * (0.92 - i * 0.22); x.beginPath();
      for (let k = 0; k < 22; k++) { const a = (k / 22) * 2 * Math.PI + i, q = R * (k % 2 ? 0.74 : 1); x.lineTo(m + Math.cos(a) * q - i * 1.6, m + Math.sin(a) * q - i * 2); }
      x.closePath(); const g = x.createLinearGradient(m - R, m - R, m + R, m + R); g.addColorStop(0, `hsl(${hue - 10} ${sat}% ${lig + 6 + i * 4}%)`); g.addColorStop(1, `hsl(${hue + 14} ${sat}% ${lig * 0.45 + i * 2}%)`); x.fillStyle = g; x.fill();
    } else {
      puff(m, m, m * 0.72, lig * 0.75);
      for (let i = 0; i < 13; i++) { const a = r() * 7, q = m * 0.56 * Math.sqrt(r()); puff(m + Math.cos(a) * q, m + Math.sin(a) * q, m * (0.24 + r() * 0.16), lig - 3 + r() * 7 - ((Math.cos(a) + Math.sin(a)) * q) / m * 9); }
    }
    return c;
  }));
}

/** Weiche Kurve durch dieselben Punkte wie der eckige Umriss, als SVG-Pfad */
export function smoothPath(l, closed = true, t = 0.17) {
  const n = l.length, at = (i) => (closed ? l[(i + n) % n] : l[Math.max(0, Math.min(n - 1, i))]), f = (v) => v.toFixed(2);
  let d = `M${f(l[0][0])} ${f(l[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) { const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; d += `C${[b[0] + (c[0] - a[0]) * t, b[1] + (c[1] - a[1]) * t, c[0] - (e[0] - b[0]) * t, c[1] - (e[1] - b[1]) * t, c[0], c[1]].map(f).join(' ')}`; }
  return closed ? `${d}Z` : d;
}

/** Der ganze Platz wird je Besuch nur einmal gemalt, Ausschnitte bei Bedarf. */
const painted = new WeakMap();
export function courseCanvas(course, P, w, h, unit, opts = {}) {
  if (opts.hole) return paintCourse(course, P, w, h, unit, opts);
  const c = painted.get(course);
  if (!c) { const n = paintCourse(course, P, w, h, unit); painted.set(course, n); return n; }
  if (!c.isConnected) return c;
  const [copy, x] = leaf(c.width, c.height); x.drawImage(c, 0, 0); copy.setAttribute('aria-hidden', 'true'); return copy;
}

/** @param P Punkt des Plans → Zeichenfläche (Einheiten), unit = Einheiten je Meter */
function paintCourse(course, P, w, h, unit, { hole } = {}) {
  const dpr = 2, [canvas, x] = leaf(Math.round(w * dpr), Math.round(h * dpr)), u = unit, r = rng(course.holes.length * 97 + (hole?.ref || 0));
  x.scale(dpr, dpr); x.lineJoin = x.lineCap = 'round';
  const blur = (color, m, dx = 0, dy = 0) => { x.shadowColor = color; x.shadowBlur = m * u * dpr; x.shadowOffsetX = dx * u * dpr; x.shadowOffsetY = dy * u * dpr; };
  const flat = () => { x.shadowColor = 'transparent'; };
  const seen = (pts, m = 30) => { const e = m * u; let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [X, Y] of pts) { a = Math.min(a, X); c = Math.max(c, X); b = Math.min(b, Y); d = Math.max(d, Y); } return c > -e && a < w + e && d > -e && b < h + e; };
  const lay = (k, m) => (course[k] || []).map((l) => l.map(P)).filter((l) => seen(l, m));
  const curve = (...a) => new Path2D(smoothPath(...a));
  const poly = (l) => { const p = new Path2D(); l.forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q))); p.closePath(); return p; };
  const clipped = (p, fn) => { x.save(); x.clip(p); fn(); x.restore(); };
  const stroke = (p, color, m, min = 0) => { x.strokeStyle = color; x.lineWidth = Math.max(min, m * u); x.stroke(p); };
  const fill = (p, color) => { x.fillStyle = color; x.fill(p); };
  const texture = (m, alpha) => { const pat = x.createPattern(noise(), 'repeat'), s = (m * u) / 256; pat.setTransform(new DOMMatrix([s, 0, 0, s, 0, 0])); x.save(); x.globalAlpha = alpha; x.fillStyle = pat; x.fillRect(0, 0, w, h); x.restore(); };
  // Schatten, der von der Kante nach innen fällt: für Bunker und Wasser
  const sink = (p, color, m, off) => clipped(p, () => { const out = new Path2D(); out.rect(-w, -h, 3 * w, 3 * h); out.addPath(p); blur(color, m, off, off); x.fillStyle = '#000'; x.fill(out, 'evenodd'); flat(); });
  const box = (l) => { const X = l.map((p) => p[0]), Y = l.map((p) => p[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; };
  const middle = (l) => { const [a, b, c, d] = box(l); return [(a + c) / 2, (b + d) / 2]; };
  const stripes = (l, angle, width, light, dark) => { const [a, b, c, d] = box(l), [mx, my] = middle(l), R = Math.hypot(c - a, d - b) / 2 + width * u; x.save(); x.translate(mx, my); x.rotate(angle); const s = Math.max(2.5, width * u); for (let i = -Math.ceil(R / s); i * s < R; i++) { x.fillStyle = i % 2 ? light : dark; x.fillRect(-R, i * s, 2 * R, s + 0.3); } x.restore(); };
  const lines = course.holes.map((q) => q.line.map(P));
  const heading = ([mx, my]) => { let best = 0, d = 1e9; for (const l of lines) for (let i = 1; i < l.length; i++) { const q = Math.hypot((l[i][0] + l[i - 1][0]) / 2 - mx, (l[i][1] + l[i - 1][1]) / 2 - my); if (q < d) { d = q; best = Math.atan2(l[i][1] - l[i - 1][1], l[i][0] - l[i - 1][0]); } } return best; };

  // Boden
  x.fillStyle = '#35592c'; x.fillRect(0, 0, w, h);
  texture(700, 0.75); texture(150, 0.55);
  for (const l of lay('rough')) { const p = curve(l); blur('rgba(120,150,62,.5)', 5); fill(p, 'rgba(104,132,58,.42)'); flat(); }
  for (const l of [...lay('woods'), ...lay('scrub')]) { blur('rgba(8,26,14,.8)', 8); fill(poly(l), 'rgba(16,40,20,.86)'); flat(); }

  // Wege
  const paths = lay('paths').map((l) => curve(l, false, 0.12));
  for (const p of paths) stroke(p, 'rgba(16,30,14,.4)', 4.2, 1.6);
  for (const p of paths) stroke(p, '#a99e80', 2.4, 0.9);

  // Fairways mit Vorgrün und Mähstreifen
  const ways = lay('fairways').map((l) => [l, curve(l)]);
  for (const [, p] of ways) { blur('rgba(132,172,74,.55)', 7); stroke(p, '#55823a', 7); flat(); }
  for (const [l, p] of ways) { fill(p, '#64a044'); clipped(p, () => stripes(l, heading(middle(l)) + 0.85, 8, 'rgba(158,208,98,.34)', 'rgba(28,92,38,.34)')); stroke(p, 'rgba(178,220,120,.4)', 0.8, 0.5); }

  // Wasser
  const deep = (p, l) => { const [a, b, c, d] = box(l), g = x.createLinearGradient(a, b, c, d); g.addColorStop(0, '#0e3f59'); g.addColorStop(0.55, '#1d6c8b'); g.addColorStop(1, '#4aa0b4'); blur('rgba(10,24,12,.6)', 3); stroke(p, '#5d6a3a', 4, 1.5); flat(); fill(p, g);
    clipped(p, () => { x.globalAlpha = 0.28; x.fillStyle = '#d5f2f4'; for (let i = 0; i < 26; i++) { const X = a + r() * (c - a), Y = b + r() * (d - b), n = (3 + r() * 9) * u; x.beginPath(); x.ellipse(X, Y, n, Math.max(0.25, 0.35 * u), -0.12, 0, 7); x.fill(); } x.globalAlpha = 1; }); sink(p, 'rgba(2,16,26,.85)', 5, 2); };
  for (const l of lay('streams')) { const p = curve(l, false); stroke(p, 'rgba(30,48,22,.75)', 6, 2.2); stroke(p, '#2b7c97', 2.6, 1.2); stroke(p, 'rgba(160,220,228,.35)', 0.7, 0.35); }
  for (const l of [...lay('water'), ...lay('waterGuess')]) deep(curve(l), l);

  // Abschläge, Grüns, Bunker
  for (const l of lay('tees')) { const p = curve(l, true, 0.08); blur('rgba(6,24,10,.6)', 4, 1, 1.4); fill(p, '#6fae4c'); flat(); clipped(p, () => stripes(l, heading(middle(l)), 2.4, 'rgba(190,230,130,.3)', 'rgba(30,96,40,.22)')); stroke(p, 'rgba(206,238,150,.5)', 0.5, 0.4); }
  for (const l of lay('greens')) {
    const p = curve(l), [mx, my] = middle(l), [a, b, c, d] = box(l), R = Math.hypot(c - a, d - b) / 2;
    blur('rgba(6,28,12,.55)', 6, 0.8, 1.4); stroke(p, '#79b14b', 5); flat(); const g = x.createRadialGradient(mx - R * 0.3, my - R * 0.35, 0, mx, my, R); g.addColorStop(0, '#c9ec92'); g.addColorStop(0.6, '#a5d774'); g.addColorStop(1, '#82bf5c'); fill(p, g);
    clipped(p, () => stripes(l, heading([mx, my]) - 0.6, 2.2, 'rgba(255,255,220,.13)', 'rgba(40,120,50,.1)')); stroke(p, 'rgba(226,250,176,.55)', 0.5, 0.4);
  }
  for (const l of lay('bunkers')) {
    const p = curve(l), [a, b, c, d] = box(l), g = x.createLinearGradient(a, b, c, d); g.addColorStop(0, '#cdb27a'); g.addColorStop(0.5, '#ecd9a6'); g.addColorStop(1, '#fbf0cd');
    stroke(p, '#4a7434', 3, 1); fill(p, g); clipped(p, () => { x.globalAlpha = 0.35; x.fillStyle = '#8f7440'; for (let i = 0, n = u > 1.2 ? 90 : 0; i < n; i++) x.fillRect(a + r() * (c - a), b + r() * (d - b), 0.5, 0.5); x.globalAlpha = 1; });
    sink(p, 'rgba(74,48,14,.8)', 2.4, 1.1); stroke(p, 'rgba(40,66,26,.7)', 0.5, 0.4);
  }
  for (const l of lay('buildings')) { const p = poly(l); blur('rgba(0,0,0,.55)', 4, 3, 3); fill(p, '#a8583f'); flat(); sink(p, 'rgba(255,220,190,.35)', 2, 0.5); stroke(p, 'rgba(60,24,16,.7)', 0.5, 0.4); }

  // Bäume: einzeln verzeichnete, Hecken und dichter Bestand in Wald und Gebüsch
  const plants = [], frame = (X, Y, m = 12) => X > -m * u && Y > -m * u && X < w + m * u && Y < h + m * u;
  for (const t of course.trees || []) { const [X, Y] = P(t); if (frame(X, Y)) plants.push([X, Y, 7 + r() * 5]); }
  for (const l of lay('hedges')) for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], n = Math.hypot(b[0] - a[0], b[1] - a[1]) / u; for (let s = 0; s < n; s += 3) plants.push([a[0] + ((b[0] - a[0]) * s) / n + (r() - 0.5) * 2 * u, a[1] + ((b[1] - a[1]) * s) / n + (r() - 0.5) * 2 * u, 3.6 + r() * 3.2]); }
  const open = [...ways.map((q) => q[0]), ...lay('greens'), ...lay('tees'), ...lay('bunkers'), ...lay('water')];
  for (const [k, gap, big] of [['woods', 8, 9], ['scrub', 4.5, 4]]) for (const l of lay(k)) {
    const [a, b, c, d] = box(l), g = gap * u;
    for (let Y = Math.max(b, -g); Y < Math.min(d, h + g); Y += g) for (let X = Math.max(a, -g); X < Math.min(c, w + g); X += g) { const q = [X + (r() - 0.5) * g, Y + (r() - 0.5) * g]; if (inside(q, l) && !open.some((o) => inside(q, o))) plants.push([...q, big * (0.8 + r() * 0.6)]); }
  }
  plants.sort((a, b) => a[1] - b[1]);
  const stamp = trees(); x.fillStyle = 'rgba(4,18,10,.42)';
  for (const [X, Y, m] of plants) { x.beginPath(); x.ellipse(X + m * 0.36 * u, Y + m * 0.4 * u, m * 0.52 * u, m * 0.44 * u, 0.78, 0, 7); x.fill(); }
  for (const [X, Y, m] of plants) { const s = m * u * 1.12; x.drawImage(stamp[Math.floor(r() * stamp.length)], X - s / 2, Y - s / 2, s, s); }

  // Rund um den Platz wird es dunkel, damit die Bahnen im Mittelpunkt stehen.
  const out = new Path2D(); out.rect(-9, -9, w + 18, h + 18); for (const o of course.outlines) out.addPath(poly(o.map(P)));
  x.save(); blur('rgba(3,9,16,.9)', 14); x.fillStyle = 'rgba(7,14,24,.74)'; x.fill(out, 'evenodd'); x.restore();
  const v = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.56); v.addColorStop(0, 'rgba(4,10,18,0)'); v.addColorStop(1, 'rgba(4,10,18,.5)'); x.fillStyle = v; x.fillRect(0, 0, w, h);
  canvas.setAttribute('aria-hidden', 'true');
  return canvas;
}
