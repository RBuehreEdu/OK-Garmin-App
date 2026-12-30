import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, diffDays, weekday, weekStart, clock, pace, signed } from '../js/format.js';
import { fitnessSeries, loadFromHr, raceTime, readiness, weekly } from '../js/metrics.js';
import { plan, forecast, cleanSettings, DEFAULTS } from '../js/coach.js';
import { sampleData } from '../js/sample.js';
import { normalize, fetchPrivate } from '../js/store.js';

const T = '2026-12-29';
const setup = (t = T, patch = {}) => {
  const d = normalize(sampleData(t), t);
  const fit = fitnessSeries(d.activities, d.days[0].date, t);
  return { d, fit, p: plan({ activities: d.activities, days: d.days, fit, settings: { ...d.settings, ...patch }, today: t, profile: d.profile }) };
};

test('Datumsrechnung übersteht Zeitumstellung und Jahreswechsel', () => {
  assert.equal(addDays('2026-03-28', 2), '2026-03-30');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(diffDays('2026-10-24', '2026-10-26'), 2);
  assert.equal(weekday('2026-12-29'), 1);
  assert.equal(weekStart('2026-12-27'), '2026-12-21');
});
test('Formate', () => {
  assert.equal(clock(5405), '1:30:05');
  assert.equal(pace({ sport: 'laufen', durationS: 3000, distanceM: 10000 }), '5:00 /km');
  assert.equal(signed(-0.04, 1), '0,0');
});
test('eine Stunde an der Schwelle ergibt 100', () => {
  assert.ok(Math.abs(loadFromHr(3600, 48 + 0.86 * 140, 188, 48) - 100) < 0.01);
  assert.equal(loadFromHr(3600, null, 188, 48), null);
});
test('Fitness läuft gegen die tägliche Belastung, Form ist der Stand vom Vorabend', () => {
  const acts = Array.from({ length: 400 }, (_, i) => ({ date: addDays('2025-01-01', i), load: 50 }));
  const f = fitnessSeries(acts, '2025-01-01', addDays('2025-01-01', 399));
  assert.ok(Math.abs(f.at(-1).ctl - 50) < 0.1 && Math.abs(f.at(-1).form) < 0.1);
  assert.equal(f[0].form, 0);
});
test('Prognose nach Daniels: VDOT 50 läuft 10 km in etwa 41:21 und Halbmarathon in 1:31:35', () => {
  assert.ok(Math.abs(raceTime(50, 10000) - 2481) < 5);
  assert.ok(Math.abs(raceTime(50, 21097.5) - 5495) < 10);
});
test('Wochensummen verlieren keine Einheit', () => {
  const { d } = setup();
  const w = weekly(d.activities, d.days[0].date, T, (a) => a.load);
  assert.equal(w.reduce((s, x) => s + x.total, 0), d.activities.reduce((s, a) => s + a.load, 0));
});
test('Plan: harte Einheiten mit Abstand, nur an Trainingstagen, an jedem Wochentag', () => {
  for (let i = 0; i < 28; i++) {
    const t = addDays(T, i), { p } = setup(t);
    assert.equal(p.week.length, 7);
    const hard = p.week.filter((s) => ['intervalle', 'schwelle'].includes(s.type)).map((s) => s.date);
    for (let j = 1; j < hard.length; j++) assert.ok(diffDays(hard[j - 1], hard[j]) >= 2);
    for (const s of p.week) if (s.type !== 'ruhe') assert.ok(DEFAULTS.days.includes(weekday(s.date)));
  }
});
test('Plan kommt mit null Trainingstagen und leeren Daten zurecht', () => {
  assert.ok(setup(T, { days: [] }).p.week.every((s) => s.type === 'ruhe'));
  const d = normalize({ schema: 1, activities: [], days: [] }, T), fit = fitnessSeries([], T, T);
  const p = plan({ activities: [], days: d.days, fit, settings: d.settings, today: T, profile: d.profile });
  assert.equal(p.ready, null);
  assert.equal(p.week.length, 7);
});
test('Prognose endet am Zieltag und macht dich vorher frischer', () => {
  const { fit, p } = setup(), f = forecast(fit, p.week, addDays(T, 70));
  assert.equal(f.at(-1).date, addDays(T, 70));
  assert.ok(f.at(-1).form > 0);
});
test('ohne Körperdaten gibt es keine Tagesform', () => assert.equal(readiness([{ date: T }], 5), null));
test('fremde Werte werden bereinigt', () => {
  assert.deepEqual(cleanSettings({ goal: 'constructor', date: 'x', days: [9, 1, 1] }), { goal: 'fit', date: '', days: [1] });
  const d = normalize({ schema: 1, days: [{ date: T, hrv: 'x' }], activities: [{ date: T, sport: '__proto__', durationS: 3600 }, { date: 'kaputt' }] }, T);
  assert.equal(d.activities.length, 1);
  assert.equal(d.activities[0].sport, 'sonstiges');
  assert.equal(d.days[0].hrv, null);
  assert.throws(() => normalize({ schema: 2 }, T));
});
test('Zugang: Schlüssel geht nur an api.github.com, Fehler sind verständlich', async () => {
  let url;
  await fetchPrivate({ repo: 'a/b', token: 't' }, async (u) => { url = u; return new Response('{}'); });
  assert.equal(new URL(url).host, 'api.github.com');
  await assert.rejects(fetchPrivate({ repo: 'a/b/../../x', token: 't' }, () => assert.fail()), /Repository/);
  await assert.rejects(fetchPrivate({ repo: 'a/b', token: 't' }, async () => new Response('', { status: 401 })), /abgelaufen/);
  await assert.rejects(fetchPrivate({ repo: 'a/b', token: 't' }, async () => new Response('', { status: 404 })), /keine Datei/);
});

import { cleanCourse, courseFor, inside } from '../js/golf.js';
import { roundStats } from '../js/schlaege.js';
test('Golf: Runde auf dem Platz wird erkannt, Wanderung daneben nicht', () => {
  const { d } = setup();
  const golf = d.activities.filter((a) => a.sport === 'golf' && !a.shots);
  assert.ok(golf.length > 5 && golf.every((a) => a.courseId === 'beispielplatz'));
  const away = golf[0].track.map(([a, b, t]) => [a + 0.05, b, t]);
  assert.equal(courseFor(away, d.courses), null);
  const half = golf[0].track.map((p, i) => (i % 2 ? p : away[i]));
  assert.equal(courseFor(half, d.courses), null);
  const raw = { schema: 1, days: [], courses: d.courses, activities: [{ date: T, sport: 'sonstiges', name: 'Wanderung', durationS: 9, track: away }, { date: T, sport: 'laufen', name: 'Lauf', durationS: 9, track: golf[0].track }] };
  assert.deepEqual(normalize(raw, T).activities.map((a) => a.sport).sort(), ['laufen', 'sonstiges']);
});
test('Golf: 18 Bahnen gespielt, bei 9 Loch nur die ersten neun', () => {
  const { d } = setup();
  for (const a of d.activities.filter((x) => x.sport === 'golf' && !x.shots).slice(0, 8)) {
    const n = roundStats(a.track, d.courses[0]).filter((h) => h.played).length;
    assert.ok(a.distanceM > 5000 ? n === 18 : n >= 9 && n <= 11, `${n} Bahnen bei ${a.distanceM} m`);
  }
});
test('Punkt in Fläche', () => { const q = [[0, 0], [0, 2], [2, 2], [2, 0]]; assert.ok(inside([1, 1], q)); assert.ok(!inside([3, 1], q)); });

import { hrZones } from '../js/metrics.js';
test('Pulszonen: Garmin-Werte gehen vor, ohne Höchstpuls keine Zonen', () => {
  assert.deepEqual(hrZones({ hrMax: 188 }).map((z) => [z.lo, z.hi]), [[94, 113], [114, 132], [133, 150], [151, 169], [170, 188]]);
  assert.deepEqual(hrZones({ hrMax: 185, zoneFloors: [100, 120, 140, 155, 170] })[1], { zone: 2, lo: 120, hi: 139 });
  assert.equal(hrZones({ hrMax: null }), null);
});

test('Bahnangaben bleiben erhalten, Bilder nur aus data/courses', () => {
  const l = [[55, 4], [55.003, 4.001]], c = (image) => cleanCourse({ outlines: [[[55, 4], [55.01, 4], [55.01, 4.01]]], holes: [{ ref: 1, par: 4, hcp: 7, lengthM: 342, image, line: l }], streams: [l] });
  const ok = c('data/courses/platz/bahn-1.webp');
  assert.deepEqual([ok.holes[0].hcp, ok.holes[0].lengthM, ok.holes[0].image, ok.streams.length], [7, 342, 'data/courses/platz/bahn-1.webp', 1]);
  for (const bad of ['https://example.com/a.webp', 'data/courses/../../x.webp', 'data/dashboard.json', undefined]) assert.equal(c(bad).holes[0].image, null);
  assert.equal(roundStats([[55, 4], [55.003, 4.001]].map((p) => [...p, 0]), ok)[0].lengthM, 342);
});

test('Kurzplatz innerhalb einer Anlage gewinnt nur, wenn die Runde ganz darauf liegt', () => {
  const box = (a, b, c, e) => [[a, b], [c, b], [c, e], [a, e]], big = cleanCourse({ id: 'gross', website: 'javascript:alert(1)', outlines: [box(55, 4, 55.01, 4.01)] }), small = cleanCourse({ id: 'kurz', website: 'https://example.org/', outlines: [box(55.001, 4.001, 55.004, 4.004)] });
  const walk = (a, b) => Array.from({ length: 30 }, (_, i) => [a + (b - a) * (i / 29), 4.002, i]);
  assert.deepEqual([big.website, small.website], [null, 'https://example.org/']);
  for (const list of [[big, small], [small, big]]) {
    assert.equal(courseFor(walk(55.0015, 55.0035), list).id, 'kurz');
    assert.equal(courseFor(walk(55.0015, 55.009), list).id, 'gross');
  }
});
