// Syntaxis — EisenScript importer (Structure Synth / BrowserSynth → graph IFS).
// MIT © 2026 Brad Stefanov (snicker02)
//
// Supported: rules (with w / weight, maxdepth / md, "> fallback"), ambiguous rules (several definitions =
// random choice by weight), transformation loops "N * { … }", nested loops, x y z rx ry rz s (1 or 3) fx fy fz m,
// hue/h sat b/brightness color blend, color random + set colorpool, alpha (→ glass), primitives with their own
// transforms (placed through small leaf rules), triangle[…] (an exactly flattened tetrahedron),
// set maxdepth/maxobjects/minsize/seed/background.
// Each EisenScript transform block is composed in order and decomposed into Syntaxis's
// { x y z rx ry rz s } form (exact for rotations, uniform scales and scales applied last).

import { MAP_DEFAULT, RULE_DEFAULT, STATE_DEFAULT } from './presets.js';
import { setMapLinear } from './math.js';

const PRIM_MAP = {
  box: 'box', sphere: 'sphere', cylinder: 'cylinder', cone: 'cone', torus: 'torus', grid: 'frame',
  tetra: 'tetra', tetrahedron: 'tetra', octa: 'octa', octahedron: 'octa', icosa: 'icosa', icosahedron: 'icosa',
  dot: 'sphere', point: 'sphere', line: 'cylinder', triangle: 'tetra',
};
// Structure Synth's triangle[x,y,z;x,y,z;x,y,z]: the tetrahedron primitive squashed (exactly, by an affine map) onto the
// triangle, its fourth corner a hair above the middle — flat, double-sided and lit in both renderers.
const TET = [[.5, .5, .5], [.5, -.5, -.5], [-.5, .5, -.5], [-.5, -.5, .5]];
function triAffine(P) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const e1 = sub(P[1], P[0]), e2 = sub(P[2], P[0]), n = crs(e1, e2), nl = Math.hypot(...n);
  if (!(nl > 1e-12)) return null;
  const size = Math.max(Math.hypot(...e1), Math.hypot(...e2)), k = 0.004 * size / nl;
  const P3 = [0, 1, 2].map(i => (P[0][i] + P[1][i] + P[2][i]) / 3 + n[i] * k);
  // L·(Vj − V0) = Pj − P0 for j = 1..3  →  L = Pd · Vd⁻¹
  const Vd = [1, 2, 3].map(j => sub(TET[j], TET[0])), Pd = [sub(P[1], P[0]), sub(P[2], P[0]), sub(P3, P[0])];
  const [a, b, c] = Vd, det = a[0] * (b[1] * c[2] - b[2] * c[1]) - b[0] * (a[1] * c[2] - a[2] * c[1]) + c[0] * (a[1] * b[2] - a[2] * b[1]);
  // inverse of the matrix whose columns are a, b, c (rows of the inverse = cross products / det)
  const r0 = crs(b, c).map(v => v / det), r1 = crs(c, a).map(v => v / det), r2 = crs(a, b).map(v => v / det);
  const L = new Array(9); // column-major: L[3*col + row]
  for (let col = 0; col < 3; col++) for (let row = 0; row < 3; row++) L[3 * col + row] = Pd[0][row] * r0[col] + Pd[1][row] * r1[col] + Pd[2][row] * r2[col];
  const t = [0, 1, 2].map(i => P[0][i] - (L[i] * TET[0][0] + L[3 + i] * TET[0][1] + L[6 + i] * TET[0][2]));
  return [...L, ...t];
}
const SKIP_PRIMS = new Set(['mesh', 'cmesh', 'template', 'cgrid', 'cbox']);
const BASIC_COLORS = { red: '#ff0000', green: '#008000', blue: '#0000ff', white: '#ffffff', black: '#000000', yellow: '#ffff00', cyan: '#00ffff', magenta: '#ff00ff', orange: '#ffa500', purple: '#800080', grey: '#808080', gray: '#808080' };

const isNum = t => t != null && /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t);

function tokenize(src) {
  src = src.replace(/\/\*[\s\S]*?\*\//g, ' ');
  const toks = [];
  src.split(/\r?\n/).forEach((line, li) => {
    line = line.replace(/\/\/.*$/, '');
    const re = /\{|\}|\*|>|\[[^\]]*\]|[^\s{}*>\[]+/g;
    let m; while ((m = re.exec(line))) toks.push({ t: m[0], line: li });
  });
  return toks;
}

// ---- affine helpers (12 numbers: cols a, b, c, translation)
const I = () => [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
function mul(A, B) {
  const o = new Array(12);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) o[3 * j + i] = A[i] * B[3 * j] + A[3 + i] * B[3 * j + 1] + A[6 + i] * B[3 * j + 2];
  for (let i = 0; i < 3; i++) o[9 + i] = A[i] * B[9] + A[3 + i] * B[10] + A[6 + i] * B[11] + A[9 + i];
  return o;
}
const D2R = Math.PI / 180;
const T = (x, y, z) => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
const S = (x, y, z) => [x, 0, 0, 0, y, 0, 0, 0, z, 0, 0, 0];
function Rot(axis, deg) {
  const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R);
  if (axis === 'x') return [1, 0, 0, 0, c, s, 0, -s, c, 0, 0, 0];
  if (axis === 'y') return [c, 0, -s, 0, 1, 0, s, 0, c, 0, 0, 0];
  return [c, s, 0, -s, c, 0, 0, 0, 1, 0, 0, 0];
}

// Decompose into T·Rx·Ry·Rz·S. Returns { tx…, rx…, sx…, exact }.
function decompose(M) {
  const a = [M[0], M[1], M[2]], b = [M[3], M[4], M[5]], c = [M[6], M[7], M[8]];
  let sx = Math.hypot(...a), sy = Math.hypot(...b), sz = Math.hypot(...c);
  const n = (v, l) => (l > 1e-12 ? v.map(x => x / l) : v);
  let A = n(a, sx), B = n(b, sy), C = n(c, sz);
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const exact = Math.abs(dot(A, B)) < 1e-4 && Math.abs(dot(A, C)) < 1e-4 && Math.abs(dot(B, C)) < 1e-4;
  const det = A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0]);
  if (det < 0) { sx = -sx; A = A.map(x => -x); }
  // R[i][j] = column j, component i
  const R = (i, j) => [A, B, C][j][i];
  const sb = Math.max(-1, Math.min(1, R(0, 2)));
  const by = Math.asin(sb);
  let ax, cz;
  if (Math.abs(Math.cos(by)) > 1e-6) { ax = Math.atan2(-R(1, 2), R(2, 2)); cz = Math.atan2(-R(0, 1), R(0, 0)); }
  else { cz = 0; ax = Math.atan2(R(2, 1), R(1, 1)); }
  const r = v => +(v / D2R).toFixed(4);
  const q = v => +v.toFixed(6);
  return { tx: q(M[9]), ty: q(M[10]), tz: q(M[11]), rx: r(ax), ry: r(by), rz: r(cz), sx: q(sx), sy: q(sy), sz: q(sz), exact };
}

// Structure Synth's preprocessor, before tokenizing: #define NAME value (a GUI hint after the value, like
// "(float:0-90)", is dropped; substitution is by whole word and may nest), random[a,b] → a number, and any other
// #-command is skipped. EisenScript is not case-sensitive (Rule = rule, R1 = r1), so everything is read lower-case.
function preprocess(src, notes, seed = 1) {
  src = String(src).replace(/^\uFEFF/, '');
  const defs = [], out = [];
  for (const line of src.split(/\r\n|\r|\n/)) {
    const t = line.trim();
    if (/^#(\s|$)/.test(t)) { out.push(''); continue; } // "# …" line comment
    if (/^#[a-z_]/i.test(t) && !/^#[0-9a-f]{3}([0-9a-f]{3})?\b/i.test(t)) {
      const m = /^#define\s+([A-Za-z_][\w.]*)\s+(.*?)\s*(\([a-z]+:[^)]*\))?\s*$/i.exec(t);
      if (m) defs.push([m[1], m[2]]);
      else notes.add(`preprocessor line skipped: ${t.slice(0, 40)}`);
      out.push('');
      continue;
    }
    out.push(line);
  }
  let text = out.join('\n');
  if (defs.length) {
    const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (let pass = 0; pass < 10; pass++) {
      let changed = false;
      for (const [k, v] of defs) {
        const re = new RegExp(`(^|[^\\w.#])${esc(k)}(?![\\w.])`, 'g');
        const nt = text.replace(re, (all, pre) => pre + v);
        if (nt !== text) { text = nt; changed = true; }
      }
      if (!changed) break;
    }
    notes.add(`#define: ${defs.map(d => d[0]).join(', ')}`);
  }
  if (/random\s*\[/i.test(text)) {
    let r = (seed | 0) || 1;
    const rnd = () => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r / 0x7fffffff; };
    text = text.replace(/random\s*\[\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\]/gi, (all, a, b) => String(+(+a + (b - a) * rnd()).toFixed(4)));
    notes.add('random[a,b] values were picked once, at import');
  }
  return text.toLowerCase();
}

export function importEisen(src, colorOf, seed = 1) {
  const notes = new Set();
  src = preprocess(src, notes, seed);
  const col = name => {
    if (!name) return '#ffffff';
    if (name === 'random') return 'random';
    if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(name)) return name.length === 4 ? '#' + name.slice(1).split('').map(c => c + c).join('') : name.toLowerCase();
    const r = colorOf ? colorOf(name) : BASIC_COLORS[name.toLowerCase()];
    if (!r) { notes.add(`unknown colour "${name}" → white`); return '#ffffff'; }
    return r;
  };
  const toks = tokenize(src);
  let p = 0;
  const peek = (k = 0) => (toks[p + k] ? toks[p + k].t : null);
  const next = () => (toks[p++] || {}).t;
  const sets = {}, rules = new Map(), top = [];
  let order = [];

  const parseTransform = () => { // after '{'
    const ops = [];
    while (p < toks.length && peek() !== '}') {
      const k = next().toLowerCase();
      const num = () => { const v = next(); if (!isNum(v)) { notes.add(`expected a number after "${k}"`); return 0; } return parseFloat(v); };
      switch (k) {
        case 'x': case 'y': case 'z': case 'rx': case 'ry': case 'rz': case 'hue': case 'h': case 'sat': case 'b': case 'brightness': case 'a': case 'alpha':
          ops.push([k, num()]); break;
        case 's': {
          const a = num();
          if (isNum(peek()) && isNum(peek(1))) ops.push(['s3', a, num(), num()]); else ops.push(['s3', a, a, a]);
          break;
        }
        case 'fx': case 'fy': case 'fz': ops.push([k]); break;
        case 'm': { const v = []; for (let i = 0; i < 9; i++) v.push(num()); ops.push(['m', v]); break; }
        case 'color': { const c = col(next()); ops.push(c === 'random' ? ['crand'] : ['color', c]); break; }
        case 'blend': { let c = col(next()); if (c === 'random') c = '#ffffff'; ops.push(['blend', c, num()]); break; }
        default: notes.add(`transform "${k}" is not supported (ignored)`);
      }
    }
    next(); // '}'
    return ops;
  };
  const parseAction = () => {
    const loops = [];
    for (;;) {
      if (isNum(peek()) && peek(1) === '*') { const n = parseInt(next(), 10); next(); if (next() !== '{') notes.add('expected "{" after "*"'); loops.push({ n, ops: parseTransform() }); }
      else if (peek() === '{') { next(); loops.push({ n: 1, ops: parseTransform() }); }
      else break;
    }
    const target = next();
    const args = peek() && peek().startsWith('[') ? next() : null; // triangle[…]
    return { loops, target, args };
  };
  const isPrim = t => t && (PRIM_MAP[t.toLowerCase()] || SKIP_PRIMS.has(t.toLowerCase()) || /^(box|sphere|grid|line|dot|point|cylinder|triangle|mesh)::/i.test(t));

  while (p < toks.length) {
    const t = peek();
    if (t === 'set') {
      const line = toks[p].line; next();
      const key = (next() || '').toLowerCase(), vals = [];
      while (p < toks.length && toks[p].line === line) vals.push(next());
      sets[key] = vals;
    } else if (t && t.startsWith('#define')) {
      const line = toks[p].line; while (p < toks.length && toks[p].line === line) next();
      notes.add('#define is not supported (ignored)');
    } else if (t === 'rule') {
      next();
      const name = next();
      const def = { w: 1, maxdepth: 0, fallback: null, body: [] };
      while (p < toks.length && peek() !== '{') {
        const k = next().toLowerCase();
        if (k === 'w' || k === 'weight') def.w = parseFloat(next()) || 1;
        else if (k === 'maxdepth' || k === 'md') { def.maxdepth = parseInt(next(), 10) || 0; if (peek() === '>') { next(); def.fallback = next(); } }
        else if (k === '>') def.fallback = next();
      }
      next(); // '{'
      while (p < toks.length && peek() !== '}') def.body.push(parseAction());
      next(); // '}'
      if (!rules.has(name)) { rules.set(name, []); order.push(name); }
      rules.get(name).push(def);
    } else if (t === '}') { next(); notes.add('stray "}"'); }
    else top.push(parseAction());
  }

  // ---- compose an action's loops into frames (+ accumulated colour ops)
  const framesOf = loops => {
    let frames = [{ M: I(), hue: 0, sat: 1, bri: 1, color: null, cb: 0, blendColor: null, rndc: false, alpha: 1 }];
    for (const L of loops) {
      const out = [];
      for (const f of frames) {
        let cur = Object.assign({}, f, { M: f.M.slice() });
        for (let i = 0; i < L.n; i++) {
          cur = Object.assign({}, cur, { M: cur.M.slice() });
          for (const op of L.ops) {
            const [k] = op;
            if (k === 'x') cur.M = mul(cur.M, T(op[1], 0, 0)); else if (k === 'y') cur.M = mul(cur.M, T(0, op[1], 0)); else if (k === 'z') cur.M = mul(cur.M, T(0, 0, op[1]));
            else if (k === 'rx') cur.M = mul(cur.M, Rot('x', op[1])); else if (k === 'ry') cur.M = mul(cur.M, Rot('y', op[1])); else if (k === 'rz') cur.M = mul(cur.M, Rot('z', op[1]));
            else if (k === 's3') cur.M = mul(cur.M, S(op[1], op[2], op[3]));
            else if (k === 'fx') cur.M = mul(cur.M, S(-1, 1, 1)); else if (k === 'fy') cur.M = mul(cur.M, S(1, -1, 1)); else if (k === 'fz') cur.M = mul(cur.M, S(1, 1, -1));
            else if (k === 'm') { const v = op[1]; cur.M = mul(cur.M, [v[0], v[3], v[6], v[1], v[4], v[7], v[2], v[5], v[8], 0, 0, 0]); }
            else if (k === 'hue' || k === 'h') cur.hue += op[1];
            else if (k === 'sat') cur.sat *= op[1];
            else if (k === 'b' || k === 'brightness') cur.bri *= op[1];
            else if (k === 'color') { cur.color = op[1]; cur.rndc = false; cur.hue = 0; cur.sat = 1; cur.bri = 1; }
            else if (k === 'crand') { cur.rndc = true; cur.color = null; cur.hue = 0; cur.sat = 1; cur.bri = 1; }
            else if (k === 'blend') { cur.blendColor = op[1]; cur.cb = Math.min(1, cur.cb + op[2]); }
            else if (k === 'a' || k === 'alpha') cur.alpha *= op[1];
          }
          if (L.n > 1 || loops.length > 1) out.push(cur); else out.push(cur);
        }
      }
      frames = out;
    }
    return frames;
  };
  let usedRandom = false;
  const toMap = (fr, target, w = 1, quiet = false) => {
    const d = decompose(fr.M);
    const m = Object.assign({}, MAP_DEFAULT, d, { lock: d.sx === d.sy && d.sy === d.sz, target, w, hue: fr.hue, sat: fr.sat, bri: fr.bri });
    delete m.exact;
    if (fr.alpha < 0.999) { m.material = 'glass'; notes.add('alpha (transparency) became the Glass material'); }
    // shear (a non-uniform scale before a rotation, or an "m" matrix) is kept exactly as the map's own matrix
    if (!d.exact) { setMapLinear(m, fr.M.slice(0, 9)); if (!quiet) notes.add('a sheared transform was kept as a matrix (m)'); }
    if (fr.rndc) { m.rndc = true; usedRandom = true; }
    else if (fr.color) { m.color = fr.color; m.setc = true; if (fr.blendColor) notes.add('a block with both color and blend keeps the color'); }
    else if (fr.blendColor) { m.color = fr.blendColor; m.cb = fr.cb; }
    return m;
  };
  const primOf = a => {
    const id = a.target.toLowerCase().split('::')[0];
    if (id === 'triangle') { notes.add('a triangle inside a random-choice rule was skipped'); return null; }
    if (SKIP_PRIMS.has(id)) { notes.add(`primitive "${id}" is not supported (skipped)`); return null; }
    if (id === 'dot' || id === 'point') notes.add('dot/point became a small sphere');
    if (id === 'line') notes.add('line became a thin cylinder');
    let shapeScale = id === 'dot' || id === 'point' ? .1 : 1, shapeStretch = 1;
    if (a.loops.length) {
      const fr = framesOf(a.loops);
      if (fr.length > 1) notes.add('repeated primitives inside a rule keep only the first');
      const d = decompose(fr[0].M);
      if (Math.abs(d.tx) + Math.abs(d.ty) + Math.abs(d.tz) + Math.abs(d.rx) + Math.abs(d.ry) + Math.abs(d.rz) > 1e-6) notes.add('primitive offsets/rotations inside a rule are ignored (scale kept)');
      if (fr[0].color || fr[0].hue || fr[0].blendColor) notes.add('primitive-only colour changes are ignored');
      shapeScale *= (Math.abs(d.sx) + Math.abs(d.sz)) / 2; shapeStretch = Math.abs(d.sy) / Math.max(1e-9, (Math.abs(d.sx) + Math.abs(d.sz)) / 2);
    }
    if (id === 'line') { shapeScale *= .08; shapeStretch = 12; }
    return { prim: PRIM_MAP[id], shapeScale: +shapeScale.toFixed(5), shapeStretch: +shapeStretch.toFixed(5) };
  };

  // ---- start statement
  const startActs = top.filter(a => !isPrim(a.target));
  if (top.some(a => isPrim(a.target))) notes.add('top-level primitives are ignored');
  if (startActs.length > 1) notes.add(`${startActs.length} top-level statements — only the first starts the structure`);
  const start = startActs[0];
  if (!start) throw new Error('No top-level rule call found (e.g. "R1" or "20 * { } R1").');
  if (!rules.has(start.target)) throw new Error(`Rule "${start.target}" is not defined.`);

  let base = '#ff0000', copies = 1, copyMap = { tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, s: 1 };
  let placeM = I(), seenLoop = false;
  for (const L of start.loops) {
    const fr = framesOf([{ n: 1, ops: L.ops }])[0];
    if (fr.color) base = fr.color;
    if (L.n > 1) {
      copies = Math.min(1000, L.n);
      const d = decompose(fr.M);
      copyMap = { tx: d.tx, ty: d.ty, tz: d.tz, rx: d.rx, ry: d.ry, rz: d.rz, s: +((Math.abs(d.sx) + Math.abs(d.sy) + Math.abs(d.sz)) / 3).toFixed(6) };
      if (Math.abs(Math.abs(d.sx) - Math.abs(d.sy)) > 1e-6 || Math.abs(Math.abs(d.sy) - Math.abs(d.sz)) > 1e-6) notes.add('non-uniform scale in the start loop was averaged');
      seenLoop = true;
    } else {
      const d = decompose(fr.M);
      const moves = Math.abs(d.tx) + Math.abs(d.ty) + Math.abs(d.tz) + Math.abs(d.rx) + Math.abs(d.ry) + Math.abs(d.rz) + Math.abs(d.sx - 1) + Math.abs(d.sy - 1) + Math.abs(d.sz - 1) > 1e-6;
      if (moves && !seenLoop) placeM = mul(placeM, fr.M); // outermost: becomes the whole-structure placement
      else if (moves) notes.add('a start transform after the "N *" loop is ignored');
    }
  }
  let place = { tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, s: 1 };
  { const d = decompose(placeM);
    if (d.exact && Math.abs(d.sx - d.sy) < 1e-6 && Math.abs(d.sy - d.sz) < 1e-6 && d.sx > 0) {
      const r = v => +(+v).toFixed(6);
      place = { tx: r(d.tx), ty: r(d.ty), tz: r(d.tz), rx: r(d.rx), ry: r(d.ry), rz: r(d.rz), s: r(d.sx) };
    } else notes.add('the start transform has non-uniform scale or shear and is ignored'); }
  if (start.loops.filter(L => L.n > 1).length > 1) notes.add('only one "N *" loop in the start statement is used');

  // ---- rules → Syntaxis rules
  order = [start.target, ...order.filter(n => n !== start.target)];
  const out = []; const index = new Map();
  const idx = name => index.get(name);
  order.forEach(name => index.set(name, -1));
  const isSimpleDef = def => {
    const prims = def.body.filter(a => isPrim(a.target)), calls = def.body.filter(a => !isPrim(a.target));
    return prims.length <= 1 && calls.length <= 1 && calls.every(a => a.loops.every(L => L.n === 1));
  };
  // allocate indices first (hop rules get extra slots)
  const plan = [];
  for (const name of order) {
    const defs = rules.get(name);
    if (defs.length === 1) plan.push({ name, kind: 'single', defs });
    else {
      const prims = defs.map(d => d.body.filter(a => isPrim(a.target)).map(a => a.target.toLowerCase()).join('|'));
      const simple = defs.every(isSimpleDef) && prims.every(x => x === prims[0]);
      plan.push({ name, kind: simple ? 'choice' : 'hop', defs });
    }
  }
  let n = 0;
  for (const P of plan) { index.set(P.name, n++); if (P.kind === 'hop') { P.alt = []; P.defs.forEach(() => P.alt.push(n++)); } }
  const missing = new Set();
  const tgt = name => { if (!index.has(name)) { missing.add(name); return -1; } return idx(name); };
  const fallbackOf = def => (def.fallback != null ? (index.has(def.fallback) ? idx(def.fallback) : (missing.add(def.fallback), -1)) : -1);

  // A primitive with only a scale (and no colour change) is drawn by its rule itself; anything else — offsets,
  // rotations, loops, colours, triangles, a second primitive — is drawn through a small leaf rule reached by a map.
  const plainPrim = a => {
    const id = a.target.toLowerCase().split('::')[0];
    if (id === 'triangle' || SKIP_PRIMS.has(id)) return false;
    if (!a.loops.length) return true;
    const fr = framesOf(a.loops);
    if (fr.length > 1 || fr[0].color || fr[0].rndc || fr[0].hue || fr[0].blendColor || fr[0].alpha < 0.999 || fr[0].sat !== 1 || fr[0].bri !== 1) return false;
    const d = decompose(fr[0].M);
    return d.exact && Math.abs(d.tx) + Math.abs(d.ty) + Math.abs(d.tz) + Math.abs(d.rx) + Math.abs(d.ry) + Math.abs(d.rz) < 1e-6;
  };
  const leafCache = new Map();
  const leafRule = id => { // one shared leaf rule per primitive kind
    if (leafCache.has(id)) return leafCache.get(id);
    const k = n++;
    let shapeScale = id === 'dot' || id === 'point' ? .1 : 1, shapeStretch = 1;
    if (id === 'line') { shapeScale = .08; shapeStretch = 12; }
    out[k] = Object.assign({}, RULE_DEFAULT, { name: 'draw_' + id, maps: [], draw: 'always', prim: PRIM_MAP[id], shapeScale, shapeStretch, pick: 'all' });
    leafCache.set(id, k); usedLeaves = true;
    return k;
  };
  const primMaps = a => {
    const id = a.target.toLowerCase().split('::')[0];
    if (SKIP_PRIMS.has(id)) { notes.add(`primitive "${id}" is not supported (skipped)`); return []; }
    let pre = null;
    if (id === 'triangle') {
      const P = (a.args || '').replace(/^\[|\]$/g, '').split(';').map(v => v.split(',').map(Number));
      if (P.length !== 3 || P.some(v => v.length !== 3 || v.some(x => !isFinite(x)))) { notes.add('a triangle without three x,y,z corners was skipped'); return []; }
      pre = triAffine(P); if (!pre) { notes.add('a zero-area triangle was skipped'); return []; }
      notes.add('triangles became flattened tetrahedra');
    }
    if (id === 'dot' || id === 'point') notes.add('dot/point became a small sphere');
    if (id === 'line') notes.add('line became a thin cylinder');
    const t = leafRule(id);
    return framesOf(a.loops).map(fr => toMap(pre ? Object.assign({}, fr, { M: mul(fr.M, pre) }) : fr, t, 1, !!pre));
  };
  let usedLeaves = false;
  const bodyRule = (name, def) => {
    const prims = def.body.filter(a => isPrim(a.target)), calls = def.body.filter(a => !isPrim(a.target));
    const own = prims.length && plainPrim(prims[0]) ? prims[0] : null;
    const pr = own ? primOf(own) : null;
    const maps = [];
    for (const a of prims) if (a !== own) maps.push(...primMaps(a));
    for (const a of calls) {
      const t = tgt(a.target); if (t < 0) continue;
      for (const fr of framesOf(a.loops)) maps.push(toMap(fr, t));
    }
    return Object.assign({}, RULE_DEFAULT, {
      name, maps, draw: pr ? 'always' : 'never', prim: pr ? pr.prim : 'inherit',
      shapeScale: pr ? pr.shapeScale : 1, shapeStretch: pr ? pr.shapeStretch : 1,
      maxDepth: def.maxdepth || 0, fallback: fallbackOf(def), pick: 'all',
    });
  };

  for (const P of plan) {
    if (P.kind === 'single') { out[idx(P.name)] = bodyRule(P.name, P.defs[0]); continue; }
    if (P.kind === 'choice') {
      const d0 = P.defs[0];
      if (P.defs.some(d => d.maxdepth !== d0.maxdepth || d.fallback !== d0.fallback)) notes.add(`alternatives of ${P.name} have different maxdepths — the first one is used`);
      const pr0 = P.defs.map(d => d.body.find(a => isPrim(a.target))).find(Boolean);
      const pr = pr0 ? primOf(pr0) : null;
      const maps = [];
      for (const d of P.defs) {
        const call = d.body.find(a => !isPrim(a.target));
        if (call) { const t = tgt(call.target); if (t >= 0) maps.push(toMap(framesOf(call.loops)[0], t, d.w)); }
        else maps.push(Object.assign({}, MAP_DEFAULT, { s: 1, sx: 1, sy: 1, sz: 1, w: d.w, p: 0, target: idx(P.name) })); // a "stop" alternative
      }
      out[idx(P.name)] = Object.assign({}, RULE_DEFAULT, {
        name: P.name, maps, pick: 'one', draw: pr ? 'always' : 'never', prim: pr ? pr.prim : 'inherit',
        shapeScale: pr ? pr.shapeScale : 1, shapeStretch: pr ? pr.shapeStretch : 1,
        maxDepth: d0.maxdepth || 0, fallback: fallbackOf(d0),
      });
      continue;
    }
    // hop: a chooser rule that jumps (identity) into one of its alternatives
    notes.add(`rule ${P.name} has complex alternatives — imported through an extra chooser level (depth counts differ slightly)`);
    out[idx(P.name)] = Object.assign({}, RULE_DEFAULT, {
      name: P.name, pick: 'one', draw: 'never',
      maps: P.defs.map((d, k) => Object.assign({}, MAP_DEFAULT, { sx: 1, sy: 1, sz: 1, lock: true, w: d.w, target: P.alt[k] })),
    });
    P.defs.forEach((d, k) => { out[P.alt[k]] = bodyRule(`${P.name}_${k + 1}`, d); });
  }
  if (missing.size) notes.add(`undefined rule(s) skipped: ${[...missing].join(', ')}`);

  function poolOf() {
    const v = sets.colorpool && sets.colorpool[0] ? String(sets.colorpool[0]).toLowerCase() : 'randomhue';
    if (v === 'randomhue' || v === 'randomrgb') return v;
    if (v === 'greyscale' || v === 'grayscale') return 'greyscale';
    if (v.startsWith('list:')) {
      const L = v.slice(5).split(',').map(x => col(x.trim())).filter(x => x !== 'random');
      return L.length ? 'list:' + L.join(',') : 'randomhue';
    }
    if (v.startsWith('image:')) notes.add('colorpool image: is not supported — using random hues');
    return 'randomhue';
  }
  const num = (k, d) => (sets[k] && isNum(sets[k][0]) ? parseFloat(sets[k][0]) : d);
  const anyHop = plan.some(P => P.kind === 'hop');
  const md = Math.min(1000, Math.max(1, Math.round(num('maxdepth', 1000))));
  if (!sets.maxdepth) notes.add('no maxdepth set — using Structure Synth’s default of 1000');
  const state = Object.assign(JSON.parse(JSON.stringify(STATE_DEFAULT)), {
    name: 'Imported', mode: 'graph', depth: Math.min(1001, (anyHop ? Math.min(1000, md * 2) : md) + (usedLeaves ? 1 : 0)),
    maxObjects: Math.max(1000, Math.min(1000000, Math.round(num('maxobjects', 200000)))),
    minSize: num('minsize', 0.2), seed: Math.max(1, Math.round(num('seed', 1))) || 1,
    colorMode: 'hsv', base, prim: 'box', primScale: 1, primAspect: 1, detail: 12,
    copies, copyMap, place, rules: out, pool: poolOf(), maps: (out[0] ? out[0].maps : []).map(m => Object.assign({}, m, { target: 0 })),
  });
  if (!sets.minsize) notes.add('no minsize set — using Structure Synth’s default of 0.2');
  const bg = sets.background && sets.background[0] ? col(sets.background[0]) : null;
  const ignored = Object.keys(sets).filter(k => !['maxdepth', 'maxobjects', 'minsize', 'seed', 'background', 'maxsize', 'colorpool'].includes(k));
  if (ignored.length) notes.add(`set ${ignored.join(', ')} ignored`);
  return { state, background: bg, notes: [...notes] };
}
