// Driving Range: Schlag für Schlag, Verlauf über die Einheiten und Vergleich mit dir selbst
import { h, tile, empty, dataTable } from '../dom.js';
import { columnChart } from '../charts.js';
import { clock, dFull, dShort, dur, num } from '../format.js';
import { isNum, sum } from '../metrics.js';
import { IDEAL, WERTE, average, findings, spread, thirds } from '../range.js';
import { head, figure } from './teile.js';

const FARBE = '#d28e05', FARBE2 = '#6fb0fb';
const show = (w, v, unit = true) => (isNum(v) ? `${num(v * (w.scale || 1), w.digits)}${unit ? w.unit : ''}` : '–');
const W = Object.fromEntries(WERTE.map((w) => [w.key, w]));

let picked = null;
export function range(ctx, wahl) {
  const all = ctx.data.activities.filter((a) => a.shots), one = all.find((a) => a.id === picked) || all[0];
  if (!one) return [head('Noch keine Einheit auf der Driving Range', 'Nimm deine Übungen mit der Uhren-App „Golf Driving Range Pro“ auf. Nach dem nächsten Abruf erscheinen die Schläge hier.', wahl)];
  const shots = one.shots, before = all.slice(all.indexOf(one) + 1), parts = thirds(shots), old = before.flatMap((a) => a.shots), year = all.filter((a) => a.date.slice(0, 4) === ctx.today.slice(0, 4));
  const perShot = (key) => columnChart({ label: `${W[key].name} je Schlag`, height: 130, fmt: (v, axis) => (axis === true ? num(v, key === 'tempo' ? 0 : W[key].digits) : show(W[key], v)), ref: key === 'tempo' ? { value: IDEAL, name: 'Ideal' } : null,
    columns: shots.map((x, i) => ({ title: `Schlag ${i + 1}, nach ${clock(x.t)} min`, tick: String(i + 1), parts: [{ name: W[key].name, color: key === 'tempo' ? FARBE2 : FARBE, value: x[key] }] })) });
  const trend = [...all].reverse().slice(-20), perDay = (key) => columnChart({ label: `${W[key].name} je Einheit`, height: 120, fmt: (v, axis) => (axis === true ? num(v) : show(W[key], v)), ref: key === 'tempo' ? { value: IDEAL, name: 'Ideal' } : null,
    columns: trend.map((a) => ({ title: `${dFull(a.date)}, ${a.shots.length} Schläge`, tick: dShort(a.date), soft: a !== one, parts: [{ name: W[key].name, color: key === 'tempo' ? FARBE2 : FARBE, value: average(a.shots, key) }] })) });
  ctx.fuss = 'Die Werte misst die Uhren-App „Golf Driving Range Pro“ an deinem Handgelenk. Ballflug, Schlagweite und Schläger zeichnet sie nicht auf.';
  return [
    head(`${year.length === 1 ? '1 Einheit' : `${year.length} Einheiten`} auf der Driving Range in diesem Jahr`, `${num(sum(year.map((a) => a.shots.length)))} Schläge, die deine Uhr einzeln vermessen hat.`, wahl,
      h('select', { 'aria-label': 'Einheit', style: { width: 'auto' }, onchange: (e) => { picked = e.target.value; ctx.render(); } }, all.slice(0, 60).map((a) => h('option', { value: a.id, selected: a === one }, `${dFull(a.date)}, ${a.shots.length} Schläge`)))),
    h('div', { class: 'grid' },
      tile('Diese Einheit', { note: dFull(one.date) }, h('div', { class: 'zahlen' }, figure('Schläge', num(shots.length)), figure('Dauer', num(one.durationS / 60), 'min'), figure('Swing Score', show(W.score, average(shots, 'score'))), figure('Tempo', show(W.tempo, average(shots, 'tempo'), false), ': 1')),
        h('ul', { class: 'punkte' }, findings(shots, before.map((a) => a.shots)).map((t) => h('li', null, t)))),
      tile('Schlag für Schlag', { span: 'w8', note: 'Oben der Swing Score, unten das Tempo', table: () => ({ head: ['Schlag', 'Zeit', ...WERTE.map((w) => w.name)], rows: shots.map((x, i) => [i + 1, clock(x.t), ...WERTE.map((w) => show(w, x[w.key]))]) }) }, perShot('score'), perShot('tempo')),
      tile('Alle Werte dieser Einheit', { span: 'w8', note: parts ? 'Anfang und Ende sind das erste und das letzte Drittel deiner Schläge' : null },
        h('div', { class: 'scroll' }, dataTable(['Wert', 'Schnitt', 'Schwankung', ...(parts ? ['Anfang', 'Ende'] : []), ...(old.length ? ['Davor'] : [])],
          WERTE.map((w) => [w.name, show(w, average(shots, w.key)), isNum(spread(shots, w.key)) ? `± ${show(w, spread(shots, w.key), false)}` : '–', ...(parts ? parts.map((p) => show(w, average(p, w.key))) : []), ...(old.length ? [show(w, average(old, w.key))] : [])]))),
        old.length ? h('p', { class: 'note' }, `„Davor“ ist der Schnitt aller ${num(old.length)} Schläge aus früheren Einheiten.`) : null),
      tile('Was die Werte bedeuten', {}, h('ul', { class: 'punkte' }, WERTE.map((w) => h('li', null, h('b', null, w.name), `: ${w.text}`)))),
      tile('Verlauf', { span: 'w8', note: 'Durchschnitt je Einheit, oben der Swing Score, unten das Tempo' }, trend.length > 1 ? [perDay('score'), perDay('tempo')] : empty('Ab der zweiten Einheit siehst du hier, wie sich deine Werte entwickeln.')),
      tile('Deine Einheiten', {}, h('div', { class: 'liste' }, all.slice(0, 8).map((a) => h('button', { class: 'zeile', type: 'button', 'aria-pressed': String(a === one), onclick: () => { picked = a.id; ctx.render(); } }, h('span', { class: 'dot', style: { background: FARBE } }), h('span', { class: 'titel' }, dFull(a.date)), h('span', { class: 'r' }, `${a.shots.length} Schläge`), h('span', { class: 'r' }, dur(a.durationS))))))),
  ];
}
