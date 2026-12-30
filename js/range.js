// Driving Range: Werte je Schlag aus der Uhren-App „Golf Driving Range Pro“. Reine Funktionen, ohne DOM.
import { isNum, mean, sd } from './metrics.js';

// Reihenfolge wie in docs/datenformat.md, vorn stehen immer die Sekunden seit Beginn
const FIELDS = ['score', 'tempo', 'back', 'down', 'smooth', 'transition', 'arc', 'follow', 'accel', 'pace', 'release'];
export const WERTE = [
  { key: 'score', name: 'Swing Score', digits: 0, unit: '', text: 'Gesamtnote der Uhren-App von 0 bis 100.' },
  { key: 'tempo', name: 'Tempo', digits: 1, unit: ' : 1', text: 'Rückschwung geteilt durch Abschwung. Die App nennt 3 : 1 als Ideal.' },
  { key: 'back', name: 'Rückschwung', digits: 2, unit: ' s', scale: 0.001, text: 'Vom Start bis zum Umkehrpunkt.' },
  { key: 'down', name: 'Abschwung', digits: 2, unit: ' s', scale: 0.001, text: 'Vom Umkehrpunkt bis zum Ball.' },
  { key: 'smooth', name: 'Gleichmäßigkeit', digits: 0, unit: ' %', text: 'Wie ruhig die Bewegung ohne Ruckeln verläuft.' },
  { key: 'transition', name: 'Übergang', digits: 0, unit: ' %', text: 'Wie fließend du am Umkehrpunkt die Richtung wechselst.' },
  { key: 'arc', name: 'Schwungbogen', digits: 0, unit: ' %', text: 'Wie stabil der Radius deines Schwungs bleibt. Fehlt bei den ersten Schlägen.' },
];
export const IDEAL = 3;

export function cleanShots(list) {
  if (!Array.isArray(list)) return null;
  const out = list.filter((x) => Array.isArray(x) && isNum(x[0]) && x[0] >= 0 && isNum(x[3]) && x[3] > 0 && isNum(x[4]) && x[4] > 0)
    .map((x) => ({ t: x[0], ...Object.fromEntries(FIELDS.map((k, i) => [k, isNum(x[i + 1]) ? x[i + 1] : null])) }));
  return out.length ? out : null;
}

export const average = (shots, key) => { const v = shots.map((x) => x[key]).filter(isNum); return v.length ? mean(v) : null; };
export const spread = (shots, key) => { const v = shots.map((x) => x[key]).filter(isNum); return v.length > 2 ? sd(v) : null; };

/** Erstes und letztes Drittel einer Einheit, erst ab 15 Schlägen aussagekräftig */
export function thirds(shots) {
  if (shots.length < 15) return null;
  const n = Math.floor(shots.length / 3);
  return [shots.slice(0, n), shots.slice(-n)];
}

/** Was in der Einheit auffällt, in ganzen Sätzen. Nur Vergleiche mit dir selbst und dem 3 : 1 der App. */
export function findings(shots, before) {
  const out = [], n1 = (v) => v.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), tempo = average(shots, 'tempo');
  if (isNum(tempo)) out.push(tempo < IDEAL - 0.3 ? `Dein Tempo lag im Schnitt bei ${n1(tempo)} : 1. Bis zum 3 : 1 der App fehlt ein längerer Rückschwung oder ein schnellerer Abschwung.`
    : tempo > IDEAL + 0.3 ? `Dein Tempo lag im Schnitt bei ${n1(tempo)} : 1. Dein Rückschwung war im Verhältnis zum Abschwung länger als die 3 : 1 der App.`
      : `Dein Tempo lag mit ${n1(tempo)} : 1 im Schnitt nah an den 3 : 1 der App.`);
  const parts = thirds(shots);
  if (parts) {
    const [a, b] = parts.map((p) => average(p, 'score')), d = b - a;
    if (isNum(d)) out.push(Math.abs(d) < 3 ? 'Dein Swing Score blieb vom ersten bis zum letzten Drittel etwa gleich.' : `Dein Swing Score ${d < 0 ? 'fiel' : 'stieg'} vom ersten zum letzten Drittel von ${Math.round(a)} auf ${Math.round(b)} Punkte.`);
  }
  const old = before.map((s) => average(s, 'score')).filter(isNum), now = average(shots, 'score');
  if (old.length >= 2 && isNum(now)) { const d = now - mean(old); out.push(Math.abs(d) < 2 ? 'Insgesamt lag der Swing Score auf dem Niveau deiner Einheiten davor.' : `Insgesamt lag der Swing Score ${Math.round(Math.abs(d))} Punkte ${d < 0 ? 'unter' : 'über'} deinen Einheiten davor.`); }
  return out;
}

/** Erfundene Schläge für die Beispieldaten */
export function sampleShots(rand, n) {
  const g = () => rand() + rand() + rand() - 1.5; let t = 40;
  return Array.from({ length: n }, () => {
    t += 14 + Math.round(rand() * 45);
    const down = Math.round(300 + g() * 60), back = Math.round((820 + g() * 160) / 20) * 20, tempo = back / down;
    return [t, Math.round(80 - Math.abs(tempo - 3) * 9 + g() * 5), Number(tempo.toFixed(2)), back, down, Math.round(74 + g() * 7), rand() < 0.75 ? 100 : Math.round(20 + rand() * 70), Math.round(60 + g() * 22), Math.round(140 + g() * 50), Number((1.8 + g() * 0.5).toFixed(2)), Number(g().toFixed(2)), Math.round(35 + g() * 20)];
  });
}
