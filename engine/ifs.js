// Syntaxis — IFS structure generator. MIT © 2026 Brad Stefanov (snicker02)
//
// Modes:
//  • tree  — one rule calling itself through its maps (Structure Synth style).
//  • graph — graph-directed IFS: several rules; every map calls a target rule. Rules can have a
//            max depth with a fallback rule (EisenScript "rule A maxdepth N > B"), their own primitive,
//            draw mode and entry colour.
//  • chaos — random iteration (attractor), optional flame-style variations.
// A rule either applies ALL its maps (branching IFS) or picks ONE map by weight per visit
// (a Structure Synth ambiguous rule → random-walk chains: tentacles, vines, corkscrews).
// Maps are affine ({x y z rx ry rz s}) or sphere inversions. With any inversion present the maps are
// composed in world order (Möbius / Kleinian style) and an inversion is never applied twice in a row.
// Max depth counts how many times a rule is active along the path (EisenScript stack semantics).
//
// Output: one Float32Array per primitive type, 16 floats per instance:
//   [col0.xyz, r,  col1.xyz, g,  col2.xyz, b,  translation.xyz, level]

import { addDetail } from './gizmo.js';
import { affIdentity, affMul, affFromMap, affFromParams, affSize, hexToRgb, rgbToHsv, hsvToRgb, mulberry32, placeAff } from './math.js';
import { PRIMS, PRIM_INDEX, PLATE_T } from './meshes.js';
import { compileVar } from './variations.js';
import { growHoppers, hopperBoxes, filmColour, HOP_DEFAULT } from './hopper.js';
import { isoPaths, isoBars, ISO_DEFAULT } from './iso.js';

// Material codes stored in each instance's last slot (0 = default: shape table / global finish).
export const MATERIALS = [['inherit', 'Default'], ['matte', 'Matte'], ['glossy', 'Glossy'], ['metal', 'Metal'], ['mirror', 'Mirror'], ['glass', 'Glass'], ['glow', 'Glow (emissive)']];
export const MAT_CODE = { inherit: 0, matte: 1, glossy: 2, metal: 3, mirror: 4, glass: 5, glow: 6 };

export { VARIATIONS, VARS, VAR_BY_ID, VAR_GROUPS, VAR_MENU, varParams } from './variations.js';
import { makeFlameIterator, setAffOf } from './campfire.js';
setAffOf(affFromMap);
export const usesVariations = st => (st.mode === 'chaos' ? st.maps : rulesFor(st).flatMap(r => r.maps)).some(m => m.on && compileVar(m, st.mode !== 'chaos'));

class Bucket {
  constructor() { this.a = new Float32Array(16 * 1024); this.n = 0; }
  push(M, r, g, b, mat) {
    if ((this.n + 1) * 16 > this.a.length) { const na = new Float32Array(this.a.length * 2); na.set(this.a); this.a = na; }
    const o = this.n * 16, a = this.a;
    a[o] = M[0]; a[o + 1] = M[1]; a[o + 2] = M[2]; a[o + 3] = r;
    a[o + 4] = M[3]; a[o + 5] = M[4]; a[o + 6] = M[5]; a[o + 7] = g;
    a[o + 8] = M[6]; a[o + 9] = M[7]; a[o + 10] = M[8]; a[o + 11] = b;
    a[o + 12] = M[9]; a[o + 13] = M[10]; a[o + 14] = M[11]; a[o + 15] = mat;
    this.n++;
  }
  out() { return this.a.subarray(0, this.n * 16); }
}

const hsvOf = hex => rgbToHsv(...hexToRgb(hex || '#ffffff'));

// The rule set the generator runs. Tree mode is a single self-calling rule.
export function rulesFor(st) {
  if (st.mode === 'graph' && st.rules && st.rules.length) return st.rules;
  return [{
    name: 'R1', maps: (st.maps || []).map(m => Object.assign({}, m, { target: 0 })),
    draw: st.draw === 'all' ? 'always' : 'leaf', prim: 'inherit', maxDepth: 0, fallback: -1,
    colorOn: false, color: '#ffffff', shapeScale: 1, shapeStretch: 1, pick: st.pick || 'all',
  }];
}
export function usesInversion(st) {
  const maps = st.mode === 'chaos' ? st.maps : rulesFor(st).flatMap(r => r.maps);
  return maps.some(m => m.on && m.kind === 'invert');
}

// Start frames: copies i = 1..N get C^i (EisenScript "N * { T } R"); one copy = identity.
export function startFrames(st) {
  const copies = Math.max(1, Math.min(1000, (st.copies | 0) || 1));
  const cm = st.copyMap || {};
  const sc = cm.s ?? 1;
  const C = affFromParams(+cm.tx || 0, +cm.ty || 0, +cm.tz || 0, +cm.rx || 0, +cm.ry || 0, +cm.rz || 0, sc, sc, sc);
  const out = [];
  const F = affIdentity(new Float64Array(12)), F2 = new Float64Array(12);
  if (copies === 1) return [F];
  for (let i = 0; i < copies; i++) { affMul(F, C, F2); F.set(F2); out.push(F.slice()); }
  return out;
}

// Move / turn / scale every instance (16 floats: columns a b c at 0, 4, 8; translation at 12) by the placement P.
function placeGroups(groups, P) {
  if (!P) return;
  for (const g of groups) for (let i = 0; i < g.length; i += 16) {
    for (const o of [0, 4, 8]) {
      const x = g[i + o], y = g[i + o + 1], z = g[i + o + 2];
      g[i + o] = P[0] * x + P[3] * y + P[6] * z; g[i + o + 1] = P[1] * x + P[4] * y + P[7] * z; g[i + o + 2] = P[2] * x + P[5] * y + P[8] * z;
    }
    const x = g[i + 12], y = g[i + 13], z = g[i + 14];
    g[i + 12] = P[0] * x + P[3] * y + P[6] * z + P[9]; g[i + 13] = P[1] * x + P[4] * y + P[7] * z + P[10]; g[i + 14] = P[2] * x + P[5] * y + P[8] * z + P[11];
  }
}
export function generate(st) {
  const t0 = performance.now();
  const buckets = PRIMS.map(() => new Bucket());
  const res = { groups: null, count: 0, levels: 0, truncated: false, ms: 0, bounds: null, note: '' };
  if (st.iso && st.iso.on) isoSculpture(st, buckets, res); // an isometric lattice sculpture replaces the maps
  else if (st.hop && st.hop.on) hopper(st, buckets, res); // a hopper crystal replaces the maps
  else if (st.mode === 'chaos') {
    if (!st.maps.some(m => m.on)) res.note = 'No maps enabled'; else chaos(st, buckets, res);
  } else tree(st, buckets, res);
  res.groups = buckets.map(b => b.out());
  if (st.mode !== 'chaos') placeGroups(res.groups, placeAff(st.place)); // the chaos game places its points as it goes
  if (st.giz && st.giz.on && !(st.mode === 'chaos' && st.chaosRender === 'flame')) { // detail parts on the boxes' faces
    let G = st.giz;
    if (res.isoW) { // an isometric sculpture: detail stays off the corners, and (Fit to bars) is sized from the bar width
      const s = Math.abs(+(st.place || {}).s || 1);
      G = Object.assign({}, G, { endInset: res.isoInset * s, unitAbs: G.barFit ? res.isoW * s : 0 });
    }
    const d = addDetail(res.groups, buckets, G, st.mode === 'chaos' ? robustBounds(res.groups) : computeBounds(res.groups));
    res.detail = d.parts; res.detailFull = d.full;
    res.groups = buckets.map(b => b.out());
  }
  res.count = buckets.reduce((s, b) => s + b.n, 0);
  res.bounds = st.mode === 'chaos' ? robustBounds(res.groups) : computeBounds(res.groups);
  if (res.isoFrame) res.bounds.frame = res.isoFrame; // Fit frames what the isometric view shows, not the 3D box
  res.ms = performance.now() - t0;
  return res;
}

// Isometric lattice sculpture (engine/iso.js): one bar per straight run, scaled so the piece spans about 2 units.
// Profile: square tube (Box / Rounded / Bevelled box from the Shape section), flat bar (depth ≠ width, the wide face
// turned the same way round the diagonal on every axis) or round rod (cylinders, balls at the joints when solid).
// Corners: solid (bars lengthened by the width so corners close up), notched (bars end at the lattice point), open
// (bars stop half a width short).
function isoSculpture(st, buckets, res) {
  const p = Object.assign({}, ISO_DEFAULT, st.iso);
  const bars = isoBars(isoPaths(p));
  if (!bars.length) { res.note = 'Nothing to draw'; return; }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const b of bars) for (const q of [b.a, b.b]) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q[i]); hi[i] = Math.max(hi[i], q[i]); }
  const ext = Math.max(1, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), u = 2 / ext, c = lo.map((v, i) => (v + hi[i]) / 2);
  // bar width: a fraction of the smallest lattice step used (fractal curves get thinner as they get finer)
  let minRun = Infinity; for (const b of bars) minRun = Math.min(minRun, Math.abs(b.b[0] - b.a[0]) + Math.abs(b.b[1] - b.a[1]) + Math.abs(b.b[2] - b.a[2]));
  const unit = p.pattern === 'fractal' ? Math.max(1, minRun) : 1, w = Math.max(0.02, Math.min(0.95, +p.bar || 0.3)) * unit * u;
  const round = p.profile === 'round', flat = p.profile === 'flat';
  const wd = flat ? w * Math.max(0.1, Math.min(4, +p.depth || 1)) : w; // flat bar: the second side
  const ends = p.corners === 'notch' ? 0 : p.corners === 'open' ? -w : w; // added to each bar's length
  const prim = round ? PRIM_INDEX.cylinder : PRIM_INDEX[['box', 'rbox', 'cbox'].includes(st.prim) ? st.prim : 'box'], B = buckets[prim];
  const mat = Math.max(0, MATERIALS.findIndex(m => m[0] === p.material));
  const lut = p.colour === 'single' ? null : gradLut(st), base = hexToRgb(st.base || '#cfd3d8'), tmp = [0, 0, 0];
  let dlo = Infinity, dhi = -Infinity;
  if (p.colour === 'depth') for (const b of bars) { const d = (b.a[0] + b.a[1] + b.a[2] + b.b[0] + b.b[1] + b.b[2]) / 2; dlo = Math.min(dlo, d); dhi = Math.max(dhi, d); }
  const colourOf = b => p.colour === 'axis' ? lutAt(lut, b.axis / 2, tmp).slice()
    : p.colour === 'path' ? lutAt(lut, b.t, tmp).slice() : p.colour === 'piece' ? lutAt(lut, b.piece, tmp).slice()
    : p.colour === 'depth' ? lutAt(lut, ((b.a[0] + b.a[1] + b.a[2] + b.b[0] + b.b[1] + b.b[2]) / 2 - dlo) / Math.max(1e-9, dhi - dlo), tmp).slice() : base;
  const M = new Float64Array(12), cap = Math.max(1000, st.maxObjects || 200000);
  const joints = round && p.corners === 'solid' ? new Map() : null;
  const fake = !round && !flat && p.corners === 'solid'; // impossible closures need square bars and solid corners
  const IC = buckets[PRIM_INDEX.isocorner];
  let n = 0;
  for (const b of bars) {
    if (n >= cap) { res.truncated = true; break; }
    const col = colourOf(b), ax = b.axis, j1 = (ax + 1) % 3, j2 = (ax + 2) % 3;
    // each end: ends/2 beyond the lattice point
    const a0 = Math.min(b.a[ax], b.b[ax]) * u - ends / 2, a1 = Math.max(b.a[ax], b.b[ax]) * u + ends / 2;
    const len = Math.max(w * 0.05, a1 - a0), mid = (a0 + a1) / 2;
    M.fill(0);
    if (round) { // cylinder: its axis is local Y
      M[j1] = w; M[3 + ax] = len; M[6 + j2] = w;
    } else {
      M[ax * 3 + ax] = len; M[j1 * 3 + j1] = w; M[j2 * 3 + j2] = wd;
    }
    for (let i = 0; i < 3; i++) M[9 + i] = i === ax ? mid - c[i] * u : ((b.a[i] + b.b[i]) / 2 - c[i]) * u;
    B.push(M, col[0], col[1], col[2], mat); n++;
    if (b.joint && fake) { // impossible closure: a stub of the far bar on the near corner's +k face
      // the cube one width along +k, cut to where its k coordinate is the smallest: the corner piece (where local y is
      // the largest) turned by y → −k, x → −(k+1), z → −(k+2) — a proper rotation, so the mesh keeps its winding
      const k = b.joint.drop, q = b.joint.q;
      M.fill(0); M[(k + 1) % 3] = -w; M[3 + k] = -w; M[6 + (k + 2) % 3] = -w;
      for (let i = 0; i < 3; i++) M[9 + i] = (q[i] - c[i]) * u + (i === k ? w : 0);
      IC.push(M, col[0], col[1], col[2], mat); n++;
    }
    if (joints) for (const q of [b.a, b.b]) { const k = q.join(','); if (!joints.has(k)) joints.set(k, { q, col }); }
  }
  if (joints) { // balls at the joints so round rods turn their corners smoothly
    const S = buckets[PRIM_INDEX.sphere];
    for (const { q, col } of joints.values()) {
      if (n >= cap) { res.truncated = true; break; }
      M.fill(0); M[0] = M[4] = M[8] = w;
      for (let i = 0; i < 3; i++) M[9 + i] = (q[i] - c[i]) * u;
      S.push(M, col[0], col[1], col[2], mat); n++;
    }
  }
  // the isometric view's framing: the middle and half-size of the bars' outline on screen (looking down (1,1,1))
  const e1 = [Math.SQRT1_2, 0, -Math.SQRT1_2], e2 = [-1 / Math.sqrt(6), 2 / Math.sqrt(6), -1 / Math.sqrt(6)], e3 = [1, 1, 1].map(v => v / Math.sqrt(3));
  const pl = [Infinity, Infinity, Infinity], ph = [-Infinity, -Infinity, -Infinity];
  for (const b of bars) for (const q of [b.a, b.b]) {
    const P = q.map((v, i) => (v - c[i]) * u);
    [e1, e2, e3].forEach((e, k) => { const d = P[0] * e[0] + P[1] * e[1] + P[2] * e[2]; pl[k] = Math.min(pl[k], d); ph[k] = Math.max(ph[k], d); });
  }
  const m = pl.map((v, k) => (v + ph[k]) / 2);
  res.isoFrame = { center: [0, 1, 2].map(i => e1[i] * m[0] + e2[i] * m[1] + e3[i] * m[2]), radius: Math.max(ph[0] - pl[0], ph[1] - pl[1]) / 2 + w };
  res.isoW = round ? 0 : w; res.isoInset = p.corners === 'solid' ? w : p.corners === 'notch' ? w / 2 : 0; // for greebles
  res.levels = 1;
  res.info = `${bars.length} bars`;
}

// Hopper crystal (engine/hopper.js): boxes of every ring of every hopper, coloured by oxide film, level or base.
const HOP_PRIMS = new Set(['box', 'rbox', 'cbox']);
function hopper(st, buckets, res) {
  const p = Object.assign({}, HOP_DEFAULT, st.hop);
  const G = growHoppers(p, Math.max(1000, st.maxObjects || 200000));
  const prim = PRIM_INDEX[HOP_PRIMS.has(st.prim) ? st.prim : 'box'], B = buckets[prim];
  const mat = Math.max(0, MATERIALS.findIndex(m => m[0] === p.material));
  const lut = p.colour === 'level' ? gradLut(st) : null, base = hexToRgb(st.base || '#ffffff'), tmp = [0, 0, 0];
  const L = Math.max(1, (p.levels | 0) - 1);
  const colourOf = (h, k) => p.colour === 'film' ? filmColour(h.film + k * (+p.filmRing || 0))
    : p.colour === 'level' ? lutAt(lut, h.level / L, tmp).slice() : base;
  const sz = +st.primScale || 1;
  hopperBoxes(G, (M, r, g, b) => {
    if (sz !== 1) for (let i = 0; i < 9; i++) M[i] *= sz;
    B.push(M, r, g, b, mat);
  }, colourOf);
  res.levels = G.hoppers.reduce((m, h) => Math.max(m, h.level + 1), 0);
  res.truncated = G.truncated;
  res.info = `${G.hoppers.length} hopper crystals`;
}

// Image of the frame's sphere (centre M.t, radius ½·size) under inversion in sphere (c, R).
// Exact for spheres; other primitives get the conformal orientation at the centre.
export function invertFrame(M, cx, cy, cz, R, out) {
  const rho = 0.5 * affSize(M);
  const vx = M[9] - cx, vy = M[10] - cy, vz = M[11] - cz;
  const d2 = vx * vx + vy * vy + vz * vz, den = d2 - rho * rho;
  if (!(den > 1e-12)) return false; // the sphere contains the inversion centre → inside-out image
  const k = R * R / den, d = Math.sqrt(d2);
  let nx = 1, ny = 0, nz = 0; if (d > 1e-12) { nx = vx / d; ny = vy / d; nz = vz / d; }
  for (let j = 0; j < 3; j++) {
    const a = M[3 * j], b = M[3 * j + 1], c = M[3 * j + 2], dot = 2 * (a * nx + b * ny + c * nz);
    out[3 * j] = k * (a - dot * nx); out[3 * j + 1] = k * (b - dot * ny); out[3 * j + 2] = k * (c - dot * nz);
  }
  out[9] = cx + k * vx; out[10] = cy + k * vy; out[11] = cz + k * vz;
  return true;
}

// ---------------------------------------------------------------- gradients
// st.grad = { name, stops: [[t, '#rrggbb'], …] } (an Iris gradient as its fewest stops, linear in sRGB) or null.
// gradLut(st, fallback): 256 RGB triples 0..1 — the Iris gradient, or start→end in RGB when fallback and none is set.
export function gradLut(st, fallback = true) {
  let stops = st.grad && Array.isArray(st.grad.stops) && st.grad.stops.length ? st.grad.stops : null;
  if (!stops) { if (!fallback) return null; stops = [[0, st.base], [1, st.end]]; }
  stops = stops.map(([t, c]) => [Math.min(1, Math.max(0, +t || 0)), hexToRgb(c)]).sort((a, b) => a[0] - b[0]);
  const lut = new Float32Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 0; while (k < stops.length - 1 && stops[k + 1][0] < t) k++;
    const [t0, c0] = stops[k], [t1, c1] = stops[Math.min(k + 1, stops.length - 1)];
    const u = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 0;
    for (let j = 0; j < 3; j++) lut[i * 3 + j] = t <= stops[0][0] ? stops[0][1][j] : t >= stops[stops.length - 1][0] ? stops[stops.length - 1][1][j] : c0[j] + (c1[j] - c0[j]) * u;
  }
  return lut;
}
export function lutAt(lut, t, out) {
  const x = Math.min(255, Math.max(0, t * 255)), i = Math.floor(x), f = x - i, j = Math.min(255, i + 1);
  out[0] = lut[i * 3] + (lut[j * 3] - lut[i * 3]) * f;
  out[1] = lut[i * 3 + 1] + (lut[j * 3 + 1] - lut[i * 3 + 1]) * f;
  out[2] = lut[i * 3 + 2] + (lut[j * 3 + 2] - lut[i * 3 + 2]) * f;
  return out;
}
// "Gradient by map" (flame-style): each enabled map of a rule sits at an even spot along the gradient; every
// step moves a node's colour coordinate that fraction of the way toward the map's spot (Colour speed = blend).
const mapSpots = maps => maps.map((m, i) => (maps.length > 1 ? i / (maps.length - 1) : 0.5));

// ---------------------------------------------------------------- variations on frames
// g(q) = q + a·(V(q) − q). A frame (origin pt, axes J as 3 columns) is pushed through g:
// the origin moves exactly and the axes take g's Jacobian (central differences), so each shape is
// the local linearisation of the bend — many small pieces add up to a curved structure.
const _v0 = [0, 0, 0], _vp = [0, 0, 0], _vm = [0, 0, 0], _Jg = new Float64Array(9), _Jt = new Float64Array(9);
function varStep(V, a, pt, J) { // V = { f, p } from compileVar
  const variation = (_n, x, y, z, out) => V.f(x, y, z, V.p, out), name = null;
  const x = pt[0], y = pt[1], z = pt[2];
  const h = 1e-4 * (1 + Math.abs(x) + Math.abs(y) + Math.abs(z));
  for (let k = 0; k < 3; k++) {
    const px = x + (k === 0 ? h : 0), py = y + (k === 1 ? h : 0), pz = z + (k === 2 ? h : 0);
    const mx = x - (k === 0 ? h : 0), my = y - (k === 1 ? h : 0), mz = z - (k === 2 ? h : 0);
    variation(name, px, py, pz, _vp); variation(name, mx, my, mz, _vm);
    for (let r = 0; r < 3; r++) _Jg[3 * k + r] = (r === k ? 1 - a : 0) + a * (_vp[r] - _vm[r]) / (2 * h);
  }
  variation(name, x, y, z, _v0);
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++)
    _Jt[3 * c + r] = _Jg[r] * J[3 * c] + _Jg[3 + r] * J[3 * c + 1] + _Jg[6 + r] * J[3 * c + 2];
  J.set(_Jt);
  pt[0] = x + (_v0[0] - x) * a; pt[1] = y + (_v0[1] - y) * a; pt[2] = z + (_v0[2] - z) * a;
}
// pt ← A·pt (with translation), J ← A_lin·J
function affApply(A, o, pt, J) {
  const x = pt[0], y = pt[1], z = pt[2];
  pt[0] = A[o] * x + A[o + 3] * y + A[o + 6] * z + A[o + 9];
  pt[1] = A[o + 1] * x + A[o + 4] * y + A[o + 7] * z + A[o + 10];
  pt[2] = A[o + 2] * x + A[o + 5] * y + A[o + 8] * z + A[o + 11];
  for (let c = 0; c < 3; c++) {
    const a = J[3 * c], b = J[3 * c + 1], d = J[3 * c + 2];
    J[3 * c] = A[o] * a + A[o + 3] * b + A[o + 6] * d;
    J[3 * c + 1] = A[o + 1] * a + A[o + 4] * b + A[o + 7] * d;
    J[3 * c + 2] = A[o + 2] * a + A[o + 5] * b + A[o + 8] * d;
  }
}

// EisenScript colour pools for "color random": randomhue (full saturation and value), randomrgb, greyscale,
// or list:#f00,#0f0,… (any CSS hex). Returns rnd → [h°, s, v].
export const COLOR_POOLS = [['randomhue', 'Random hue'], ['randomrgb', 'Random RGB'], ['greyscale', 'Greyscale']];
export function colorPool(spec) {
  spec = String(spec || 'randomhue').toLowerCase();
  if (spec === 'randomrgb') return r => rgbToHsv(r(), r(), r());
  if (spec === 'greyscale' || spec === 'grayscale') return r => [0, 0, r()];
  if (spec.startsWith('list:')) {
    const L = spec.slice(5).split(',').map(x => x.trim()).filter(x => /^#[0-9a-f]{3}([0-9a-f]{3})?$/.test(x))
      .map(x => (x.length === 4 ? '#' + [...x.slice(1)].map(c => c + c).join('') : x)).map(hsvOf);
    if (L.length) return r => L[Math.min(L.length - 1, Math.floor(r() * L.length))];
  }
  return r => [r() * 360, 1, 1];
}

// ---------------------------------------------------------------- tree / graph
function tree(st, buckets, res) {
  const vslots = [null]; // compiled variations of this run (index 0 = none)
  const rnd = mulberry32(st.seed * 2654435761 + 1);
  const D = Math.max(0, Math.min(st.depth | 0, 1000));
  const budget = Math.max(1, st.maxObjects | 0);
  const minLevel = Math.max(0, st.minLevel | 0);
  const baseHsv = hsvOf(st.base), endHsv = hsvOf(st.end);
  const graph = st.mode === 'graph';
  const world = usesInversion(st);
  // Variations in local order: a node is F = F_parent ∘ V ∘ A, so its frame is found by walking the
  // chain of maps up to the nearest ancestor whose whole chain is affine (exact composition).
  const chain = !world && usesVariations(st);
  const hist = [];
  const cpt = [0, 0, 0], cJ = new Float64Array(9);
  const jitR = +st.jitR || 0, jitS = +st.jitS || 0, minSize = +st.minSize || 0;
  const ps = +st.primScale || 1, pa = +st.primAspect || 1;
  const rootPrim = PRIM_INDEX[st.prim] ?? 0;
  const mode = st.colorMode, blend = +st.blend;
  const lut = mode === 'index' ? gradLut(st) : mode === 'depth' ? gradLut(st, false) : null;
  const pool = colorPool(st.pool);
  const plateIdx = PRIM_INDEX.plate, plateAbs = Math.max(0, +st.plateAbs || 0);

  let gid = 0;
  const src = rulesFor(st);
  const rules = src.map(r => {
    const maps = r.maps.filter(m => m.on);
    const ss = (+r.shapeScale || 1) * ps;
    let tw = 0; const cum = maps.map(m => (tw += Math.max(0, +m.w || 0)));
    return {
      draw: r.draw || 'leaf',
      prim: r.prim && r.prim !== 'inherit' ? PRIM_INDEX[r.prim] : -1,
      maxDepth: Math.max(0, r.maxDepth | 0), fallback: r.fallback ?? -1,
      enterHsv: r.colorOn ? hsvOf(r.color) : null,
      PS: affFromParams(0, 0, 0, 0, 0, 0, ss, ss * pa * (+r.shapeStretch || 1), ss),
      maps, mats: maps.map(m => affFromMap(m)), hsv: maps.map(m => hsvOf(m.color)), rgb: maps.map(m => hexToRgb(m.color || '#ffffff')),
      mprim: maps.map(m => m.prim && m.prim !== 'inherit' ? PRIM_INDEX[m.prim] : -1),
      gids: maps.map(() => gid++),
      ...(() => { const cs = maps.map(m => compileVar(m, true)); return { vid: cs.map(c => { if (!c) return 0; vslots.push(c); return vslots.length - 1; }), vamt: cs.map((c, j) => (c && c.whole ? 1 : Math.min(1, Math.max(0, +maps[j].vamt || 0)))) }; })(),
      spot: mapSpots(maps),
      tgt: maps.map(m => (graph ? Math.min(src.length - 1, Math.max(0, m.target | 0)) : 0)),
      one: r.pick === 'one' && maps.length > 0, cum, tw,
      mat: MAT_CODE[r.material] || 0, mmat: maps.map(m => MAT_CODE[m.material] || 0),
      // axes kept at a fixed world thickness (bars / panes that stay thin in stretched cells)
      thin: [/x/.test(r.thin || ''), /y/.test(r.thin || ''), /z/.test(r.thin || '')], thick: Math.max(1e-5, +r.thick || 0.015),
      slot: -1,
    };
  });
  // depth counters only for rules that have a max depth
  let K = 0; rules.forEach(r => { if (r.maxDepth > 0) r.slot = K++; });
  const KK = Math.max(1, K);
  const sizeLimit = 1e4;

  const rgb = [0, 0, 0], ca = [0, 0, 0], cb = [0, 0, 0];
  const tmp = new Float64Array(12), jm = new Float64Array(12), jm2 = new Float64Array(12), em = new Float64Array(12);
  const alloc = n => {
    const o = { M: new Float64Array(n * 12), C: new Float32Array(n * 3), P: new Uint8Array(n), MT: new Uint8Array(n), R: new Uint16Array(n), CN: new Uint16Array(n * KK), LM: new Int32Array(n), n: 0 };
    if (chain) { o.A = new Float64Array(n * 12); o.VI = new Uint16Array(n); o.VA = new Float32Array(n); o.PI = new Int32Array(n); o.LIN = new Uint8Array(n); }
    return o;
  };
  // Frame of node n on level lv (chain mode): its own map, then its ancestors' maps, then an affine ancestor's frame.
  const chainFrame = (lv, n, out) => {
    let L = hist[lv];
    cpt[0] = 0; cpt[1] = 0; cpt[2] = 0; cJ.fill(0); cJ[0] = cJ[4] = cJ[8] = 1;
    for (;;) {
      if (L.LIN[n]) { affApply(L.M, n * 12, cpt, cJ); break; }
      affApply(L.A, n * 12, cpt, cJ);
      if (L.VI[n]) varStep(vslots[L.VI[n]], L.VA[n], cpt, cJ);
      n = L.PI[n]; L = hist[--lv];
    }
    for (let k = 0; k < 9; k++) out[k] = cJ[k];
    out[9] = cpt[0]; out[10] = cpt[1]; out[11] = cpt[2];
  };

  const starts = startFrames(st);
  let cur = alloc(starts.length);
  starts.forEach((F, i) => {
    cur.M.set(F, i * 12); cur.C.set(mode === 'index' ? [0.5, 0, 0] : rules[0].enterHsv || baseHsv, i * 3);
    cur.P[i] = rootPrim; cur.R[i] = 0; cur.LM[i] = -1;
    if (rules[0].slot >= 0) cur.CN[i * KK + rules[0].slot] = 1;
  });
  cur.n = starts.length;
  if (chain) { cur.LIN.fill(1); hist.push(cur); }
  let emitted = 0;

  const emit = (i, rule, lvl) => {
    if (emitted >= budget) return;
    if (mode === 'index') lutAt(lut, cur.C[i * 3], rgb);
    else if (mode === 'depth' && lut) lutAt(lut, D > 0 ? lvl / D : 0, rgb);
    else if (mode === 'depth') {
      const t = D > 0 ? lvl / D : 0;
      let dh = endHsv[0] - baseHsv[0];
      if (st.hueLong) { if (dh >= 0) dh -= 360; } else { if (dh > 180) dh -= 360; if (dh < -180) dh += 360; }
      hsvToRgb(baseHsv[0] + dh * t, baseHsv[1] + (endHsv[1] - baseHsv[1]) * t, baseHsv[2] + (endHsv[2] - baseHsv[2]) * t, rgb);
    } else hsvToRgb(cur.C[i * 3], cur.C[i * 3 + 1], cur.C[i * 3 + 2], rgb);
    const o = i * 12;
    for (let k = 0; k < 12; k++) tmp[k] = cur.M[o + k];
    affMul(tmp, rule.PS, em);
    const prim = rule.prim >= 0 ? rule.prim : cur.P[i];
    if (rule.thin[0] || rule.thin[1] || rule.thin[2]) { // rule's thin axes: fixed world thickness
      for (let a = 0; a < 3; a++) {
        if (!rule.thin[a]) continue;
        const l = Math.hypot(em[3 * a], em[3 * a + 1], em[3 * a + 2]);
        const ext = prim === plateIdx && a === 1 ? PLATE_T : 1;
        if (l > 1e-12) { const k = rule.thick / (ext * l); em[3 * a] *= k; em[3 * a + 1] *= k; em[3 * a + 2] *= k; }
      }
    } else if (prim === plateIdx && plateAbs > 0) { // keep panes thin in world units, however their cell is stretched
      const l = Math.hypot(em[3], em[4], em[5]);
      if (l > 1e-12) { const k = plateAbs / (PLATE_T * l); em[3] *= k; em[4] *= k; em[5] *= k; }
    }
    buckets[prim].push(em, rgb[0], rgb[1], rgb[2], rule.mat || cur.MT[i]);
    emitted++;
  };

  // Resolve max depth / fallback for node i. Returns the rule index, or −1 if the node is dropped.
  const resolve = i => {
    let r = cur.R[i];
    for (let g = 0; g < 16; g++) {
      const R = rules[r];
      if (R.slot < 0 || cur.CN[i * KK + R.slot] <= R.maxDepth) return r;
      if (R.fallback < 0 || R.fallback >= rules.length) return -1;
      r = R.fallback; cur.R[i] = r;
      const eh = mode === 'index' ? null : rules[r].enterHsv; if (eh) { cur.C[i * 3] = eh[0]; cur.C[i * 3 + 1] = eh[1]; cur.C[i * 3 + 2] = eh[2]; }
    }
    return -1;
  };

  for (let lvl = 0; lvl <= D; lvl++) {
    const ri = new Int32Array(cur.n);
    let projected = 0;
    for (let i = 0; i < cur.n; i++) { ri[i] = resolve(i); if (ri[i] >= 0) projected += rules[ri[i]].one ? 1 : rules[ri[i]].maps.length; }
    let stop = lvl === D;
    if (!stop && emitted + cur.n + projected > budget) { stop = true; res.truncated = true; }
    if (stop) {
      for (let i = 0; i < cur.n; i++) {
        if (ri[i] < 0) continue;
        const R = rules[ri[i]];
        if (R.draw === 'leaf' || (R.draw === 'always' && lvl >= minLevel)) emit(i, R, lvl);
      }
      res.levels = lvl;
      return;
    }
    const nxt = alloc(Math.max(1, projected));
    for (let i = 0; i < cur.n; i++) {
      const r = ri[i]; if (r < 0) continue;
      const R = rules[r], o = i * 12;
      for (let k = 0; k < 12; k++) tmp[k] = cur.M[o + k];
      const h = cur.C[i * 3], s = cur.C[i * 3 + 1], v = cur.C[i * 3 + 2];
      let kids = 0;
      let pickJ = -1;
      if (R.one) {
        if (R.tw <= 0) pickJ = Math.floor(rnd() * R.maps.length);
        else { const x = rnd() * R.tw; pickJ = 0; while (pickJ < R.cum.length - 1 && R.cum[pickJ] < x) pickJ++; }
      }
      const jn = R.one ? 1 : R.maps.length;
      for (let q = 0; q < jn; q++) {
        const j = R.one ? pickJ : q;
        const m = R.maps[j];
        if (m.p < 1 && rnd() >= m.p) continue;
        const isInv = m.kind === 'invert';
        if (isInv && cur.LM[i] === R.gids[j]) continue; // inversion is an involution
        const no = nxt.n * 12, out = nxt.M.subarray(no, no + 12);
        if (isInv) {
          if (!invertFrame(tmp, m.tx, m.ty, m.tz, Math.max(1e-6, +m.ir || 1), out)) continue;
        } else {
          let MM = R.mats[j];
          if (jitR > 0 || jitS > 0) {
            const js = 1 + (rnd() * 2 - 1) * jitS;
            if (m.mat) { // own matrix: jitter as a small rotation·scale applied before it
              affFromParams(0, 0, 0, (rnd() * 2 - 1) * jitR, (rnd() * 2 - 1) * jitR, (rnd() * 2 - 1) * jitR, js, js, js, jm2);
              affMul(R.mats[j], jm2, jm);
            } else affFromParams(m.tx, m.ty, m.tz, m.rx + (rnd() * 2 - 1) * jitR, m.ry + (rnd() * 2 - 1) * jitR, m.rz + (rnd() * 2 - 1) * jitR,
              m.sx * js, m.sy * js, m.sz * js, jm);
            MM = jm;
          }
          const vi = R.vid[j];
          if (chain) {
            const n = nxt.n;
            nxt.A.set(MM, n * 12); nxt.VI[n] = vi; nxt.VA[n] = R.vamt[j]; nxt.PI[n] = i;
            if (!vi && cur.LIN[i]) { affMul(tmp, MM, out); nxt.LIN[n] = 1; }
            else { nxt.LIN[n] = 0; hist[lvl + 1] = nxt; chainFrame(lvl + 1, n, out); }
          } else if (world) {
            affMul(MM, tmp, out);
            if (vi) { // world order: bend the finished frame in world space
              cpt[0] = out[9]; cpt[1] = out[10]; cpt[2] = out[11]; for (let k = 0; k < 9; k++) cJ[k] = out[k];
              varStep(vslots[vi], R.vamt[j], cpt, cJ);
              for (let k = 0; k < 9; k++) out[k] = cJ[k]; out[9] = cpt[0]; out[10] = cpt[1]; out[11] = cpt[2];
            }
          } else affMul(tmp, MM, out);
        }
        const sz = affSize(out);
        if (!(sz < sizeLimit) || !isFinite(out[9] + out[10] + out[11])) continue;
        if (minSize > 0 && sz * ps < minSize) continue;
        const c = nxt.n * 3, t = R.tgt[j];
        const eh = graph && t !== r && mode !== 'index' ? rules[t].enterHsv : null;
        if (mode === 'index') { nxt.C[c] = h + (R.spot[j] - h) * blend; nxt.C[c + 1] = 0; nxt.C[c + 2] = 0; }
        else if (eh) { nxt.C[c] = eh[0]; nxt.C[c + 1] = eh[1]; nxt.C[c + 2] = eh[2]; }
        else if (mode === 'map') {
          hsvToRgb(h, s, v, ca); const mh = R.hsv[j]; hsvToRgb(mh[0], mh[1], mh[2], cb);
          const hh = rgbToHsv(ca[0] + (cb[0] - ca[0]) * blend, ca[1] + (cb[1] - ca[1]) * blend, ca[2] + (cb[2] - ca[2]) * blend);
          nxt.C[c] = hh[0]; nxt.C[c + 1] = hh[1]; nxt.C[c + 2] = hh[2];
        } else if (m.rndc) { // EisenScript "color random": a colour from the pool, then this map's hue/sat/b
          const pc = pool(rnd);
          nxt.C[c] = pc[0] + m.hue;
          nxt.C[c + 1] = Math.min(1, Math.max(0, pc[1] * m.sat));
          nxt.C[c + 2] = Math.min(1, Math.max(0, pc[2] * m.bri));
        } else if (m.setc) { // EisenScript "color X": set the colour, then this map's hue/sat/b
          const mh = R.hsv[j];
          nxt.C[c] = mh[0] + m.hue;
          nxt.C[c + 1] = Math.min(1, Math.max(0, mh[1] * m.sat));
          nxt.C[c + 2] = Math.min(1, Math.max(0, mh[2] * m.bri));
        } else {
          nxt.C[c] = h + m.hue;
          nxt.C[c + 1] = Math.min(1, Math.max(0, s * m.sat));
          nxt.C[c + 2] = Math.min(1, Math.max(0, v * m.bri));
        }
        // EisenScript "blend X k": each step move k of the way toward X in HSV, hue as a plain value
        // (red → blue passes through yellow and green, as in Structure Synth)
        const cbv = mode === 'hsv' && !eh ? (+m.cb || 0) : 0;
        if (cbv > 0) {
          const mh = R.hsv[j];
          const hh = ((nxt.C[c] % 360) + 360) % 360;
          nxt.C[c] = hh + (mh[0] - hh) * cbv;
          nxt.C[c + 1] += (mh[1] - nxt.C[c + 1]) * cbv;
          nxt.C[c + 2] += (mh[2] - nxt.C[c + 2]) * cbv;
        }
        nxt.P[nxt.n] = R.mprim[j] >= 0 ? R.mprim[j] : cur.P[i];
        nxt.MT[nxt.n] = R.mmat[j] || cur.MT[i];
        nxt.R[nxt.n] = t;
        const cn = nxt.n * KK;
        for (let k = 0; k < K; k++) nxt.CN[cn + k] = cur.CN[i * KK + k];
        if (rules[t].slot >= 0) nxt.CN[cn + rules[t].slot] = Math.min(65535, nxt.CN[cn + rules[t].slot] + 1);
        nxt.LM[nxt.n] = R.gids[j];
        nxt.n++; kids++;
      }
      if (R.draw === 'always' ? lvl >= minLevel : R.draw === 'leaf' ? kids === 0 : false) emit(i, R, lvl);
    }
    if (nxt.n === 0) { res.levels = lvl; return; }
    cur = nxt;
    if (chain) hist[lvl + 1] = cur;
  }
}

// ---------------------------------------------------------------- chaos
// Streaming chaos game. fill(n, out) writes up to n points as [x,y,z,r,g,b] and returns the count.
// opts.center/radius enable the "gradient by radius" colouring on the fly.
export function makeChaosIterator(st, opts = {}) {
  // a JWildfire / Campfire flame: Campfire's own chaos game, with each map's 3D affine (engine/campfire.js)
  if (st.flame && st.flame.xml) {
    const PLf = placeAff(st.place), dl = st.colorMode === 'depth' && opts.radius ? gradLut(st) : null, lc = [0, 0, 0];
    const depth = dl ? (x, y, z, out, o) => { lutAt(dl, Math.min(1, Math.hypot(x - opts.center[0], y - opts.center[1], z - opts.center[2]) / opts.radius), lc); out[o] = lc[0]; out[o + 1] = lc[1]; out[o + 2] = lc[2]; } : null;
    const fi = makeFlameIterator(st, st.maps.filter(m => m.on), { seed: st.seed * 7919 + 13 + (opts.salt || 0), depth: PLf ? null : depth });
    if (!fi) return { fill: () => 0, empty: true };
    if (!PLf) return fi;
    // the structure's placement, then depth colour on the placed point
    return { flame: true, warnings: fi.warnings, fill(n, out, mats) {
      const k = fi.fill(n, out, mats);
      for (let i = 0; i < k; i++) {
        const o = i * 6, x = out[o], y = out[o + 1], z = out[o + 2];
        out[o] = PLf[0] * x + PLf[3] * y + PLf[6] * z + PLf[9]; out[o + 1] = PLf[1] * x + PLf[4] * y + PLf[7] * z + PLf[10]; out[o + 2] = PLf[2] * x + PLf[5] * y + PLf[8] * z + PLf[11];
        if (depth) depth(out[o], out[o + 1], out[o + 2], out, o + 3);
      }
      return k;
    } };
  }
  const rnd = mulberry32((st.seed * 2654435761 + 7 + (opts.salt || 0)) >>> 0);
  const maps = st.maps.filter(m => m.on);
  const mats = maps.map(m => affFromMap(m));
  const vcomp = maps.map(m => compileVar(m));
  // material: each point carries the material of the last map that set one ('inherit' keeps it), like its colour
  const mcode = maps.map(m => MAT_CODE[m.material] || 0);
  let curMat = 0;
  const cols = maps.map(m => {
    if (st.colorMode === 'hsv') {
      const b = hsvOf(st.base);
      return hsvToRgb(b[0] + m.hue * 4, Math.min(1, b[1] * m.sat), Math.min(1, b[2] * m.bri));
    }
    return hexToRgb(m.color || '#ffffff');
  });
  let tw = 0; const cum = maps.map(m => (tw += Math.max(0, m.w)));
  const base = hexToRgb(st.base), end = hexToRgb(st.end);
  const blend = Math.max(0.02, +st.blend);
  const depthMode = st.colorMode === 'depth' && opts.radius;
  const indexMode = st.colorMode === 'index', lut = indexMode || depthMode ? gradLut(st) : null, spots = mapSpots(maps);
  let ci = 0.5; const lc = [0, 0, 0];
  const p = [rnd() - .5, rnd() - .5, rnd() - .5], q = [0, 0, 0], v = [0, 0, 0], c = base.slice();
  let last = -1;
  const pick = () => { const x = rnd() * tw; let j = 0; while (j < cum.length - 1 && cum[j] < x) j++; return j; };
  const step = () => {
    let j = pick();
    if (maps[j].kind === 'invert' && j === last) for (let g = 0; g < 8 && j === last; g++) j = pick();
    if (maps[j].kind === 'invert' && j === last) return false;
    const m = maps[j];
    if (m.kind === 'invert') {
      const dx = p[0] - m.tx, dy = p[1] - m.ty, dz = p[2] - m.tz, d2 = dx * dx + dy * dy + dz * dz + 1e-18, k = (m.ir * m.ir) / d2;
      p[0] = m.tx + dx * k; p[1] = m.ty + dy * k; p[2] = m.tz + dz * k;
    } else {
      const A = mats[j];
      q[0] = A[0] * p[0] + A[3] * p[1] + A[6] * p[2] + A[9];
      q[1] = A[1] * p[0] + A[4] * p[1] + A[7] * p[2] + A[10];
      q[2] = A[2] * p[0] + A[5] * p[1] + A[8] * p[2] + A[11];
      const vc = vcomp[j], va = vc && vc.whole ? 1 : m.vamt || 0;
      if (vc) {
        vc.f(q[0], q[1], q[2], vc.p, v);
        p[0] = q[0] + (v[0] - q[0]) * va; p[1] = q[1] + (v[1] - q[1]) * va; p[2] = q[2] + (v[2] - q[2]) * va;
      } else { p[0] = q[0]; p[1] = q[1]; p[2] = q[2]; }
    }
    last = j;
    if (mcode[j]) curMat = mcode[j];
    if (!(Math.abs(p[0]) + Math.abs(p[1]) + Math.abs(p[2]) < 1e5)) { p[0] = rnd() - .5; p[1] = rnd() - .5; p[2] = rnd() - .5; last = -1; return false; }
    if (indexMode) { ci += (spots[j] - ci) * blend; return true; }
    const mc = cols[j];
    c[0] += (mc[0] - c[0]) * blend; c[1] += (mc[1] - c[1]) * blend; c[2] += (mc[2] - c[2]) * blend;
    return true;
  };
  if (!maps.length || tw <= 0) return { fill: () => 0, empty: true };
  const PL = placeAff(st.place);
  for (let i = 0; i < 40; i++) step();
  return {
    // out: 6 floats per point (xyz, rgb); mats (optional): the material code per point
    fill(n, out, mats) {
      let k = 0, guard = 0;
      while (k < n && guard < n * 4) {
        guard++;
        if (!step()) continue;
        const o = k * 6;
        if (PL) { const x = p[0], y = p[1], z = p[2]; out[o] = PL[0] * x + PL[3] * y + PL[6] * z + PL[9]; out[o + 1] = PL[1] * x + PL[4] * y + PL[7] * z + PL[10]; out[o + 2] = PL[2] * x + PL[5] * y + PL[8] * z + PL[11]; }
        else { out[o] = p[0]; out[o + 1] = p[1]; out[o + 2] = p[2]; }
        if (indexMode) { lutAt(lut, ci, lc); out[o + 3] = lc[0]; out[o + 4] = lc[1]; out[o + 5] = lc[2]; }
        else if (depthMode) {
          const t = Math.min(1, Math.hypot(out[o] - opts.center[0], out[o + 1] - opts.center[1], out[o + 2] - opts.center[2]) / opts.radius);
          lutAt(lut, t, lc); out[o + 3] = lc[0]; out[o + 4] = lc[1]; out[o + 5] = lc[2];
        } else { out[o + 3] = c[0]; out[o + 4] = c[1]; out[o + 5] = c[2]; }
        if (mats) mats[k] = curMat;
        k++;
      }
      return k;
    },
  };
}

function chaos(st, buckets, res) {
  const it = makeChaosIterator(st);
  if (it.empty) { res.note = 'No map has weight'; return; }
  // A flame (Campfire's iterator) can cost far more per point than Syntaxis's own maps, and some hide most of
  // their points: generation is capped in time so the page never stalls. With flame density the points here only
  // frame the view (the density renderer iterates on its own, a slice per frame), so a sample is enough.
  const flameSrc = !!it.flame, density = st.chaosRender === 'flame';
  const N = Math.max(1, Math.min(st.chaosN | 0, 2000000, flameSrc && density ? 30000 : Infinity));
  const tEnd = flameSrc ? performance.now() + (density ? 250 : 2000) : Infinity;
  const size = +st.chaosSize || 0.02;
  const prim = PRIM_INDEX[st.prim] ?? 0;
  const M = new Float64Array(12); M[0] = size; M[4] = size; M[8] = size;
  const chunk = new Float32Array(6 * 20000), cmat = new Uint8Array(20000);
  const pts = st.colorMode === 'depth' ? new Float32Array(N * 3) : null;
  let made = 0;
  while (made < N) {
    if (performance.now() > tEnd) { if (!density) res.note = `flame is slow: ${made.toLocaleString()} of ${N.toLocaleString()} points (2 s limit)`; break; }
    const k = it.fill(Math.min(20000, N - made), chunk, cmat);
    if (!k) { if (flameSrc && performance.now() <= tEnd) continue; break; }
    for (let i = 0; i < k; i++) {
      const o = i * 6;
      M[9] = chunk[o]; M[10] = chunk[o + 1]; M[11] = chunk[o + 2];
      if (pts) { pts[made * 3] = chunk[o]; pts[made * 3 + 1] = chunk[o + 1]; pts[made * 3 + 2] = chunk[o + 2]; }
      buckets[prim].push(M, chunk[o + 3], chunk[o + 4], chunk[o + 5], cmat[i]);  // material of the last map that set one
      made++;
    }
  }
  if (pts && made) { // recolour by distance from the cloud's robust centre
    const b = robustBounds([buckets[prim].out()]);
    const lut = gradLut(st), a = buckets[prim].a, lc = [0, 0, 0];
    for (let i = 0; i < made; i++) {
      const t = Math.min(1, Math.hypot(pts[i * 3] - b.center[0], pts[i * 3 + 1] - b.center[1], pts[i * 3 + 2] - b.center[2]) / b.radius), o = i * 16;
      lutAt(lut, t, lc); a[o + 3] = lc[0]; a[o + 7] = lc[1]; a[o + 11] = lc[2];
    }
  }
}

// ---------------------------------------------------------------- bounds
// Chaos clouds can fling a few points far away; frame the 99% core instead.
export function robustBounds(groups) {
  const xs = [], ys = [], zs = [];
  let total = 0; for (const g of groups) total += g.length / 16;
  const step = Math.max(1, Math.floor(total / 40000));
  let k = 0, pad = 0;
  for (const g of groups) for (let o = 0; o < g.length; o += 16, k++) {
    if (k % step) continue;
    xs.push(g[o + 12]); ys.push(g[o + 13]); zs.push(g[o + 14]);
    pad = Math.max(pad, Math.abs(g[o]) + Math.abs(g[o + 5]) + Math.abs(g[o + 10]));
  }
  if (!xs.length) return computeBounds(groups);
  const q = (a, f) => { a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.max(0, Math.floor(f * (a.length - 1))))]; };
  const lo = [q(xs, .005), q(ys, .005), q(zs, .005)], hi = [q(xs, .995), q(ys, .995), q(zs, .995)];
  for (let i = 0; i < 3; i++) { lo[i] -= pad / 2; hi[i] += pad / 2; }
  const center = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const radius = Math.max(1e-3, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2);
  return { min: lo, max: hi, center, radius };
}

export function computeBounds(groups) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const g of groups) {
    for (let o = 0; o < g.length; o += 16) {
      const ex = .5 * (Math.abs(g[o]) + Math.abs(g[o + 4]) + Math.abs(g[o + 8]));
      const ey = .5 * (Math.abs(g[o + 1]) + Math.abs(g[o + 5]) + Math.abs(g[o + 9]));
      const ez = .5 * (Math.abs(g[o + 2]) + Math.abs(g[o + 6]) + Math.abs(g[o + 10]));
      const x = g[o + 12], y = g[o + 13], z = g[o + 14];
      if (x - ex < x0) x0 = x - ex; if (x + ex > x1) x1 = x + ex;
      if (y - ey < y0) y0 = y - ey; if (y + ey > y1) y1 = y + ey;
      if (z - ez < z0) z0 = z - ez; if (z + ez > z1) z1 = z + ez;
    }
  }
  if (!isFinite(x0)) return { min: [-1, -1, -1], max: [1, 1, 1], center: [0, 0, 0], radius: 1.7 };
  const center = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  const radius = Math.max(1e-3, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2);
  return { min: [x0, y0, z0], max: [x1, y1, z1], center, radius };
}
