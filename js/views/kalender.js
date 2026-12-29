import { h, tile, dot, icon, empty } from '../dom.js';
import { yearHeat } from '../charts.js';
import { addDays, dayRange, dLong, dMonth, dur, num, sportOf, weekStart, weekday, units } from '../format.js';
import { sum } from '../metrics.js';
import { head, activityRow } from './teile.js';

let month = null, picked = null;
export function kalender(ctx) {
  const { data, plan, today } = ctx;
  month ??= `${today.slice(0, 7)}-01`; picked ??= today;
  const byDay = Map.groupBy(data.activities, (a) => a.date), planned = new Map(plan.week.filter((s) => s.type !== 'ruhe').map((s) => [s.date, s]));
  const next = `${addDays(month, 32).slice(0, 7)}-01`, last = addDays(next, -1), days = dayRange(weekStart(month), addDays(weekStart(last), 6));
  const move = (m) => { month = m; ctx.render(); };
  const cells = [];
  for (let i = 0; i < days.length; i += 7) {
    const week = days.slice(i, i + 7);
    for (const d of week) {
      const acts = byDay.get(d) || [], p = !acts.length && planned.get(d);
      const chip = (name, color, plan_) => h('span', { class: `chip${plan_ ? ' plan' : ''}`, style: { '--c': color } }, dot(color), h('span', null, name));
      cells.push(h('button', { type: 'button', class: `tag${d.slice(0, 7) !== month.slice(0, 7) ? ' fremd' : ''}${d === today ? ' heute' : ''}`, 'aria-pressed': String(d === picked), 'aria-label': `${dLong(d)}${acts.length ? `, ${acts.map((a) => a.name).join(', ')}` : p ? `, geplant: ${p.name}` : ''}`, onclick: () => { picked = d; ctx.render(); } },
        h('span', { class: 'nr' }, Number(d.slice(8))), h('span', { class: 'chips' }, acts.slice(0, 3).map((a) => chip(a.name, sportOf(a.sport).color)), p && chip(p.name, sportOf(p.sport).color, true))));
    }
    const wa = week.flatMap((d) => byDay.get(d) || []);
    cells.push(h('div', { class: 'wsum' }, wa.length ? [h('b', null, dur(sum(wa.map((a) => a.durationS)))), `Belastung ${num(sum(wa.map((a) => a.load)))}`] : null));
  }
  const acts = byDay.get(picked) || [], body = data.days.find((d) => d.date === picked), p = !acts.length && planned.get(picked);
  const inMonth = data.activities.filter((a) => a.date >= month && a.date <= last);
  return [
    head(`${dMonth(month)}: ${units(inMonth.length)}, ${dur(sum(inMonth.map((a) => a.durationS)))}`),
    h('div', { class: 'grid' },
      h('section', { class: 'tile w8' }, h('header', null, h('div', { class: 'blatt' }, h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Voriger Monat', onclick: () => move(`${addDays(month, -1).slice(0, 7)}-01`) }, icon('links')), h('h2', null, dMonth(month)), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Nächster Monat', onclick: () => move(next) }, icon('rechts'))), h('button', { class: 'knopf still', type: 'button', onclick: () => { picked = today; move(`${today.slice(0, 7)}-01`); } }, 'Heute')),
        h('div', { class: 'monat' }, ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So', 'Woche'].map((t) => h('span', { class: 'wt' }, t)), cells)),
      tile(dLong(picked), { note: picked === today ? 'Heute' : null },
        acts.length ? h('div', { class: 'liste' }, acts.map((a) => activityRow(a, ctx))) : p ? h('div', null, h('p', null, `Geplant: ${p.name}, ${p.minutes} min`), h('p', { class: 'note' }, p.reason)) : empty(picked > today ? 'Noch nichts geplant.' : 'Kein Training an diesem Tag.'),
        body && h('dl', { class: 'warum' }, [['Schlaf', dur(body.sleepS)], ['HRV', num(body.hrv)], ['Ruhepuls', num(body.restHr)], ['Stress', num(body.stress)], ['Schritte', num(body.steps)], ['Gewicht', body.weight ? `${num(body.weight, 1)} kg` : '–']].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))))),
      tile('Dein Jahr', { span: 'w12', note: 'Tippe auf einen Tag, um ihn oben zu öffnen' }, yearHeat({ end: today, label: 'Belastung der letzten 12 Monate', values: new Map([...byDay].map(([d, l]) => [d, sum(l.map((a) => a.load))])), onPick: (d) => { picked = d; month = `${d.slice(0, 7)}-01`; ctx.render(); } }))),
  ];
}
