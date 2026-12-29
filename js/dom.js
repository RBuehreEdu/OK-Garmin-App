// Kleine Helfer für HTML und SVG. Texte laufen immer über Textknoten, nie über innerHTML.
const NS = 'http://www.w3.org/2000/svg';
function build(el, attrs, kids) {
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
export const h = (tag, attrs, ...kids) => build(document.createElement(tag), attrs, kids);
export const s = (tag, attrs, ...kids) => build(document.createElementNS(NS, tag), attrs, kids);

const ICONS = {
  uebersicht: 'M4 5h7v6H4zM13 5h7v10h-7zM4 13h7v6H4zM13 17h7v2h-7z',
  aktivitaeten: 'M3 13h4l3-8 4 14 3-6h4',
  kalender: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  koerper: 'M12 20s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4C19 15.6 12 20 12 20z',
  leistung: 'M4 19V11M10 19V5M16 19v-6M21 19H3',
  golf: 'M9 20V4l9 4-9 4M5 20h9',
  training: 'M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4M12 12l8-8M17 4v3h3',
  tabelle: 'M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14',
  links: 'M15 5l-7 7 7 7', rechts: 'M9 5l7 7-7 7', schliessen: 'M6 6l12 12M18 6L6 18',
  schloss: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
};
export const icon = (name, size = 20) => s('svg', { viewBox: '0 0 24 24', width: size, height: size, class: 'icon', 'aria-hidden': 'true' }, s('path', { d: ICONS[name] }));

/** Kachel mit Titel und, bei Diagrammen, umschaltbarer Tabellenansicht */
export function tile(title, { note, span = '', table, legend } = {}, ...body) {
  const content = h('div', { class: 'tile-body' }, ...body);
  const head = h('header', null, h('div', null, h('h2', null, title), note && h('p', { class: 'note' }, note)));
  if (table) {
    let open = false;
    const box = h('div', { class: 'tile-table', hidden: true, tabindex: '0', role: 'region', 'aria-label': `${title} als Tabelle` });
    const btn = h('button', { class: 'icon-btn', type: 'button', 'aria-pressed': 'false', 'aria-label': `${title} als Tabelle zeigen`, title: 'Als Tabelle', onclick: () => {
      open = !open;
      if (open && !box.firstChild) { const { head: th, rows } = table(); box.append(dataTable(th, rows)); }
      box.hidden = !open; content.hidden = open; btn.setAttribute('aria-pressed', String(open));
    } }, icon('tabelle', 18));
    head.append(btn);
    return h('section', { class: `tile ${span}` }, head, legend, content, box);
  }
  return h('section', { class: `tile ${span}` }, head, legend, content);
}
export const dataTable = (head, rows) => h('table', null, h('thead', null, h('tr', null, head.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', null, rows.map((r) => h('tr', null, r.map((c) => h('td', null, c))))));
export const legend = (items) => h('ul', { class: 'legend' }, items.map((i) => h('li', null, h('span', { class: i.line ? 'key line' : 'key', style: { background: i.color } }), i.name, i.value && h('b', null, i.value))));
export const empty = (text) => h('p', { class: 'empty' }, text);
export const dot = (color) => h('span', { class: 'dot', style: { background: color } });
