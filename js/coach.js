// Regeln für die Trainingsvorschläge. Bewusst nachvollziehbar: Jeder Vorschlag
// bringt seine Begründung mit.
import { addDays, diffDays, weekday, num, signed } from './format.js';
import { clamp, fitnessSeries, hrZones, isHard, readiness, sum } from './metrics.js';

export const GOALS = {
  // long: Sportart und Minuten der langen Einheit; easy: Reihenfolge der ruhigen Einheiten
  fit: { name: 'Allgemeine Fitness', main: 'laufen', long: ['rad', 90], easy: ['schwimmen', 'laufen', 'rad'] },
  sprint: { name: 'Sprint-Triathlon', main: 'laufen', long: ['rad', 90], easy: ['schwimmen', 'rad', 'laufen'] },
  olympisch: { name: 'Olympischer Triathlon', main: 'laufen', long: ['rad', 130], easy: ['schwimmen', 'rad', 'laufen'] },
  mittel: { name: 'Mitteldistanz-Triathlon', main: 'rad', long: ['rad', 180], easy: ['schwimmen', 'laufen', 'laufen'] },
  '10k': { name: '10-km-Lauf', main: 'laufen', long: ['laufen', 75], easy: ['rad', 'laufen', 'schwimmen'] },
  hm: { name: 'Halbmarathon', main: 'laufen', long: ['laufen', 100], easy: ['rad', 'laufen', 'schwimmen'] },
};
export const DEFAULTS = { goal: 'fit', date: '', days: [1, 2, 3, 5, 6] };

/** Gespeicherte oder fremde Einstellungen auf gültige Werte zurückführen */
export function cleanSettings(s) {
  const o = s && typeof s === 'object' ? s : {};
  const days = Array.isArray(o.days) ? [...new Set(o.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : DEFAULTS.days;
  return {
    goal: Object.hasOwn(GOALS, o.goal) ? o.goal : DEFAULTS.goal,
    date: /^\d{4}-\d{2}-\d{2}$/.test(o.date) && !Number.isNaN(Date.parse(o.date)) ? o.date : '',
    days,
  };
}

// Belastung je Stunde und Zielzonen je Trainingsart
const TYPES = {
  ruhe: { name: 'Ruhetag', perHour: 0 },
  regeneration: { name: 'Lockere Bewegung', perHour: 30, zones: [1, 1], range: [25, 45] },
  locker: { name: 'Locker', perHour: 46, zones: [2, 2], range: [35, 75] },
  lang: { name: 'Lang und ruhig', perHour: 50, zones: [2, 2], range: [50, 240] },
  schwelle: { name: 'Schwelle', perHour: 70, zones: [4, 4], range: [45, 75] },
  intervalle: { name: 'Intervalle', perHour: 72, zones: [4, 5], range: [45, 70] },
  kraft: { name: 'Krafttraining', perHour: 34, range: [40, 60] },
};

function steps(type, sport, minutes) {
  if (sport === 'schwimmen' && type !== 'kraft') return ['10 min einschwimmen, dazwischen Technikübungen', `${Math.max(4, Math.round((minutes - 20) / 4))} × 100 m ruhig und sauber, je 20 s Pause`, '10 min locker ausschwimmen'];
  const run = sport === 'laufen', easy = run ? 'traben' : 'locker rollen';
  if (type === 'schwelle') {
    const n = minutes >= 60 ? 3 : 2;
    return [`${minutes - n * 13} min ein- und ausklingen, verteilt auf Anfang und Ende`, `${n} × 10 min zügig in Zone 4`, `dazwischen je 3 min ${easy}`];
  }
  if (type === 'intervalle') {
    const n = minutes >= 58 ? 6 : 5;
    return [`${minutes - n * 5} min ein- und ausklingen, verteilt auf Anfang und Ende`, `${n} × 3 min schnell, Zone 4 bis 5`, `dazwischen je 2 min ${easy}`];
  }
  if (type === 'kraft') return ['10 min aufwärmen und mobilisieren', '3 Runden: Kniebeuge, Ausfallschritt, Rudern, Liegestütz, je 8 bis 12 Wiederholungen', '10 min Rumpf und Dehnen'];
  if (type === 'lang') return [`${minutes} min gleichmäßig in Zone 2`, 'Du solltest dich dabei noch unterhalten können', minutes >= 90 ? 'Trinken und Kohlenhydrate mitnehmen' : 'Die letzten 10 min ganz locker'];
  if (type === 'locker') return [`${minutes} min ruhig in Zone 2`, run ? 'Zum Schluss 4 kurze Steigerungen, wenn die Beine mögen' : 'Hohe Trittfrequenz, wenig Druck'];
  if (type === 'regeneration') return [`${minutes} min ganz leicht in Zone 1`, 'Spazieren, Rad oder Mobilisation reichen aus'];
  return ['Kein Training. Schlaf und Essen haben heute Vorrang.'];
}

export function session(type, sport, minutes, profile) {
  const t = TYPES[type];
  const m = type === 'ruhe' ? 0 : Math.round(clamp(minutes, ...t.range) / 5) * 5;
  const z = t.zones ? hrZones(profile) : null;
  return {
    type, sport: type === 'ruhe' ? null : type === 'kraft' ? 'kraft' : sport,
    name: t.name, minutes: m, load: Math.round((m / 60) * t.perHour),
    hr: z ? [z[t.zones[0] - 1].lo, z[t.zones[1] - 1].hi] : null,
    zones: t.zones || null, steps: steps(type, sport, m), date: null, reason: '',
  };
}

/** Wochenphase: Entlastung vor dem Wettkampf und jede vierte Woche */
export function phase(today, goalDate, fit) {
  const left = goalDate ? diffDays(today, goalDate) : null;
  if (left !== null && left >= 0 && left <= 14) return { key: 'taper', factor: left <= 7 ? 0.5 : 0.7, name: 'Zuspitzen', text: 'Weniger Umfang, damit du am Zieltag frisch bist.' };
  const now = fit.at(-1), before = fit.at(-22);
  if (now && now.form < -25) return { key: 'erholung', factor: 0.6, name: 'Entlastung', text: 'Deine Ermüdung ist hoch. Diese Woche zählt die Erholung.' };
  if (now && before && now.ctl - before.ctl > 6) return { key: 'erholung', factor: 0.7, name: 'Entlastung', text: 'Deine Fitness ist drei Wochen lang schnell gestiegen. Jetzt festigen.' };
  return { key: 'aufbau', factor: 1.08, name: 'Aufbau', text: 'Etwas mehr als gewohnt, damit die Fitness langsam wächst.' };
}

export function plan({ activities, days, fit, settings, today, profile }) {
  const goal = GOALS[settings.goal];
  const now = fit.at(-1);
  const ready = readiness(days, now.form);
  const ph = phase(today, settings.date, fit);
  const target = Math.max(120, now.ctl * 7 * ph.factor);
  const hardDays = activities.filter(isHard).map((a) => a.date);
  let lastHard = hardDays.length ? hardDays.reduce((a, b) => (a > b ? a : b)) : null;
  const doneToday = activities.filter((a) => a.date === today);
  const slots = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const open = slots.filter((d) => settings.days.includes(weekday(d)) && d !== settings.date && !(d === today && doneToday.length));
  const longDay = [6, 5].map((w) => open.find((d) => weekday(d) === w)).find(Boolean) || open.at(-1);
  const maxHard = ph.key === 'erholung' ? 0 : open.length >= 4 && now.ctl >= 30 && ph.key !== 'taper' ? 2 : 1;
  // Bei wenig Grundlage kürzer anfangen, bei viel Grundlage länger
  const size = clamp(target / 300, 0.65, 1.15);
  let hard = 0, strength = 0, easy = 0;

  const list = slots.map((date) => {
    const make = (type, sport, min, reason) => ({ ...session(type, sport, min, profile), date, reason });
    if (date === settings.date) return { ...make('ruhe', null, 0, 'Dein Zieltag. Viel Erfolg!'), name: goal.name, race: true };
    if (date === today && doneToday.length) return { ...make('ruhe', null, 0, 'Das heutige Training ist erledigt. Jetzt erholen.'), done: true };
    if (!open.includes(date)) return make('ruhe', null, 0, 'Kein Trainingstag in deinen Einstellungen.');
    const rested = !lastHard || diffDays(lastHard, date) >= 2;
    if (date === today && ready && ready.score < 40) return make('ruhe', null, 0, 'Deine Tagesform ist niedrig. Ein Ruhetag bringt dir heute mehr.');
    if (date === today && ready && ready.score < 58) return make('regeneration', 'rad', 35, 'Deine Tagesform ist unter deinem Normalwert, deshalb nur leicht.');
    if (date === longDay && ph.key !== 'taper') return make('lang', goal.long[0], goal.long[1] * size, 'Die lange Einheit baut deine Grundlage aus.');
    if (hard < maxHard && rested && diffDays(date, longDay) !== 1) {
      const type = hard % 2 ? 'schwelle' : 'intervalle';
      hard++; lastHard = date;
      return make(type, goal.main, 60 * size, type === 'intervalle' ? 'Seit der letzten harten Einheit sind mindestens zwei Tage vergangen.' : 'Zügiges Tempo verschiebt deine Schwelle nach oben.');
    }
    if (!strength && ph.key !== 'taper') { strength++; return make('kraft', 'kraft', 50, 'Einmal Kraft pro Woche schützt vor Verletzungen.'); }
    const sport = goal.easy[easy++ % 3];
    return make('locker', sport, 55, sport === 'schwimmen' ? 'Schwimmen kommt sonst zu kurz und schont die Beine.' : rested ? 'Ruhiger Umfang zwischen den Schwerpunkten.' : 'Die letzte harte Einheit ist noch keine zwei Tage her.');
  });

  // Dauer der ruhigen Einheiten an die Zielbelastung der Woche anpassen
  const flex = ['locker', 'lang'];
  const fixed = sum(list.filter((s) => !flex.includes(s.type)).map((s) => s.load));
  const soft = sum(list.filter((s) => flex.includes(s.type)).map((s) => s.load));
  const k = soft ? clamp((target - fixed) / soft, 0.6, 1.4) : 1;
  const week = list.map((s) => (flex.includes(s.type) ? { ...session(s.type, s.sport, s.minutes * k, profile), date: s.date, reason: s.reason } : s));
  return { week, ready, phase: ph, goal, target: Math.round(target), planned: sum(week.map((s) => s.load)), why: why(days, now, ready, lastHardText(hardDays, today)) };
}

const lastHardText = (hardDays, today) => {
  if (!hardDays.length) return null;
  const n = diffDays(hardDays.reduce((a, b) => (a > b ? a : b)), today);
  return { label: 'Letzte harte Einheit', value: n === 0 ? 'heute' : n === 1 ? 'gestern' : `vor ${n} Tagen`, tone: n >= 2 ? 'good' : 'warn' };
};

function why(days, now, ready, hard) {
  const last = days.at(-1) || {}, out = [];
  const part = (k) => ready?.parts.find((p) => p.key === k);
  const verdict = (z) => (Math.abs(z) < 1 ? 'im Normalbereich' : z > 0 ? 'über dem Normalbereich' : 'unter dem Normalbereich');
  if (part('hrv')) out.push({ label: 'HRV in der Nacht', value: `${num(last.hrv)} ms, ${verdict(part('hrv').z)}`, tone: part('hrv').z > -1 ? 'good' : 'warn' });
  if (part('restHr')) out.push({ label: 'Ruhepuls', value: `${num(last.restHr)}, ${verdict(part('restHr').z)}`, tone: part('restHr').z < 1 ? 'good' : 'warn' });
  if (part('sleep')) out.push({ label: 'Schlaf', value: `${num(last.sleepScore)} von 100 Punkten`, tone: last.sleepScore >= 65 ? 'good' : 'warn' });
  out.push({ label: 'Form', value: signed(now.form, 1), tone: now.form >= -20 ? 'good' : 'warn' });
  if (hard) out.push(hard);
  return out;
}

/** Kürzere und leichtere Varianten für heute */
export function alternatives(s, profile) {
  if (!s || s.type === 'ruhe') return [{ ...session('regeneration', 'rad', 30, profile), label: 'Wenn du dich trotzdem bewegen willst' }];
  const out = [];
  if (!['locker', 'regeneration'].includes(s.type)) out.push({ ...session('locker', s.type === 'kraft' ? 'laufen' : s.sport, 40, profile), label: 'Weniger Zeit oder müde Beine' });
  else out.push({ ...session('regeneration', s.sport, 30, profile), label: 'Weniger Zeit oder müde Beine' });
  if (s.type !== 'kraft') out.push({ ...session('kraft', 'kraft', 45, profile), label: 'Schlechtes Wetter' });
  out.push({ ...session('ruhe'), label: 'Du fühlst dich krank' });
  return out;
}

/** Fitness und Form bis zum Zieltag fortschreiben: diese Woche nach Plan, danach 3 Wochen Aufbau, 1 Woche Entlastung */
export function forecast(fit, week, goalDate, horizon = 42) {
  const now = fit.at(-1);
  const raceDay = goalDate && goalDate > now.date ? goalDate : null;
  const end = raceDay && diffDays(now.date, raceDay) <= 180 ? raceDay : addDays(now.date, horizon);
  const planned = new Map(week.map((s) => [s.date, s.load]));
  const future = [];
  let base = Math.max(now.ctl, 120 / 7); // so viel plant der Wochenplan mindestens
  for (let i = 1, d = addDays(now.date, 1); d <= end; i++, d = addDays(d, 1)) {
    const wk = Math.floor(i / 7);
    const left = raceDay ? diffDays(d, raceDay) : 99;
    const f = left <= 7 ? 0.45 : left <= 14 ? 0.7 : wk % 4 === 3 ? 0.75 : 1.18;
    if (i % 28 === 0) base *= 1.04;
    // Verteilung über die Woche, im Mittel 1
    const shape = [0.3, 1.2, 0.8, 1.2, 0.3, 1.1, 2.1][weekday(d)];
    future.push({ date: d, load: planned.get(d) ?? base * f * shape });
  }
  return fitnessSeries(future, addDays(now.date, 1), end, now);
}
