import { h, s, icon, tile, empty, dataTable, legend } from '../dom.js';
import { showTip, hideTip, columnChart } from '../charts.js';
import { clock, dShort, dFull, dur, km, num } from '../format.js';
import { projector } from '../golf.js';
import { courseCanvas, smoothPath } from '../karte.js';
import { mean, sum } from '../metrics.js';
import { head, figure, segment } from './teile.js';
import { fetchImage } from '../store.js';
import { schwung } from './schwung.js';
import { range } from './range.js';
import { holePanel, scorecard, scoring } from './scorekarte.js';

/** Zeichnet den Platz aus seinen Flächen, längere Seite waagerecht, darüber die Spur.
    Mit `hole` nur diese Bahn, gedreht wie auf den Bahnbildern: Abschlag unten, Grün oben. */
export function golfMap(course, track, { hole, onHole, stops } = {}) {
  const raw = projector(course.outlines[0][0]), o = course.outlines.flat().map(raw), size = (k) => Math.max(...o.map((p) => p[k])) - Math.min(...o.map((p) => p[k]));
  let angle = size(1) > size(0) ? -Math.PI / 2 : 0;
  if (hole) { const a = raw(hole.line[0]), b = raw(hole.line.at(-1)); angle = -Math.PI / 2 - Math.atan2(b[1] - a[1], b[0] - a[0]); }
  const co = Math.cos(angle), si = Math.sin(angle), P = (p) => { const [x, y] = raw(p); return [x * co - y * si, x * si + y * co]; };
  const pad = hole ? 40 : 25, q = (hole ? hole.line : course.outlines.flat()).map(P), min = (i) => Math.min(...q.map((p) => p[i])) - pad, max = (i) => Math.max(...q.map((p) => p[i])) + pad;
  let x0 = min(0), W = max(0) - x0; const y0 = min(1), H = max(1) - y0;
  if (hole && W < H * 0.6) { x0 -= (H * 0.6 - W) / 2; W = H * 0.6; }
  const k = (hole ? 600 : 1000) / W;
  const w = hole ? 600 : 1000, hh = Math.round(H * k), Q = (p) => { const [x, y] = P(p); return [(x - x0) * k, (y - y0) * k]; };
  const d = (l) => `M${l.map(Q).map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
  const g = (cls, lists) => s('path', { class: cls, d: lists.map(d).join('') });
  const svg = s('svg', { viewBox: `0 0 ${w} ${hh}`, role: onHole ? 'group' : 'img', 'aria-label': `${hole ? `Bahn ${hole.ref}` : 'Platzplan'} ${course.name}${track ? ' mit deiner Spur' : ''}` });
  const el = h('div', { class: `karte${hole ? ' nah' : ''}`, style: { '--form': `${w}/${hh}` } }, courseCanvas(course, Q, w, hh, k, { hole }), svg);
  if (course.waterGuess.length) svg.append(s('path', { class: 'geschaetzt', d: course.waterGuess.map((l) => smoothPath(l.map(Q))).join('') }));
  svg.append(g('bahn', (hole ? [hole] : course.holes).map((x) => x.line)));
  if (track) {
    svg.append(g('spur', [track]), g('spur oben', [track]));
    if (!hole) { const [a, b] = Q(track[0]), [c, e] = Q(track.at(-1)); svg.append(s('circle', { class: 'anfang', cx: a, cy: b, r: 5 }), s('circle', { class: 'ende', cx: c, cy: e, r: 5 })); }
  }
  for (const x of hole ? [hole] : course.holes) { const [a, b] = Q(x.line.at(-1)), f = hole ? 1.9 : 1; svg.append(s('g', { class: 'fahne', transform: `translate(${a.toFixed(1)} ${b.toFixed(1)}) scale(${f})` }, s('ellipse', { cx: 3, cy: 1, rx: 4, ry: 1.2 }), s('path', { class: 'stock', d: 'M0 0V-15' }), s('path', { class: 'tuch', d: 'M0-15 9-12 0-9Z' }))); }
  stops?.forEach((x, i) => { const [a, b] = Q(x.at); svg.append(s('g', { class: 'halt' }, s('circle', { cx: a.toFixed(1), cy: b.toFixed(1), r: 13 }), s('text', { x: a.toFixed(1), y: b.toFixed(1) }, x.n ?? i + 1))); });
  const m = hole ? 50 : 200; svg.append(s('g', { class: 'massstab', transform: `translate(18 ${hh - 18})` }, s('path', { d: `M0-5V0H${(m * k).toFixed(1)}V-5` }), s('text', { x: (m * k) / 2, y: -11 }, `${m} m`)));
  if (hole) return el;
  for (const x of course.holes) {
    const [cx, cy] = Q(x.line[0]);
    const mark = s('g', onHole && { class: 'nr', 'data-ref': x.ref, role: 'button', tabindex: '0', 'aria-label': `Bahn ${x.ref} zeigen`, onclick: () => onHole(x.ref), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onHole(x.ref); } } }, s('circle', { class: 'knopfrund', cx, cy, r: 12 }), s('text', { x: cx, y: cy }, x.ref));
    mark.addEventListener('pointermove', (e) => showTip(e.clientX, e.clientY, `Bahn ${x.ref}`, [x.par && { value: String(x.par), name: 'Par' }, x.lengthM && { value: `${num(x.lengthM)} m`, name: 'Länge' }].filter(Boolean))); mark.addEventListener('pointerleave', hideTip); svg.append(mark);
  }
  return el;
}

/** Eine Bahn im Detail: Bild des Clubs neben dem Ausschnitt aus dem Plan */
function holeTile(course, map, stats, round, ref, panel) {
  const { track } = round;
  const title = h('h2'), facts = h('div', { class: 'zahlen' }), views = h('div', { class: 'bahnbild' }), own = h('div'), past = h('div'), fill = (n) => { const [entry, history] = panel(n); own.replaceChildren(entry); past.replaceChildren(history); }, refs = course.holes.map((x) => x.ref);
  let at = ref;
  const step = (d) => h('button', { class: 'icon-btn', type: 'button', 'aria-label': d < 0 ? 'Vorige Bahn' : 'Nächste Bahn', onclick: () => show(refs[(refs.indexOf(at) + d + refs.length) % refs.length]) }, icon(d < 0 ? 'links' : 'rechts', 18));
  const pick = h('select', { 'aria-label': 'Bahn wählen', style: { width: 'auto' }, onchange: () => show(Number(pick.value)) }, refs.map((r) => h('option', { value: r }, `Bahn ${r}`)));
  function show(n) {
    pick.value = n;
    at = n; const x = course.holes.find((c) => c.ref === n), st = stats?.find((c) => c.ref === n);
    title.textContent = `Bahn ${n}`;
    facts.replaceChildren(...[x.par && figure('Par', num(x.par)), x.hcp && figure('Vorgabe', num(x.hcp)), x.lengthM && figure('Länge', num(x.lengthM), 'm'), st?.played && st.seconds && figure('Deine Zeit', clock(st.seconds), 'min')].filter(Boolean));
    const marks = round.score?.marks.filter((m) => m.ref === n) ?? [];
    const plan = h('figure', null, golfMap(course, track, { hole: x, stops: marks.length ? marks : st?.played && !round.score ? st.visit.stops : null }), h('figcaption', null, marks.length ? 'Plan mit deiner Spur. Die Nummern sind deine gezählten Schläge.' : st?.played && !round.score && st.visit.stops.length ? 'Plan mit deiner Spur. Die Nummern sind Stellen, an denen du stehen geblieben bist.' : 'Plan mit deiner Spur'));
    views.replaceChildren(plan); fill(n);
    if (x.image) {
      const box = h('div', { class: 'laden' }, 'Bild wird geladen'); views.prepend(h('figure', null, box, h('figcaption', null, 'Bild des Golfclubs')));
      fetchImage(x.image).then((src) => box.replaceWith(h('img', { src, alt: `Bahn ${n} von oben, gezeichnet vom Golfclub` })), () => { box.textContent = 'Das Bild konnte nicht geladen werden.'; });
    }
    for (const g of map.querySelectorAll('.nr')) { g.classList.toggle('an', Number(g.dataset.ref) === n); g.setAttribute('aria-pressed', String(Number(g.dataset.ref) === n)); }
  }
  show(ref);
  const el = h('section', { class: 'tile w12 bahn-kachel' }, h('header', null, h('div', { 'aria-live': 'polite' }, title), h('div', { class: 'wahl' }, step(-1), pick, step(1))), h('div', { class: 'tile-body' }, facts, own, views, past));
  return { el, refresh: () => fill(at), show: (n) => { show(n); el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); } };
}

let picked = null, bereich = 'runden';
export function golf(ctx) {
  const wahl = segment('Golfbereich', [['runden', 'Runden'], ['range', 'Driving Range'], ['schwung', 'Schwunganalyse']], bereich, (v) => { bereich = v; ctx.render(); });
  if (bereich === 'schwung') { ctx.fuss = 'Diese Auswertung ersetzt keinen Trainer. Wenn eine Übung Schmerzen macht, lass sie weg.'; return [head('Schwunganalyse', 'Wähle ein Video aus und sieh dir deinen Schwung Bild für Bild an, mit Tempo, Körperhaltung und passenden Übungen.', wahl), schwung()]; }
  if (bereich === 'range') return range(ctx, wahl);
  const rounds = ctx.data.activities.filter((a) => a.sport === 'golf' && !a.shots), mapped = rounds.filter((a) => a.courseId), shown = rounds.filter((a) => a.courseId || a.score), round = shown.find((a) => a.id === picked) || shown[0];
  if (!round) return [head('Noch keine Golfrunde erkannt', 'Zeichne deine Runde mit der Golf-App auf der Uhr oder als Wanderung auf. Liegt sie auf einem Golfplatz, wird der Platzplan beim nächsten Abruf automatisch gezeichnet und deine Runde erscheint hier.', wahl),
    ctx.data.courses.length ? h('div', { class: 'grid' }, ctx.data.courses.map((c) => tile(c.name, { span: 'w12' }, golfMap(c), c.source && h('p', { class: 'note' }, c.source)))) : null];

  const course = ctx.data.courses.find((c) => c.id === round.courseId) ?? null, score = scoring(ctx, course, shown.filter((a) => a.courseId === round.courseId)), holes = score.stats(round), played = holes.filter((x) => x.played), cut = `${Number(ctx.today.slice(0, 4))}-01-01`, year = mapped.filter((a) => a.date >= cut), other = rounds.filter((a) => !a.courseId && !a.score && a.date >= cut).length;
  const names = new Map(ctx.data.courses.map((c) => [c.id, c.name])), platz = new Set(shown.map((a) => a.courseId)).size > 1 ? (a) => names.get(a.courseId) ?? 'ohne Platzplan' : null;
  const timed = played.filter((x) => x.seconds);
  let detail; const map = course && golfMap(course, round.track, { onHole: (n) => detail?.show(n) });
  if (course?.holes.length) detail = holeTile(course, map, holes, round, (played[0] || course.holes.find((x) => round.score?.card[x.ref - 1]) || course.holes[0]).ref, (n) => holePanel(score, round, n, changed));
  const card = scorecard(ctx, score, round, { onHole: (n) => detail?.show(n), changed });
  function changed() { card?.refresh(); detail?.refresh(); }
  ctx.stopBook = ctx.book.onChange((data) => { if (data) { score.reset(); changed(); } else card?.status(); });
  return [
    head(`${year.length === 1 ? '1 Golfrunde' : `${year.length} Golfrunden`} auf dem Platz in diesem Jahr`, `${year.length ? `${km(sum(year.map((a) => a.distanceM)), 0)} zu Fuß, im Schnitt ${dur(mean(year.map((a) => a.durationS)))} pro Runde. ` : ''}${other ? `Dazu ${other} Golfeinheiten ohne GPS-Spur.` : ''}`, wahl,
      h('select', { 'aria-label': 'Runde', style: { width: 'auto' }, onchange: (e) => { picked = e.target.value; ctx.render(); } }, shown.slice(0, 60).map((a) => h('option', { value: a.id, selected: a === round }, `${dFull(a.date)}, ${platz ? platz(a) : km(a.distanceM)}`)))),
    h('div', { class: 'grid' },
      course && tile(course.name, { span: 'w8', note: `Deine Spur vom ${dFull(round.date)}`, legend: legend([{ name: 'Deine Spur', color: 'var(--spur)', line: true }, { name: 'Fairway', color: '#64a044' }, { name: 'Grün', color: '#a5d774' }, { name: 'Bunker', color: '#ecd9a6' }, { name: 'Wasser', color: '#1d6c8b' }]) }, map, !course.holes.length ? h('p', { class: 'note' }, 'Für diesen Platz sind in OpenStreetMap noch keine Bahnen eingezeichnet. Deshalb gibt es hier nur die Übersicht und keine Auswertung je Bahn.') : course.waterGuess.length ? h('p', { class: 'note' }, 'Tippe auf eine Nummer für die Bahn im Detail. Fein gestrichelte Teiche sind nur ungefähr eingezeichnet.') : h('p', { class: 'note' }, 'Tippe auf eine Nummer für die Bahn im Detail.'), course.note && h('p', { class: 'note' }, course.note), course.source && h('p', { class: 'note' }, `Plan: ${course.source}`, course.website && [' ', h('a', { href: course.website, target: '_blank', rel: 'noopener noreferrer' }, 'Webseite des Clubs')])),
      tile('Diese Runde', { span: course ? undefined : 'w8', note: course ? 'Automatisch auf dem Platz erkannt' : 'Diese Runde lag auf keinem bekannten Golfplatz, deshalb gibt es keinen Plan.' }, h('div', { class: 'zahlen' }, figure('Bahnen', num(round.score ? round.score.card.filter(Boolean).length : played.length)), figure('Dauer', dur(round.durationS).replace(' h', ''), 'h'), figure('Strecke', num(round.distanceM / 1000, 1), 'km')),
        course?.holes.length > 0 && h('div', { class: 'tile-table', style: { 'max-height': '520px' }, tabindex: '0', role: 'region', 'aria-label': 'Bahnen' }, dataTable(['Bahn', 'Par', 'Länge', 'Zeit'], (played.length ? played : holes).map((x) => [x.ref, x.par ?? '–', `${num(x.lengthM)} m`, x.played && x.seconds ? clock(x.seconds) : '–'])))),
      card?.el, detail?.el,
      course?.holes.length > 0 && tile('Zeit pro Bahn', { span: 'w8', note: 'Minuten vom Abschlag bis zum Verlassen der Bahn, geschätzt aus der Spur' }, timed.length ? columnChart({ label: 'Zeit pro Bahn', height: 130, fmt: (v, axis) => (axis === true ? num(v) : `${num(v, 1)} min`), columns: timed.map((x) => ({ title: `Bahn ${x.ref}${x.par ? `, Par ${x.par}` : ''}`, tick: String(x.ref), parts: [{ name: 'Zeit', color: '#ffcf33', value: x.seconds / 60 }] })) }) : empty('Diese Aufzeichnung enthält keine Zeiten.')),
      tile('Deine Runden', {}, h('div', { class: 'liste' }, rounds.slice(0, 8).map((a) => h('button', { class: 'zeile', type: 'button', 'aria-pressed': String(a === round), onclick: () => { if (a.courseId || a.score) { picked = a.id; ctx.render(); } else ctx.openActivity(a); } }, h('span', { class: 'dot', style: { background: '#ffcf33' } }), h('span', { class: 'titel' }, dFull(a.date), !a.courseId && !a.score ? h('small', null, 'ohne GPS-Spur') : platz && h('small', null, platz(a))), h('span', { class: 'r' }, km(a.distanceM)), h('span', { class: 'r' }, dur(a.durationS))))))),
  ];
}
