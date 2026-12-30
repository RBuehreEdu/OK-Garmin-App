import { test } from 'node:test';
import assert from 'node:assert/strict';
import { average, cleanShots, findings, spread, thirds } from '../js/range.js';
import { sampleData } from '../js/sample.js';
import { normalize } from '../js/store.js';

const T = '2026-12-30', shot = (t, score, back = 900, down = 300) => [t, score, back / down, back, down, 75, 100, null, 80, 1.5, null, 30];

test('Schläge werden gelesen, Unfug fliegt raus', () => {
  const s = cleanShots([shot(5, 70), shot(9, null), [1, 2], 'x', shot(12, 80, 0), shot(-1, 60)]);
  assert.equal(s.length, 2); assert.equal(s[0].arc, null); assert.equal(average(s, 'score'), 70); assert.equal(average(s, 'arc'), null); assert.equal(spread(s, 'score'), null);
  assert.equal(cleanShots(null), null); assert.equal(cleanShots([]), null);
});

test('Vergleich von Anfang, Ende und früheren Einheiten', () => {
  const s = cleanShots(Array.from({ length: 30 }, (_, i) => shot(i * 20, i < 15 ? 80 : 60, 700, 350)));
  assert.equal(thirds(s.slice(0, 14)), null); assert.deepEqual(thirds(s).map((p) => p.length), [10, 10]);
  const f = findings(s, [s.slice(0, 10), s.slice(0, 10)]);
  assert.match(f[0], /2,0 : 1/); assert.match(f[1], /fiel .* 80 auf 60/); assert.match(f[2], /10 Punkte unter/);
});

test('Range-Einheiten sind keine Golfrunden', () => {
  const d = normalize(sampleData(T), T), r = d.activities.filter((a) => a.shots);
  assert.ok(r.length > 5 && r.every((a) => a.name === 'Driving Range' && a.courseId === null));
  const lauf = normalize({ schema: 1, days: [], activities: [{ date: T, sport: 'laufen', shots: [shot(1, 70)] }] }, T);
  assert.equal(lauf.activities[0].shots, null);
});
