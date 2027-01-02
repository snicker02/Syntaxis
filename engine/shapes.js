// Syntaxis — your own 3D shapes as primitives: reading OBJ / STL, thinning them out (quadric edge collapse), fitting
// them to the unit box, and the inside test the solid mesh needs. MIT © 2026 Brad Stefanov (snicker02)

export const SLOTS = 4, SHAPE_IDS = ['shape1', 'shape2', 'shape3', 'shape4'];
export const MAX_IN = 1200000, MAX_TRIS = 20000, DEFAULT_TRIS = 3000;
export const TURNS = [['none', 'As made'], ['zup', 'Lay down (the file has Z up)'], ['stand', 'Stand it up (top faces you)'], ['side', 'On its side'], ['over', 'Upside down']];
const TURN = { none: (x, y, z) => [x, y, z], zup: (x, y, z) => [x, z, -y], stand: (x, y, z) => [x, -z, y], side: (x, y, z) => [-y, x, z], over: (x, y, z) => [x, -y, -z] };

// ------------------------------------------------------------------ reading files
export function parseOBJ(text) {
  const v = [], idx = [];
  for (const raw of text.split('\n')) {
    if (raw.charCodeAt(1) > 32 && raw.charCodeAt(0) > 32) continue; // vn, vt, mtllib, usemtl…
    const line = raw.trim();
    if (line[0] === 'v') { const p = line.split(/\s+/); v.push(+p[1], +p[2], +p[3]); }
    else if (line[0] === 'f') {
      const q = line.split(/\s+/).slice(1).map(s => { const k = parseInt(s, 10); return k < 0 ? v.length / 3 + k : k - 1; });
      for (let i = 1; i + 1 < q.length; i++) idx.push(q[0], q[i], q[i + 1]);
    }
  }
  return { pos: v, idx };
}
export function parseSTL(buf) {
  const dv = new DataView(buf), n = buf.byteLength >= 84 ? dv.getUint32(80, true) : -1, pos = [];
  if (84 + n * 50 === buf.byteLength) { for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) pos.push(dv.getFloat32(84 + t * 50 + 12 + k * 4, true)); }
  else for (const m of new TextDecoder().decode(buf).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) pos.push(+m[1], +m[2], +m[3]);
  return { pos, idx: pos.length ? Array.from({ length: pos.length / 3 }, (_, i) => i) : [] };
}
export const isShapeName = n => /\.(obj|stl)$/i.test(n || '');
// a File or Blob → { pos, idx }: same points joined, empty triangles dropped, faces turned outward
export async function readShape(file, name = file.name || '') {
  const buf = await file.arrayBuffer(), stl = /\.stl$/i.test(name) && !/^v\s/m.test(new TextDecoder().decode(buf.slice(0, 4000)));
  const m = stl ? parseSTL(buf) : parseOBJ(new TextDecoder().decode(buf));
  if (m.idx.length > MAX_IN * 3) throw new Error(`it has ${Math.round(m.idx.length / 3000)}k triangles; the most Syntaxis reads is ${MAX_IN / 1000}k`);
  const w = weld(m.pos, m.idx);
  if (!w || w.idx.length < 3) throw new Error('no triangles found in it');
  return { mesh: w, turn: stl ? 'zup' : 'none' };
}
const boxOf = pos => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < pos.length; i++) { const a = i % 3; if (pos[i] < lo[a]) lo[a] = pos[i]; if (pos[i] > hi[a]) hi[a] = pos[i]; } return { lo, hi, size: [0, 1, 2].map(a => hi[a] - lo[a]) }; };
// grid: cells across the longest side (points in one cell become one)
function weld(P, I, grid = 1e6) {
  const used = new Uint8Array(P.length / 3);
  for (const i of I) { if (!(i >= 0 && i < used.length) || !isFinite(P[i * 3] + P[i * 3 + 1] + P[i * 3 + 2])) throw new Error('the file is damaged (a face points at a missing point)'); used[i] = 1; }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < used.length; i++) if (used[i]) for (let a = 0; a < 3; a++) { const v = P[i * 3 + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
  const L = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); if (!(L > 0)) return null;
  const k = grid / L, map = new Map(), to = new Int32Array(used.length).fill(-1), pos = [], idx = [], seen = new Set();
  for (let i = 0; i < used.length; i++) {
    if (!used[i]) continue;
    const key = Math.round((P[i * 3] - lo[0]) * k) + ',' + Math.round((P[i * 3 + 1] - lo[1]) * k) + ',' + Math.round((P[i * 3 + 2] - lo[2]) * k);
    let j = map.get(key); if (j == null) { map.set(key, j = pos.length / 3); pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); }
    to[i] = j;
  }
  for (let t = 0; t + 2 < I.length; t += 3) {
    const a = to[I[t]], b = to[I[t + 1]], c = to[I[t + 2]]; if (a === b || b === c || a === c) continue;
    if (grid < 1e5) { const q = [a, b, c].sort((x, y) => x - y).join(); if (seen.has(q)) continue; seen.add(q); }
    idx.push(a, b, c);
  }
  return outward({ pos: new Float32Array(pos), idx: new Uint32Array(idx) });
}
function outward(m) { // a negative volume: the whole thing is inside out
  const { pos: p, idx: I } = m, b = boxOf(p), c = b.lo.map((v, a) => v + b.size[a] / 2); let V = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [A, B, C] = [I[t], I[t + 1], I[t + 2]].map(i => [p[i * 3] - c[0], p[i * 3 + 1] - c[1], p[i * 3 + 2] - c[2]]);
    V += A[0] * (B[1] * C[2] - B[2] * C[1]) + A[1] * (B[2] * C[0] - B[0] * C[2]) + A[2] * (B[0] * C[1] - B[1] * C[0]);
  }
  if (V < 0) for (let t = 0; t < I.length; t += 3) { const s = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = s; }
  return m;
}

// ------------------------------------------------------------------ thinning: the edge whose loss changes the shape least goes first
// rough: go on however much it costs (for drawing thousands of copies)
export function simplify(m, target, rough = false) {
  if (m.idx.length / 3 <= target) return m;
  if (m.idx.length / 3 > 160000) { let g = 700, w = m; while (w.idx.length / 3 > 160000 && g > 20) { w = weld(m.pos, m.idx, g) || w; g *= .8; } m = w; if (m.idx.length / 3 <= target) return m; }
  const b = boxOf(m.pos), L = Math.max(...b.size), K = b.size.map(v => Math.max(v, L / 12)), n = m.pos.length / 3, P = new Float64Array(n * 3), T = Uint32Array.from(m.idx), nt = T.length / 3;
  // each side counts as much as the others, or a flat shape (a city, a state) would lose its height first
  for (let i = 0; i < n * 3; i++) P[i] = (m.pos[i] - b.lo[i % 3]) / K[i % 3];
  const Q = new Float64Array(n * 10), at = Array.from({ length: n }, () => []), dead = new Uint8Array(nt), ver = new Uint32Array(n);
  const plane = (v, x, y, z, d, w) => { const o = v * 10; Q[o] += w * x * x; Q[o + 1] += w * x * y; Q[o + 2] += w * x * z; Q[o + 3] += w * x * d; Q[o + 4] += w * y * y; Q[o + 5] += w * y * z; Q[o + 6] += w * y * d; Q[o + 7] += w * z * z; Q[o + 8] += w * z * d; Q[o + 9] += w * d * d; };
  const norm = (a, b2, c) => { const ux = P[b2 * 3] - P[a * 3], uy = P[b2 * 3 + 1] - P[a * 3 + 1], uz = P[b2 * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
  const edges = new Map();
  for (let t = 0; t < nt; t++) {
    const V = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]], N = norm(...V), l = Math.hypot(...N); for (const v of V) at[v].push(t);
    if (l > 1e-18) { const [x, y, z] = N.map(q => q / l), d = -(x * P[V[0] * 3] + y * P[V[0] * 3 + 1] + z * P[V[0] * 3 + 2]); for (const v of V) plane(v, x, y, z, d, l); }
    for (let k = 0; k < 3; k++) { const a = V[k], c = V[(k + 1) % 3], key = Math.min(a, c) * n + Math.max(a, c), e = edges.get(key); if (e) e[1]++; else edges.set(key, [t, 1]); }
  }
  // open edges are held in place by a wall standing on them
  for (const [key, [t, k]] of edges) if (k === 1) {
    const a = Math.floor(key / n), c = key % n, N = norm(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]), ex = P[c * 3] - P[a * 3], ey = P[c * 3 + 1] - P[a * 3 + 1], ez = P[c * 3 + 2] - P[a * 3 + 2];
    const w = [ey * N[2] - ez * N[1], ez * N[0] - ex * N[2], ex * N[1] - ey * N[0]], l = Math.hypot(...w); if (l < 1e-18) continue; const [x, y, z] = w.map(q => q / l), d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]), s = 20 * (ex * ex + ey * ey + ez * ez);
    plane(a, x, y, z, d, s); plane(c, x, y, z, d, s);
  }
  const q = new Float64Array(10), err = (x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const best = (a, c) => {
    for (let i = 0; i < 10; i++) q[i] = Q[a * 10 + i] + Q[c * 10 + i];
    const A = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]], C = [P[c * 3], P[c * 3 + 1], P[c * 3 + 2]], len2 = (A[0] - C[0]) ** 2 + (A[1] - C[1]) ** 2 + (A[2] - C[2]) ** 2, tr = q[0] + q[4] + q[7];
    const opts = [A, C, [(A[0] + C[0]) / 2, (A[1] + C[1]) / 2, (A[2] + C[2]) / 2]], det = q[0] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * q[5] - q[4] * q[2]);
    if (Math.abs(det) > 1e-4 * tr * tr * tr) {
      const X = [-(q[3] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (q[6] * q[7] - q[5] * q[8]) + q[2] * (q[6] * q[5] - q[4] * q[8])) / det, -(q[0] * (q[6] * q[7] - q[8] * q[5]) - q[3] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * q[8] - q[6] * q[2])) / det, -(q[0] * (q[4] * q[8] - q[5] * q[6]) - q[1] * (q[1] * q[8] - q[6] * q[2]) + q[3] * (q[1] * q[5] - q[4] * q[2])) / det];
      if ((X[0] - opts[2][0]) ** 2 + (X[1] - opts[2][1]) ** 2 + (X[2] - opts[2][2]) ** 2 < 4 * len2) opts.push(X);
    }
    let e = Infinity, p = A; for (const o of opts) { const v = err(...o); if (v < e) { e = v; p = o; } }
    if (!rough && e > tr * .0016) return [Infinity, p]; // 4 % of its size off: better too many triangles than another shape
    return [Math.max(0, e) + len2 * 1e-9 + 1e-16, p];
  };
  // a heap of [cost, a, b, version of a, version of b, point]; stale entries are skipped when they come up
  const H = []; const push = e => { let i = H.length; H.push(e); while (i) { const p = (i - 1) >> 1; if (H[p][0] <= e[0]) break; H[i] = H[p]; i = p; } H[i] = e; };
  const pop = () => { const top = H[0], e = H.pop(); if (H.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= e[0]) break; H[i] = H[c]; i = c; } H[i] = e; } return top; };
  const offer = (a, c) => { const [e, p] = best(a, c); if (e < Infinity) push([e, a, c, ver[a], ver[c], p]); };
  for (const key of edges.keys()) offer(Math.floor(key / n), key % n);
  const around = v => { const s = new Set(); for (const t of at[v]) if (!dead[t]) for (let k = 0; k < 3; k++) if (T[t * 3 + k] !== v) s.add(T[t * 3 + k]); return s; };
  let live = nt;
  while (live > target && H.length) {
    const [, a, c, va, vc, p] = pop(); if (ver[a] !== va || ver[c] !== vc) continue;
    const Ta = at[a].filter(t => !dead[t]), Tc = at[c].filter(t => !dead[t]), has = (t, v) => T[t * 3] === v || T[t * 3 + 1] === v || T[t * 3 + 2] === v, shared = Ta.filter(t => has(t, c)); if (!shared.length) continue;
    // the two ends may only share the corners of the triangles that go, or the surface would pinch
    if (!rough) { const Na = around(a), Nc = around(c); let common = 0; for (const v of Na) if (Nc.has(v)) common++; if (common !== shared.length) continue; }
    let flips = false;
    for (const [L2, v] of [[Ta, a], [Tc, c]]) for (const t of L2) {
      if (shared.includes(t)) continue; const V = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]], N0 = norm(...V), o = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
      P[v * 3] = p[0]; P[v * 3 + 1] = p[1]; P[v * 3 + 2] = p[2]; const N1 = norm(...V); P[v * 3] = o[0]; P[v * 3 + 1] = o[1]; P[v * 3 + 2] = o[2];
      if (N0[0] * N1[0] + N0[1] * N1[1] + N0[2] * N1[2] < .25 * Math.hypot(...N0) * Math.hypot(...N1) || Math.hypot(...N1) < 1e-14 && Math.hypot(...N0) > 1e-14) { flips = true; break; }
    }
    if (flips) continue;
    P[a * 3] = p[0]; P[a * 3 + 1] = p[1]; P[a * 3 + 2] = p[2]; for (let i = 0; i < 10; i++) Q[a * 10 + i] += Q[c * 10 + i];
    for (const t of shared) { dead[t] = 1; live--; }
    const keep = Ta.filter(t => !dead[t]); for (const t of Tc) if (!dead[t]) { for (let k = 0; k < 3; k++) if (T[t * 3 + k] === c) T[t * 3 + k] = a; keep.push(t); }
    at[a] = keep; at[c] = []; ver[c]++; ver[a]++; for (const v of around(a)) offer(a, v);
  }
  const to = new Int32Array(n).fill(-1), pos = [], idx = [];
  for (let t = 0; t < nt; t++) if (!dead[t]) for (let k = 0; k < 3; k++) { const v = T[t * 3 + k]; if (to[v] < 0) { to[v] = pos.length / 3; for (let a = 0; a < 3; a++) pos.push(P[v * 3 + a] * K[a] + b.lo[a]); } idx.push(to[v]); }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

// ------------------------------------------------------------------ into the unit box: same scale on every side; full: its height is stretched to the whole box
export function fitShape(m, turn = 'none', full = false) {
  const f = TURN[turn] || TURN.none, pos = new Float32Array(m.pos.length);
  for (let i = 0; i < pos.length; i += 3) pos.set(f(m.pos[i], m.pos[i + 1], m.pos[i + 2]), i);
  const b = boxOf(pos), L = Math.max(...b.size) || 1, W = Math.max(b.size[0], b.size[2]) || 1, k = full && b.size[1] > 1e-6 * L ? [1 / W, 1 / b.size[1], 1 / W] : [1 / L, 1 / L, 1 / L];
  for (let i = 0; i < pos.length; i++) { const a = i % 3; pos[i] = (pos[i] - b.lo[a] - b.size[a] / 2) * k[a]; }
  return { pos, idx: m.idx };
}
// how tall it is for its width: a flat one starts with its height filling the box, so that copies stack without gaps
export function isFlat(m, turn) { const p = fitShape(m, turn).pos; let y = 0, w = 0; for (let i = 0; i < p.length; i += 3) { y = Math.max(y, Math.abs(p[i + 1])); w = Math.max(w, Math.abs(p[i]), Math.abs(p[i + 2])); } return y < .5 * w; }

// for drawing and export: points split where the surface turns by more than 35°, so edges stay sharp and round parts round
export function shapeMesh(m) {
  const { pos: p, idx: I } = m, nt = I.length / 3, N = new Float32Array(nt * 3), at = Array.from({ length: p.length / 3 }, () => []), pos = [], nrm = [], idx = new Uint16Array(I.length), C = Math.cos(35 * Math.PI / 180);
  for (let t = 0; t < nt; t++) { const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]; N[t * 3] = uy * vz - uz * vy; N[t * 3 + 1] = uz * vx - ux * vz; N[t * 3 + 2] = ux * vy - uy * vx; for (let k = 0; k < 3; k++) at[I[t * 3 + k]].push(t); }
  const len = t => Math.hypot(N[t * 3], N[t * 3 + 1], N[t * 3 + 2]) || 1e-20, seen = new Map();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const v = I[t * 3 + k], lt = len(t); let x = 0, y = 0, z = 0;
    for (const s of at[v]) if ((N[t * 3] * N[s * 3] + N[t * 3 + 1] * N[s * 3 + 1] + N[t * 3 + 2] * N[s * 3 + 2]) / (lt * len(s)) > C || s === t) { x += N[s * 3]; y += N[s * 3 + 1]; z += N[s * 3 + 2]; }
    const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    const key = v + ',' + Math.round(x * 500) + ',' + Math.round(y * 500) + ',' + Math.round(z * 500); let j = seen.get(key);
    if (j == null) { seen.set(key, j = pos.length / 3); pos.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); nrm.push(x, y, z); } idx[t * 3 + k] = j;
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx, tris: nt, verts: pos.length / 3 };
}

// is a point inside? Counts the walls crossed on the way up (the triangles sorted into a grid seen from above)
export function shapeInside(m) {
  const G = 64, { pos: p, idx: I } = m, cells = Array.from({ length: G * G }, () => []), cl = v => Math.max(0, Math.min(G - 1, Math.floor((v + .5) * G)));
  for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; for (let i = cl(Math.min(p[a], p[b], p[c]) - 1e-4); i <= cl(Math.max(p[a], p[b], p[c]) + 1e-4); i++) for (let j = cl(Math.min(p[a + 2], p[b + 2], p[c + 2]) - 1e-4); j <= cl(Math.max(p[a + 2], p[b + 2], p[c + 2]) + 1e-4); j++) cells[j * G + i].push(a, b, c); }
  return (x, y, z) => {
    if (Math.abs(x) > .5 || Math.abs(y) > .5 || Math.abs(z) > .5) return false; x += 1.37e-6; z += 2.71e-6; // never exactly on an edge
    const L = cells[cl(z) * G + cl(x)]; let wind = 0;
    for (let k = 0; k < L.length; k += 3) {
      const a = L[k], b = L[k + 1], c = L[k + 2], ax = p[a] - x, az = p[a + 2] - z, bx = p[b] - x, bz = p[b + 2] - z, cx = p[c] - x, cz = p[c + 2] - z, e0 = ax * bz - az * bx, e1 = bx * cz - bz * cx, e2 = cx * az - cz * ax;
      if (!(e0 > 0 && e1 > 0 && e2 > 0 || e0 < 0 && e1 < 0 && e2 < 0)) continue;
      if ((e1 * p[a + 1] + e2 * p[b + 1] + e0 * p[c + 1]) / (e0 + e1 + e2) > y) wind += e0 > 0 ? 1 : -1;
    }
    return wind !== 0;
  };
}
