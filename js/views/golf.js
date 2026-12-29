import { h, s, tile, empty, dataTable, legend } from '../dom.js';
import { showTip, hideTip, columnChart } from '../charts.js';
import { clock, dShort, dFull, dur, km, num } from '../format.js';
import { LAYERS, projector, roundStats } from '../golf.js';
import { mean, sum } from '../metrics.js';
import { head, figure, segment } from './teile.js';
import { schwung } from './schwung.js';

/** Zeichnet den Platz aus seinen Flächen, längere Seite waagerecht, darüber die Spur */
export function golfMap(course, track) {
  const raw = projector(course.outlines[0][0]), o = course.outlines.flat().map(raw), size = (k) => Math.max(...o.map((p) => p[k])) - Math.min(...o.map((p) => p[k]));
  const turn = size(1) > size(0), P = (p) => { const [x, y] = raw(p); return turn ? [y, -x] : [x, y]; };
  const q = course.outlines.flat().map(P), x0 = Math.min(...q.map((p) => p[0])) - 25, y0 = Math.min(...q.map((p) => p[1])) - 25, W = Math.max(...q.map((p) => p[0])) - x0 + 25, H = Math.max(...q.map((p) => p[1])) - y0 + 25, k = 1000 / W;
  const d = (l, close) => `M${l.map(P).map(([x, y]) => `${((x - x0) * k).toFixed(1)} ${((y - y0) * k).toFixed(1)}`).join('L')}${close ? 'Z' : ''}`;
  const g = (cls, lists, close = true) => s('path', { class: cls, d: lists.map((l) => d(l, close)).join('') });
  const svg = s('svg', { viewBox: `0 0 1000 ${(H * k).toFixed(0)}`, class: 'karte', role: 'img', 'aria-label': `Platzplan ${course.name}${track ? ' mit deiner Spur' : ''}` }, g('aus', course.outlines));
  for (const l of ['woods', 'water', 'paths', 'fairways', 'tees', 'greens', 'bunkers']) if (course[l].length) svg.append(g(l, course[l], l !== 'paths'));
  svg.append(g('bahn', course.holes.map((x) => x.line), false));
  if (track) svg.append(g('spur', [track], false), g('spur oben', [track], false));
  for (const x of course.holes) {
    const [a, b] = P(x.line[0]), cx = (a - x0) * k, cy = (b - y0) * k;
    const mark = s('g', null, s('circle', { cx, cy, r: 13, fill: '#0b1a14', opacity: 0.85 }), s('text', { x: cx, y: cy }, x.ref));
    mark.addEventListener('pointermove', (e) => showTip(e.clientX, e.clientY, `Bahn ${x.ref}`, x.par ? [{ value: String(x.par), name: 'Par' }] : [])); mark.addEventListener('pointerleave', hideTip); svg.append(mark);
  }
  return svg;
}

let picked = null, bereich = 'runden';
export function golf(ctx) {
  const wahl = segment('Golfbereich', [['runden', 'Runden'], ['schwung', 'Schwunganalyse']], bereich, (v) => { bereich = v; ctx.render(); });
  if (bereich === 'schwung') { ctx.fuss = 'Diese Auswertung ersetzt keinen Trainer. Wenn eine Übung Schmerzen macht, lass sie weg.'; return [head('Schwunganalyse', 'Wähle ein Video aus und sieh dir deinen Schwung Bild für Bild an, mit Tempo, Körperhaltung und passenden Übungen.', wahl), schwung()]; }
  const rounds = ctx.data.activities.filter((a) => a.sport === 'golf'), mapped = rounds.filter((a) => a.courseId), round = mapped.find((a) => a.id === picked) || mapped[0];
  if (!round) return [head('Noch keine Golfrunde erkannt', 'Zeichne deine Runde wie gewohnt als Wanderung auf. Liegt sie auf einem hinterlegten Golfplatz, erscheint sie hier auf dem Platzplan.', wahl),
    ctx.data.courses.length ? h('div', { class: 'grid' }, ctx.data.courses.map((c) => tile(c.name, { span: 'w12' }, golfMap(c), c.source && h('p', { class: 'note' }, c.source)))) : null];

  const course = ctx.data.courses.find((c) => c.id === round.courseId), holes = roundStats(round.track, course), played = holes.filter((x) => x.played), cut = `${Number(ctx.today.slice(0, 4))}-01-01`, year = mapped.filter((a) => a.date >= cut), other = rounds.filter((a) => !a.courseId && a.date >= cut).length;
  const timed = played.filter((x) => x.seconds);
  return [
    head(`${year.length === 1 ? '1 Golfrunde' : `${year.length} Golfrunden`} auf dem Platz in diesem Jahr`, `${year.length ? `${km(sum(year.map((a) => a.distanceM)), 0)} zu Fuß, im Schnitt ${dur(mean(year.map((a) => a.durationS)))} pro Runde. ` : ''}${other ? `Dazu ${other} Golfeinheiten ohne GPS-Spur.` : ''}`, wahl,
      h('select', { 'aria-label': 'Runde', style: { width: 'auto' }, onchange: (e) => { picked = e.target.value; ctx.render(); } }, mapped.slice(0, 60).map((a) => h('option', { value: a.id, selected: a === round }, `${dFull(a.date)}, ${km(a.distanceM)}`)))),
    h('div', { class: 'grid' },
      tile(course.name, { span: 'w8', note: `Deine Spur vom ${dFull(round.date)}`, legend: legend([{ name: 'Deine Spur', color: '#ffd166', line: true }, { name: 'Fairway', color: '#2f6d47' }, { name: 'Grün', color: '#7fce86' }, { name: 'Bunker', color: '#e3d3a2' }, { name: 'Wasser', color: '#2f6fa8' }]) }, golfMap(course, round.track), course.source && h('p', { class: 'note' }, `Plan: ${course.source}`)),
      tile('Diese Runde', { note: 'Automatisch auf dem Platz erkannt' }, h('div', { class: 'zahlen' }, figure('Bahnen', num(played.length)), figure('Dauer', dur(round.durationS).replace(' h', ''), 'h'), figure('Strecke', num(round.distanceM / 1000, 1), 'km')),
        h('div', { class: 'tile-table', style: { 'max-height': '520px' }, tabindex: '0', role: 'region', 'aria-label': 'Bahnen' }, dataTable(['Bahn', 'Par', 'Länge', 'Zeit'], (played.length ? played : holes).map((x) => [x.ref, x.par ?? '–', `${num(x.lengthM)} m`, x.played && x.seconds ? clock(x.seconds) : '–'])))),
      tile('Zeit pro Bahn', { span: 'w8', note: 'Minuten vom Abschlag bis zum Verlassen der Bahn, geschätzt aus der Spur' }, timed.length ? columnChart({ label: 'Zeit pro Bahn', height: 130, fmt: (v, axis) => (axis === true ? num(v) : `${num(v, 1)} min`), columns: timed.map((x) => ({ title: `Bahn ${x.ref}${x.par ? `, Par ${x.par}` : ''}`, tick: String(x.ref), parts: [{ name: 'Zeit', color: '#d28e05', value: x.seconds / 60 }] })) }) : empty('Diese Aufzeichnung enthält keine Zeiten.')),
      tile('Deine Runden', {}, h('div', { class: 'liste' }, rounds.slice(0, 8).map((a) => h('button', { class: 'zeile', type: 'button', 'aria-pressed': String(a === round), onclick: () => { if (a.courseId) { picked = a.id; ctx.render(); } else ctx.openActivity(a); } }, h('span', { class: 'dot', style: { background: '#d28e05' } }), h('span', { class: 'titel' }, dFull(a.date), !a.courseId && h('small', null, 'ohne GPS-Spur')), h('span', { class: 'r' }, km(a.distanceM)), h('span', { class: 'r' }, dur(a.durationS))))))),
  ];
}
