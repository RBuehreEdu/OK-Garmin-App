import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sampleCourse, sampleRound } from '../js/sample-golf.js';
import { cleanCourse } from '../js/golf.js';
import { estimate, extraStrokes, holeVisits, learnShift } from '../js/schlaege.js';
import { cleanBook, emptyBook, handicapOn, mergeBooks, openBook, parseHandicap, showHandicap, strokesOf } from '../js/golfbuch.js';

const course = cleanCourse(sampleCourse()), rnd = (a) => () => (a = (a * 16807) % 2147483647) / 2147483647;
const at = (h) => `2026-05-01T${String(h).padStart(2, '0')}:00:00.000Z`;

test('Bahnen werden in der gespielten Reihenfolge erkannt', () => {
  const { track } = sampleRound(rnd(7), 9), v = holeVisits(track, course);
  assert.deepEqual(v.map((x) => x.ref), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.ok(v.every((x) => !x.partial && x.seconds > 60));
  assert.deepEqual(holeVisits(track.map((p) => [p[0], p[1], null, null]), course), []);
});

test('Beginnt die Aufzeichnung mitten auf der Bahn, gibt es keine Schätzung', () => {
  const { track } = sampleRound(rnd(7), 3), far = track.findIndex((p) => holeVisits(track.slice(track.indexOf(p)), course)[0]?.partial);
  assert.ok(far > 0);
  const v = holeVisits(track.slice(far), course)[0];
  assert.equal(v.ref, 1); assert.equal(estimate(v, course.holes[0]), null);
});

test('Mehr Halte, mehr Schläge; Mitspieler senken den Wert je Halt und machen ihn unsicherer', () => {
  const visit = (n) => ({ partial: false, stops: Array(n).fill({ seconds: 40 }) }), hole = { par: 4, hcp: 9 };
  const e = [0, 1, 2, 3, 5].map((n) => estimate(visit(n), hole, { handicap: 18 }).mean);
  assert.ok(e.every((x, i) => !i || x > e[i - 1]));
  const solo = estimate(visit(4), hole, { handicap: 18 }), four = estimate(visit(4), hole, { handicap: 18, players: 4 });
  assert.ok(four.mean < solo.mean && four.low < four.n && four.n < four.high);
  assert.ok(estimate(visit(2), hole, { handicap: 40 }).mean > estimate(visit(2), hole, { handicap: 5 }).mean);
});

test('Vorgabeschläge und Lernen aus bestätigten Bahnen', () => {
  assert.deepEqual([[18, 1], [18, 18], [20, 2], [20, 3], [36, 9], [0, 1], [-2, 18]].map(([a, b]) => extraStrokes(a, b)), [1, 1, 2, 1, 2, 0, -1]);
  assert.equal(Array.from({ length: 18 }, (_, i) => extraStrokes(28, i + 1)).reduce((a, b) => a + b), 28);
  assert.equal(learnShift([]), 0);
  assert.ok(learnShift(Array(8).fill([6, 5])) === 0.5 && learnShift(Array(500).fill([20, 5])) === 2);
});

test('Handicap lesen und anzeigen', () => {
  assert.deepEqual(['28,4', '-28.4', '+2,1', '54', '54,1', 'abc', ''].map(parseHandicap), [28.4, 28.4, -2.1, 54, null, null, null]);
  assert.equal(showHandicap(28.4), '28,4'); assert.equal(showHandicap(-2.1), '+2,1');
  const b = cleanBook({ handicap: { '2026-04-01': { value: 30, at: at(1) }, '2026-06-01': { value: 26, at: at(2) } } });
  assert.deepEqual(['2026-01-01', '2026-05-01', '2026-06-01'].map((d) => handicapOn(b, d)), [30, 30, 26]);
});

test('Abgleich: der neuere Eintrag gewinnt, auch beim Löschen; Unfug fliegt raus', () => {
  const book = (n, h) => cleanBook({ rounds: { a: { holes: { 1: { n, at: at(h) } } } } });
  assert.equal(strokesOf(mergeBooks(book(5, 1), book(6, 2)), 'a', 1), 6);
  assert.equal(strokesOf(mergeBooks(book(null, 3), book(6, 2)), 'a', 1), null);
  assert.deepEqual(cleanBook({ rounds: { a: { holes: { 1: { n: 99, at: at(1) }, x: { n: 4, at: at(1) } } }, 'b c': {} }, handicap: { heute: 3 } }), emptyBook());
});

/** Steht für die Contents-API von GitHub */
function github({ book = null, write = true, race = null } = {}) {
  const g = { file: book && JSON.stringify(book), sha: 1, puts: 0 };
  g.fetch = async (url, init) => {
    assert.equal(url, 'https://api.github.com/repos/a/b/contents/data/golf.json');
    if (init.method !== 'PUT') return g.file ? Response.json({ sha: String(g.sha), content: Buffer.from(g.file).toString('base64') }) : new Response('', { status: 404 });
    if (!write) return new Response('', { status: 403 });
    if (race) { g.file = JSON.stringify(race); g.sha += 1; race = null; }
    const b = JSON.parse(init.body);
    if (g.file && b.sha !== String(g.sha)) return new Response('', { status: 409 });
    g.file = Buffer.from(b.content, 'base64').toString(); g.sha += 1; g.puts += 1;
    return Response.json({});
  };
  return g;
}
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m }; };
const access = { repo: 'a/b', token: 't' };
const round = (id, ref, n, h) => ({ schema: 1, handicap: {}, rounds: { [id]: { holes: { [ref]: { n, at: at(h) } } } } });

test('Speichern legt die Datei an und führt gleichzeitige Änderungen zusammen', async () => {
  const g = github({ race: round('x', 2, 5, 1) }), s = memory(), b = openBook({ access, fetcher: g.fetch, storage: () => s, wait: 1e6, now: () => at(5) });
  await b.flush(); assert.equal(b.state, 'gesichert'); assert.equal(g.puts, 0);
  b.setStrokes('x', { 1: 4 }); b.setHandicap('2026-05-01', 28.4); assert.equal(b.state, 'offen');
  await b.flush();
  assert.equal(b.state, 'gesichert');
  const file = JSON.parse(g.file); assert.equal(file.rounds.x.holes[1].n, 4); assert.equal(file.rounds.x.holes[2].n, 5); assert.equal(file.handicap['2026-05-01'].value, 28.4);
  b.close(); assert.equal(s.m.size, 0);
});

test('Ohne Schreibrecht bleiben Einträge im Browser und werden später nachgetragen', async () => {
  const s = memory(), b = openBook({ access, fetcher: github({ write: false }).fetch, storage: () => s, wait: 1e6, now: () => at(5) });
  b.setStrokes('x', { 1: 4 }); await b.flush(); assert.equal(b.state, 'nurhier'); b.close();
  assert.ok(![...s.m.values()].some((v) => v.includes('"t"')));
  const g = github(), c = openBook({ access, fetcher: g.fetch, storage: () => s, wait: 1e6 });
  assert.equal(strokesOf(c.book, 'x', 1), 4); await c.flush(); assert.equal(c.state, 'gesichert'); assert.equal(g.puts, 1);
});

test('Eine beschädigte Datei wird nicht überschrieben, Beispieldaten werden nie gespeichert', async () => {
  const g = github(); g.file = '{kaputt';
  const b = openBook({ access, fetcher: g.fetch, storage: memory, wait: 1e6 }); b.setStrokes('x', { 1: 4 }); await b.flush();
  assert.equal(b.state, 'fehler'); assert.equal(g.file, '{kaputt');
  const s = memory(), p = openBook({ access: null, fetcher: () => assert.fail(), storage: () => s }); p.setPlayers('x', 2); await p.flush();
  assert.equal(p.state, 'probe'); assert.equal(s.m.size, 0); assert.equal(p.book.rounds.x.players.n, 2);
});

test('Runde der Uhren-App: gezählte Schläge gelten sofort, eigene Einträge gehen vor', async () => {
  // Die Ansicht legt beim Laden ein Element an, gerechnet wird ohne Browser.
  const node = () => ({ setAttribute() {}, append() {}, addEventListener() {}, style: { setProperty() {} }, classList: { add() {} } });
  globalThis.ResizeObserver ??= class { observe() {} };
  globalThis.document ??= { createElement: node, createElementNS: node, body: node(), addEventListener() {} };
  const { scoring } = await import('../js/views/scorekarte.js'), { normalize } = await import('../js/store.js');
  const card = [5, 4, 7, ...Array(15).fill(0)], { track } = sampleRound(rnd(7), 2), day = '2026-05-01';
  const raw = (o) => normalize({ schema: 1, days: [], courses: [sampleCourse()], activities: [{ id: '1', date: day, sport: 'golf', name: 'Golf', durationS: 900, score: { card, marks: [[55, 4, 5, 1, 1], [55, 4, 5, 1, 9]] }, ...o }] }, day).activities[0];
  const a = raw({ track }), b = cleanBook({ rounds: { 1: { holes: { 2: { n: 6, at: at(1) } } } } }), c = normalize({ schema: 1, days: [], courses: [sampleCourse()], activities: [] }, day).courses[0];
  assert.ok(a.courseId); assert.deepEqual(a.score.marks, [{ at: [55, 4], ref: 1, n: 1 }]);
  const s = scoring({ book: { book: b } }, c, [a]), show = (r) => { const x = s.cell(a, r); return [x.n, x.ok, x.watch]; };
  assert.deepEqual([1, 2, 3].map(show), [[5, true, true], [6, true, false], [7, true, true]]);
  const home = raw({}); // Testrunde abseits eines Platzes
  assert.equal(home.courseId, null); assert.equal(home.shots, null);
  assert.deepEqual(scoring({ book: { book: b } }, null, [home]).stats(home).map((x) => x.ref), [1, 2, 3]);
  assert.equal(raw({ score: { card: [1] } }).score, null);
});
