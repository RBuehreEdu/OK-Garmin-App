// Liest ein Golfvideo Bild für Bild und erkennt darin die Körperhaltung.
// Alles läuft im Browser: Das Video wird nur über eine blob:-Adresse geöffnet und nie verschickt.
import { bildrate, median, spuren, schwuenge, LAGE } from './schwung.js';

const BASE = new URL('../vendor/mediapipe/', import.meta.url).href;
const SEITE = 960; // längere Seite des Bildausschnitts, der an die Erkennung geht

/** Wartet auf ein Ereignis, bricht bei Fehler oder Zeitüberschreitung ab */
const once = (el, name, ms, message) => new Promise((ok, no) => {
  const done = (fn, v) => { clearTimeout(timer); el.removeEventListener(name, good); el.removeEventListener('error', bad); fn(v); };
  const good = () => done(ok), bad = () => done(no, new Error(message)), timer = setTimeout(bad, ms);
  el.addEventListener(name, good); el.addEventListener('error', bad);
});

export async function oeffne(video, file) {
  video.src = URL.createObjectURL(file);
  await once(video, 'loadeddata', 20000, 'Dieses Video kann dein Browser nicht abspielen. Am iPhone hilft unter Einstellungen, Kamera, Formate die Auswahl „Maximale Kompatibilität“.');
  // iPhones liefern Einzelbilder erst, nachdem das Video einmal kurz gelaufen ist.
  try { await video.play(); video.pause(); } catch { /* Autoplay gesperrt, Springen klappt meist trotzdem */ }
  if (!Number.isFinite(video.duration) || !video.videoWidth) throw new Error('Das Video hat keine lesbare Länge oder kein Bild.');
  return { duration: video.duration, width: video.videoWidth, height: video.videoHeight, fps: await bildrate(file).catch(() => null) };
}

export async function springe(video, t) {
  const to = Math.max(0, Math.min(t, video.duration - 0.001));
  if (Math.abs(video.currentTime - to) < 1e-4 && !video.seeking) return;
  const wait = once(video, 'seeked', 8000, 'Das Video lässt sich nicht Bild für Bild lesen.');
  video.currentTime = to; await wait;
}

// Ohne echte Grafikkarte rechnet der Browser „GPU“ in Software, das ist rund viermal langsamer als der Prozessor.
let geraet = 'GPU';
async function erkenner(numPoses, genau) {
  const { FilesetResolver, PoseLandmarker } = await import('../vendor/mediapipe/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks(BASE.replace(/\/$/, ''));
  const make = (delegate) => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: `${BASE}pose_landmarker_${genau ? 'heavy' : 'full'}.task`, delegate }, runningMode: genau ? 'IMAGE' : 'VIDEO', numPoses, minPoseDetectionConfidence: 0.4, minPosePresenceConfidence: 0.4, minTrackingConfidence: 0.4 });
  try { return await make(geraet); } catch { geraet = 'CPU'; return make(geraet); }
}

/**
 * Erkennt die Haltung zu festen Zeiten. crop in Bildpunkten des Videos.
 * genau: großes Modell und jedes Bild für sich. Der Videomodus glättet über die Zeit, dadurch
 * hinken schnelle Hände hinterher und ein einmal verrutschtes Bein bleibt verrutscht.
 * Dabei wird auch jedes Bild als JPEG behalten, damit Bild und Linien immer zusammenpassen.
 */
async function lauf(video, times, crop, numPoses, genau, step, signal) {
  const out = [], dauer = []; let pose = await erkenner(numPoses, genau);
  const k = Math.min(1, SEITE / Math.max(crop.w, crop.h)), canvas = document.createElement('canvas');
  canvas.width = Math.round(crop.w * k); canvas.height = Math.round(crop.h * k);
  const g = canvas.getContext('2d', { alpha: false });
  try {
    for (let i = 0; i < times.length; i++) {
      if (signal?.aborted) throw new DOMException('Abgebrochen', 'AbortError');
      await springe(video, times[i]);
      g.drawImage(video, crop.x, crop.y, crop.w, crop.h, 0, 0, canvas.width, canvas.height);
      const vorher = performance.now(), r = genau ? pose.detect(canvas) : pose.detectForVideo(canvas, i * 33 + 1);
      if (geraet === 'GPU' && i && i < 5 && dauer.push(performance.now() - vorher) === 4 && median(dauer) > 200) { geraet = 'CPU'; pose.close(); pose = await erkenner(numPoses, genau); }
      const jpg = genau ? await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85)) : null;
      out.push({ t: times[i], jpg, poses: r.landmarks.map((p) => ({
        p: p.map((q) => [crop.x + q.x * crop.w, crop.y + q.y * crop.h, q.visibility ?? 1]) })) });
      step((i + 1) / times.length);
      if (i % 4 === 0) await new Promise((ok) => setTimeout(ok));
    }
  } finally { pose.close(); }
  return out;
}

/** Erster, grober Durchgang: Wer schwingt wann? */
export async function sucheSchwuenge(video, info, onStep, signal) {
  const n = Math.min(420, Math.max(12, Math.ceil(info.duration * Math.min(12, info.fps || 12)))), dt = info.duration / n;
  const frames = await lauf(video, Array.from({ length: n }, (_, i) => (i + 0.5) * dt), { x: 0, y: 0, w: info.width, h: info.height }, 2, false, onStep, signal);
  return spuren(frames, Math.max(info.width, info.height)).flatMap((spur) => schwuenge(spur).map((x) => ({ ...x, spur }))).sort((a, b) => b.wert - a.wert)
    .filter((x, i, all) => !all.slice(0, i).some((y) => x.von < y.bis && y.von < x.bis));
}

/** Zweiter Durchgang: nur dieser Schwung, nur diese Person, jedes Bild */
export async function liesSchwung(video, info, fund, onStep, signal) {
  const pad = (fund.ende - fund.oben) * 0.35 + 0.35, von = Math.max(0, fund.von - pad), bis = Math.min(info.duration, fund.bis + pad);
  const fps = info.fps || 30, every = Math.max(1, Math.ceil(((bis - von) * fps) / 300)), times = [];
  for (let i = Math.floor(von * fps); (i + 0.5) / fps < bis; i += every) times.push((i + 0.5) / fps);
  const pts = fund.spur.filter((f) => f.t >= von && f.t <= bis).flatMap((f) => f.p.filter((q) => q[2] > 0.3)), xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), m = (y1 - y0) * 0.18;
  const x = Math.max(0, Math.floor(x0 - m)), y = Math.max(0, Math.floor(y0 - m)), crop = { x, y, w: Math.min(info.width, Math.ceil(x1 + m)) - x, h: Math.min(info.height, Math.ceil(y1 + m)) - y };
  const roh = await lauf(video, times, crop, 1, true, onStep, signal);
  // Im Ausschnitt kann noch jemand anderes stehen: nur Haltungen behalten, die zur gesuchten Person passen.
  const frames = roh.map((f) => {
    const nah = fund.spur.reduce((a, b) => (Math.abs(b.t - f.t) < Math.abs(a.t - f.t) ? b : a)), q = f.poses[0];
    const mitte = (p) => [(p[LAGE.hueL][0] + p[LAGE.hueR][0]) / 2, (p[LAGE.hueL][1] + p[LAGE.hueR][1]) / 2];
    if (!q) return { t: f.t, p: null };
    const a = mitte(nah.p), b = mitte(q.p);
    return Math.hypot(a[0] - b[0], a[1] - b[1]) < (y1 - y0) * 0.35 ? { t: f.t, ...q } : { t: f.t, p: null };
  });
  return { frames, dt: every / fps, crop, film: roh.map((f) => f.jpg) };
}

/** Verkleinert die Einzelbilder zum Speichern */
export async function verkleinere(film, seite = 720, guete = 0.62) {
  const c = document.createElement('canvas'), out = [];
  for (const jpg of film) {
    const b = await createImageBitmap(jpg), k = Math.min(1, seite / Math.max(b.width, b.height)); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close();
    out.push(new Uint8Array(await (await new Promise((ok) => c.toBlob(ok, 'image/jpeg', guete))).arrayBuffer()));
  }
  return out;
}
