// Syntaxis — rule graph view (SVG). MIT © 2026 Brad Stefanov (snicker02)
// Rules are nodes laid out in rows by distance from the start rule; maps are arrows (×n when several maps
// call the same rule), fallbacks are dashed. Click a node or an arrow to edit it; drag from one node to
// another to add a map between them.

const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };

export function drawRuleGraph(host, st, sel, cb, opts = {}) {
  host.innerHTML = '';
  const rules = st.rules || [];
  if (!rules.length) return;
  const big = !!opts.big;
  // layers: BFS from the start rule through map targets and fallbacks
  const layer = new Array(rules.length).fill(-1); layer[0] = 0;
  const q = [0];
  while (q.length) {
    const r = q.shift();
    const outs = rules[r].maps.map(m => m.target | 0).concat(rules[r].fallback >= 0 ? [rules[r].fallback] : []);
    for (const t of outs) if (t >= 0 && t < rules.length && layer[t] < 0) { layer[t] = layer[r] + 1; q.push(t); }
  }
  const maxL = Math.max(0, ...layer);
  rules.forEach((_, i) => { if (layer[i] < 0) layer[i] = maxL + 1; });
  const rows = [];
  rules.forEach((_, i) => { (rows[layer[i]] = rows[layer[i]] || []).push(i); });
  const fs = big ? 13 : 11, nh = big ? 30 : 24, gapY = big ? 62 : 48, padX = 14;
  const nodeW = i => Math.max(big ? 70 : 56, (rules[i].name || '').length * fs * 0.62 + 22);
  const rowW = r => r.reduce((s, i) => s + nodeW(i) + 12, -12);
  const W = Math.max(opts.width || 300, ...rows.filter(Boolean).map(r => rowW(r) + padX * 2 + 30));
  const H = rows.length * (nh + gapY) + 10;
  const pos = [];
  rows.forEach((r, li) => {
    if (!r) return;
    let x = (W - rowW(r)) / 2;
    for (const i of r) { pos[i] = { x, y: 12 + li * (nh + gapY), w: nodeW(i), h: nh }; x += nodeW(i) + 12; }
  });
  const svg = mk('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'rgraph' }, host);
  const defs = mk('defs', {}, svg);
  for (const [id, col] of [['ah', '#9aa3b5'], ['ahs', '#e0a84a'], ['ahf', '#c98b5a']]) {
    const mkr = mk('marker', { id: id + (big ? 'B' : ''), viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs);
    mk('path', { d: 'M0,0 L10,5 L0,10 z', fill: col }, mkr);
  }
  const edges = mk('g', {}, svg), nodes = mk('g', {}, svg);
  const cx = i => pos[i].x + pos[i].w / 2;
  // edges grouped by (from, to)
  rules.forEach((r, i) => {
    const groups = new Map();
    r.maps.forEach((m, j) => { const t = m.target | 0; if (!groups.has(t)) groups.set(t, []); groups.get(t).push(j); });
    for (const [t, js] of groups) {
      if (!pos[t]) continue;
      const selEdge = i === sel.rule && js.includes(sel.map);
      const allOff = js.every(j => !r.maps[j].on);
      const col = selEdge ? '#e0a84a' : '#9aa3b5';
      let d, lx, ly;
      const a = pos[i], b = pos[t];
      if (t === i) { // self loop on the right
        const x = a.x + a.w, y = a.y + a.h / 2;
        d = `M${x},${y - 6} C${x + 34},${y - 26} ${x + 34},${y + 26} ${x},${y + 6}`; lx = x + 30; ly = y;
      } else if (layer[t] > layer[i]) {
        const x1 = cx(i), y1 = a.y + a.h, x2 = cx(t), y2 = b.y;
        d = `M${x1},${y1} C${x1},${(y1 + y2) / 2} ${x2},${(y1 + y2) / 2} ${x2},${y2 - 1}`; lx = (x1 + x2) / 2; ly = (y1 + y2) / 2;
      } else { // back edge: curve around the left side
        const x1 = a.x, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, bend = 34 + Math.abs(layer[i] - layer[t]) * 8;
        d = `M${x1},${y1} C${x1 - bend},${y1} ${x2 - bend},${y2} ${x2 - 1},${y2}`; lx = Math.min(x1, x2) - bend * 0.7; ly = (y1 + y2) / 2;
      }
      const path = mk('path', { d, fill: 'none', stroke: col, 'stroke-width': selEdge ? 2.2 : 1.4, 'marker-end': `url(#${selEdge ? 'ahs' : 'ah'}${big ? 'B' : ''})`, 'stroke-dasharray': allOff ? '2 3' : '' }, edges);
      const hit = mk('path', { d, fill: 'none', stroke: 'transparent', 'stroke-width': 12, style: 'cursor:pointer' }, edges);
      const title = mk('title', {}, hit); title.textContent = `${r.name} → ${rules[t].name}: ${js.length} map${js.length > 1 ? 's' : ''} (click to edit)`;
      hit.addEventListener('click', e => { e.stopPropagation(); cb.onMap(i, js[0]); });
      if (js.length > 1) {
        const lab = mk('text', { x: lx, y: ly + 4, 'font-size': fs - 1, fill: col, 'text-anchor': 'middle', style: 'paint-order:stroke;stroke:#17181d;stroke-width:3px' }, edges);
        lab.textContent = '×' + js.length;
      }
      void path;
    }
    if (r.fallback >= 0 && pos[r.fallback]) { // dashed fallback
      const a = pos[i], b = pos[r.fallback];
      const x1 = a.x + a.w, y1 = a.y + a.h - 4, x2 = b.x + b.w, y2 = b.y + 4, bend = 40;
      mk('path', { d: `M${x1},${y1} C${x1 + bend},${y1} ${x2 + bend},${y2} ${x2 + 1},${y2}`, fill: 'none', stroke: '#c98b5a', 'stroke-width': 1.3, 'stroke-dasharray': '5 4', 'marker-end': `url(#ahf${big ? 'B' : ''})` }, edges);
      const t = mk('text', { x: Math.max(x1, x2) + bend * 0.78, y: (y1 + y2) / 2 + 3, 'font-size': fs - 2, fill: '#c98b5a', 'text-anchor': 'middle' }, edges);
      t.textContent = 'max ' + r.maxDepth;
    }
  });
  // nodes
  let drag = null;
  const line = mk('line', { stroke: '#e0a84a', 'stroke-width': 2, 'stroke-dasharray': '4 3', visibility: 'hidden' }, svg);
  const toSvg = e => { const r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
  const nodeAt = p => pos.findIndex(n => n && p.x >= n.x && p.x <= n.x + n.w && p.y >= n.y && p.y <= n.y + n.h);
  rules.forEach((r, i) => {
    const p = pos[i];
    const g = mk('g', { style: 'cursor:pointer' }, nodes);
    const reach = layer[i] <= maxL;
    const fill = r.colorOn ? r.color : '#2a2d35';
    mk('rect', { x: p.x, y: p.y, width: p.w, height: p.h, rx: 6, fill: '#22252c', stroke: i === sel.rule ? '#e0a84a' : (reach ? '#4a5060' : '#5a3a3a'), 'stroke-width': i === sel.rule ? 2.2 : 1.2, 'stroke-dasharray': reach ? '' : '4 3' }, g);
    mk('rect', { x: p.x + 5, y: p.y + p.h / 2 - 4, width: 8, height: 8, rx: 2, fill, stroke: '#666', 'stroke-width': .5 }, g);
    const tx = mk('text', { x: p.x + 17, y: p.y + p.h / 2 + fs * 0.36, 'font-size': fs, fill: reach ? '#e4e6ec' : '#a08080' }, g);
    tx.textContent = (i === 0 ? '▶ ' : '') + r.name;
    const badges = [];
    if (r.pick === 'one') badges.push('1 of');
    if (r.draw === 'never') badges.push('∅');
    else if (r.draw === 'always') badges.push('●');
    if (badges.length) { const b = mk('text', { x: p.x + p.w - 4, y: p.y - 3, 'font-size': fs - 3, fill: '#8a90a0', 'text-anchor': 'end' }, g); b.textContent = badges.join(' '); }
    const tt = mk('title', {}, g);
    tt.textContent = `${r.name}${i === 0 ? ' (start)' : ''}${reach ? '' : ' — not reachable from the start rule'}\n${r.maps.length} map(s) · draw ${r.draw}${r.pick === 'one' ? ' · picks one map' : ''}\nclick: edit · drag to another rule: add a map`;
    g.addEventListener('pointerdown', e => { e.preventDefault(); drag = { from: i, start: toSvg(e), moved: false }; svg.setPointerCapture(e.pointerId); });
  });
  svg.addEventListener('pointermove', e => {
    if (!drag) return;
    const p = toSvg(e);
    if (Math.hypot(p.x - drag.start.x, p.y - drag.start.y) > 6) drag.moved = true;
    if (drag.moved) { const a = pos[drag.from]; line.setAttribute('x1', cx(drag.from)); line.setAttribute('y1', a.y + a.h / 2); line.setAttribute('x2', p.x); line.setAttribute('y2', p.y); line.setAttribute('visibility', 'visible'); }
  });
  const end = e => {
    if (!drag) return;
    line.setAttribute('visibility', 'hidden');
    const to = nodeAt(toSvg(e));
    if (!drag.moved) cb.onRule(drag.from);
    else if (to >= 0) cb.onConnect(drag.from, to);
    drag = null;
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', () => { drag = null; line.setAttribute('visibility', 'hidden'); });
}
