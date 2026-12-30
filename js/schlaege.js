// Schätzt Schläge pro Bahn aus Gangmuster und Pausen. Reine Funktionen, ohne DOM.
// Idee: Wer schlägt, bleibt am Ball stehen. Jeder Halt zwischen Abschlag und Grün
// ist also ein möglicher Schlag. Mitspieler sorgen für zusätzliche Halte, deshalb
// zählt ein Halt in einer Gruppe weniger, und Par und Handicap zählen mehr.
import { distToLine, inside, lengthOf, projector } from './golf.js';
import { clamp, sum } from './metrics.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const OWN = [0.95, 0.65, 0.5, 0.42]; // Anteil eigener Halte allein, zu zweit, zu dritt, zu viert
const PUTTS = 2, TEE_M = 40, GREEN_M = 22, MIN_STOP_S = 12, SHORT_STOP_S = 20;

/** Halte: Stellen, an denen du mindestens 12 Sekunden stehst oder nur um den Ball trittst */
export function findStops(track, proj) {
  const m = track.map(proj), out = [];
  let cur = null;
  for (let i = 1; i < m.length; i++) {
    const [, , t0] = track[i - 1], [, , t1, steps] = track[i], dt = t1 - t0;
    if (t0 === null || t1 === null || dt <= 0) continue;
    const v = dist(m[i], m[i - 1]) / dt, still = v < 0.5 || (steps === 0 && v < 0.9);
    if (!still) continue;
    // Ein paar Schritte zum Ball und zurück gehören noch zum selben Halt
    if (cur && t0 - cur.end <= 15 && dist(m[i], cur.pos) < 9) { cur.end = t1; cur.pts.push(m[i]); cur.ll.push(track[i]); }
    else out.push(cur = { start: t0, end: t1, pts: [m[i]], ll: [track[i]] });
    cur.pos = [0, 1].map((k) => sum(cur.pts.map((p) => p[k])) / cur.pts.length);
  }
  return out.filter((s) => s.end - s.start >= MIN_STOP_S).map((s) => ({ start: s.start, end: s.end, seconds: s.end - s.start, pos: s.pos, at: [0, 1].map((k) => sum(s.ll.map((p) => p[k])) / s.ll.length) }));
}

/**
 * Gespielte Bahnen in der Reihenfolge der Runde. Eine Bahn zählt, wenn die Spur vom
 * Abschlag ohne großen Umweg zum Grün führt. Beginnt die Aufzeichnung erst auf der
 * Bahn, ist sie `partial` und bekommt keine Schätzung.
 */
export function holeVisits(track, course) {
  if (track.some((p) => p[2] === null)) return [];
  const proj = projector(course.outlines[0][0]), m = track.map(proj), stops = findStops(track, proj), greens = course.greens.map((g) => g.map(proj));
  const walked = [0]; for (let i = 1; i < m.length; i++) walked.push(walked[i - 1] + dist(m[i], m[i - 1]));
  const found = [];
  for (const h of course.holes) {
    const l = h.line.map(proj), tee = l[0], pin = l.at(-1), len = h.lengthM ?? lengthOf(h.line, proj);
    const green = greens.find((g) => inside(pin, g)), onGreen = (p) => dist(p, pin) < GREEN_M || Boolean(green && inside(p, green));
    const good = (a, b, ref) => walked[b] - walked[a] <= 2 * ref + 150 && track[b][2] - track[a][2] <= 2700 && sum(m.slice(a, b + 1).map((p) => distToLine(p, l))) / (b - a + 1) < 45;
    for (let i = 0; i < m.length; i++) {
      if (!onGreen(m[i])) continue;
      let out = i; // Ende des Aufenthalts am Grün, kurze Ausflüge bis 60 Sekunden zählen dazu
      for (let j = i + 1; j < m.length && track[j][2] - track[out][2] <= 60; j++) if (onGreen(m[j])) out = j;
      let a = i - 1; while (a >= 0 && dist(m[a], tee) > TEE_M) a--;
      if (a >= 0 && good(a, i, len)) {
        let first = a; for (let j = a; j >= 0 && track[first][2] - track[j][2] <= 60; j--) if (dist(m[j], tee) <= TEE_M) first = j;
        found.push({ ref: h.ref, from: first, leave: a, green: i, to: out, partial: false, onGreen, tee });
      } else if (a < 0 && walked[i] > 60 && distToLine(m[0], l) < 45 && good(0, i, len)) found.push({ ref: h.ref, from: 0, leave: 0, green: i, to: out, partial: true, onGreen, tee });
      i = out;
    }
  }
  // Überschneiden sich zwei Bahnen, gewinnt die vollständige und dann die, auf deren Grün du länger warst
  const stay = (v) => track[v.to][2] - track[v.green][2], kept = [];
  for (const v of found.sort((a, b) => a.partial - b.partial || stay(b) - stay(a))) if (!kept.some((k) => Math.min(k.to, v.to) - Math.max(k.leave, v.leave) > 3)) kept.push(v);
  return kept.sort((a, b) => a.leave - b.leave).map((v) => ({
    ref: v.ref, partial: v.partial, seconds: track[v.to][2] - track[v.from][2],
    stops: stops.filter((s) => s.start >= track[v.leave][2] - 1 && s.end <= track[v.green][2] + 15 && dist(s.pos, v.tee) > 25 && !v.onGreen(s.pos)),
  }));
}

/** Vorgabeschläge auf dieser Bahn, verteilt nach ihrer Schwierigkeit (1 ist die schwerste) */
export const extraStrokes = (handicap, hcp, holes = 18) => (hcp ? Math.floor((Math.round(handicap) - hcp) / holes) + 1 : handicap / holes);

/**
 * Schläge = Abschlag + eigene Halte + Putts, gewichtet mit dem, was Par und Handicap
 * erwarten lassen. `shift` ist die Abweichung, die aus bestätigten Bahnen gelernt wurde.
 */
export function estimate(visit, hole, { players = 1, handicap = null, shift = 0 } = {}) {
  if (!visit || visit.partial) return null;
  const own = OWN[clamp(players, 1, 4) - 1], p = visit.stops.map((s) => own * (s.seconds < SHORT_STOP_S ? 0.6 : 1));
  let mean = 1 + sum(p) + PUTTS + shift, v = sum(p.map((x) => x * (1 - x))) + 0.7 + 0.1 * p.length * players;
  if (hole.par) {
    const want = hole.par + (handicap === null ? 1.5 : extraStrokes(handicap, hole.hcp) + 0.2), wv = handicap === null ? 5 : 2.6;
    mean = (mean / v + want / wv) / (1 / v + 1 / wv); v = 1 / (1 / v + 1 / wv);
  }
  const n = Math.max(1, Math.round(mean)), sd = Math.sqrt(v);
  return { n, low: Math.max(1, Math.min(n - 1, Math.round(mean - sd))), high: Math.max(n + 1, Math.round(mean + sd)), mean };
}

/** Mittlere Abweichung deiner bestätigten Werte von der Schätzung, anfangs stark gedämpft */
export const learnShift = (pairs) => (pairs.length ? clamp(sum(pairs.map(([n, mean]) => n - mean)) / (pairs.length + 8), -2, 2) : 0);

/** Alle Bahnen des Platzes mit Zeit und Besuch in dieser Runde */
export function roundStats(track, course) {
  const proj = projector(course.outlines[0][0]), visits = holeVisits(track, course);
  return course.holes.map((h) => {
    const visit = visits.find((v) => v.ref === h.ref) || null;
    return { ref: h.ref, par: h.par, hcp: h.hcp, lengthM: h.lengthM ?? Math.round(lengthOf(h.line, proj)), played: Boolean(visit && !visit.partial), order: visit ? visits.indexOf(visit) : null, seconds: visit && !visit.partial ? visit.seconds : null, visit };
  });
}
