// Isometric lattice sculptures — bars running only along the three cube axes, the way welded stainless "impossible"
// sculptures are built. Seen along the cube diagonal (the Isometric view), the axes are 120° apart, a cube's six-edge
// skew loop (its Petrie polygon) reads as a flat regular hexagon, three runs x, y, z read as a closed triangle (the
// impossible tribar: its ends are a whole diagonal apart in depth), and pieces in front of and behind each other
// appear to interlock.
//
// Patterns (all on the integer lattice; one lattice step = one unit). Every pattern uses the seed:
//  • rings:    hexagon frames (cube loops), several pushed out along the axes, optionally nested; Randomness varies
//              their sizes, positions and handedness by the seed;
//  • tribar:   impossible triangles — x, y, z runs whose ends meet only in the view; nested, alternating, jittered;
//  • walk:     one random lattice path, repeated by the diagonal's 3-fold turn (and the point mirror for 6-fold);
//  • hooks:    many short random hooks scattered round the centre, with the same symmetry (welded-lattice look);
//  • fractal:  a loop whose every edge is replaced, level after level, by a lattice motif; Randomness flips edges;
//  • hilbert:  the 3D Hilbert curve (one unbroken path through every cell of a 2ⁿ cube); Randomness turns and cuts it;
//  • truss:    edges of a cubic grid kept at random (by symmetry orbit), like a space frame.
// Every straight run becomes one bar.
import { mulberry32 } from './math.js';

export const ISO_DEFAULT = {
  on: false, pattern: 'rings', seed: 3, random: 0,
  size: 6, count: 3, offset: 2, nest: 0, flip: false,           // rings / tribar
  steps: 14, maxRun: 3, sym: 3, hooks: 8, hookLen: 3, spread: 6,  // walk / hooks
  base: 'hex', motif: 'FUFDF', levels: 2,                          // fractal
  order: 2,                                                         // hilbert
  grid: 4, keep: 0.35, shape: 'cube',                              // truss
  bar: 0.32, depth: 1, profile: 'square', corners: 'solid', colour: 'single', material: 'metal',
};
export const ISO_PATTERNS = [
  ['rings', 'Hexagon rings (interlocked)'], ['tribar', 'Impossible triangles'], ['walk', 'Symmetric lattice walk'],
  ['hooks', 'Scattered hooks (welded lattice)'], ['fractal', 'Fractal lattice curve'], ['hilbert', '3D Hilbert curve'],
  ['truss', 'Space frame (random grid)'],
];
export const ISO_MOTIFS = [
  ['FUFDF', 'Step (F U F D F)'], ['FUFFDF', 'Wide step (F U F F D F)'], ['FLFRFRFLF', 'Square wave (F L F R F R F L F)'],
  ['FUFLFDFRF', 'Corkscrew (F U F L F D F R F)'], ['FUFRFDFLF', 'Twisted corkscrew'], ['FFUFDFF', 'Notch (F F U F D F F)'],
  ['FUFLFFRFDF', 'Crank (F U F L F F R F D F)'],
];
export const ISO_BASES = [['hex', 'Hexagon (cube loop)'], ['tribar', 'Impossible triangle'], ['square', 'Square'], ['line', 'Single bar']];
export const ISO_SHAPES = [['cube', 'Cube'], ['octa', 'Octahedron'], ['hex', 'Hexagonal prism (along the diagonal)']];
export const ISO_PROFILES = [['square', 'Square tube'], ['flat', 'Flat bar (uses Depth)'], ['round', 'Round rod']];
export const ISO_CORNERS = [['solid', 'Solid (mitred look)'], ['notch', 'Notched (bars meet, corner open)'], ['open', 'Open (bars stop short)']];
export const ISO_COLOURS = [['single', 'Base colour'], ['axis', 'By direction (3 colours)'], ['path', 'Gradient along the paths'], ['piece', 'Gradient by piece'], ['depth', 'Gradient by depth (along the diagonal)']];
// which settings each pattern uses (the UI shows only these; Seed shows for all of them)
export const ISO_USES = {
  rings: ['size', 'count', 'offset', 'nest', 'flip', 'random'], tribar: ['size', 'count', 'offset', 'nest', 'flip', 'random'],
  walk: ['steps', 'maxRun', 'sym'], hooks: ['hooks', 'hookLen', 'maxRun', 'spread', 'sym'],
  fractal: ['base', 'motif', 'levels', 'sym', 'flip', 'random'], hilbert: ['order', 'random'], truss: ['grid', 'keep', 'shape', 'sym'],
};

const AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cyc = (p, k) => (k % 3 === 0 ? p : k % 3 === 1 ? [p[2], p[0], p[1]] : [p[1], p[2], p[0]]); // turn about (1,1,1)
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const neg = a => a.map(v => -v);

// the cube's Petrie hexagon: the six edges missing the two diagonal corners; each step turns 60° in the view
function hexLoop(c, s, flip) {
  const order = flip ? [2, 3, 1, 5, 0, 4] : [1, 3, 2, 4, 0, 5]; // +y −x +z −y +x −z  (flipped: +z −x +y −z +x −y)
  const pts = [add(c, AX[0], s)];
  for (const k of order) pts.push(add(pts[pts.length - 1], AX[k], s));
  return pts;
}
// impossible triangle: runs along x, y, z (or x, z, y); its two ends differ by s·(1,1,1), the view direction
// The path is marked `fake`. In the isometric view its two ends land on the same spot, so the near end's corner block
// hides the far one — and its face where the far bar should join shows instead. A small wedge of bar (see isoBars)
// covers that face; its cut sides lie along the view direction, so it reads as the start of the far bar.
function tribar(c, s, flip) {
  const order = flip ? [0, 2, 1] : [0, 1, 2], pts = [c];
  for (const k of order) pts.push(add(pts[pts.length - 1], AX[k], s));
  pts.fake = true;
  return pts;
}

// 3D Hilbert curve point for index i at `bits` per axis (Skilling's transposed-index algorithm)
function hilbert3(i, bits) {
  const X = [0, 0, 0];
  for (let b = 0; b < bits; b++) for (let d = 0; d < 3; d++) X[d] |= ((i >> (b * 3 + (2 - d))) & 1) << b;
  const N = 2 << (bits - 1);
  let t = X[2] >> 1;
  for (let k = 2; k > 0; k--) X[k] ^= X[k - 1];
  X[0] ^= t;
  for (let Q = 2; Q !== N; Q <<= 1) {
    const P = Q - 1;
    for (let k = 2; k >= 0; k--) {
      if (X[k] & Q) X[0] ^= P;
      else { t = (X[0] ^ X[k]) & P; X[0] ^= t; X[k] ^= t; }
    }
  }
  return X;
}

const symCount = sym => ((sym | 0) >= 6 ? 6 : (sym | 0) >= 3 ? 3 : 1);
function symCopies(pts, sym) {
  const out = [], n = symCount(sym);
  for (let k = 0; k < (n >= 3 ? 3 : 1); k++) {
    out.push(pts.map(q => cyc(q, k)));
    if (n >= 6) out.push(pts.map(q => cyc(neg(q), k))); // + the point mirror: six-fold in projection
  }
  return out;
}

// Each pattern returns pieces: arrays of lattice points (polylines). Piece index → colour by piece.
export function isoPaths(p) {
  p = Object.assign({}, ISO_DEFAULT, p);
  const rng = mulberry32(((p.seed | 0) * 2654435761) >>> 0), R = Math.max(0, Math.min(1, +p.random || 0));
  const ri = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1)); // integer in [lo, hi]
  const paths = [], pat = p.pattern;
  if (pat === 'rings' || pat === 'tribar') {
    const s = Math.max(1, p.size | 0), n = Math.max(1, Math.min(12, p.count | 0)), off = +p.offset || 0;
    const nest = Math.max(0, Math.min(6, p.nest | 0)), shape = pat === 'rings' ? hexLoop : tribar;
    for (let i = 0; i < n; i++) {
      // piece i: pushed out along axis i mod 3 by `offset` (further for later rounds); Randomness jitters it
      const k = i % 3, round = Math.floor(i / 3);
      let o = n === 1 ? [0, 0, 0] : cyc([off * (round + 1), -round * off, 0], k);
      let si = s, flip = p.flip !== (round % 2 === 1);
      if (R > 0) {
        const j = Math.round(R * s * 0.5), jo = Math.round(R * (off + 2));
        si = Math.max(1, s + ri(-j, j));
        o = o.map(v => v + ri(-jo, jo));
        if (rng() < R * 0.5) flip = !flip;
      }
      for (let q = 0; q <= nest; q++) {
        // nested copies. Hexagons: smaller by 2 each, shifted along the diagonal so they share the centre in the view,
        // turning alternate ways. Triangles: smaller by 3 each, the same way round, centred inside the one before
        const tri = pat === 'tribar', sq = si - (tri ? 3 : 2) * q;
        if (sq < 1) break;
        const c0 = o.map(v => Math.round(v - si / 2));
        const c = tri ? add(c0, flip ? [1, -1, 0] : [1, 0, -1], q) : c0.map(v => v + q);
        paths.push(shape(c, sq, tri ? flip : flip !== (q % 2 === 1)));
      }
    }
  } else if (pat === 'walk' || pat === 'hooks') {
    const mr = Math.max(1, p.maxRun | 0);
    const walk = (start, N) => {
      let pos = start, last = -1;
      const pts = [pos];
      for (let i = 0; i < N; i++) {
        let k; do { k = Math.floor(rng() * 6); } while (last >= 0 && (k === last || k === (last + 3) % 6));
        pos = add(pos, AX[k], 1 + Math.floor(rng() * mr)); pts.push(pos); last = k;
      }
      return pts;
    };
    if (pat === 'walk') paths.push(...symCopies(walk([1, 0, 0], Math.max(2, p.steps | 0)), p.sym));
    else {
      const sp = Math.max(1, p.spread | 0);
      for (let h = 0; h < Math.max(1, p.hooks | 0); h++) {
        const start = [ri(-sp, sp), ri(-sp, sp), ri(-sp, sp)];
        paths.push(...symCopies(walk(start, Math.max(2, p.hookLen | 0)), p.sym));
      }
    }
  } else if (pat === 'fractal') {
    // base loop, then each edge → the motif, scaled down by its length, turned to the edge's frame
    const motif = String(p.motif || 'FUFDF').toUpperCase().replace(/[^FBUDLR]/g, '') || 'F';
    const net = [...motif].reduce((n, ch) => n + (ch === 'F' ? 1 : ch === 'B' ? -1 : 0), 0);
    const L = Math.max(0, Math.min(5, p.levels | 0)), m = Math.max(2, net);
    const S = Math.pow(m, L); // base edge length in finest steps
    let base = p.base === 'square' ? [[0, 0, 0], [S, 0, 0], [S, S, 0], [0, S, 0], [0, 0, 0]]
      : p.base === 'line' ? [[0, 0, 0], [S, 0, 0]] : p.base === 'tribar' ? tribar([0, 0, 0], S, p.flip) : hexLoop([0, 0, 0], S, p.flip);
    // the turtle frame of an edge: forward along it, up a perpendicular that turns 90° each level (so it goes 3D);
    // Randomness flips or turns some edges' motif (the seed picks which)
    const expand = (pts, lev) => {
      const out = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]);
        const f = d.map(v => Math.sign(v)), step = len / m;
        let up = Math.abs(f[1]) ? [0, 0, 1] : [0, 1, 0];
        if ((lev + i) % 2) up = neg(cross(f, up));
        if (R > 0 && rng() < R * 0.5) up = neg(up);
        if (R > 0 && rng() < R * 0.25) up = cross(f, up);
        const left = cross(up, f), mv = { F: f, B: neg(f), U: up, D: neg(up), L: left, R: neg(left) };
        let q = a;
        for (const ch of motif) { q = add(q, mv[ch], step); out.push(q); }
      }
      return out;
    };
    const fake = !!base.fake;
    for (let l = 0; l < L; l++) base = expand(base, l);
    base.fake = fake;
    paths.push(...symCopies(base, p.sym).map(q => { q.fake = fake; return q; }));
  } else if (pat === 'hilbert') {
    const bits = Math.max(1, Math.min(4, p.order | 0)), n = 1 << (3 * bits), pts = [];
    for (let i = 0; i < n; i++) pts.push(hilbert3(i, bits));
    if (R > 0) {
      // Randomness: the seed turns and mirrors the curve, then cuts it into pieces at random
      const k = ri(0, 2), mir = [rng() < 0.5 ? -1 : 1, rng() < 0.5 ? -1 : 1, 1];
      const P = pts.map(q => cyc(q.map((v, j) => v * mir[j]), k)), pieces = [];
      let cur = [P[0]];
      for (let i = 1; i < P.length; i++) {
        if (rng() < R * 0.08 && cur.length > 2) { pieces.push(cur); cur = [P[i]]; } else cur.push(P[i]);
      }
      pieces.push(cur);
      paths.push(...pieces.filter(q => q.length > 1));
    } else paths.push(pts);
  } else if (pat === 'truss') {
    // grid edges inside the region, kept by symmetry orbit (3-fold turn about the diagonal, + point mirror for 6)
    const n = Math.max(1, Math.min(8, p.grid | 0)), h = n / 2, keep = Math.max(0, Math.min(1, +p.keep || 0));
    const inside = q => {
      const x = q[0] - h, y = q[1] - h, z = q[2] - h;
      if (p.shape === 'octa') return Math.abs(x) + Math.abs(y) + Math.abs(z) <= h * 1.5 + 1e-9;
      if (p.shape === 'hex') { const s = (x + y + z) / 3, a = x - s, b = y - s, c = z - s; return Math.max(Math.abs(a - b), Math.abs(b - c), Math.abs(c - a)) <= h * 1.2 + 1e-9; }
      return true;
    };
    const decided = new Map(), edges = [];
    const key = (a, b) => { const A = a.join(','), B = b.join(','); return A < B ? A + '|' + B : B + '|' + A; };
    const centre = q => q.map(v => v - h), back = q => q.map(v => v + h);
    for (let x = 0; x <= n; x++) for (let y = 0; y <= n; y++) for (let z = 0; z <= n; z++) for (let d = 0; d < 3; d++) {
      const a = [x, y, z], b = add(a, AX[d]);
      if (b[d] > n || !inside(a) || !inside(b)) continue;
      const k0 = key(a, b);
      if (decided.has(k0)) { if (decided.get(k0)) edges.push([a, b]); continue; }
      const on = rng() < keep;
      for (const tr of symCopies([centre(a), centre(b)], p.sym)) decided.set(key(back(tr[0]), back(tr[1])), on); // whole orbit alike
      if (on) edges.push([a, b]);
    }
    paths.push(...edges);
  }
  return paths;
}

// an impossible closure: the path's ends differ by ±n·(1,1,1). Returns { at: the near end, bar: 'first' | 'last' — the
// bar ending there, drop: the axis whose + face the far end hides inside its bar (−1: none, nothing to cover) }, or null
function closure(P) {
  const S = P[0], E = P[P.length - 1], D = E.map((v, i) => v - S[i]);
  if (P.length < 3 || D[0] === 0 || D[0] !== D[1] || D[1] !== D[2]) return null;
  const dir = (p, q) => { const d = q.map((v, i) => v - p[i]), k = d.findIndex(v => v !== 0); return { k, s: Math.sign(d[k]) }; };
  if (D[0] > 0) { const d1 = dir(S, P[1]); return { at: E, bar: 'last', drop: d1.s > 0 ? d1.k : -1 }; } // the end is nearer
  const dl = dir(P[P.length - 2], E); // the start is nearer: the far end's bar leaves it along −dl
  return { at: S, bar: 'first', drop: dl.s < 0 ? dl.k : -1 };
}

// the bars: merge straight runs, drop duplicates; returns [{ a, b, axis, t (along all paths), piece (0..1),
// joint ({ q, drop } — an impossible closure's near corner, see closure()) }]
export function isoBars(paths) {
  const bars = [], seen = new Set();
  const total = paths.reduce((n, P) => n + P.length - 1, 0) || 1;
  let idx = 0;
  paths.forEach((P, pi) => {
    const cl = P.fake ? closure(P) : null;
    let i = 0;
    while (i < P.length - 1) {
      const a = P[i], d0 = P[i + 1].map((v, j) => Math.sign(v - a[j]));
      let j = i + 1;
      while (j < P.length - 1 && P[j + 1].every((v, k) => Math.sign(v - P[j][k]) === d0[k])) j++;
      const b = P[j];
      if (!d0.every(v => v === 0)) {
        const key = [a, b].map(q => q.join(',')).sort().join('|');
        if (!seen.has(key)) {
          seen.add(key);
          const hit = cl && cl.drop >= 0 && (cl.bar === 'last' ? j === P.length - 1 : i === 0);
          bars.push({ a, b, axis: d0.findIndex(v => v !== 0), t: (idx + (j - i) / 2) / total, piece: pi / Math.max(1, paths.length - 1),
            joint: hit ? { q: cl.at, drop: cl.drop } : null });
        }
      }
      idx += j - i; i = j;
    }
  });
  return bars;
}
