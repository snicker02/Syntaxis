// Hopper crystals — fractal bismuth hopper crystals, ported from Brad's Hopperforge into Syntaxis.
//
// A hopper is a stepped square crystal in a local frame (U, V, H) of unit axes: R square rings, each one step
// narrower than the last, as a bowl (walls stepping down into the middle) or a ziggurat (steps rising to the
// middle). Bismuth grows on a cubic lattice, so every frame stays at right angles. Children spawn recursively —
// on the rim corners, sideways off the faces (up = the face normal), on the inner terraces, and stacked on top —
// each a scaled copy, so the cluster is self-similar. Every ring becomes four boxes (or one solid box at the
// centre), coloured by the interference colour of a thin Bi₂O₃ film whose thickness grows with the level.
import { mulberry32 } from './math.js';
import { hopShapeOf } from './meshes.js';

export const HOP_DEFAULT = {
  on: false, seed: 7, levels: 4, profile: 'bowl', rings: 6, ringJitter: 1, depth: 0.55, aspect: 1, aspectJitter: 0.12,
  twist: 2.5, chirality: 'random', childScale: 0.46, scaleJitter: 0.22, corner: 0.55, side: 0.35, terrace: 0.45, stack: 0.3,
  shell: 0, colour: 'film', filmBase: 60, filmLevel: 35, filmRing: 7, filmJitter: 40, material: 'metal',
};
export const HOP_PROFILES = [['bowl', 'Bowl (hopper)'], ['ziggurat', 'Ziggurat (steps up)']];
export const HOP_COLOURS = [['film', 'Oxide film (iridescent)'], ['level', 'Iris gradient (Colour section)'], ['base', 'Base colour']];

const CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const neg = a => [-a[0], -a[1], -a[2]];
const toWorld = (h, lu, lv, lh) => [0, 1, 2].map(i => h.o[i] + lu * h.U[i] + lv * h.V[i] + lh * h.H[i]);
const axis = (h, a) => [0, 1, 2].map(i => a[0] * h.U[i] + a[1] * h.V[i] + a[2] * h.H[i]);

// Grow the hopper tree breadth first, level by level. Returns the hoppers and whether the box budget cut it short.
export function growHoppers(p, maxBoxes = 200000) {
  p = Object.assign({}, HOP_DEFAULT, p);
  const rng = mulberry32(((p.seed | 0) ^ 0x9E3779B9) >>> 0);
  const zig = p.profile === 'ziggurat';
  const spinOf = () => (p.chirality === 'cw' ? 1 : p.chirality === 'ccw' ? -1 : rng() < 0.5 ? 1 : -1);
  const make = (o, U, V, H, W, level, film) => {
    const A = Math.max(0.25, p.aspect * (1 + p.aspectJitter * (rng() * 2 - 1)));
    const R = Math.max(2, Math.min(16, Math.round(p.rings + (rng() * 2 - 1) * p.ringJitter)));
    const Hh = p.depth * W * 2 * (1 + 0.15 * (rng() * 2 - 1));
    return { o, U, V, H, W, A, Hh, R, spin: spinOf(), level, film };
  };
  const rimH = h => (zig ? h.Hh / h.R : h.Hh);
  const topAt = (h, k) => (zig ? (h.Hh * (k + 1)) / h.R : h.Hh * (1 - k / h.R));
  const sc = mult => Math.min(0.92, Math.max(0.05, p.childScale * mult * (1 + p.scaleJitter * (rng() * 2 - 1))));
  const kidFilm = h => h.film + p.filmLevel + p.filmJitter * (rng() - 0.5);
  const D = 2 * p.depth; // child height per unit half-width

  function spawn(h) {
    const kids = [], Wv = h.W * h.A, rh = rimH(h);
    for (const [su, sv] of CORNERS) { // corners: same up-axis, centred on the rim corner (Vicsek-like)
      if (rng() >= p.corner) continue;
      const Wc = h.W * sc(1), Hc = D * Wc;
      const o = toWorld(h, su * h.W * 0.92, sv * Wv * 0.92, Math.max(0, rh - 0.5 * Hc));
      let U = h.U, V = h.V;
      if (rng() < 0.5) { U = h.V; V = neg(h.U); } // 90° turn about H, handedness kept
      kids.push(make(o, U, V, h.H, Wc, h.level + 1, kidFilm(h)));
    }
    for (const [du, dv] of SIDES) { // sides: grows outward from a side face (up = the face normal)
      if (rng() >= p.side) continue;
      const Wc = h.W * sc(0.9), Hc = D * Wc, along = (rng() * 2 - 1) * 0.5;
      const lu = du !== 0 ? du * (h.W - 0.25 * Hc) : along * h.W;
      const lv = dv !== 0 ? dv * (Wv - 0.25 * Hc) : along * Wv;
      const lh = Math.max(0, rh * 0.5 - Wc * 0.6 * rng() + Wc * 0.3);
      const Hn = axis(h, [du, dv, 0]), Un = h.H.slice(), Vn = cross(Hn, Un); // U × V = H
      kids.push(make(toWorld(h, lu, lv, Math.min(lh, h.Hh * 0.8)), Un, Vn, Hn, Wc, h.level + 1, kidFilm(h)));
    }
    for (let i = 0; i < 3; i++) { // terraces: small hoppers sitting on the inner steps
      if (rng() >= p.terrace) continue;
      const k = 1 + Math.floor(rng() * (h.R - 1));
      const m = h.W * (1 - (k + 0.5) / h.R), side = Math.floor(rng() * 4), t = (rng() * 2 - 1) * m;
      const lu = side === 0 ? m : side === 1 ? -m : t, lv = side === 2 ? m * h.A : side === 3 ? -m * h.A : t * h.A;
      const Wc = h.W * sc(0.55), Hc = D * Wc;
      kids.push(make(toWorld(h, lu, lv, topAt(h, k) - 0.2 * Hc), h.U, h.V, h.H, Wc, h.level + 1, kidFilm(h)));
    }
    if (rng() < p.stack) { // stack: a large child seated on top, off centre — stepped towers
      const su = rng() < 0.5 ? -1 : 1, sv = rng() < 0.5 ? -1 : 1, Wc = h.W * sc(1.25);
      const lh = zig ? h.Hh : rimH(h) * 0.35;
      kids.push(make(toWorld(h, su * (h.W - Wc) * 0.6 * rng(), sv * (Wv - Wc) * 0.6 * rng(), lh), h.U, h.V, h.H, Wc, h.level + 1, kidFilm(h)));
    }
    return kids;
  }

  const root = make([0, 0, 0], [1, 0, 0], [0, 0, -1], [0, 1, 0], 1, 0, p.filmBase); // Y up, root half-width 1
  root.A = Math.max(0.25, p.aspect);
  const out = [root];
  let boxes = boxCount(root), level = [root], truncated = false;
  for (let L = 1; L < Math.max(1, p.levels | 0) && level.length; L++) {
    const next = [];
    for (const h of level) for (const k of spawn(h)) {
      const n = boxCount(k);
      if (boxes + n > maxBoxes) { truncated = true; break; }
      boxes += n; next.push(k);
    }
    out.push(...next); level = next;
    if (truncated) break;
  }
  return { hoppers: out, boxes, truncated, p };
}
const boxCount = h => 4 * (h.R - 1) + 1;

// Emit the boxes of every hopper: push(M12, r, g, b) with M12 = columns a, b, c (scaled axes) then the centre.
export function hopperBoxes(G, push, colourOf) {
  const { hoppers, p } = G, zig = p.profile === 'ziggurat';
  const tw = (+p.twist || 0) * Math.PI / 180, shell = Math.max(0, Math.min(1, +p.shell || 0));
  const M = new Float64Array(12);
  for (const h of hoppers) {
    const step = h.W / h.R, stepV = step * h.A;
    for (let k = 0; k < h.R; k++) {
      const a = h.W - k * step, b = a * h.A; // ring's outer half-extents
      const top = zig ? (h.Hh * (k + 1)) / h.R : h.Hh * (1 - k / h.R);
      const bot = shell > 0 ? Math.max(0, top - Math.max(h.Hh / h.R, shell * h.Hh)) : 0; // shell: hollow below the walls
      const ang = h.spin * tw * k, c = Math.cos(ang), s = Math.sin(ang);
      const U = [0, 1, 2].map(i => c * h.U[i] + s * h.V[i]), V = [0, 1, 2].map(i => -s * h.U[i] + c * h.V[i]);
      const rgb = colourOf(h, k);
      const box = (cu, cv, su, sv) => {
        const zc = (top + bot) / 2, sz = Math.max(1e-6, top - bot);
        for (let i = 0; i < 3; i++) {
          M[i] = U[i] * su; M[3 + i] = h.H[i] * sz; M[6 + i] = V[i] * sv;
          M[9 + i] = h.o[i] + cu * U[i] + cv * V[i] + zc * h.H[i];
        }
        push(M, rgb[0], rgb[1], rgb[2]);
      };
      if (k === h.R - 1 || a - step <= 1e-9) { box(0, 0, 2 * a, 2 * b); continue; } // the centre: one solid block
      box(a - step / 2, 0, step, 2 * b); box(-(a - step / 2), 0, step, 2 * b);
      box(0, b - stepV / 2, 2 * (a - step), stepV); box(0, -(b - stepV / 2), 2 * (a - step), stepV);
    }
  }
}

// ---- thin-film interference colour of a Bi₂O₃ layer (n ≈ 2.45) on bismuth, at normal incidence
// CIE 1931 colour matching, multi-lobe Gaussian fit (Wyman, Sloan & Shirley 2013).
const g = (x, m, s1, s2) => { const t = (x - m) / (x < m ? s1 : s2); return Math.exp(-0.5 * t * t); };
const xbar = l => 1.056 * g(l, 599.8, 37.9, 31.0) + 0.362 * g(l, 442.0, 16.0, 26.7) - 0.065 * g(l, 501.1, 20.4, 26.2);
const ybar = l => 0.821 * g(l, 568.8, 46.9, 40.5) + 0.286 * g(l, 530.9, 16.3, 31.1);
const zbar = l => 1.217 * g(l, 437.0, 11.8, 36.0) + 0.681 * g(l, 459.0, 26.0, 13.8);
const LAMBDA = []; for (let l = 380; l <= 780; l += 5) LAMBDA.push([l, xbar(l), ybar(l), zbar(l)]);
const YSUM = LAMBDA.reduce((s, q) => s + q[2], 0);
const N_OX = 2.45, R1 = (1 - N_OX) / (1 + N_OX), R2 = -0.72; // air|oxide, oxide|metal (metal-like phase flip)
const enc = v => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
const filmCache = new Map();
export function filmColour(d) {
  const key = Math.round(Math.max(0, d) * 2) / 2;
  let c = filmCache.get(key);
  if (c) return c;
  let X = 0, Y = 0, Z = 0;
  for (const [l, x, y, z] of LAMBDA) {
    const ph = 4 * Math.PI * N_OX * key / l, cr = Math.cos(ph), si = Math.sin(ph);
    const nr = R1 + R2 * cr, ni = R2 * si, dr = 1 + R1 * R2 * cr, di = R1 * R2 * si; // (r1 + r2 e^iδ) / (1 + r1 r2 e^iδ)
    const R = (nr * nr + ni * ni) / (dr * dr + di * di);
    X += R * x; Y += R * y; Z += R * z;
  }
  X /= YSUM; Y /= YSUM; Z /= YSUM;
  let r = 3.2406 * X - 1.5372 * Y - 0.4986 * Z, gg = -0.9689 * X + 1.8758 * Y + 0.0415 * Z, b = 0.0557 * X - 0.204 * Y + 1.057 * Z;
  const m = Math.min(r, gg, b); if (m < 0) { r -= m; gg -= m; b -= m; } // out of gamut: desaturate toward white
  // a bright metal: scale so the strongest channel sits near the top, then push the saturation up a little
  // (the eye reads bismuth's oxide as vivid; the bare thin-film spectrum is fairly pastel)
  const mx = Math.max(r, gg, b, 1e-6), L = (r + gg + b) / 3, sat = 1.6;
  c = [r, gg, b].map(v => { const q = L + (v - L) * sat; return Math.min(1, enc(Math.max(0, q / Math.max(mx, L + (mx - L) * sat) * 0.9))); });
  if (filmCache.size > 4000) filmCache.clear();
  filmCache.set(key, c);
  return c;
}

// ---- the hopper as maps: the same growth rules as transforms of the Hopper primitive (meshes.js), so the Maps
// section, variations, graph rules and everything else work on it. Each rule is one map whose chance (p) is the
// growth chance; Tree mode draws every level, coloured by the oxide film through the gradient.
// Frame: the parent hopper fills x, z ∈ [-½, ½], y ∈ [-h/2, h/2] (h = Height).
export function hopperMaps(p, shape) {
  p = Object.assign({}, HOP_DEFAULT, p);
  const h = shape.height, R = shape.steps, zig = shape.zig, tw = shape.twist;
  const c = Math.max(0.05, Math.min(0.9, +p.childScale || 0.46)), hc = c * h;
  const rim = zig ? -h / 2 + h / R : h / 2, top = k => (zig ? -h / 2 + h * (k + 1) / R : -h / 2 + h * (1 - k / R));
  const maps = [], f = v => +(+v).toFixed(6);
  const add = (o, chance, colour) => { if (chance > 0) maps.push(Object.assign({ on: true, kind: 'affine', tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, lock: true, w: 1, p: f(Math.min(1, chance)), color: colour }, o)); };
  // corners: centred on the rim corners; two of them turned 90°
  for (const [su, sv, turn] of [[1, 1, 0], [1, -1, 90], [-1, 1, 90], [-1, -1, 0]])
    add({ tx: f(su * 0.46), ty: f(rim), tz: f(sv * 0.46), ry: turn, sx: f(c), sy: f(c), sz: f(c) }, p.corner, '#e8c35a');
  // faces: grow sideways, up = the face normal
  const cs = c * 0.9, hs = cs * h, out = 0.5 + 0.25 * hs;
  add({ tx: f(out), rz: -90, sx: f(cs), sy: f(cs), sz: f(cs) }, p.side, '#c25ad6');
  add({ tx: f(-out), rz: 90, sx: f(cs), sy: f(cs), sz: f(cs) }, p.side, '#c25ad6');
  add({ tz: f(out), rx: 90, sx: f(cs), sy: f(cs), sz: f(cs) }, p.side, '#c25ad6');
  add({ tz: f(-out), rx: -90, sx: f(cs), sy: f(cs), sz: f(cs) }, p.side, '#c25ad6');
  // terraces: two small hoppers on the middle step, turned with it
  const k = Math.max(1, Math.floor(R / 2)), m = 0.5 * (1 - (k + 0.5) / R), ct = c * 0.55, ang = k * tw * Math.PI / 180;
  for (const [x, z] of [[m, 0], [0, -m]]) {
    const X = Math.cos(ang) * x + Math.sin(ang) * z, Z = -Math.sin(ang) * x + Math.cos(ang) * z;
    add({ tx: f(X), ty: f(top(k) + 0.3 * ct * h), tz: f(Z), ry: f(k * tw), sx: f(ct), sy: f(ct), sz: f(ct) }, p.terrace, '#4fa8e8');
  }
  // stack: a larger one seated in (bowl) or on top of (ziggurat) the crystal, off centre
  const cb = Math.min(0.9, c * 1.25), yb = zig ? h / 2 + 0.5 * cb * h : -h / 2 + 0.35 * h + 0.5 * cb * h;
  add({ tx: f(0.08), ty: f(yb), tz: f(-0.06), ry: 90, sx: f(cb), sy: f(cb), sz: f(cb) }, p.stack, '#5ad6b4');
  return maps;
}
// the gradient the levels run through: the oxide film's colour from the first level's thickness to the last's
export function filmGradient(p) {
  p = Object.assign({}, HOP_DEFAULT, p);
  const L = Math.max(1, (p.levels | 0) - 1), d0 = +p.filmBase || 0, d1 = d0 + L * (+p.filmLevel || 0), stops = [];
  const hex = c => '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  for (let i = 0; i <= 12; i++) stops.push([+(i / 12).toFixed(4), hex(filmColour(d0 + (d1 - d0) * i / 12))]);
  return { name: `Bismuth oxide ${Math.round(d0)}–${Math.round(d1)} nm`, stops };
}

// The state fields "Build as: maps" sets (main.js and presets): Tree mode, every level drawn, the Hopper shape,
// one map per growth rule, size jitter, and the colouring.
export function hopStateParts(hp, MAP_DEFAULT) {
  const p = Object.assign({}, HOP_DEFAULT, hp, { on: false, as: 'maps' });
  const shape = hopShapeOf({ steps: p.rings, height: Math.min(1, Math.max(0.1, p.depth)), zig: p.profile === 'ziggurat', twist: p.twist });
  const o = {
    mode: 'tree', draw: 'all', pick: 'all', depth: Math.max(0, (p.levels | 0) - 1), prim: 'hopper',
    hopSteps: shape.steps, hopHeight: shape.height, hopZig: shape.zig, hopTwist: shape.twist,
    maps: hopperMaps(p, shape).map(m => Object.assign({}, MAP_DEFAULT, m)), rules: [],
    jitR: 0, jitS: +(p.scaleJitter * 0.5).toFixed(4), hop: p,
  };
  if (p.colour === 'film') { o.colorMode = 'depth'; o.grad = filmGradient(p); }
  else if (p.colour === 'level') o.colorMode = 'depth';
  else { o.colorMode = 'hsv'; o.blend = 0; }
  return o;
}
