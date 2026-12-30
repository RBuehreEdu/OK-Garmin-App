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

/** Spurpunkte: [Breite, Länge] oder [Breite, Länge, Sekunden seit Start] */
export function cleanTrack(t) {
  if (!Array.isArray(t)) return null;
  const pts = t.filter(isPoint).map((p) => [p[0], p[1], isNum(p[2]) ? p[2] : null]);
  return pts.length >= 20 ? pts : null;
}

export function cleanCourse(c) {
  if (!c || typeof c !== 'object') return null;
  const outlines = areas(c.outlines);
  if (!outlines.length) return null;
  const holes = (Array.isArray(c.holes) ? c.holes : [])
    .map((h) => ({ ref: Number(h?.ref), par: isNum(h?.par) ? h.par : null, hcp: isNum(h?.hcp) ? h.hcp : null, lengthM: isNum(h?.lengthM) ? h.lengthM : null, image: IMAGE.test(h?.image) ? h.image : null, line: line(h?.line, 2) }))
    .filter((h) => Number.isInteger(h.ref) && h.ref > 0 && h.line).sort((a, b) => a.ref - b.ref);
  const o = { id: String(c.id ?? c.name ?? 'platz'), name: String(c.name || 'Golfplatz'), outlines, holes, source: String(c.source || ''), trees: (Array.isArray(c.trees) ? c.trees : []).filter(isPoint).map((p) => [p[0], p[1]]) };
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

/** Platz, auf dem mindestens 60 % der Spur liegen. So zählt ein Spaziergang am Rand nicht als Runde. */
export function courseFor(track, courses) {
  let best = null, share = 0.6;
  for (const c of courses) { const s = shareOn(track, c); if (s >= share) { best = c; share = s; } }
  return best;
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
function distToLine(p, l) {
  let best = Infinity;
  for (let i = 1; i < l.length; i++) {
    const [ax, ay] = l[i - 1], dx = l[i][0] - ax, dy = l[i][1] - ay, n = dx * dx + dy * dy;
    const t = n ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / n)) : 0;
    best = Math.min(best, Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy));
  }
  return best;
}

/**
 * Welche Bahnen wurden gelaufen und wie lange? Jeder Punkt zählt zur nächsten
 * Bahn im Umkreis von 45 m. Eine Bahn gilt als gespielt, wenn die Spur an
 * Abschlag und Grün vorbeikommt.
 */
export function roundStats(track, course) {
  const proj = projector(course.outlines[0][0]);
  const pts = track.map(proj), holes = course.holes.map((h) => ({ ...h, m: h.line.map(proj) }));
  const seconds = new Map();
  pts.forEach((p, i) => {
    if (i === 0) return;
    let best = null, d = 45;
    for (const h of holes) { const x = distToLine(p, h.m); if (x < d) { d = x; best = h; } }
    const dt = track[i][2] !== null && track[i - 1][2] !== null ? track[i][2] - track[i - 1][2] : 0;
    if (best && dt > 0 && dt < 900) seconds.set(best.ref, (seconds.get(best.ref) || 0) + dt);
  });
  const near = (q) => pts.some((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 45);
  return holes.map((h) => ({ ref: h.ref, par: h.par, lengthM: h.lengthM ?? Math.round(lengthOf(h.line, proj)), played: near(h.m[0]) && near(h.m.at(-1)), seconds: seconds.get(h.ref) || null }));
}
