// Syntaxis — script language: a lossless, EisenScript-flavoured text form of a Syntaxis structure.
// MIT © 2026 Brad Stefanov (snicker02)
//
//   name "Glass Megastructure"
//   set mode graph            set depth 46        set seed 4
//   rule Block pick one draw never maxdepth 11 > Cell {
//     w 1.2 { s 1 } SplitX
//     p .45 { y -.46 s .96 1 .96 } Glass
//   }
//   rule Glass draw always prim plate material glass color #cfeef2 { }
//
// Map line:  [off] [w W] [p P] { transform & colour } Target [prim P] [material M]
// Transform: x y z rx ry rz s (1 or 3 numbers) | invert x y z r
// Colour:    hue H  sat K  b K  color #hex (set)  blend #hex K  mapcolor #hex
// Any mode: var swirl 0.45  (flame-style variation and amount; twist, bend, taper suit structures)

import { GIZ_DEFAULT, GIZ_STYLES, GIZ_GROUPS } from './gizmo.js';
import { STATE_DEFAULT, MAP_DEFAULT, RULE_DEFAULT } from './presets.js';
import { PRIMS } from './meshes.js';
import { VARIATIONS, VAR_BY_ID } from './ifs.js';
import { HOP_DEFAULT } from './hopper.js';
import { ISO_DEFAULT } from './iso.js';

const PRIM_IDS = PRIMS.map(p => p.id);
const MATS = ['inherit', 'matte', 'glossy', 'metal', 'mirror', 'glass', 'glow'];
const fmt = v => { const r = +(+v).toFixed(6); return Object.is(r, -0) ? '0' : String(r); };
const safeName = (n, i) => { const s = String(n || '').replace(/[^A-Za-z0-9_]/g, ''); return /^[A-Za-z_]/.test(s) ? s : 'R' + (i + 1); };

// state keys written with "set"
const SETS = [
  // [script key, state key, kind]
  ['mode', 'mode', 'word'], ['depth', 'depth', 'int'], ['fromlevel', 'minLevel', 'int'], ['draw', 'draw', 'word'], ['pick', 'pick', 'word'],
  ['maxobjects', 'maxObjects', 'int'], ['minsize', 'minSize', 'num'], ['seed', 'seed', 'int'],
  ['copies', 'copies', 'int'],
  ['points', 'chaosN', 'int'], ['pointsize', 'chaosSize', 'num'], ['render', 'chaosRender', 'word'],
  ['prim', 'prim', 'word'], ['shapescale', 'primScale', 'num'], ['stretch', 'primAspect', 'num'], ['platethick', 'plateAbs', 'num'], ['edge', 'edge', 'num'], ['wire', 'wire', 'num'], ['hopsteps', 'hopSteps', 'int'], ['hopheight', 'hopHeight', 'num'], ['hopzig', 'hopZig', 'bool'], ['hoptwist', 'hopTwist', 'num'], ['detail', 'detail', 'int'],
  ['colormode', 'colorMode', 'word'], ['base', 'base', 'color'], ['end', 'end', 'color'], ['blend', 'blend', 'num'], ['huelong', 'hueLong', 'bool'],
];
const WORDS = { mode: ['tree', 'graph', 'chaos'], draw: ['leaves', 'all'], pick: ['all', 'one'], chaosRender: ['prims', 'flame'], prim: PRIM_IDS, colorMode: ['hsv', 'map', 'depth', 'index'] };
const ALWAYS = new Set(['mode', 'depth', 'seed', 'prim', 'colorMode', 'base']);

// ------------------------------------------------------------------ serialize
function trBlock(m, opts) {
  const t = [];
  if (m.kind === 'invert') t.push(`invert ${fmt(m.tx)} ${fmt(m.ty)} ${fmt(m.tz)} ${fmt(m.ir)}`);
  else {
    if (m.tx) t.push('x ' + fmt(m.tx)); if (m.ty) t.push('y ' + fmt(m.ty)); if (m.tz) t.push('z ' + fmt(m.tz));
    if (m.mat && m.mat.length === 9) { // own matrix, row by row (as EisenScript's "m")
      const M = m.mat, row = i => `${fmt(M[i])} ${fmt(M[3 + i])} ${fmt(M[6 + i])}`;
      t.push(`m ${row(0)}  ${row(1)}  ${row(2)}`);
    } else {
      if (m.rx) t.push('rx ' + fmt(m.rx)); if (m.ry) t.push('ry ' + fmt(m.ry)); if (m.rz) t.push('rz ' + fmt(m.rz));
      if (m.sx === m.sy && m.sy === m.sz) t.push('s ' + fmt(m.sx)); else t.push(`s ${fmt(m.sx)} ${fmt(m.sy)} ${fmt(m.sz)}`);
    }
  }
  if (m.hue) t.push('hue ' + fmt(m.hue));
  if (m.sat !== 1) t.push('sat ' + fmt(m.sat));
  if (m.bri !== 1) t.push('b ' + fmt(m.bri));
  if (m.rndc) t.push('color random');
  else if (m.setc) t.push('color ' + m.color);
  if (m.cb > 0) t.push(`blend ${m.color} ${fmt(m.cb)}`);
  if (!m.setc && !(m.cb > 0) && m.color && m.color.toLowerCase() !== '#ffffff') t.push('mapcolor ' + m.color);
  const vx = Array.isArray(m.vx) ? m.vx : [];
  for (const v of [m, ...vx]) {
    if (v === m && !((m.vari && m.vari !== 'linear') || m.vamt || vx.length)) continue;
    const V = VAR_BY_ID[v.vari], ps = V && v.vp ? V.params.filter(pd => typeof v.vp[pd.k] === 'number').map(pd => ` ${pd.k} ${fmt(v.vp[pd.k])}`).join('') : '';
    t.push(`var ${v.vari || 'linear'} ${fmt(v.vamt || 0)}${ps}`);
  }
  return t.join(' ');
}
function mapLine(m, target, weighted) {
  const a = [];
  if (!m.on) a.push('off');
  if (weighted || m.w !== 1) a.push('w ' + fmt(m.w));
  if (m.p !== 1) a.push('p ' + fmt(m.p));
  a.push(`{ ${trBlock(m)} }`, target);
  if (m.prim && m.prim !== 'inherit') a.push('prim ' + m.prim);
  if (m.material && m.material !== 'inherit') a.push('material ' + m.material);
  return '  ' + a.join(' ');
}

export function serialize(st) {
  const D = STATE_DEFAULT, L = [];
  L.push('// Syntaxis script — edit, then Apply (Ctrl+Enter). Syntax help is below the editor.');
  L.push(`name "${String(st.name || '').replace(/"/g, "'")}"`);
  for (const [k, sk, kind] of SETS) {
    const v = st[sk];
    if (v === undefined) continue;
    if (st.mode !== 'tree' && (sk === 'draw' || sk === 'pick')) continue;
    if (st.mode !== 'chaos' && (sk === 'chaosN' || sk === 'chaosSize' || sk === 'chaosRender')) continue;
    if (st.mode === 'chaos' && (sk === 'minLevel' || sk === 'copies')) continue;
    if (!ALWAYS.has(sk) && JSON.stringify(v) === JSON.stringify(D[sk])) continue;
    L.push(`set ${k} ${kind === 'num' ? fmt(v) : kind === 'bool' ? (v ? 'true' : 'false') : v}`);
  }
  if (st.jitR || st.jitS) L.push(`set jitter ${fmt(st.jitR || 0)} ${fmt(st.jitS || 0)}`);
  if (st.pool && st.pool !== 'randomhue') L.push('set colorpool ' + st.pool);
  if (st.grad && st.grad.stops && st.grad.stops.length) L.push(`set gradient "${String(st.grad.name || 'gradient').replace(/"/g, "'")}" ${st.grad.stops.map(([t, c]) => `${fmt(t)} ${c}`).join('  ')}`);
  if (st.iso && st.iso.on) { // isometric sculpture: every setting that differs from the default
    const I = Object.assign({}, ISO_DEFAULT, st.iso);
    const kv = Object.keys(ISO_DEFAULT).filter(k => k !== 'on' && I[k] !== ISO_DEFAULT[k]).map(k => `${k.toLowerCase()} ${typeof I[k] === 'number' ? fmt(I[k]) : I[k]}`);
    L.push(`set iso { ${kv.join(' ')}${kv.length ? ' ' : ''}}`);
  }
  if (st.hop && st.hop.on) { // hopper crystal: every setting that differs from the default
    const H = Object.assign({}, HOP_DEFAULT, st.hop);
    const kv = Object.keys(HOP_DEFAULT).filter(k => k !== 'on' && H[k] !== HOP_DEFAULT[k]).map(k => `${k.toLowerCase()} ${typeof H[k] === 'number' ? fmt(H[k]) : H[k]}`);
    L.push(`set hopper { ${kv.join(' ')}${kv.length ? ' ' : ''}}`);
  }
  if (st.giz && st.giz.on) {
    const G = Object.assign({}, GIZ_DEFAULT, st.giz);
    L.push(`set greebles { style ${G.style} density ${fmt(G.density)} size ${fmt(G.size)} relief ${fmt(G.height)} top ${G.top ? 1 : 0} sides ${G.sides ? 1 : 0} bottom ${G.bottom ? 1 : 0} shade ${fmt(G.shade)} accent ${fmt(G.accent == null ? 0.2 : G.accent)} mat ${G.mat} glow ${fmt(G.glow)} glowcolor ${G.glowColor} budget ${G.budget | 0} seed ${G.seed | 0}${G.perBlock ? ' perblock 1' : ''}${G.style === 'custom' ? ' styles ' + ((G.styles || []).join(',') || 'panels') + ' plating ' + (G.plating === false ? 0 : 1) : ''}${G.barFit ? ' barfit 1' : ''} }`);
  }
  { const P = st.place || {};
    if ((+P.tx || 0) || (+P.ty || 0) || (+P.tz || 0) || (+P.rx || 0) || (+P.ry || 0) || (+P.rz || 0) || (P.s != null && +P.s !== 1))
      L.push(`set place { ${trBlock(Object.assign({}, MAP_DEFAULT, { tx: +P.tx || 0, ty: +P.ty || 0, tz: +P.tz || 0, rx: +P.rx || 0, ry: +P.ry || 0, rz: +P.rz || 0, sx: P.s ?? 1, sy: P.s ?? 1, sz: P.s ?? 1, color: '#ffffff' }))} }`); }
  if ((st.copies | 0) > 1) {
    const c = st.copyMap || {};
    L.push(`set copytransform { ${trBlock(Object.assign({}, MAP_DEFAULT, { tx: c.tx || 0, ty: c.ty || 0, tz: c.tz || 0, rx: c.rx || 0, ry: c.ry || 0, rz: c.rz || 0, sx: c.s ?? 1, sy: c.s ?? 1, sz: c.s ?? 1, color: '#ffffff' }))} }`);
  }
  L.push('');
  if (st.mode === 'graph') {
    const names = st.rules.map((r, i) => safeName(r.name, i));
    // unique names
    const seen = {}; names.forEach((n, i) => { if (seen[n]) names[i] = n + '_' + (i + 1); seen[names[i]] = 1; });
    st.rules.forEach((r, i) => {
      const h = [`rule ${names[i]}`];
      if (r.pick === 'one') h.push('pick one');
      if (r.draw && r.draw !== 'leaf') h.push('draw ' + r.draw);
      if (r.prim && r.prim !== 'inherit') h.push('prim ' + r.prim);
      if (r.material && r.material !== 'inherit') h.push('material ' + r.material);
      if (r.maxDepth > 0) h.push('maxdepth ' + r.maxDepth);
      if (r.fallback >= 0 && r.fallback < st.rules.length) h.push('> ' + names[r.fallback]);
      if (r.colorOn) h.push('color ' + r.color);
      else if (r.color && r.color.toLowerCase() !== '#ffffff') h.push('swatch ' + r.color);
      if (r.shapeScale !== 1) h.push('shape ' + fmt(r.shapeScale));
      if (r.shapeStretch !== 1) h.push('stretch ' + fmt(r.shapeStretch));
      if (r.thin) h.push('thin ' + r.thin);
      if (r.thin || +r.thick !== RULE_DEFAULT.thick) h.push('thick ' + fmt(r.thick));
      if (!r.maps.length) { L.push(h.join(' ') + ' { }'); return; }
      L.push(h.join(' ') + ' {');
      r.maps.forEach(m => L.push(mapLine(m, names[Math.min(st.rules.length - 1, Math.max(0, m.target | 0))], r.pick === 'one')));
      L.push('}');
    });
  } else {
    L.push('rule Main {');
    st.maps.forEach(m => L.push(mapLine(m, 'Main', st.mode === 'chaos' || st.pick === 'one')));
    L.push('}');
  }
  return L.join('\n') + '\n';
}

// ------------------------------------------------------------------ parse
const isNum = t => t != null && /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t);
const isHex = t => t != null && /^#[0-9a-f]{6}$/i.test(t);

function tokenize(src) {
  // strip /* */ (keep newlines) and // comments
  src = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  const toks = [];
  src.split(/\r?\n/).forEach((line, li) => {
    line = line.replace(/\/\/.*$/, '');
    const re = /"[^"]*"|\{|\}|>|[^\s{}>"]+/g;
    let m; while ((m = re.exec(line))) toks.push({ t: m[0], line: li + 1 });
  });
  return toks;
}

class ParseError extends Error { constructor(line, msg) { super(msg); this.line = line; } }

export function parse(src, prev) {
  const toks = tokenize(src);
  let p = 0;
  const peek = (k = 0) => (toks[p + k] ? toks[p + k].t : null);
  const lineOf = () => (toks[p] ? toks[p].line : (toks.length ? toks[toks.length - 1].line : 1));
  const next = () => { const t = toks[p++]; return t ? t.t : null; };
  const fail = (msg, line) => { throw new ParseError(line ?? lineOf(), msg); };
  const num = what => { const l = lineOf(), v = next(); if (!isNum(v)) fail(`${what}: expected a number, got "${v ?? 'end of script'}"`, l); return parseFloat(v); };
  const word = (what, allowed) => { const l = lineOf(), v = next(); if (v == null) fail(`${what}: missing value`, l); if (allowed && !allowed.includes(v)) fail(`${what}: "${v}" is not one of ${allowed.join(', ')}`, l); return v; };
  const hex = what => { const l = lineOf(), v = next(); if (!isHex(v)) fail(`${what}: expected a colour like #a1b2c3, got "${v ?? ''}"`, l); return v.toLowerCase(); };

  const st = JSON.parse(JSON.stringify(STATE_DEFAULT));
  st.copyMap = { tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, s: 1 };
  st.place = { tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, s: 1 };
  st.giz = Object.assign({}, GIZ_DEFAULT);
  const rules = []; // { name, line, def, maps: [{ m, target, line }] }

  const parseTransform = (m, allowVar) => { // after '{'
    let spatial = false, cv = null; // cv: the variation the next parameters belong to (a second "var" stacks on the first)
    while (peek() !== '}') {
      if (peek() == null) fail('missing "}" to close the transform block');
      const l = lineOf(), raw = next(), k = raw.toLowerCase();
      switch (k) {
        case 'x': m.tx = num('x'); spatial = true; break;
        case 'y': m.ty = num('y'); spatial = true; break;
        case 'z': m.tz = num('z'); spatial = true; break;
        case 'rx': m.rx = num('rx'); spatial = true; break;
        case 'ry': m.ry = num('ry'); spatial = true; break;
        case 'rz': m.rz = num('rz'); spatial = true; break;
        case 's': {
          const a = num('s');
          if (isNum(peek()) && isNum(peek(1))) { m.sx = a; m.sy = num('s'); m.sz = num('s'); } else { m.sx = m.sy = m.sz = a; }
          m.lock = m.sx === m.sy && m.sy === m.sz; spatial = true; break;
        }
        case 'm': {
          if (!allowVar) fail('copytransform: a matrix "m" is not allowed here', l);
          const v = []; for (let i = 0; i < 9; i++) v.push(num('m (9 numbers, row by row)'));
          m.mat = [v[0], v[3], v[6], v[1], v[4], v[7], v[2], v[5], v[8]]; // stored column by column
          m.rx = m.ry = m.rz = 0; m.sx = m.sy = m.sz = 1; m.lock = false; spatial = true; break;
        }
        case 'invert': m.kind = 'invert'; m.tx = num('invert x'); m.ty = num('invert y'); m.tz = num('invert z'); m.ir = num('invert radius'); if (m.ir <= 0) fail('invert radius must be > 0', l); break;
        case 'hue': case 'h': m.hue = num('hue'); break;
        case 'sat': m.sat = num('sat'); break;
        case 'b': case 'brightness': m.bri = num('b'); break;
        case 'color': if (String(peek()).toLowerCase() === 'random') { next(); m.rndc = true; m.setc = false; } else { m.color = hex('color'); m.setc = true; m.rndc = false; } break;
        case 'blend': m.color = hex('blend'); m.cb = num('blend amount'); break;
        case 'mapcolor': m.color = hex('mapcolor'); break;
        case 'var': {
          const v = word('var', VARIATIONS), amt = num('var amount');
          if (!allowVar) fail('"var" is not allowed in copytransform', l);
          if (cv) { cv = { vari: v, vamt: amt }; (m.vx || (m.vx = [])).push(cv); } // stacked after the first
          else { cv = m; m.vari = v; m.vamt = amt; delete m.vp; delete m.vx; }
          // optional parameters: var waves 0.4 ampx 0.5 freqx 6 …
          const keys = VAR_BY_ID[v].params.map(pd => pd.k);
          while (peek() != null && keys.includes(String(peek()).toLowerCase())) { const k = String(next()).toLowerCase(); (cv.vp || (cv.vp = {}))[k] = num(`${v} ${k}`); }
          break;
        }
        default: {
          // a parameter of this map's variation, anywhere in the braces: { var waves .4 b .9 freqz 7 }
          const tv = cv || m, V = tv.vari && VAR_BY_ID[tv.vari], key = String(raw).toLowerCase();
          if (allowVar && V && V.params.some(pd => pd.k === key)) { (tv.vp || (tv.vp = {}))[key] = num(`${tv.vari} ${key}`); break; }
          if (/^[A-Z_]/.test(raw) || l !== lineOf()) fail(`"${raw}" inside { } — is a "}" missing before the rule name?`, l);
          fail(`unknown transform "${raw}" (use x y z rx ry rz s, m, invert, hue sat b color blend mapcolor, var)`, l);
        }
      }
    }
    next(); // '}'
    void spatial;
  };

  try {
    while (p < toks.length) {
      const l = lineOf(), t = next();
      if (t === 'name') {
        const v = next();
        if (v == null) fail('name: missing text', l);
        if (v.startsWith('"')) st.name = v.slice(1, -1);
        else { const parts = [v]; while (p < toks.length && toks[p].line === l) parts.push(next()); st.name = parts.join(' '); }
      } else if (t === 'set') {
        const key = (next() || '').toLowerCase();
        if (key === 'jitter') { st.jitR = num('jitter rotation'); st.jitS = num('jitter scale'); continue; }
        if (key === 'gradient') { // set gradient "name" t #hex t #hex …   (an Iris gradient as stops)
          let name = 'gradient';
          if (peek() && String(peek()).startsWith('"')) name = next().slice(1, -1);
          const stops = [];
          while (isNum(peek())) stops.push([num('gradient position'), hex('gradient colour')]);
          if (stops.length < 2) fail('set gradient: needs at least two "position #colour" pairs', l);
          st.grad = { name, stops };
          continue;
        }
        if (key === 'colorpool') { // EisenScript colour pool for "color random"
          const v = String(next() || '').toLowerCase();
          if (!/^(randomhue|randomrgb|greyscale|grayscale|list:\S+)$/.test(v)) fail('set colorpool: randomhue, randomrgb, greyscale or list:#hex,#hex,…', l);
          st.pool = v === 'grayscale' ? 'greyscale' : v;
          continue;
        }
        if (key === 'iso') { // set iso { pattern walk steps 20 sym 6 … }   an isometric lattice sculpture instead of the maps
          if (next() !== '{') fail('iso: expected "{"', l);
          const I = Object.assign({}, ISO_DEFAULT, { on: true }), KEYS = Object.keys(ISO_DEFAULT).filter(k => k !== 'on');
          while (peek() != null && peek() !== '}') {
            const raw = String(next()), k = KEYS.find(q => q.toLowerCase() === raw.toLowerCase()), v = next();
            if (!k) fail('iso: unknown setting ' + raw + ' (' + KEYS.map(q => q.toLowerCase()).join(', ') + ')', l);
            if (v == null) fail('iso: missing value for ' + raw, l);
            if (typeof ISO_DEFAULT[k] === 'number') { const x = +v; if (!isFinite(x)) fail(`iso ${raw}: expected a number`, l); I[k] = x; }
            else if (typeof ISO_DEFAULT[k] === 'boolean') I[k] = v === true || /^(1|true|on|yes)$/i.test(String(v));
            else I[k] = String(v);
          }
          if (next() !== '}') fail('iso: expected "}"', l);
          st.iso = I;
          continue;
        }
        if (key === 'hopper') { // set hopper { levels 5 profile bowl … }   a bismuth hopper crystal instead of the maps
          if (next() !== '{') fail('hopper: expected "{"', l);
          const H = Object.assign({}, HOP_DEFAULT, { on: true }), KEYS = Object.keys(HOP_DEFAULT).filter(k => k !== 'on');
          while (peek() != null && peek() !== '}') {
            const raw = String(next()), k = KEYS.find(q => q.toLowerCase() === raw.toLowerCase()), v = next();
            if (!k) fail('hopper: unknown setting ' + raw + ' (' + KEYS.map(q => q.toLowerCase()).join(', ') + ')', l);
            if (v == null) fail('hopper: missing value for ' + raw, l);
            if (typeof HOP_DEFAULT[k] === 'number') { const x = +v; if (!isFinite(x)) fail(`hopper ${raw}: expected a number`, l); H[k] = x; }
            else H[k] = String(v);
          }
          if (next() !== '}') fail('hopper: expected "}"', l);
          st.hop = H;
          continue;
        }
        if (key === 'greebles') { // set greebles { style pipes density .6 … }   the detail pass
          if (next() !== '{') fail('greebles: expected "{"', l);
          const G = Object.assign({}, GIZ_DEFAULT, { on: true });
          while (peek() != null && peek() !== '}') {
            const k = String(next()).toLowerCase(), v = next();
            if (v == null) fail('greebles: missing value for ' + k, l);
            if (k === 'style') { if (!GIZ_STYLES.some(x => x[0] === v)) fail('greebles style: ' + GIZ_STYLES.map(x => x[0]).join(', '), l); G.style = v; }
            else if (k === 'mat') G.mat = v;
            else if (k === 'styles') { // My mix: comma-separated style names
              const L = String(v).split(',').map(x => x.trim()).filter(Boolean), ok = GIZ_GROUPS.flatMap(g2 => g2[1]);
              const bad = L.find(x => !ok.includes(x)); if (bad) fail('greebles styles: unknown style ' + bad + ' (use ' + ok.join(', ') + ')', l);
              G.styles = L;
            }
            else if (k === 'glowcolor') { if (!/^#[0-9a-f]{6}$/i.test(v)) fail('greebles glowcolor: #rrggbb', l); G.glowColor = v.toLowerCase(); }
            else if (['density', 'size', 'relief', 'shade', 'accent', 'glow', 'budget', 'seed', 'top', 'sides', 'bottom', 'perblock', 'barfit', 'plating'].includes(k)) {
              const x = +v; if (!isFinite(x)) fail(`greebles ${k}: expected a number`, l);
              if (k === 'relief') G.height = x; else if (k === 'perblock') G.perBlock = !!x; else if (k === 'barfit') G.barFit = !!x; else if (k === 'plating') G.plating = !!x; else if (k === 'top' || k === 'sides' || k === 'bottom') G[k] = !!x; else G[k] = x;
            } else fail('greebles: unknown setting ' + k, l);
          }
          if (next() !== '}') fail('greebles: expected "}"', l);
          st.giz = G;
          continue;
        }
        if (key === 'place') { // whole-structure placement, applied after growing
          if (next() !== '{') fail('place: expected "{"', l);
          const m = Object.assign({}, MAP_DEFAULT, { sx: 1, sy: 1, sz: 1 });
          parseTransform(m, false);
          if (!(m.sx === m.sy && m.sy === m.sz)) fail('place: use one scale value (s k)', l);
          st.place = { tx: m.tx, ty: m.ty, tz: m.tz, rx: m.rx, ry: m.ry, rz: m.rz, s: m.sx };
          continue;
        }
        if (key === 'copytransform') {
          if (next() !== '{') fail('copytransform: expected "{"', l);
          const m = Object.assign({}, MAP_DEFAULT, { sx: 1, sy: 1, sz: 1 });
          parseTransform(m, false);
          if (!(m.sx === m.sy && m.sy === m.sz)) fail('copytransform: use one scale value (s k)', l);
          st.copyMap = { tx: m.tx, ty: m.ty, tz: m.tz, rx: m.rx, ry: m.ry, rz: m.rz, s: m.sx };
          continue;
        }
        const def = SETS.find(s => s[0] === key);
        if (!def) fail(`unknown setting "set ${key}"`, l);
        const [, sk, kind] = def;
        if (kind === 'int') { const v = num(key); st[sk] = Math.round(v); }
        else if (kind === 'num') st[sk] = num(key);
        else if (kind === 'color') st[sk] = hex(key);
        else if (kind === 'bool') { const v = word(key, ['true', 'false', 'on', 'off']); st[sk] = v === 'true' || v === 'on'; }
        else st[sk] = word(key, WORDS[sk]);
      } else if (t === 'rule') {
        const name = next();
        if (!name || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) fail(`rule: "${name ?? ''}" is not a valid name (letters, digits, _)`, l);
        if (rules.some(r => r.name === name)) fail(`rule ${name} is defined twice`, l);
        const R = Object.assign({}, RULE_DEFAULT, { name, maps: [] });
        let fallbackName = null, fallbackLine = l;
        while (peek() !== '{') {
          if (peek() == null) fail(`rule ${name}: missing "{"`);
          const al = lineOf(), a = next().toLowerCase();
          if (a === 'pick') R.pick = word('pick', ['one', 'all']);
          else if (a === 'draw') R.draw = word('draw', ['leaf', 'always', 'never']);
          else if (a === 'prim') R.prim = word('prim', ['inherit', ...PRIM_IDS]);
          else if (a === 'material') R.material = word('material', MATS);
          else if (a === 'maxdepth' || a === 'md') R.maxDepth = Math.max(0, Math.round(num('maxdepth')));
          else if (a === '>') { fallbackName = next(); fallbackLine = al; }
          else if (a === 'color') { R.color = hex('color'); R.colorOn = true; }
          else if (a === 'swatch') { R.color = hex('swatch'); R.colorOn = false; }
          else if (a === 'shape') R.shapeScale = num('shape');
          else if (a === 'stretch') R.shapeStretch = num('stretch');
          else if (a === 'thin') R.thin = word('thin', ['y', 'yz', 'xz', 'xy', 'x', 'z', 'xyz']);
          else if (a === 'thick') R.thick = num('thick');
          else fail(`rule ${name}: unknown option "${a}" (pick draw prim material maxdepth > color swatch shape stretch thin thick)`, al);
        }
        next(); // '{'
        const entry = { name, line: l, R, fallbackName, fallbackLine, maps: [] };
        while (peek() !== '}') {
          if (peek() == null) fail(`rule ${name}: missing "}"`);
          const ml = lineOf();
          const m = Object.assign({}, MAP_DEFAULT, { sx: 1, sy: 1, sz: 1, lock: true, color: '#ffffff' });
          for (;;) {
            const k = peek();
            if (k === 'off') { next(); m.on = false; }
            else if (k === 'w') { next(); m.w = num('w'); }
            else if (k === 'p') { next(); m.p = num('p'); }
            else break;
          }
          if (next() !== '{') fail('map: expected "{ transform }" — e.g.  { x 1 s .5 } ' + name, ml);
          parseTransform(m, true);
          const target = next();
          if (target == null || target === '}' || target === '{') fail('map: missing the rule it calls after "}"', ml);
          for (;;) {
            const k = peek();
            if (k === 'prim') { next(); m.prim = word('prim', ['inherit', ...PRIM_IDS]); }
            else if (k === 'material') { next(); m.material = word('material', MATS); }
            else break;
          }
          entry.maps.push({ m, target, line: ml });
        }
        next(); // '}'
        rules.push(entry);
      } else fail(`unexpected "${t}" — lines start with name, set or rule`, l);
    }
    if (!rules.length) fail('no rules — add at least one, e.g.\nrule Main {\n  { x .5 s .5 } Main\n}', 1);
    const index = new Map(rules.map((r, i) => [r.name, i]));
    for (const r of rules) for (const mm of r.maps) if (!index.has(mm.target)) {
      const near = rules.map(x => x.name).find(n => n.toLowerCase() === mm.target.toLowerCase());
      fail(`rule "${mm.target}" does not exist${near ? ` — did you mean ${near}?` : ''}`, mm.line);
    }
    for (const r of rules) if (r.fallbackName != null && !index.has(r.fallbackName)) fail(`fallback rule "${r.fallbackName}" does not exist`, r.fallbackLine);
    if (st.mode === 'graph') {
      st.rules = rules.map(r => Object.assign(r.R, {
        fallback: r.fallbackName != null ? index.get(r.fallbackName) : -1,
        maps: r.maps.map(mm => Object.assign(mm.m, { target: index.get(mm.target) })),
      }));
      st.maps = prev && Array.isArray(prev.maps) ? JSON.parse(JSON.stringify(prev.maps)) : st.rules[0].maps.map(m => Object.assign({}, m, { target: 0 }));
    } else {
      if (rules.length > 1) fail(`${st.mode} mode uses one rule — "set mode graph" for several`, rules[1].line);
      const r = rules[0];
      for (const mm of r.maps) if (mm.target !== r.name) fail(`in ${st.mode} mode every map calls ${r.name}`, mm.line);
      st.maps = r.maps.map(mm => Object.assign(mm.m, { target: 0 }));
      st.rules = prev && prev.rules ? JSON.parse(JSON.stringify(prev.rules)) : [];
    }
    return { state: st, errors: [] };
  } catch (e) {
    if (e instanceof ParseError) return { state: null, errors: [{ line: e.line, msg: e.message }] };
    throw e;
  }
}

export const SYNTAX_HELP = `name "My structure"
set mode tree | graph | chaos     set depth 8     set seed 1
set draw leaves | all   (tree)    set pick all | one   (tree)
set maxobjects 200000   set minsize 0.01   set jitter 10 0.05
set copies 20   set copytransform { ry 18 }
set place { rx -90 s 2 }   (move / turn / scale the finished structure)
set greebles { style pipes density .6 size .25 relief .5 top 1 sides 1 bottom 0 glow .1 }   (detail on the shapes)
set hopper { levels 4 profile bowl rings 6 twist 2.5 corner .55 side .35 terrace .45 stack .3 filmbase 60 }   (a bismuth hopper crystal instead of the maps)
set prim box    set shapescale 1   set stretch 1   set platethick 0.01
set colormode hsv | map | depth | index   set base #e8e4da   set end #3a7bd5
set gradient "Name" 0 #000000  0.5 #ff8800  1 #ffffff   (Iris gradient for depth / index colouring)

rule Name [pick one] [draw leaf|always|never] [prim plate]
          [material glass] [maxdepth 8 > Other] [color #hex]
          [shape 1] [stretch 1] [thin yz] [thick 0.015] {
  [off] [w 1] [p 0.5] { x .5 rz 30 s .5 } Target [prim box] [material metal]
}

transform:  x y z  rx ry rz  s k  |  s kx ky kz  |  invert x y z r
            m a b c  d e f  g h i   (matrix row by row, replaces rx ry rz s; shear from the triangles)
colour:     hue 10   sat 1.1   b .95   color #hex   color random   blend #hex .02
            (set colorpool randomhue | randomrgb | greyscale | list:#f00,#0f0,#00f   for color random)
            mapcolor #hex      var twist .5   (bend)   var waves .4 ampx .5 freqx 6   (with parameters)
w = weight (pick one / chaos)   p = branch probability   off = disabled`;
