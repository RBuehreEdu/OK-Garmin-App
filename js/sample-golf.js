// Ein frei erfundener 18-Loch-Platz mit Spuren. Die Koordinaten liegen
// absichtlich mitten in der Nordsee, es gibt diesen Platz nicht.
import { inside } from './golf.js';
const LAT = 55.0, LON = 4.0, K = 111320, C = Math.cos((LAT * Math.PI) / 180);
const ll = ([x, y]) => [Number((LAT - y / K).toFixed(6)), Number((LON + x / (K * C)).toFixed(6))];

// Bahnen in Metern: Punkte vom Abschlag zum Grün, Par
const HOLES = [
  [[[560, 640], [470, 520], [330, 430]], 4], [[[290, 400], [180, 340]], 3], [[[130, 330], [90, 200], [150, 40]], 4],
  [[[200, 30], [360, 60], [520, 30], [640, 70]], 5], [[[650, 120], [520, 150], [380, 130]], 4], [[[340, 150], [260, 230]], 3],
  [[[290, 270], [420, 250], [600, 200], [760, 210]], 5], [[[790, 250], [700, 320], [560, 310]], 4], [[[530, 350], [600, 450], [620, 580]], 4],
  [[[680, 640], [760, 520], [770, 380]], 4], [[[800, 340], [900, 250], [930, 110]], 4], [[[960, 80], [1080, 120]], 3],
  [[[1110, 150], [1150, 300], [1120, 450], [1140, 570]], 5], [[[1100, 600], [1030, 480], [1040, 340]], 4], [[[1010, 310], [990, 200]], 3],
  [[[960, 230], [900, 380], [930, 520]], 4], [[[900, 550], [980, 660], [1100, 700]], 4], [[[1060, 740], [900, 760], [740, 720], [620, 690]], 5],
];
const blob = ([x, y], rx, ry, rot = 0, n = 14, wob = 0.12) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * 2 * Math.PI, w = 1 + wob * Math.sin(a * 3 + x) , px = Math.cos(a) * rx * w, py = Math.sin(a) * ry * w;
  return [x + px * Math.cos(rot) - py * Math.sin(rot), y + px * Math.sin(rot) + py * Math.cos(rot)];
});
function smooth(pts, step = 12) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [pts[i - 1] || pts[i], pts[i], pts[i + 1], pts[i + 2] || pts[i + 1]];
    const n = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)));
    }
  }
  return [...out, pts.at(-1)];
}
function ribbon(pts, w) {
  const l = [], r = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const ww = w * (0.75 + 0.25 * Math.sin(i * 0.7)), nx = (-(b[1] - a[1]) / n) * ww, ny = ((b[0] - a[0]) / n) * ww;
    l.push([p[0] + nx, p[1] + ny]); r.unshift([p[0] - nx, p[1] - ny]);
  });
  return [...l, ...r];
}

export function sampleCourse() {
  const c = { id: 'beispielplatz', name: 'Beispielplatz', source: 'Frei erfunden', holes: [], fairways: [], greens: [], tees: [], bunkers: [], water: [], woods: [], paths: [] };
  HOLES.forEach(([pts, par], i) => {
    const s = smooth(pts), g = pts.at(-1), t = pts[0], dir = Math.atan2(g[1] - pts.at(-2)[1], g[0] - pts.at(-2)[0]);
    c.holes.push({ ref: i + 1, par, line: s.map(ll) });
    if (par > 3) c.fairways.push(ribbon(s.slice(Math.round(s.length * 0.22), -2), 17).map(ll));
    c.greens.push(blob(g, 15, 11, dir).map(ll));
    c.tees.push(blob(t, 9, 5, Math.atan2(pts[1][1] - t[1], pts[1][0] - t[0]), 4, 0).map(ll));
    for (const side of i % 3 === 0 ? [1, -1] : [i % 2 ? 1 : -1]) c.bunkers.push(blob([g[0] + Math.cos(dir + side * 1.7) * 23, g[1] + Math.sin(dir + side * 1.7) * 23], 9, 5, dir, 10).map(ll));
  });
  c.water = [blob([455, 195], 48, 17, 0.1), blob([850, 440], 26, 46, 0.2), blob([830, 660], 44, 20, -0.2)].map((b) => b.map(ll));
  c.woods = [blob([230, 130], 50, 38), blob([420, 370], 55, 24, 0.5), blob([1010, 420], 16, 60), blob([700, 440], 42, 44), blob([180, 520], 110, 60, 0.5), blob([1060, 230], 30, 45), blob([800, 100], 75, 36)].map((b) => b.map(ll));
  // Bäume beiderseits der Bahnen, aber nie auf einer Spielfläche
  const busy = [...c.fairways, ...c.greens, ...c.tees, ...c.bunkers, ...c.water, ...c.woods]; let n = 0;
  c.trees = HOLES.flatMap(([pts]) => smooth(pts, 13).flatMap(([x, y]) => [-1, 1].map((side) => { n += 1; const a = n * 2.4, q = 34 + 9 * Math.sin(n * 1.7); return ll([x + Math.cos(a) * 7 + side * q * 0.7, y + Math.sin(a) * 7 + side * q * 0.7]); }))).filter((p, i) => i % 7 && !busy.some((b) => inside(p, b)));
  c.outlines = [[[20, 20], [330, -25], [760, 0], [1010, 10], [1160, 60], [1215, 300], [1200, 640], [1150, 780], [880, 815], [560, 770], [330, 620], [60, 440]].map(ll)];
  return c;
}

export function sampleRound(rand, holes = 18) {
  const track = [], jit = (n) => (rand() - 0.5) * n;
  let t = 0, dist = 0, prev = null;
  const put = (p, steps) => { if (prev) dist += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; track.push([...ll(p), Math.round(t), steps]); };
  const walk = (to) => {
    const from = prev, n = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 15));
    for (let i = 1; i <= n; i++) { t += 11; put([0, 1].map((k) => from[k] + ((to[k] - from[k]) * i) / n + (i < n ? jit(4) : 0)), 98 + Math.round(rand() * 10)); }
  };
  // Stehen: der Ort zittert nur um einen Meter, die Uhr zählt keine Schritte
  const stand = (s) => { const at = prev; for (const end = t + s; t < end;) { t += 11; put([at[0] + jit(1.5), at[1] + jit(1.5)], 0); } };
  for (const [pts, par] of HOLES.slice(0, holes)) {
    const s = smooth(pts, 6), shots = Math.max(1, par - 2 + Math.floor(rand() * 2.6));
    if (prev) walk([pts[0][0] + jit(6), pts[0][1] + jit(6)]); else put(pts[0], 0);
    stand(45 + rand() * 80);
    // Bälle liegen links und rechts der Ideallinie, der letzte Halt vor dem Grün
    for (let k = 1; k < shots; k++) { const q = s[Math.round((s.length - 1) * Math.min(0.88, (k / shots) * (0.92 + rand() * 0.14)))]; walk([q[0] + jit(34), q[1] + jit(34)]); stand(28 + rand() * 35); }
    for (let k = 0; k < 2; k++) { walk([pts.at(-1)[0] + jit(12), pts.at(-1)[1] + jit(12)]); stand(25 + rand() * 25); }
  }
  return { track, durationS: Math.round(t), distanceM: Math.round(dist) };
}
