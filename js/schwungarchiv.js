// Gespeicherte Schwünge im privaten Daten-Repository.
// data/schwuenge.json ist das Verzeichnis mit Vorschaubild und Messwerten,
// data/schwuenge/<id>.film enthält je Schwung die Einzelbilder und alle Körperpunkte.
const ORDNER = 'data/schwuenge', VERZEICHNIS = 'data/schwuenge.json', KENNUNG = 'OKSW1\n';
const istId = (v) => typeof v === 'string' && /^\d{8}-[a-z0-9]{6}$/.test(v);
const istTag = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const WERTE = ['verhaeltnis', 'rueck', 'ab', 'kopfOben', 'kopfTreff', 'kopfHochTreff', 'beckenOben', 'beckenTreff', 'beugeStart', 'beugeTreff', 'handMax'];

export const neueId = (tag, zufall = crypto.getRandomValues(new Uint8Array(6))) => `${tag.replaceAll('-', '')}-${[...zufall].map((b) => 'abcdefghijklmnopqrstuvwxyz012345'[b % 32]).join('')}`;

/** Lässt nur durch, was das Format erlaubt */
export function saubereListe(raw) {
  return (Array.isArray(raw?.schwuenge) ? raw.schwuenge : []).filter((e) => istId(e?.id) && istTag(e.datum)).map((e) => ({
    id: e.id, datum: e.datum, notiz: String(e.notiz || '').slice(0, 60), art: e.art === 'linie' ? 'linie' : 'vorn', lupe: Number(e.lupe) > 1 ? Number(e.lupe) : 1,
    bild: typeof e.bild === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(e.bild) ? e.bild : null, bytes: Number.isFinite(e.bytes) ? e.bytes : 0,
    werte: Object.fromEntries(WERTE.filter((k) => Number.isFinite(e.werte?.[k])).map((k) => [k, Math.round(e.werte[k] * 100) / 100])),
  })).sort((a, b) => (a.datum + a.id < b.datum + b.id ? 1 : -1));
}

/** Eine Datei: Kennung, Länge des Kopfs, Kopf als JSON, danach alle Bilder hintereinander */
export function packe(kopf, bilder) {
  const k = new TextEncoder().encode(JSON.stringify({ ...kopf, laengen: bilder.map((b) => b.length) })), vorn = KENNUNG.length + 4;
  const out = new Uint8Array(vorn + k.length + bilder.reduce((s, b) => s + b.length, 0));
  out.set(new TextEncoder().encode(KENNUNG)); new DataView(out.buffer).setUint32(KENNUNG.length, k.length); out.set(k, vorn);
  let at = vorn + k.length; for (const b of bilder) { out.set(b, at); at += b.length; }
  return out;
}
export function entpacke(bytes) {
  const kaputt = () => new Error('Dieser gespeicherte Schwung ist beschädigt und lässt sich nicht öffnen.'), vorn = KENNUNG.length + 4;
  if (bytes.length < vorn || new TextDecoder().decode(bytes.subarray(0, KENNUNG.length)) !== KENNUNG) throw kaputt();
  const n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(KENNUNG.length); let kopf;
  try { kopf = JSON.parse(new TextDecoder().decode(bytes.subarray(vorn, vorn + n))); } catch { throw kaputt(); }
  if (!Array.isArray(kopf.laengen) || !Array.isArray(kopf.frames) || kopf.laengen.length !== kopf.frames.length || vorn + n + kopf.laengen.reduce((a, b) => a + b, 0) !== bytes.length) throw kaputt();
  let at = vorn + n; return { kopf, bilder: kopf.laengen.map((l) => bytes.slice(at, (at += l))) };
}

const base64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
const lies = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

export function archiv({ repo, token }, fetcher = (...a) => fetch(...a)) {
  const ruf = async (pfad, init = {}) => {
    let r; try { r = await fetcher(`https://api.github.com/repos/${repo}${pfad}`, { cache: 'no-store', referrerPolicy: 'no-referrer', ...init, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', ...init.headers } }); } catch { throw new Error('GitHub ist nicht erreichbar. Prüfe deine Internetverbindung und versuche es noch einmal.'); }
    return r;
  };
  const pruefe = (r) => {
    if (r.ok) return r;
    if (r.status === 401) throw new Error('GitHub kennt deinen Schlüssel nicht mehr. Melde dich oben neu an.');
    if (r.status === 403 || r.status === 404) throw new Error('Dein Schlüssel darf nicht schreiben oder GitHub hat die Anfrage abgelehnt. Der Schlüssel braucht bei „Contents“ das Recht „Read and write“.');
    throw new Error(`GitHub antwortet mit Fehler ${r.status}. Versuche es später noch einmal.`);
  };
  const schreibe = (pfad, method, body) => ruf(`/contents/${pfad}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  /** Git-Kennung eines vorhandenen Films, nötig zum Ersetzen und Löschen */
  const kennzahl = async (id) => { const r = await ruf(`/contents/${ORDNER}/${id}.film`, { headers: { Accept: 'application/vnd.github.object+json' } }); return r.ok ? (await r.json()).sha : null; };
  async function hole() {
    const r = await ruf(`/contents/${VERZEICHNIS}`); if (r.status === 404) return { sha: null, liste: [] };
    const j = await pruefe(r).json(); let raw;
    // Eine beschädigte Datei nie still überschreiben
    try { raw = JSON.parse(lies(j.content)); } catch { throw new Error('Das Verzeichnis deiner Schwünge ist beschädigt und wurde nicht verändert.'); }
    return { sha: j.sha, liste: saubereListe(raw) };
  }
  async function aendere(f, message) {
    for (let i = 0; i < 4; i++) {
      const { sha, liste } = await hole(), neu = saubereListe({ schwuenge: f(liste) });
      const r = await schreibe(VERZEICHNIS, 'PUT', { message, content: base64(new TextEncoder().encode(`${JSON.stringify({ schema: 1, schwuenge: neu }, null, 1)}\n`)), ...(sha && { sha }) });
      if (r.status === 409 || r.status === 422) continue; // Ein anderes Gerät oder der Garmin-Abruf war schneller
      pruefe(r); return neu;
    }
    throw new Error('Das Repository wird gerade geändert. Versuche es gleich noch einmal.');
  }
  return {
    liste: async () => (await hole()).liste,
    async lade(id) {
      const r = await ruf(`/contents/${ORDNER}/${id}.film`, { headers: { Accept: 'application/vnd.github.raw+json' } });
      if (r.status === 404) throw new Error('Die Bilder zu diesem Schwung fehlen im Repository.');
      return entpacke(new Uint8Array(await pruefe(r).arrayBuffer()));
    },
    async speichere(eintrag, bytes) {
      // Bilder von dir gehören nie in ein öffentliches Repository.
      const info = await pruefe(await ruf('')).json(); if (info.private !== true) throw new Error('Dieses Repository ist nicht privat. Deshalb wird hier nichts gespeichert.');
      const pfad = `${ORDNER}/${eintrag.id}.film`, content = base64(bytes);
      for (let i = 0; ; i++) { const sha = await kennzahl(eintrag.id), r = await schreibe(pfad, 'PUT', { message: 'Schwung gespeichert', content, ...(sha && { sha }) }); if (r.status === 409 && i < 3) continue; pruefe(r); break; }
      return aendere((l) => [...l.filter((e) => e.id !== eintrag.id), { ...eintrag, bytes: bytes.length }], 'Schwungliste aktualisiert');
    },
    /** Erst aus der Liste, dann die Bilder. Bleiben sie liegen, stört das nicht. */
    async loesche(id) {
      const neu = await aendere((l) => l.filter((e) => e.id !== id), 'Schwung aus der Liste entfernt'), sha = await kennzahl(id);
      if (sha) { await schreibe(`${ORDNER}/${id}.film`, 'DELETE', { message: 'Schwung gelöscht', sha }); }
      return neu;
    },
  };
}
