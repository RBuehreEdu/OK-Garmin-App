import { h, tile, dot } from '../dom.js';
import { timeChart } from '../charts.js';
import { GOALS, alternatives, forecast } from '../coach.js';
import { addDays, dLong, dShort, dFull, dWeekday, num, signed, sportOf } from '../format.js';
import { head, figure, stand } from './teile.js';

let sel = 0;
const sportText = (s) => (s.sport ? sportOf(s.sport).name : 'Erholung');
export function training(ctx) {
  const { plan, settings, fit, today, data } = ctx, t = plan.week[sel] || plan.week[0], now = sel === 0, future = forecast(fit, plan.week, settings.date), past = fit.slice(-42), line = [...past, ...future], end = future.at(-1);
  const ready = plan.ready?.score, word = ready >= 75 ? ['Bereit für eine harte Einheit', 'good'] : ready >= 58 ? ['Normales Training passt', 'good'] : ['Heute besser leicht', 'warn'];
  const save = (patch) => ctx.saveSettings({ ...settings, ...patch });
  return [
    head(plan.week[0].race ? 'Heute ist dein Zieltag' : plan.week[0].type === 'ruhe' ? 'Heute ist Ruhetag' : `Heute: ${plan.week[0].name}, ${plan.week[0].minutes} Minuten`, `Phase ${plan.phase.name}. ${plan.phase.text}`),
    h('div', { class: 'grid' },
      tile(now ? `${t.name}${t.sport && t.type !== 'kraft' ? `, ${sportText(t)}` : ''}` : `${dLong(t.date)}: ${t.name}${t.sport && t.type !== 'kraft' ? `, ${sportText(t)}` : ''}`, { span: 'w8', note: t.reason },
        t.type !== 'ruhe' && h('div', { class: 'zahlen' }, figure('Dauer', num(t.minutes), 'min'), figure('Belastung', num(t.load)), t.hr && figure('Zielpuls', `${t.hr[0]}–${t.hr[1]}`)),
        h('div', null, h('h3', null, 'Ablauf'), h('ul', { class: 'schritte', style: { 'list-style': 'disc', 'margin-top': '8px' } }, t.steps.map((x) => h('li', null, x)))),
        now && !t.done && h('div', null, h('h3', null, 'Wenn es heute nicht passt'), h('dl', { class: 'warum', style: { 'margin-top': '8px' } }, alternatives(t, data.profile.hrMax).map((a) => h('div', null, h('dt', null, a.label), h('dd', null, a.type === 'ruhe' ? a.name : `${a.name}, ${a.type === 'kraft' ? '' : `${sportText(a)}, `}${a.minutes} min`)))))),
      tile('Deine Tagesform', { note: 'Eigene Schätzung aus HRV, Schlaf, Ruhepuls und Form' }, plan.ready ? [h('p', { class: 'zahl' }, num(ready), h('small', null, 'von 100')), stand(...word)] : h('p', { class: 'note' }, 'Dafür fehlen die Körperdaten der letzten Nacht.'),
        h('dl', { class: 'warum' }, plan.why.map((w) => h('div', null, h('dt', null, w.label), h('dd', null, stand(w.value, w.tone)))))),
      tile('Die nächsten 7 Tage', { span: 'w12', note: `Geplante Belastung ${num(plan.planned)}, Ziel ${num(plan.target)}. Tippe auf einen Tag für den Ablauf.` }, h('div', { class: 'woche' }, plan.week.map((x, i) => h('button', { type: 'button', 'aria-pressed': String(i === sel), onclick: () => { sel = i; ctx.render(); } }, h('span', { class: 'note' }, i === 0 ? 'Heute' : `${dWeekday(x.date)}, ${dShort(x.date)}`), h('b', null, x.name), h('span', { class: 'art' }, x.sport && dot(sportOf(x.sport).color), x.type === 'ruhe' ? '' : `${x.type === 'kraft' ? '' : `${sportText(x)}, `}${x.minutes} min`))))),
      tile('So könnte es weitergehen', { span: 'w8', note: `Wenn du dem Plan folgst, liegt deine Fitness am ${dFull(end.date)} bei etwa ${num(end.ctl)} und deine Form bei ${signed(end.form)}.`, table: () => ({ head: ['Tag', 'Fitness', 'Form'], rows: future.map((d) => [dShort(d.date), num(d.ctl, 1), signed(d.form, 1)]) }) },
        timeChart({ label: 'Prognose für Fitness und Form', dates: line.map((d) => d.date), futureFrom: past.length, panels: [{ height: 130, series: [{ name: 'Fitness', color: '#e6eefb', dense: true, end: false, values: line.map((d) => d.ctl) }] }, { height: 70, zero: true, fmt: (v) => signed(v), series: [{ name: 'Form', color: '#338ced', dense: true, end: false, values: line.map((d) => d.form) }] }] })),
      tile('Ziel und Trainingstage', { note: 'Der Plan passt sich sofort an' }, h('form', { onsubmit: (e) => e.preventDefault() },
        h('label', null, 'Ziel', h('select', { id: 'ziel', onchange: (e) => save({ goal: e.target.value }) }, Object.entries(GOALS).map(([k, g]) => h('option', { value: k, selected: k === settings.goal }, g.name)))),
        h('label', null, 'Datum des Wettkampfs, falls es schon feststeht', h('input', { id: 'zieldatum', type: 'date', value: settings.date, min: addDays(today, 1), onchange: (e) => save({ date: e.target.value }) })),
        h('fieldset', { class: 'feld' }, h('legend', null, 'An diesen Tagen kannst du trainieren'), h('div', { class: 'tage', style: { 'margin-top': '6px' } }, ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((n, i) => h('label', null, h('input', { type: 'checkbox', checked: settings.days.includes(i), 'aria-label': n, onchange: (e) => save({ days: e.target.checked ? [...settings.days, i] : settings.days.filter((d) => d !== i) }) }), h('span', null, n)))))))),
    h('footer', null, 'Die Vorschläge folgen festen Trainingsregeln und ersetzen keine ärztliche oder sportmedizinische Beratung. Bei Schmerzen oder Krankheit gilt: Pause.'),
  ];
}
