// Bausteine, die mehrere Reiter teilen
import { h, dot } from '../dom.js';
import { SPORTS, sportOf, dShort, dur, km, num } from '../format.js';
import { sum } from '../metrics.js';

export const RANGES = [[7, '7 Tage'], [30, '30 Tage'], [90, '90 Tage'], [180, '6 Monate'], [365, '1 Jahr']];
export const segment = (label, options, value, onPick) => h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === value), onclick: () => onPick(v) }, t)));
export const rangePicker = (ctx) => segment('Zeitraum', RANGES, ctx.range, ctx.setRange);
export const head = (title, sub, ...controls) => h('div', { class: 'kopf' }, h('div', null, h('h1', null, title), sub && h('p', null, sub)), controls.length ? h('div', { class: 'wahl' }, controls) : null);
export const figure = (label, value, unit, color) => h('div', null, h('span', null, color && h('i', { class: 'key line', style: { background: color } }), label), h('p', { class: 'zahl' }, value, unit && h('small', null, unit)));
export const stand = (text, tone = 'good') => h('p', { class: `stand ${tone}` }, text);
export const activityRow = (a, ctx) => h('button', { class: 'zeile', type: 'button', onclick: () => ctx.openActivity(a) }, dot(sportOf(a.sport).color), h('span', { class: 'titel' }, a.name, h('small', null, dShort(a.date))), h('span', { class: 'r' }, a.distanceM ? km(a.distanceM) : dur(a.durationS)), h('span', { class: 'r', title: 'Belastung' }, num(a.load)));
export const bySport = (acts, value) => Object.entries(SPORTS).map(([key, s]) => ({ key, name: s.name, color: s.color, value: sum(acts.filter((a) => a.sport === key).map(value)) })).filter((p) => p.value > 0).sort((a, b) => b.value - a.value);
export const sportParts = (obj) => Object.entries(SPORTS).map(([k, s]) => ({ name: s.name, color: s.color, value: obj[k] || 0 }));
export const bars = (rows, unit) => { const max = Math.max(...rows.map((r) => r.value), 1e-9); return h('div', { class: 'balken' }, rows.map((r) => h('div', null, h('span', null, r.name), h('i', { style: { width: `${(r.value / max) * 100}%`, background: r.color } }), h('span', null, r.text ?? `${num(r.value)}${unit || ''}`)))); };
export const ZONE_COLORS = ['#2f62b8', '#3f8dff', '#7fe3ff', '#ffcf33', '#ff4fb0'];
