// Schwunganalyse ohne Browser: aus Körperpunkten je Bild werden Phasen, Messwerte und Hinweise.
// Ein Bild ist { t, p }: Zeit in Sekunden und 33 Punkte [x, y, Sichtbarkeit] in Bildpunkten.
import { num, signed } from './format.js';

export const LAGE = { nase: 0, ohrL: 7, ohrR: 8, schulterL: 11, schulterR: 12, ellbogenL: 13, ellbogenR: 14, handL: 15, handR: 16, hueL: 23, hueR: 24, knieL: 25, knieR: 26, fussL: 27, fussR: 28 };
export const KNOCHEN = [[11, 12], [23, 24], [11, 23], [12, 24], [11, 13], [13, 15], [15, 19], [12, 14], [14, 16], [16, 20], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]];
export const PHASEN = [['start', 'Ansprechen'], ['halbRueck', 'Halber Rückschwung'], ['oben', 'Umkehrpunkt'], ['halbAb', 'Halber Abschwung'], ['treff', 'Treffmoment'], ['halbDurch', 'Durchschwung'], ['ende', 'Endposition']];

const GRAD = 180 / Math.PI;
const klemme = (v, a, b) => Math.max(a, Math.min(b, v));
export const median = (l) => { const x = l.filter(Number.isFinite).sort((a, b) => a - b), n = x.length; return n ? (x[(n - 1) >> 1] + x[n >> 1]) / 2 : NaN; };
const mitte = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const weit = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const paar = (p, a, b) => mitte(p[a], p[b]);
/** Beide Hände am Griff: das besser sichtbare Handgelenk zählt mehr */
const griff = (p) => { const a = p[15], b = p[16], u = a[2] ** 2 + 0.01, v = b[2] ** 2 + 0.01; return [(a[0] * u + b[0] * v) / (u + v), (a[1] * u + b[1] * v) / (u + v)]; };
const rumpf = (p) => weit(paar(p, 11, 12), paar(p, 23, 24));

// ---------- Bildrate aus der MP4- oder MOV-Datei ----------
/** Liest nur die Verzeichnisse der Datei, nicht das ganze Video. Gibt null zurück, wenn es kein MP4/MOV ist. */
export async function bildrate(file) {
  const kopf = async (at) => { const v = new DataView(await file.slice(at, at + 16).arrayBuffer()); if (v.byteLength < 8) return null; let size = v.getUint32(0), head = 8; if (size === 1 && v.byteLength === 16) { size = Number(v.getBigUint64(8)); head = 16; } return { size: size || file.size - at, head, name: String.fromCharCode(v.getUint8(4), v.getUint8(5), v.getUint8(6), v.getUint8(7)) }; };
  for (let at = 0; at < file.size;) {
    const k = await kopf(at); if (!k || k.size < 8) return null;
    if (k.name === 'moov') return ausMoov(new DataView(await file.slice(at + k.head, at + k.size).arrayBuffer()));
    at += k.size;
  }
  return null;
}
function ausMoov(v) {
  const kinder = function* (a, b) { for (let i = a; i + 8 <= b;) { const size = v.getUint32(i); if (size < 8) return; yield [String.fromCharCode(...[4, 5, 6, 7].map((k) => v.getUint8(i + k))), i + 8, Math.min(b, i + size)]; i += size; } };
  const finde = (a, b, ...weg) => { for (const [n, x, y] of kinder(a, b)) if (n === weg[0]) return weg.length > 1 ? finde(x, y, ...weg.slice(1)) : [x, y]; return null; };
  for (const [n, a, b] of kinder(0, v.byteLength)) {
    if (n !== 'trak') continue;
    const art = finde(a, b, 'mdia', 'hdlr'), zeit = finde(a, b, 'mdia', 'mdhd'), tab = finde(a, b, 'mdia', 'minf', 'stbl', 'stts');
    if (!art || !zeit || !tab || v.getUint32(art[0] + 8) !== 0x76696465) continue; // "vide"
    const skala = v.getUint32(zeit[0] + (v.getUint8(zeit[0]) === 1 ? 20 : 12)); let anzahl = 0, dauer = 0;
    for (let i = 0, m = v.getUint32(tab[0] + 4); i < m; i++) { const c = v.getUint32(tab[0] + 8 + i * 8); anzahl += c; dauer += c * v.getUint32(tab[0] + 12 + i * 8); }
    const fps = (anzahl * skala) / dauer; return fps >= 5 && fps <= 1000 ? fps : null;
  }
  return null;
}

// ---------- Personen verfolgen und Schwünge finden ----------
/** Verbindet die Haltungen aufeinanderfolgender Bilder zu je einer Spur pro Person */
export function spuren(frames, groesse) {
  const alle = [];
  for (const f of frames) {
    const frei = f.poses.filter((q, i) => !f.poses.slice(0, i).some((o) => weit(paar(o.p, 23, 24), paar(q.p, 23, 24)) < rumpf(q.p) * 0.4));
    const moeglich = frei.flatMap((q) => alle.map((s) => { const l = s.at(-1); return { q, s, d: weit(paar(l.p, 23, 24), paar(q.p, 23, 24)) / (rumpf(l.p) + groesse * 0.01) + Math.abs(Math.log(rumpf(q.p) / rumpf(l.p))) + (f.t - l.t) * 0.3 }; })).filter((x) => x.d < 1.4).sort((a, b) => a.d - b.d);
    const weg = new Set(), da = new Set();
    for (const { q, s } of moeglich) if (!weg.has(q) && !da.has(s)) { s.push({ t: f.t, ...q }); weg.add(q); da.add(s); }
    for (const q of frei) if (!weg.has(q)) alle.push([{ t: f.t, ...q }]);
  }
  return alle.filter((s) => s.length >= 8);
}

/** Handhöhe je Bild: 0 = Hüfte, 1 = Schulter */
const handhoehe = (frames) => { const T = median(frames.map((f) => rumpf(f.p))); return frames.map((f) => (paar(f.p, 23, 24)[1] - griff(f.p)[1]) / T); };

/** Sucht das Muster unten, oben, unten, oben. Zeitlupe ist erlaubt, darum zählen Verhältnisse und keine festen Dauern. */
export function schwuenge(spur) {
  const roh = handhoehe(spur), h = roh.map((v, i) => median(roh.slice(Math.max(0, i - 1), i + 2))), n = h.length, funde = [];
  if (median(spur.map((f) => (paar(f.p, 23, 24)[1] - paar(f.p, 11, 12)[1]) / rumpf(f.p))) < 0.4) return []; // liegt quer im Bild
  const T = median(spur.map((f) => rumpf(f.p)));
  for (let m = 2; m < n - 2; m++) {
    // Am Ball sind die Hände oft nur in einem einzigen groben Bild tief. Ein einzelner Messfehler springt dagegen aus voller Höhe.
    if (roh[m] > 0.5 || roh[m] < -0.7 || roh[m] > Math.min(roh[m - 1], roh[m + 1]) || Math.min(roh[m - 1], roh[m + 1]) > 0.95) continue;
    // Nach beiden Seiten bis zum Gipfel steigen, dabei kleine Dellen überspringen
    const gipfel = (dir) => { let best = m; for (let i = m + dir; i >= 0 && i < n; i += dir) { if (roh[i] > roh[best]) best = i; else if (roh[best] > 0.7 && roh[best] - h[i] > 0.35) break; else if (h[i] < roh[m] - 0.25) break; } return best; };
    const a = gipfel(-1), b = gipfel(1); if (roh[a] < 0.7 || roh[b] < 0.7) continue;
    let s = a; while (s > 0 && h[s] > 0.35) s--;
    if (h[s] > 0.6) continue;
    let ab = a; while (ab < m && h[ab + 1] >= roh[a] - 0.12) ab++;
    const D = spur[m].t - spur[ab].t, U = spur[a].t - spur[s].t; if (D <= 0 || D > 8 || U < D * 0.45) continue;
    const tempi = []; for (let i = a + 1; i <= Math.min(b, m + (m - ab) + 1); i++) tempi.push(weit(griff(spur[i].p), griff(spur[i - 1].p)) / T / (spur[i].t - spur[i - 1].t));
    const tempo = tempi.sort((x, y) => y - x)[Math.min(1, tempi.length - 1)];
    funde.push({ von: spur[s].t, oben: spur[a].t, tief: spur[m].t, ende: spur[b].t, bis: spur[b].t, hub: Math.min(roh[a], 1.6) + Math.min(roh[b], 1.6) - 2 * roh[m], tempo });
  }
  const max = Math.max(...funde.map((f) => f.tempo));
  return funde.map((f) => ({ ...f, wert: f.hub + 2 * (f.tempo / max) + Math.min(1, T / 100) })).sort((a, b) => b.wert - a.wert).filter((f, i, l) => !l.slice(0, i).some((g) => f.von < g.bis && g.von < f.bis));
}

// ---------- Glätten ----------
/** Lücken füllen, Ausreißer entfernen und mit einer örtlichen Parabel glätten */
export function glaette(werte, halb) {
  const n = werte.length, ok = werte.map((v, i) => (Number.isFinite(v) ? i : -1)).filter((i) => i >= 0); if (!ok.length) return werte;
  const voll = []; let k = 0;
  for (let i = 0; i < n; i++) { while (k < ok.length - 1 && ok[k + 1] <= i) k++; const a = ok[k], b = ok[Math.min(k + 1, ok.length - 1)]; voll.push(i <= a || a === b ? werte[a] : werte[a] + ((werte[b] - werte[a]) * (i - a)) / (b - a)); }
  const med = voll.map((v, i) => (i && i < n - 1 ? median([voll[i - 1], v, voll[i + 1]]) : v));
  return med.map((_, i) => {
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, a = 0, b = 0, c = 0;
    for (let j = Math.max(0, i - halb); j <= Math.min(n - 1, i + halb); j++) { const d = j - i, g = (1 - (d / (halb + 1)) ** 2) ** 2, y = med[j]; s0 += g; s1 += g * d; s2 += g * d * d; s3 += g * d ** 3; s4 += g * d ** 4; a += g * y; b += g * d * y; c += g * d * d * y; }
    const det = s0 * (s2 * s4 - s3 * s3) - s1 * (s1 * s4 - s2 * s3) + s2 * (s1 * s3 - s2 * s2);
    return Math.abs(det) < 1e-9 ? a / s0 : (a * (s2 * s4 - s3 * s3) - s1 * (b * s4 - s3 * c) + s2 * (b * s3 - s2 * c)) / det;
  });
}
export function glaetteBilder(frames, dt, abschwung) {
  const halb = Math.max(2, Math.round((abschwung / dt) * 0.18)), spalte = (f) => glaette(frames.map(f), halb), out = frames.map((f) => ({ t: f.t, p: [], sicher: !!f.p }));
  for (let j = 0; j < 33; j++) {
    const v = frames.map((f) => f.p?.[j][2] ?? 0);
    for (const k of [0, 1]) spalte((f) => f.p?.[j][k] ?? NaN).forEach((x, i) => { (out[i].p[j] ??= [0, 0, v[i]])[k] = x; });
  }
  // z: Punkte zum Zeichnen. Sie bleiben genau dort, wo sie im Bild erkannt wurden, nur grobe Ausreißer weichen dem geglätteten Punkt.
  const T = median(out.map((f) => rumpf(f.p)));
  out.forEach((f, i) => { f.z = f.p.map((q, j) => { const r = frames[i].p?.[j]; return r && weit(r, q) < T * 0.2 ? [r[0], r[1]] : [q[0], q[1]]; }); });
  return out;
}

// ---------- Phasen ----------
/** Findet die sieben Positionen. Der Ton hilft nicht: In Probevideos kam das Treffgeräusch 20 bis 140 ms nach dem Bild. */
export function phasen(b, dt, fund, ansicht = null) {
  const h = handhoehe(b), T = median(b.map((f) => rumpf(f.p))), n = b.length, um = (t) => klemme(Math.round((t - b[0].t) / dt), 0, n - 1);
  const g = b.map((f) => { const q = griff(f.p), u = paar(f.p, 23, 24); return [q[0] - u[0], q[1] - u[1]]; }), v = g.map((q, i) => { const a = g[Math.max(0, i - 1)], c = g[Math.min(n - 1, i + 1)]; return weit(a, c) / T / dt / (i && i < n - 1 ? 2 : 1); });
  const spitze = (von, bis, f) => { let k = von; for (let i = von; i <= bis; i++) if (f(i) > f(k)) k = i; return k; };
  const slack = Math.max(2, Math.round((fund.tief - fund.oben) / dt * 0.5) + Math.round(0.1 / dt));
  const tief0 = um(fund.tief), oben0 = um(fund.oben);
  let oben = spitze(Math.max(0, oben0 - slack), Math.min(tief0, oben0 + slack), (i) => h[i]);
  const ende0 = Math.min(n - 1, um(fund.ende) + slack);
  const tief = spitze(oben + 1, Math.min(ende0, tief0 + slack), (i) => -h[i]);
  // Hält jemand oben kurz an, beginnt der Abschwung erst mit dem letzten hohen Bild.
  while (oben < tief - 2 && h[oben + 1] > h[oben] - 0.015 && v[oben + 1] < v[spitze(oben, tief, (i) => v[i])] * 0.12) oben++;
  const auf = spitze(Math.max(0, um(fund.von) - Math.round(0.2 / dt)), Math.max(1, oben - 1), (i) => (h[i] < 0.95 ? v[i] : 0)); let start = auf;
  while (start > 0 && v[start] > v[auf] * 0.1) start--;
  const ruhig = b.slice(Math.max(0, start - Math.max(2, Math.round((oben - start) * 0.25))), start + 1), adr = [median(ruhig.map((f) => griff(f.p)[0] - paar(f.p, 23, 24)[0])), 0];
  // Die Hände sind kurz vor dem Ball am tiefsten. Von vorn zeigt der Durchgang am Startpunkt den Treffmoment genauer.
  const D = tief - oben, spaet = Math.min(n - 1, tief + Math.round(D * 0.3)); let treff = tief;
  if ((ansicht || blick(b, { start }).art) === 'vorn') { const ziel = Math.sign(g[Math.min(n - 1, tief + Math.max(1, Math.round(D * 0.4)))][0] - g[Math.max(0, tief - Math.max(1, Math.round(D * 0.4)))][0]) || 1; for (let i = tief; i <= spaet; i++) { treff = i; if ((g[i][0] - adr[0]) * ziel >= 0) break; } }
  const schulter = (i) => paar(b[i].p, 11, 12)[1] - griff(b[i].p)[1], kreuz = (von, bis, f) => { for (let i = von; i <= bis; i++) if (f(i)) return i; return null; };
  const ende = spitze(treff, ende0, (i) => h[i]);
  const halbRueck = kreuz(start, oben, (i) => schulter(i) >= 0) ?? Math.round((start + oben) / 2), halbAb = kreuz(oben, treff, (i) => schulter(i) <= 0) ?? Math.round((oben + treff) / 2), halbDurch = kreuz(treff, ende, (i) => schulter(i) >= 0) ?? Math.round((treff + ende) / 2);
  return { start, halbRueck, oben, halbAb, treff, halbDurch, ende };
}

// ---------- Messen ----------
const lot = (von, zu) => Math.atan2(zu[0] - von[0], von[1] - zu[1]) * GRAD; // Neigung gegen die Senkrechte, rechts im Bild positiv
const winkel = (a, m, c) => { const u = a.map((x, i) => x - m[i]), v = c.map((x, i) => x - m[i]), s = u.reduce((q, x, i) => q + x * v[i], 0); return Math.acos(klemme(s / (Math.hypot(...u) * Math.hypot(...v)), -1, 1)) * GRAD; };
const eben = (p) => p.slice(0, 2);

/** Kamerastandpunkt aus der Stellung beim Ansprechen: von vorn oder entlang der Ziellinie */
export function blick(b, ph) {
  // 1 = Schultern und Füße erscheinen in voller Breite, 0 = sie liegen hintereinander
  const p = b[ph.start].p, T = rumpf(p), breit = Math.min(1, Math.abs(p[11][0] - p[12][0]) / T / 0.65) / 2 + Math.min(1, Math.abs(p[27][0] - p[28][0]) / T / 0.9) / 2;
  return { art: breit > 0.58 ? 'vorn' : 'linie', breit, schraeg: breit > 0.4 && breit < 0.76 };
}

/** Die Füße stehen bis zum Treffmoment fast still. Ein langer Median nimmt einzelne falsche Bilder heraus, folgt aber der Kamera. */
function festeFuesse(b, dt, ph) {
  const r = Math.max(3, Math.round((ph.treff - ph.start) * 0.22)), spalte = (j, k) => b.map((_, i) => median(b.slice(Math.max(0, i - r), i + r + 1).map((f) => f.p[j][k])));
  const neu = [27, 28].map((j) => [spalte(j, 0), spalte(j, 1)]);
  return b.map((f, i) => ({ ...f, p: f.p.map((q, j) => (j === 27 || j === 28 ? [neu[j - 27][0][i], neu[j - 27][1][i], q[2]] : q)) }));
}

/** Alle Messwerte. groesseCm rechnet Bildpunkte in Zentimeter um, zeitlupe teilt die Zeiten. */
export function messen(bilder, dt, ph, { ansicht = null, groesseCm = 180, zeitlupe = 1 } = {}) {
  const b = festeFuesse(bilder, dt, ph), art = ansicht || blick(b, ph).art, n = b.length, F = (k) => b[ph[k]].p, um = Math.max(1, Math.round((ph.treff - ph.oben) * 0.08));
  const vonBis = [Math.max(0, ph.start - Math.max(2, Math.round((ph.oben - ph.start) * 0.2))), ph.start];
  /** Median um eine Position, beim Ansprechen über die ganze Ruhephase */
  const bei = (k, f) => { const [x, y] = k === 'start' ? vonBis : [Math.max(0, ph[k] - (k === 'treff' ? 0 : um)), Math.min(n - 1, ph[k] + (k === 'treff' ? 0 : um))]; return median(b.slice(x, y + 1).map((q) => f(q.p))); };
  const ziel = Math.sign(griff(F('halbDurch'))[0] - griff(F('halbRueck'))[0]) || 1, ball = Math.sign(bei('start', (p) => griff(p)[0] - paar(p, 23, 24)[0])) || 1;
  // Vordere Seite = Seite zum Ziel. Von hinten gesehen steht ein Rechtshänder mit dem Ball rechts im Bild.
  const vornL = art === 'vorn' ? (bei('start', (p) => p[11][0] - p[12][0]) * ziel > 0) : ball > 0, S = (name, vorn) => LAGE[`${name}${vorn === vornL ? 'L' : 'R'}`];
  const bein = Math.max(...[[23, 25, 27], [24, 26, 28]].map(([x, y, z]) => bei('start', (p) => weit(p[x], p[y]) + weit(p[y], p[z])))), cm = (0.491 * groesseCm) / bein;
  const fuss = S('fuss', true), kopf = (p) => mitte(p[7], p[8]);
  // Wege gegen den vorderen Fuß messen, dann stört eine wackelnde Kamera nicht.
  const weg = (punkt, k, achse) => { const f = (p) => (punkt(p)[achse] - p[fuss][achse]) * cm; return bei(k, f) - bei('start', f); };
  const huefte = (p) => paar(p, 23, 24), schulter = (p) => paar(p, 11, 12), neig = (p) => lot(huefte(p), schulter(p)), sek = (x, y) => ((ph[y] - ph[x]) * dt) / zeitlupe;
  const knie = (k, vorn) => 180 - bei(k, (p) => winkel(eben(p[S('hue', vorn)]), eben(p[S('knie', vorn)]), eben(p[S('fuss', vorn)])));
  const m = { art, rechts: vornL, ziel, ball, cm, rueck: sek('start', 'oben'), ab: sek('oben', 'treff'), durch: sek('treff', 'ende'), bild: dt / zeitlupe, angeschnitten: ph.start < 3 };
  m.verhaeltnis = m.rueck / m.ab; m.spanne = [Math.max(0, m.rueck - m.bild) / (m.ab + m.bild), (m.rueck + m.bild) / Math.max(m.bild, m.ab - m.bild)];
  const arm = (p) => winkel(eben(p[S('schulter', true)]), eben(p[S('ellbogen', true)]), eben(p[S('hand', true)]));
  m.armOben = bei('oben', arm); m.armHalb = bei('halbRueck', arm);
  m.kopfHochOben = -weg(kopf, 'oben', 1); m.kopfHochTreff = -weg(kopf, 'treff', 1);
  const r = art === 'vorn' ? ziel : ball;
  m.kopfOben = weg(kopf, 'oben', 0) * r; m.kopfTreff = weg(kopf, 'treff', 0) * r; m.beckenOben = weg(huefte, 'oben', 0) * r; m.beckenTreff = weg(huefte, 'treff', 0) * r;
  if (art === 'vorn') {
    m.seitStart = -bei('start', neig) * ziel; m.seitOben = -bei('oben', neig) * ziel; m.seitTreff = -bei('treff', neig) * ziel; // positiv = Oberkörper vom Ziel weg
    m.stand = bei('start', (p) => Math.abs(p[27][0] - p[28][0]) / Math.abs(p[11][0] - p[12][0]));
const breite = bei('start', (p) => Math.abs(p[27][0] - p[28][0])) || 1; m.endeFuss = 1 + bei('ende', (p) => (huefte(p)[0] - p[fuss][0]) * ziel) / breite; // 0 = über dem hinteren Fuß, 1 = über dem vorderen
  } else {
    m.beugeStart = bei('start', neig) * ball; m.beugeOben = bei('oben', neig) * ball; m.beugeTreff = bei('treff', neig) * ball;
    m.knieStart = knie('start', false); m.knieOben = knie('oben', false);
    m.haende = bei('start', (p) => (griff(p)[0] - schulter(p)[0]) * ball * cm);
    const auf = griff(F('halbRueck')), ab = griff(F('halbAb')), fu = F('halbRueck')[fuss], fv = F('halbAb')[fuss]; m.ebene = ((ab[0] - fv[0]) - (auf[0] - fu[0])) * ball * cm;
  }
  // Verläufe für das Diagramm
  const grund = (f) => bei('start', (p) => f(p)), kx = grund((p) => kopf(p)[0] - p[fuss][0]), hx = grund((p) => huefte(p)[0] - p[fuss][0]), glatt = (l) => glaette(l, 2);
  m.verlauf = { t: b.map((f) => ((f.t - b[ph.treff].t) / zeitlupe)), kopf: glatt(b.map((f) => (kopf(f.p)[0] - f.p[fuss][0] - kx) * cm * r)), becken: glatt(b.map((f) => (huefte(f.p)[0] - f.p[fuss][0] - hx) * cm * r)),
    hand: glatt(b.map((f, i) => { const a = b[Math.max(0, i - 1)], c = b[Math.min(n - 1, i + 1)], q = griff(a.p), z = griff(c.p); return (Math.hypot(z[0] - q[0] - c.p[fuss][0] + a.p[fuss][0], z[1] - q[1] - c.p[fuss][1] + a.p[fuss][1]) * cm * 0.036 * zeitlupe) / (c.t - a.t); })) };
  const imSchwung = m.verlauf.hand.slice(ph.oben, Math.min(n, ph.treff + 1)); m.handMax = Math.max(...imSchwung);
  m.pixel = median(b.map((f) => rumpf(f.p)));
  const teile = [...new Set([11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28])]; m.sicht = median(b.slice(ph.start, ph.ende + 1).map((f) => f.p[15][2] * 0.5 + f.p[16][2] * 0.5)); m.sichtKoerper = median(b.slice(ph.start, ph.ende + 1).flatMap((f) => teile.map((j) => f.p[j][2]))); m.luecken = b.slice(ph.start, ph.ende + 1).filter((f) => !f.sicher).length / (ph.ende - ph.start + 1);
  return m;
}
// ---------- Einordnen ----------
/** Zeitlupe schätzen: Ein Abschwung dauert in Wirklichkeit rund 0,27 s */
export const zeitlupeAus = (ab) => (ab < 0.62 ? 1 : [2, 4, 8, 10].reduce((a, f) => (Math.abs(Math.log(ab / f / 0.27)) < Math.abs(Math.log(ab / a / 0.27)) ? f : a)));

/**
 * Macht aus Messwerten eine Liste mit Einordnung. ton: gut, warn oder info (nur gemessen, keine Bewertung).
 * Bereiche mit Quelle stammen aus Studien mit Bewegungslabor, der Rest vergleicht dich nur mit deiner eigenen Ausgangsstellung.
 */
export function bewerten(m) {
  const out = [], cm = (v) => `${num(Math.abs(v))} cm`, vorn = m.art === 'vorn';
  const dazu = (gruppe, name, wert, ton, text, mehr = {}) => out.push({ gruppe, name, wert, ton, text, ...mehr });
  const richtung = (v, plus, minus) => (Math.abs(v) < 1 ? 'kaum bewegt' : `${cm(v)} ${v > 0 ? plus : minus}`);

  const r = m.verhaeltnis, [ru, ro] = m.spanne, spanne = `Bei dieser Bildrate liegt der wahre Wert zwischen ${num(ru, 1)} und ${num(ro, 1)}.`;
  dazu('Tempo', 'Verhältnis Rückschwung zu Abschwung', `${num(r, 1)} : 1`, ro < 2.7 ? 'warn' : ru > 5.1 ? 'warn' : r >= 2.7 && r <= 5.1 ? 'gut' : 'info',
    `${ro < 2.7 ? 'Dein Rückschwung ist im Verhältnis zum Abschwung sehr kurz.' : ru > 5.1 ? 'Dein Rückschwung ist im Verhältnis zum Abschwung sehr lang.' : 'Das liegt im Bereich, in dem sich auch Tourspieler bewegen, oder so nah dran, dass die Messung es nicht trennt.'} ${spanne}`,
    { bereich: 'Tour: 2,7 bis 5,1', gewicht: ro < 2.7 ? 3 : 1.5, uebung: ro < 2.7 ? ['Rückschwung zu Ende bringen', 'Zähle im Rückschwung ruhig „eins, zwei, drei“ und triff den Ball auf „vier“. Beginne mit halber Kraft und einem Eisen 8.'] : ['Flüssiger durchschwingen', 'Mache drei Probeschwünge ohne Pause am Umkehrpunkt und schlage den Ball sofort danach im gleichen Rhythmus.'] });
  dazu('Tempo', 'Rückschwung', `${num(m.rueck, 2)} s`, m.zeitGeschaetzt ? 'info' : m.rueck >= 0.7 && m.rueck <= 1.1 ? 'gut' : 'info', 'Von der ersten Bewegung der Hände bis zum Umkehrpunkt.', { bereich: 'Tour: etwa 0,74 bis 0,96 s' });
  dazu('Tempo', 'Abschwung', `${num(m.ab, 2)} s`, m.zeitGeschaetzt ? 'info' : m.ab - m.bild <= 0.3 ? 'gut' : 'info', 'Vom Umkehrpunkt bis zum Treffmoment.', { bereich: 'Tour: 0,23 bis 0,30 s' });

  if (vorn) {
    const weg = -m.kopfOben;
    dazu('Kopf', 'Kopf im Rückschwung, seitlich', richtung(m.kopfOben, 'zum Ziel', 'vom Ziel weg'), weg > 13 || m.kopfOben > 6 ? 'warn' : weg <= 9 && m.kopfOben <= 3 ? 'gut' : 'info', weg > 13 ? 'Dein Kopf wandert deutlich mit nach hinten. Dann musst du im Abschwung denselben Weg genau zurückfinden.' : m.kopfOben > 6 ? 'Dein Kopf wandert im Rückschwung zum Ziel. Dabei bleibt das Gewicht leicht auf dem vorderen Fuß.' : 'Etwas Bewegung vom Ziel weg ist normal.',
      { phase: 'oben', bereich: 'Studie: 5 cm bei Handicap unter 5,5, 12 cm bei Handicap 13 bis 24', gewicht: 2.5, uebung: ['Kopf ruhig drehen', 'Stell dich so auf, dass dein Schatten vor dir liegt, und lege einen Ball in den Schatten deines Kopfes. Der Ball soll im Rückschwung im Schatten bleiben.'] });
    dazu('Kopf', 'Kopf im Treffmoment, seitlich', richtung(m.kopfTreff, 'zum Ziel', 'vom Ziel weg'), m.kopfTreff > 6 ? 'warn' : m.kopfTreff <= 2 && m.kopfTreff >= -8 ? 'gut' : 'info', m.kopfTreff > 6 ? 'Dein Kopf ist im Treffmoment vor seiner Ausgangsstellung. Das macht den Treffpunkt schwer zu halten.' : 'Verglichen mit deiner Ansprechhaltung.',
      { phase: 'treff', bereich: 'Studie: 3 cm vom Ziel weg bei Handicap unter 5,5, 5 cm zum Ziel bei Handicap 13 bis 24', gewicht: 2.5, uebung: ['Hinter dem Ball bleiben', 'Schlage halbe Schwünge und schaue nach dem Treffen noch eine Sekunde auf die Stelle, an der der Ball lag.'] });
  }
  const tiefer = m.kopfHochTreff;
  dazu('Kopf', 'Kopfhöhe im Treffmoment', richtung(tiefer, 'höher', 'tiefer'), tiefer > 5 || tiefer < -9 ? 'warn' : Math.abs(tiefer) <= 4 ? 'gut' : 'info', tiefer > 5 ? 'Du kommst zum Ball hoch. Dünn getroffene Bälle passen dazu.' : tiefer < -9 ? 'Du sinkst zum Ball deutlich ab. Fett getroffene Bälle passen dazu.' : 'Verglichen mit deiner Ansprechhaltung.',
    { phase: 'treff', bereich: 'Vergleich mit deinem Start', gewicht: 2, uebung: ['Höhe halten', 'Stell dich mit dem Gesäß leicht an eine Wand und schwinge langsam ohne Ball. Kopfhöhe und Kontakt zur Wand sollen bis zum Treffmoment bleiben.'] });

  if (vorn) {
    dazu('Becken', 'Becken im Rückschwung, seitlich', richtung(m.beckenOben, 'zum Ziel', 'vom Ziel weg'), m.beckenOben < -9 ? 'warn' : m.beckenOben >= -5.5 && m.beckenOben <= 4 ? 'gut' : 'info', m.beckenOben < -9 ? 'Dein Becken schiebt zur Seite, statt sich zu drehen.' : 'Kleine Verschiebungen entstehen schon durch die Drehung selbst.',
      { phase: 'oben', bereich: 'Bewegungslabor: bis 2,5 cm in beide Richtungen', gewicht: 2, uebung: ['Drehen statt schieben', 'Stecke einen Schläger oder Schirm eine Handbreit neben die hintere Hüfte in den Boden. Drehe im Rückschwung, ohne ihn anzustoßen.'] });
    dazu('Becken', 'Becken im Treffmoment, seitlich', richtung(m.beckenTreff, 'zum Ziel', 'vom Ziel weg'), m.beckenTreff < 3 ? 'warn' : m.beckenTreff <= 17 ? 'gut' : 'info', m.beckenTreff < 3 ? 'Dein Becken kommt kaum nach vorn. Das Gewicht bleibt dann leicht auf dem hinteren Fuß.' : m.beckenTreff <= 17 ? 'Dein Becken ist im Treffmoment sauber Richtung Ziel gewandert.' : 'Dein Becken schiebt weit nach vorn. Achte darauf, dass es sich dabei auch dreht.',
      { phase: 'treff', bereich: 'Bewegungslabor: 5 bis 15 cm zum Ziel', gewicht: 3, uebung: ['Gewicht nach vorn bringen', 'Hebe am Umkehrpunkt den vorderen Fuß kurz an und setze ihn ab, bevor die Hände nach unten gehen. Erst ohne Ball, dann mit halber Kraft.'] });
    dazu('Körper', 'Seitneigung im Treffmoment', `${num(m.seitTreff)}° vom Ziel weg`, m.seitTreff < 2 ? 'warn' : 'info', `Beim Ansprechen waren es ${num(m.seitStart)}°. Üblich ist, dass der Oberkörper im Treffmoment stärker nach hinten geneigt ist als beim Ansprechen.`, { phase: 'treff', gewicht: 1, uebung: ['Oberkörper zurücklassen', 'Lass im Abschwung zuerst das Becken Richtung Ziel gehen, während das Brustbein noch hinter dem Ball bleibt.'] });
    dazu('Körper', 'Standbreite', `${num(m.stand, 1)} × Schulterbreite`, 'info', 'Abstand der Knöchel, gemessen an der Breite deiner Schultergelenke. Je kürzer der Schläger, desto schmaler der Stand.', { phase: 'start' });
    dazu('Arme', 'Vorderer Arm im halben Rückschwung', `${num(m.armHalb)}°`, 'info', '180° wäre ganz gestreckt. Zeigt der Arm zur Kamera hin, wirkt er im Bild stärker gebeugt, als er ist.', { phase: 'halbRueck', grob: true });
    dazu('Endposition', 'Gewicht am Ende', m.endeFuss >= 0.65 ? 'auf dem vorderen Fuß' : m.endeFuss >= 0.4 ? 'zwischen den Füßen' : 'auf dem hinteren Fuß', m.endeFuss >= 0.65 ? 'gut' : 'warn', 'Abgelesen an der Lage des Beckens über den Füßen, nicht am Druck auf den Boden.', { phase: 'ende', gewicht: 2, uebung: ['Bis zum Ende stehen', 'Halte die Endposition nach jedem Schlag drei Sekunden lang. Der hintere Fuß berührt dabei nur noch mit der Spitze den Boden.'] });
  } else {
    const auf = m.beugeStart - m.beugeTreff;
    dazu('Körper', 'Vorbeugung im Treffmoment', Math.abs(auf) < 1 ? 'gehalten' : `${num(Math.abs(auf))}° ${auf > 0 ? 'aufgerichtet' : 'tiefer'}`, auf > 9 ? 'warn' : Math.abs(auf) <= 5 ? 'gut' : 'info', `${auf > 9 ? 'Du richtest dich vor dem Treffen auf.' : 'Verglichen mit deiner Ansprechhaltung.'} Beim Ansprechen ${num(m.beugeStart)}°, am Umkehrpunkt ${num(m.beugeOben)}°, im Treffmoment ${num(m.beugeTreff)}°. Gemessen von der Hüfte zur Schulter, das ergibt kleinere Winkel als am Rücken.`,
      { phase: 'treff', bereich: 'Vergleich mit deinem Start', gewicht: 3, uebung: ['Vorbeugung halten', 'Verschränke die Arme vor der Brust, beuge dich wie beim Ansprechen und drehe hin und zurück. Die Brust zeigt dabei immer auf den Ball, nicht zum Horizont.'] });
    dazu('Becken', 'Becken zum Ball im Treffmoment', richtung(m.beckenTreff, 'näher', 'weiter weg'), m.beckenTreff > 9 ? 'warn' : m.beckenTreff <= 6 ? 'gut' : 'info', m.beckenTreff > 9 ? 'Dein Becken schiebt zum Ball und nimmt den Armen den Platz.' : 'Verglichen mit deiner Ansprechhaltung.',
      { phase: 'treff', bereich: 'Bewegungslabor: 0 bis 5 cm zum Ball', gewicht: 3, uebung: ['Platz für die Arme', 'Stell dich so hin, dass dein Gesäß eine Wand berührt. Bis zum Treffmoment soll erst die hintere, dann die vordere Gesäßhälfte an der Wand bleiben.'] });
    dazu('Becken', 'Becken zum Ball am Umkehrpunkt', richtung(m.beckenOben, 'näher', 'weiter weg'), Math.abs(m.beckenOben) <= 6 ? 'gut' : 'info', 'Verglichen mit deiner Ansprechhaltung.', { phase: 'oben', bereich: 'Bewegungslabor: 2,5 cm weg bis 5 cm näher' });
    dazu('Kopf', 'Kopf zum Ball im Treffmoment', richtung(m.kopfTreff, 'näher', 'weiter weg'), Math.abs(m.kopfTreff) <= 5 ? 'gut' : 'info', 'Verglichen mit deiner Ansprechhaltung.', { phase: 'treff', bereich: 'Vergleich mit deinem Start' });
    dazu('Körper', 'Hinteres Knie, Beugung', `${num(m.knieStart)}° beim Start, ${num(m.knieOben)}° oben`, 'info', m.knieStart - m.knieOben > 12 ? 'Dein hinteres Bein streckt sich im Rückschwung. Etwas Streckung hilft beim Drehen, volle Streckung kostet Stabilität.' : 'Die Beugung bleibt im Rückschwung weitgehend erhalten.', { phase: 'oben' });
    dazu('Arme', 'Handweg im halben Abschwung', richtung(m.ebene, 'näher am Ball', 'näher am Körper'), 'info', 'Lage der Hände auf Schulterhöhe, verglichen mit dem Rückschwung. Der Schläger selbst wird nicht erkannt, die Schwungebene lässt sich daraus nicht sicher ableiten.', { phase: 'halbAb', grob: true });
  }
  dazu('Arme', 'Höchstes Handtempo im Abschwung', `${num(m.handMax)} km/h`, 'info', 'Nur das Tempo in der Bildebene. Gut für den Vergleich zweier Videos aus derselben Kameraposition, kein Schlägerkopftempo.', { grob: true });
  return out;
}
/** Höchstens drei Punkte, an denen sich Arbeit zuerst lohnt */
export const schwerpunkte = (liste) => liste.filter((x) => x.ton === 'warn' && x.uebung).sort((a, b) => b.gewicht - a.gewicht).slice(0, 3);

/** Was die Genauigkeit dieses Videos einschränkt */
export function vorbehalte(m, sicht) {
  const out = [];
  if (sicht.schraeg) out.push('Die Kamera steht schräg zu dir. Seitliche Wege und Winkel erscheinen dadurch verkürzt oder verzerrt.');
  if (m.angeschnitten) out.push('Das Video beginnt erst, als der Schwung schon lief oder gerade begann. Rückschwungzeit und alle Vergleiche mit der Ansprechhaltung sind dadurch unsicher. Lass die Aufnahme eine Sekunde früher starten.');
  if (m.bild > 1 / 50) out.push(`Das Video hat nur etwa ${num(1 / m.bild)} Bilder pro Sekunde. Ein Abschwung besteht dann aus ${num(m.ab / m.bild)} Bildern. Mit 120 oder 240 Bildern pro Sekunde wird das Tempo deutlich genauer.`);
  if (m.pixel < 70) out.push('Du bist im Bild klein zu sehen. Geh mit der Kamera näher heran, sodass du etwa drei Viertel der Bildhöhe füllst.');
  if (m.luecken > 0.08 || m.sicht < 0.45) out.push('In einigen Bildern waren Hände oder Körper verdeckt oder verwischt. Diese Stellen sind geschätzt.');
  if (m.verhaeltnis < 1.5) out.push('Der Abschwung wirkt ungewöhnlich lang. Wechselt das Video mitten im Schwung in die Zeitlupe, stimmt das Tempo nicht.');
  return out;
}
