import { h, tile, legend, empty } from '../dom.js';
import { timeChart, columnChart, donut, spark } from '../charts.js';
import { addDays, dShort, dFull, dur, num, signed, dLong, diffDays, units } from '../format.js';
import { baseline, formState, isNum, mean, weekly, sum } from '../metrics.js';
import { head, rangePicker, figure, stand, activityRow, bySport, sportParts } from './teile.js';

const WEISS = '#f1f5fb', HELLBLAU = '#4fb4ff', GELB = '#ffcf33';

export function fitnessTile(ctx, span = 'w8') {
  const fit = ctx.inRange(ctx.fit), now = ctx.fit.at(-1);
  return tile('Fitness, Ermüdung und Form', { span, note: 'Aus der Belastung deiner Einheiten berechnet',
    table: () => ({ head: ['Tag', 'Belastung', 'Fitness', 'Ermüdung', 'Form'], rows: fit.toReversed().map((d) => [dShort(d.date), num(d.load), num(d.ctl, 1), num(d.atl, 1), signed(d.form, 1)]) }) },
  h('div', { class: 'zahlen' }, figure('Fitness (42 Tage)', num(now.ctl), null, WEISS), figure('Ermüdung (7 Tage)', num(now.atl), null, HELLBLAU), figure('Form', signed(now.form, 1), null, GELB)),
  timeChart({ label: 'Verlauf von Fitness, Ermüdung und Form', dates: fit.map((d) => d.date), panels: [
    { height: 170, series: [{ name: 'Ermüdung', color: HELLBLAU, values: fit.map((d) => d.atl) }, { name: 'Fitness', color: WEISS, values: fit.map((d) => d.ctl) }] },
    { height: 78, zero: true, fmt: (v) => signed(v), series: [{ name: 'Form', color: GELB, values: fit.map((d) => d.form), area: true, fmt: (v) => signed(v, 1) }] }] }));
}

export function sentence(ctx) {
  const now = ctx.fit.at(-1), before = ctx.fit.at(-15) || ctx.fit[0], d = now.ctl - before.ctl;
  const verb = d > 2 ? `steigt auf ${num(now.ctl)}` : d < -2 ? `sinkt auf ${num(now.ctl)}` : `hält sich bei ${num(now.ctl)}`;
  return [`Deine Fitness ${verb}. `, h('span', null, `Form ${formState(now.form).word} mit ${signed(now.form, 1)}.`)];
}

export function uebersicht(ctx) {
  const { data, plan, settings, today } = ctx, acts = ctx.inRange(data.activities), last = data.days.at(-1);
  const split = bySport(acts, (a) => a.durationS).map((p) => ({ ...p, text: dur(p.value) }));
  const weeks = weekly(data.activities, addDays(today, -Math.max(83, Math.min(ctx.range, 180))), today, (a) => a.load), avg = mean(weeks.slice(0, -1).map((w) => w.total));
  // Bei einer Woche zeigt das Diagramm einzelne Tage statt Wochen
  const daily = ctx.range === 7, loads = daily ? Array.from({ length: 7 }, (_, i) => { const day = addDays(today, i - 6), by = {}; for (const a of data.activities) if (a.date === day) by[a.sport] = (by[a.sport] || 0) + (a.load || 0); return { day, total: sum(Object.values(by)), bySport: by }; }) : weeks.map((w) => ({ ...w, day: w.week }));
  const t = plan.week[0], left = settings.date ? diffDays(today, settings.date) : null;
  const vital = (label, key, unit, digits, good) => {
    const vals = data.days.slice(-14).map((d) => d[key]), b = baseline(data.days.map((d) => d[key])).at(-1), v = last[key];
    const state = !isNum(v) ? ['keine Daten für heute', 'info'] : !b ? ['noch kein Normalbereich', 'info'] : v < b.lo ? ['unter deinem Normalbereich', good === 'low' ? 'good' : 'warn'] : v > b.hi ? ['über deinem Normalbereich', good === 'low' ? 'warn' : 'good'] : ['in deinem Normalbereich', 'good'];
    return h('div', null, h('span', null, label), h('p', { class: 'zahl' }, key === 'sleepS' ? dur(v).replace(' h', '') : num(v, digits), h('small', null, unit)), stand(...state), spark(vals, GELB));
  };
  return [
    head(sentence(ctx), `${dLong(today)}. ${units(acts.length)} und ${dur(sum(acts.map((a) => a.durationS)))} Training in diesem Zeitraum.${left > 0 ? ` Noch ${left} Tage bis ${plan.goal.name}.` : ` Ziel: ${plan.goal.name}.`}`, rangePicker(ctx)),
    h('div', { class: 'grid' },
      fitnessTile(ctx),
      tile('Letzte Einheiten', { span: 'hoch', note: 'Rechts die Belastung' }, h('div', { class: 'liste' }, data.activities.length ? data.activities.slice(0, 11).map((a) => activityRow(a, ctx)) : empty('Noch keine Einheiten vorhanden.')), h('a', { class: 'knopf still', href: '#aktivitaeten' }, 'Alle Aktivitäten')),
      tile('Aufteilung nach Sportart', { note: 'Trainingszeit im Zeitraum', table: () => ({ head: ['Sportart', 'Zeit'], rows: split.map((p) => [p.name, p.text]) }) },
        split.length ? h('div', { class: 'ring-row' }, donut({ parts: split, center: num(sum(split.map((p) => p.value)) / 3600), sub: 'Stunden', label: 'Trainingszeit nach Sportart' }),
          h('ul', null, split.map((p) => h('li', null, h('span', { class: 'key', style: { background: p.color } }), p.name, h('b', null, p.text), h('span', null, `${num((p.value / sum(split.map((x) => x.value))) * 100)} %`))))) : empty('Keine Einheiten in diesem Zeitraum.')),
      tile(daily ? 'Belastung pro Tag' : 'Belastung pro Woche', { note: daily ? `${num(sum(loads.map((d) => d.total)))} in den letzten 7 Tagen` : `Im Schnitt ${num(avg)} pro Woche`, table: () => ({ head: [daily ? 'Tag' : 'Woche ab', 'Belastung'], rows: loads.toReversed().map((w) => [dShort(w.day), num(w.total)]) }) },
        h('div', { class: 'zahlen' }, figure('Diese Woche', num(weeks.at(-1).total), `Ziel ${num(plan.target)}`)),
        columnChart({ label: `Belastung pro ${daily ? 'Tag' : 'Woche'} nach Sportart`, height: 118, columns: loads.map((w, i) => ({ title: daily ? dShort(w.day) : `Woche ab ${dShort(w.day)}`, tick: dShort(w.day), soft: !daily && i === loads.length - 1, parts: sportParts(w.bySport) })) })),
      tile('Dein Körper heute', { span: 'w8', note: 'Kurve: letzte 14 Tage' }, h('div', { class: 'vital' }, vital('Schlaf', 'sleepS', 'h', 0), vital('HRV in der Nacht', 'hrv', 'ms', 0), vital('Ruhepuls', 'restHr', 'Schläge/min', 0, 'low'), vital('Body Battery, Höchstwert', 'bbHigh', 'von 100', 0))),
      tile(t.type === 'ruhe' ? 'Heute: Ruhetag' : `Heute: ${t.name}`, { note: t.reason }, t.type === 'ruhe' ? null : h('div', { class: 'zahlen' }, figure('Dauer', num(t.minutes), 'min'), figure('Belastung', num(t.load))), h('a', { class: 'knopf haupt', href: '#training' }, 'Trainingsplan ansehen')),
    ),
  ];
}
