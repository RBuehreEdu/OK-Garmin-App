import { h, icon } from './dom.js';
import { today as todayKey, addDays } from './format.js';
import { fitnessSeries } from './metrics.js';
import { cleanSettings, plan } from './coach.js';
import { sampleData } from './sample.js';
import { clearAccess, fetchPrivate, getAccess, getPrefs, normalize, setAccess, setPrefs } from './store.js';
import { openBook } from './golfbuch.js';
import { wetter } from './wetter.js';
import { hideTip, mountTip } from './charts.js';

import { uebersicht } from './views/uebersicht.js';
import { activityDialog, aktivitaeten } from './views/aktivitaeten.js';
import { kalender } from './views/kalender.js';
import { koerper } from './views/koerper.js';
import { leistung } from './views/leistung.js';
import { golf } from './views/golf.js';
import { training } from './views/training.js';

const VIEWS = { uebersicht: ['Übersicht', uebersicht], aktivitaeten: ['Aktivitäten', aktivitaeten], kalender: ['Kalender', kalender], koerper: ['Körper', koerper], leistung: ['Leistung', leistung], golf: ['Golf', golf], training: ['Training', training] };
const main = document.getElementById('main'), tabs = document.getElementById('tabs'), source = document.getElementById('quelle');
const dialog = h('dialog', { onclick: (e) => { if (e.target === dialog) dialog.close(); } });
document.body.append(dialog); mountTip();

const ctx = { range: 90, today: todayKey() };
ctx.inRange = (list) => { const from = addDays(ctx.today, 1 - ctx.range); return list.filter((x) => x.date >= from); };
ctx.setRange = (r) => { ctx.range = r; render(); };
ctx.render = () => render();
ctx.closeDialog = () => dialog.close();
ctx.openActivity = (a) => { hideTip(); dialog.replaceChildren(...activityDialog(a, ctx).filter(Boolean)); dialog.showModal(); };
ctx.saveSettings = (s) => { setPrefs(cleanSettings(s)); derive(); render(); };

function setData(raw, access = null) {
  const data = normalize(raw, ctx.today);
  ctx.book?.close(); ctx.data = data; ctx.book = openBook({ access }); derive();
  if (access) ctx.book.flush();
}
function derive() {
  const { data, today } = ctx;
  ctx.settings = cleanSettings(getPrefs() || data.settings);
  ctx.fit = fitnessSeries(data.activities, data.days[0].date, today);
  ctx.plan = plan({ activities: data.activities, days: data.days, fit: ctx.fit, settings: ctx.settings, today, profile: data.profile });
}

const stamp = (t) => (t && !Number.isNaN(Date.parse(t)) ? `Stand: ${new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(t))} Uhr. ` : '');
const current = () => (Object.hasOwn(VIEWS, location.hash.slice(1)) ? location.hash.slice(1) : 'uebersicht');
function render() {
  hideTip();
  ctx.rangeName = { 7: '7 Tagen', 30: '30 Tagen', 90: '90 Tagen', 180: '6 Monaten', 365: '1 Jahr' }[ctx.range];
  const view = current(); document.body.dataset.reiter = view;
  const focus = document.activeElement, where = main.contains(focus) ? [...main.querySelectorAll('button,select,input,a')].indexOf(focus) : -1;
  tabs.replaceChildren(...Object.entries(VIEWS).map(([k, [name]]) => h('a', { href: `#${k}`, 'aria-current': k === view ? 'page' : null }, icon(k), name)));
  source.className = `quelle${ctx.data.sample ? '' : ' echt'}`;
  source.replaceChildren(h('span', { class: 'dot' }), ctx.data.sample ? 'Beispieldaten' : 'Deine Daten');
  ctx.fuss = null; ctx.stopBook?.(); ctx.stopBook = null;
  main.replaceChildren(...VIEWS[view][1](ctx).flat().filter(Boolean),
    h('footer', null, ctx.fuss ? ctx.fuss : ctx.data.sample ? 'Alle Werte sind erfunden. Deine echten Daten erscheinen erst, wenn du dich über „Beispieldaten“ oben freischaltest.' : `${stamp(ctx.data.generatedAt)}Deine Daten kommen direkt aus deinem privaten Repository und werden in diesem Browser nicht gespeichert, nur deine Golfeinträge.`));
  document.title = `${VIEWS[view][0]} | OK Garmin`;
  if (where >= 0) main.querySelectorAll('button,select,input,a')[where]?.focus({ preventScroll: true });
}

function accessDialog(message) {
  const saved = getAccess(), error = h('p', { class: 'fehler', role: 'alert', hidden: !message }, message);
  const close = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Schließen', onclick: () => dialog.close() }, icon('schliessen'));
  if (!ctx.data.sample) {
    dialog.replaceChildren(h('header', null, h('h2', null, 'Deine Daten sind verbunden'), close), h('p', null, 'Wenn du dich abmeldest, löscht dieser Browser den Schlüssel und zeigt wieder Beispieldaten.'),
      h('section', null, h('button', { class: 'knopf', type: 'button', onclick: () => { clearAccess(); setData(sampleData(ctx.today)); dialog.close(); render(); } }, 'Abmelden')));
    dialog.showModal(); return;
  }
  const repo = h('input', { id: 'repo', value: saved?.repo || 'RBuehreEdu/OK-Garmin', autocomplete: 'off', spellcheck: 'false', required: true });
  const token = h('input', { id: 'token', type: 'password', autocomplete: 'off', spellcheck: 'false', required: true });
  const remember = h('input', { id: 'merken', type: 'checkbox' }), go = h('button', { class: 'knopf haupt', type: 'submit' }, 'Freischalten');
  const submit = async (e) => {
    e.preventDefault(); error.hidden = true; go.disabled = true; go.textContent = 'Wird geladen …';
    try {
      const access = { repo: repo.value.trim(), token: token.value.trim() };
      const raw = await fetchPrivate(access); setAccess(access, remember.checked); setData(raw, access); dialog.close(); render();
    } catch (err) { error.textContent = err.message; error.hidden = false; } finally { go.disabled = false; go.textContent = 'Freischalten'; }
  };
  dialog.replaceChildren(h('header', null, h('div', null, h('h2', null, 'Eigene Daten freischalten'), h('p', { class: 'note' }, 'Du siehst gerade erfundene Beispieldaten.')), close),
    h('form', { onsubmit: submit }, error,
      h('label', null, 'Privates Daten-Repository', repo), h('label', null, 'Zugangsschlüssel von GitHub', token),
      h('label', { class: 'hak' }, remember, 'Auf diesem Gerät angemeldet bleiben'), h('div', { class: 'reihe' }, go)),
    h('section', null, h('h3', null, 'Wo bekomme ich den Schlüssel?'), h('p', { class: 'note' }, 'Lege bei GitHub einen „Fine-grained token“ an. Wähle unter „Only select repositories“ nur dein Daten-Repository und unter „Contents“ das Recht „Read and write“, damit deine Golfschläge und dein Handicap dort gespeichert werden. Mit „Read-only“ siehst du alles, Golfeinträge bleiben dann aber nur in diesem Browser. Der Schlüssel geht nur an GitHub und bleibt in diesem Browser.'), h('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener noreferrer' }, 'Schlüssel bei GitHub anlegen')));
  dialog.showModal();
}

source.addEventListener('click', () => accessDialog());
addEventListener('hashchange', () => { if (dialog.open) dialog.close(); render(); scrollTo(0, 0); main.focus({ preventScroll: true }); });
addEventListener('scroll', hideTip, { passive: true });
// Beim Verlassen sofort übertragen, was noch im Browser wartet
document.addEventListener('visibilitychange', () => { if (document.hidden && ctx.book.pending()) ctx.book.flush(); });
// Bleibt die Seite über Mitternacht offen, zählt ab dem Zurückkehren der neue Tag.
document.addEventListener('visibilitychange', () => { if (!document.hidden && todayKey() !== ctx.today) location.reload(); });

// Neue Einheiten erscheinen von selbst: beim Zurückkehren und alle 10 Minuten bei offener Seite.
let geprueft = Date.now();
async function nachladen() {
  const zugang = getAccess();
  if (document.hidden || ctx.data.sample || !zugang?.token || Date.now() - geprueft < 5 * 60e3) return;
  geprueft = Date.now();
  try {
    const raw = await fetchPrivate(zugang);
    if (ctx.data.sample || raw.generatedAt === ctx.data.generatedAt) return;
    ctx.data = normalize(raw, ctx.today); derive();
    // Offene Fenster, Eingaben und die Videoanalyse nicht unterbrechen, dort zählt der neue Stand ab dem nächsten Wechsel
    if (dialog.open || current() === 'golf' || main.querySelector('input:focus,select:focus')) return;
    const y = scrollY; render(); scrollTo(0, y);
  } catch { /* Der alte Stand bleibt sichtbar, der nächste Versuch folgt */ }
}
document.addEventListener('visibilitychange', nachladen);
setInterval(nachladen, 10 * 60e3);

setData(sampleData(ctx.today)); render();
wetter(document.querySelector('.szene'), document.getElementById('animation'));
const access = getAccess();
if (access?.token) fetchPrivate(access).then((raw) => { setData(raw, access); render(); }).catch((err) => accessDialog(err.message));
