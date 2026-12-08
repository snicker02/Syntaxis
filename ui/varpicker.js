// Syntaxis — variation picker, after Campfire's: a search box with a ▾ button. On a desktop the list opens large over
// the view (between the side panels) with the names in columns; on phones / touch it is a full-screen sheet with the
// search field at the top. Grouped by type (types alphabetical), names alphabetical within each type. Typing filters
// (names starting with the text first, then names containing it, labels too); ↑↓←→ move, Enter picks, Esc closes.
// MIT © 2026 Brad Stefanov (snicker02)

const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

let list = null, sheet = null, sq = null, sitems = null, scount = null;
let offIds = new Set(), menuFn = null;
let menu = [], shown = [], active = -1, onPick = null, current = '', boxInput = null, title = '';

const total = () => menu.reduce((n, g) => n + g.items.length, 0);
function filtered(q) {
  q = q.trim().toLowerCase();
  return menu.map(g => {
    if (!q) return { label: g.label, items: g.items };
    const a = g.items.filter(v => (v.name || v.id).toLowerCase().startsWith(q));
    const b = g.items.filter(v => !a.includes(v) && (v.id.toLowerCase().includes(q) || v.label.toLowerCase().includes(q)));
    return { label: g.label, items: [...a, ...b] };
  }).filter(g => g.items.length);
}
const big = () => !document.body.classList.contains('tabbed') && matchMedia('(pointer: fine)').matches && innerWidth >= 900;

function ensure() {
  if (list) return;
  list = mk('div', 'varpicklist big'); list.hidden = true; list.setAttribute('role', 'listbox');
  document.body.append(list);
  list.addEventListener('pointerdown', e => { e.preventDefault(); const o = e.target.closest('.opt'); if (o) choose(shown[+o.dataset.i]); });
  sheet = mk('div', 'varsheet'); sheet.hidden = true; sheet.setAttribute('role', 'dialog');
  const top = mk('div', 'top');
  sq = mk('input'); sq.type = 'search'; sq.spellcheck = false; sq.autocomplete = 'off'; sq.enterKeyHint = 'search';
  const x = mk('button', 'x', '✕'); x.title = 'Close';
  scount = mk('div', 'count'); sitems = mk('div', 'items');
  top.append(sq, x); sheet.append(top, scount, sitems); document.body.append(sheet);
  sq.addEventListener('input', renderSheet);
  sq.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); else if (e.key === 'Enter') { e.preventDefault(); if (shown.length === 1) chooseSheet(shown[0]); } });
  x.addEventListener('click', closeSheet);
  sitems.addEventListener('click', e => { const o = e.target.closest('.opt'); if (o) chooseSheet(shown[+o.dataset.i]); });
  const fit = () => { const v = window.visualViewport; sheet.style.top = (v ? v.offsetTop : 0) + 'px'; sheet.style.height = (v ? v.height : innerHeight) + 'px'; };
  if (window.visualViewport) { visualViewport.addEventListener('resize', () => { if (!sheet.hidden) fit(); }); visualViewport.addEventListener('scroll', () => { if (!sheet.hidden) fit(); }); }
  sheet._fit = fit;
  addEventListener('resize', () => { if (!list.hidden) close(); });
}

// fill a container with group headings and names; returns the flat order of what is shown
function fill(host, q, opt) {
  const groups = filtered(q), flat = [], frag = document.createDocumentFragment();
  offIds = new Set();
  for (const g of groups) {
    frag.append(mk('div', 'grp', `${g.label} · ${g.items.length}`));
    for (const v of g.items) {
      const o = mk('div', 'opt' + (v.id === current ? ' cur' : '') + (flat.length === opt ? ' on' : '') + (v.off ? ' off' : ''));
      if (v.off) offIds.add(v.id);
      o.setAttribute('role', 'option'); o.dataset.i = String(flat.length);
      o.append(mk('span', 'nm', v.name || v.id));
      if (v.params.length) o.append(mk('span', 'np', String(v.params.length)));
      o.title = v.label + (v.params.length ? ` — ${v.params.length} parameter${v.params.length > 1 ? 's' : ''}: ${v.params.map(p => p.label).join(', ')}` : '') + (v.note ? ` (${v.note})` : '') + (v.off ? ` — not in this mode: ${v.off}` : '');
      frag.append(o); flat.push(v.id);
    }
  }
  if (!flat.length) frag.append(mk('div', 'none', 'no match'));
  host.append(frag);
  return flat;
}

function place() {
  const side = document.getElementById('side'), right = document.getElementById('leftside');
  const L = side && side.offsetParent && getComputedStyle(side).display !== 'none' ? side.getBoundingClientRect().right : 0;
  const Rr = right && right.offsetParent && getComputedStyle(right).display !== 'none' ? right.getBoundingClientRect().left : innerWidth;
  const hdr = document.querySelector('header');
  list.style.left = Math.round(L + 8) + 'px';
  list.style.right = Math.round(innerWidth - Rr + 8) + 'px';
  list.style.top = Math.round((hdr ? hdr.getBoundingClientRect().bottom : 40) + 8) + 'px';
}
function render() {
  const q = boxInput ? boxInput.value : '';
  list.textContent = '';
  const head = mk('div', 'head', `${title ? title + ' · ' : ''}${filtered(q).reduce((n, g) => n + g.items.length, 0)} of ${total()} variations${q.trim() ? ` matching “${q.trim()}”` : ''} · type to filter · click or Enter to choose · Esc closes`);
  list.append(head);
  shown = fill(list, q, active);
}
const cols = () => { const o = list.querySelector('.opt'); return o ? Math.max(1, Math.round((list.clientWidth - 16) / (o.offsetWidth + 4))) : 1; };
function move(d) {
  active = Math.max(0, Math.min(shown.length - 1, active + d));
  for (const o of list.querySelectorAll('.opt.on')) o.classList.remove('on');
  const o = list.querySelector(`.opt[data-i="${active}"]`); if (o) { o.classList.add('on'); o.scrollIntoView({ block: 'nearest' }); }
}
function open() { ensure(); active = -1; place(); render(); list.hidden = false; list.scrollTop = 0; const c = list.querySelector('.opt.cur'); if (c && !(boxInput && boxInput.value.trim())) c.scrollIntoView({ block: 'nearest' }); }
function close() { if (list) list.hidden = true; }
function choose(id) { if (offIds.has(id)) return; const f = onPick; close(); if (boxInput) { boxInput.value = ''; boxInput.blur(); } if (f && id) f(id); }

function renderSheet() {
  sitems.textContent = '';
  shown = fill(sitems, sq.value, -1);
  scount.textContent = `${title ? title + ' · ' : ''}${shown.length} of ${total()}${sq.value.trim() ? ` matching “${sq.value.trim()}”` : ''} · tap one to choose it`;
}
function openSheet() { ensure(); close(); sq.value = ''; sq.placeholder = `Search ${total()} variations`; renderSheet(); sheet._fit(); sheet.hidden = false; const c = sitems.querySelector('.opt.cur'); if (c) c.scrollIntoView({ block: 'center' }); }
function closeSheet() { sq.blur(); sheet.hidden = true; }
function chooseSheet(id) { if (offIds.has(id)) return; const f = onPick; closeSheet(); if (f && id) f(id); }
// the menu grew (Campfire's variations arrived while the list is open): show the new one
export function refreshVarPicker() {
  if (!menuFn) return;
  menu = menuFn();
  if (list && !list.hidden) render();
  if (sheet && !sheet.hidden) renderSheet();
}
export function closeVarPicker() { close(); if (sheet) closeSheet(); }

// Build the picker box. opts: { menu: [{label, items:[{id,label,params,note}]}], value, title, onPick(id) }
export function varPickerBox(opts) {
  const wrap = mk('div', 'varpick');
  const inp = mk('input'); inp.type = 'text'; inp.spellcheck = false; inp.autocomplete = 'off'; inp.setAttribute('role', 'combobox');
  const drop = mk('button', 'vardrop', '▾'); drop.tabIndex = -1; drop.title = 'Show all variations';
  wrap.append(inp, drop);
  const activate = () => { menuFn = typeof opts.menu === 'function' ? opts.menu : null; menu = menuFn ? menuFn() : opts.menu; current = opts.value; if (opts.onOpen) opts.onOpen(); onPick = opts.onPick; title = opts.title || ''; boxInput = inp; };
  const useSheet = () => !big() && (document.body.classList.contains('tabbed') || matchMedia('(pointer: coarse)').matches);
  const mode = () => { const m = useSheet(); inp.readOnly = m; inp.placeholder = `${String(opts.value).replace(/^cf:/, '')}${m ? ' — tap for the list' : ' — type to search'}`; return m; };
  mode();
  inp.addEventListener('pointerdown', e => { if (mode()) e.preventDefault(); }, true);
  inp.addEventListener('click', e => { if (mode()) { e.preventDefault(); activate(); openSheet(); } }, true);
  inp.addEventListener('focus', () => { activate(); if (useSheet()) { inp.blur(); openSheet(); } else open(); });
  inp.addEventListener('input', () => { activate(); active = -1; if (!list || list.hidden) open(); else render(); });
  inp.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== inp) close(); }, 120));
  inp.addEventListener('keydown', e => {
    if (!list || list.hidden) { if (e.key === 'ArrowDown') { e.preventDefault(); open(); } return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); move(active < 0 ? 1 : cols()); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-cols()); }
    else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && active >= 0) { e.preventDefault(); move(e.key === 'ArrowRight' ? 1 : -1); }
    else if (e.key === 'Escape') { close(); inp.blur(); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const q = inp.value.trim().toLowerCase();
      const exact = shown.find(id => id.toLowerCase() === q || id.toLowerCase() === 'cf:' + q);
      choose(active >= 0 ? shown[active] : exact || (shown.filter(id => !offIds.has(id)).length === 1 ? shown.filter(id => !offIds.has(id))[0] : null));
    }
  });
  drop.addEventListener('pointerdown', e => { e.preventDefault(); activate(); if (useSheet()) return; if (!list || list.hidden) { inp.focus(); } else close(); });
  drop.addEventListener('click', () => { if (useSheet()) { activate(); openSheet(); } });
  return wrap;
}
