// Bewegter Hintergrund: Regen, flackerndes Neon, Gewitter und fliegende Lichter.
// Ein Schalter im Kopf der Seite macht ihn an und aus, die Wahl bleibt in diesem Browser.
// Läuft nur am Computer (Maus und breites Fenster), Handys und Tablets behalten das ruhige Bild.
import { h } from './dom.js';

const KEY = 'ok-garmin.animation', BILDZEIT = 1000 / 30;
const lies = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const merk = (v) => { try { localStorage.setItem(KEY, v); } catch { /* ohne Speicher gilt die Wahl nur für diesen Besuch */ } };
const zufall = (a, b) => a + Math.random() * (b - a);

/** Helligkeit eines Blitzes: zwei Schläge, höchstens zwei Lichtwechsel je Sekunde (t in ms) */
export function blitzlicht(t) {
  if (t < 0 || t > 1500) return 0;
  const schlag = (von, hoehe, dauer) => (t < von ? 0 : t < von + 50 ? ((t - von) / 50) * hoehe : hoehe * Math.exp(-(t - von - 50) / dauer));
  return Math.min(1, Math.max(schlag(0, 0.85, 120), schlag(520, 1, 240)));
}
/** Wie weit die gelbe Leuchtreklame aus ist: ein kurzer Aussetzer, dann ein längerer */
export function aussetzer(t) {
  if (t < 0 || t > 1100) return 0;
  return t < 90 ? 0.8 : t < 480 ? 0.06 : t < 800 ? 0.95 : t < 860 ? 0.4 : 0;
}

export function wetter(szene, schalter) {
  const aus = h('div', { class: 'lage aus' }), blitz = h('div', { class: 'lage blitz' }), leinwand = h('canvas'), g = leinwand.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches, pc = matchMedia('(min-width:761px) and (hover:hover) and (pointer:fine)');
  let an = lies() ? lies() === 'an' : !still, lauf = 0, zuletzt = 0, breite = 0, hoehe = 0, tropfen = [], autos = [], strahl = [];
  let naechsterBlitz = 0, naechstesFlackern = 0, blitzAb = -1e9, flackernAb = -1e9;
  szene.append(aus, blitz, leinwand);

  const neuerTropfen = (y = -40) => { const n = Math.random(); return { x: zufall(-0.05, 1.15) * breite, y, l: 12 + n * 30, v: 620 + n * 780, a: 0.16 + n * 0.36, w: 0.8 + n * 0.9 }; };
  function messen() {
    breite = leinwand.width = innerWidth; hoehe = leinwand.height = innerHeight;
    tropfen = Array.from({ length: Math.round(Math.min(240, (breite * hoehe) / 6200)) }, () => neuerTropfen(Math.random() * hoehe));
  }
  // Fluchtpunkt der Straße im Hintergrundbild
  function flucht() {
    const q = Math.max(breite / 1440, hoehe / 1000);
    return { x: breite / 2, y: 620 * q, f: 1120 * q };
  }
  function regen(dt, hell) {
    g.lineCap = 'round';
    for (let i = 0; i < tropfen.length; i++) {
      const t = tropfen[i]; t.y += t.v * dt; t.x -= t.v * dt * 0.14;
      if (t.y > hoehe + 30) { tropfen[i] = neuerTropfen(); continue; }
      g.strokeStyle = `rgba(196,220,255,${Math.min(0.8, t.a * (1 + hell * 1.6))})`; g.lineWidth = t.w;
      g.beginPath(); g.moveTo(t.x, t.y); g.lineTo(t.x + t.l * 0.14, t.y - t.l); g.stroke();
    }
  }
  function verkehr(dt) {
    if (autos.length < 2 && Math.random() < dt / 5) { const hin = Math.random() < 0.5; autos.push({ hin, z: hin ? 150 : 14, x: zufall(-3.2, 0.6), y: zufall(6, 11), v: zufall(16, 26) }); }
    const p = flucht(); g.globalCompositeOperation = 'lighter';
    for (const a of autos) {
      a.z += (a.hin ? -a.v : a.v) * dt;
      const r = Math.max(0.8, (0.16 * p.f) / a.z), klar = Math.min(1, 60 / a.z) * Math.min(1, Math.max(0, (a.z - 12) / 8));
      for (const s of [-0.8, 0.8]) {
        const x = p.x + ((a.x + s) * p.f) / a.z, y = p.y - (a.y * p.f) / a.z, v = g.createRadialGradient(x, y, 0, x, y, r * 6), c = a.hin ? '255,236,196' : '255,70,120';
        v.addColorStop(0, `rgba(${c},${0.95 * klar})`); v.addColorStop(0.18, `rgba(${c},${0.45 * klar})`); v.addColorStop(1, `rgba(${c},0)`);
        g.fillStyle = v; g.fillRect(x - r * 6, y - r * 6, r * 12, r * 12);
      }
    }
    autos = autos.filter((a) => a.z > 12 && a.z < 160); g.globalCompositeOperation = 'source-over';
  }
  // Gezackter Blitz mit Ästen über der Straßenschlucht, jedes Mal ein anderer
  function neuerBlitz() {
    const wege = [], ziehe = (x, y, bis, dicke) => {
      const weg = [[x, y]];
      while (y < bis) { y += zufall(0.012, 0.035) * hoehe; x += zufall(-0.016, 0.016) * breite; weg.push([x, y]); if (dicke > 1.5 && Math.random() < 0.22) ziehe(x, y, y + zufall(0.05, 0.12) * hoehe, 1.4); }
      wege.push({ weg, dicke });
    };
    ziehe(zufall(0.49, 0.53) * breite, 0, 0.34 * hoehe, 3.6); return wege;
  }
  function zacken(hell) {
    if (hell < 0.05) return;
    g.save(); g.globalAlpha = hell; g.lineJoin = 'round'; g.strokeStyle = '#eef6ff'; g.shadowColor = '#6fb6ff'; g.shadowBlur = 26;
    for (const { weg, dicke } of strahl) { g.lineWidth = dicke; g.beginPath(); for (const [x, y] of weg) g.lineTo(x, y); g.stroke(); }
    g.restore();
  }
  function bild(jetzt) {
    lauf = requestAnimationFrame(bild);
    if (jetzt - zuletzt < BILDZEIT - 2) return;
    const dt = Math.min(0.1, (jetzt - zuletzt) / 1000); zuletzt = jetzt;
    if (jetzt > naechsterBlitz) { blitzAb = jetzt; strahl = neuerBlitz(); flackernAb = jetzt + 1300; naechsterBlitz = jetzt + zufall(14000, 30000); naechstesFlackern = jetzt + zufall(5000, 9000); }
    if (jetzt > naechstesFlackern) { flackernAb = jetzt; naechstesFlackern = jetzt + zufall(5000, 12000); }
    const hell = blitzlicht(jetzt - blitzAb);
    blitz.style.opacity = hell.toFixed(3); aus.style.opacity = Math.max(aussetzer(jetzt - flackernAb), 0.05 + 0.05 * Math.sin(jetzt / 90)).toFixed(3);
    g.clearRect(0, 0, breite, hoehe); zacken(hell); verkehr(dt); regen(dt, hell);
  }
  function start() {
    if (lauf || !an || !pc.matches || document.hidden) return;
    messen(); zuletzt = performance.now(); naechsterBlitz = zuletzt + 5000; naechstesFlackern = zuletzt + 2200; szene.classList.add('bewegt'); lauf = requestAnimationFrame(bild);
  }
  function stopp() { cancelAnimationFrame(lauf); lauf = 0; }
  function stelle(v) {
    an = v; schalter.setAttribute('aria-checked', String(an)); stopp();
    if (an && pc.matches) start(); else szene.classList.remove('bewegt');
  }
  schalter.addEventListener('click', () => { stelle(!an); merk(an ? 'an' : 'aus'); });
  pc.addEventListener('change', () => stelle(an));
  addEventListener('resize', () => { if (lauf) messen(); });
  document.addEventListener('visibilitychange', () => (document.hidden ? stopp() : start()));
  stelle(an);
}
