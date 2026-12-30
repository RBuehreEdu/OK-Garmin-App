// Datenquelle: Beispieldaten oder die private Datei im Daten-Repository.
// Der Zugangsschlüssel liegt nur in diesem Browser. Trainingsdaten werden nie
// gespeichert, sondern bei jedem Öffnen frisch geladen. Was du selbst zum Golf
// einträgst, verwaltet js/golfbuch.js.
import { addDays } from './format.js';
import { isNum, loadFromHr } from './metrics.js';
import { cleanSettings } from './coach.js';
import { SPORTS } from './format.js';
import { cleanCourse, cleanScore, cleanTrack, courseFor } from './golf.js';
import { cleanShots } from './range.js';

const KEY = 'ok-garmin.zugang', PREFS = 'ok-garmin.ziel';
const PATH = 'data/dashboard.json';

const read = (area, key) => { try { return JSON.parse(area().getItem(key)); } catch { return null; } };
const write = (area, key, v) => { try { v === null ? area().removeItem(key) : area().setItem(key, JSON.stringify(v)); return true; } catch { return false; } };
const local = () => localStorage, session = () => sessionStorage;

export const getAccess = () => read(session, KEY) || read(local, KEY);
export function setAccess(access, remember) {
  write(session, KEY, null); write(local, KEY, null);
  return write(remember ? local : session, KEY, access);
}
export function clearAccess() { images.clear(); write(session, KEY, null); write(local, KEY, null); }
export const getPrefs = () => read(local, PREFS);
export const setPrefs = (p) => write(local, PREFS, p);

export async function fetchPrivate({ repo, token }, fetcher = fetch) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '')) throw new Error('Gib das Daten-Repository in der Form „Name/Repository“ an.');
  let res;
  try {
    res = await fetcher(`https://api.github.com/repos/${repo}/contents/${PATH}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw+json' }, cache: 'no-store', referrerPolicy: 'no-referrer',
    });
  } catch { throw new Error('GitHub ist nicht erreichbar. Prüfe deine Internetverbindung und versuche es noch einmal.'); }
  if (res.status === 401) throw new Error('GitHub kennt diesen Schlüssel nicht. Er ist abgelaufen oder unvollständig kopiert.');
  if (res.status === 403 || res.status === 429) throw new Error('GitHub hat die Anfrage abgelehnt. Dem Schlüssel fehlt das Leserecht oder es waren zu viele Anfragen.');
  if (res.status === 404) throw new Error(`In ${repo} wurde keine Datei ${PATH} gefunden. Entweder fehlen die Garmin-Daten noch oder der Schlüssel gilt nicht für dieses Repository.`);
  if (!res.ok) throw new Error(`GitHub antwortet mit Fehler ${res.status}. Versuche es später noch einmal.`);
  let raw;
  try { raw = await res.json(); } catch { throw new Error(`Die Datei ${PATH} ist beschädigt und konnte nicht gelesen werden.`); }
  return raw;
}

const images = new Map();
/** Bild aus dem privaten Daten-Repository als data:-Adresse, je Besuch nur einmal geladen */
export function fetchImage(path, fetcher = fetch) {
  const access = getAccess();
  if (!access?.token) return Promise.reject(new Error('Nicht angemeldet'));
  const key = `${access.repo}/${path}`;
  if (!images.has(key)) {
    const load = fetcher(`https://api.github.com/repos/${access.repo}/contents/${path}`, { headers: { Authorization: `Bearer ${access.token}`, Accept: 'application/vnd.github.raw+json' }, referrerPolicy: 'no-referrer' })
      .then((r) => { if (!r.ok) throw new Error(`GitHub antwortet mit Fehler ${r.status}`); return r.blob(); })
      .then((b) => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(new Blob([b], { type: `image/${path.split('.').pop().replace('jpg', 'jpeg')}` })); }));
    load.catch(() => images.delete(key)); images.set(key, load);
  }
  return images.get(key);
}

const isDay = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
const pos = (v) => (isNum(v) && v >= 0 ? v : null);

/** Prüft und ergänzt Rohdaten, damit die Ansichten sich auf das Format verlassen können. */
export function normalize(raw, today) {
  if (!raw || raw.schema !== 1 || !Array.isArray(raw.activities) || !Array.isArray(raw.days)) throw new Error('Das Datenformat passt nicht zu dieser Version der Webseite.');
  const floors = raw.profile?.zoneFloors;
  const profile = { hrMax: pos(raw.profile?.hrMax) || null, hrRest: pos(raw.profile?.hrRest) || null,
    zoneFloors: Array.isArray(floors) && floors.length === 5 && floors.every((v, i) => pos(v) && (!i || v > floors[i - 1])) ? floors : null };
  const courses = (Array.isArray(raw.courses) ? raw.courses : []).map(cleanCourse).filter(Boolean);
  const activities = raw.activities.filter((a) => a && isDay(a.date) && a.date <= today).map((a, i) => {
    const o = {
      id: String(a.id ?? i), date: a.date, start: typeof a.start === 'string' ? a.start.slice(0, 5) : '',
      sport: Object.hasOwn(SPORTS, a.sport) ? a.sport : 'sonstiges', name: String(a.name || 'Einheit'),
      zones: Array.isArray(a.zones) && a.zones.length === 5 ? a.zones.map((z) => pos(z) || 0) : null,
    };
    for (const k of ['durationS', 'distanceM', 'ascentM', 'avgHr', 'maxHr', 'calories', 'avgPower', 'load']) o[k] = pos(a[k]);
    o.durationS ??= 0;
    o.load ??= Math.round(loadFromHr(o.durationS, o.avgHr, profile.hrMax, profile.hrRest) ?? (o.durationS / 3600) * 40);
    // Eine Wanderung wird erst dann zur Golfrunde, wenn die Spur auf einem Platz liegt.
    o.track = cleanTrack(a.track);
    const course = o.track && ['sonstiges', 'golf'].includes(o.sport) ? courseFor(o.track, courses) : null;
    o.courseId = course ? course.id : null;
    if (course) { o.sport = 'golf'; if (/wander|hik|walk|geh/i.test(o.name)) o.name = `Golfrunde ${course.name}`; }
    o.score = o.sport === 'golf' ? cleanScore(a.score) : null;
    o.shots = o.sport === 'golf' && !course && !o.score ? cleanShots(a.shots) : null;
    if (o.shots && /golf/i.test(o.name)) o.name = 'Driving Range';
    return o;
  }).sort((a, b) => (a.date + a.start < b.date + b.start ? 1 : -1));

  const known = new Map(raw.days.filter((d) => d && isDay(d.date) && d.date <= today).map((d) => [d.date, d]));
  const all = [...known.keys(), ...activities.map((a) => a.date), today].sort();
  const days = [];
  for (let d = all[0]; d <= today; d = addDays(d, 1)) {
    const src = known.get(d) || {}, o = { date: d };
    for (const k of ['sleepS', 'deepS', 'remS', 'lightS', 'awakeS', 'sleepScore', 'hrv', 'restHr', 'stress', 'bbHigh', 'bbLow', 'steps', 'weight', 'bodyFat', 'vo2maxRun', 'vo2maxBike']) o[k] = pos(src[k]);
    days.push(o);
  }
  return { sample: raw.sample === true, generatedAt: typeof raw.generatedAt === 'string' ? raw.generatedAt : null, profile, settings: cleanSettings(raw.settings), courses, activities, days };
}
