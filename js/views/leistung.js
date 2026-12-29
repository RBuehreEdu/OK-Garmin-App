import { h, tile, legend, empty } from '../dom.js';
import { timeChart, columnChart } from '../charts.js';
import { addDays, clock, dShort, dFull, dMonthShort, dur, km, num, pace, SPORTS, signed } from '../format.js';
import { hrZones, isNum, raceTime, sum } from '../metrics.js';
import { head, rangePicker, bars, figure, sportParts, ZONE_COLORS } from './teile.js';

const RACES = [['5 km', 5000], ['10 km', 10000], ['Halbmarathon', 21097.5], ['Marathon', 42195]];
export function leistung(ctx) {
  const { data, today } = ctx, days = ctx.inRange(data.days), acts = ctx.inRange(data.activities), vo2 = data.days.map((d) => d.vo2maxRun), now = vo2.findLast(isNum), old = days.map((d) => d.vo2maxRun).find(isNum);
  const zones = [0, 1, 2, 3, 4].map((i) => sum(acts.map((a) => a.zones?.[i]))), zt = sum(zones), z = hrZones(data.profile), easy = zt ? ((zones[0] + zones[1]) / zt) * 100 : null;
  const year = Number(today.slice(0, 4)), months = [];
  for (let i = 11, y = year, m = Number(today.slice(5, 7)); i >= 0; i--) { const t = new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 7); months.push(t); }
  const best = (label, list, key, text) => { const a = list.filter((x) => isNum(key(x))).sort((p, q) => key(q) - key(p))[0]; return a && [label, text(a), a]; };
  const run = data.activities.filter((a) => a.sport === 'laufen'), bike = data.activities.filter((a) => a.sport === 'rad'), swim = data.activities.filter((a) => a.sport === 'schwimmen');
  const speed = (min) => (a) => (a.distanceM >= min ? a.distanceM / a.durationS : null);
  const tops = [best('Längster Lauf', run, (a) => a.distanceM, (a) => km(a.distanceM)), best('Schnellster Lauf ab 5 km', run, speed(5000), pace), best('Schnellster Lauf ab 10 km', run, speed(10000), pace), best('Längste Radfahrt', bike, (a) => a.distanceM, (a) => km(a.distanceM)), best('Schnellste Radfahrt ab 20 km', bike, speed(20000), pace), best('Weiteste Schwimmeinheit', swim, (a) => a.distanceM, (a) => `${num(a.distanceM)} m`), best('Höchste Belastung', data.activities, (a) => a.load, (a) => num(a.load))].filter(Boolean);
  // Wirkungsgrad: Meter pro Herzschlag bei ruhigen Läufen
  const eff = acts.filter((a) => a.sport === 'laufen' && a.avgHr && a.distanceM > 3000).toReversed(), effDates = eff.map((a) => a.date);
  return [
    head(isNum(now) ? `VO₂max ${num(now, 1)}${isNum(old) ? `, das sind ${signed(now - old, 1)} in ${ctx.rangeName}` : ''}` : 'Leistung', easy !== null ? `${num(easy)} % deiner Trainingszeit war ruhig (Zone 1 und 2). Für Ausdauer gelten etwa 80 % als guter Richtwert.` : null, rangePicker(ctx)),
    h('div', { class: 'grid' },
      tile('VO₂max', { span: 'w8', note: 'Schätzung deiner Uhr in ml/kg/min', legend: legend([{ name: 'Laufen', color: SPORTS.laufen.color, line: true }, { name: 'Radfahren', color: SPORTS.rad.color, line: true }]), table: () => ({ head: ['Tag', 'Laufen', 'Radfahren'], rows: days.toReversed().map((d) => [dShort(d.date), num(d.vo2maxRun, 1), num(d.vo2maxBike, 1)]) }) },
        timeChart({ label: 'VO2max im Verlauf', dates: days.map((d) => d.date), panels: [{ height: 220, fmt: (v) => num(v, 1), series: [{ name: 'Laufen', color: SPORTS.laufen.color, values: days.map((d) => d.vo2maxRun) }, { name: 'Radfahren', color: SPORTS.rad.color, values: days.map((d) => d.vo2maxBike) }] }] })),
      tile('Mögliche Laufzeiten', { note: 'Aus der VO₂max berechnet. Setzt Training für die Strecke voraus.' }, isNum(now) ? h('dl', { class: 'warum' }, RACES.map(([n, m]) => { const t = raceTime(now, m); return h('div', null, h('dt', null, n), h('dd', null, h('b', null, clock(t)), h('span', { class: 'note' }, `  ${clock(t / (m / 1000))} /km`))); })) : empty('Dafür braucht es einen VO₂max-Wert.')),
      tile('Trainingszeit nach Pulszonen', { span: 'w6', note: 'Alle Sportarten im Zeitraum' }, zt ? bars(zones.map((v, i) => ({ name: z ? `Zone ${i + 1}, ${z[i].lo} bis ${z[i].hi}` : `Zone ${i + 1}`, value: v, color: ZONE_COLORS[i], text: `${num((v / zt) * 100)} %` }))) : empty('Keine Pulsdaten in diesem Zeitraum.')),
      tile('Trainingszeit pro Monat', { span: 'w6', note: 'Stunden, letzte 12 Monate', legend: legend(Object.entries(SPORTS).map(([, s]) => ({ name: s.name, color: s.color }))), table: () => ({ head: ['Monat', 'Stunden'], rows: months.toReversed().map((m) => [`${dMonthShort(`${m}-01`)} ${m.slice(0, 4)}`, num(sum(data.activities.filter((a) => a.date.startsWith(m)).map((a) => a.durationS)) / 3600, 1)]) }) },
        columnChart({ label: 'Trainingsstunden pro Monat', height: 160, fmt: (v, axis) => (axis === true ? num(v) : `${num(v, 1)} h`), columns: months.map((m, i) => { const by = {}; for (const a of data.activities) if (a.date.startsWith(m)) by[a.sport] = (by[a.sport] || 0) + a.durationS / 3600; return { title: `${dMonthShort(`${m}-01`)} ${m.slice(0, 4)}`, tick: dMonthShort(`${m}-01`), soft: i === 11, parts: sportParts(by) }; }) })),
      tile('Laufökonomie', { span: 'w6', note: 'Meter pro Herzschlag. Steigt der Wert, läufst du bei gleichem Puls schneller.', table: () => ({ head: ['Tag', 'Meter pro Schlag'], rows: eff.toReversed().map((a) => [dShort(a.date), num(a.distanceM / ((a.durationS / 60) * a.avgHr), 2)]) }) },
        eff.length > 2 ? timeChart({ label: 'Meter pro Herzschlag', dates: effDates, panels: [{ height: 150, fmt: (v) => num(v, 2), series: [{ name: 'Meter pro Schlag', color: SPORTS.laufen.color, values: eff.map((a) => a.distanceM / ((a.durationS / 60) * a.avgHr)) }] }] }) : empty('Dafür braucht es mindestens drei Läufe im Zeitraum.')),
      tile('Bestwerte', { span: 'w6', note: 'Aus allen geladenen Einheiten' }, h('div', { class: 'liste' }, tops.length ? tops.map(([l, v, a]) => h('button', { class: 'zeile', type: 'button', onclick: () => ctx.openActivity(a) }, h('span', { class: 'dot', style: { background: SPORTS[a.sport].color } }), h('span', { class: 'titel' }, l, h('small', null, dFull(a.date))), h('b', null, v))) : empty('Noch keine Einheiten vorhanden.')))),
  ];
}
