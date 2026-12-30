import test from 'node:test';
import assert from 'node:assert/strict';
import { archiv, entpacke, neueId, packe, saubereListe } from '../js/schwungarchiv.js';

/** Nachbau der GitHub-Schnittstelle für Dateien */
function github({ privat = true, schreiben = true, stoerung = 0 } = {}) {
  const dateien = new Map(), rufe = []; let n = 0;
  const antwort = (status, body) => new Response(body instanceof Uint8Array ? body : JSON.stringify(body ?? {}), { status });
  const fetcher = async (url, { method = 'GET', headers, body } = {}) => {
    const pfad = url.replace('https://api.github.com/repos/a/b', ''); rufe.push(`${method} ${pfad}`); assert.equal(headers.Authorization, 'Bearer t');
    if (pfad === '') return antwort(200, { private: privat });
    const name = pfad.replace('/contents/', ''), da = dateien.get(name);
    if (method === 'GET') return !da ? antwort(404) : headers.Accept.includes('raw') ? antwort(200, new Uint8Array(da.b)) : antwort(200, { sha: da.sha, content: da.b.length < 1e6 ? da.b.toString('base64') : '' });
    if (!schreiben) return antwort(403);
    const j = JSON.parse(body); if (name.endsWith('.json') && stoerung-- > 0) return antwort(409);
    if ((da?.sha ?? undefined) !== j.sha) return antwort(da ? 409 : 422);
    if (method === 'DELETE') dateien.delete(name); else dateien.set(name, { b: Buffer.from(j.content, 'base64'), sha: `s${++n}` });
    return antwort(200);
  };
  return { fetcher, dateien, rufe };
}
const eintrag = (id, datum = '2026-12-30') => ({ id, datum, notiz: 'Eisen 7', art: 'vorn', lupe: 1, bild: null, werte: { verhaeltnis: 3.123, fremd: 1 } });
const film = packe({ frames: [null, [[1, 2, 1]]], dt: 0.1 }, [new Uint8Array([1, 2, 3]), new Uint8Array(70000).fill(7)]);

test('Film übersteht Packen und Entpacken, Beschädigung fällt auf', () => {
  const { kopf, bilder } = entpacke(film); assert.deepEqual(kopf.frames, [null, [[1, 2, 1]]]); assert.deepEqual([...bilder[0]], [1, 2, 3]); assert.equal(bilder[1].length, 70000);
  assert.throws(() => entpacke(film.slice(0, -1)), /beschädigt/); assert.throws(() => entpacke(new Uint8Array(3)), /beschädigt/);
});
test('Speichern, auflisten, laden, ändern und löschen', async () => {
  const g = github({ stoerung: 1 }), a = archiv({ repo: 'a/b', token: 't' }, g.fetcher), id = neueId('2026-12-30'); assert.match(id, /^20261230-[a-z0-9]{6}$/);
  assert.deepEqual(await a.liste(), []);
  await a.speichere(eintrag('20261201-aaaaaa', '2026-12-01'), film); const l = await a.speichere(eintrag(id), film);
  assert.deepEqual(l.map((e) => e.id), [id, '20261201-aaaaaa']); assert.deepEqual(l[0].werte, { verhaeltnis: 3.12 }); assert.equal(l[0].bytes, film.length);
  assert.equal((await a.lade(id)).bilder[1][5], 7);
  assert.equal((await a.speichere({ ...eintrag(id), notiz: 'Driver' }, film)).find((e) => e.id === id).notiz, 'Driver');
  assert.deepEqual((await a.loesche(id)).map((e) => e.id), ['20261201-aaaaaa']); assert.equal(g.dateien.has(`data/schwuenge/${id}.film`), false);
});
test('Öffentliches Repository und fehlendes Schreibrecht speichern nichts', async () => {
  for (const [opt, text] of [[{ privat: false }, /nicht privat/], [{ schreiben: false }, /Read and write/]]) { const g = github(opt); await assert.rejects(archiv({ repo: 'a/b', token: 't' }, g.fetcher).speichere(eintrag('20261201-aaaaaa'), film), text); assert.equal(g.dateien.size, 0); }
});
test('Beschädigtes Verzeichnis wird nicht überschrieben, fremde Einträge fallen heraus', async () => {
  const g = github(); g.dateien.set('data/schwuenge.json', { b: Buffer.from('kaputt'), sha: 'x' });
  await assert.rejects(archiv({ repo: 'a/b', token: 't' }, g.fetcher).speichere(eintrag('20261201-aaaaaa'), film), /beschädigt/); assert.equal(g.dateien.get('data/schwuenge.json').b.toString(), 'kaputt');
  assert.deepEqual(saubereListe({ schwuenge: [{ id: '../x', datum: '2026-01-01' }, null, { ...eintrag('20261201-aaaaaa'), bild: 'https://boese' }] }).map((e) => e.bild), [null]);
});
