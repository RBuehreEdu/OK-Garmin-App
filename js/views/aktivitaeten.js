import { h, tile, dot, empty, icon } from '../dom.js';
import { SPORTS, sportOf, clock, dFull, dShort, dur, km, num, pace, units } from '../format.js';
import { sum, hrZones, isNum } from '../metrics.js';
import { head, rangePicker, figure, bars, ZONE_COLORS } from './teile.js';
import { golfMap } from './golf.js';

const state = { sport: 'alle', sort: 'date', desc: true, more: 40 };
const COLS = [['date', 'Datum'], ['name', 'Einheit'], ['durationS', 'Dauer'], ['distanceM', 'Strecke'], ['pace', 'Tempo', 'weg'], ['avgHr', 'Puls', 'weg'], ['ascentM', 'Höhenmeter', 'weg'], ['load', 'Belastung', 'weg']];

export function aktivitaeten(ctx) {
  const all = ctx.inRange(ctx.data.activities), used = Object.keys(SPORTS).filter((k) => all.some((a) => a.sport === k));
  if (state.sport !== 'alle' && !used.includes(state.sport)) state.sport = 'alle';
  const val = (a) => (state.sort === 'pace' ? (a.distanceM ? a.distanceM / a.durationS : -1) : state.sort === 'date' ? a.date + a.start : a[state.sort] ?? -1);
  const list = all.filter((a) => state.sport === 'alle' || a.sport === state.sport).sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * (state.desc ? -1 : 1); });
  const th = ([key, name, cls]) => h('th', { scope: 'col', class: `${cls || ''} ${COLS.findIndex((c) => c[0] === key) > 1 ? 'r' : ''}`, 'aria-sort': state.sort === key ? (state.desc ? 'descending' : 'ascending') : null }, h('button', { type: 'button', onclick: () => { state.desc = state.sort === key ? !state.desc : key !== 'name'; state.sort = key; ctx.render(); } }, name));
  return [
    head(`${units(all.length)} in ${ctx.rangeName}`, null, h('select', { 'aria-label': 'Sportart', style: { width: 'auto' }, onchange: (e) => { state.sport = e.target.value; ctx.render(); } }, h('option', { value: 'alle' }, 'Alle Sportarten'), used.map((k) => h('option', { value: k, selected: k === state.sport }, SPORTS[k].name))), rangePicker(ctx)),
    h('div', { class: 'grid' },
      [['Trainingszeit', num(sum(list.map((a) => a.durationS)) / 3600, 1), 'h'], ['Strecke', num(sum(list.map((a) => a.distanceM)) / 1000), 'km'], ['Höhenmeter', num(sum(list.map((a) => a.ascentM))), 'm'], ['Kalorien', num(sum(list.map((a) => a.calories))), 'kcal']].map(([t, v, u]) => tile(t, { span: 'w3 halb' }, h('p', { class: 'zahl' }, v, h('small', null, u)))),
      tile(state.sport === 'alle' ? 'Alle Einheiten' : SPORTS[state.sport].name, { span: 'w12', note: 'Tippe auf eine Einheit für Details' },
        list.length ? h('div', { class: 'scroll' }, h('table', { class: 'akt' }, h('thead', null, h('tr', null, COLS.map(th))), h('tbody', null, list.slice(0, state.more).map((a) => h('tr', null,
          h('td', null, dShort(a.date)), h('td', null, h('button', { class: 'name', type: 'button', onclick: () => ctx.openActivity(a) }, dot(sportOf(a.sport).color), h('span', null, a.name))),
          h('td', { class: 'r' }, dur(a.durationS)), h('td', { class: 'r' }, km(a.distanceM)), h('td', { class: 'r weg' }, pace(a)), h('td', { class: 'r weg' }, num(a.avgHr)), h('td', { class: 'r weg' }, isNum(a.ascentM) ? `${num(a.ascentM)} m` : '–'), h('td', { class: 'r weg' }, num(a.load))))))) : empty('In diesem Zeitraum gibt es keine Einheiten. Wähle einen längeren Zeitraum.'),
        list.length > state.more && h('button', { class: 'knopf still', type: 'button', onclick: () => { state.more += 60; ctx.render(); } }, `Weitere ${Math.min(60, list.length - state.more)} zeigen`))),
  ];
}

export function activityDialog(a, ctx) {
  const z = hrZones(ctx.data.profile), course = ctx.data.courses.find((c) => c.id === a.courseId);
  const facts = [['Dauer', dur(a.durationS)], ['Strecke', km(a.distanceM, 2)], ['Schläge', num(a.score ? sum(a.score.card) : a.shots?.length)], [a.sport === 'rad' ? 'Geschwindigkeit' : 'Tempo', pace(a)], ['Puls im Schnitt', num(a.avgHr)], ['Höchster Puls', num(a.maxHr)], ['Leistung', isNum(a.avgPower) ? `${num(a.avgPower)} W` : '–'], ['Höhenmeter', isNum(a.ascentM) ? `${num(a.ascentM)} m` : '–'], ['Kalorien', num(a.calories)], ['Belastung', num(a.load)]].filter((f) => f[1] !== '–');
  return [
    h('header', null, h('div', null, h('h2', null, a.name), h('p', { class: 'note' }, `${sportOf(a.sport).name}, ${dFull(a.date)}${a.start ? `, ${a.start} Uhr` : ''}`)), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Schließen', onclick: () => ctx.closeDialog() }, icon('schliessen'))),
    h('div', { class: 'zahlen' }, facts.map(([l, v]) => h('div', null, h('span', null, l), h('b', null, v)))),
    course && a.track && h('section', null, h('h3', null, `Deine Runde auf ${course.name}`), golfMap(course, a.track)),
    a.zones && sum(a.zones) > 0 && h('section', null, h('h3', null, 'Zeit in den Pulszonen'), bars(a.zones.map((v, i) => ({ name: z ? `Zone ${i + 1}, ${z[i].lo} bis ${z[i].hi}` : `Zone ${i + 1}`, value: v, color: ZONE_COLORS[i], text: `${clock(v)}` })))),
  ];
}
