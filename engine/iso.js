// Isometric lattice sculptures — square-section bars running only along the three cube axes, the way welded
// stainless "impossible" sculptures are built. Seen along the cube diagonal (the Isometric view), the axes are 120°
// apart, a cube's six-edge skew loop (its Petrie polygon) reads as a flat regular hexagon, and pieces that pass
// in front of or behind each other appear to interlock.
//
// Patterns (all on the integer lattice; one lattice step = one unit):
//  • rings:   skew-hexagon frames (the cube loop above), several of them turned about the diagonal and offset;
//  • walk:    a random lattice path, repeated by the diagonal's 3-fold turn (and mirrored for 6-fold) — snowflakes;
//  • fractal: a closed lattice loop whose every edge is replaced, level after level, by a scaled lattice motif.
// Every straight run becomes one box, lengthened by the bar width so corners close up solid like mitred tube.
import { mulberry32 } from './math.js';

export const ISO_DEFAULT = {
  on: false, pattern: 'rings', seed: 3, size: 6, count: 3, offset: 2, flip: false, steps: 14, maxRun: 3, sym: 3,
  base: 'hex', motif: 'FUFDF', levels: 2, bar: 0.32, colour: 'single', material: 'metal',
};
export const ISO_PATTERNS = [['rings', 'Hexagon rings (interlocked)'], ['walk', 'Symmetric lattice walk'], ['fractal', 'Fractal lattice curve']];
export const ISO_MOTIFS = [
  ['FUFDF', 'Step (F U F D F)'], ['FUFFDF', 'Wide step (F U F F D F)'], ['FLFRFRFLF', 'Square wave (F L F R F R F L F)'],
  ['FUFLFDFRF', 'Corkscrew (F U F L F D F R F)'], ['FUFRFDFLF', 'Twisted corkscrew'],
];
export const ISO_BASES = [['hex', 'Hexagon (cube loop)'], ['square', 'Square'], ['line', 'Single bar']];
export const ISO_COLOURS = [['single', 'Base colour'], ['axis', 'By direction (3 colours)'], ['path', 'Gradient along the paths']];

const AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cyc = (p, k) => (k % 3 === 0 ? p : k % 3 === 1 ? [p[2], p[0], p[1]] : [p[1], p[2], p[0]]); // turn about (1,1,1)
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// skew hexagon: the six cube edges that miss the two diagonal corners (the cube's Petrie polygon). Along the
// diagonal each step turns 60°, so it reads as a flat regular hexagon. c is the cube's low corner, s its side.
function hexLoop(c, s, flip) {
  const order = flip ? [2, 3, 1, 5, 0, 4] : [1, 3, 2, 4, 0, 5]; // +y −x +z −y +x −z  (flipped: +z −x +y −z +x −y)
  const pts = [add(c, AX[0], s)];
  for (const k of order) pts.push(add(pts[pts.length - 1], AX[k], s));
  return pts;
}

// each pattern returns polylines (arrays of lattice points); t on every point for the gradient
export function isoPaths(p) {
  p = Object.assign({}, ISO_DEFAULT, p);
  const rng = mulberry32(((p.seed | 0) * 2654435761) >>> 0), paths = [];
  const symCopies = (pts, sym) => {
    const out = [];
    for (let k = 0; k < (sym >= 3 ? 3 : 1); k++) {
      out.push(pts.map(q => cyc(q, k)));
      if (sym >= 6) out.push(pts.map(q => cyc([-q[0], -q[1], -q[2]], k))); // + the point mirror: six-fold in projection
    }
    return out;
  };
  if (p.pattern === 'rings') {
    const s = Math.max(1, p.size | 0), n = Math.max(1, Math.min(12, p.count | 0)), off = +p.offset || 0;
    for (let i = 0; i < n; i++) {
      // ring i: the same cube loop, its cube pushed out along axis i mod 3 by `offset` (further for later rounds)
      const k = i % 3, round = Math.floor(i / 3), o = cyc([off * (round + 1), -round * off, 0], k);
      const c = o.map(v => Math.round(v - s / 2));
      paths.push(hexLoop(c, s, p.flip !== (round % 2 === 1)));
    }
  } else if (p.pattern === 'walk') {
    // random lattice walk from near the centre: never straight back, runs of 1..maxRun
    let pos = [1, 0, 0], last = -1;
    const pts = [pos], N = Math.max(2, p.steps | 0), mr = Math.max(1, p.maxRun | 0);
    for (let i = 0; i < N; i++) {
      let k; do { k = Math.floor(rng() * 6); } while (last >= 0 && (k === last || k === (last + 3) % 6));
      pos = add(pos, AX[k], 1 + Math.floor(rng() * mr)); pts.push(pos); last = k;
    }
    paths.push(...symCopies(pts, p.sym | 0));
  } else {
    // fractal: base loop, then each edge → the motif, scaled down by its length, turned to the edge's frame
    const motif = String(p.motif || 'FUFDF').toUpperCase().replace(/[^FBUDLR]/g, '');
    const net = [...motif].reduce((n, ch) => n + (ch === 'F' ? 1 : ch === 'B' ? -1 : 0), 0);
    const L = Math.max(0, Math.min(5, p.levels | 0)), m = Math.max(2, net);
    const S = Math.pow(m, L); // base edge length in finest steps
    let base = p.base === 'square' ? [[0, 0, 0], [S, 0, 0], [S, S, 0], [0, S, 0], [0, 0, 0]]
      : p.base === 'line' ? [[0, 0, 0], [S, 0, 0]] : hexLoop([0, 0, 0], S, p.flip);
    // the turtle frame of an edge: forward along it, up a fixed perpendicular that turns 90° each level (so it goes 3D)
    const expand = (pts, lev) => {
      const out = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]);
        const f = d.map(v => Math.sign(v)), step = len / m;
        let up = Math.abs(f[1]) ? [0, 0, 1] : [0, 1, 0];
        if ((lev + i) % 2) up = cross(f, up).map(v => -v);
        const left = cross(up, f), mv = { F: f, B: f.map(v => -v), U: up, D: up.map(v => -v), L: left, R: left.map(v => -v) };
        let q = a;
        for (const ch of motif) { q = add(q, mv[ch], step); out.push(q); }
      }
      return out;
    };
    for (let l = 0; l < L; l++) base = expand(base, l);
    paths.push(...symCopies(base, p.sym | 0).slice(0, p.base === 'line' ? 6 : (p.sym | 0) >= 3 ? (p.sym >= 6 ? 6 : 3) : 1));
  }
  return paths;
}

// the bars: merge straight runs, drop duplicates; returns [{ a, b, axis, t }]
export function isoBars(paths) {
  const bars = [], seen = new Set();
  const total = paths.reduce((n, P) => n + P.length - 1, 0) || 1;
  let idx = 0;
  for (const P of paths) {
    let i = 0;
    while (i < P.length - 1) {
      const a = P[i], d0 = P[i + 1].map((v, j) => Math.sign(v - a[j]));
      let j = i + 1;
      while (j < P.length - 1 && P[j + 1].every((v, k) => Math.sign(v - P[j][k]) === d0[k])) j++;
      const b = P[j];
      if (!d0.every(v => v === 0)) {
        const key = [a, b].map(q => q.join(',')).sort().join('|');
        if (!seen.has(key)) { seen.add(key); bars.push({ a, b, axis: d0.findIndex(v => v !== 0), t: (idx + (j - i) / 2) / total }); }
      }
      idx += j - i; i = j;
    }
  }
  return bars;
}
