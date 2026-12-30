// Datum und Zahlen. Tage sind überall Zeichenketten "JJJJ-MM-TT" in Ortszeit,
// gerechnet wird in UTC, damit die Zeitumstellung keinen Tag verschluckt.
const MS = 86400000;
const pad = (n) => String(n).padStart(2, '0');

export const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toKey(new Date());
const utc = (key) => Date.parse(`${key}T00:00:00Z`);
export const addDays = (key, n) => new Date(utc(key) + n * MS).toISOString().slice(0, 10);
export const diffDays = (a, b) => Math.round((utc(b) - utc(a)) / MS);
/** 0 = Montag … 6 = Sonntag */
export const weekday = (key) => (new Date(utc(key)).getUTCDay() + 6) % 7;
export const weekStart = (key) => addDays(key, -weekday(key));
export const dayRange = (from, to) => {
  const out = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
};

const fmt = (opts) => {
  const f = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', ...opts });
  return (key) => f.format(utc(key));
};
export const dShort = fmt({ day: 'numeric', month: 'short' });
export const dLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
export const dFull = fmt({ day: 'numeric', month: 'long', year: 'numeric' });
export const dMonth = fmt({ month: 'long', year: 'numeric' });
export const dMonthShort = fmt({ month: 'short' });
export const dWeekday = fmt({ weekday: 'short' });

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
export const num = (v, digits = 0) =>
  isNum(v) ? new Intl.NumberFormat('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v).replace('-', '−') : '–';
export const signed = (v, digits = 0) => {
  if (!isNum(v)) return '–';
  const r = Number(v.toFixed(digits));
  return (r > 0 ? '+' : '') + num(r === 0 ? 0 : r, digits);
};
export const dur = (s) => {
  if (!isNum(s)) return '–';
  const m = Math.round(s / 60);
  return `${Math.floor(m / 60)}:${pad(m % 60)} h`;
};
export const clock = (s) => {
  if (!isNum(s)) return '–';
  const t = Math.round(s), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60;
  return h ? `${h}:${pad(m)}:${pad(t % 60)}` : `${m}:${pad(t % 60)}`;
};
export const km = (m, digits = 1) => (isNum(m) && m > 0 ? `${num(m / 1000, digits)} km` : '–');
/** Tempo in der Einheit, die zur Sportart passt */
export const pace = (a) => {
  if (!isNum(a.distanceM) || !isNum(a.durationS) || a.distanceM <= 0 || a.durationS <= 0) return '–';
  if (a.sport === 'rad') return `${num((a.distanceM / a.durationS) * 3.6, 1)} km/h`;
  if (a.sport === 'schwimmen') return `${clock(a.durationS / (a.distanceM / 100))} /100 m`;
  return `${clock(a.durationS / (a.distanceM / 1000))} /km`;
};

export const SPORTS = {
  laufen: { name: 'Laufen', color: '#ffcf33' },
  rad: { name: 'Radfahren', color: '#3f8dff' },
  schwimmen: { name: 'Schwimmen', color: '#7fe3ff' },
  golf: { name: 'Golf', color: '#eef2f8' },
  kraft: { name: 'Kraft', color: '#ff4fb0' },
  fussball: { name: 'Fußball', color: '#9887ef' },
  sonstiges: { name: 'Sonstiges', color: '#7d879b' },
};
export const sportOf = (key) => (Object.hasOwn(SPORTS, key) ? SPORTS[key] : SPORTS.sonstiges);
export const units = (n) => (n === 1 ? '1 Einheit' : `${num(n)} Einheiten`);
