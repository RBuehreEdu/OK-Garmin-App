// Alle Kennzahlen, die Garmin nicht fertig liefert. Reine Funktionen, ohne DOM.
import { addDays, dayRange, weekStart } from './format.js';

export const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
export const mean = (xs) => {
  const v = xs.filter(isNum);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
export const sum = (xs) => xs.reduce((a, b) => a + (isNum(b) ? b : 0), 0);
export const sd = (xs) => {
  const v = xs.filter(isNum), m = mean(v);
  return v.length > 1 ? Math.sqrt(sum(v.map((x) => (x - m) ** 2)) / (v.length - 1)) : null;
};
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Belastung aus Dauer und Puls; 100 entspricht einer Stunde an der Schwelle. */
export function loadFromHr(durationS, avgHr, hrMax, hrRest) {
  if (![durationS, avgHr, hrMax, hrRest].every(isNum) || hrMax <= hrRest) return null;
  const w = (r) => r * Math.exp(1.92 * r);
  const r = clamp((avgHr - hrRest) / (hrMax - hrRest), 0, 1);
  return ((durationS / 3600) * w(r) * 100) / w(0.86);
}

/**
 * Fitness (42 Tage), Ermüdung (7 Tage) und Form. Form ist wie üblich der
 * Stand vom Vorabend: Fitness minus Ermüdung vor dem heutigen Training.
 */
export function fitnessSeries(activities, from, to, start = { ctl: 0, atl: 0 }) {
  const byDay = new Map();
  for (const a of activities) byDay.set(a.date, (byDay.get(a.date) || 0) + (a.load || 0));
  let { ctl, atl } = start;
  return dayRange(from, to).map((date) => {
    const load = byDay.get(date) || 0, form = ctl - atl;
    ctl += (load - ctl) / 42;
    atl += (load - atl) / 7;
    return { date, load, ctl, atl, form };
  });
}

export function formState(form) {
  if (form > 25) return { word: 'sehr ausgeruht', tone: 'info', hint: 'Lange Pause: Fitness geht langsam verloren.' };
  if (form >= 5) return { word: 'frisch', tone: 'good', hint: 'Gute Voraussetzung für einen Wettkampf oder ein hartes Training.' };
  if (form >= -10) return { word: 'ausgeglichen', tone: 'info', hint: 'Belastung und Erholung halten sich die Waage.' };
  if (form >= -30) return { word: 'im Aufbau', tone: 'good', hint: 'Du trainierst mehr als gewohnt. So wächst die Fitness.' };
  return { word: 'stark ermüdet', tone: 'warn', hint: 'Plane jetzt Erholung ein.' };
}

export function movingAverage(values, n) {
  return values.map((_, i) => mean(values.slice(Math.max(0, i - n + 1), i + 1)));
}

/** Persönlicher Normalbereich: Mittel ± 1 Standardabweichung der vorherigen n Tage */
export function baseline(values, n = 60) {
  return values.map((_, i) => {
    const w = values.slice(Math.max(0, i - n), i).filter(isNum);
    if (w.length < 14) return null;
    const m = mean(w), s = sd(w);
    return { mean: m, lo: m - s, hi: m + s, sd: s };
  });
}

/** Summen je Woche und Sportart */
export function weekly(activities, from, to, value) {
  const weeks = [];
  const index = new Map();
  for (let w = weekStart(from); w <= to; w = addDays(w, 7)) {
    index.set(w, weeks.length);
    weeks.push({ week: w, total: 0, bySport: {} });
  }
  for (const a of activities) {
    const w = weeks[index.get(weekStart(a.date))];
    if (!w || a.date > to) continue;
    const v = value(a) || 0;
    w.total += v;
    w.bySport[a.sport] = (w.bySport[a.sport] || 0) + v;
  }
  return weeks;
}

/** Prognosezeit in Sekunden aus VO2max (Formel nach Daniels und Gilbert) */
export function raceTime(vo2max, distanceM) {
  if (!isNum(vo2max) || vo2max < 15) return null;
  let lo = distanceM / 8 / 60, hi = distanceM / 1 / 60;
  const need = (t) => {
    const v = distanceM / t;
    const pct = 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
    return (-4.6 + 0.182258 * v + 0.000104 * v * v) / pct;
  };
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (need(mid) > vo2max) lo = mid; else hi = mid;
  }
  return ((lo + hi) / 2) * 60;
}

/**
 * Tagesform von 0 bis 100. Eigene Schätzung aus HRV, Ruhepuls, Schlaf und Form,
 * weil die Schnittstelle Garmins Trainingsbereitschaft nicht enthält.
 */
export function readiness(days, form) {
  const last = days.at(-1);
  if (!last) return null;
  const parts = [];
  const z = (key) => {
    const b = baseline(days.map((d) => d[key])).at(-1);
    return b && isNum(last[key]) && b.sd > 0 ? (last[key] - b.mean) / b.sd : null;
  };
  const hrv = z('hrv'), rhr = z('restHr');
  if (hrv !== null) parts.push({ key: 'hrv', weight: 0.35, score: clamp(72 + hrv * 22, 0, 100), z: hrv });
  if (rhr !== null) parts.push({ key: 'restHr', weight: 0.15, score: clamp(72 - rhr * 22, 0, 100), z: rhr });
  if (isNum(last.sleepScore)) parts.push({ key: 'sleep', weight: 0.25, score: clamp(last.sleepScore, 0, 100) });
  if (isNum(form)) parts.push({ key: 'form', weight: 0.25, score: clamp(70 + form * 1.6, 0, 100) });
  // Ohne Körperdaten ist die Form allein keine Tagesform.
  if (!parts.some((p) => p.key !== 'form')) return null;
  const w = sum(parts.map((p) => p.weight));
  return { score: Math.round(sum(parts.map((p) => p.score * p.weight)) / w), parts };
}

/** Pulszonen: die in Garmin eingestellten, sonst Anteile vom Höchstpuls */
export function hrZones({ hrMax, zoneFloors } = {}) {
  if (!hrMax) return null;
  const lo = zoneFloors || [0.5, 0.6, 0.7, 0.8, 0.9].map((p, i) => Math.round(hrMax * p) + (i ? 1 : 0));
  return lo.map((v, i) => ({ zone: i + 1, lo: v, hi: i < 4 ? lo[i + 1] - 1 : Math.max(hrMax, v) }));
}

export const isHard = (a) => {
  const z = a.zones;
  if (Array.isArray(z) && sum(z) > 0) return z[3] + z[4] >= 600;
  return a.durationS > 0 && a.sport !== 'kraft' && a.load / (a.durationS / 3600) >= 72;
};
