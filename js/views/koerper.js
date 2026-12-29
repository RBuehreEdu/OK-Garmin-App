import { tile, legend, h } from '../dom.js';
import { timeChart, columnChart } from '../charts.js';
import { dShort, dur, num, weekStart, signed } from '../format.js';
import { baseline, isNum, mean, movingAverage } from '../metrics.js';
import { head, rangePicker, figure } from './teile.js';

const STAGES = [['deepS', 'Tief', '#2370cd'], ['lightS', 'Leicht', '#6aabf1'], ['remS', 'REM', '#cce3fd']];
export function koerper(ctx) {
  const all = ctx.data.days, days = ctx.inRange(all), from = all.length - days.length, last = all.at(-1);
  const byWeek = days.length > 45, groups = byWeek ? [...Map.groupBy(days, (d) => weekStart(d.date))] : days.map((d) => [d.date, [d]]);
  const avg = (list, k) => mean(list.map((d) => d[k])), hrs = (v) => (isNum(v) ? v / 3600 : null);
  const chart = (title, key, { unit = '', digits = 0, band, smooth, color = '#338ced', span = 'w6', note, min } = {}) => {
    const vals = days.map((d) => d[key]), b = band ? baseline(all.map((d) => d[key])).slice(from) : null, fmt = (v) => num(v, digits);
    const ma = smooth ? movingAverage(all.map((d) => d[key]), 7).slice(from) : null, now = (smooth ? ma : vals).findLast(isNum), first = (smooth ? ma : vals).find(isNum);
    return tile(title, { span, note, table: () => ({ head: ['Tag', title], rows: days.toReversed().map((d) => [dShort(d.date), `${fmt(d[key])} ${unit}`]) }) },
      h('div', { class: 'zahlen' }, figure(smooth ? '7-Tage-Mittel' : 'Aktuell', fmt(now), unit), smooth ? figure('Im Zeitraum', signed(now - first, digits), unit) : figure('Schnitt im Zeitraum', fmt(mean(vals)), unit)),
      timeChart({ label: `${title} im Verlauf`, dates: days.map((d) => d.date), panels: [{ height: 150, band: b, min, fmt: digits ? (v) => num(v, 1) : num, series: smooth ? [{ name: 'gemessen', color, values: vals, dots: true, fmt }, { name: '7-Tage-Mittel', color, values: ma, fmt }] : [{ name: title, color, values: vals, fmt }] }] }));
  };
  const sleep = mean(days.map((d) => d.sleepS)), need = days.filter((d) => isNum(d.sleepS) && d.sleepS >= 7 * 3600).length, withSleep = days.filter((d) => isNum(d.sleepS)).length;
  return [
    head(isNum(sleep) ? `Du schläfst im Schnitt ${dur(sleep)}.` : 'Noch keine Körperdaten', withSleep ? `In ${need} von ${withSleep} Nächten waren es mindestens 7 Stunden.` : 'Sobald Garmin-Daten da sind, erscheinen sie hier.', rangePicker(ctx)),
    h('div', { class: 'grid' },
      tile('Schlaf', { span: 'w8', note: byWeek ? 'Stunden pro Nacht, Wochenschnitt' : 'Stunden pro Nacht', legend: legend(STAGES.map(([, name, color]) => ({ name, color }))),
        table: () => ({ head: ['Nacht', 'Gesamt', 'Tief', 'Leicht', 'REM', 'Punkte'], rows: days.toReversed().map((d) => [dShort(d.date), dur(d.sleepS), dur(d.deepS), dur(d.lightS), dur(d.remS), num(d.sleepScore)]) }) },
      columnChart({ label: 'Schlafdauer nach Phasen', height: 190, ref: { name: 'Ziel', value: 8 }, fmt: (v, axis) => (axis === true ? num(v) : `${num(v, 1)} h`), columns: groups.map(([d, l]) => ({ title: byWeek ? `Woche ab ${dShort(d)}` : dShort(d), tick: dShort(d), parts: STAGES.map(([k, name, color]) => ({ name, color, value: hrs(avg(l, k)) })) })) })),
      tile('Letzte Nacht', { note: 'Gemessen von deiner Uhr' }, h('p', { class: 'zahl' }, dur(last.sleepS).replace(' h', ''), h('small', null, 'Stunden')), h('dl', { class: 'warum' }, [['Schlafpunkte', `${num(last.sleepScore)} von 100`], ['Tiefschlaf', dur(last.deepS)], ['REM-Schlaf', dur(last.remS)], ['Leichter Schlaf', dur(last.lightS)], ['Wach gelegen', dur(last.awakeS)]].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))))),
      chart('HRV in der Nacht', 'hrv', { unit: 'ms', band: true, note: 'Fläche: dein Normalbereich' }), chart('Ruhepuls', 'restHr', { unit: 'Schläge/min', band: true, note: 'Fläche: dein Normalbereich' }),
      tile('Body Battery', { span: 'w6', note: byWeek ? 'Spanne pro Tag, Wochenschnitt' : 'Tiefst- bis Höchstwert pro Tag', table: () => ({ head: ['Tag', 'Tief', 'Hoch'], rows: days.toReversed().map((d) => [dShort(d.date), num(d.bbLow), num(d.bbHigh)]) }) },
        columnChart({ label: 'Body Battery', height: 180, range: [0, 100], color: '#338ced', columns: groups.map(([d, l]) => ({ title: byWeek ? `Woche ab ${dShort(d)}` : dShort(d), tick: dShort(d), lo: avg(l, 'bbLow'), hi: avg(l, 'bbHigh') })) })),
      chart('Stress', 'stress', { unit: 'von 100', smooth: true, note: 'Tagesmittel, niedriger ist besser' }),
      chart('Gewicht', 'weight', { unit: 'kg', digits: 1, smooth: true }), chart('Schritte', 'steps', { smooth: true, min: 0 })),
  ];
}
