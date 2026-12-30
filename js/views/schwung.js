// Schwunganalyse: Video wählen, auswerten, Bild für Bild ansehen. Das Video bleibt im Browser,
// erst „Speichern“ legt die Einzelbilder des Schwungs ins private Daten-Repository.
import { h, s, tile, legend, empty } from '../dom.js';
import { responsive, reader, ticks, pathOf, showTip, hideTip } from '../charts.js';
import { dFull, dShort, num, today, toKey } from '../format.js';
import { KNOCHEN, PHASEN, bewerten, blick, glaetteBilder, messen, phasen, schwerpunkte, vorbehalte, zeitlupeAus } from '../schwung.js';
import { liesSchwung, oeffne, sucheSchwuenge, verkleinere } from '../schwung-video.js';
import { archiv, neueId, packe } from '../schwungarchiv.js';
import { getAccess } from '../store.js';
import { segment } from './teile.js';

const FARBE = { links: '#ffd166', rechts: '#6fb0fb', mitte: '#f1f5fb', auf: '#6fb0fb', ab: '#ffd166', kopf: '#338ced', becken: '#d28e05', hand: '#00a888' };
const GROESSE = 'ok-garmin.groesse';
const merke = { get: () => { try { return Number(localStorage.getItem(GROESSE)) || null; } catch { return null; } }, set: (v) => { try { localStorage.setItem(GROESSE, v); } catch { /* nur für diesen Besuch */ } } };

// Bleibt beim Wechsel der Reiter erhalten, aber nicht über An- oder Abmelden hinweg.
let kasten = null, fuer = null;
export function schwung() {
  const a = getAccess(), key = a?.token ? `${a.repo} ${a.token}` : '';
  if (!kasten || key !== fuer) { const frisch = kasten?.anmelden(a?.token ? a : null); fuer = key; if (!frisch) kasten = baue(a?.token ? a : null); }
  return kasten.box;
}

function baue(zugang) {
  const box = h('div', { class: 'schwung' }), z = { groesse: merke.get(), stelle: 'start', skelett: true, tempo: 0.25, nr: 0 };
  const datei = h('input', { type: 'file', accept: 'video/*', class: 'versteckt', 'aria-label': 'Golfvideo auswählen', onchange: () => { const f = datei.files[0]; datei.value = ''; if (f) starte(f); } });
  const waehle = () => datei.click();
  const zeige = (...k) => { hideTip(); box.replaceChildren(datei, ...k.flat().filter(Boolean)); };

  // ---------- Gespeicherte Schwünge ----------
  let lager = zugang && archiv(zugang), liste = null, listenfehler = null;
  const platz = h('div', { class: 'w12 lagerplatz' });
  const RICHTUNG = { vorn: ['zum Ziel', 'vom Ziel weg'], linie: ['zum Ball', 'vom Ball weg'] };
  const weg = (v, art) => (Number.isFinite(v) ? (Math.abs(v) < 1 ? 'ruhig' : `${num(Math.abs(v))} cm ${RICHTUNG[art][v > 0 ? 0 : 1]}`) : '–');
  async function ladeListe() { const l = lager; if (!l) return; listenfehler = null; zeigeListe(); try { const neu = await l.liste(); if (l === lager) liste = neu; } catch (e) { if (l === lager) listenfehler = e.message; } zeigeListe(); }
  function zeigeListe() {
    const body = !lager ? empty('Schalte oben deine eigenen Daten frei, dann kannst du Schwünge speichern und auf jedem Gerät wieder öffnen.')
      : listenfehler ? h('div', null, h('p', { class: 'fehler' }, listenfehler), h('button', { class: 'knopf', type: 'button', onclick: ladeListe }, 'Noch einmal versuchen'))
        : !liste ? empty('Wird geladen.')
          : !liste.length ? empty('Noch nichts gespeichert. Werte ein Video aus und tippe auf „Speichern“.')
            : h('div', { class: 'lager' }, liste.map((e) => h('div', { class: 'schwungkarte' }, h('button', { type: 'button', onclick: () => oeffneAlt(e) }, e.bild ? h('img', { src: e.bild, alt: '' }) : h('span', { class: 'ohnebild' }), h('b', null, e.notiz || dFull(e.datum)), h('span', null, `${e.notiz ? `${dShort(e.datum)}, ` : ''}${e.art === 'vorn' ? 'von vorn' : 'Ziellinie'}`), h('span', null, `Tempo ${num(e.werte.verhaeltnis, 1)} : 1`)), loeschknopf(e))));
    platz.replaceChildren(tile('Deine gespeicherten Schwünge', { note: liste?.length ? `${liste.length === 1 ? '1 Schwung' : `${liste.length} Schwünge`}, zusammen ${num(liste.reduce((a, e) => a + e.bytes, 0) / 1e6, 1)} MB in deinem privaten Repository` : null,
      table: liste?.length > 1 ? () => ({ head: ['Datum', 'Notiz', 'Kamera', 'Tempo', 'Kopf im Treffmoment', 'Becken im Treffmoment', 'Kopfhöhe'], rows: liste.map((e) => [dFull(e.datum), e.notiz || '–', e.art === 'vorn' ? 'Von vorn' : 'Ziellinie', `${num(e.werte.verhaeltnis, 1)} : 1`, weg(e.werte.kopfTreff, e.art), weg(e.werte.beckenTreff, e.art), Number.isFinite(e.werte.kopfHochTreff) ? `${num(Math.abs(e.werte.kopfHochTreff))} cm ${e.werte.kopfHochTreff >= 0 ? 'höher' : 'tiefer'}` : '–']) }) : null }, body));
  }
  function loeschknopf(e) {
    const b = h('button', { class: 'link', type: 'button', onclick: async () => {
      if (!b.dataset.sicher) { b.dataset.sicher = '1'; b.textContent = 'Wirklich löschen?'; setTimeout(() => { if (b.isConnected && !b.disabled) { delete b.dataset.sicher; b.textContent = 'Löschen'; } }, 4000); return; }
      b.disabled = true; b.textContent = 'Wird gelöscht.'; try { liste = await lager.loesche(e.id); } catch (err) { listenfehler = err.message; } zeigeListe();
    } }, 'Löschen');
    return b;
  }
  async function oeffneAlt(e) {
    aufraeumen(); const stopp = z.stopp = new AbortController(), l = lager; zeige(h('div', { class: 'grid' }, tile('Schwung wird geladen', { span: 'w12' }, h('p', { role: 'status' }, `${num(e.bytes / 1e6, 1)} MB aus deinem Repository.`), h('button', { class: 'knopf', type: 'button', onclick: () => anfang() }, 'Abbrechen'))));
    try {
      const { kopf: k, bilder } = await l.lade(e.id); if (stopp.signal.aborted) return;
      const frames = k.frames.map((p, i) => ({ t: k.t0 + i * k.dt, p }));
      Object.assign(z, { id: e.id, notiz: e.notiz, datum: e.datum, film: bilder.map((b) => new Blob([b], { type: 'image/jpeg' })), frames, abschwung: k.abschwung, bilder: glaetteBilder(frames, k.dt, k.abschwung), dt: k.dt, crop: k.crop, ph: k.ph, ansicht: k.ansicht || null, lupe: k.lupe, lupeAuto: k.lupeAuto, funde: null, stelle: 'start', gesichert: true, neben: { cm: k.groesse } });
      await ergebnis();
    } catch (err) { if (!stopp.signal.aborted) { console.error(err); anfang(err.message); } }
  }
  async function speichere(sage) {
    const { frames, film, dt, crop, ph, m, stopp } = z, l = lager, runde = (v, k) => Math.round(v * k) / k;
    sage('Die Bilder werden verkleinert.'); const klein = await verkleinere(film);
    const poster = (await verkleinere([film[ph.treff]], 240, 0.6))[0]; let b = ''; for (const x of poster) b += String.fromCharCode(x);
    z.id ??= neueId(z.datum);
    const kopf = { schema: 1, t0: frames[0].t, dt, crop, ph, ansicht: z.ansicht, lupe: z.lupe, lupeAuto: z.lupeAuto, abschwung: z.abschwung, groesse: groesse(), frames: frames.map((f) => f.p && f.p.map((q) => [runde(q[0], 10), runde(q[1], 10), runde(q[2], 100)])) };
    const bytes = packe(kopf, klein); sage(`${num(bytes.length / 1e6, 1)} MB werden in dein privates Repository übertragen.`);
    const neu = await l.speichere({ id: z.id, datum: z.datum, notiz: z.notiz || '', art: m.art, lupe: z.lupe, bild: `data:image/jpeg;base64,${btoa(b)}`, werte: m }, bytes);
    if (l === lager) liste = neu; if (z.stopp === stopp) z.gesichert = true;
  }

  // ---------- Start ----------
  function anfang(fehler) {
    aufraeumen();
    const ziel = h('div', { class: 'ablage', ondragover: (e) => { e.preventDefault(); ziel.classList.add('drueber'); }, ondragleave: () => ziel.classList.remove('drueber'), ondrop: (e) => { e.preventDefault(); ziel.classList.remove('drueber'); const f = e.dataTransfer.files[0]; if (f) starte(f); } },
      fehler && h('p', { class: 'fehler', role: 'alert' }, fehler),
      h('h3', null, 'Golfvideo auswählen'), h('p', { class: 'note' }, 'Vom Handy oder Computer, am besten 5 bis 20 Sekunden mit einem ganzen Schwung.'),
      h('button', { class: 'knopf haupt', type: 'button', onclick: waehle }, 'Video auswählen'), groessenfeld(),
      h('p', { class: 'note' }, 'Die Auswertung läuft direkt auf deinem Gerät. Gespeichert wird nur, wenn du danach auf „Speichern“ tippst, und nur in deinem privaten Repository.'));
    zeige(h('div', { class: 'grid' },
      tile('Schwung auswerten', { span: 'w7' }, ziel),
      tile('So filmst du richtig', { span: 'w5' }, h('ul', { class: 'punkte' },
        h('li', null, h('b', null, 'Von vorn'), ': Die Kamera steht dir gegenüber, auf der anderen Seite des Balls. Zeigt Kopf, Becken, Gewicht und Stand.'),
        h('li', null, h('b', null, 'Entlang der Ziellinie'), ': Die Kamera steht hinter dir und schaut zum Ziel. Zeigt Vorbeugung, Abstand zum Ball und Handweg.'),
        h('li', null, 'Handy auf ein Stativ oder ans Bag stellen, etwa auf Hüfthöhe und waagerecht.'),
        h('li', null, 'Ganzer Körper im Bild, Hände auch oben sichtbar, möglichst niemand dahinter.'),
        h('li', null, 'Mit 120 oder 240 Bildern pro Sekunde filmen, falls dein Handy das kann. Vor dem Schwung eine Sekunde ruhig stehen.'))),
      tile('Was ein Handyvideo zeigt und was nicht', { span: 'w12' }, h('div', { class: 'zwei' },
        h('div', null, h('h3', null, 'Gut messbar'), h('p', { class: 'note' }, 'Tempo und Rhythmus, seitliche Wege und Höhe von Kopf und Becken, Veränderung der Körperneigung, die sieben Positionen des Schwungs.')),
        h('div', null, h('h3', null, 'Nur grob'), h('p', { class: 'note' }, 'Zentimeterangaben und Winkel einzelner Gelenke. Entscheidend ist der Vergleich mit deiner eigenen Ansprechhaltung und zwischen zwei Videos aus derselben Kameraposition.')),
        h('div', null, h('h3', null, 'Nicht messbar'), h('p', { class: 'note' }, 'Schlagfläche, Schlägerweg, Schlägerkopftempo und Ballflug. Auch die Drehung von Schulter und Hüfte lässt sich mit einer Kamera nicht verlässlich in Grad angeben, deshalb fehlt sie hier.'))))));
    box.querySelector('.grid').children[1].after(platz); zeigeListe(); if (lager && !liste) ladeListe();
  }
  const groesse = () => z.neben?.cm || z.groesse || 180;
  const groessenfeld = (nach) => h('label', { class: 'groesse' }, 'Deine Körpergröße in cm, für die Umrechnung in Zentimeter', h('input', { type: 'number', inputmode: 'numeric', min: '120', max: '220', placeholder: '180', value: z.neben?.cm || z.groesse, onchange: (e) => { const v = Number(e.target.value); z.groesse = v >= 120 && v <= 220 ? v : null; if (z.groesse) merke.set(z.groesse); nach?.(); } }));
  function aufraeumen() { z.stopp?.abort(); if (z.video) { z.video.pause(); URL.revokeObjectURL(z.video.src); z.video.removeAttribute('src'); } Object.assign(z, { video: null, info: null, funde: null, film: null, frames: null, bilder: null, ph: null, ansicht: null, lupe: null, nr: 0, stelle: 'start', id: null, notiz: '', gesichert: false, neben: null }); }

  // ---------- Auswerten ----------
  async function starte(file) {
    aufraeumen(); const stopp = z.stopp = new AbortController(), tag = toKey(new Date(file.lastModified || Date.now())); z.datum = tag > today() ? today() : tag;
    const balken = h('progress', { max: '1', value: '0' }), text = h('p', { role: 'status' }, 'Das Video wird geöffnet.');
    z.lade = (t, v) => { if (text.textContent !== t) text.textContent = t; if (v === undefined) balken.removeAttribute('value'); else balken.value = v; };
    const video = z.video = h('video', { playsinline: true, preload: 'auto' }); video.muted = true;
    zeige(h('div', { class: 'grid' }, tile('Auswertung läuft', { span: 'w12' }, h('div', { class: 'laeuft' }, h('div', { class: 'vorschau' }, video), h('div', null, text, balken, h('p', { class: 'note' }, 'Beim ersten Mal lädt dein Browser bis zu 55 MB für die Körpererkennung. Lass diesen Reiter geöffnet.'), h('button', { class: 'knopf', type: 'button', onclick: () => anfang() }, 'Abbrechen'))))));
    try {
      z.info = await oeffne(video, file); if (stopp.signal.aborted) return;
      z.lade('Die Körpererkennung wird geladen.');
      z.funde = await sucheSchwuenge(video, z.info, (v) => z.lade('Schritt 1 von 2: Dein Schwung wird gesucht.', v), stopp.signal);
      if (!z.funde.length) throw new Error('In diesem Video habe ich keinen vollständigen Schwung gefunden. Er muss vom Ansprechen bis zum Durchschwung zu sehen sein, mit dem ganzen Körper im Bild.');
      await feiner(0);
    } catch (err) { if (!stopp.signal.aborted) { console.error(err); anfang(err.message || 'Die Auswertung ist fehlgeschlagen.'); } }
  }
  async function feiner(nr) {
    const { stopp } = z, fund = z.funde[nr]; z.nr = nr;
    const { frames, dt, crop, film } = await liesSchwung(z.video, z.info, fund, (v) => z.lade('Schritt 2 von 2: Der Schwung wird Bild für Bild vermessen.', v), stopp.signal);
    if (frames.filter((f) => f.p).length < 8) throw new Error('Im Schwung war dein Körper zu selten erkennbar. Versuche es mit mehr Licht oder einem kleineren Abstand.');
    if (stopp.signal.aborted) return;
    const abschwung = fund.tief - fund.oben, bilder = glaetteBilder(frames, dt, abschwung), ph = phasen(bilder, dt, fund);
    Object.assign(z, { frames, film, abschwung, bilder, dt, crop, ph, ansicht: null, id: null, gesichert: false, stelle: 'start', lupe: zeitlupeAus((ph.treff - ph.oben) * dt) }); z.lupeAuto = z.lupe;
    await ergebnis();
  }

  // ---------- Ergebnis ----------
  async function ergebnis() {
    const { bilder, dt, crop } = z, spieler = baueSpieler(), film = h('div', { class: 'film' }), werte = h('div', { class: 'werteplatz' });
    const auto = blick(bilder, z.ph).art; let m0 = false;
    const rechne = () => {
      if (m0) geaendert();
      m0 = true;
      const m = messen(bilder, dt, z.ph, { ansicht: z.ansicht, groesseCm: groesse(), zeitlupe: z.lupe }); m.zeitGeschaetzt = z.lupe > 1; z.m = m;
      const liste = bewerten(m), punkte = schwerpunkte(liste), offen = vorbehalte(m, z.ansicht ? { schraeg: false } : blick(bilder, z.ph));
      if (!z.groesse && !z.neben) offen.push('Für die Zentimeter ist eine Körpergröße von 180 cm angenommen. Trage deine ein, dann passen sie besser.');
      if (z.lupe > 1) offen.push('Die Sekunden sind aus der gewählten Zeitlupe zurückgerechnet. Das Verhältnis von Rückschwung zu Abschwung hängt davon nicht ab.');
      const gruppen = [...new Set(liste.map((x) => x.gruppe))];
      hideTip();
      werte.replaceChildren(h('div', { class: 'grid' },
        tile(punkte.length ? 'Daran arbeiten' : 'Deine Schwerpunkte', { span: 'w5', note: punkte.length ? 'Das Wichtigste zuerst, höchstens drei Punkte' : null }, punkte.length ? h('ol', { class: 'rat' }, punkte.map((x) => h('li', null, h('h3', null, x.uebung[0]), h('p', { class: 'note' }, `${x.name}: ${x.wert}.`), h('p', null, x.uebung[1]), x.phase && h('button', { class: 'knopf klein', type: 'button', onclick: () => gehe(x.phase, true) }, 'Im Video ansehen')))) : empty('In den messbaren Punkten fällt nichts deutlich aus dem Rahmen. Filme als Nächstes aus der anderen Richtung, dort siehst du andere Dinge.')),
        tile('Tempo', { span: 'w7', note: 'Zeit bis zum Umkehrpunkt und von dort bis zum Ball' }, tempo(m)),
        tile('Alle Messwerte', { span: 'w12', note: m.art === 'vorn' ? `Gefilmt von vorn, ${m.rechts ? 'Rechtshänder' : 'Linkshänder'} erkannt` : `Gefilmt entlang der Ziellinie, ${m.rechts ? 'Rechtshänder' : 'Linkshänder'} erkannt`, legend: h('ul', { class: 'legend' }, h('li', { class: 'stand' }, 'im üblichen Bereich'), h('li', { class: 'stand warn' }, 'auffällig'), h('li', { class: 'stand info' }, 'nur gemessen')) },
          h('div', { class: 'messung' }, gruppen.map((g) => h('section', null, h('h3', null, g), liste.filter((x) => x.gruppe === g).map((x) => h('div', { class: 'mess' }, h('p', { class: `stand ${x.ton === 'gut' ? '' : x.ton}` }, x.name), h('p', { class: 'wert' }, x.wert, x.grob && h('small', null, 'grob')), h('p', { class: 'note' }, x.text), h('p', { class: 'klein' }, x.bereich, x.phase && h('button', { class: 'link', type: 'button', onclick: () => gehe(x.phase, true) }, 'Ansehen')))))))),
        tile('Verlauf', { span: 'w8', note: '0 s ist der Treffmoment', legend: legend([{ name: 'Handtempo', color: FARBE.hand, line: true }, { name: 'Kopf', color: FARBE.kopf, line: true }, { name: 'Becken', color: FARBE.becken, line: true }]) }, verlauf(m)),
        tile('Wie genau ist das?', { span: '' }, h('ul', { class: 'punkte' }, offen.map((t) => h('li', null, t)), h('li', null, 'Die Vergleichswerte stammen aus Bewegungslaboren, die Studie zum Kopf hatte nur acht Teilnehmer. Nimm sie als Orientierung, nicht als Vorschrift.')),
          h('p', { class: 'klein' }, 'Quellen: ', [['Tempo', 'https://mygolfspy.com/news-opinion/the-ideal-tempo-is-3-to-1-myth-or-fact-heres-what-tour-players-do/'], ['Zeiten', 'https://www.mytpi.com/articles/biomechanics/measuring-the-timing-of-the-golf-swing-from-video'], ['Becken', 'https://golf.psu.edu/biomechanics-of-golf/biomechanical-assessment-of-3d-data/linear-motions'], ['Kopf', 'https://ojs.ub.uni-konstanz.de/cpa/article/view/1991/1859']].flatMap(([t, u], i) => [i ? ', ' : '', h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, t)])))));
      spieler.male();
    };

    // Filmstreifen mit den sieben Positionen
    const kacheln = Object.fromEntries(PHASEN.map(([k, name]) => { const c = h('canvas', { width: '260', height: String(Math.round((260 * crop.h) / crop.w)) }); return [k, { c, el: h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => gehe(k) }, c, h('span', null, name)) }]; }));
    film.append(...Object.values(kacheln).map((k) => k.el));
    const zeichne = async (k) => {
      const f = bilder[z.ph[k]], { c } = kacheln[k], g = c.getContext('2d'), q = c.width / crop.w; const bild = await createImageBitmap(z.film[z.ph[k]]);
      g.drawImage(bild, 0, 0, c.width, c.height); bild.close(); g.lineWidth = 3; g.lineCap = 'round';
      for (const [a, b] of KNOCHEN) { g.strokeStyle = a % 2 !== b % 2 ? FARBE.mitte : a % 2 ? FARBE.links : FARBE.rechts; g.beginPath(); g.moveTo((f.z[a][0] - crop.x) * q, (f.z[a][1] - crop.y) * q); g.lineTo((f.z[b][0] - crop.x) * q, (f.z[b][1] - crop.y) * q); g.stroke(); }
    };
    const gehe = (k, hin) => { z.stelle = k; spieler.zu(z.ph[k]); if (hin) spieler.el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }); };
    z.markiere = () => { for (const [k, { el }] of Object.entries(kacheln)) el.setAttribute('aria-pressed', String(k === z.stelle)); };
    // Eine Position von Hand verschieben, ohne die Reihenfolge zu verletzen
    z.setze = async (i) => {
      const n = PHASEN.findIndex(([k]) => k === z.stelle), vor = n ? z.ph[PHASEN[n - 1][0]] : -1, nach = n < 6 ? z.ph[PHASEN[n + 1][0]] : bilder.length;
      if (i <= vor || i >= nach) { spieler.sage(`„${PHASEN[n][1]}“ muss zwischen den Nachbarpositionen liegen.`); return; }
      z.ph = { ...z.ph, [z.stelle]: i }; rechne(); await zeichne(z.stelle); spieler.zu(i); spieler.sage(`„${PHASEN[n][1]}“ gesetzt, alle Werte neu berechnet.`);
    };

    const wahl = h('div', { class: 'einstellung' },
      h('label', null, 'Kamera', h('select', { onchange: (e) => { z.ansicht = e.target.value || null; rechne(); } }, [['', `Auto: ${auto === 'vorn' ? 'von vorn' : 'Ziellinie'}`], ['vorn', 'Von vorn'], ['linie', 'Entlang der Ziellinie']].map(([v, t]) => h('option', { value: v, selected: (z.ansicht || '') === v }, t)))),
      h('label', null, 'Aufnahme', h('select', { onchange: (e) => { z.lupe = Number(e.target.value); rechne(); } }, [1, 2, 4, 8, 10].map((v) => h('option', { value: String(v), selected: v === z.lupe }, v === 1 ? 'Normales Tempo' : `Zeitlupe ${v}-fach${v === z.lupeAuto ? ' (geschätzt)' : ''}`)))),
      z.funde?.length > 1 && h('label', null, 'Schwung', h('select', { onchange: (e) => wechsle(Number(e.target.value)) }, z.funde.map((f, i) => [f, i]).sort((a, b) => a[0].von - b[0].von).map(([f, i], n) => h('option', { value: String(i), selected: i === z.nr }, `Schwung ${n + 1}, bei ${num(f.tief, 1)} s`)))),
      groessenfeld(() => { z.neben = null; rechne(); }));
    const stand = h('p', { class: 'note', role: 'status' }), sichern = h('button', { class: 'knopf haupt', type: 'button', onclick: async () => {
      sichern.disabled = true; try { await speichere((t) => { stand.textContent = t; }); stand.textContent = 'Gespeichert. Du findest den Schwung unter „Schwunganalyse“ auf jedem Gerät, auf dem du angemeldet bist.'; } catch (e) { stand.textContent = e.message; } knopf();
    } });
    const knopf = () => { sichern.textContent = z.gesichert ? 'Gespeichert' : z.id ? 'Änderungen speichern' : 'Speichern'; sichern.disabled = z.gesichert; };
    const geaendert = () => { if (z.gesichert) stand.textContent = ''; z.gesichert = false; knopf(); };
    const ablage = h('div', { class: 'ablegen' }, lager ? [
      h('label', null, 'Datum', h('input', { type: 'date', value: z.datum, max: today(), onchange: (e) => { if (e.target.value && e.target.value <= today()) { z.datum = e.target.value; geaendert(); } } })),
      h('label', null, 'Notiz, zum Beispiel der Schläger', h('input', { type: 'text', maxlength: '60', placeholder: 'Eisen 7', value: z.notiz, oninput: (e) => { z.notiz = e.target.value.trim(); geaendert(); } })),
      sichern, h('p', { class: 'klein' }, 'Gespeichert werden die Einzelbilder dieses Schwungs, die Linien und alle Werte in deinem privaten Repository bei GitHub. Das ganze Originalvideo mit Ton bleibt nur auf deinem Gerät.'), stand]
      : h('p', { class: 'note' }, 'Zum Speichern musst du oben deine eigenen Daten freischalten.'));
    knopf();
    zeige(h('div', { class: 'grid' }, tile('Dein Schwung', { span: 'w12' }, h('div', { class: 'buehne' }, spieler.el, h('div', { class: 'neben' }, spieler.steuer, wahl, h('div', { class: 'reihe' }, h('button', { class: 'knopf', type: 'button', onclick: () => anfang() }, 'Zur Übersicht'), h('button', { class: 'knopf', type: 'button', onclick: waehle }, 'Anderes Video'))))),
      tile('Schwung speichern', { span: 'w12' }, ablage),
      tile('Die sieben Positionen', { span: 'w12', note: 'Antippen springt im Video dorthin' }, film)), werte);
    rechne();
    const { stopp } = z;
    for (const [k] of PHASEN) { if (stopp.signal.aborted) return; await zeichne(k); }
    if (!stopp.signal.aborted) gehe('start');
  }
  async function wechsle(nr) {
    const text = h('p', { role: 'status' }), balken = h('progress', { max: '1', value: '0' }); z.lade = (t, v) => { text.textContent = t; balken.value = v ?? 0; };
    zeige(h('div', { class: 'grid' }, tile('Auswertung läuft', { span: 'w12' }, text, balken)));
    const { stopp } = z; try { await feiner(nr); } catch (err) { if (!stopp.signal.aborted) anfang(err.message); }
  }

  // ---------- Videospieler mit Linien ----------
  function baueSpieler() {
    const { film, bilder, dt, crop } = z, n = bilder.length, svg = s('svg', { viewBox: `${crop.x} ${crop.y} ${crop.w} ${crop.h}`, 'aria-hidden': 'true' }), flaeche = h('canvas', { width: String(crop.w), height: String(crop.h) }), g = flaeche.getContext('2d');
    let an = 0, laeuft = false, soll = 0, malt = false;
    const meldung = h('p', { class: 'note', role: 'status' }), regler = h('input', { type: 'range', min: '0', max: String(n - 1), step: '1', value: '0', 'aria-label': 'Bild im Schwung', oninput: () => zu(Number(regler.value)) }), zeit = h('span', { class: 'note' });
    const start = h('button', { class: 'knopf haupt', type: 'button', onclick: () => (laeuft ? halt() : spiele()) }, 'Abspielen');
    // Bild und Linien erscheinen immer zusammen. Ist das Gerät zu langsam, fallen Bilder aus.
    async function bringe(i) {
      soll = i; if (malt) return; malt = true;
      try { while (an !== soll || !g.fertig) { const k = soll, b = await createImageBitmap(film[k]); if (!g.fertig) { flaeche.width = b.width; flaeche.height = b.height; g.fertig = true; } g.drawImage(b, 0, 0, flaeche.width, flaeche.height); b.close(); an = k; male(); } } finally { malt = false; }
    }
    const griff = (f) => [(f.p[15][0] + f.p[16][0]) / 2, (f.p[15][1] + f.p[16][1]) / 2], huefte = (p) => [(p[23][0] + p[24][0]) / 2, (p[23][1] + p[24][1]) / 2], hals = (p) => [(p[11][0] + p[12][0]) / 2, (p[11][1] + p[12][1]) / 2];
    const male = () => {
      const f = bilder[an], a = bilder[z.ph.start], linie = (x, y, farbe, cls) => s('line', { x1: x[0], y1: x[1], x2: y[0], y2: y[1], stroke: farbe, class: cls });
      regler.value = an; const sek = (f.t - bilder[z.ph.treff].t) / z.lupe; zeit.textContent = `Bild ${an + 1} von ${n}, ${num(Math.abs(sek), 2)} s ${sek <= 0 ? 'vor' : 'nach'} dem Treffmoment`;
      if (!z.skelett) { svg.replaceChildren(); return; }
      const fuss = [27, 28].map((j) => f.p[j][0] - a.p[j][0]).sort((x, y) => Math.abs(x) - Math.abs(y))[0], kopf = [(a.p[7][0] + a.p[8][0]) / 2 + fuss, (a.p[7][1] + a.p[8][1]) / 2], hu = huefte(a.p), T = Math.hypot(hals(a.p)[0] - hu[0], hals(a.p)[1] - hu[1]);
      const weg = (von, bis, farbe) => bis > von && s('path', { d: pathOf(bilder.slice(von, bis + 1).map(griff)), stroke: farbe, class: 'hand' });
      svg.replaceChildren(...[
        s('circle', { cx: kopf[0], cy: kopf[1], r: T * 0.27, class: 'marke' }), linie([hu[0] + fuss, hu[1] - T * 0.35], [hu[0] + fuss, hu[1] + T * 0.35], null, 'marke'),
        weg(z.ph.start, Math.min(an, z.ph.oben), FARBE.auf), weg(z.ph.oben, Math.min(an, z.ph.ende), FARBE.ab),
        ...KNOCHEN.map(([x, y]) => linie(f.z[x], f.z[y], x % 2 !== y % 2 ? FARBE.mitte : x % 2 ? FARBE.links : FARBE.rechts, 'knochen')), linie(hals(f.z), huefte(f.z), FARBE.mitte, 'knochen'),
      ].filter(Boolean));
    };
    const zu = (i) => { halt(); const k0 = Math.max(0, Math.min(n - 1, i)); meldung.textContent = ''; const k = PHASEN.find(([p]) => z.ph[p] === k0)?.[0]; if (k) z.stelle = k; z.markiere?.(); stelle(); bringe(k0); };
    const halt = () => { if (!laeuft) return; laeuft = false; start.textContent = 'Abspielen'; };
    const spiele = () => {
      const ziel = Math.min(n - 1, z.ph.ende + 2); let pos = soll >= z.ph.ende ? z.ph.start : soll, vorher = performance.now(); laeuft = true; start.textContent = 'Anhalten';
      const tick = (jetzt) => { if (!laeuft) return; if (!flaeche.isConnected) { halt(); return; } pos += (Math.max(0, jetzt - vorher) / 1000) * z.tempo * z.lupe / dt; vorher = jetzt; bringe(Math.min(ziel, Math.floor(pos))); if (pos >= ziel) { halt(); return; } requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    };
    const name = h('b'), stelle = () => { name.textContent = PHASEN.find(([k]) => k === z.stelle)[1]; };
    const tempi = h('div'), malTempi = () => tempi.replaceChildren(segment('Abspieltempo', [[0.1, '1/10'], [0.25, '1/4'], [1, 'Original']], z.tempo, (v) => { z.tempo = v; malTempi(); })); malTempi();
    const linien = h('label', { class: 'hak' }, h('input', { type: 'checkbox', checked: z.skelett, onchange: (e) => { z.skelett = e.target.checked; male(); } }), 'Linien einblenden');
    const el = h('div', { class: 'spieler', style: { 'aspect-ratio': `${crop.w} / ${crop.h}`, '--v': String(crop.w / crop.h) } }, flaeche, svg);
    const steuer = h('div', { class: 'steuer' }, h('div', { class: 'reihe' }, start, tempi), regler, zeit, h('div', { class: 'reihe' }, h('button', { class: 'knopf', type: 'button', onclick: () => zu(soll - 1) }, 'Bild zurück'), h('button', { class: 'knopf', type: 'button', onclick: () => zu(soll + 1) }, 'Bild vor')),
      h('div', { class: 'korrektur' }, h('p', { class: 'note' }, 'Gewählte Position: ', name, '. Passt sie nicht genau, geh zum richtigen Bild und setze sie neu.'), h('button', { class: 'knopf', type: 'button', onclick: () => z.setze(soll) }, 'Dieses Bild übernehmen'), meldung),
      linien, h('p', { class: 'klein' }, 'Gestrichelt: Kopf und Becken beim Ansprechen. Handweg blau im Rückschwung, gelb danach.'));
    stelle();
    return { el, steuer, male, zu, sage: (t) => { meldung.textContent = t; } };
  }

  // ---------- Diagramme ----------
  const tempo = (m) => h('div', { class: 'tempo' }, h('p', { class: 'zahl' }, num(m.verhaeltnis, 1), h('small', null, ': 1')), h('div', { class: 'takt', role: 'img', 'aria-label': `Rückschwung ${num(m.rueck, 2)} Sekunden, Abschwung ${num(m.ab, 2)} Sekunden` }, [['Rückschwung', m.rueck, FARBE.auf], ['Abschwung', m.ab, FARBE.ab]].map(([t, v, c]) => h('div', { style: { flex: `${v} 1 0` } }, h('i', { style: { background: c } }), h('span', null, t), h('b', null, `${num(v, 2)} s`)))),
    h('p', { class: 'note' }, `Mit der Bildrate dieses Videos liegt das Verhältnis zwischen ${num(m.spanne[0], 1)} und ${num(m.spanne[1], 1)}. Rund zwei Drittel der Tourspieler liegen mit dem Driver zwischen 2,7 und 5,1.`));
  function verlauf(m) {
    const { ph } = z, von = Math.max(0, ph.start - 2), bis = Math.min(z.bilder.length - 1, ph.ende + 2), t = m.verlauf.t.slice(von, bis + 1), r = m.art === 'vorn' ? ['zum Ziel', 'vom Ziel weg'] : ['zum Ball', 'vom Ball weg'];
    const felder = [{ titel: 'Handtempo in km/h', hoehe: 110, null0: true, reihen: [['Handtempo', FARBE.hand, m.verlauf.hand]] }, { titel: `Kopf und Becken in cm, nach oben ${r[0]}`, hoehe: 130, reihen: [['Kopf', FARBE.kopf, m.verlauf.kopf], ['Becken', FARBE.becken, m.verlauf.becken]] }];
    return responsive(334, 'Handtempo sowie Weg von Kopf und Becken über die Zeit', (svg, w) => {
      const left = 38, right = w - 12, xAt = (i) => left + ((t[i] - t[0]) / (t.at(-1) - t[0])) * (right - left), marken = []; let y0 = 40;
      for (const f of felder) {
        const top = y0, bottom = y0 + f.hoehe, alle = f.reihen.flatMap(([, , v]) => v.slice(von, bis + 1)); y0 = bottom + 34;
        let lo = f.null0 ? 0 : Math.min(-5, ...alle), hi = Math.max(5, ...alle); const pad = (hi - lo) * 0.06; hi += pad; if (!f.null0) lo -= pad; const y = (v) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
        svg.append(s('text', { x: left, y: top - 8, class: 'tick' }, f.titel)); for (const k of ticks(lo, hi, 3)) svg.append(s('line', { x1: left, x2: right, y1: y(k), y2: y(k), class: k === 0 ? 'axis' : 'raster' }), s('text', { x: left - 8, y: y(k) + 4, class: 'tick', 'text-anchor': 'end' }, num(k)));
        for (const [name, farbe, v] of f.reihen) { const l = v.slice(von, bis + 1); svg.append(s('path', { d: pathOf(l.map((q, i) => [xAt(i), y(q)])), class: 'line', stroke: farbe })); marken.push({ name, farbe, l, y, einheit: f.null0 ? 'km/h' : 'cm' }); }
      }
      const unten = y0 - 34;
      for (const [k, name] of [['oben', 'Umkehrpunkt'], ['treff', 'Treffmoment']]) { const x = xAt(ph[k] - von); svg.append(s('line', { x1: x, x2: x, y1: 18, y2: unten, class: 'ref' }), s('text', { x: x + (k === 'oben' ? -5 : 5), y: 12, class: 'tick', 'text-anchor': k === 'oben' ? 'end' : 'start' }, name)); }
      for (const k of ticks(t[0], t.at(-1), Math.max(3, Math.min(8, Math.floor(w / 90))))) svg.append(s('text', { x: left + ((k - t[0]) / (t.at(-1) - t[0])) * (right - left), y: unten + 18, class: 'tick', 'text-anchor': 'middle' }, `${num(k || 0, 1)} s`));
      const kreuz = s('g', { class: 'cross' }); svg.append(kreuz);
      reader(svg, { n: t.length, xAt, left, right, top: 0, bottom: unten, onPick: (i, cx, cy) => { kreuz.replaceChildren(s('line', { x1: xAt(i), x2: xAt(i), y1: 18, y2: unten }), ...marken.map((q) => s('circle', { cx: xAt(i), cy: q.y(q.l[i]), r: 4, fill: q.farbe, class: 'ring' }))); showTip(cx, cy, `${num(t[i], 2)} s`, marken.map((q) => ({ name: q.name, color: q.farbe, value: q.einheit === 'cm' ? `${num(Math.abs(q.l[i]))} cm ${q.l[i] >= 0 ? r[0] : r[1]}` : `${num(q.l[i])} km/h` }))); }, onLeave: () => { kreuz.replaceChildren(); hideTip(); } });
    });
  }

  anfang();
  return { box, /** Neu angemeldet: eine frische Auswertung bleibt offen und lässt sich jetzt speichern. Beim Abmelden verschwindet alles. */
    anmelden(neu) { if (!neu || zugang || !z.ph) { aufraeumen(); return false; } zugang = neu; lager = archiv(neu); liste = null; ergebnis(); return true; } };
}
