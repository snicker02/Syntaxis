// Syntaxis — flame-style variations with parameters.
// Each entry: id, label, optional note, params [{ k, label, d (default), min, max, step }], and f(x, y, z, p, out)
// where p holds the parameter values in the listed order. Classic 2D flame variations act in the XY plane and leave
// Z alone (as 3D flame programs do); the structure-friendly ones (twist, bend, taper, ripple, bulge, vortex, fold,
// cylinder) are written for Y-up structures. Defaults of the original eleven reproduce their earlier fixed shapes.
// Everything here is deterministic (no random branches), so tree/graph modes can take exact Jacobians.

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
];

function set(o, x, y, z) { o[0] = x; o[1] = y; o[2] = z; return o; }

export const VARIATIONS = VARS.map(v => v.id);
export const VAR_BY_ID = Object.fromEntries(VARS.map((v, i) => [v.id, Object.assign({ index: i }, v)]));

// A map's parameter values for its variation (m.vp holds only what was changed; the rest are defaults).
export function varParams(m) {
  const v = VAR_BY_ID[m.vari];
  if (!v) return [];
  return v.params.map(pd => { const x = m.vp && m.vp[pd.k]; return typeof x === 'number' && isFinite(x) ? x : pd.d; });
}
// { f, p } ready to evaluate, or null for none / linear / zero amount
export function compileVar(m) {
  const v = VAR_BY_ID[m.vari];
  if (!v || v.id === 'linear' || m.kind === 'invert' || !(+m.vamt > 0)) return null;
  return { f: v.f, p: varParams(m), id: v.id };
}
