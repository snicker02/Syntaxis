// Syntaxis — detail pass ("gizmology" / greebles): small parts on the faces of the boxes after the structure is grown.
// The face layouts follow Brad's Greeb map engines, built here in 3D from the ordinary primitives, so both renderers,
// the solid mesh and every export see real geometry:
//   panels   — recursive grid split into raised plates, inset micro-plates, vents, blocks and bolted hatches (Classic Grid)
//   pipes    — pipe runs on stand-offs with flanges, elbows, T-branches, valves and caps (Tech-Pipe Conduit)
//   conduits — orthogonal wiring walks with joints and end pins (Wyre Circuit)
//   chip     — shallow die panels with bus lanes, transistor cells and vias (Silicon Wafer)
//   hex      — a honeycomb of round pads with raised centres (Nano Hex-Lattice)
//   radial   — dish modules: discs, concentric rings, spokes and a hub (Radial Panels / Overlapping Circles)
//   rooftop  — masts, dishes, tanks, AC units and vent stacks
//   ribs     — trench ribs with heavy frames, stringers and braces (the Star Destroyer trench)
//   scatter  — kitbash: mixed primitives scattered and turned (Mixed Geometry Scatter)
//   branches — branching circuit traces with glowing tips (Fractal Branch Network)
//   isoblocks, isostairs, isocubes — isometric greebles: cubes, stepped ziggurats, stairs, cube and hexagon frames,
//              all snapped to a cubic grid and only ever along the face's three axes, so in the isometric view they
//              read like the sculptures they sit on
//   meander  — Greek key bands between two borders
//   grille   — two layers of crossed bars in a frame
//   bricks   — brick courses, half-bond, with some bricks proud or missing
//   rivets   — riveted plates: seams and rows of rivets along the plate edges
//   portholes, arms, cables, railings, fans, tanks, signs — machinery: glass portholes and round hatches, jointed robot
//              arms, sagging cables, balconies and ladders, fans and turbine discs, banded tanks, signboards with
//              hazard stripes; Accent paints some of their parts red, cream, blue or ochre
//   mixed    — each face (or each block) picks one; isomix picks among the box-only, on-axis styles; machine among
//              the machinery and the plating it sits on
// Sizes are absolute (relative to the whole structure), so detail keeps one scale across big and small blocks — the
// sense of scale greebles exist for. A part budget stops the count running away; the biggest blocks are detailed first.
// MIT © 2026 Brad Stefanov (snicker02)

import { hexToRgb, mulberry32 } from './math.js';
import { PRIMS, PLATE_T, buildMesh, PRIM_INDEX, getEdge, CAPSULE_R } from './meshes.js';

export const GIZ_STYLES = [['mixed', 'Mixed'], ['custom', 'My mix (checklist)'], ['panels', 'Panels (grid plates)'], ['pipes', 'Pipes'], ['conduits', 'Conduits (wiring)'], ['chip', 'Chip (silicon die)'],
  ['hex', 'Hex pads'], ['radial', 'Radial (dishes & rings)'], ['rooftop', 'Rooftop (masts, dishes, tanks)'], ['ribs', 'Ribs & trusses'], ['scatter', 'Kitbash scatter'], ['branches', 'Branch circuits'],
  ['isomix', 'Isometric mix (on-axis boxes only)'], ['isoblocks', 'Isometric blocks (cubes & ziggurats)'], ['isostairs', 'Isometric stairs'], ['isocubes', 'Isometric cube & hexagon frames'],
  ['meander', 'Greek key (meander)'], ['grille', 'Grille (crossed bars)'], ['bricks', 'Bricks'], ['rivets', 'Riveted plates'],
  ['machine', 'Machine mix (portholes, arms, cables…)'], ['portholes', 'Portholes & round hatches'], ['arms', 'Robot arms & masts'], ['cables', 'Hanging cables'],
  ['railings', 'Balconies, railings & ladders'], ['fans', 'Fans & turbines'], ['tanks', 'Tanks & drums'], ['signs', 'Signboards & hazard stripes']];
// My mix: the single styles to tick, in groups (the mixes themselves aren't in it)
export const GIZ_GROUPS = [
  ['Plating & tech', ['panels', 'pipes', 'conduits', 'chip', 'hex', 'radial', 'rooftop', 'ribs', 'scatter', 'branches']],
  ['Machinery', ['portholes', 'arms', 'cables', 'railings', 'fans', 'tanks', 'signs']],
  ['Patterns', ['meander', 'grille', 'bricks', 'rivets']],
  ['Isometric', ['isoblocks', 'isostairs', 'isocubes']],
];
const MACHINE = new Set(['machine', 'portholes', 'arms', 'cables', 'railings', 'fans', 'tanks', 'signs']);
// accent paints (machinery): rust red, cream, blue-grey, ochre
const ACCENTS = [[0.62, 0.15, 0.11], [0.86, 0.81, 0.69], [0.22, 0.33, 0.42], [0.8, 0.58, 0.16]];
export const GIZ_DEFAULT = {
  on: false, style: 'mixed', density: 0.6, size: 0.25, height: 0.5, top: true, sides: true, bottom: false,
  shade: 0.25, mat: 'inherit', glow: 0.12, glowColor: '#3ad8ff', budget: 150000, seed: 1, perBlock: false,
  barFit: false, // isometric sculptures: size the detail from the bar width instead of the whole structure
  accent: 0.2,   // machinery: the share of parts painted in an accent colour
  styles: ['panels', 'pipes', 'portholes', 'tanks', 'railings'], // My mix: the ticked styles, each face picks one
  plating: true, // My mix: machinery sits on a layer of plating (as in Machine mix)
};
const MAT = { inherit: -1, matte: 1, glossy: 2, metal: 3, mirror: 4, glass: 5, glow: 6 };
const BOX = 0, SPHERE = 1, CYL = 2, CONE = 3, TORUS = 4, TETRA = 5, OCTA = 6, ICOSA = 7, PLATE = 9; // PRIMS order (meshes.js)
// shapes that take detail: boxes by their six faces, the rest through patches (below). Torus and frame don't.
const RBOX = PRIM_INDEX.rbox, CBOX = PRIM_INDEX.cbox, RCYL = PRIM_INDEX.rcyl, CAPS = PRIM_INDEX.capsule, HEX = PRIM_INDEX.hex, WEDGE = PRIM_INDEX.wedge;
const DETAILED = [BOX, SPHERE, CYL, CONE, TETRA, OCTA, ICOSA, PLATE, RBOX, CBOX, RCYL, CAPS, HEX, WEDGE];

// Flat faces of the polyhedra (unit-shape space): for each face the largest rectangle that fits its triangle —
// base on the longest edge, half the height, half the base wide.
const polyFaces = {};
function polyPatches(prim) {
  if (polyFaces[prim]) return polyFaces[prim];
  const m = buildMesh(PRIMS[prim].id, 8), P = m.pos, I = m.idx, byN = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const A = [P[I[t] * 3], P[I[t] * 3 + 1], P[I[t] * 3 + 2]], B = [P[I[t + 1] * 3], P[I[t + 1] * 3 + 1], P[I[t + 1] * 3 + 2]], C = [P[I[t + 2] * 3], P[I[t + 2] * 3 + 1], P[I[t + 2] * 3 + 2]];
    const e1 = sub(B, A), e2 = sub(C, A), nx = cross(e1, e2), area = len(nx) / 2;
    if (!(area > 1e-9)) continue;
    const nrm = nx.map(x => x / (2 * area)), key = nrm.map(x => Math.round(x * 1000)).join(',');
    const cur = byN.get(key); if (!cur || cur.area < area) byN.set(key, { A, B, C, nrm, area });
  }
  const out = [];
  for (const { A, B, C, nrm } of byN.values()) {
    // longest edge as the base
    let [a, b, c] = [[A, B, C], [B, C, A], [C, A, B]].sort((x, y) => len(sub(y[1], y[0])) - len(sub(x[1], x[0])))[0];
    const ab = sub(b, a), L = len(ab), ex = ab.map(x => x / L), t = dot(sub(c, a), ex), F = a.map((x, i) => x + ex[i] * t);
    const up = sub(c, F), h = len(up), ey = up.map(x => x / h);
    const mid = a.map((x, i) => (x + b[i] + 2 * F[i]) / 4 + ey[i] * h / 4);
    out.push({ c: mid, du: ex.map(x => x * L / 4), dv: ey.map(x => x * h / 4), n: nrm });
  }
  return (polyFaces[prim] = out);
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);

// groups: per-primitive instance arrays (16 floats each, world space); buckets: the generator's buckets to add to.
// Returns the number of parts added (and whether the budget stopped it).
// rects (optional): extra flat faces to cover — the floor and walls — each { c, n, u, v, hu, hv, color: [r,g,b], mat, key,
// clear: [x0, y0, x1, y1] (a footprint in face coordinates to leave bare) }. A big rect is tiled so each tile picks its style.
export function addDetail(groups, buckets, g, bounds, rects = null) {
  g = Object.assign({}, GIZ_DEFAULT, g || {});
  // every detailed shape's instances, copied (the buckets grow while we add), then sorted biggest first
  const src = DETAILED.map(p => (groups && groups[p] ? groups[p].slice() : new Float32Array(0)));
  const n = src.reduce((t, a) => t + a.length / 16, 0);
  if ((!n && !(rects && rects.length)) || !(bounds && bounds.radius > 0)) return { parts: 0, full: false };
  // detail unit: relative to the whole structure, or (an isometric sculpture's bars, unitAbs) to the bar width
  const U0 = Math.max(1e-6, g.unitAbs > 0 ? g.unitAbs * (+g.size || 0.25) / 0.25 : (+g.size || 0.25) * 0.1 * bounds.radius);
  const inset = Math.max(0, +g.endInset || 0); // isometric bars: keep detail off the ends, where the corners are
  let dens = Math.min(1, Math.max(0, +g.density)); // (Machine mix lowers it for the plating under the big parts)
  const budget = Math.max(0, +g.budget | 0);
  const glowRGB = hexToRgb(g.glowColor || '#3ad8ff');
  // biggest first, so a budget spends itself where detail shows
  const cand = new Uint32Array(n * 2), size = new Float32Array(n), order = new Uint32Array(n);
  { let q = 0; src.forEach((A, s2) => { for (let i = 0; i < A.length / 16; i++, q++) {
    const o = i * 16; cand[q * 2] = s2; cand[q * 2 + 1] = i; order[q] = q;
    size[q] = Math.max(Math.hypot(A[o], A[o + 1], A[o + 2]), Math.hypot(A[o + 4], A[o + 5], A[o + 6]), Math.hypot(A[o + 8], A[o + 9], A[o + 10]));
  } }); }
  order.sort((a, b) => size[b] - size[a]);
  let parts = 0, full = false;

  // ---- the current face (set per face below)
  let C, u, v, nn, hu, hv, U, H, rnd, col, mat, accOn = 0; // accOn: how much of the Accent share this face uses
  const put = (prim, ax, ay, az, bx, by, bz, cx, cy, cz, tx, ty, tz, rgb, m) => {
    if (parts >= budget) { full = true; return false; }
    buckets[prim].push([ax, ay, az, bx, by, bz, cx, cy, cz, tx, ty, tz], rgb[0], rgb[1], rgb[2], m);
    parts++; return true;
  };
  const at = (x, y, z) => [C[0] + u[0] * x + v[0] * y + nn[0] * z, C[1] + u[1] * x + v[1] * y + nn[1] * z, C[2] + u[2] * x + v[2] * y + nn[2] * z];
  const shadeCol = () => {
    // machinery faces: now and then an accent paint (only there, so the other styles keep their exact looks)
    if (accOn && rnd() < (+g.accent || 0) * accOn) { const a = ACCENTS[Math.floor(rnd() * ACCENTS.length)], f = 0.85 + 0.3 * rnd(); return [a[0] * f, a[1] * f, a[2] * f]; }
    const f = Math.max(0.15, 1 + (rnd() * 2 - 1) * g.shade); return [col[0] * f, col[1] * f, col[2] * f];
  };
  const glowPart = () => rnd() < g.glow;
  // a box w (along u) × d (along v) × h (along the normal), centred at x, y, sitting on z0
  const box = (x, y, w, d, z0, h, rgb = shadeCol(), m = mat) => {
    if (w <= 0 || d <= 0 || h <= 0) return true;
    const p = at(x, y, z0 + h / 2);
    return put(BOX, u[0] * w, u[1] * w, u[2] * w, v[0] * d, v[1] * d, v[2] * d, nn[0] * h, nn[1] * h, nn[2] * h, p[0], p[1], p[2], rgb, m);
  };
  // a cylinder lying along u (alongU) or v, radius r, length len, centred at x, y, resting z0 above the face
  const pipe = (x, y, len, r, z0, alongU, rgb, m = mat) => {
    const p = at(x, y, z0 + r), d = 2 * r;
    if (alongU) return put(CYL, nn[0] * d, nn[1] * d, nn[2] * d, u[0] * len, u[1] * len, u[2] * len, v[0] * d, v[1] * d, v[2] * d, p[0], p[1], p[2], rgb, m);
    return put(CYL, u[0] * d, u[1] * d, u[2] * d, v[0] * len, v[1] * len, v[2] * len, nn[0] * d, nn[1] * d, nn[2] * d, p[0], p[1], p[2], rgb, m);
  };
  // a cylinder standing on the face (pins, vias, bolts)
  const post = (x, y, r, h, z0, rgb = shadeCol(), m = mat) => {
    const p = at(x, y, z0 + h / 2), d = 2 * r;
    return put(CYL, v[0] * d, v[1] * d, v[2] * d, nn[0] * h, nn[1] * h, nn[2] * h, u[0] * d, u[1] * d, u[2] * d, p[0], p[1], p[2], rgb, m);
  };
  const ball = (x, y, r, z0, rgb, m = mat) => {
    const p = at(x, y, z0 + r), d = 2 * r;
    return put(SPHERE, u[0] * d, u[1] * d, u[2] * d, v[0] * d, v[1] * d, v[2] * d, nn[0] * d, nn[1] * d, nn[2] * d, p[0], p[1], p[2], rgb, m);
  };
  const glowBox = (x, y, w, d, z0, h) => box(x, y, w, d, z0, h, glowRGB, 6);
  // a squashed sphere (domes, dish bowls): radius r across, height h
  const dome = (x, y, r, h, z0, rgb = shadeCol(), m = mat) => {
    const p = at(x, y, z0 + h / 2), d = 2 * r;
    return put(SPHERE, u[0] * d, u[1] * d, u[2] * d, v[0] * d, v[1] * d, v[2] * d, nn[0] * h, nn[1] * h, nn[2] * h, p[0], p[1], p[2], rgb, m);
  };
  const cone = (x, y, r, h, z0, rgb = shadeCol(), m = mat) => {
    const p = at(x, y, z0 + h / 2), d = 2 * r;
    return put(CONE, v[0] * d, v[1] * d, v[2] * d, nn[0] * h, nn[1] * h, nn[2] * h, u[0] * d, u[1] * d, u[2] * d, p[0], p[1], p[2], rgb, m);
  };
  // a ring lying on the face (the torus mesh: outer radius ½, tube ⅓ of that); a round tube when h = 2R
  const ring = (x, y, R, z0, rgb = shadeCol(), m = mat) => {
    const h = 2 * R, p = at(x, y, z0 + 0.15 * h), d = 2 * R;
    return put(TORUS, v[0] * d, v[1] * d, v[2] * d, nn[0] * h, nn[1] * h, nn[2] * h, u[0] * d, u[1] * d, u[2] * d, p[0], p[1], p[2], rgb, m);
  };
  const solid = (prim, x, y, r, z0, rgb = shadeCol(), m = mat) => { // octa / tetra / anything unit-sized, resting on the face
    const p = at(x, y, z0 + r), d = 2 * r;
    return put(prim, u[0] * d, u[1] * d, u[2] * d, v[0] * d, v[1] * d, v[2] * d, nn[0] * d, nn[1] * d, nn[2] * d, p[0], p[1], p[2], rgb, m);
  };
  // turn the face frame by th about (x, y) while fn places parts (coordinates in fn are then relative to that point)
  const turned = (x, y, th, fn) => {
    const sC = C, su = u, sv = v, c = Math.cos(th), sn = Math.sin(th);
    C = at(x, y, 0);
    u = [su[0] * c + sv[0] * sn, su[1] * c + sv[1] * sn, su[2] * c + sv[2] * sn];
    v = [sv[0] * c - su[0] * sn, sv[1] * c - su[1] * sn, sv[2] * c - su[2] * sn];
    fn();
    C = sC; u = su; v = sv;
  };
  const inFace = (x, y, m = 0) => Math.abs(x) <= hu - m && Math.abs(y) <= hv - m;

  // recursive rectangle split (Greeb's Classic Grid), leaves handed to fn
  const split = (x0, y0, x1, y1, depth, minSide, maxDepth, fn) => {
    const w = x1 - x0, d = y1 - y0;
    if (depth >= maxDepth || w < 2 * minSide || d < 2 * minSide || (depth > 1 && rnd() < 0.18)) { fn(x0, y0, x1, y1, depth); return; }
    const t = 0.3 + rnd() * 0.4;
    if (w >= d) { const m = x0 + w * t; split(x0, y0, m, y1, depth + 1, minSide, maxDepth, fn); split(m, y0, x1, y1, depth + 1, minSide, maxDepth, fn); }
    else { const m = y0 + d * t; split(x0, y0, x1, m, depth + 1, minSide, maxDepth, fn); split(x0, m, x1, y1, depth + 1, minSide, maxDepth, fn); }
  };

  // ---- styles
  const panels = () => {
    const s = U * 0.12;
    split(-hu, -hv, hu, hv, 0, U, 7, (x0, y0, x1, y1) => {
      if (full || rnd() > 0.15 + dens * 0.85) return; // left flat: rest for the eye
      const w = x1 - x0 - 2 * s, d = y1 - y0 - 2 * s, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      if (w <= 0 || d <= 0) return;
      const k = rnd(), ph = H * (0.15 + 0.35 * rnd());
      if (k < 0.5) { // raised plate, sometimes a micro-plate on top
        box(cx, cy, w, d, 0, ph);
        if (rnd() < 0.4 && w > 2 * U && d > 2 * U) box(cx, cy, w * 0.7, d * 0.7, ph, ph * 0.6);
        if (glowPart() && w > U && d > U) glowBox(cx, cy, Math.min(w, d) * 0.18, Math.min(w, d) * 0.18, ph, ph * 0.25);
      } else if (k < 0.68) { // vent: slats across the long side
        const along = w >= d, len = along ? w : d, cross = along ? d : w, nS = Math.max(2, Math.min(14, Math.floor(cross / (U * 0.3))));
        const c = shadeCol();
        box(cx, cy, w, d, 0, ph * 0.3, c);
        for (let i = 0; i < nS; i++) {
          const o = -cross / 2 + (i + 0.5) * cross / nS;
          if (along) box(cx, cy + o, len * 0.92, cross / nS * 0.45, ph * 0.3, ph * 0.5, c); else box(cx + o, cy, cross / nS * 0.45, len * 0.92, ph * 0.3, ph * 0.5, c);
        }
      } else if (k < 0.84) { // a block standing up off the face
        const bw = w * (0.3 + 0.4 * rnd()), bd = d * (0.3 + 0.4 * rnd());
        box(cx, cy, bw, bd, 0, H * (0.6 + 0.9 * rnd()));
      } else { // bolted hatch
        box(cx, cy, w, d, 0, ph * 0.6);
        const br = Math.min(U * 0.07, Math.min(w, d) * 0.08), e = br * 2.2, c = shadeCol();
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) post(cx + sx * (w / 2 - e), cy + sy * (d / 2 - e), br, ph * 0.35, ph * 0.6, c);
        if (glowPart()) glowBox(cx, cy, Math.min(w, d) * 0.25, Math.min(w, d) * 0.06, ph * 0.6, ph * 0.15);
      }
    });
  };
  const pipes = () => {
    const runs = Math.max(1, Math.min(12, Math.round(dens * Math.max(hu, hv) * 2 / U * 0.45)));
    for (let k = 0; k < runs && !full; k++) {
      const alongU = (hu >= hv) ? rnd() < 0.75 : rnd() < 0.25, L = alongU ? hu : hv, W = alongU ? hv : hu;
      const r = Math.min(W * 0.4, U * (0.1 + 0.22 * rnd())), z0 = r * 0.5;
      if (r <= 0) continue;
      const off = (rnd() * 2 - 1) * (W - r * 1.6), len = 2 * L * (0.45 + 0.55 * rnd()), c0 = -L + len / 2 + rnd() * (2 * L - len);
      const P = t => (alongU ? [t, off] : [off, t]), c = shadeCol();
      const [px, py] = P(c0);
      pipe(px, py, len, r, z0, alongU, c);
      // stand-offs under the run
      const nSup = Math.max(1, Math.floor(len / (U * 2)));
      for (let i = 0; i < nSup; i++) { const [sx, sy] = P(c0 - len / 2 + (i + 0.5) * len / nSup); box(sx, sy, alongU ? r * 0.6 : r * 2.2, alongU ? r * 2.2 : r * 0.6, 0, z0 + r * 0.3); }
      // elbows / caps at the ends
      for (const e of [-1, 1]) { const [ex, ey] = P(c0 + e * len / 2); ball(ex, ey, r * 1.2, z0 - r * 0.2, c); }
      if (rnd() < 0.5) { const nf = 1 + Math.floor(rnd() * 3); for (let f = 0; f < nf; f++) { const [fx, fy] = P(c0 + (rnd() - 0.5) * len * 0.8); pipe(fx, fy, r * 0.6, r * 1.5, z0 - r * 0.5, alongU, shadeCol()); } }
      if (rnd() < 0.3) { // T-branch across the face
        const t = c0 + (rnd() - 0.5) * len * 0.6, [jx, jy] = P(t), bl = Math.min(W - Math.abs(off), U * (1 + 3 * rnd())), sgn = (off > 0 ? -1 : 1);
        ball(jx, jy, r * 1.45, z0 - r * 0.45, c);
        if (bl > r * 2) {
          const br = r * 0.7, [bx, by] = alongU ? [jx, jy + sgn * bl / 2] : [jx + sgn * bl / 2, jy];
          pipe(bx, by, bl, br, z0 + r - br, !alongU, c);
          const [qx, qy] = alongU ? [jx, jy + sgn * bl] : [jx + sgn * bl, jy];
          ball(qx, qy, br * 1.15, z0 + r - br * 1.15, c);
        }
      }
      if (rnd() < 0.25) { // valve at one end
        const [vx, vy] = P(c0 + (rnd() < 0.5 ? -1 : 1) * len * 0.35), vr = r * 1.4;
        box(vx, vy, vr * 2, vr * 2, 0, z0 + r * 2.2);
        box(vx, vy, alongU ? vr * 0.4 : vr * 3, alongU ? vr * 3 : vr * 0.4, z0 + r * 2.2, r * 0.4);
        if (glowPart()) glowBox(vx, vy, vr * 0.6, vr * 0.6, z0 + r * 2.6, r * 0.2);
      }
    }
  };
  const conduits = () => {
    const gs = U * 0.5, walkers = Math.max(1, Math.min(24, Math.round(dens * (hu * hv * 4) / (U * U) * 0.12)));
    const snap = (val, h) => Math.max(-h + gs * 0.5, Math.min(h - gs * 0.5, Math.round(val / gs) * gs));
    for (let k = 0; k < walkers && !full; k++) {
      const wd = U * (0.06 + 0.1 * rnd()), c = shadeCol();
      let x = snap((rnd() * 2 - 1) * hu, hu), y = snap((rnd() * 2 - 1) * hv, hv), dir = rnd() < 0.5 ? 0 : 1;
      const steps = 3 + Math.floor(rnd() * 8);
      for (let s = 0; s < steps && !full; s++) {
        if (s > 0 && rnd() < 0.6) dir = 1 - dir;
        const sg = rnd() < 0.5 ? -1 : 1, st2 = gs * (1 + Math.floor(rnd() * 4));
        const nx = dir === 0 ? snap(x + sg * st2, hu) : x, ny = dir === 1 ? snap(y + sg * st2, hv) : y;
        if (nx === x && ny === y) continue;
        box((x + nx) / 2, (y + ny) / 2, Math.abs(nx - x) + wd, Math.abs(ny - y) + wd, 0, wd, c);
        box(nx, ny, wd * 1.6, wd * 1.6, 0, wd * 1.3, c); // joint
        x = nx; y = ny;
      }
      if (rnd() < 0.7) { // end pin
        post(x, y, wd * 1.3, wd * 2.5, 0);
        if (rnd() < g.glow * 3) ball(x, y, wd * 0.9, wd * 2.5, glowRGB, 6);
      }
    }
  };
  const chip = () => {
    const s = U * 0.05, h0 = H * 0.08;
    split(-hu, -hv, hu, hv, 0, U * 0.6, 8, (x0, y0, x1, y1) => {
      if (full || rnd() > 0.25 + dens * 0.75) return;
      const w = x1 - x0 - 2 * s, d = y1 - y0 - 2 * s, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      if (w <= 0 || d <= 0) return;
      const ph = h0 * (0.5 + rnd());
      box(cx, cy, w, d, 0, ph);
      if (rnd() < 0.4 && w > U * 0.6) { // bus lane
        const by = cy + (rnd() - 0.5) * d * 0.6, bh = Math.max(U * 0.04, d * 0.08);
        if (rnd() < g.glow * 2.5) glowBox(cx, by, w, bh, ph, ph * 0.4); else box(cx, by, w, bh, ph, ph * 0.5);
      }
      if (rnd() < 0.6 && w > U * 0.4 && d > U * 0.4) { // transistor cells with a gate line
        const nT = 1 + Math.floor(rnd() * 4);
        for (let i = 0; i < nT; i++) {
          const ts = Math.min(w, d) * (0.12 + 0.18 * rnd()), tx = cx + (rnd() - 0.5) * (w - ts), ty = cy + (rnd() - 0.5) * (d - ts);
          box(tx, ty, ts, ts, ph, ph * 0.6);
          box(tx - ts * 0.1, ty, ts * 0.18, ts, ph, ph * 1.1);
        }
      }
      if (rnd() < 0.3) post(cx + (rnd() - 0.5) * w * 0.7, cy + (rnd() - 0.5) * d * 0.7, Math.min(w, d) * 0.07, ph * 1.5, 0, rnd() < g.glow * 2 ? glowRGB : shadeCol(), rnd() < g.glow * 2 ? 6 : mat);
    });
  };
  const hex = () => {
    const pitch = U * 0.6, rowH = pitch * 0.866, pr = pitch * 0.44;
    const rows = Math.floor((2 * hv - pitch) / rowH) + 1, cols = Math.floor((2 * hu - pitch) / pitch) + 1;
    if (rows < 1 || cols < 1) return;
    const y0 = -(rows - 1) * rowH / 2;
    const c = shadeCol();
    for (let r = 0; r < rows && !full; r++) {
      const off = r % 2 ? pitch / 2 : 0, x0 = -(cols - 1) * pitch / 2 + off - (r % 2 ? pitch / 4 : 0);
      for (let q = 0; q < cols && !full; q++) {
        const x = x0 + q * pitch, y = y0 + r * rowH;
        if (!inFace(x, y, pr) || rnd() > 0.2 + dens * 0.8) continue;
        const h = H * (0.1 + 0.3 * rnd());
        post(x, y, pr, h, 0, rnd() < 0.15 ? shadeCol() : c);
        if (rnd() < 0.5) post(x, y, pr * 0.55, H * 0.15, h);
        if (glowPart()) ball(x, y, pr * 0.22, h, glowRGB, 6);
      }
    }
  };
  const radialModule = (x, y, R) => { // Greeb's concentric bevels: stepped discs, a bolt circle, spokes and a hub
    const c = shadeCol(), steps = 2 + Math.floor(rnd() * 3);
    let z = 0, r = R;
    for (let i = 0; i < steps; i++) { const h = H * (0.1 + 0.12 * rnd()); post(x, y, r, h, z, i % 2 ? shadeCol() : c); z += h; r *= 0.62 + 0.2 * rnd(); }
    const nb = 6 + 2 * Math.floor(rnd() * 5), br = Math.min(U * 0.06, R * 0.06);
    if (R > U * 0.5) for (let i = 0; i < nb; i++) { const th = 2 * Math.PI * i / nb; post(x + Math.cos(th) * R * 0.86, y + Math.sin(th) * R * 0.86, br, H * 0.12, H * 0.1); }
    const spokes = [0, 3, 4, 6, 8][Math.floor(rnd() * 5)], sw = Math.max(U * 0.04, r * 0.12);
    for (let i = 0; i < spokes; i++) turned(x, y, 2 * Math.PI * i / spokes, () => box(r * 0.9, 0, r * 0.8, sw, z, H * 0.1, c));
    post(x, y, Math.max(r * 0.35, U * 0.06), H * (0.3 + 0.5 * rnd()), z, c);
    if (glowPart()) ball(x, y, Math.max(r * 0.15, U * 0.04), z + H * 0.3, glowRGB, 6);
  };
  const radial = () => {
    const Rmax = Math.min(hu, hv) * 0.92;
    if (Rmax < U * 0.3) return;
    const tries = 1 + Math.round(dens * 6);
    const placed = [];
    for (let k = 0; k < tries && !full; k++) {
      const R = k === 0 ? Rmax * (0.55 + 0.4 * rnd()) : Math.max(U * 0.3, Rmax * (0.15 + 0.3 * rnd()));
      const x = (rnd() * 2 - 1) * (hu - R), y = (rnd() * 2 - 1) * (hv - R);
      if (placed.some(([px, py, pR]) => Math.hypot(px - x, py - y) < pR + R)) continue;
      placed.push([x, y, R]); radialModule(x, y, R);
    }
  };
  const rooftop = () => {
    const n2 = Math.max(1, Math.min(40, Math.round(dens * hu * hv * 4 / (U * 1.7 * U) * 0.14)));
    const Z = 1.7; // rooftop kit runs a little larger than the face detail
    for (let k = 0; k < n2 && !full; k++) {
      const t = rnd(), x = (rnd() * 2 - 1) * (hu - U * Z * 0.5), y = (rnd() * 2 - 1) * (hv - U * Z * 0.5);
      if (!inFace(x, y, U * Z * 0.2)) continue;
      if (t < 0.2) { // mast with a beacon
        const h = H * Z * (3 + 5 * rnd());
        post(x, y, U * Z * 0.035, h, 0); post(x, y, U * Z * 0.1, H * Z * 0.2, 0);
        if (rnd() < 0.4) box(x, y, U * Z * 0.5, U * Z * 0.03, h * 0.7, U * Z * 0.03);
        if (rnd() < g.glow * 4) ball(x, y, U * Z * 0.06, h, glowRGB, 6);
      } else if (t < 0.38) { // dish on a stand
        const r = U * Z * (0.25 + 0.3 * rnd());
        post(x, y, U * Z * 0.05, H * Z * 0.6, 0); dome(x, y, r, r * 0.35, H * Z * 0.6); post(x, y, U * Z * 0.02, r * 0.5, H * Z * 0.6 + r * 0.15);
      } else if (t < 0.6) { // tank
        const r = U * Z * (0.2 + 0.3 * rnd()), h = H * Z * (1 + 2 * rnd()), c = shadeCol();
        post(x, y, r, h, 0, c); dome(x, y, r, r * 0.6, h - r * 0.3, c);
        if (rnd() < 0.5) ring(x, y, r * 1.08, h * 0.5);
      } else if (t < 0.82) { // AC unit with a fan
        const w = U * Z * (0.4 + 0.4 * rnd()), d = U * Z * (0.3 + 0.3 * rnd()), h = H * Z * 0.7;
        box(x, y, w, d, 0, h);
        const fr = Math.min(w, d) * 0.4; post(x, y, fr, h * 0.08, h); ring(x, y, fr, h);
      } else { // vent stack with a cap
        const r = U * Z * (0.06 + 0.08 * rnd()), h = H * Z * (1 + 2 * rnd());
        post(x, y, r, h, 0); cone(x, y, r * 1.8, r * 1.2, h);
      }
    }
  };
  const ribs = () => {
    const alongU = hu >= hv, L = alongU ? hu : hv, W = alongU ? hv : hu;
    const sp = U * (0.4 + 0.4 * rnd()), nR = Math.floor(2 * L / sp), c = shadeCol(), cf = shadeCol();
    const base = H * (0.5 + 0.5 * rnd()), wave = rnd() < 0.5;
    const P = (t, o) => (alongU ? [t, o] : [o, t]), S = (along, across) => (alongU ? [along, across] : [across, along]);
    for (let i = 0; i <= nR && !full; i++) {
      if (rnd() > 0.35 + dens * 0.65) continue;
      const t = -L + (L * 2 - nR * sp) / 2 + i * sp, heavy = i % 5 === 0;
      const h = base * (heavy ? 1.6 : wave ? 0.6 + 0.4 * Math.sin(i * 0.7) : 0.6 + 0.4 * rnd());
      const [x, y] = P(t, 0), [w, d] = S(heavy ? U * 0.16 : U * 0.07, 2 * W * 0.96);
      box(x, y, w, d, 0, h, heavy ? cf : c);
      if (heavy && glowPart()) { const [gx, gy] = P(t, (rnd() - 0.5) * W); glowBox(gx, gy, ...S(U * 0.18, U * 0.18), h, H * 0.05); }
    }
    const nS = 1 + Math.floor(rnd() * 3); // stringers along the trench, over the ribs
    for (let k = 0; k < nS && !full; k++) { const o = (k + 1) / (nS + 1) * 2 * W - W, [x, y] = P(0, o), [w, d] = S(2 * L * 0.96, U * 0.07); box(x, y, w, d, base * 0.55, U * 0.07, cf); }
    if (rnd() < 0.5) for (let k = 0; k < 2 && !full; k++) { // two braces across a bay
      const t = (rnd() * 2 - 1) * (L - sp), th = Math.atan2(2 * W * 0.9, sp * 2) * (k ? 1 : -1) + (alongU ? 0 : Math.PI / 2);
      turned(...P(t, 0), th, () => box(0, 0, Math.hypot(sp * 2, 2 * W * 0.9), U * 0.05, 0, U * 0.05, cf));
    }
  };
  const scatter = () => {
    const N = Math.max(1, Math.min(200, Math.round(dens * hu * hv * 4 / (U * U) * 0.45)));
    const kinds = [BOX, BOX, BOX, CYL, CYL, SPHERE, CONE, OCTA, TETRA];
    for (let k = 0; k < N && !full; k++) {
      const s2 = U * (0.12 + 0.45 * rnd()), x = (rnd() * 2 - 1) * (hu - s2), y = (rnd() * 2 - 1) * (hv - s2);
      if (!inFace(x, y)) continue;
      const kind = kinds[Math.floor(rnd() * kinds.length)];
      turned(x, y, rnd() * Math.PI, () => {
        if (kind === BOX) box(0, 0, s2 * (0.6 + 0.8 * rnd()), s2 * (0.4 + 0.6 * rnd()), 0, H * (0.3 + rnd()));
        else if (kind === CYL) { if (rnd() < 0.5) post(0, 0, s2 * 0.4, H * (0.4 + rnd()), 0); else pipe(0, 0, s2 * 1.6, s2 * 0.25, 0, true, shadeCol()); }
        else if (kind === SPHERE) dome(0, 0, s2 * 0.5, s2 * 0.5, -s2 * 0.15);
        else if (kind === CONE) cone(0, 0, s2 * 0.45, H * (0.4 + 0.8 * rnd()), 0);
        else solid(kind, 0, 0, s2 * 0.4, 0);
      });
    }
  };
  const branches = () => {
    const roots = Math.max(1, Math.min(4, Math.round(dens * Math.max(hu, hv) * 2 / U * 0.15))), decay = 0.72;
    const grow = (x, y, a, len, w, depth, c) => {
      if (full || depth > 5 || len < U * 0.12) return;
      const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
      if (!inFace(ex, ey, w)) { if (glowPart()) ball(x, y, w * 1.2, 0, glowRGB, 6); return; }
      turned((x + ex) / 2, (y + ey) / 2, a, () => box(0, 0, len + w, w, 0, w, c));
      if (depth >= 4 || len * decay < U * 0.12) { if (rnd() < g.glow * 3) ball(ex, ey, w * 1.3, 0, glowRGB, 6); else post(ex, ey, w * 1.2, w * 1.5, 0, c); return; }
      const spread = 0.35 + 0.35 * rnd(), j = (rnd() - 0.5) * 0.3;
      grow(ex, ey, a - spread + j, len * decay, w * 0.82, depth + 1, c);
      grow(ex, ey, a + spread + j, len * (0.8 + 0.2 * rnd()) * decay, w * 0.82, depth + 1, c);
      if (rnd() < 0.2) grow(ex, ey, a + j, len * 0.6, w * 0.6, depth + 1, c);
    };
    for (let k = 0; k < roots && !full; k++) {
      const e = Math.floor(rnd() * 4), w = U * (0.12 + 0.08 * rnd()), c = shadeCol();
      const [x, y, a] = e === 0 ? [(rnd() * 2 - 1) * hu * 0.9, -hv + w, Math.PI / 2] : e === 1 ? [(rnd() * 2 - 1) * hu * 0.9, hv - w, -Math.PI / 2]
        : e === 2 ? [-hu + w, (rnd() * 2 - 1) * hv * 0.9, 0] : [hu - w, (rnd() * 2 - 1) * hv * 0.9, Math.PI];
      grow(x, y, a + (rnd() - 0.5) * 0.4, Math.min(hu, hv) * (0.35 + 0.25 * rnd()), w, 0, c);
    }
  };
  // ---- isometric greebles: a cubic grid of step gs on the face, every part a box on the face's own axes, heights in
  // whole steps — so cubes stay cubes, and in the isometric view they read as hexagons like the bars they sit on
  const grid = (cells = 1) => {
    const gs = Math.max(U * 0.5, Math.min(hu, hv) * 2 / 40), nu = Math.floor(2 * hu / gs), nv = Math.floor(2 * hv / gs);
    if (nu < cells || nv < cells) return null;
    const occ = new Uint8Array(nu * nv), x0 = -nu * gs / 2, y0 = -nv * gs / 2;
    const free = (i, j, w, d) => { if (i < 0 || j < 0 || i + w > nu || j + d > nv) return false; for (let a = i; a < i + w; a++) for (let b = j; b < j + d; b++) if (occ[a * nv + b]) return false; return true; };
    const take = (i, j, w, d) => { for (let a = Math.max(0, i - 1); a < Math.min(nu, i + w + 1); a++) for (let b = Math.max(0, j - 1); b < Math.min(nv, j + d + 1); b++) occ[a * nv + b] = 1; };
    // a box over cells [i, i+w) × [j, j+d), from step z0 for h steps (fractional allowed)
    const cell = (i, j, w, d, z0, h, rgb, m) => box(x0 + (i + w / 2) * gs, y0 + (j + d / 2) * gs, w * gs, d * gs, z0 * gs, h * gs, rgb, m);
    return { gs, nu, nv, x0, y0, free, take, cell };
  };
  const levels = () => Math.max(1, Math.round((+g.height || 0.5) * 4)); // Relief: how many steps high
  const isoblocks = () => {
    const G = grid(); if (!G) return;
    const N = Math.max(1, Math.min(60, Math.round((0.15 + dens) * G.nu * G.nv / 14)));
    for (let k = 0; k < N * 3 && !full; k++) {
      const w = 1 + Math.floor(rnd() * Math.min(G.nu, 5)), d = 1 + Math.floor(rnd() * Math.min(G.nv, 5));
      const i = Math.floor(rnd() * (G.nu - w + 1)), j = Math.floor(rnd() * (G.nv - d + 1));
      if (!G.free(i, j, w, d)) continue;
      G.take(i, j, w, d);
      const c = shadeCol(), L = 1 + Math.floor(rnd() * levels()), kind = rnd();
      if (kind < 0.35 || w < 3 || d < 3) { // a block (a cube when it's one cell), sometimes with a cube on a corner
        G.cell(i, j, w, d, 0, L, c);
        if (rnd() < 0.4) G.cell(i + (rnd() < 0.5 ? 0 : w - 1), j + (rnd() < 0.5 ? 0 : d - 1), 1, 1, L, 1, c);
      } else if (kind < 0.75) { // ziggurat: one cell in from every side per step
        let a = 0;
        for (; a < L && w - 2 * a > 0 && d - 2 * a > 0; a++) G.cell(i + a, j + a, w - 2 * a, d - 2 * a, a, 1, a % 2 ? shadeCol() : c);
        if (glowPart()) G.cell(i + Math.floor((w - 1) / 2), j + Math.floor((d - 1) / 2), 1, 1, a, 0.3, glowRGB, 6);
      } else { // a ring wall with a cube in the middle
        G.cell(i, j, w, 1, 0, L, c); G.cell(i, j + d - 1, w, 1, 0, L, c);
        G.cell(i, j + 1, 1, d - 2, 0, L, c); G.cell(i + w - 1, j + 1, 1, d - 2, 0, L, c);
        G.cell(i + Math.floor((w - 1) / 2), j + Math.floor((d - 1) / 2), 1 + ((w + 1) % 2), 1 + ((d + 1) % 2), 0, L + 1, glowPart() ? glowRGB : shadeCol(), glowPart() ? 6 : mat);
      }
    }
  };
  const isostairs = () => {
    const G = grid(); if (!G) return;
    const N = Math.max(1, Math.min(30, Math.round((0.15 + dens) * G.nu * G.nv / 30)));
    for (let k = 0; k < N * 3 && !full; k++) {
      const alongU = rnd() < (G.nu >= G.nv ? 0.75 : 0.25), wide = 1 + Math.floor(rnd() * 3);
      const up = 2 + Math.floor(rnd() * Math.max(2, levels() + 2)), land = rnd() < 0.5 ? 1 + Math.floor(rnd() * 3) : 0, down = rnd() < 0.5 ? up : 0;
      const run = up + land + down, [w, d] = alongU ? [run, wide] : [wide, run];
      const i = Math.floor(rnd() * (G.nu - w + 1)), j = Math.floor(rnd() * (G.nv - d + 1));
      if (w > G.nu || d > G.nv || !G.free(i, j, w, d)) continue;
      G.take(i, j, w, d);
      const c = shadeCol(), rev = rnd() < 0.5;
      for (let s = 0; s < run && !full; s++) {
        const h = s < up ? s + 1 : s < up + land ? up : run - s, t = rev ? run - 1 - s : s;
        if (alongU) G.cell(i + t, j, 1, wide, 0, h, c); else G.cell(i, j + t, wide, 1, 0, h, c);
      }
      if (glowPart()) { const t = rev ? run - up : up - 1; if (alongU) G.cell(i + t, j, 1, wide, up, 0.25, glowRGB, 6); else G.cell(i, j + t, wide, 1, up, 0.25, glowRGB, 6); }
    }
  };
  // a bar between two grid points (cells; z in steps) of thickness t (steps), solid at the ends
  const gridBar = (G, a, b, t, rgb) => {
    const lo = [0, 1, 2].map(k => Math.min(a[k], b[k]) - t / 2), hi = [0, 1, 2].map(k => Math.max(a[k], b[k]) + t / 2);
    return box(G.x0 + (lo[0] + hi[0]) / 2 * G.gs, G.y0 + (lo[1] + hi[1]) / 2 * G.gs, (hi[0] - lo[0]) * G.gs, (hi[1] - lo[1]) * G.gs, lo[2] * G.gs, (hi[2] - lo[2]) * G.gs, rgb);
  };
  const isocubes = () => {
    const G = grid(); if (!G) return;
    const N = Math.max(1, Math.min(40, Math.round((0.15 + dens) * G.nu * G.nv / 20)));
    for (let k = 0; k < N * 3 && !full; k++) {
      const s = 2 + Math.floor(rnd() * Math.min(4, levels() + 1)), i = Math.floor(rnd() * (G.nu - s + 1)), j = Math.floor(rnd() * (G.nv - s + 1));
      if (s > Math.min(G.nu, G.nv) || !G.free(i, j, s, s)) continue;
      G.take(i, j, s, s);
      const c = shadeCol(), t = 0.5, kind = rnd(), q = t / 2; // corner points sit half a bar in, so bars stay on the face
      const P = (x, y, z) => [i + q + x * (s - t), j + q + y * (s - t), q + z * (s - t)];
      if (kind < 0.35) { // hexagon frame: the cube's six-edge loop (a flat hexagon in the isometric view)
        const loop = [[1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1], [1, 0, 1]];
        for (let e = 0; e < 6; e++) gridBar(G, P(...loop[e]), P(...loop[(e + 1) % 6]), t, c);
      } else if (kind < 0.65) { // cube frame: the twelve edges
        for (const [a, b] of [[[0, 0, 0], [1, 0, 0]], [[0, 1, 0], [1, 1, 0]], [[0, 0, 1], [1, 0, 1]], [[0, 1, 1], [1, 1, 1]],
          [[0, 0, 0], [0, 1, 0]], [[1, 0, 0], [1, 1, 0]], [[0, 0, 1], [0, 1, 1]], [[1, 0, 1], [1, 1, 1]],
          [[0, 0, 0], [0, 0, 1]], [[1, 0, 0], [1, 0, 1]], [[0, 1, 0], [0, 1, 1]], [[1, 1, 0], [1, 1, 1]]]) gridBar(G, P(...a), P(...b), t, c);
        if (glowPart()) G.cell(i + s / 2 - 0.5, j + s / 2 - 0.5, 1, 1, s / 2 - 0.5, 1, glowRGB, 6);
      } else { // cube cluster: a 2×2×2 block of cubes with one or two taken out (the corner one reads as a notch)
        const h = Math.floor(s / 2), drop = [Math.floor(rnd() * 8), rnd() < 0.4 ? Math.floor(rnd() * 8) : -1];
        for (let b = 0; b < 8; b++) {
          if (drop.includes(b)) continue;
          G.cell(i + (b & 1) * h, j + ((b >> 1) & 1) * h, h, h, ((b >> 2) & 1) * h, h, (b & 1) ^ ((b >> 1) & 1) ^ ((b >> 2) & 1) ? c : shadeCol());
        }
      }
    }
  };
  const meander = () => {
    const alongU = hu >= hv, L = alongU ? hu : hv, W = alongU ? hv : hu;
    const gs = Math.min(U * 0.5, 2 * W / 8); if (2 * L < gs * 8) return;
    const bands = Math.max(1, Math.min(3, Math.floor(2 * W / (gs * 8)))), per = Math.floor(2 * L / gs / 6) || 1;
    const t = gs * 0.55, h = gs * Math.max(0.3, Math.min(2, +g.height || 0.5)) * 0.9, c = shadeCol();
    const seg = (ax0, ay0, ax1, ay1, o, flip) => { // band coordinates (along, across) in grid steps → face
      const a0 = -per * 3 + Math.min(ax0, ax1), a1 = -per * 3 + Math.max(ax0, ax1), q0 = Math.min(ay0, ay1) - 3, q1 = Math.max(ay0, ay1) - 3;
      const sg = flip ? -1 : 1, along = (a0 + a1) / 2 * gs, across = o + sg * (q0 + q1) / 2 * gs;
      const la = (a1 - a0) * gs + t, lc = (q1 - q0) * gs + t;
      return alongU ? box(along, across, la, lc, 0, h, c) : box(across, along, lc, la, 0, h, c);
    };
    for (let bnd = 0; bnd < bands && !full; bnd++) {
      const o = (bnd - (bands - 1) / 2) * gs * 8, flip = bnd % 2 === 1;
      seg(0, 0, per * 6, 0, o, flip); seg(0, 6, per * 6, 6, o, flip); // the two borders
      for (let p = 0; p < per && !full; p++) { // one key per period: up, over, down, back in
        if (rnd() > 0.3 + dens * 0.7) continue;
        const X = p * 6 + 1;
        seg(X, 0, X, 4, o, flip); seg(X, 4, X + 4, 4, o, flip); seg(X + 4, 4, X + 4, 2, o, flip); seg(X + 4, 2, X + 2, 2, o, flip);
        if (glowPart()) { const fx = (-per * 3 + X + 3) * gs; if (alongU) box(fx, o, t, t, h, h * 0.3, glowRGB, 6); else box(o, fx, t, t, h, h * 0.3, glowRGB, 6); }
      }
    }
  };
  const grille = () => {
    const sp = U * (0.35 + 0.3 * rnd()), t = sp * 0.3, h = Math.max(t, H * 0.35), c = shadeCol(), cf = shadeCol();
    const fx = hu - t, fy = hv - t; if (fx < sp || fy < sp) return;
    const nx = Math.floor(2 * fx / sp), ny = Math.floor(2 * fy / sp);
    for (let a = 1; a < nx && !full; a++) if (rnd() < 0.55 + dens * 0.45) box(-fx + a * 2 * fx / nx, 0, t, 2 * fy, 0, h, c);
    for (let b = 1; b < ny && !full; b++) if (rnd() < 0.55 + dens * 0.45) box(0, -fy + b * 2 * fy / ny, 2 * fx, t, h, h, c);
    box(0, fy, 2 * hu, 2 * t, 0, 2 * h, cf); box(0, -fy, 2 * hu, 2 * t, 0, 2 * h, cf); // the frame
    box(fx, 0, 2 * t, 2 * fy - 2 * t, 0, 2 * h, cf); box(-fx, 0, 2 * t, 2 * fy - 2 * t, 0, 2 * h, cf);
    if (glowPart()) box(0, 0, 2 * fx - 2 * t, 2 * fy - 2 * t, 0, h * 0.3, glowRGB, 6); // a light behind the bars
  };
  const bricks = () => {
    const alongU = hu >= hv, L = alongU ? hu : hv, W = alongU ? hv : hu;
    const hb = Math.min(U * 0.4, W), lb = hb * 2.2, gap = hb * 0.14, rows = Math.floor(2 * W / hb), h0 = Math.max(hb * 0.15, H * 0.15);
    if (rows < 1) return;
    for (let r = 0; r < rows && !full; r++) {
      const y = -W + (2 * W - rows * hb) / 2 + (r + 0.5) * hb, off = r % 2 ? lb / 2 : 0;
      for (let a = -L - off; a < L && !full; a += lb) {
        const s0 = Math.max(-L, a + gap / 2), s1 = Math.min(L, a + lb - gap / 2);
        if (s1 - s0 < gap || rnd() > 0.82 + dens * 0.18) continue;
        const proud = rnd() < 0.08 + dens * 0.1 ? 2.2 : 1, c = shadeCol();
        if (alongU) box((s0 + s1) / 2, y, s1 - s0, hb - gap, 0, h0 * proud, c); else box(y, (s0 + s1) / 2, hb - gap, s1 - s0, 0, h0 * proud, c);
      }
    }
  };
  const rivets = () => {
    const seam = U * 0.06, ph = Math.max(U * 0.04, H * 0.12), rr = U * 0.045, step = U * 0.4;
    const rivet = (x, y, z, c) => post(x, y, rr, rr * 0.7, z, c); // a low cylinder: a fraction of a dome's triangles
    split(-hu, -hv, hu, hv, 0, U * 1.4, 4, (x0, y0, x1, y1) => {
      if (full) return;
      const w = x1 - x0 - seam, d = y1 - y0 - seam, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      if (w <= 0 || d <= 0) return;
      const c = shadeCol(), lift = rnd() < 0.3 ? ph * 0.6 : 0;
      box(cx, cy, w, d, 0, ph + lift, c);
      if (rnd() > 0.35 + dens * 0.65) return;
      const e = Math.min(U * 0.12, Math.min(w, d) * 0.15), nx = Math.max(1, Math.floor((w - 2 * e) / step)), ny = Math.max(1, Math.floor((d - 2 * e) / step)), rc = shadeCol();
      for (let a = 0; a <= nx && !full; a++) { const x = cx - w / 2 + e + a * (w - 2 * e) / nx; rivet(x, cy - d / 2 + e, ph + lift, rc); rivet(x, cy + d / 2 - e, ph + lift, rc); }
      for (let b = 1; b < ny && !full; b++) { const y = cy - d / 2 + e + b * (d - 2 * e) / ny; rivet(cx - w / 2 + e, y, ph + lift, rc); rivet(cx + w / 2 - e, y, ph + lift, rc); }
    });
  };
  // ---- machinery. Parts in face coordinates [x, y, z] (z off the face); seg3 / ball3 / ring3 place them in any direction
  const P3 = p => at(p[0], p[1], p[2]);
  // a cylinder (or box, or cone) from a to b, radius r (a box: r is half its side; twist turns its cross-section)
  const seg3 = (prim, a, b, r, rgb = shadeCol(), m = mat, r2 = r) => {
    const A = P3(a), B = P3(b), D = sub(B, A), L = len(D);
    if (!(L > 1e-9)) return true;
    const e = D.map(x => x / L), t = Math.abs(dot(e, nn)) < 0.9 ? nn : u;
    let p1 = cross(e, t); const l1 = len(p1); p1 = p1.map(x => x / l1);
    const p2 = cross(e, p1), d = 2 * r, d2 = 2 * r2;
    return put(prim, p1[0] * d, p1[1] * d, p1[2] * d, e[0] * L, e[1] * L, e[2] * L, p2[0] * d2, p2[1] * d2, p2[2] * d2, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2, rgb, m);
  };
  const ball3 = (p, r, rgb = shadeCol(), m = mat) => { const c = P3(p), d = 2 * r; return put(SPHERE, u[0] * d, u[1] * d, u[2] * d, v[0] * d, v[1] * d, v[2] * d, nn[0] * d, nn[1] * d, nn[2] * d, c[0], c[1], c[2], rgb, m); };
  const add3 = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
  const GLASS = [0.75, 0.85, 0.9], DARK = () => { const f = 0.18 + 0.1 * rnd(); return [col[0] * f + 0.03, col[1] * f + 0.03, col[2] * f + 0.03]; };
  // world up seen in this face: in-face direction (x, y) and how much it points out of the face
  const upIn = () => { const a = u[1], b = v[1], l = Math.hypot(a, b); return l > 0.35 ? [a / l, b / l] : null; };
  // a spot for a part of radius r: [x, y] inside the face, or null
  const spot = r => (hu > r && hv > r ? [(rnd() * 2 - 1) * (hu - r), (rnd() * 2 - 1) * (hv - r)] : null);
  // a flat round rim of ns short wall pieces (outer radius R, wall wt, height h): a frame that leaves its middle open
  const rim = (x, y, R, wt, h, z0, c, ns = 16) => {
    for (let i = 0; i < ns && !full; i++) turned(x, y, i / ns * 2 * Math.PI, () => box(R - wt / 2, 0, wt, 2 * R * Math.tan(Math.PI / ns) + wt * 0.3, z0, h, c));
  };
  const count = (area, max) => Math.max(1, Math.min(max, Math.round((0.2 + dens) * area)));

  const portholes = () => {
    const N = count(hu * hv / (U * U) / 6, 10);
    for (let k = 0; k < N && !full; k++) {
      const R = U * (0.4 + 0.6 * rnd()), s = spot(R * 1.3); if (!s) continue;
      const [x, y] = s, kind = rnd(), frame = shadeCol();
      if (kind < 0.55) { // porthole: a base plate, a raised rim, a glass dome bulging through it, bolts round it
        post(x, y, R * 1.08, H * 0.15, 0, frame);
        rim(x, y, R, R * 0.24, H * 0.3, H * 0.15, frame);
        dome(x, y, R * 0.8, R * 0.55, H * 0.15, GLASS, 5);
        const nb = 6 + 2 * Math.floor(rnd() * 3), br = R * 0.07;
        for (let i = 0; i < nb; i++) { const a = i / nb * 2 * Math.PI; post(x + Math.cos(a) * R * 1.25, y + Math.sin(a) * R * 1.25, br, H * 0.2, 0, frame); }
      } else if (kind < 0.8) { // a lens housing: a deep barrel, rings, a big glass eye
        const deep = H * (1 + rnd());
        post(x, y, R, deep, 0, frame);
        ring(x, y, R * 1.02, deep - R * 0.3, shadeCol());
        ring(x, y, R * 1.02, deep * 0.35, frame);
        dome(x, y, R * 0.8, R * 0.7, deep, GLASS, 5);
        if (glowPart()) dome(x, y, R * 0.3, R * 0.2, deep + R * 0.2, glowRGB, 6);
      } else { // a round hatch with a hand wheel
        post(x, y, R, H * 0.25, 0, frame);
        post(x, y, R * 0.82, H * 0.1, H * 0.25, shadeCol());
        const w = R * 0.45, z = H * 0.55, wc = shadeCol();
        ring(x, y, w, z, wc);
        for (let i = 0; i < 3; i++) turned(x, y, i * Math.PI / 3, () => box(0, 0, w * 1.6, w * 0.12, z, w * 0.12, wc));
        post(x, y, w * 0.25, z - H * 0.35 + w * 0.12, H * 0.35, wc);
      }
    }
  };
  const arms = () => {
    const N = count(hu * hv / (U * U) / 10, 5);
    for (let k = 0; k < N && !full; k++) {
      const s = spot(U * 0.4); if (!s) continue;
      const [x, y] = s, c = shadeCol(), cj = shadeCol(), r = U * (0.07 + 0.05 * rnd());
      if (rnd() < 0.3) { // sensor mast / whip antenna, maybe with a small dish
        const h = U * (1.5 + 2.5 * rnd());
        post(x, y, U * 0.12, H * 0.4, 0, c);
        seg3(CYL, [x, y, H * 0.4], [x, y, h], r * 0.35, cj);
        if (rnd() < 0.5) { ball3([x, y, h], r * 0.8, glowPart() ? glowRGB : cj, glowPart() ? 6 : mat); }
        else turned(x, y, rnd() * 6.28, () => { seg3(CYL, [0, 0, h * 0.7], [U * 0.4, 0, h * 0.75], r * 0.3, cj); dome(U * 0.4, 0, U * 0.35, U * 0.12, h * 0.75, c); });
        continue;
      }
      // a jointed arm: turret, shoulder, upper arm, elbow, forearm (often with a piston), wrist, claw or tool
      const phi = rnd() * 2 * Math.PI, dir = [Math.cos(phi), Math.sin(phi)], L1 = U * (0.8 + 1.4 * rnd()), L2 = U * (0.6 + 1.2 * rnd());
      const e1 = 0.4 + 0.9 * rnd(), e2 = -0.3 - 0.9 * rnd();
      post(x, y, r * 2.6, H * 0.5, 0, c); post(x, y, r * 1.9, r * 1.2, H * 0.5, cj);
      const S = [x, y, H * 0.5 + r * 2.2];
      ball3(S, r * 1.6, cj);
      const E = add3(S, [dir[0] * Math.cos(e1), dir[1] * Math.cos(e1), Math.sin(e1)], L1);
      seg3(BOX, S, E, r, c);
      ball3(E, r * 1.35, cj);
      const W = add3(E, [dir[0] * Math.cos(e2), dir[1] * Math.cos(e2), Math.sin(e2)], L2);
      seg3(BOX, E, W, r * 0.8, c);
      if (rnd() < 0.6) { // hydraulic piston beside the upper arm
        const o = [-dir[1] * r * 1.8, dir[0] * r * 1.8, 0];
        seg3(CYL, add3(S, o), add3(add3(S, E.map((q, i) => (q - S[i]) * 0.6)), o), r * 0.35, cj);
      }
      ball3(W, r, cj);
      const T = add3(W, [dir[0] * Math.cos(e2), dir[1] * Math.cos(e2), Math.sin(e2)], r * 2.5);
      if (rnd() < 0.5) { // claw: two fingers
        const o = [-dir[1] * r * 0.9, dir[0] * r * 0.9, 0];
        seg3(BOX, add3(W, o), add3(T, o, 1.6), r * 0.25, cj); seg3(BOX, add3(W, o, -1), add3(T, o, -1.6), r * 0.25, cj);
      } else seg3(CONE, W, T, r * 0.7, glowPart() ? glowRGB : cj, glowPart() ? 6 : mat); // a tool tip
    }
  };
  const cables = () => {
    const N = count(Math.max(hu, hv) / U / 3, 6), up = upIn(), cr = U * (0.02 + 0.02 * rnd());
    for (let k = 0; k < N && !full; k++) {
      const a = spot(U * 0.1), b = spot(U * 0.1); if (!a || !b) continue;
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < U * 0.6) continue;
      const span = Math.hypot(a[0] - b[0], a[1] - b[1]), sag = span * (0.15 + 0.35 * rnd()), c = rnd() < 0.3 ? shadeCol() : DARK();
      // a wall: hang along world down, standing a little off it; a top or underside: arc out of the face
      const dn = up ? [-up[0] * sag, -up[1] * sag, sag * 0.25] : [0, 0, sag * 0.6];
      const z0 = H * 0.3, n = 10;
      let prev = [a[0], a[1], z0];
      box(a[0], a[1], U * 0.18, U * 0.18, 0, z0 + cr, c); box(b[0], b[1], U * 0.18, U * 0.18, 0, z0 + cr, c);
      for (let i = 1; i <= n && !full; i++) {
        const t = i / n, f = 4 * t * (1 - t);
        const p = [a[0] + (b[0] - a[0]) * t + dn[0] * f, a[1] + (b[1] - a[1]) * t + dn[1] * f, z0 + dn[2] * f];
        seg3(CYL, prev, p, cr, c); if (i < n) ball3(p, cr, c);
        prev = p;
      }
    }
  };
  const railings = () => {
    // turn the frame (by a quarter turn or so) so +y is up the wall; tops and undersides keep theirs
    const up = upIn(), th = up ? Math.round(Math.atan2(-up[0], up[1]) / (Math.PI / 2)) * Math.PI / 2 : 0, odd = Math.abs(Math.round(th / (Math.PI / 2))) % 2 === 1;
    turned(0, 0, th, () => {
      const ex = odd ? hv : hu, ey = odd ? hu : hv, pr = U * 0.035, c = shadeCol(), cr = shadeCol();
      const N = count(ex * ey / (U * U) / 8, 4);
      for (let k = 0; k < N && !full; k++) {
        const kind = rnd();
        if (kind < 0.5) { // balcony: a slab out from the wall, posts and two rails along its front
          const w = U * (1 + 2 * rnd()), D = U * (0.5 + 0.5 * rnd()), hr = U * 0.6;
          if (w > 2 * ex) continue;
          const x = (rnd() * 2 - 1) * (ex - w / 2), y = (rnd() * 2 - 1) * Math.max(0, ey - hr) - hr / 2, t = U * 0.08;
          box(x, y, w, t, 0, D, c);
          const nP = Math.max(2, Math.round(w / (U * 0.4)));
          for (let i = 0; i <= nP; i++) seg3(CYL, [x - w / 2 + i * w / nP, y + t / 2, D - pr], [x - w / 2 + i * w / nP, y + t / 2 + hr, D - pr], pr, cr);
          for (const h of [hr * 0.5, hr]) seg3(CYL, [x - w / 2, y + t / 2 + h, D - pr], [x + w / 2, y + t / 2 + h, D - pr], pr * 1.2, cr);
          for (const sx of [-1, 1]) seg3(CYL, [x + sx * w / 2, y + t / 2 + hr, 0], [x + sx * w / 2, y + t / 2 + hr, D - pr], pr * 1.2, cr);
        } else if (kind < 0.8) { // ladder up the wall, on standoffs
          const L = Math.min(2 * ey, U * (2 + 3 * rnd())), w = U * 0.4, x = (rnd() * 2 - 1) * Math.max(0, ex - w), y0 = (rnd() * 2 - 1) * Math.max(0, ey - L / 2) - L / 2, z = U * 0.18;
          for (const sx of [-1, 1]) { seg3(CYL, [x + sx * w / 2, y0, z], [x + sx * w / 2, y0 + L, z], pr * 1.3, cr); for (const f of [0.1, 0.9]) box(x + sx * w / 2, y0 + L * f, pr * 3, pr * 3, 0, z, cr); }
          for (let yy = y0 + U * 0.15; yy < y0 + L; yy += U * 0.22) seg3(CYL, [x - w / 2, yy, z], [x + w / 2, yy, z], pr, cr);
          if (rnd() < 0.5 && L > U * 2) for (let yy = y0 + L * 0.35; yy < y0 + L; yy += U * 0.5) ring(x, yy, w * 0.75, z - w * 0.2, cr); // safety cage hoops
        } else { // guard rail along an edge (a roof's parapet, a walkway's side)
          const alongX = rnd() < 0.5, Lr = (alongX ? ex : ey) * 2 * (0.4 + 0.6 * rnd()), off = (alongX ? ey : ex) - U * 0.15, hr = U * 0.55;
          const nP = Math.max(2, Math.round(Lr / (U * 0.45)));
          for (let i = 0; i <= nP; i++) { const q = -Lr / 2 + i * Lr / nP; const p = alongX ? [q, off] : [off, q]; seg3(CYL, [p[0], p[1], 0], [p[0], p[1], hr], pr, cr); }
          for (const h of [hr * 0.5, hr]) seg3(CYL, alongX ? [-Lr / 2, off, h] : [off, -Lr / 2, h], alongX ? [Lr / 2, off, h] : [off, Lr / 2, h], pr * 1.2, cr);
        }
      }
    });
  };
  const fans = () => {
    const N = count(hu * hv / (U * U) / 8, 6);
    for (let k = 0; k < N && !full; k++) {
      const R = U * (0.35 + 0.7 * rnd()), s = spot(R * 1.1); if (!s) continue;
      const [x, y] = s, c = shadeCol(), cb = shadeCol(), kind = rnd(), z = H * 0.35;
      if (kind < 0.6) { // ducted fan: a dark well, a shroud of short wall pieces, blades, hub, grille bars across
        post(x, y, R, z * 0.5, 0, DARK());
        const sh = z * 1.6;
        rim(x, y, R, R * 0.1, sh, 0, c, 20);
        const nb = 3 + Math.floor(rnd() * 5), tw = 0.35 + 0.3 * rnd();
        for (let i = 0; i < nb && !full; i++) turned(x, y, i / nb * 2 * Math.PI + rnd() * 0.1, () => turned(R * 0.45, 0, tw, () => box(0, 0, R * 0.75, R * 0.22, z * 0.5, R * 0.05, cb)));
        dome(x, y, R * 0.2, R * 0.2, z * 0.5, c);
        if (rnd() < 0.5) for (const sg of [-1, 1]) box(x, y + sg * R * 0.35, R * 1.9, R * 0.05, sh - R * 0.05, R * 0.05, c);
      } else { // turbine disc: a thick disc with a ring of dark ports, a hub, a ring of bolts
        const t = H * (0.4 + 0.6 * rnd());
        post(x, y, R, t, 0, c);
        const np = 6 + Math.floor(rnd() * 6), dk = DARK();
        for (let i = 0; i < np; i++) { const a = i / np * 2 * Math.PI; post(x + Math.cos(a) * R * 0.62, y + Math.sin(a) * R * 0.62, R * 0.13, t * 0.06, t, dk); }
        post(x, y, R * 0.32, t * 0.4, t, cb);
        ring(x, y, R * 0.98, t - R * 0.2, cb);
        if (glowPart()) dome(x, y, R * 0.15, R * 0.1, t * 1.4, glowRGB, 6);
      }
    }
  };
  const tanks = () => {
    const up = upIn(), N = count(hu * hv / (U * U) / 10, 5);
    for (let k = 0; k < N && !full; k++) {
      const c = shadeCol(), cb = shadeCol(), r = U * (0.25 + 0.45 * rnd());
      if (!up && nn[1] > 0.5 && rnd() < 0.6) { // on a top: a standing tank with a domed cap and bands
        const s = spot(r * 1.1); if (!s) continue;
        const h = r * (1.5 + 2 * rnd());
        post(s[0], s[1], r, h, 0, c); dome(s[0], s[1], r, r * 0.7, h - r * 0.35, c);
        for (let i = 1; i <= 2; i++) post(s[0], s[1], r * 1.04, r * 0.1, h * i / 3, cb);
        post(s[0] + r * 0.6, s[1], r * 0.08, r * 0.5, h + r * 0.1, cb); // a vent pipe
        continue;
      }
      // a lying tank: barrel along x or y, ellipsoid ends, bands, saddles, a valve
      const alongX = hu >= hv ? rnd() < 0.8 : rnd() < 0.2, L = Math.min(2 * (alongX ? hu : hv) - 2 * r, U * (1 + 2.5 * rnd()));
      if (L < r) continue;
      const x = (rnd() * 2 - 1) * Math.max(0, (alongX ? hu - L / 2 - r : hu - r)), y = (rnd() * 2 - 1) * Math.max(0, (alongX ? hv - r : hv - L / 2 - r)), z = r * 0.35;
      const a = alongX ? [x - L / 2, y, z + r] : [x, y - L / 2, z + r], b = alongX ? [x + L / 2, y, z + r] : [x, y + L / 2, z + r], ax = alongX ? [1, 0, 0] : [0, 1, 0];
      seg3(CYL, a, b, r, c);
      seg3(SPHERE, add3(a, ax, -r * 0.35), add3(a, ax, r * 0.35), r, c); seg3(SPHERE, add3(b, ax, -r * 0.35), add3(b, ax, r * 0.35), r, c);
      const nbd = 1 + Math.floor(rnd() * 3);
      for (let i = 1; i <= nbd; i++) { const p = add3(a, ax, L * i / (nbd + 1)); seg3(CYL, add3(p, ax, -r * 0.06), add3(p, ax, r * 0.06), r * 1.05, cb); }
      for (const f of [0.2, 0.8]) { const p = add3(a, ax, L * f); box(p[0], p[1], alongX ? r * 0.3 : r * 1.4, alongX ? r * 1.4 : r * 0.3, 0, z + r * 0.5, cb); }
      if (rnd() < 0.6) { const p = add3(a, ax, L * 0.5); seg3(CYL, [p[0], p[1], z + r * 1.8], [p[0], p[1], z + r * 2.3], r * 0.12, cb); ring(p[0], p[1], r * 0.3, z + r * 2.2, glowPart() ? glowRGB : cb, glowPart() ? 6 : mat); }
    }
  };
  const signs = () => {
    const N = count(hu * hv / (U * U) / 14, 3);
    for (let k = 0; k < N && !full; k++) {
      const w = U * (0.8 + 1.8 * rnd()), d = U * (0.35 + 0.7 * rnd());
      if (w > 2 * hu - U * 0.2 || d > 2 * hv - U * 0.2) continue;
      const x = (rnd() * 2 - 1) * (hu - w / 2), y = (rnd() * 2 - 1) * (hv - d / 2), t = H * 0.12, kind = rnd();
      if (kind < 0.55) { // signboard: a pale plate, "text" lines, a block of colour squares
        const pale = ACCENTS[1].map(q => q * (0.85 + 0.2 * rnd())), ink = DARK();
        box(x, y, w, d, 0, t, pale);
        const lines = Math.max(1, Math.floor(d / (U * 0.16))), sq = Math.min(d * 0.7, w * 0.25);
        for (let i = 0; i < lines; i++) {
          const ly = y + d / 2 - (i + 0.7) * d / (lines + 0.4), lw = (w - sq - U * 0.3) * (i === 0 ? 0.9 : 0.4 + 0.5 * rnd());
          box(x - w / 2 + U * 0.1 + lw / 2, ly, lw, d / (lines + 0.4) * 0.35, t, t * 0.2, ink);
        }
        const sx = x + w / 2 - sq / 2 - U * 0.08; // squares in red, blue, ochre and black, like a maker's badge
        box(sx - sq / 4, y + sq / 4, sq / 2 * 0.9, sq / 2 * 0.9, t, t * 0.3, ACCENTS[0]); box(sx + sq / 4, y + sq / 4, sq / 2 * 0.9, sq / 2 * 0.9, t, t * 0.3, ink);
        box(sx - sq / 4, y - sq / 4, sq / 2 * 0.9, sq / 2 * 0.9, t, t * 0.3, ACCENTS[3]); box(sx + sq / 4, y - sq / 4, sq / 2 * 0.9, sq / 2 * 0.9, t, t * 0.3, ACCENTS[2]);
      } else if (kind < 0.85) { // hazard stripes: a band of alternating ochre and black slants
        const ink = DARK(), n = Math.max(2, Math.round(w / (d * 0.8)));
        box(x, y, w, d, 0, t, ink);
        for (let i = 0; i < n; i++) turned(x - w / 2 + (i + 0.5) * w / n, y, 0.7, () => box(0, 0, w / n * 0.38, d * 1.1, t, t * 0.2, ACCENTS[3]));
        box(x, y + d / 2, w, d * 0.12, 0, t * 1.4, ink); box(x, y - d / 2, w, d * 0.12, 0, t * 1.4, ink); // edges trim the slants
      } else { // a warning lamp on a small plate
        const c = shadeCol();
        box(x, y, d, d, 0, t, c);
        post(x, y, d * 0.28, t * 2, t, DARK());
        dome(x, y, d * 0.24, d * 0.3, t * 3, glowPart() || rnd() < 0.5 ? glowRGB : ACCENTS[0], glowPart() ? 6 : 5);
      }
    }
  };
  const STY = { panels, pipes, conduits, chip, hex, radial, rooftop, ribs, scatter, branches, isoblocks, isostairs, isocubes, meander, grille, bricks, rivets,
    portholes, arms, cables, railings, fans, tanks, signs };
  const MIX = g.style === 'isomix'
    ? [['isoblocks', 0.24], ['isostairs', 0.16], ['isocubes', 0.18], ['meander', 0.12], ['grille', 0.1], ['bricks', 0.1], ['conduits', 0.1]]
    : g.style === 'custom'
    ? (() => { const L = (Array.isArray(g.styles) ? g.styles : []).filter(s2 => STY[s2]); return L.length ? L.map(s2 => [s2, 1 / L.length]) : [['panels', 1]]; })()
    : g.style === 'machine'
    ? [['panels', 0.18], ['portholes', 0.15], ['tanks', 0.12], ['arms', 0.1], ['cables', 0.09], ['railings', 0.1], ['fans', 0.1], ['signs', 0.04], ['pipes', 0.08], ['rivets', 0.04]]
    : [['panels', 0.2], ['pipes', 0.14], ['conduits', 0.09], ['chip', 0.07], ['hex', 0.08], ['radial', 0.08], ['rooftop', 0.1], ['ribs', 0.1], ['scatter', 0.07], ['branches', 0.07]];
  const pick = r => { let t = r(); for (const [s2, w] of MIX) { if ((t -= w) < 0) return s2; } return MIX[0][0]; };
  // machinery faces may use accent paints (see shadeCol)
  // machinery: hero parts scale with the face (up to 4× the detail unit), like the big portholes and arms of a kitbashed
  // machine; in Machine mix they sit on a layer of plating at the normal size
  const runStyle = style => {
    accOn = MACHINE.has(style) ? 1 : g.style === 'machine' ? 0.3 : 0; // plating gets fewer accent paints
    if (MACHINE.has(style)) {
      const sU = U, sH = H, sD = dens;
      if (g.style === 'machine' || (g.style === 'custom' && g.plating)) { accOn = 0.3; dens = sD * 0.5; panels(); dens = sD; accOn = 1; }
      U = Math.max(U, Math.min(Math.min(hu, hv) * 0.7, U * 4)); H = (+g.height || 0.5) * U;
      STY[style]();
      U = sU; H = sH;
    } else STY[style]();
    accOn = 0;
  };

  // one patch of a curved or slanted shape, given in unit-shape space (centre c, half-extents du and dv, outward normal),
  // mapped through the instance's matrix and detailed like a box face
  const patch = (A, o, P, key, blockStyle) => {
    const L = (x, y, z) => [A[o] * x + A[o + 4] * y + A[o + 8] * z, A[o + 1] * x + A[o + 5] * y + A[o + 9] * z, A[o + 2] * x + A[o + 6] * y + A[o + 10] * z];
    const cw = L(...P.c), Uw = L(...P.du), Vw = L(...P.dv), Nw = L(...P.n);
    const lu = len(Uw); if (!(lu > 0)) return;
    let N = cross(Uw, Vw); const ln = len(N); if (!(ln > 0)) return;
    N = N.map(x => x / ln * (dot(N, Nw) < 0 ? -1 : 1));
    const faceUp = N[1];
    if (faceUp > 0.7 ? !g.top : faceUp < -0.7 ? !g.bottom : !g.sides) return;
    u = Uw.map(x => x / lu); nn = N; v = cross(N, u);
    hu = lu; hv = Math.abs(dot(Vw, v));
    C = [cw[0] + A[o + 12], cw[1] + A[o + 13], cw[2] + A[o + 14]];
    U = Math.min(U0, Math.min(hu, hv) * 0.8); H = (+g.height || 0.5) * U;
    if (Math.min(hu, hv) * 2 < U0 * 0.6) return;
    rnd = mulberry32(((g.seed | 0) * 2654435761 + key) >>> 0);
    let style = g.style;
    if (!STY[style]) style = g.perBlock ? blockStyle : pick(rnd);
    if (style === 'rooftop' && faceUp < 0.7) style = 'panels';
    runStyle(style);
  };
  // world size of a unit-shape direction
  const wlen = (A, o, x, y, z) => Math.hypot(A[o] * x + A[o + 4] * y + A[o + 8] * z, A[o + 1] * x + A[o + 5] * y + A[o + 9] * z, A[o + 2] * x + A[o + 6] * y + A[o + 10] * z);
  const shape = (prim, A, o, i, blockStyle) => {
    const k0 = i * 7919 + prim * 104729;
    if (prim === PLATE) {
      for (const sg of [1, -1]) patch(A, o, { c: [0, sg * PLATE_T / 2, 0], du: [0.5, 0, 0], dv: [0, 0, 0.5], n: [0, sg, 0] }, k0 + sg, blockStyle);
      return;
    }
    if (prim === RBOX || prim === CBOX) { // the flat middle of each face
      const h = 0.5 - getEdge();
      for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
        const c = [0, 0, 0], du = [0, 0, 0], dv = [0, 0, 0], nr = [0, 0, 0];
        c[ax] = 0.5 * sg; nr[ax] = sg; du[(ax + 1) % 3] = h; dv[(ax + 2) % 3] = h;
        patch(A, o, { c, du, dv, n: nr }, k0 + ax * 2 + (sg > 0 ? 1 : 0), blockStyle);
      }
      return;
    }
    if (prim === HEX) { // six sides and the two caps
      const ap = 0.5 * Math.cos(Math.PI / 6);
      for (let k = 0; k < 6 && !full; k++) {
        const a = Math.PI / 6 + k * Math.PI / 3, c = Math.cos(a), sn = Math.sin(a);
        patch(A, o, { c: [ap * c, 0, ap * sn], du: [0, 0.5, 0], dv: [-sn * 0.25, 0, c * 0.25], n: [c, 0, sn] }, k0 + k, blockStyle);
      }
      for (const sg of [1, -1]) patch(A, o, { c: [0, sg * 0.5, 0], du: [0.3, 0, 0], dv: [0, 0, 0.3], n: [0, sg, 0] }, k0 + 50 + sg, blockStyle);
      return;
    }
    if (prim === WEDGE) { // floor, back, the two sides (lower half) and the slope
      const r2 = Math.SQRT1_2;
      patch(A, o, { c: [0, -0.5, 0], du: [0.5, 0, 0], dv: [0, 0, 0.5], n: [0, -1, 0] }, k0 + 1, blockStyle);
      patch(A, o, { c: [-0.5, 0, 0], du: [0, 0.5, 0], dv: [0, 0, 0.5], n: [-1, 0, 0] }, k0 + 2, blockStyle);
      patch(A, o, { c: [0, 0, 0], du: [0.5, -0.5, 0], dv: [0, 0, 0.5], n: [r2, r2, 0] }, k0 + 3, blockStyle);
      for (const sg of [1, -1]) patch(A, o, { c: [-0.25, -0.25, sg * 0.5], du: [0.25, 0, 0], dv: [0, 0.25, 0], n: [0, 0, sg] }, k0 + 4 + sg, blockStyle);
      return;
    }
    if (prim === RCYL || prim === CAPS) { // the straight part of the side, and flat caps (rounded cylinder)
      const R = prim === CAPS ? CAPSULE_R : 0.5, hy = prim === CAPS ? 0.5 - CAPSULE_R : 0.5 - getEdge();
      const rw = wlen(A, o, R, 0, 0), N = Math.max(10, Math.min(64, Math.round(2 * Math.PI * rw / (U0 * 6))));
      for (let s2 = 0; s2 < N && !full; s2++) {
        const th = 2 * Math.PI * (s2 + 0.5) / N, c = Math.cos(th), sn = Math.sin(th), hw = Math.sin(Math.PI / N);
        patch(A, o, { c: [R * c, 0, R * sn], du: [0, hy, 0], dv: [-sn * R * hw, 0, c * R * hw], n: [c, 0, sn] }, g.style === 'ribs' ? k0 : k0 + s2, blockStyle);
      }
      if (prim === RCYL) for (const sg of [1, -1]) patch(A, o, { c: [0, sg * 0.5, 0], du: [0.35 - getEdge() * 0.5, 0, 0], dv: [0, 0, 0.35 - getEdge() * 0.5], n: [0, sg, 0] }, k0 + 100 + sg, blockStyle);
      return;
    }
    if (prim === TETRA || prim === OCTA || prim === ICOSA) { polyPatches(prim).forEach((P, f) => patch(A, o, P, k0 + f, blockStyle)); return; }
    if (prim === CYL || prim === CONE) {
      const rw = (wlen(A, o, 0.5, 0, 0) + wlen(A, o, 0, 0, 0.5)) / 2;
      const N = Math.max(10, Math.min(64, Math.round(2 * Math.PI * rw / (U0 * 6))));
      // ribs line up into rings when every strip of one side shares its layout
      const same = g.style === 'ribs';
      for (let s2 = 0; s2 < N && !full; s2++) {
        const th = 2 * Math.PI * (s2 + 0.5) / N, c = Math.cos(th), sn = Math.sin(th), hw = Math.sin(Math.PI / N);
        if (prim === CYL) patch(A, o, { c: [0.5 * c, 0, 0.5 * sn], du: [0, 0.5, 0], dv: [-sn * 0.5 * hw, 0, c * 0.5 * hw], n: [c, 0, sn] }, same ? k0 : k0 + s2, blockStyle);
        else patch(A, o, { c: [0.3 * c, -0.1, 0.3 * sn], du: [-0.2 * c, 0.4, -0.2 * sn], dv: [-sn * 0.3 * hw, 0, c * 0.3 * hw], n: [c, 0.5, sn] }, same ? k0 : k0 + s2, blockStyle);
      }
      for (const sg of prim === CYL ? [1, -1] : [-1]) patch(A, o, { c: [0, sg * 0.5, 0], du: [0.35, 0, 0], dv: [0, 0, 0.35], n: [0, sg, 0] }, k0 + 100 + sg, blockStyle);
      return;
    }
    if (prim === SPHERE) {
      const rw = (wlen(A, o, 0.5, 0, 0) + wlen(A, o, 0, 0.5, 0) + wlen(A, o, 0, 0, 0.5)) / 3;
      const nb = Math.max(5, Math.min(24, Math.round(Math.PI * rw / (U0 * 6)))), dphi = Math.PI / nb;
      for (let j = 0; j < nb && !full; j++) {
        const phi = -Math.PI / 2 + (j + 0.5) * dphi, cp = Math.cos(phi), sp = Math.sin(phi);
        const ns = Math.max(3, Math.round(nb * 2 * cp)), hw = Math.sin(Math.PI / ns);
        for (let s2 = 0; s2 < ns && !full; s2++) {
          const th = 2 * Math.PI * (s2 + 0.5 * (j % 2)) / ns, c = Math.cos(th), sn = Math.sin(th);
          const nrm = [cp * c, sp, cp * sn];
          patch(A, o, { c: nrm.map(x => x * 0.5), du: [-sn * 0.5 * cp * hw, 0, c * 0.5 * cp * hw], dv: [-sp * c * 0.5 * Math.sin(dphi / 2), cp * 0.5 * Math.sin(dphi / 2), -sp * sn * 0.5 * Math.sin(dphi / 2)], n: nrm }, k0 + j * 131 + s2, blockStyle);
        }
      }
    }
  };
  for (let q = 0; q < n && !full; q++) {
    const s2 = cand[order[q] * 2], i = cand[order[q] * 2 + 1], base = src[s2], o = i * 16, prim = DETAILED[s2];
    if (size[order[q]] < U0 * 1.2) break; // sorted: the rest are smaller still
    col = [base[o + 3], base[o + 7], base[o + 11]];
    mat = MAT[g.mat] == null || MAT[g.mat] < 0 ? base[o + 15] : MAT[g.mat];
    if (prim !== BOX) { shape(prim, base, o, i, pick(mulberry32(((g.seed | 0) * 40503 + i * 131 + prim * 7 + 17) >>> 0))); continue; }
    const cols = [[base[o], base[o + 1], base[o + 2]], [base[o + 4], base[o + 5], base[o + 6]], [base[o + 8], base[o + 9], base[o + 10]]];
    const lens = cols.map(c2 => Math.hypot(...c2));
    const center = [base[o + 12], base[o + 13], base[o + 14]];
    col = [base[o + 3], base[o + 7], base[o + 11]];
    const bm = base[o + 15];
    const blockStyle = pick(mulberry32(((g.seed | 0) * 40503 + i * 131 + 17) >>> 0));
    mat = MAT[g.mat] == null || MAT[g.mat] < 0 ? bm : MAT[g.mat];
    for (let k = 0; k < 3 && !full; k++) {
      if (!(lens[k] > 0)) continue;
      const a = (k + 1) % 3, b = (k + 2) % 3;
      for (const sgn of [1, -1]) {
        if (full) break;
        // the face frame: normal, an in-face axis, and the third axis from their cross product (right-handed)
        const N = cols[k].map(x => x / lens[k] * sgn);
        const faceUp = N[1];
        if (faceUp > 0.7 ? !g.top : faceUp < -0.7 ? !g.bottom : !g.sides) continue;
        if (!(lens[a] > 0 && lens[b] > 0)) continue;
        u = cols[a].map(x => x / lens[a]);
        v = [N[1] * u[2] - N[2] * u[1], N[2] * u[0] - N[0] * u[2], N[0] * u[1] - N[1] * u[0]];
        const vl = Math.hypot(...v); if (!(vl > 1e-9)) continue; v = v.map(x => x / vl);
        nn = N; hu = lens[a] / 2; hv = lens[b] / 2;
        if (inset) { // a bar of an isometric sculpture: no detail on its end caps, nor where corners cover its ends
          if (lens[k] > 1.5 * Math.max(lens[a], lens[b])) continue;
          if (lens[a] >= lens[b]) hu -= inset; else hv -= inset;
          if (hu <= 0 || hv <= 0) continue;
        }
        C = [center[0] + N[0] * lens[k] / 2, center[1] + N[1] * lens[k] / 2, center[2] + N[2] * lens[k] / 2];
        U = Math.min(U0, Math.min(hu, hv) * 0.8); H = (+g.height || 0.5) * U;
        if (Math.min(hu, hv) * 2 < U0 * 0.6) continue; // too small a face for this detail size
        rnd = mulberry32(((g.seed | 0) * 2654435761 + i * 97 + k * 7 + (sgn > 0 ? 1 : 0)) >>> 0);
        let style = g.style;
        if (!STY[style]) style = g.perBlock ? blockStyle : pick(rnd);
        if (style === 'rooftop' && faceUp < 0.7) style = 'panels'; // masts and tanks stand on tops only
        runStyle(style);
      }
    }
  }
  // ---- flat rects (floor, walls): tiles of about 10 detail units, each detailed as a face of its own
  if (rects) for (const Rc of rects) {
    if (full) break;
    const T = U0 * 10, nu = Math.max(1, Math.round(Rc.hu * 2 / T)), nv2 = Math.max(1, Math.round(Rc.hv * 2 / T));
    const tu = Rc.hu * 2 / nu, tv = Rc.hv * 2 / nv2, gap = Math.min(tu, tv) * 0.04;
    col = Rc.color; mat = MAT[g.mat] == null || MAT[g.mat] < 0 ? Rc.mat : MAT[g.mat];
    for (let a = 0; a < nu && !full; a++) for (let b = 0; b < nv2 && !full; b++) {
      const x = -Rc.hu + (a + 0.5) * tu, y = -Rc.hv + (b + 0.5) * tv;
      if (Rc.clear && x > Rc.clear[0] && x < Rc.clear[2] && y > Rc.clear[1] && y < Rc.clear[3]) continue;
      u = Rc.u; v = Rc.v; nn = Rc.n;
      C = [Rc.c[0] + u[0] * x + v[0] * y, Rc.c[1] + u[1] * x + v[1] * y, Rc.c[2] + u[2] * x + v[2] * y];
      hu = tu / 2 - gap; hv = tv / 2 - gap;
      U = Math.min(U0, Math.min(hu, hv) * 0.8); H = (+g.height || 0.5) * U;
      rnd = mulberry32(((g.seed | 0) * 2654435761 + (Rc.key | 0) * 7919 + a * 613 + b * 37) >>> 0);
      let style = g.style;
      if (!STY[style]) style = pick(rnd);
      if (style === 'rooftop' && nn[1] < 0.7) style = 'panels';
      runStyle(style);
    }
  }
  return { parts, full };
}

// Detail for the scene planes: { name: groups (one Float32Array of 16-float instances per primitive) }.
// list: [{ name, geom (planeGeom), p (the plane's settings, with p.giz) }]; bounds: the structure's bounds.
const FIN_MAT = { matte: 1, glossy: 2, metal: 3, mirror: 4 };
export function planeDetail(list, bounds) {
  const out = {}; let parts = 0, full = false;
  list.forEach((P, k) => {
    const G = P.p.giz; if (!G || !G.on) return;
    const bk = PRIMS.map(() => {
      const B = { a: new Float32Array(16 * 256), n: 0 };
      B.push = (M, r, g2, b2, m) => {
        if ((B.n + 1) * 16 > B.a.length) { const na = new Float32Array(B.a.length * 2); na.set(B.a); B.a = na; }
        const o = B.n * 16, A = B.a;
        A[o] = M[0]; A[o + 1] = M[1]; A[o + 2] = M[2]; A[o + 3] = r; A[o + 4] = M[3]; A[o + 5] = M[4]; A[o + 6] = M[5]; A[o + 7] = g2;
        A[o + 8] = M[6]; A[o + 9] = M[7]; A[o + 10] = M[8]; A[o + 11] = b2; A[o + 12] = M[9]; A[o + 13] = M[10]; A[o + 14] = M[11]; A[o + 15] = m;
        B.n++;
      };
      return B;
    });
    const g = P.geom, c3 = hexToRgb(P.p.color || '#cccccc');
    // the floor and ceiling stay bare under / over the structure itself
    let clear = null;
    if (Math.abs(g.n[1]) > 0.7) {
      const m = bounds.radius * 0.02, dx = [bounds.min[0] - g.c[0], bounds.max[0] - g.c[0]], dz = [bounds.min[2] - g.c[2], bounds.max[2] - g.c[2]];
      const ux = g.u[0] !== 0 ? g.u[0] : 0, vz = g.v[2];
      const xs = dx.map(d => d * ux), ys = dz.map(d => d * vz);
      clear = [Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m, Math.max(...ys) + m];
    }
    const r = addDetail(null, bk, Object.assign({}, GIZ_DEFAULT, G), bounds, [{ c: g.c, n: g.n, u: g.u, v: g.v, hu: g.hu, hv: g.hv, color: c3, mat: FIN_MAT[P.p.finish] || 1, key: k + 1, clear }]);
    parts += r.parts; full = full || r.full;
    out[P.name] = bk.map(B => B.a.subarray(0, B.n * 16));
  });
  return { groups: out, parts, full };
}
