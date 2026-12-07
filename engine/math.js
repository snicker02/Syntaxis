// Syntaxis — math helpers. MIT © 2026 Brad Stefanov (snicker02)
// Affine 3D transform = 12 numbers: col0 [0..2], col1 [3..5], col2 [6..8], translation [9..11].

export const DEG = Math.PI / 180;

export function affIdentity(out = new Float64Array(12)) {
  out.fill(0); out[0] = 1; out[4] = 1; out[8] = 1; return out;
}

// out = A * B  (apply B first, then A). out may not alias A or B.
export function affMul(A, B, out) {
  for (let j = 0; j < 3; j++) {
    const b0 = B[3 * j], b1 = B[3 * j + 1], b2 = B[3 * j + 2];
    out[3 * j]     = A[0] * b0 + A[3] * b1 + A[6] * b2;
    out[3 * j + 1] = A[1] * b0 + A[4] * b1 + A[7] * b2;
    out[3 * j + 2] = A[2] * b0 + A[5] * b1 + A[8] * b2;
  }
  const t0 = B[9], t1 = B[10], t2 = B[11];
  out[9]  = A[0] * t0 + A[3] * t1 + A[6] * t2 + A[9];
  out[10] = A[1] * t0 + A[4] * t1 + A[7] * t2 + A[10];
  out[11] = A[2] * t0 + A[5] * t1 + A[8] * t2 + A[11];
  return out;
}

function m3mul(a, b) { // row-major 3x3
  const r = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
    r[3 * i + j] = a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j];
  return r;
}

// M = T(tx,ty,tz) * Rx * Ry * Rz * S(sx,sy,sz)  — same order as EisenScript "{ x y z rx ry rz s }"
export function affFromParams(tx, ty, tz, rx, ry, rz, sx, sy, sz, out = new Float64Array(12)) {
  const cx = Math.cos(rx * DEG), snx = Math.sin(rx * DEG);
  const cy = Math.cos(ry * DEG), sny = Math.sin(ry * DEG);
  const cz = Math.cos(rz * DEG), snz = Math.sin(rz * DEG);
  const Rx = [1, 0, 0, 0, cx, -snx, 0, snx, cx];
  const Ry = [cy, 0, sny, 0, 1, 0, -sny, 0, cy];
  const Rz = [cz, -snz, 0, snz, cz, 0, 0, 0, 1];
  const R = m3mul(m3mul(Rx, Ry), Rz);
  // column j of R*S = column j of R * s_j
  out[0] = R[0] * sx; out[1] = R[3] * sx; out[2] = R[6] * sx;
  out[3] = R[1] * sy; out[4] = R[4] * sy; out[5] = R[7] * sy;
  out[6] = R[2] * sz; out[7] = R[5] * sz; out[8] = R[8] * sz;
  out[9] = tx; out[10] = ty; out[11] = tz;
  return out;
}

// A map's own matrix (m.mat: 9 numbers, column-major linear part) replaces rotate·scale when present. It holds
// what { rx ry rz s } can't: shear, from dragging a triangle corner or an EisenScript "m" transform.
export function affFromMap(m, out) {
  if (m.mat && m.mat.length === 9) {
    out = out || new Float64Array(12);
    for (let i = 0; i < 9; i++) out[i] = +m.mat[i] || 0;
    out[9] = +m.tx || 0; out[10] = +m.ty || 0; out[11] = +m.tz || 0;
    return out;
  }
  return affFromParams(m.tx, m.ty, m.tz, m.rx, m.ry, m.rz, m.sx, m.sy, m.sz, out);
}

// Linear part (9, column-major) → Rx·Ry·Rz·S. exact = the columns are orthogonal (no shear), so params reproduce it.
export function decomposeLinear(L, tol = 1e-6) {
  const a = [L[0], L[1], L[2]], b = [L[3], L[4], L[5]], c = [L[6], L[7], L[8]];
  let sx = Math.hypot(...a), sy = Math.hypot(...b), sz = Math.hypot(...c);
  const n = (v, l) => (l > 1e-12 ? v.map(x => x / l) : v);
  let A = n(a, sx), B = n(b, sy), C = n(c, sz);
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const exact = sx > 1e-9 && sy > 1e-9 && sz > 1e-9 && Math.abs(dot(A, B)) < tol && Math.abs(dot(A, C)) < tol && Math.abs(dot(B, C)) < tol;
  const det = A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0]);
  if (det < 0) { sx = -sx; A = A.map(x => -x); }
  const R = (i, j) => [A, B, C][j][i];
  const by = Math.asin(Math.max(-1, Math.min(1, R(0, 2))));
  let ax, cz;
  if (Math.abs(Math.cos(by)) > 1e-6) { ax = Math.atan2(-R(1, 2), R(2, 2)); cz = Math.atan2(-R(0, 1), R(0, 0)); }
  else { cz = 0; ax = Math.atan2(R(2, 1), R(1, 1)); }
  return { rx: ax / DEG, ry: by / DEG, rz: cz / DEG, sx, sy, sz, exact };
}

// Set a map's linear part: back to { rx ry rz s } when that is exact, otherwise kept as m.mat.
export function setMapLinear(m, L) {
  const d = decomposeLinear(L);
  const r = (v, k) => +v.toFixed(k);
  if (d.exact) {
    delete m.mat;
    m.rx = r(d.rx, 6); m.ry = r(d.ry, 6); m.rz = r(d.rz, 6);
    m.sx = r(d.sx, 8); m.sy = r(d.sy, 8); m.sz = r(d.sz, 8);
    m.lock = Math.abs(m.sx - m.sy) < 1e-9 && Math.abs(m.sy - m.sz) < 1e-9;
  } else {
    m.mat = Array.from(L, v => r(v, 6));
    m.rx = m.ry = m.rz = 0; m.sx = m.sy = m.sz = 1; m.lock = false;
  }
  return m;
}

// The whole-structure placement { tx ty tz rx ry rz s } as an affine map, or null when it changes nothing.
export function placeAff(pl) {
  if (!pl) return null;
  const v = k => +pl[k] || 0, s = pl.s == null ? 1 : +pl.s || 1;
  if (!v('tx') && !v('ty') && !v('tz') && !v('rx') && !v('ry') && !v('rz') && s === 1) return null;
  return affFromParams(v('tx'), v('ty'), v('tz'), v('rx'), v('ry'), v('rz'), s, s, s);
}
export function affApply(A, x, y, z, out) {
  out[0] = A[0] * x + A[3] * y + A[6] * z + A[9];
  out[1] = A[1] * x + A[4] * y + A[7] * z + A[10];
  out[2] = A[2] * x + A[5] * y + A[8] * z + A[11];
  return out;
}

// Largest column length = the size of the object this frame draws.
export function affSize(A) {
  const a = A[0] * A[0] + A[1] * A[1] + A[2] * A[2];
  const b = A[3] * A[3] + A[4] * A[4] + A[5] * A[5];
  const c = A[6] * A[6] + A[7] * A[7] + A[8] * A[8];
  return Math.sqrt(Math.max(a, b, c));
}

// ---- 4x4 column-major (camera) ----
export function m4Perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}
export function m4Ortho(halfW, halfH, near, far) {
  const nf = 1 / (near - far);
  return new Float32Array([1 / halfW, 0, 0, 0, 0, 1 / halfH, 0, 0, 0, 0, 2 * nf, 0, 0, 0, (far + near) * nf, 1]);
}
export function m4LookAt(e, c, up) {
  let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
  let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
    -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
}
export function m4Mul(a, b) {
  const o = new Float32Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + i] * b[j * 4 + k];
    o[j * 4 + i] = s;
  }
  return o;
}

// ---- colour ----
export function hexToRgb(h) {
  h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16) || 0;
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}
export function rgbToHex(r, g, b) {
  const c = v => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}
export function rgbToHsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 0) {
    if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, mx === 0 ? 0 : d / mx, mx];
}
export function hsvToRgb(h, s, v, out = [0, 0, 0]) {
  h = ((h % 360) + 360) % 360;
  const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  let r, g, b;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x]; else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  out[0] = r + m; out[1] = g + m; out[2] = b + m; return out;
}

// ---- PRNG ----
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
