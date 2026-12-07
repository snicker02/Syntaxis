// Syntaxis — detail pass ("gizmology" / greebles): small parts on the faces of the boxes after the structure is grown.
// The face layouts follow Brad's Greeb map engines, built here in 3D from the ordinary primitives, so both renderers,
// the solid mesh and every export see real geometry:
//   panels   — recursive grid split into raised plates, inset micro-plates, vents, blocks and bolted hatches (Classic Grid)
//   pipes    — pipe runs on stand-offs with flanges, elbows, T-branches, valves and caps (Tech-Pipe Conduit)
//   conduits — orthogonal wiring walks with joints and end pins (Wyre Circuit)
//   chip     — shallow die panels with bus lanes, transistor cells and vias (Silicon Wafer)
//   mixed    — each face picks one
// Sizes are absolute (relative to the whole structure), so detail keeps one scale across big and small blocks — the
// sense of scale greebles exist for. A part budget stops the count running away; the biggest blocks are detailed first.
// MIT © 2026 Brad Stefanov (snicker02)

import { hexToRgb, mulberry32 } from './math.js';

export const GIZ_STYLES = [['mixed', 'Mixed'], ['panels', 'Panels (grid plates)'], ['pipes', 'Pipes'], ['conduits', 'Conduits (wiring)'], ['chip', 'Chip (silicon die)']];
export const GIZ_DEFAULT = {
  on: false, style: 'mixed', density: 0.6, size: 0.25, height: 0.5, top: true, sides: true, bottom: false,
  shade: 0.25, mat: 'inherit', glow: 0.12, glowColor: '#3ad8ff', budget: 150000, seed: 1,
};
const MAT = { inherit: -1, matte: 1, glossy: 2, metal: 3, mirror: 4, glass: 5, glow: 6 };
const BOX = 0, SPHERE = 1, CYL = 2; // PRIMS order (meshes.js)

// groups: per-primitive instance arrays (16 floats each, world space); buckets: the generator's buckets to add to.
// Returns the number of parts added (and whether the budget stopped it).
export function addDetail(groups, buckets, g, bounds) {
  g = Object.assign({}, GIZ_DEFAULT, g || {});
  const base = groups[BOX] ? groups[BOX].slice() : new Float32Array(0), n = base.length / 16;
  if (!n || !(bounds && bounds.radius > 0)) return { parts: 0, full: false };
  const U0 = Math.max(1e-6, (+g.size || 0.25) * 0.1 * bounds.radius); // detail unit
  const dens = Math.min(1, Math.max(0, +g.density));
  const budget = Math.max(0, +g.budget | 0);
  const glowRGB = hexToRgb(g.glowColor || '#3ad8ff');
  // biggest blocks first, so a budget spends itself where detail shows
  const order = new Uint32Array(n), size = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 16;
    size[i] = Math.max(Math.hypot(base[o], base[o + 1], base[o + 2]), Math.hypot(base[o + 4], base[o + 5], base[o + 6]), Math.hypot(base[o + 8], base[o + 9], base[o + 10]));
    order[i] = i;
  }
  order.sort((a, b) => size[b] - size[a]);
  let parts = 0, full = false;

  // ---- the current face (set per face below)
  let C, u, v, nn, hu, hv, U, H, rnd, col, mat;
  const put = (prim, ax, ay, az, bx, by, bz, cx, cy, cz, tx, ty, tz, rgb, m) => {
    if (parts >= budget) { full = true; return false; }
    buckets[prim].push([ax, ay, az, bx, by, bz, cx, cy, cz, tx, ty, tz], rgb[0], rgb[1], rgb[2], m);
    parts++; return true;
  };
  const at = (x, y, z) => [C[0] + u[0] * x + v[0] * y + nn[0] * z, C[1] + u[1] * x + v[1] * y + nn[1] * z, C[2] + u[2] * x + v[2] * y + nn[2] * z];
  const shadeCol = () => { const f = Math.max(0.15, 1 + (rnd() * 2 - 1) * g.shade); return [col[0] * f, col[1] * f, col[2] * f]; };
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
  const STY = { panels, pipes, conduits, chip };
  const MIX = [['panels', 0.4], ['pipes', 0.25], ['conduits', 0.2], ['chip', 0.15]];

  for (let q = 0; q < n && !full; q++) {
    const i = order[q], o = i * 16;
    const cols = [[base[o], base[o + 1], base[o + 2]], [base[o + 4], base[o + 5], base[o + 6]], [base[o + 8], base[o + 9], base[o + 10]]];
    const lens = cols.map(c2 => Math.hypot(...c2));
    if (Math.max(...lens) < U * 1.2) break; // sorted: the rest are smaller still
    const center = [base[o + 12], base[o + 13], base[o + 14]];
    col = [base[o + 3], base[o + 7], base[o + 11]];
    const bm = base[o + 15];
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
        C = [center[0] + N[0] * lens[k] / 2, center[1] + N[1] * lens[k] / 2, center[2] + N[2] * lens[k] / 2];
        U = Math.min(U0, Math.min(hu, hv) * 0.8); H = (+g.height || 0.5) * U;
        if (Math.min(hu, hv) * 2 < U0 * 0.6) continue; // too small a face for this detail size
        rnd = mulberry32(((g.seed | 0) * 2654435761 + i * 97 + k * 7 + (sgn > 0 ? 1 : 0)) >>> 0);
        let style = g.style;
        if (!STY[style]) { let t = rnd(); style = 'panels'; for (const [s2, w] of MIX) { if ((t -= w) < 0) { style = s2; break; } } }
        STY[style]();
      }
    }
  }
  return { parts, full };
}
