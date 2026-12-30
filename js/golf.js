// Golf: erkennt, ob eine Wanderung auf einem Platz lag, und ordnet die Spur
// den Bahnen zu. Koordinaten sind [Breite, Länge]. Reine Funktionen, ohne DOM.
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isPoint = (p) => Array.isArray(p) && isNum(p[0]) && isNum(p[1]) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180;
const line = (l, min) => (Array.isArray(l) && l.length >= min && l.every(isPoint) ? l.map((p) => [p[0], p[1]]) : null);
const areas = (list) => (Array.isArray(list) ? list.map((l) => line(l, 3)).filter(Boolean) : []);
export const LAYERS = ['fairways', 'greens', 'tees', 'bunkers', 'water', 'woods', 'paths', 'streams', 'waterGuess', 'rough', 'scrub', 'hedges', 'buildings'];
const OPEN = ['paths', 'streams', 'hedges'];
// Bilder liegen im privaten Daten-Repository, nur Pfade unterhalb von data/courses sind erlaubt.
const IMAGE = /^data\/courses\/(?:[\w-]+\/)*[\w-]+\.(webp|png|jpg)$/;

/** Spurpunkte: [Breite, Länge], dazu wenn vorhanden Sekunden seit Start und Schritte je Minute */
export function cleanTrack(t) {
  if (!Array.isArray(t)) return null;
  const pts = t.filter(isPoint).map((p) => [p[0], p[1], isNum(p[2]) ? p[2] : null, isNum(p[3]) ? p[3] : null]);
  return pts.length >= 20 ? pts : null;
}

/** Runde aus der eigenen Uhren-App: 18 Schlagzahlen (0 = nicht gespielt) und Orte einzelner Schläge */
export function cleanScore(s) {
  const card = s?.card;
  if (!Array.isArray(card) || card.length !== 18 || !card.every((n) => Number.isInteger(n) && n >= 0 && n <= 99) || !card.some(Boolean)) return null;
  const marks = (Array.isArray(s.marks) ? s.marks : []).filter((m) => isPoint(m) && Number.isInteger(m[3]) && m[3] >= 1 && m[3] <= 18 && Number.isInteger(m[4]) && m[4] >= 1 && m[4] <= card[m[3] - 1]);
  return { card, marks: marks.map((m) => ({ at: [m[0], m[1]], ref: m[3], n: m[4] })) };
}

export function cleanCourse(c) {
  if (!c || typeof c !== 'object') return null;
  const outlines = areas(c.outlines);
  if (!outlines.length) return null;
  const holes = (Array.isArray(c.holes) ? c.holes : [])
    .map((h) => ({ ref: Number(h?.ref), par: isNum(h?.par) ? h.par : null, hcp: isNum(h?.hcp) ? h.hcp : null, lengthM: isNum(h?.lengthM) ? h.lengthM : null, image: IMAGE.test(h?.image) ? h.image : null, line: line(h?.line, 2) }))
    .filter((h) => Number.isInteger(h.ref) && h.ref > 0 && h.line).sort((a, b) => a.ref - b.ref);
  const o = { id: String(c.id ?? c.name ?? 'platz'), name: String(c.name || 'Golfplatz'), outlines, holes, source: String(c.source || ''), note: typeof c.note === 'string' ? c.note.slice(0, 300) : '', website: typeof c.website === 'string' && /^https?:\/\/[^\s"<>]+$/.test(c.website) ? c.website : null, trees: (Array.isArray(c.trees) ? c.trees : []).filter(isPoint).map((p) => [p[0], p[1]]) };
  for (const k of LAYERS) o[k] = OPEN.includes(k) ? (Array.isArray(c[k]) ? c[k].map((l) => line(l, 2)).filter(Boolean) : []) : areas(c[k]);
  return o;
}

export function inside([y, x], ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i], [yj, xj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

export const shareOn = (track, course) =>
  track.filter((p) => course.outlines.some((r) => inside(p, r))).length / track.length;

const surface = (c) => c.outlines.reduce((n, r) => { const p = r.map(projector(r[0])); return n + Math.abs(p.reduce((m, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return m + x * b - a * y; }, 0)) / 2; }, 0);
/** Platz, auf dem mindestens 60 % der Spur liegen. So zählt ein Spaziergang am Rand nicht als Runde.
    Ein Kurzplatz innerhalb einer großen Anlage gewinnt, wenn fast die ganze Spur auf ihm liegt. */
export function courseFor(track, courses) {
  const on = courses.map((c) => [shareOn(track, c), c]).filter(([s]) => s >= 0.6), inner = on.filter(([s]) => s >= 0.85);
  if (inner.length) return inner.sort((a, b) => surface(a[1]) - surface(b[1]))[0][1];
  return on.sort((a, b) => b[0] - a[0])[0]?.[1] ?? null;
}

/** Ebene Meter-Koordinaten rund um einen Bezugspunkt, Norden oben */
export function projector([lat0, lon0]) {
  const k = 111320, c = Math.cos((lat0 * Math.PI) / 180);
  return (p) => [(p[1] - lon0) * k * c, (lat0 - p[0]) * k];
}
export const lengthOf = (pts, proj) => {
  let s = 0;
  for (let i = 1; i < pts.length; i++) { const a = proj(pts[i - 1]), b = proj(pts[i]); s += Math.hypot(a[0] - b[0], a[1] - b[1]); }
  return s;
};
export function distToLine(p, l) {
  let best = Infinity;
  for (let i = 1; i < l.length; i++) {
    const [ax, ay] = l[i - 1], dx = l[i][0] - ax, dy = l[i][1] - ay, n = dx * dx + dy * dy;
    const t = n ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / n)) : 0;
    best = Math.min(best, Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy));
  }
  return best;
}
