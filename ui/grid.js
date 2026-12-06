// grid.js — the editing grid over the render: a drawing aid for the transform triangles (never rendered or saved
// with the flame). The lattice grids live in flame coordinates (origin at 0, 0, sized in flame units), so they turn
// and zoom with the camera like the triangles; the composition grid lies on the image frame. With Snap on, a dragged
// triangle corner (or the whole triangle, by its O corner) is pulled to the grid's nodes and lines, rotation to the
// grid's angles and scaling to its spacing. Ported from Recurror's grids (engine/grid.js there).
//
// Types
//   square, dots      square lattice (rotatable)
//   tri               equilateral triangles (lines at 0°, 60°, 120°)
//   iso               isometric paper: verticals and ±30° lines (the triangle lattice turned 90°)
//   hex               honeycomb (snaps to corners and centres)
//   polar             rings and spokes round the origin
//   logpolar          rings in geometric steps and spokes, so every cell is (nearly) square
//   spiral            two crossing families of logarithmic spirals (the sunflower pattern)
//   golden            composition on the image frame: thirds, golden sections, diagonals and a golden spiral

export const GRID_TYPES = [['square', 'Square'], ['dots', 'Dots'], ['tri', 'Triangular'], ['iso', 'Isometric'], ['hex', 'Hexagonal'],
  ['polar', 'Polar (rings and spokes)'], ['logpolar', 'Log-polar (square cells)'], ['spiral', 'Spirals (sunflower)'], ['golden', 'Composition (thirds, golden)']];
export const GRID_DEFAULTS = { on: false, type: 'square', size: 1, sub: 4, spokes: 24, angle: 0, opacity: 1, snap: true, strength: 0.5 };
// which settings each type uses (the panel shows only those)
export const GRID_USES = {
  size: ['square', 'dots', 'tri', 'iso', 'hex', 'polar', 'logpolar', 'spiral'],
  sub: ['square', 'dots', 'tri', 'iso', 'hex', 'polar'],
  spokes: ['polar', 'logpolar', 'spiral'],
  angle: ['square', 'dots', 'tri', 'iso', 'hex', 'polar', 'logpolar', 'spiral', 'golden'],
};
const PHI = (1 + Math.sqrt(5)) / 2;
const S3 = Math.sqrt(3) / 2;
const TAU = Math.PI * 2;

/** Grid from the settings (null when off). frame: the image frame, for the composition grid. */
export function gridOf(s) {
  if (!s || !s.on) return null;
  const type = GRID_TYPES.some(t => t[0] === s.type) ? s.type : 'square';
  return {
    type,
    size: Math.max(1e-4, +s.size || 1),
    sub: Math.max(1, Math.round(+s.sub || 4)),
    spokes: Math.max(4, Math.round(+s.spokes || 24)),
    angle: (+s.angle || 0) * Math.PI / 180,
    alpha: Math.max(0.05, Math.min(1, s.opacity ?? 1)),
    ox: 0, oy: 0,
  };
}

/** Log-polar ring ratio: rings this far apart make square-looking cells with the spokes. */
export function logQ(g) { return Math.exp(TAU / g.spokes); }

// lattice work is done in grid space: rotated by -angle (and a further 90° for isometric) about the origin
function frame(g) {
  const a = g.angle + (g.type === 'iso' ? Math.PI / 2 : 0);
  const c = Math.cos(a), s = Math.sin(a);
  return {
    to: (x, y) => { const dx = x - g.ox, dy = y - g.oy; return { x: c * dx + s * dy, y: -s * dx + c * dy }; },
    from: (u, v) => ({ x: g.ox + c * u - s * v, y: g.oy + s * u + c * v }),
    a,
  };
}
const lineThrough = (p, dx, dy, L) => ({ pts: [{ x: p.x - dx * L, y: p.y - dy * L }, { x: p.x + dx * L, y: p.y + dy * L }] });

/** Composition guides on a W×H frame (screen units): thirds, golden sections, diagonals and a golden spiral. */
export function composition(W, H, angle) {
  const xs = [W / 3, 2 * W / 3, W / PHI / PHI, W / PHI], ys = [H / 3, 2 * H / 3, H / PHI / PHI, H / PHI];
  const lines = [];
  for (const x of xs) lines.push([{ x, y: 0 }, { x, y: H }]);
  for (const y of ys) lines.push([{ x: 0, y }, { x: W, y }]);
  lines.push([{ x: 0, y: 0 }, { x: W, y: H }], [{ x: W, y: 0 }, { x: 0, y: H }]);
  const points = [];
  for (const x of xs) for (const y of ys) points.push({ x, y });
  points.push({ x: W / 2, y: H / 2 });
  const spiral = goldenSpiral(W, H, Math.round((angle / (Math.PI / 2)) % 4 + 4) % 4);
  return { lines, points, spiral };
}
function goldenSpiral(W, H, turn) {
  const land = W >= H;
  let rw = land ? Math.min(W, H * PHI) : Math.min(W, H / PHI), rh = land ? rw / PHI : rw * PHI;
  let x = (W - rw) / 2, y = (H - rh) / 2;
  const pts = [];
  let dir = turn;
  for (let k = 0; k < 12; k++) {
    const s = Math.min(rw, rh);
    let cx, cy, a0;
    if (dir === 0) { cx = x + s; cy = y + s; a0 = Math.PI; x += s; rw -= s; }
    else if (dir === 1) { cx = x; cy = y + s; a0 = -Math.PI / 2; y += s; rh -= s; }
    else if (dir === 2) { cx = x + rw - s; cy = y; a0 = 0; rw -= s; }
    else { cx = x + s; cy = y + rh - s; a0 = Math.PI / 2; rh -= s; }
    for (let t = 0; t <= 8; t++) { const a = a0 + t / 8 * Math.PI / 2; pts.push({ x: cx + Math.cos(a) * s, y: cy + Math.sin(a) * s }); }
    dir = (dir + 1) % 4;
    if (s < 0.5) break;
  }
  return pts;
}

/**
 * Snap targets near (x, y) in flame units: the nearest nodes and the lines through them.
 * M (the view): toW(sx, sy) and the frame size W, H, for the composition grid.
 */
export function gridSnapTargets(g, x, y, M) {
  const points = [], lines = [];
  const m = g.size / g.sub;
  if (g.type === 'square' || g.type === 'dots') {
    const F = frame(g), q = F.to(x, y);
    const i0 = Math.round(q.x / m), j0 = Math.round(q.y / m);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) points.push(F.from(i * m, j * m));
    if (g.type === 'square') {
      const c = Math.cos(F.a), s = Math.sin(F.a);
      lines.push(lineThrough(F.from(i0 * m, q.y), -s, c, 4 * m), lineThrough(F.from(q.x, j0 * m), c, s, 4 * m));
    }
  } else if (g.type === 'tri' || g.type === 'iso') {
    const F = frame(g), q = F.to(x, y);
    const v = q.y / (m * S3), u = q.x / m - v / 2;
    const i0 = Math.round(u), j0 = Math.round(v);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) points.push(F.from((i + j / 2) * m, j * m * S3));
    const P = F.from((i0 + j0 / 2) * m, j0 * m * S3);
    for (const k of [0, 1, 2]) { const t = F.a + k * Math.PI / 3; lines.push(lineThrough(P, Math.cos(t), Math.sin(t), 4 * m)); }
  } else if (g.type === 'hex') {
    // flat-topped hexagons with edge e = size: corners and centres together form the triangular lattice
    // a = (e, 0), b = (e/2, e·√3/2); centres are the points with (i − j) ≡ 0 (mod 3)
    const e = g.size, F = frame(g), q = F.to(x, y);
    const v = q.y / (e * S3), u = q.x / e - v / 2;
    const i0 = Math.round(u), j0 = Math.round(v);
    const near = [];
    for (let i = i0 - 2; i <= i0 + 2; i++) for (let j = j0 - 2; j <= j0 + 2; j++) near.push({ ...F.from((i + j / 2) * e, j * e * S3), centre: ((i - j) % 3 + 3) % 3 === 0, i, j });
    for (const p of near) points.push({ x: p.x, y: p.y });
    for (const p of near) {
      if (p.centre) continue;
      for (const [di, dj] of [[1, 0], [0, 1], [-1, 1]]) {
        const i = p.i + di, j = p.j + dj;
        if (((i - j) % 3 + 3) % 3 === 0) continue;
        lines.push({ pts: [{ x: p.x, y: p.y }, F.from((i + j / 2) * e, j * e * S3)] });
      }
    }
  } else if (g.type === 'polar' || g.type === 'logpolar') {
    const dx = x - g.ox, dy = y - g.oy;
    const r = Math.hypot(dx, dy), th = Math.atan2(dy, dx) - g.angle;
    const step = TAU / g.spokes, a0 = Math.round(th / step);
    points.push({ x: g.ox, y: g.oy });
    const ringR = g.type === 'polar' ? (k) => k * m : (k) => g.size * Math.pow(logQ(g), k);
    const k0 = g.type === 'polar' ? Math.round(r / m) : Math.round(Math.log(Math.max(r, 1e-9) / g.size) / Math.log(logQ(g)));
    for (let k = k0 - 1; k <= k0 + 1; k++) {
      const R = ringR(k);
      if (!(R > 0)) continue;
      for (let a = a0 - 1; a <= a0 + 1; a++) points.push({ x: g.ox + Math.cos(a * step + g.angle) * R, y: g.oy + Math.sin(a * step + g.angle) * R });
    }
    const R0 = ringR(k0);
    if (R0 > 0) {
      const ring = [];
      for (let t = -6; t <= 6; t++) { const a = th + g.angle + t * step / 4; ring.push({ x: g.ox + Math.cos(a) * R0, y: g.oy + Math.sin(a) * R0 }); }
      lines.push({ pts: ring });
    }
    const sa = a0 * step + g.angle;
    lines.push({ pts: [{ x: g.ox, y: g.oy }, { x: g.ox + Math.cos(sa) * (r + 4 * g.size), y: g.oy + Math.sin(sa) * (r + 4 * g.size) }] });
  } else if (g.type === 'spiral') {
    const dx = x - g.ox, dy = y - g.oy;
    const r = Math.max(1e-9, Math.hypot(dx, dy)), th = Math.atan2(dy, dx) - g.angle;
    const q = logQ(g), step = TAU / g.spokes;
    const u = Math.log(r / g.size) / Math.log(q), v = th / step;
    const s = Math.round((u + v) / 2), d = Math.round((u - v) / 2);
    for (let a = s - 1; a <= s + 1; a++) for (let b = d - 1; b <= d + 1; b++) {
      const R = g.size * Math.pow(q, a + b), t = (a - b) * step + g.angle;
      points.push({ x: g.ox + Math.cos(t) * R, y: g.oy + Math.sin(t) * R });
    }
    for (const sg of [1, -1]) {
      const pts = [];
      const cc = Math.round((u - sg * v) / 2) * 2;
      for (let t = -8; t <= 8; t++) {
        const vv = v + t * 0.25, R = g.size * Math.pow(q, cc + sg * vv), a = vv * step + g.angle;
        pts.push({ x: g.ox + Math.cos(a) * R, y: g.oy + Math.sin(a) * R });
      }
      lines.push({ pts });
    }
  } else if (g.type === 'golden' && M) {
    const C = composition(M.W, M.H, g.angle);
    const w = (p) => { const [wx, wy] = M.toW(p.x, p.y); return { x: wx, y: wy }; };
    for (const p of C.points) points.push(w(p));
    for (const L of C.lines) lines.push({ pts: L.map(w) });
    lines.push({ pts: C.spiral.map(w) });
  }
  return { points, lines };
}

/** The nearest target: nodes first (a little wider reach), then lines. */
export function snapTo(t, x, y, reach) {
  let best = null, bd = reach * 1.4;
  for (const p of t.points) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = { x: p.x, y: p.y, onLine: false }; } }
  if (best) return best;
  bd = reach;
  for (const l of t.lines) {
    const P = l.pts;
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1];
      const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
      if (L2 < 1e-24) continue;
      const u = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L2));
      const qx = a.x + dx * u, qy = a.y + dy * u, d = Math.hypot(qx - x, qy - y);
      if (d < bd) { bd = d; best = { x: qx, y: qy, onLine: true }; }
    }
  }
  return best;
}

/**
 * The grid's pull on a point (flame units). Strength sets the reach (0 = off, 1 = 40 px on screen); inside 60 % of
 * it the point lands on the target, beyond that it is pulled part of the way, fading to nothing at the edge.
 * Returns { x, y, hit } (hit: the target, when it pulled).
 */
export function gridSnap(g, strength, x, y, M) {
  const reach = 40 * strength / M.ppu;
  if (!(reach > 0)) return { x, y, hit: null };
  const hit = snapTo(gridSnapTargets(g, x, y, M), x, y, reach);
  if (!hit) return { x, y, hit: null };
  const d = Math.hypot(hit.x - x, hit.y - y);
  const t = Math.min(1, Math.max(0, (d - 0.6 * reach) / (0.4 * reach)));
  const w = 1 - t * t * (3 - 2 * t);
  return { x: x + (hit.x - x) * w, y: y + (hit.y - y) * w, hit };
}

/** The angle step rotation snaps to (radians), and the grid's own angle it counts from. */
export function gridAngleStep(g) {
  if (g.type === 'polar' || g.type === 'logpolar' || g.type === 'spiral') return TAU / g.spokes;
  if (g.type === 'tri' || g.type === 'iso' || g.type === 'hex') return Math.PI / 6;
  return Math.PI / 12;
}
/** Snap an angle (radians, the screen-independent flame angle) to the grid's steps when within the tolerance. */
export function snapAngle(g, strength, a) {
  const step = gridAngleStep(g), tol = (2 + 18 * strength) * Math.PI / 180;
  const k = Math.round((a - g.angle) / step), t = g.angle + k * step;
  let d = a - t; d = Math.atan2(Math.sin(d), Math.cos(d));
  return Math.abs(d) <= tol ? t : a;
}
/** Snap a length (flame units) to the grid's spacing (log-polar and spirals: their rings) when within reach. */
export function snapLength(g, strength, L, M) {
  if (!(L > 0)) return L;
  const reach = 40 * strength / M.ppu;
  let t;
  if (g.type === 'logpolar' || g.type === 'spiral') { const q = logQ(g); t = g.size * Math.pow(q, Math.round(Math.log(L / g.size) / Math.log(q))); }
  else if (g.type === 'golden') return L;
  else if (g.type === 'hex') t = Math.max(1, Math.round(L / g.size)) * g.size;
  else { const m = g.size / g.sub; t = Math.max(1, Math.round(L / m)) * m; }
  return Math.abs(t - L) <= reach ? t : L;
}

/**
 * Draw the grid. M: P(x, y) -> [sx, sy] (flame units to CSS pixels), toW(sx, sy) -> [x, y], ppu (pixels per flame
 * unit), W, H (the canvas in CSS pixels). Minor lines fade out (then majors) when closer than a few pixels.
 */
export function drawGrid(ctx, g, M) {
  const { P, ppu, W, H } = M;
  ctx.save();
  ctx.setLineDash([]);
  const m = g.size / g.sub;
  const minorOn = m * ppu >= 7, majorOn = g.size * ppu >= 5;
  const A = g.alpha;
  const minorCol = `rgba(148,163,184,${0.18 * A})`, majorCol = `rgba(148,163,184,${0.4 * A})`, axisCol = `rgba(253,186,116,${0.5 * A})`;
  // the visible part, as a circle in flame units
  const cs = [M.toW(0, 0), M.toW(W, 0), M.toW(0, H), M.toW(W, H)];
  const vcx = cs.reduce((s, c) => s + c[0], 0) / 4, vcy = cs.reduce((s, c) => s + c[1], 0) / 4;
  const vR = Math.max(...cs.map(c => Math.hypot(c[0] - vcx, c[1] - vcy))) + 1e-9;
  const line = (ax, ay, bx, by) => { const a = P(ax, ay), b = P(bx, by); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); };
  const poly = (pts) => { pts.forEach((q, i) => { const s = P(q.x, q.y); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); }); };
  const pass = (col, width, each) => { ctx.strokeStyle = col; ctx.lineWidth = width; ctx.beginPath(); each(); ctx.stroke(); };
  // a family of parallel lines at angle t, spaced d apart through the origin, across the view
  const family = (t, d, skipEvery = 0, only0 = false) => {
    const ux = Math.cos(t), uy = Math.sin(t), nx = -uy, ny = ux;
    const c0 = (vcx - g.ox) * nx + (vcy - g.oy) * ny;
    let k0 = Math.floor((c0 - vR) / d), k1 = Math.ceil((c0 + vR) / d);
    if (only0) { if (k0 > 0 || k1 < 0) return; k0 = k1 = 0; }
    if (k1 - k0 > 4000) return;
    for (let k = k0; k <= k1; k++) {
      if (skipEvery && k % skipEvery === 0) continue;
      const px = g.ox + nx * k * d, py = g.oy + ny * k * d;
      const s = (vcx - px) * ux + (vcy - py) * uy;
      line(px + ux * (s - vR), py + uy * (s - vR), px + ux * (s + vR), py + uy * (s + vR));
    }
  };
  const ringR = Math.hypot(vcx - g.ox, vcy - g.oy) + vR;
  const O = P(g.ox, g.oy);
  const ring = (r) => { ctx.moveTo(O[0] + r * ppu, O[1]); ctx.arc(O[0], O[1], r * ppu, 0, TAU); };
  if (g.type === 'square') {
    const grid = (step, skip) => { family(g.angle, step, skip); family(g.angle + Math.PI / 2, step, skip); };
    if (minorOn && g.sub > 1) pass(minorCol, 1, () => grid(m, g.sub));
    if (majorOn) pass(majorCol, 1, () => grid(g.size, 0));
    pass(axisCol, 1, () => { family(g.angle, g.size, 0, true); family(g.angle + Math.PI / 2, g.size, 0, true); });
  } else if (g.type === 'dots') {
    const step = minorOn ? m : (majorOn ? g.size : 0);
    if (step) {
      const F = frame(g), k = Math.round(g.size / step), n = Math.ceil(vR / step) + 1;
      const q = F.to(vcx, vcy), ic = Math.round(q.x / step), jc = Math.round(q.y / step);
      if ((2 * n + 1) ** 2 < 80000) for (let i = ic - n; i <= ic + n; i++) for (let j = jc - n; j <= jc + n; j++) {
        const Q = F.from(i * step, j * step), s = P(Q.x, Q.y);
        if (s[0] < -4 || s[0] > W + 4 || s[1] < -4 || s[1] > H + 4) continue;
        const major = (i % k === 0) && (j % k === 0), origin = i === 0 && j === 0;
        ctx.fillStyle = origin ? `rgba(253,186,116,${0.8 * A})` : major ? `rgba(203,213,225,${0.75 * A})` : `rgba(148,163,184,${0.5 * A})`;
        const r = origin ? 2.6 : major ? 1.8 : 1.1;
        ctx.fillRect(s[0] - r, s[1] - r, 2 * r, 2 * r);
      }
    }
  } else if (g.type === 'tri' || g.type === 'iso') {
    const base = g.angle + (g.type === 'iso' ? Math.PI / 2 : 0);
    const fam = (step, skip, only0) => { for (const k of [0, 1, 2]) family(base + k * Math.PI / 3, step * S3, skip, only0); };
    if (minorOn && g.sub > 1) pass(minorCol, 1, () => fam(m, g.sub));
    if (majorOn) pass(majorCol, 1, () => fam(g.size, 0));
    pass(axisCol, 1, () => fam(g.size, 0, true));
  } else if (g.type === 'hex') {
    const e = g.size;
    if (minorOn && g.sub > 1) pass(minorCol, 1, () => { for (const k of [0, 1, 2]) family(g.angle + k * Math.PI / 3, (e / g.sub) * S3, 0); });
    if (e * ppu >= 5) pass(majorCol, 1, () => {
      const c = Math.cos(g.angle), s = Math.sin(g.angle);
      const at = (u, v) => ({ x: g.ox + c * u - s * v, y: g.oy + s * u + c * v });
      const dx = vcx - g.ox, dy = vcy - g.oy, qu = c * dx + s * dy, qv = -s * dx + c * dy;
      const ni = Math.ceil(vR / (1.5 * e)) + 1, nj = Math.ceil(vR / (e * 2 * S3)) + 1;
      const ic = Math.round(qu / (1.5 * e));
      if ((2 * ni + 1) * (2 * nj + 3) > 40000) return;
      for (let i = ic - ni; i <= ic + ni; i++) {
        const jc = Math.round((qv - i * e * S3) / (e * 2 * S3));
        for (let j = jc - nj; j <= jc + nj; j++) {
          const cu = i * 1.5 * e, cv = (i * S3 + j * 2 * S3) * e;
          const C = at(cu, cv);
          if (Math.hypot(C.x - vcx, C.y - vcy) > vR + 2 * e) continue;
          // three edges per cell (corners 5 → 0 → 1 → 2) draw every edge of the tiling exactly once
          [5, 0, 1, 2].forEach((k, n) => {
            const Q = at(cu + e * Math.cos(k * Math.PI / 3), cv + e * Math.sin(k * Math.PI / 3)), sq = P(Q.x, Q.y);
            if (n) ctx.lineTo(sq[0], sq[1]); else ctx.moveTo(sq[0], sq[1]);
          });
        }
      }
    });
  } else if (g.type === 'polar' || g.type === 'logpolar') {
    const R = ringR;
    if (g.type === 'polar') {
      if (minorOn && g.sub > 1) pass(minorCol, 1, () => { for (let k = 1; k * m <= R && k < 4000; k++) if (k % g.sub) ring(k * m); });
      if (majorOn) pass(majorCol, 1, () => {
        for (let k = 1; k * g.size <= R && k < 4000; k++) ring(k * g.size);
        for (let a = 0; a < g.spokes; a++) { const t = a * TAU / g.spokes + g.angle; line(g.ox, g.oy, g.ox + Math.cos(t) * R, g.oy + Math.sin(t) * R); }
      });
    } else {
      const q = logQ(g);
      pass(majorCol, 1, () => {
        for (let r = g.size; r <= R; r *= q) ring(r);
        let rIn = g.size;
        for (let r = g.size / q; r * ppu * (q - 1) >= 5 && r > 1e-12; r /= q) { ring(r); rIn = r; }
        for (let a = 0; a < g.spokes; a++) { const t = a * TAU / g.spokes + g.angle; line(g.ox + Math.cos(t) * rIn, g.oy + Math.sin(t) * rIn, g.ox + Math.cos(t) * R, g.oy + Math.sin(t) * R); }
      });
    }
    pass(axisCol, 1, () => ring(g.size));
  } else if (g.type === 'spiral') {
    const R = ringR, q = logQ(g), lq = Math.log(q), step = TAU / g.spokes;
    const uMax = Math.log(R / g.size) / lq + 1;
    let uMin = 0; { let r = g.size; while (r * ppu * (q - 1) >= 4 && r > 1e-12 && uMin > -400) { r /= q; uMin--; } }
    pass(majorCol, 1, () => {
      for (const sg of [1, -1]) for (let c = 0; c < g.spokes; c += 2) {
        const pts = [];
        for (let uu = uMin; uu <= uMax; uu += 0.125) {
          const vv = (uu - c) * sg, R2 = g.size * Math.pow(q, uu), t = vv * step + g.angle;
          pts.push({ x: g.ox + Math.cos(t) * R2, y: g.oy + Math.sin(t) * R2 });
        }
        poly(pts);
      }
    });
  } else if (g.type === 'golden') {
    // on the image frame (screen units)
    const C = composition(W, H, g.angle);
    const spoly = (pts) => pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    pass(majorCol, 1, () => { for (const L of [...C.lines.slice(0, 2), ...C.lines.slice(4, 6)]) spoly(L); });
    pass(axisCol, 1, () => { for (const L of [...C.lines.slice(2, 4), ...C.lines.slice(6, 8)]) spoly(L); });
    pass(minorCol, 1, () => { for (const L of C.lines.slice(8)) spoly(L); });
    pass(axisCol, 1.5, () => spoly(C.spiral));
  }
  ctx.restore();
}
