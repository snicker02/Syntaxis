// Syntaxis — primitive meshes. All fit the unit box centred on the origin (−0.5..0.5),
// matching Structure Synth / BrowserSynth conventions (cylinder/cone along Y).
// MIT © 2026 Brad Stefanov (snicker02)

import { SHAPE_IDS, shapeMesh } from './shapes.js';

export const PRIMS = [
  { id: 'box',      label: 'Box',          es: 'box' },
  { id: 'sphere',   label: 'Sphere',       es: 'sphere' },
  { id: 'cylinder', label: 'Cylinder',     es: 'cylinder' },
  { id: 'cone',     label: 'Cone',         es: 'cone' },
  { id: 'torus',    label: 'Torus',        es: 'torus' },
  { id: 'tetra',    label: 'Tetrahedron',  es: 'tetra' },
  { id: 'octa',     label: 'Octahedron',   es: 'octa' },
  { id: 'icosa',    label: 'Icosahedron',  es: 'icosa' },
  { id: 'frame',    label: 'Frame (edges)', es: 'grid' },
  { id: 'plate',    label: 'Plate (flat)', es: 'box' },
  // edge shapes: the edge size (st.edge, in unit-box units) rounds or bevels them
  { id: 'rbox',     label: 'Rounded box',  es: 'box' },
  { id: 'cbox',     label: 'Bevelled box', es: 'box' },
  { id: 'rcyl',     label: 'Rounded cylinder', es: 'cylinder' },
  { id: 'capsule',  label: 'Capsule',      es: 'cylinder' },
  { id: 'hex',      label: 'Hex prism',    es: 'cylinder' },
  { id: 'wedge',    label: 'Wedge (ramp)', es: 'box' },
  // wireframes: round bars along the edges, with a ball at every corner (bar thickness: st.wire)
  { id: 'wcube',    label: 'Cube (edges)',        es: 'grid' },
  { id: 'wtetra',   label: 'Tetrahedron (edges)', es: 'grid' },
  { id: 'wocta',    label: 'Octahedron (edges)',  es: 'grid' },
  { id: 'wicosa',   label: 'Icosahedron (edges)', es: 'grid' },
  { id: 'wdodeca',  label: 'Dodecahedron (edges)', es: 'grid' },
  { id: 'wpyr',     label: 'Pyramid (edges)',     es: 'grid' },
  { id: 'whex',     label: 'Hex prism (edges)',   es: 'grid' },
  { id: 'wcyl',     label: 'Cylinder (edges)',    es: 'grid' },
  { id: 'wsphere',  label: 'Sphere (rings)',      es: 'grid' },
  // a bismuth hopper crystal: square steps as a bowl or ziggurat (Steps, Height, Profile, Spiral twist in the Shape tab)
  { id: 'hopper',   label: 'Hopper (bismuth steps)', es: 'box' },
  // the part of a cube where local y is the largest coordinate — Isometric sculptures build impossible joints from it
  { id: 'isocorner', label: 'Cube corner piece (isometric joints)', es: 'box' },
  // four places for shapes of your own (engine/shapes.js); an empty one draws as a box
  ...SHAPE_IDS.map((id, i) => ({ id, label: 'My shape ' + 'ABCD'[i], es: 'box' })),
];
// the solid mesh's slot in per-shape tables (one past the primitives)
export const SOLID_SLOT = PRIMS.length;

// ---- shapes of your own: [{ key, pos, idx } or null] in the unit box. The key changes with the geometry
let curShapes = [];
export function setShapes(L) { curShapes = L || []; }
export const getShape = id => curShapes[SHAPE_IDS.indexOf(id)] || null;

// ---- hopper crystal primitive: R square rings; ring k is one step narrower, its top lower (bowl) or higher
// (ziggurat), turned k·twist about Y. Fills x, z in [-½, ½]; y in [-H/2, H/2].
export const HOP_SHAPE_DEFAULT = { steps: 6, height: 0.55, zig: false, twist: 2.5 };
let curHop = Object.assign({}, HOP_SHAPE_DEFAULT);
export const hopShapeOf = o => ({
  steps: Math.max(2, Math.min(16, Math.round(+(o && o.steps) || HOP_SHAPE_DEFAULT.steps))),
  height: Math.max(0.1, Math.min(1, +(o && o.height) || HOP_SHAPE_DEFAULT.height)),
  zig: !!(o && o.zig), twist: Math.max(-15, Math.min(15, +(o && o.twist) || 0)),
});
export function setHopShape(o) { curHop = hopShapeOf(o); }
export const getHopShape = () => curHop;
export const hopFromState = s => hopShapeOf({ steps: s.hopSteps, height: s.hopHeight, zig: s.hopZig, twist: s.hopTwist });
export const hopKey = () => `${curHop.steps}:${curHop.height}:${curHop.zig ? 1 : 0}:${curHop.twist}`;
// the boxes: { c: [x, y, z], h: [hx, hy, hz] (half sizes, in the ring's turned frame), ang (radians about Y) }
export function hopperParts(o = curHop) {
  const R = o.steps, H = o.height, st = 0.5 / R, tw = o.twist * Math.PI / 180, out = [];
  for (let k = 0; k < R; k++) {
    const ang = k * tw, fit = 0.5 / (Math.abs(Math.cos(ang)) + Math.abs(Math.sin(ang))); // turned rings stay in the box
    const a = Math.min(0.5 - k * st, k ? fit : 0.5), s2 = Math.min(st, a);
    const top = o.zig ? -H / 2 + H * (k + 1) / R : -H / 2 + H * (1 - k / R), hy = (top + H / 2) / 2, cy = -H / 2 + hy;
    if (k === R - 1 || a - s2 <= 1e-6) { out.push({ c: [0, cy, 0], h: [a, hy, a], ang }); continue; }
    out.push({ c: [a - s2 / 2, cy, 0], h: [s2 / 2, hy, a], ang }, { c: [-(a - s2 / 2), cy, 0], h: [s2 / 2, hy, a], ang });
    out.push({ c: [0, cy, a - s2 / 2], h: [a - s2, hy, s2 / 2], ang }, { c: [0, cy, -(a - s2 / 2)], h: [a - s2, hy, s2 / 2], ang });
  }
  return out;
}
// The path tracer sees a hopper as plain boxes: each hopper instance (16 floats: columns a, b, c, colour in 3/7/11,
// translation 12–14, material 15) becomes one box instance per step box, added to the Box group — so the path tracer's
// shader needs no hopper code at all. matCode (0 = none) stands in for the Hopper's own By-shape finish.
export function expandHoppers(groups, shape, matCode = 0) {
  const gi = PRIM_INDEX.hopper, g = groups[gi];
  if (!g || !g.length) return groups;
  const P = hopperParts(hopShapeOf(shape)), n = g.length / 16, out = new Float32Array(n * P.length * 16);
  let o = 0;
  for (let i = 0; i < g.length; i += 16) {
    const A = [g[i], g[i + 1], g[i + 2]], B = [g[i + 4], g[i + 5], g[i + 6]], C = [g[i + 8], g[i + 9], g[i + 10]];
    const M = v => [0, 1, 2].map(r => A[r] * v[0] + B[r] * v[1] + C[r] * v[2]);
    for (const b of P) {
      const c = Math.cos(b.ang), s = Math.sin(b.ang), T = ([x, y, z]) => [c * x + s * z, y, -s * x + c * z];
      const cols = [T([2 * b.h[0], 0, 0]), T([0, 2 * b.h[1], 0]), T([0, 0, 2 * b.h[2]])].map(M), t = M(T(b.c));
      for (let k = 0; k < 3; k++) { out[o + k] = cols[0][k]; out[o + 4 + k] = cols[1][k]; out[o + 8 + k] = cols[2][k]; out[o + 12 + k] = g[i + 12 + k] + t[k]; }
      out[o + 3] = g[i + 3]; out[o + 7] = g[i + 7]; out[o + 11] = g[i + 11]; out[o + 15] = g[i + 15] || matCode;
      o += 16;
    }
  }
  const res = groups.slice(), bi = PRIM_INDEX.box, box = new Float32Array(res[bi].length + out.length);
  box.set(res[bi]); box.set(out, res[bi].length);
  res[bi] = box; res[gi] = new Float32Array(0);
  return res;
}
// the path tracer has no corner-piece shape: each becomes a staircase of boxes just covering it. In the isometric view
// the steps' tops sit behind the piece's top face, so only hairline slivers of their sides show
export function expandIsoCorners(groups, matCode = 0, steps = 8) {
  const gi = PRIM_INDEX.isocorner, g = groups[gi];
  if (!g || !g.length) return groups;
  const out = new Float32Array(g.length * steps);
  let o = 0;
  for (let i = 0; i < g.length; i += 16) {
    for (let k = 0; k < steps; k++) {
      const top = 0.5 - k / steps, hx = (top + 0.5) / 2, hy = 0.5 / steps; // x, z ∈ [−½, top], y ∈ [top − 1/steps, top]
      const loc = [(top - 0.5) / 2, top - hy, (top - 0.5) / 2], sc = [2 * hx, 2 * hy, 2 * hx];
      for (let r = 0; r < 3; r++) {
        out[o + r] = g[i + r] * sc[0]; out[o + 4 + r] = g[i + 4 + r] * sc[1]; out[o + 8 + r] = g[i + 8 + r] * sc[2];
        out[o + 12 + r] = g[i + 12 + r] + g[i + r] * loc[0] + g[i + 4 + r] * loc[1] + g[i + 8 + r] * loc[2];
      }
      out[o + 3] = g[i + 3]; out[o + 7] = g[i + 7]; out[o + 11] = g[i + 11]; out[o + 15] = g[i + 15] || matCode;
      o += 16;
    }
  }
  const res = groups.slice(), bi = PRIM_INDEX.box, box = new Float32Array(res[bi].length + out.length);
  box.set(res[bi]); box.set(out, res[bi].length);
  res[bi] = box; res[gi] = new Float32Array(0);
  return res;
}
// inside test in the primitive's own space
export function insideHopper(x, y, z, o = curHop) {
  for (const b of hopperParts(o)) {
    const c = Math.cos(b.ang), s = Math.sin(b.ang), lx = c * x - s * z, lz = s * x + c * z; // into the ring's frame
    if (Math.abs(lx - b.c[0]) <= b.h[0] && Math.abs(y - b.c[1]) <= b.h[1] && Math.abs(lz - b.c[2]) <= b.h[2]) return true;
  }
  return false;
}
// shapes whose geometry depends on the edge size
export const EDGE_PRIMS = new Set(['rbox', 'cbox', 'rcyl']);
export const EDGE_DEFAULT = 0.12;
export const edgeOf = e => Math.max(0.01, Math.min(0.45, +e || EDGE_DEFAULT));
export const CAPSULE_R = 0.25; // capsule radius (its axis is Y, ends at ±0.5)

// ---- wireframes: each is a list of segments in the unit box, built from the shape's vertices
export const WIRE_DEFAULT = 0.03; // bar radius (the Frame's square bars are twice this wide)
export const wireOf = w => Math.max(0.005, Math.min(0.2, +w || WIRE_DEFAULT));
let curWire = WIRE_DEFAULT;
export function setWire(w) { curWire = wireOf(w); }
export const getWire = () => curWire;
const PHI = (1 + Math.sqrt(5)) / 2;
function edgesByLength(V) { // join every pair of vertices at the shortest distance
  let L = Infinity;
  for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) L = Math.min(L, Math.hypot(V[i][0] - V[j][0], V[i][1] - V[j][1], V[i][2] - V[j][2]));
  const E = [];
  for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) if (Math.hypot(V[i][0] - V[j][0], V[i][1] - V[j][1], V[i][2] - V[j][2]) < L * 1.001) E.push([V[i], V[j]]);
  return E;
}
const ring = (n, f) => Array.from({ length: n }, (_, i) => f(2 * Math.PI * i / n));
const loop = P => P.map((p, i) => [p, P[(i + 1) % P.length]]);
function wireBase(id) { // segments of the shape filling the unit box
  const s = (V, k) => V.map(v => v.map(x => x * k));
  switch (id) {
    case 'wcube': { const V = []; for (const x of [-.5, .5]) for (const y of [-.5, .5]) for (const z of [-.5, .5]) V.push([x, y, z]); return edgesByLength(V); }
    case 'wtetra': return edgesByLength([[.5, .5, .5], [.5, -.5, -.5], [-.5, .5, -.5], [-.5, -.5, .5]]);
    case 'wocta': return edgesByLength([[.5, 0, 0], [-.5, 0, 0], [0, .5, 0], [0, -.5, 0], [0, 0, .5], [0, 0, -.5]]);
    case 'wicosa': { const V = []; for (const a of [-1, 1]) for (const b of [-PHI, PHI]) V.push([0, a, b], [a, b, 0], [b, 0, a]); return edgesByLength(s(V, 0.5 / PHI)); }
    case 'wdodeca': {
      const V = [], q = 1 / PHI;
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) V.push([x, y, z]);
      for (const a of [-1, 1]) for (const b of [-1, 1]) V.push([0, a * q, b * PHI], [a * q, b * PHI, 0], [a * PHI, 0, b * q]);
      return edgesByLength(s(V, 0.5 / PHI));
    }
    case 'wpyr': { const B = [[-.5, -.5, -.5], [.5, -.5, -.5], [.5, -.5, .5], [-.5, -.5, .5]], T = [0, .5, 0]; return [...loop(B), ...B.map(b => [b, T])]; }
    case 'whex': {
      const r = 0.5, lo = ring(6, a => [r * Math.cos(a), -.5, r * Math.sin(a)]), hi = ring(6, a => [r * Math.cos(a), .5, r * Math.sin(a)]);
      return [...loop(lo), ...loop(hi), ...lo.map((p, i) => [p, hi[i]])];
    }
    case 'wcyl': {
      const lo = ring(16, a => [.5 * Math.cos(a), -.5, .5 * Math.sin(a)]), hi = ring(16, a => [.5 * Math.cos(a), .5, .5 * Math.sin(a)]);
      return [...loop(lo), ...loop(hi), ...[0, 4, 8, 12].map(i => [lo[i], hi[i]])];
    }
    case 'wsphere': // three great circles, like an armillary sphere
      return [...loop(ring(16, a => [.5 * Math.cos(a), .5 * Math.sin(a), 0])), ...loop(ring(16, a => [.5 * Math.cos(a), 0, .5 * Math.sin(a)])), ...loop(ring(16, a => [0, .5 * Math.cos(a), .5 * Math.sin(a)]))];
  }
  return [];
}
export const WIRE_IDS = ['wcube', 'wtetra', 'wocta', 'wicosa', 'wdodeca', 'wpyr', 'whex', 'wcyl', 'wsphere'];
// segments for a bar radius r, shrunk so the bars stay inside the unit box
export function wireSegments(id, r = curWire) {
  const k = 1 - 2 * wireOf(r);
  return wireBase(id).map(([a, b]) => [a.map(x => x * k), b.map(x => x * k)]);
}
// the current edge size: every mesh built without an explicit one uses it (set from the structure on each build)
let curEdge = EDGE_DEFAULT;
export function setEdge(e) { curEdge = edgeOf(e); }
export const getEdge = () => curEdge;

// Convex shapes as planes n·p ≤ d: [nx, ny, nz, d]
export function convexPlanes(id, edge) {
  const e = edgeOf(edge), r2 = Math.SQRT1_2, P = [];
  if (id === 'cbox') {
    for (let a = 0; a < 3; a++) for (const sg of [1, -1]) { const n = [0, 0, 0]; n[a] = sg; P.push([...n, 0.5]); }
    for (let a = 0; a < 3; a++) { const b = (a + 1) % 3; for (const sa of [1, -1]) for (const sb of [1, -1]) { const n = [0, 0, 0]; n[a] = sa * r2; n[b] = sb * r2; P.push([...n, (1 - e) * r2]); } }
    const r3 = 1 / Math.sqrt(3); // corners: a small triangle where three bevels meet
    for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) P.push([sx * r3, sy * r3, sz * r3, (1.5 - 1.5 * e) * r3]);
    return P;
  }
  if (id === 'hex') { // corners on ±x; flat sides facing ±z
    for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; P.push([Math.cos(a), 0, Math.sin(a), 0.5 * Math.cos(Math.PI / 6)]); }
    P.push([0, 1, 0, 0.5], [0, -1, 0, 0.5]);
    return P;
  }
  if (id === 'isocorner') { // cube ∩ {y ≥ x} ∩ {y ≥ z}: its two cut faces contain the cube diagonal (edge-on in the isometric view)
    P.push([1, 0, 0, 0.5], [-1, 0, 0, 0.5], [0, 1, 0, 0.5], [0, -1, 0, 0.5], [0, 0, 1, 0.5], [0, 0, -1, 0.5], [r2, -r2, 0, 0], [0, -r2, r2, 0]);
    return P;
  }
  if (id === 'wedge') { // a ramp: full height at −x, down to nothing at +x
    P.push([0, -1, 0, 0.5], [-1, 0, 0, 0.5], [0, 0, 1, 0.5], [0, 0, -1, 0.5], [r2, r2, 0, 0]);
    return P;
  }
  return P;
}
// signed distances for the rounded shapes (unit-box space)
export function sdfPrim(id, x, y, z, edge) {
  const e = edgeOf(edge);
  if (id === 'rbox') {
    const qx = Math.abs(x) - 0.5 + e, qy = Math.abs(y) - 0.5 + e, qz = Math.abs(z) - 0.5 + e;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - e;
  }
  if (id === 'rcyl') {
    const dx = Math.hypot(x, z) - 0.5 + e, dy = Math.abs(y) - 0.5 + e;
    return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - e;
  }
  if (id === 'capsule') { const c = Math.max(-0.5 + CAPSULE_R, Math.min(0.5 - CAPSULE_R, y)); return Math.hypot(x, y - c, z) - CAPSULE_R; }
  return 1;
}
export const PLATE_T = 0.04; // plate thickness (unit box Y)
export const PRIM_INDEX = Object.fromEntries(PRIMS.map((p, i) => [p.id, i]));

class MB {
  constructor() { this.p = []; this.n = []; this.i = []; }
  v(x, y, z, nx, ny, nz) { this.p.push(x, y, z); this.n.push(nx, ny, nz); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  // flat triangle with computed normal
  ftri(A, B, C) {
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
    const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const a = this.v(...A, nx, ny, nz), b = this.v(...B, nx, ny, nz), c = this.v(...C, nx, ny, nz);
    this.tri(a, b, c);
  }
  // axis-aligned box from min to max
  box(x0, y0, z0, x1, y1, z1) {
    const P = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    const F = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]];
    for (const f of F) { this.ftri(P[f[0]], P[f[1]], P[f[2]]); this.ftri(P[f[0]], P[f[2]], P[f[3]]); }
  }
  done() {
    return { pos: new Float32Array(this.p), nrm: new Float32Array(this.n), idx: new Uint16Array(this.i), tris: this.i.length / 3, verts: this.p.length / 3 };
  }
}

// flat-shaded mesh of a convex shape given by planes
function convexMesh(P) {
  const V = [], eps = 1e-7;
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) for (let k = j + 1; k < P.length; k++) {
    const a = P[i], b = P[j], c = P[k];
    const bc = [b[1] * c[2] - b[2] * c[1], b[2] * c[0] - b[0] * c[2], b[0] * c[1] - b[1] * c[0]];
    const det = a[0] * bc[0] + a[1] * bc[1] + a[2] * bc[2]; if (Math.abs(det) < 1e-9) continue;
    const ca = [c[1] * a[2] - c[2] * a[1], c[2] * a[0] - c[0] * a[2], c[0] * a[1] - c[1] * a[0]];
    const ab = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const v = [0, 1, 2].map(q => (a[3] * bc[q] + b[3] * ca[q] + c[3] * ab[q]) / det);
    if (P.every(p => p[0] * v[0] + p[1] * v[1] + p[2] * v[2] <= p[3] + 1e-6) && !V.some(w => Math.abs(w[0] - v[0]) + Math.abs(w[1] - v[1]) + Math.abs(w[2] - v[2]) < 1e-6)) V.push(v);
  }
  const m = new MB();
  for (const p of P) {
    const on = V.filter(v => Math.abs(p[0] * v[0] + p[1] * v[1] + p[2] * v[2] - p[3]) < 1e-5);
    if (on.length < 3) continue;
    const c = [0, 1, 2].map(q => on.reduce((t, v) => t + v[q], 0) / on.length);
    const t = Math.abs(p[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = [p[1] * t[2] - p[2] * t[1], p[2] * t[0] - p[0] * t[2], p[0] * t[1] - p[1] * t[0]], ul = Math.hypot(...u); u.forEach((x, q) => (u[q] = x / ul));
    const w = [p[1] * u[2] - p[2] * u[1], p[2] * u[0] - p[0] * u[2], p[0] * u[1] - p[1] * u[0]];
    on.sort((A, B) => Math.atan2((A[0] - c[0]) * w[0] + (A[1] - c[1]) * w[1] + (A[2] - c[2]) * w[2], (A[0] - c[0]) * u[0] + (A[1] - c[1]) * u[1] + (A[2] - c[2]) * u[2])
      - Math.atan2((B[0] - c[0]) * w[0] + (B[1] - c[1]) * w[1] + (B[2] - c[2]) * w[2], (B[0] - c[0]) * u[0] + (B[1] - c[1]) * u[1] + (B[2] - c[2]) * u[2]));
    for (let q = 1; q + 1 < on.length; q++) {
      const A = on[0], B = on[q], C = on[q + 1];
      const nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
      if (Math.hypot(nx, ny, nz) < eps) continue;
      if (nx * p[0] + ny * p[1] + nz * p[2] < 0) m.ftri(A, C, B); else m.ftri(A, B, C);
    }
  }
  return m.done();
}
// a surface of revolution about Y: prof = [[r, y, nr, ny], …] from bottom to top
function lathe(m, prof, seg) {
  const base = m.p.length / 3;
  for (let s = 0; s <= seg; s++) {
    const a = 2 * Math.PI * s / seg, c = Math.cos(a), sn = Math.sin(a);
    for (const [r, y, nr, ny] of prof) m.v(r * c, y, r * sn, nr * c, ny, nr * sn);
  }
  const L = prof.length;
  for (let s = 0; s < seg; s++) for (let i = 0; i + 1 < L; i++) {
    const a = base + s * L + i, b = a + L;
    if (prof[i][0] < 1e-9 && prof[i + 1][0] < 1e-9) continue;
    m.tri(a, a + 1, b + 1); m.tri(a, b + 1, b);
  }
}
const arc = (cx, cy, R, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + R * Math.cos(a), cy + R * Math.sin(a), Math.cos(a), Math.sin(a)]; });

function polyhedron(V, F, scale) {
  const m = new MB();
  // centre-outward orientation check so every face points out
  for (const f of F) {
    const A = V[f[0]].map(c => c * scale), B = V[f[1]].map(c => c * scale), C = V[f[2]].map(c => c * scale);
    const cx = A[0] + B[0] + C[0], cy = A[1] + B[1] + C[1], cz = A[2] + B[2] + C[2];
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * cx + ny * cy + nz * cz < 0) m.ftri(A, C, B); else m.ftri(A, B, C);
  }
  return m.done();
}

export function buildMesh(id, detail = 16, edge = curEdge) {
  if (SHAPE_IDS.includes(id)) { const s = getShape(id); return s ? shapeMesh(s) : buildMesh('box'); }
  const seg = Math.max(4, Math.round(detail));
  const m = new MB(), e = edgeOf(edge), ae = Math.max(2, Math.round(seg / 4)); // arc steps for a rounded edge
  if (WIRE_IDS.includes(id)) { // round bars + a ball at every corner
    const r = curWire, S = wireSegments(id, r), sides = Math.max(6, Math.min(12, Math.round(seg / 2)));
    const nodes = [];
    for (const [a, b] of S) {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), z = d.map(x => x / L);
      const t = Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      let u = [z[1] * t[2] - z[2] * t[1], z[2] * t[0] - z[0] * t[2], z[0] * t[1] - z[1] * t[0]]; const ul = Math.hypot(...u); u = u.map(x => x / ul);
      const v = [z[1] * u[2] - z[2] * u[1], z[2] * u[0] - z[0] * u[2], z[0] * u[1] - z[1] * u[0]];
      const base = m.p.length / 3;
      for (let k = 0; k <= sides; k++) {
        const ang = 2 * Math.PI * k / sides, c = Math.cos(ang), sn = Math.sin(ang), nn = [u[0] * c + v[0] * sn, u[1] * c + v[1] * sn, u[2] * c + v[2] * sn];
        m.v(a[0] + nn[0] * r, a[1] + nn[1] * r, a[2] + nn[2] * r, ...nn);
        m.v(b[0] + nn[0] * r, b[1] + nn[1] * r, b[2] + nn[2] * r, ...nn);
      }
      for (let k = 0; k < sides; k++) { const q = base + 2 * k; m.tri(q, q + 2, q + 1); m.tri(q + 1, q + 2, q + 3); }
      for (const p of [a, b]) if (!nodes.some(w => Math.abs(w[0] - p[0]) + Math.abs(w[1] - p[1]) + Math.abs(w[2] - p[2]) < 1e-6)) nodes.push(p);
    }
    const rings = Math.max(3, Math.round(sides / 2));
    for (const p of nodes) { // joint balls
      const base = m.p.length / 3;
      for (let i = 0; i <= rings; i++) {
        const th = Math.PI * i / rings, st = Math.sin(th), ct = Math.cos(th);
        for (let k = 0; k <= sides; k++) { const ph = 2 * Math.PI * k / sides, x = st * Math.cos(ph), z = st * Math.sin(ph); m.v(p[0] + x * r, p[1] + ct * r, p[2] + z * r, x, ct, z); }
      }
      for (let i = 0; i < rings; i++) for (let k = 0; k < sides; k++) { const a2 = base + i * (sides + 1) + k, b2 = a2 + sides + 1; m.tri(a2, a2 + 1, b2); m.tri(a2 + 1, b2 + 1, b2); }
    }
    // keep each triangle facing out: flip any whose normal points against its vertex normals
    for (let t = 0; t < m.i.length; t += 3) {
      const [i0, i1, i2] = [m.i[t], m.i[t + 1], m.i[t + 2]], P = q => [m.p[q * 3], m.p[q * 3 + 1], m.p[q * 3 + 2]], A = P(i0), B = P(i1), C = P(i2);
      const nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
      const vn = [0, 1, 2].map(q => m.n[i0 * 3 + q] + m.n[i1 * 3 + q] + m.n[i2 * 3 + q]);
      if (nx * vn[0] + ny * vn[1] + nz * vn[2] < 0) { m.i[t + 1] = i2; m.i[t + 2] = i1; }
    }
    return m.done();
  }
  if (id === 'hopper') {
    for (const b of hopperParts()) {
      const c = Math.cos(b.ang), s = Math.sin(b.ang), T = ([x, y, z]) => [c * x + s * z, y, -s * x + c * z]; // ring frame → shape
      const [cx, cy, cz] = b.c, [hx, hy, hz] = b.h;
      const P = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map(([i, j, k]) => T([cx + i * hx, cy + j * hy, cz + k * hz]));
      for (const f of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]]) { m.ftri(P[f[0]], P[f[1]], P[f[2]]); m.ftri(P[f[0]], P[f[2]], P[f[3]]); }
    }
    return m.done();
  }
  switch (id) {
    case 'cbox': case 'hex': case 'wedge': case 'isocorner': return convexMesh(convexPlanes(id, e));
    case 'rbox': {
      // every face as a grid that is dense near its edges, pushed out onto the rounded surface
      const h = 0.5 - e, cs = [];
      for (let i = 0; i <= ae; i++) cs.push(-0.5 + e * i / ae);
      for (let i = 0; i <= ae; i++) cs.push(h + e * i / ae);
      const n = cs.length;
      for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
        const b0 = m.p.length / 3, a1 = (ax + 1) % 3, a2 = (ax + 2) % 3;
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const v = [0, 0, 0]; v[ax] = 0.5 * sg; v[a1] = cs[i]; v[a2] = cs[j];
          const inn = v.map(x => Math.max(-h, Math.min(h, x))), d = v.map((x, q) => x - inn[q]), l = Math.hypot(...d) || 1;
          const nn = d.map(x => x / l);
          m.v(inn[0] + nn[0] * e, inn[1] + nn[1] * e, inn[2] + nn[2] * e, nn[0], nn[1], nn[2]);
        }
        for (let i = 0; i + 1 < n; i++) for (let j = 0; j + 1 < n; j++) {
          const a = b0 + i * n + j, b = a + n;
          if (sg > 0) { m.tri(a, b, b + 1); m.tri(a, b + 1, a + 1); } else { m.tri(a, b + 1, b); m.tri(a, a + 1, b + 1); }
        }
      }
      return m.done();
    }
    case 'rcyl': {
      const c = 0.5 - e;
      const prof = [[0, -0.5, 0, -1], [c, -0.5, 0, -1], ...arc(c, -c, e, -Math.PI / 2, 0, ae), ...arc(c, c, e, 0, Math.PI / 2, ae), [c, 0.5, 0, 1], [0, 0.5, 0, 1]];
      lathe(m, prof, seg); return m.done();
    }
    case 'capsule': {
      const R = CAPSULE_R, h = 0.5 - R, k = Math.max(3, Math.round(seg / 4));
      const prof = [...arc(0, -h, R, -Math.PI / 2, 0, k), ...arc(0, h, R, 0, Math.PI / 2, k)];
      prof[0][0] = 0; prof[prof.length - 1][0] = 0;
      lathe(m, prof, seg); return m.done();
    }
    case 'box': m.box(-.5, -.5, -.5, .5, .5, .5); return m.done();
    case 'plate': m.box(-.5, -PLATE_T / 2, -.5, .5, PLATE_T / 2, .5); return m.done();
    case 'sphere': {
      const rings = Math.max(3, Math.round(seg / 2));
      for (let r = 0; r <= rings; r++) {
        const th = Math.PI * r / rings, st = Math.sin(th), ct = Math.cos(th);
        for (let s = 0; s <= seg; s++) {
          const ph = 2 * Math.PI * s / seg, x = st * Math.cos(ph), z = st * Math.sin(ph);
          m.v(.5 * x, .5 * ct, .5 * z, x, ct, z);
        }
      }
      for (let r = 0; r < rings; r++) for (let s = 0; s < seg; s++) {
        const a = r * (seg + 1) + s, b = a + seg + 1;
        if (r > 0) m.tri(a, a + 1, b);
        if (r < rings - 1) m.tri(a + 1, b + 1, b);
      }
      return m.done();
    }
    case 'cylinder':
    case 'cone': {
      const top = id === 'cone' ? 0 : .5;
      const slope = id === 'cone' ? .5 : 0; // normal y component for cone side
      const nl = Math.hypot(1, slope);
      for (let s = 0; s <= seg; s++) {
        const a = 2 * Math.PI * s / seg, x = Math.cos(a), z = Math.sin(a);
        m.v(.5 * x, -.5, .5 * z, x / nl, slope / nl, z / nl);
        m.v(top * x, .5, top * z, x / nl, slope / nl, z / nl);
      }
      for (let s = 0; s < seg; s++) { const a = 2 * s; m.tri(a, a + 1, a + 3); m.tri(a, a + 3, a + 2); }
      // caps
      const cb = m.v(0, -.5, 0, 0, -1, 0);
      const ring0 = m.p.length / 3;
      for (let s = 0; s < seg; s++) { const a = 2 * Math.PI * s / seg; m.v(.5 * Math.cos(a), -.5, .5 * Math.sin(a), 0, -1, 0); }
      for (let s = 0; s < seg; s++) m.tri(cb, ring0 + s, ring0 + (s + 1) % seg);
      if (top > 0) {
        const ct = m.v(0, .5, 0, 0, 1, 0);
        const ring1 = m.p.length / 3;
        for (let s = 0; s < seg; s++) { const a = 2 * Math.PI * s / seg; m.v(top * Math.cos(a), .5, top * Math.sin(a), 0, 1, 0); }
        for (let s = 0; s < seg; s++) m.tri(ct, ring1 + (s + 1) % seg, ring1 + s);
      }
      return m.done();
    }
    case 'torus': {
      const R = .35, r = .15, tub = Math.max(4, Math.round(seg / 2));
      for (let i = 0; i <= seg; i++) {
        const u = 2 * Math.PI * i / seg, cu = Math.cos(u), su = Math.sin(u);
        for (let j = 0; j <= tub; j++) {
          const v = 2 * Math.PI * j / tub, cv = Math.cos(v), sv = Math.sin(v);
          m.v((R + r * cv) * cu, r * sv, (R + r * cv) * su, cv * cu, sv, cv * su);
        }
      }
      for (let i = 0; i < seg; i++) for (let j = 0; j < tub; j++) {
        const a = i * (tub + 1) + j, b = a + tub + 1;
        m.tri(a, b, a + 1); m.tri(a + 1, b, b + 1);
      }
      return m.done();
    }
    case 'tetra':
      return polyhedron([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], [[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]], .5);
    case 'octa':
      return polyhedron([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
        [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]], .5);
    case 'icosa': {
      const t = (1 + Math.sqrt(5)) / 2;
      const V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
      const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
        [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
      return polyhedron(V, F, .5 / Math.hypot(1, t));
    }
    case 'frame': {
      const w = 2 * curWire, a = .5, b = .5 - w;
      // 4 edges along each axis
      for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
        const y0 = sy < 0 ? -a : b, z0 = sz < 0 ? -a : b;
        m.box(-a, y0, z0, a, y0 + w, z0 + w);
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x0 = sx < 0 ? -a : b, z0 = sz < 0 ? -a : b;
        m.box(x0, -b, z0, x0 + w, b, z0 + w);
      }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const x0 = sx < 0 ? -a : b, y0 = sy < 0 ? -a : b;
        m.box(x0, y0, -b, x0 + w, y0 + w, b);
      }
      return m.done();
    }
  }
  return buildMesh('box');
}
