// Syntaxis — flame-style variations with parameters.
// Each entry: id, label, optional note, params [{ k, label, d (default), min, max, step }], and f(x, y, z, p, out)
// where p holds the parameter values in the listed order. Classic 2D flame variations act in the XY plane and leave
// Z alone (as 3D flame programs do); the structure-friendly ones (twist, bend, taper, ripple, bulge, vortex, fold,
// cylinder) are written for Y-up structures. Defaults of the original eleven reproduce their earlier fixed shapes.
// Everything here is deterministic (no random branches), so tree/graph modes can take exact Jacobians.

import { isCf, cfCompile, cfTreeOk } from './campfire.js';

const P = (k, label, d, min, max, step = 0.01) => ({ k, label, d, min, max, step });
const EPS = 1e-12;

export const VARS = [
  { id: 'linear', label: 'linear', params: [], f: (x, y, z, p, o) => set(o, x, y, z) },
  {
    id: 'sinusoidal', label: 'sinusoidal', params: [P('amp', 'Amplitude', 1, 0, 3), P('freq', 'Frequency', 1, 0.05, 8)],
    f: (x, y, z, [a, f], o) => set(o, a * Math.sin(f * x), a * Math.sin(f * y), a * Math.sin(f * z)),
  },
  {
    id: 'spherical', label: 'spherical (inversion)', params: [P('radius', 'Radius', 1, 0.05, 3)],
    f: (x, y, z, [R], o) => { const k = R * R / (x * x + y * y + z * z + EPS); return set(o, x * k, y * k, z * k); },
  },
  {
    id: 'swirl', label: 'swirl', params: [P('rate', 'Rate', 1, -4, 4)],
    f: (x, y, z, [k], o) => { const r2 = (x * x + y * y + z * z) * k, s = Math.sin(r2), c = Math.cos(r2); return set(o, x * s - y * c, x * c + y * s, z); },
  },
  {
    id: 'bubble', label: 'bubble', params: [P('size', 'Size', 4, 0.1, 16, 0.05)],
    f: (x, y, z, [s], o) => { const k = s / (x * x + y * y + z * z + s); return set(o, x * k, y * k, z * k); },
  },
  {
    id: 'horseshoe', label: 'horseshoe', params: [],
    f: (x, y, z, p, o) => { const r = Math.sqrt(x * x + y * y) + EPS; return set(o, (x - y) * (x + y) / r, 2 * x * y / r, z); },
  },
  {
    id: 'polar', label: 'polar', params: [],
    f: (x, y, z, p, o) => { const r = Math.sqrt(x * x + z * z); return set(o, Math.atan2(z, x) / Math.PI, y, r - 1); },
  },
  {
    id: 'waves', label: 'waves',
    params: [P('ampx', 'Amp X', 0.3, -2, 2), P('freqx', 'Freq X', 3, 0, 20, 0.05), P('ampy', 'Amp Y', 0.3, -2, 2), P('freqy', 'Freq Y', 3, 0, 20, 0.05), P('ampz', 'Amp Z', 0.3, -2, 2), P('freqz', 'Freq Z', 3, 0, 20, 0.05)],
    note: 'X moves with Y, Y with Z, Z with X',
    f: (x, y, z, [ax, fx, ay, fy, az, fz], o) => set(o, x + ax * Math.sin(y * fx), y + ay * Math.sin(z * fy), z + az * Math.sin(x * fz)),
  },
  {
    id: 'twist', label: 'twist (about Y)', params: [P('rate', 'Turns per unit (rad)', 1.5, -8, 8)],
    f: (x, y, z, [k], o) => { const a = y * k, c = Math.cos(a), s = Math.sin(a); return set(o, x * c - z * s, y, x * s + z * c); },
  },
  {
    id: 'bend', label: 'bend (X curls up)', params: [P('curve', 'Curvature', 1, -4, 4)],
    f: (x, y, z, [k], o) => {
      if (Math.abs(k) < 1e-4) return set(o, x, y, z);
      const R = 1 / k, t = x * k, r = R - y;
      return set(o, Math.sin(t) * r, R - Math.cos(t) * r, z);
    },
  },
  {
    id: 'taper', label: 'taper (narrows along Y)', params: [P('rate', 'Rate', 0.5, -2, 2), P('min', 'Minimum width', 0.05, 0, 1)],
    f: (x, y, z, [k, m], o) => { const s = Math.max(m, 1 - k * y); return set(o, x * s, y, z * s); },
  },
  // ---------------- new structure-friendly warps
  {
    id: 'ripple', label: 'ripple (rings in Y)', params: [P('amp', 'Amplitude', 0.2, -1, 1), P('freq', 'Frequency', 4, 0, 30, 0.05), P('phase', 'Phase', 0, -3.1416, 3.1416)],
    f: (x, y, z, [a, f, ph], o) => set(o, x, y + a * Math.sin(f * Math.sqrt(x * x + z * z) - ph), z),
  },
  {
    id: 'bulge', label: 'bulge (swells around Y=0)', params: [P('amount', 'Amount', 0.5, -0.95, 3), P('size', 'Height', 1, 0.05, 4)],
    f: (x, y, z, [a, s], o) => { const k = 1 + a * Math.exp(-(y / s) * (y / s)); return set(o, x * k, y, z * k); },
  },
  {
    id: 'vortex', label: 'vortex (turns with distance from Y)', params: [P('rate', 'Rate', 1, -8, 8)],
    f: (x, y, z, [k], o) => { const a = k * Math.sqrt(x * x + z * z), c = Math.cos(a), s = Math.sin(a); return set(o, x * c - z * s, y, x * s + z * c); },
  },
  {
    id: 'fold', label: 'fold (mirror X and Z)', params: [P('offset', 'Offset', 0, -1, 1), P('foldy', 'Fold Y too (0/1)', 0, 0, 1, 1)],
    f: (x, y, z, [off, fy], o) => set(o, Math.abs(x) - off, fy >= 0.5 ? Math.abs(y) - off : y, Math.abs(z) - off),
  },
  {
    id: 'cylinder', label: 'cylinder (roll X around Y)', params: [P('radius', 'Radius', 1, 0.1, 5)],
    f: (x, y, z, [R], o) => set(o, R * Math.sin(x / R), y, z + R * Math.cos(x / R) - R),
  },
  // ---------------- classic flame variations (XY plane; Z passes through, or its own term)
  {
    id: 'pdj', label: 'pdj', params: [P('pa', 'a', 1.4, -4, 4), P('pb', 'b', -2.3, -4, 4), P('pc', 'c', 2.4, -4, 4), P('pd', 'd', -2.1, -4, 4), P('pe', 'e (Z)', 1.2, -4, 4), P('pf', 'f (Z)', -1.6, -4, 4)],
    f: (x, y, z, [a, b, c, d, e, f], o) => set(o, Math.sin(a * y) - Math.cos(b * x), Math.sin(c * x) - Math.cos(d * y), Math.sin(e * z) - Math.cos(f * x)),
  },
  {
    id: 'popcorn', label: 'popcorn', params: [P('c', 'c (X)', 0.1, -1, 1, 0.005), P('f', 'f (Y)', 0.1, -1, 1, 0.005), P('g', 'g (Z)', 0, -1, 1, 0.005)],
    f: (x, y, z, [c, f, g], o) => set(o, x + c * Math.sin(Math.tan(3 * y)), y + f * Math.sin(Math.tan(3 * x)), z + g * Math.sin(Math.tan(3 * x))),
  },
  {
    id: 'curl', label: 'curl', params: [P('c1', 'c1', 0.5, -2, 2), P('c2', 'c2', 0.2, -2, 2)],
    f: (x, y, z, [c1, c2], o) => {
      const re = 1 + c1 * x + c2 * (x * x - y * y), im = c1 * y + 2 * c2 * x * y, r = 1 / (re * re + im * im + EPS);
      return set(o, (x * re + y * im) * r, (y * re - x * im) * r, z);
    },
  },
  {
    id: 'cpow', label: 'cpow (complex power)', params: [P('power', 'Power', 2, -4, 6, 0.05)],
    f: (x, y, z, [n], o) => { const r = Math.pow(Math.sqrt(x * x + y * y) + EPS, n), a = Math.atan2(y, x) * n; return set(o, r * Math.cos(a), r * Math.sin(a), z); },
  },
  {
    id: 'exponential', label: 'exponential', params: [],
    f: (x, y, z, p, o) => { const e = Math.exp(x - 1), a = Math.PI * y; return set(o, e * Math.cos(a), e * Math.sin(a), z); },
  },
  {
    id: 'heart', label: 'heart', params: [],
    f: (x, y, z, p, o) => { const r = Math.sqrt(x * x + y * y), a = Math.atan2(x, y) * r; return set(o, r * Math.sin(a), -r * Math.cos(a), z); },
  },
  {
    id: 'disc', label: 'disc', params: [],
    f: (x, y, z, p, o) => { const a = Math.atan2(x, y) / Math.PI, r = Math.PI * Math.sqrt(x * x + y * y); return set(o, a * Math.sin(r), a * Math.cos(r), z); },
  },
  {
    id: 'spiral', label: 'spiral', params: [],
    f: (x, y, z, p, o) => { const r = Math.sqrt(x * x + y * y) + EPS; return set(o, (y / r + Math.sin(r)) / r, (x / r - Math.cos(r)) / r, z); },
  },
  {
    id: 'hyperbolic', label: 'hyperbolic', params: [],
    f: (x, y, z, p, o) => { const r = Math.sqrt(x * x + y * y) + EPS; return set(o, (x / r) / r, (y / r) * r, z); },
  },
  {
    id: 'blob', label: 'blob', params: [P('low', 'Low', 0.5, -2, 2), P('high', 'High', 1, -2, 3), P('waves', 'Waves', 5, 0, 24, 1)],
    f: (x, y, z, [lo, hi, w], o) => {
      const r = Math.sqrt(x * x + y * y), a = Math.atan2(x, y), k = r * (lo + (hi - lo) * (0.5 + 0.5 * Math.sin(w * a)));
      return set(o, k * Math.sin(a), k * Math.cos(a), z);
    },
  },
  {
    id: 'rings2', label: 'rings2', params: [P('val', 'Value', 0.5, 0.05, 2)],
    f: (x, y, z, [v], o) => {
      const d = v * v; let r = Math.sqrt(x * x + y * y); const a = Math.atan2(x, y);
      r += -2 * d * Math.trunc((r + d) / (2 * d)) + r * (1 - d);
      return set(o, r * Math.sin(a), r * Math.cos(a), z);
    },
  },
  {
    id: 'perspective', label: 'perspective', params: [P('angle', 'Angle', 0.6, -1.5, 1.5), P('dist', 'Distance', 2, 0.2, 8)],
    f: (x, y, z, [ang, d], o) => { const t = 1 / (d - y * Math.sin(ang) + EPS); return set(o, d * x * t, d * Math.cos(ang) * y * t, z); },
  },
  // ---------------- more structure warps (3D)
  {
    id: 'boxfold', label: 'boxfold (Mandelbox box fold)', params: [P('limit', 'Fold limit', 1, 0.05, 3)],
    note: 'Each axis beyond ±limit is mirrored back inside',
    f: (x, y, z, [L], o) => set(o, bf(x, L), bf(y, L), bf(z, L)),
  },
  {
    id: 'spherefold', label: 'spherefold (Mandelbox sphere fold)', params: [P('minr', 'Min radius', 0.5, 0.01, 2), P('fixedr', 'Fixed radius', 1, 0.05, 3)],
    f: (x, y, z, [mn, fx], o) => {
      const r2 = x * x + y * y + z * z, m2 = mn * mn, f2 = fx * fx;
      const k = r2 < m2 ? f2 / m2 : r2 < f2 ? f2 / (r2 + EPS) : 1;
      return set(o, x * k, y * k, z * k);
    },
  },
  {
    id: 'kaleido', label: 'kaleido (mirror wedges about Y)', params: [P('segments', 'Segments', 6, 2, 24, 1), P('phase', 'Phase', 0, -3.1416, 3.1416)],
    f: (x, y, z, [n, ph], o) => {
      const seg = 2 * Math.PI / Math.max(1, Math.round(n)), r = Math.sqrt(x * x + z * z);
      let a = Math.atan2(z, x) - ph; a = a - seg * Math.floor(a / seg); if (a > seg / 2) a = seg - a; a += ph;
      return set(o, r * Math.cos(a), y, r * Math.sin(a));
    },
  },
  {
    id: 'spherize', label: 'spherize (onto a sphere)', params: [P('radius', 'Radius', 1, 0.05, 4)],
    f: (x, y, z, [R], o) => { const k = R / (Math.sqrt(x * x + y * y + z * z) + EPS); return set(o, x * k, y * k, z * k); },
  },
  {
    id: 'helix', label: 'helix (coil about an offset Y axis)', params: [P('rate', 'Turns per unit (rad)', 2, -10, 10), P('radius', 'Coil radius', 0.5, -3, 3)],
    f: (x, y, z, [k, R], o) => { const a = y * k, c = Math.cos(a), s = Math.sin(a), u = x + R; return set(o, u * c - z * s - R, y, u * s + z * c); },
  },
  // ---------------- more classic flame variations (XY plane; Z passes through)
  {
    id: 'fisheye', label: 'fisheye', params: [],
    f: (x, y, z, p, o) => { const r = 2 / (Math.sqrt(x * x + y * y) + 1); return set(o, r * y, r * x, z); },
  },
  {
    id: 'eyefish', label: 'eyefish', params: [],
    f: (x, y, z, p, o) => { const r = 2 / (Math.sqrt(x * x + y * y) + 1); return set(o, r * x, r * y, z); },
  },
  {
    id: 'cross', label: 'cross', params: [],
    f: (x, y, z, p, o) => { const s = x * x - y * y, r = Math.sqrt(1 / (s * s + EPS)); return set(o, x * r, y * r, z); },
  },
  {
    id: 'tangent', label: 'tangent', params: [],
    f: (x, y, z, p, o) => set(o, Math.sin(x) / (Math.cos(y) + EPS), Math.tan(y), z),
  },
  {
    id: 'power', label: 'power', params: [],
    f: (x, y, z, p, o) => { const r = Math.sqrt(x * x + y * y) + EPS, k = Math.pow(r, y / r); return set(o, k * x / r, k * y / r, z); },
  },
  {
    id: 'ngon', label: 'ngon', params: [P('power', 'Power', 3, -4, 8, 0.05), P('sides', 'Sides', 5, 1, 24, 1), P('corners', 'Corners', 2, -4, 4), P('circle', 'Circle', 1, -4, 4)],
    f: (x, y, z, [pw, sides, cor, cir], o) => {
      const r2 = x * x + y * y, rf = Math.pow(r2 + EPS, pw / 2), b = 2 * Math.PI / Math.max(1, sides);
      let phi = Math.atan2(y, x); phi -= b * Math.floor(phi / b); if (phi > b / 2) phi -= b;
      const amp = (cor * (1 / (Math.cos(phi) + EPS) - 1) + cir) / (rf + EPS);
      return set(o, x * amp, y * amp, z);
    },
  },
  {
    id: 'super_shape', label: 'super_shape', params: [P('m', 'm (symmetry)', 6, 0, 24, 0.5), P('n1', 'n1', 1, 0.05, 10), P('n2', 'n2', 1, 0, 10), P('n3', 'n3', 1, 0, 10), P('holes', 'Holes', 0, -1, 1)],
    f: (x, y, z, [m, n1, n2, n3, holes], o) => {
      const th = m / 4 * Math.atan2(y, x) + Math.PI / 4;
      const t = Math.pow(Math.abs(Math.cos(th)), n2) + Math.pow(Math.abs(Math.sin(th)), n3), r = Math.sqrt(x * x + y * y) + EPS;
      const k = (r - holes) * Math.pow(t + EPS, -1 / n1) / r;
      return set(o, x * k, y * k, z);
    },
  },
  {
    id: 'fan2', label: 'fan2', params: [P('fx', 'x (blade width)', 0.5, 0.01, 2), P('fy', 'y (offset)', 0, -6.3, 6.3)],
    f: (x, y, z, [fx, fy], o) => {
      const dx = Math.PI * (fx * fx + EPS), dx2 = dx / 2, r = Math.sqrt(x * x + y * y);
      let a = Math.atan2(x, y); const t = a + fy - dx * Math.trunc((a + fy) / dx);
      a = t > dx2 ? a - dx2 : a + dx2;
      return set(o, r * Math.sin(a), r * Math.cos(a), z);
    },
  },
  {
    id: 'rings', label: 'rings', params: [P('c', 'c (ring width)', 0.5, 0.05, 2)],
    f: (x, y, z, [c], o) => {
      const dx = c * c + EPS, r0 = Math.sqrt(x * x + y * y), a = Math.atan2(y, x);
      const r = ((r0 + dx) % (2 * dx)) - dx + r0 * (1 - dx);
      return set(o, r * Math.cos(a), r * Math.sin(a), z);
    },
  },
  {
    id: 'wedge', label: 'wedge', params: [P('angle', 'Angle', 0.5, -3.1416, 3.1416), P('count', 'Count', 2, 1, 24, 1), P('hole', 'Hole', 0, -1, 1), P('swirl', 'Swirl', 0, -4, 4)],
    f: (x, y, z, [ang, cnt, hole, sw], o) => {
      let r = Math.sqrt(x * x + y * y), a = Math.atan2(y, x) + sw * r;
      const c = Math.floor((cnt * a + Math.PI) / Math.PI * 0.5), comp = 1 - ang * cnt / Math.PI * 0.5;
      a = a * comp + c * ang; r += hole;
      return set(o, r * Math.cos(a), r * Math.sin(a), z);
    },
  },
  {
    id: 'elliptic', label: 'elliptic', params: [],
    f: (x, y, z, p, o) => {
      const tmp = y * y + x * x + 1, x2 = 2 * x, xmax = 0.5 * (Math.sqrt(Math.max(0, tmp + x2)) + Math.sqrt(Math.max(0, tmp - x2)));
      const a = x / xmax, b = Math.sqrt(Math.max(0, 1 - a * a)), ss = Math.sqrt(Math.max(0, xmax - 1)), w = 2 / Math.PI;
      return set(o, w * Math.atan2(a, b), (y > 0 ? 1 : -1) * w * Math.log(xmax + ss), z);
    },
  },
  {
    id: 'edisc', label: 'edisc', params: [],
    f: (x, y, z, p, o) => {
      const tmp = x * x + y * y + 1, t2 = 2 * x, xmax = (Math.sqrt(tmp + t2) + Math.sqrt(Math.max(0, tmp - t2))) * 0.5;
      const a1 = Math.log(xmax + Math.sqrt(Math.max(0, xmax - 1))), a2 = -Math.acos(Math.max(-1, Math.min(1, x / xmax))), w = 1 / 11.57034632;
      let sn = Math.sin(a1); if (y > 0) sn = -sn;
      return set(o, w * Math.cosh(a2) * Math.cos(a1), w * Math.sinh(a2) * sn, z);
    },
  },
  {
    id: 'loonie', label: 'loonie', params: [P('w', 'Radius', 1, 0.05, 3)],
    f: (x, y, z, [w], o) => {
      const r2 = x * x + y * y, w2 = w * w;
      if (r2 < w2 && r2 > 0) { const r = w * Math.sqrt(w2 / r2 - 1); return set(o, r * x, r * y, z); }
      return set(o, w * x, w * y, z);
    },
  },
  {
    id: 'scry', label: 'scry', params: [P('k', 'k', 1, 0.05, 4)],
    f: (x, y, z, [k], o) => { const t = x * x + y * y, r = 1 / (Math.sqrt(t) * (t + 1 / k) + EPS); return set(o, x * r, y * r, z); },
  },
  {
    id: 'butterfly', label: 'butterfly', params: [],
    f: (x, y, z, p, o) => { const y2 = 2 * y, r = 1.3029400317411197 * Math.sqrt(Math.abs(y * x) / (EPS + x * x + y2 * y2)); return set(o, r * x, r * y2, z); },
  },
  {
    id: 'bipolar', label: 'bipolar', params: [P('shift', 'Shift', 0, -2, 2)],
    f: (x, y, z, [shift], o) => {
      const h = Math.PI / 2, x2y2 = x * x + y * y, t = x2y2 + 1, x2 = 2 * x;
      let yy = 0.5 * Math.atan2(2 * y, x2y2 - 1) - h * shift;
      if (yy > h) yy = -h + ((yy + h) % Math.PI); else if (yy < -h) yy = h - ((h - yy) % Math.PI);
      return set(o, 0.25 / h * Math.log(Math.max(EPS, (t + x2) / Math.max(EPS, t - x2))), yy / h, z);
    },
  },
  {
    id: 'escher', label: 'escher', params: [P('beta', 'Beta', 0.5, -3.1416, 3.1416)],
    f: (x, y, z, [b], o) => {
      const a = Math.atan2(y, x), lnr = 0.5 * Math.log(x * x + y * y + EPS), vc = 0.5 * (1 + Math.cos(b)), vd = 0.5 * Math.sin(b);
      const m = Math.exp(vc * lnr - vd * a), n = vc * a + vd * lnr;
      return set(o, m * Math.cos(n), m * Math.sin(n), z);
    },
  },
  {
    id: 'cosine', label: 'cosine', params: [],
    f: (x, y, z, p, o) => set(o, Math.cos(Math.PI * x) * Math.cosh(y), -Math.sin(Math.PI * x) * Math.sinh(y), z),
  },
  {
    id: 'sinh', label: 'sinh', params: [],
    f: (x, y, z, p, o) => set(o, Math.sinh(x) * Math.cos(y), Math.cosh(x) * Math.sin(y), z),
  },
  {
    id: 'cosh', label: 'cosh', params: [],
    f: (x, y, z, p, o) => set(o, Math.cosh(x) * Math.cos(y), Math.sinh(x) * Math.sin(y), z),
  },
  {
    id: 'tanh', label: 'tanh', params: [],
    f: (x, y, z, p, o) => { const d = 1 / (Math.cos(2 * y) + Math.cosh(2 * x) + EPS); return set(o, Math.sinh(2 * x) * d, Math.sin(2 * y) * d, z); },
  },
  {
    id: 'modulus', label: 'modulus (wrap into a box)', params: [P('mx', 'X size', 1, 0.05, 4), P('my', 'Y size', 1, 0.05, 4), P('mz', 'Z size', 0, 0, 4)],
    note: 'Z size 0 leaves Z alone',
    f: (x, y, z, [mx, my, mz], o) => set(o, md(x, mx), md(y, my), mz > 0 ? md(z, mz) : z),
  },
  {
    id: 'splits', label: 'splits (push halves apart)', params: [P('sx', 'X gap', 0.5, -2, 2), P('sy', 'Y gap', 0.5, -2, 2), P('sz', 'Z gap', 0, -2, 2)],
    f: (x, y, z, [sx, sy, sz], o) => set(o, x + (x >= 0 ? sx : -sx), y + (y >= 0 ? sy : -sy), z + (z >= 0 ? sz : -sz)),
  },
];

function bf(v, L) { return v > L ? 2 * L - v : v < -L ? -2 * L - v : v; }
function md(v, m) { const w = 2 * m; return v > m ? -m + ((v + m) % w) : v < -m ? m - ((m - v) % w) : v; }

function set(o, x, y, z) { o[0] = x; o[1] = y; o[2] = z; return o; }

// menu groups
const STRUCT = ['twist', 'bend', 'taper', 'ripple', 'bulge', 'vortex', 'fold', 'cylinder', 'boxfold', 'spherefold', 'kaleido', 'spherize', 'helix'];
const CLASSIC3D = ['linear', 'sinusoidal', 'spherical', 'swirl', 'bubble', 'waves', 'pdj', 'popcorn', 'modulus', 'splits'];
for (const v of VARS) v.group = STRUCT.includes(v.id) ? 'Structure warps (3D)' : CLASSIC3D.includes(v.id) ? '3D classics' : 'Flame 2D (XY plane)';
// types in alphabetical order; names alphabetical within each type
export const VAR_GROUPS = ['3D classics', 'Flame 2D (XY plane)', 'Structure warps (3D)'];
export const VAR_MENU = VAR_GROUPS.map(g => ({ label: g, items: VARS.filter(v => v.group === g).sort((a, b) => a.id.localeCompare(b.id)) }));
export const VARIATIONS = VARS.map(v => v.id);
export const VAR_BY_ID = Object.fromEntries(VARS.map((v, i) => [v.id, Object.assign({ index: i }, v)]));

// A map's parameter values for its variation (m.vp holds only what was changed; the rest are defaults).
export function varParams(m) {
  if (isCf(m.vari)) return [];
  const v = VAR_BY_ID[m.vari];
  if (!v) return [];
  return v.params.map(pd => { const x = m.vp && m.vp[pd.k]; return typeof x === 'number' && isFinite(x) ? x : pd.d; });
}
// { f, p } ready to evaluate, or null for none / linear / zero amount
// tree: for Tree / Graph mode, where only deterministic, smooth Campfire variations apply (the rest act as linear)
// A map can stack more variations after its first (m.vx: [{ vari, vamt, vp }]). Each bends the point the one before
// it made, blended by its own amount: q ← q + (V(q) − q)·amount. With a stack, the compiled f applies them all, amounts
// included, and has whole: true (the caller blends it at amount 1).
export function compileVar(m, tree = false) {
  const extra = Array.isArray(m.vx) ? m.vx.filter(v => v && v.on !== false) : [];
  if (!extra.length || m.kind === 'invert') return compileOne(m, tree);
  const steps = [m, ...extra].map(v => { const c = compileOne({ vari: v.vari, vamt: v.vamt, vp: v.vp }, tree); return c ? { c, a: Math.min(1, Math.max(0, +v.vamt || 0)) } : null; }).filter(Boolean);
  if (!steps.length) return null;
  const t = [0, 0, 0];
  return {
    id: steps.map(s => s.c.id).join('+'), p: [], whole: true,
    f(x, y, z, _p, out) {
      for (const s of steps) {
        s.c.f(x, y, z, s.c.p, t);
        x += (t[0] - x) * s.a; y += (t[1] - y) * s.a; z += (t[2] - z) * s.a;
      }
      out[0] = x; out[1] = y; out[2] = z;
      return out;
    },
  };
}
function compileOne(m, tree = false) {
  // cf:<name>: one of Campfire's JWildfire variations (engine/campfire.js; null until Campfire has loaded)
  if (isCf(m.vari)) return m.kind === 'invert' || !(+m.vamt > 0) || (tree && !cfTreeOk(m.vari, m.vp)) ? null : cfCompile(m.vari, m.vp);
  const v = VAR_BY_ID[m.vari];
  if (!v || v.id === 'linear' || m.kind === 'invert' || !(+m.vamt > 0)) return null;
  return { f: v.f, p: varParams(m), id: v.id };
}
