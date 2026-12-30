// Scorekarte einer Runde und Historie einer Bahn. Gezählt hat die Uhren-App,
// sonst sind Werte geschätzt, bis du sie abhakst. Dein eigener Eintrag gilt immer zuerst.
import { h, dataTable } from '../dom.js';
import { columnChart } from '../charts.js';
import { clock, dFull, num } from '../format.js';
import { mean, sum } from '../metrics.js';
import { estimate, learnShift, roundStats } from '../schlaege.js';
import { handicapOn, parseHandicap, showHandicap, strokesOf } from '../golfbuch.js';
import { figure } from './teile.js';

const cache = new WeakMap(); // Runde -> Bahnen, die Auswertung ändert sich nur mit den Daten
const toPar = (d) => (d === 0 ? 'Par' : `${d > 0 ? '+' : '−'}${num(Math.abs(d))}`);

const watched = (a, ref) => a.score?.card[ref - 1] || null;
const bare = (ref) => ({ ref, par: null, hcp: null, lengthM: null, played: false, order: null, seconds: null, visit: null });

/** Bahnen des Platzes, dazu gezählte Bahnen, die im Plan fehlen. Ohne Platz (`course` null) nur die gezählten. */
function statsOf(a, course) {
  const known = course && a.track ? roundStats(a.track, course) : [];
  const extra = (a.score?.card ?? []).flatMap((n, i) => (n && !known.some((x) => x.ref === i + 1) ? [bare(i + 1)] : []));
  return [...known, ...extra];
}

/** Rechnet Schätzung, Zählung der Uhr und Einträge für alle Runden auf einem Platz zusammen */
export function scoring(ctx, course, rounds) {
  const { book } = ctx, stats = (a) => { if (!cache.has(a)) cache.set(a, statsOf(a, course)); return cache.get(a); };
  const sure = (a, ref) => strokesOf(book.book, a.id, ref) ?? watched(a, ref);
  let shift = null;
  const players = (a) => book.book.rounds[a.id]?.players?.n ?? 1;
  const guess = (a, st, by) => estimate(st.visit, st, { players: players(a), handicap: handicapOn(book.book, a.date), shift: by });
  const learned = () => (shift ??= learnShift(rounds.filter((a) => a.score || book.book.rounds[a.id]).flatMap((a) => stats(a).map((st) => { const n = sure(a, st.ref), e = n === null ? null : guess(a, st, 0); return e && [n, e.mean]; }).filter(Boolean))));
  /** `n` ist der angezeigte Wert, `ok` sagt, ob du ihn bestätigt hast */
  const cell = (a, ref) => { const st = stats(a).find((x) => x.ref === ref) ?? bare(ref), own = strokesOf(book.book, a.id, ref), n = sure(a, ref), est = guess(a, st, learned()); return { ...st, est, ok: n !== null, watch: own === null && n !== null, n: n ?? est?.n ?? null }; };
  return { ctx, course, rounds, stats, players, cell, reset: () => { shift = null; },
    save(a, values) { book.setStrokes(a.id, values); shift = null; }, savePlayers(a, n) { book.setPlayers(a.id, n); shift = null; } };
}

/** Minus, Zahl, Plus und Haken. Jede Korrektur zählt gleich als bestätigt. */
function stepper(score, round, c, changed, where) {
  const save = (n) => { score.save(round, { [c.ref]: n }); changed(); document.querySelector(`[data-f="${where}-${c.ref}-${n === null ? 'ok' : n > c.n ? 'plus' : n < c.n ? 'minus' : 'ok'}"]`)?.focus({ preventScroll: true }); };
  const base = c.n ?? c.par ?? 4, btn = (key, label, text, n, off) => h('button', { type: 'button', 'data-f': `${where}-${c.ref}-${key}`, 'aria-label': label, disabled: off, onclick: () => save(n) }, text);
  return h('div', { class: `zaehler${c.ok ? ' ok' : ''}`, role: 'group', 'aria-label': `Schläge auf Bahn ${c.ref}` },
    btn('minus', 'Ein Schlag weniger', '−', c.n === null ? base : Math.max(1, base - 1), c.n === 1), h('output', null, c.n ?? '–'), btn('plus', 'Ein Schlag mehr', '+', c.n === null ? base : Math.min(30, base + 1), c.n === 30),
    h('button', { type: 'button', class: 'haken', 'data-f': `${where}-${c.ref}-ok`, 'aria-pressed': String(c.ok), 'aria-label': c.watch ? 'Mit der Uhr gezählt' : c.ok ? 'Bestätigung zurücknehmen' : 'Wert bestätigen', disabled: c.n === null || c.watch, onclick: () => save(c.ok ? null : c.n) }, '✓'));
}
const status = (c) => (c.watch ? 'mit der Uhr gezählt' : c.ok ? 'bestätigt' : c.est ? `geschätzt, ${c.est.low} bis ${c.est.high}` : c.visit?.partial ? 'Abschlag fehlt in der Aufzeichnung' : 'nicht erkannt');

const SAVED = { probe: 'Mit den Beispieldaten kannst du alles ausprobieren. Beim Neuladen ist es wieder weg.', laden: 'Einträge werden geladen …', offen: 'Wird gespeichert …', gesichert: 'In deinem privaten Repository gespeichert.',
  nurhier: 'Nur in diesem Browser gespeichert. Damit Handy und Computer dasselbe zeigen, braucht dein GitHub-Schlüssel bei „Contents“ das Recht „Read and write“.', fehler: 'Noch nicht übertragen. Deine Einträge sind in diesem Browser gesichert.' };

export function scorecard(ctx, score, round, { onHole, changed }) {
  if (!score.course?.holes.length && !round.score) return null;
  const known = new Set(score.course?.holes.map((x) => x.ref));
  const sums = h('div', { class: 'zahlen', 'aria-live': 'polite' }), list = h('ol', { class: 'karte-liste' }), foot = h('div', { class: 'reihe fuss' }), saved = h('p', { class: 'note', role: 'status' });
  const mates = h('select', { onchange: () => { score.savePlayers(round, Number(mates.value)); changed(); } }, ['Allein', 'Zu zweit', 'Zu dritt', 'Zu viert'].map((t, i) => h('option', { value: i + 1 }, t)));
  const wrong = h('p', { class: 'fehler', role: 'alert', hidden: true }, 'Gib dein Handicap als Zahl bis 54 ein, zum Beispiel 28,4.');
  const hcp = h('input', { type: 'text', inputmode: 'text', autocomplete: 'off', placeholder: 'z. B. 28,4', onchange: () => {
    const v = parseHandicap(hcp.value); wrong.hidden = v !== null || !hcp.value.trim();
    if (v !== null) { ctx.book.setHandicap(ctx.today, v); score.reset(); changed(); } else if (!hcp.value.trim()) hcp.value = showHandicap(handicapOn(ctx.book.book, ctx.today));
  } });
  function setStatus() { saved.replaceChildren(SAVED[ctx.book.state], ctx.book.state === 'fehler' ? h('button', { class: 'link', type: 'button', style: { 'margin-left': '8px' }, onclick: () => ctx.book.flush() }, 'Noch einmal versuchen') : ''); }
  function refresh() {
    const cells = score.stats(round).map((st) => score.cell(round, st.ref)).filter((c) => c.visit || c.ok).sort((a, b) => round.score ? a.ref - b.ref : (a.order ?? 99) - (b.order ?? 99) || a.ref - b.ref);
    const full = cells.filter((c) => c.n !== null), open = full.filter((c) => !c.ok), total = sum(full.map((c) => c.n)), pars = full.every((c) => c.par);
    if (document.activeElement !== hcp) hcp.value = showHandicap(handicapOn(ctx.book.book, ctx.today));
    mates.value = score.players(round);
    sums.replaceChildren(...[figure(open.length ? 'Schläge, teils geschätzt' : 'Schläge', full.length ? num(total) : '–'), full.length && pars && figure('Zum Par', toPar(total - sum(full.map((c) => c.par)))), figure(round.score ? 'Gezählt' : 'Bestätigt', `${full.length - open.length} von ${cells.length}`)].filter(Boolean));
    list.replaceChildren(...cells.map((c) => h('li', null, h('button', { class: 'bahn-knopf', type: 'button', disabled: !known.has(c.ref), onclick: () => onHole(c.ref) }, h('b', null, `Bahn ${c.ref}`), h('small', null, [c.par && `Par ${c.par}`, c.seconds && `${clock(c.seconds)} min`].filter(Boolean).join(', '))), h('span', { class: 'note' }, status(c)), stepper(score, round, c, changed, 'karte'))));
    foot.replaceChildren(...(open.length ? [h('button', { class: 'knopf', type: 'button', onclick: () => { score.save(round, Object.fromEntries(open.map((c) => [c.ref, c.n]))); changed(); } }, open.length === 1 ? 'Die offene Schätzung bestätigen' : `Alle ${open.length} offenen Schätzungen bestätigen`)] : []));
    setStatus();
  }
  refresh();
  const el = h('section', { class: 'tile w12 scorekarte' }, h('header', null, h('div', null, h('h2', null, 'Scorekarte'), h('p', { class: 'note' }, round.score ? 'Mit deiner Uhr gezählt. Mit Plus und Minus kannst du jede Bahn korrigieren.' : 'Geschätzt aus Halten und Schrittfrequenz, dazu Par und Handicap. Für das Grün sind zwei Putts angenommen.'))),
    h('div', { class: 'tile-body' }, h('div', { class: 'oben' }, sums, h('div', { class: 'felder' }, h('label', null, 'Wie viele wart ihr?', mates), h('label', null, 'Aktuelles Handicap', hcp))), wrong, list, foot, saved));
  return { el, refresh, status: setStatus };
}

/** Eintrag und Historie einer Bahn für die Detailansicht */
export function holePanel(score, round, ref, changed) {
  const now = score.cell(round, ref), all = score.rounds.map((a) => ({ a, c: score.cell(a, ref) })).filter((x) => x.c.n !== null), sure = all.filter((x) => x.c.ok).map((x) => x.c.n), last = all.slice(0, 20).reverse();
  return [
    h('div', { class: 'eintrag' }, h('div', null, h('h3', null, `Deine Schläge am ${dFull(round.date)}`), h('p', { class: 'note' }, status(now))), stepper(score, round, now, changed, 'bahn')),
    h('div', { class: 'historie' }, h('h3', null, `Historie von Bahn ${ref}`),
      all.length ? h('div', { class: 'zahlen' }, figure('Runden', num(all.length)), sure.length > 0 && figure('Schnitt', num(mean(sure), 1)), sure.length > 0 && figure('Bestes Ergebnis', num(Math.min(...sure)))) : h('p', { class: 'note' }, 'Noch keine Runde mit einem Wert für diese Bahn.'),
      all.length > 0 && !sure.length && h('p', { class: 'note' }, 'Schnitt und bestes Ergebnis erscheinen, sobald du Werte gezählt oder bestätigt hast.'),
      last.length > 2 && columnChart({ label: `Schläge auf Bahn ${ref}`, height: 110, fmt: (v) => num(v), columns: last.map(({ a, c }) => ({ title: dFull(a.date), tick: `${Number(a.date.slice(8))}.${Number(a.date.slice(5, 7))}.`, parts: [{ name: c.watch ? 'Gezählt' : c.ok ? 'Bestätigt' : 'Geschätzt', color: c.ok ? '#ffcf33' : '#7d6a43', value: c.n }] })) }),
      all.length > 0 && h('div', { class: 'tile-table', tabindex: '0', role: 'region', 'aria-label': `Historie von Bahn ${ref}` }, dataTable(['Datum', 'Schläge', 'Zum Par', 'Stand'], all.map(({ a, c }) => [dFull(a.date), c.n, c.par ? toPar(c.n - c.par) : '–', c.watch ? 'gezählt' : c.ok ? 'bestätigt' : 'geschätzt'])))),
  ];
}
