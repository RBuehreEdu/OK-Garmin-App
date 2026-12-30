// Golfbuch: was du selbst einträgst, also Schläge, Mitspieler und Handicap.
// Es liegt als data/golf.json im privaten Daten-Repository. Änderungen stehen zuerst
// in diesem Browser und werden dann übertragen. Darf der Schlüssel nur lesen, bleiben
// sie im Browser. Jeder Eintrag trägt seine Uhrzeit, beim Abgleich gewinnt der neuere.
const LOCAL = 'ok-garmin.golf', PATH = 'data/golf.json';
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isAt = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
export const HCP_MIN = -10, HCP_MAX = 54;
export const emptyBook = () => ({ schema: 1, handicap: {}, rounds: {} });

/** Übernimmt nur, was das Format erlaubt. `n: null` heißt gelöscht und bleibt für den Abgleich stehen. */
export function cleanBook(raw) {
  const out = emptyBook();
  for (const [d, e] of Object.entries(obj(raw?.handicap))) if (isDay(d) && isAt(e?.at) && Number.isFinite(e.value) && e.value >= HCP_MIN && e.value <= HCP_MAX) out.handicap[d] = { value: Math.round(e.value * 10) / 10, at: e.at };
  for (const [id, r] of Object.entries(obj(raw?.rounds))) {
    if (!/^[\w-]{1,40}$/.test(id) || id === '__proto__') continue;
    const o = { holes: {} };
    if (isInt(r?.players?.n, 1, 4) && isAt(r.players.at)) o.players = { n: r.players.n, at: r.players.at };
    for (const [ref, e] of Object.entries(obj(r?.holes))) if (/^\d{1,2}$/.test(ref) && isAt(e?.at) && (e.n === null || isInt(e.n, 1, 30))) o.holes[ref] = { n: e.n, at: e.at };
    if (o.players || Object.keys(o.holes).length) out.rounds[id] = o;
  }
  return out;
}

const newer = (a, b) => (!a ? b : !b ? a : Date.parse(b.at) > Date.parse(a.at) ? b : a);
const join = (a = {}, b = {}) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].sort().map((k) => [k, newer(a[k], b[k])]));
export function mergeBooks(a, b) {
  const out = { schema: 1, handicap: join(a.handicap, b.handicap), rounds: {} };
  for (const id of [...new Set([...Object.keys(a.rounds), ...Object.keys(b.rounds)])].sort()) {
    const x = a.rounds[id], y = b.rounds[id], players = newer(x?.players, y?.players);
    out.rounds[id] = { ...(players && { players }), holes: join(x?.holes, y?.holes) };
  }
  return out;
}
const same = (a, b) => JSON.stringify(mergeBooks(a, emptyBook())) === JSON.stringify(mergeBooks(b, emptyBook()));

/** Handicap, das an einem Tag galt. Vor dem ersten Eintrag gilt der erste. */
export function handicapOn(book, day) {
  const days = Object.keys(book.handicap).sort(), d = days.filter((x) => x <= day).at(-1) ?? days[0];
  return d ? book.handicap[d].value : null;
}
/** „28,4“ und das alte „-28,4“ meinen dasselbe, „+2,1“ ist besser als Platzstandard und intern negativ */
export function parseHandicap(text) {
  const m = /^([+\-−–]?)\s*(\d{1,2})(?:[.,](\d))?$/.exec(String(text).trim());
  if (!m) return null;
  const v = Number(`${m[2]}.${m[3] || 0}`), value = m[1] === '+' && v ? -v : v;
  return value >= HCP_MIN && value <= HCP_MAX ? value : null;
}
export const showHandicap = (v) => (v === null ? '' : `${v < 0 ? '+' : ''}${Math.abs(v).toFixed(1).replace('.', ',')}`);
export const strokesOf = (book, id, ref) => book.rounds[id]?.holes[ref]?.n ?? null;

const encode = (text) => { let s = ''; for (const b of new TextEncoder().encode(text)) s += String.fromCharCode(b); return btoa(s); };
const decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

/**
 * `access` null heißt Beispieldaten: Einträge gelten dann nur bis zum Neuladen.
 * Zustände: probe, laden, offen (noch nicht übertragen), gesichert, nurhier (Schlüssel darf nicht schreiben), fehler
 */
export function openBook({ access, fetcher = fetch, storage = () => localStorage, wait = 2500, now = () => new Date().toISOString() }) {
  const load = () => { try { return JSON.parse(storage().getItem(LOCAL)); } catch { return null; } };
  const store = (v) => { try { v ? storage().setItem(LOCAL, JSON.stringify(v)) : storage().removeItem(LOCAL); return true; } catch { return false; } };
  const url = access && `https://api.github.com/repos/${access.repo}/contents/${PATH}`, listeners = new Set();
  const saved = access && load(), mine = saved?.repo === access?.repo ? saved : null;
  let book = cleanBook(mine?.book), dirty = Boolean(mine?.dirty), state = access ? 'laden' : 'probe', timer = null, running = null, closed = false;
  const set = (s, changed) => { state = s; if (!closed) for (const f of listeners) f(changed); };
  const keep = () => access && store(closed && !dirty ? null : { repo: access.repo, dirty, book });
  const call = (init = {}) => fetcher(url, { cache: 'no-store', referrerPolicy: 'no-referrer', ...init, headers: { Authorization: `Bearer ${access.token}`, Accept: 'application/vnd.github+json', ...init.headers } });

  async function pull() {
    const r = await call();
    if (r.status === 404) return { sha: null, remote: emptyBook() };
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    // Eine beschädigte Datei darf nicht still überschrieben werden, deshalb bricht JSON.parse hier ab.
    return { sha: j.sha, remote: cleanBook(JSON.parse(decode(j.content))) };
  }
  async function sync() {
    for (let attempt = 0; attempt < 3; attempt++) {
      const { sha, remote } = await pull();
      const merged = mergeBooks(remote, book), changed = !same(merged, book);
      book = merged;
      if (same(merged, remote)) { dirty = false; keep(); set('gesichert', changed); return; }
      dirty = true; keep(); if (changed) set(state, true);
      const sent = book;
      const r = await call({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'Golfbuch aktualisiert', content: encode(`${JSON.stringify(sent, null, 1)}\n`), ...(sha && { sha }) }) });
      if (r.ok) { if (book === sent) { dirty = false; keep(); set('gesichert'); } else { set('offen'); later(); } return; }
      if (r.status === 409 || r.status === 422) continue; // Ein anderes Gerät war schneller: neu laden und zusammenführen
      if (r.status === 403 || r.status === 404) { set('nurhier'); return; }
      throw new Error(String(r.status));
    }
    throw new Error('409');
  }
  function flush() {
    clearTimeout(timer); timer = null;
    if (!access || closed) return Promise.resolve();
    running = (running || Promise.resolve()).then(sync).catch(() => set('fehler'));
    return running;
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(flush, wait); };
  function change(next) { book = next; if (!access) return set('probe'); dirty = true; keep(); set('offen'); later(); }
  const round = (id) => book.rounds[id] || { holes: {} };
  return {
    get book() { return book; }, get state() { return state; }, flush,
    pending: () => dirty,
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
    setStrokes(id, values) { const at = now(); change({ ...book, rounds: { ...book.rounds, [id]: { ...round(id), holes: { ...round(id).holes, ...Object.fromEntries(Object.entries(values).map(([ref, n]) => [ref, { n, at }])) } } } }); },
    setPlayers(id, n) { change({ ...book, rounds: { ...book.rounds, [id]: { ...round(id), players: { n, at: now() } } } }); },
    setHandicap(day, value) { change({ ...book, handicap: { ...book.handicap, [day]: { value, at: now() } } }); },
    /** Beim Abmelden: übertragene Einträge verschwinden aus dem Browser, noch nicht übertragene bleiben */
    close() { closed = true; clearTimeout(timer); if (access && !dirty) store(null); },
  };
}
