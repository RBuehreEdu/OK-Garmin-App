// Erfundene Beispieldaten. Sie enden immer am heutigen Tag und sind für
// denselben Tag bei jedem Laden gleich.
import { addDays, dayRange, weekday, diffDays } from './format.js';
import { loadFromHr, clamp } from './metrics.js';
import { sampleCourse, sampleRound } from './sample-golf.js';
import { sampleShots } from './range.js';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ZONES = {
  locker: [0.14, 0.7, 0.14, 0.02, 0], lang: [0.08, 0.66, 0.22, 0.04, 0],
  intervalle: [0.14, 0.3, 0.16, 0.26, 0.14], schwelle: [0.1, 0.26, 0.18, 0.42, 0.04],
  kraft: [0.62, 0.3, 0.08, 0, 0], golf: [0.9, 0.1, 0, 0, 0], schwimmen: [0.2, 0.5, 0.25, 0.05, 0],
};
// Name, Sportart, Art, Minuten, Puls, Tempo in m/s
const S = {
  easy: ['Lockerer Lauf', 'laufen', 'locker', 48, 138, 2.95],
  long: ['Langer Lauf', 'laufen', 'lang', 98, 143, 2.98],
  int: ['Intervalle 6 × 3 min', 'laufen', 'intervalle', 58, 156, 3.3],
  tempo: ['Tempolauf', 'laufen', 'schwelle', 55, 159, 3.4],
  bike: ['Lockere Radrunde', 'rad', 'locker', 75, 130, 7.4],
  bikeLong: ['Lange Ausfahrt', 'rad', 'lang', 150, 135, 7.7],
  gym: ['Krafttraining Ganzkörper', 'kraft', 'kraft', 52, 112, 0],
  swim: ['Schwimmen Technik', 'schwimmen', 'schwimmen', 42, 128, 0.72],
  golf: ['Wanderung', 'sonstiges', 'golf', 235, 98, 0],
  hike: ['Wanderung', 'sonstiges', 'locker', 170, 108, 1.15],
  soccer: ['Fußball', 'fussball', 'schwelle', 70, 150, 1.6],
};

export function sampleData(today) {
  const from = addDays(today, -420), hrMax = 188, hrRest = 48;
  const activities = [], days = [];
  let ctl = 42, atl = 42, hrvWalk = 0, weight = 77.6, vo2 = 46.2;
  for (const date of dayRange(from, today)) {
    const r = rng(diffDays('2020-01-01', date) * 7919 + 17), g = () => r() + r() + r() - 1.5;
    const ago = diffDays(date, today), wd = weekday(date);
    const cycle = Math.floor(ago / 7) % 4, warm = Math.cos(((Number(date.slice(5, 7)) - 7) / 12) * 2 * Math.PI);
    const scale = (ago < 6 ? 0.8 : cycle === 3 ? 0.72 : 1.04) * (0.62 + 0.5 * (ago / 420) + 0.34 * Math.max(0, 1 - ago / 70)) * (ago > 236 && ago < 247 ? 0 : 1);
    const pick = [
      r() < 0.35 ? 'swim' : null, r() < 0.5 ? 'int' : 'tempo', r() < 0.75 ? 'bike' : 'gym',
      'easy', r() < 0.35 ? 'gym' : r() < 0.4 ? 'golf' : 'bike', r() < 0.45 + warm * 0.25 ? 'golf' : r() < 0.12 ? 'hike' : r() < 0.06 ? 'soccer' : 'bikeLong', r() < 0.55 ? 'long' : 'bikeLong',
    ][wd];
    if (ago > 0 && ago < 130 && ago % 12 === 3) {
      const q = rng(ago + 900), shots = sampleShots(q, 30 + Math.floor(q() * 40)), durationS = shots.at(-1)[0] + 60;
      activities.push({ id: `r-${date}`, date, start: '15:10', sport: 'golf', name: 'Golfspielen', durationS, distanceM: 0, ascentM: 0, avgHr: 84, maxHr: 104, calories: Math.round(durationS / 16), load: Math.round(loadFromHr(durationS, 84, hrMax, hrRest)), zones: null, shots });
    }
    if (pick && scale && ago > 0 && r() > 0.1) {
      const [name, sport, kind, min, hr, speed] = S[pick];
      const round = pick === 'golf' ? sampleRound(rng(ago + 5), ago % 3 === 0 ? 9 : 18) : null;
      const durationS = round ? round.durationS : Math.round(min * 60 * scale * (1 + g() * 0.14)), avgHr = Math.round(hr + g() * 5);
      const distanceM = round ? round.distanceM : speed ? Math.round(durationS * speed * (1 + (vo2 - 47) * 0.012) * (1 + g() * 0.05)) : null;
      activities.push({
        id: `b-${date}`, date, start: `${wd > 4 ? '09' : '18'}:${String(Math.floor(r() * 60)).padStart(2, '0')}`, sport, name,
        durationS, distanceM, avgHr, maxHr: Math.min(hrMax, avgHr + (kind === 'intervalle' ? 24 : 15) + Math.round(r() * 6)),
        ascentM: sport === 'kraft' || sport === 'schwimmen' ? null : Math.round((distanceM / 1000) * (pick === 'hike' ? 45 : 8) * (0.5 + r())),
        calories: Math.round((durationS / 60) * (avgHr / 14)), load: Math.round(loadFromHr(durationS, avgHr, hrMax, hrRest)),
        zones: ZONES[kind].map((z) => Math.round(z * durationS)), track: round ? round.track : undefined,
      });
    }
    const load = activities.at(-1)?.date === date ? activities.at(-1).load : 0;
    ctl += (load - ctl) / 42; atl += (load - atl) / 7;
    hrvWalk = hrvWalk * 0.6 + g() * 5;
    const hrv = clamp(62 + (ctl - atl) * 0.35 + hrvWalk, 32, 95);
    const total = clamp(7.35 + (wd > 4 ? 0.5 : 0) + g() * 1.1, 4.8, 9.6) * 3600;
    const deep = total * (0.17 + g() * 0.04), rem = total * (0.22 + g() * 0.05), awake = 900 + r() * 2100;
    vo2 += (46.4 + (ctl - 44) * 0.22 - vo2) / 40;
    weight += (75.4 + (ago / 420) * 2.4 - weight) / 30 + g() * 0.08;
    days.push({
      date, sleepS: Math.round(total), deepS: Math.round(deep), remS: Math.round(rem), lightS: Math.round(total - deep - rem), awakeS: Math.round(awake),
      sleepScore: Math.round(clamp(78 + (total / 3600 - 7.4) * 11 + (hrv - 62) * 0.35 - (awake - 1900) / 260, 35, 97)),
      hrv: Math.round(hrv), restHr: Math.round(clamp(49 - (ctl - 45) * 0.12 - (hrv - 62) * 0.16 + g() * 1.6, 41, 62)),
      stress: Math.round(clamp(31 - (hrv - 62) * 0.4 + (wd < 5 ? 3 : -4) + g() * 8, 12, 62)),
      bbHigh: Math.round(clamp(80 + (hrv - 62) * 0.8 + (total / 3600 - 7.4) * 9 + g() * 6, 38, 100)), bbLow: Math.round(clamp(24 - load * 0.08 + g() * 14, 5, 48)),
      steps: Math.round(clamp(8200 + load * 55 + g() * 4200, 2200, 26000)),
      weight: ago === 0 || r() < 0.7 ? Number((weight + g() * 0.5).toFixed(1)) : null, bodyFat: Number((16.2 + (weight - 75.4) * 0.7 + g() * 0.3).toFixed(1)),
      vo2maxRun: Number(vo2.toFixed(1)), vo2maxBike: Number((vo2 + 1.8).toFixed(1)),
    });
  }
  return { schema: 1, sample: true, generatedAt: null, profile: { hrMax, hrRest }, settings: { goal: 'fit' }, courses: [sampleCourse()], activities, days };
}
