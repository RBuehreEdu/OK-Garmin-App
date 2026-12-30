import test from 'node:test';
import assert from 'node:assert/strict';
import { bewerten, bildrate, blick, glaette, glaetteBilder, messen, phasen, schwerpunkte, schwuenge, spuren, zeitlupeAus } from '../js/schwung.js';

// Strichfigur mit bekanntem Ablauf: Start 1,0 s, Umkehrpunkt 1,9 s, Ball 2,2 s, Ende 2,8 s
const weich = (x) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
function figur(t, { vorn = true, spiegel = 1, kopf = 0, becken = 0, auf = 0 } = {}) {
  const p = Array.from({ length: 33 }, () => [0, 0, 1]), setze = (i, x, y) => { p[i] = [500 + spiegel * x, y, 1]; };
  // Winkel der Hände um die Schultermitte: 0 = unten, negativ = Rückschwung
  const w = t < 1.9 ? -2.6 * weich((t - 1) / 0.9) : t < 2.2 ? -2.6 + 2.6 * ((t - 1.9) / 0.3) ** 2 : 2.7 * Math.sin(Math.min(1, (t - 2.2) / 0.6) * Math.PI / 2);
  const zurueck = weich((t - 1) / 0.9) * (1 - weich((t - 1.9) / 0.3)), vor = weich((t - 1.9) / 0.3), br = vorn ? 1 : 0.12;
  const hx = becken * vor, sx = hx * 0.4 + (vorn ? 0 : 60 - auf * vor), hy = 500, sy = 340, l = spiegel; // l: anatomisch links liegt beim Rechtshänder zum Ziel
  const seite = (li, re, x, y, b) => { setze(l > 0 ? li : re, x + b * br, y); setze(l > 0 ? re : li, x - b * br, y); };
  seite(11, 12, sx, sy, 52); seite(23, 24, hx, hy, 35); seite(25, 26, hx / 2, 610, 50); seite(27, 28, 0, 720, 70); seite(31, 32, 10, 730, 70);
  const kx = sx - kopf * zurueck; seite(7, 8, kx, 280, 12); setze(0, kx, 285);
  const gx = sx + Math.sin(w) * 170 + (vorn ? 0 : 15), gy = sy + Math.cos(w) * 170; setze(15, gx, gy); setze(16, gx, gy); setze(13, (gx + sx) / 2, (gy + sy) / 2); setze(14, (gx + sx) / 2, (gy + sy) / 2);
  return { t, p, w: p.map(([x, y]) => [x / 400, y / 400, 0]) };
}
const film = (fps, opt, bis = 3.6) => Array.from({ length: Math.round(bis * fps) }, (_, i) => figur((i + 0.5) / fps, opt));
function ganz(opt, fps = 60) {
  const [fund] = schwuenge(film(12, opt)), roh = film(fps, opt), dt = 1 / fps, b = glaetteBilder(roh, dt, fund.tief - fund.oben), ph = phasen(b, dt, fund);
  return { fund, b, dt, ph, m: messen(b, dt, ph, { ansicht: opt?.vorn === false ? 'linie' : null, groesseCm: 180 }) };
}
const nah = (a, b, tol, text) => assert.ok(Math.abs(a - b) <= tol, `${text}: ${a} statt ${b}`);

test('Findet genau einen Schwung und keinen im Stillstand', () => {
  assert.equal(schwuenge(film(12)).length, 1);
  assert.equal(schwuenge(film(12, {}, 0.95)).length, 0);
});
test('Positionen und Tempo stimmen auf wenige Hundertstel, auch bei Linkshändern', () => {
  for (const spiegel of [1, -1]) {
    const { b, ph, m } = ganz({ spiegel });
    nah(b[ph.oben].t, 1.9, 0.05, 'Umkehrpunkt'); nah(b[ph.treff].t, 2.2, 0.035, 'Treffmoment'); nah(b[ph.start].t, 1, 0.12, 'Start');
    assert.equal(m.art, 'vorn'); assert.equal(m.rechts, spiegel === 1);
    const folge = ['start', 'halbRueck', 'oben', 'halbAb', 'treff', 'halbDurch', 'ende'].map((k) => ph[k]); assert.deepEqual(folge, [...folge].sort((x, y) => x - y));
  }
});
test('Kopf und Becken werden in Zentimetern mit der richtigen Richtung gemessen', () => {
  const { m } = ganz({ kopf: 40, becken: 30 }), cm = m.cm;
  nah(m.kopfOben, -40 * cm, 2, 'Kopf vom Ziel weg'); nah(m.beckenTreff, 30 * cm, 3, 'Becken zum Ziel');
  assert.equal(bewerten(m).find((x) => x.name.startsWith('Kopf im Rückschwung')).ton, 'warn');
});
test('Aufrichten fällt in der Ansicht entlang der Ziellinie auf', () => {
  const ruhig = ganz({ vorn: false }).m, hoch = ganz({ vorn: false, auf: 45 }).m, t = (m) => bewerten(m).find((x) => x.name.startsWith('Vorbeugung')).ton;
  assert.equal(blick(ganz({ vorn: false }).b, { start: 0 }).art, 'linie'); assert.equal(t(ruhig), 'gut'); assert.equal(t(hoch), 'warn');
  assert.ok(schwerpunkte(bewerten(hoch)).length <= 3);
});
test('Zeitlupe ändert die Sekunden, nicht das Verhältnis', () => {
  const { b, dt, ph, m } = ganz(), z = messen(b, dt, ph, { zeitlupe: 4 }); nah(z.verhaeltnis, m.verhaeltnis, 1e-9, 'Verhältnis'); nah(z.ab * 4, m.ab, 1e-9, 'Abschwung');
  assert.equal(zeitlupeAus(0.3), 1); assert.equal(zeitlupeAus(1.1), 4); assert.equal(zeitlupeAus(2.2), 8);
});
test('Zwei Personen bleiben zwei Spuren, kurze Lücken und Ausreißer werden überbrückt', () => {
  const a = film(12), frames = a.map((f, i) => ({ t: f.t, poses: [{ p: f.p, w: f.w }, { p: a[0].p.map((q) => [q[0] + 600, q[1], 1]), w: a[0].w }].reverse().slice(i % 9 === 4 ? 1 : 0) }));
  const s = spuren(frames, 1280); assert.equal(s.length, 2); assert.equal(s.flatMap(schwuenge).length, 1);
  const g = glaette([0, 1, 2, NaN, 4, 90, 6, 7, 8], 2); nah(g[3], 3, 0.6, 'Lücke'); nah(g[5], 5, 1.5, 'Ausreißer');
});
test('Bildrate steht im Verzeichnis der MP4-Datei', async () => {
  const u32 = (...n) => n.flatMap((x) => [x >>> 24, (x >> 16) & 255, (x >> 8) & 255, x & 255]), kiste = (name, ...k) => { const d = k.flat(); return [...u32(d.length + 8), ...[...name].map((c) => c.charCodeAt(0)), ...d]; };
  const spur = (art, skala, n, d) => kiste('trak', kiste('mdia', kiste('mdhd', u32(0, 0, 0, skala, n * d)), kiste('hdlr', u32(0, 0), [...art].map((c) => c.charCodeAt(0))), kiste('minf', kiste('stbl', kiste('stts', u32(0, 1, n, d))))));
  const datei = new Blob([new Uint8Array([...kiste('ftyp', u32(1, 2)), ...kiste('mdat', u32(9, 9, 9)), ...kiste('moov', spur('soun', 48000, 100, 1024), spur('vide', 24000, 480, 100))])]);
  assert.equal(await bildrate(datei), 240); assert.equal(await bildrate(new Blob(['kein Video'])), null);
});
