import test from 'node:test';
import assert from 'node:assert/strict';
import { aussetzer, blitzlicht } from '../js/wetter.js';

const reihe = (f) => Array.from({ length: 300 }, (_, i) => f(i * 10 - 200));
const wechsel = (w) => w.filter((v, i) => i && v > 0.5 && w[i - 1] <= 0.5).length;

test('Blitz und Flackern bleiben zwischen 0 und 1 und enden dunkel', () => {
  for (const f of [blitzlicht, aussetzer]) { const w = reihe(f); assert.ok(w.every((v) => v >= 0 && v <= 1)); assert.equal(w[0], 0); assert.equal(w.at(-1), 0); }
});
test('höchstens drei Lichtwechsel je Sekunde, damit es für die Augen verträglich bleibt', () => {
  assert.equal(wechsel(reihe(blitzlicht)), 2); assert.equal(wechsel(reihe(aussetzer)), 2);
});
