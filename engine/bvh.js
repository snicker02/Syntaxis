// Syntaxis — BVH for the path tracer. MIT © 2026 Brad Stefanov (snicker02)
// Binned-SAH build, one item per leaf, laid out in depth-first preorder with "miss links" so the
// WebGL1 shader can traverse it without a stack (GLSL ES 1.0 has no dynamic array indexing).
//
// Node = 8 floats: [min.xyz, missLink,  max.xyz, item]   item = −1 for inner nodes; hit link = next node.
// Item = 16 floats (4 texels); w of the last texel = primitive id + 1000 × material code:
//   instance: inverse affine rows r0, r1, r2 (xyz = linear, w = translation), then (r, g, b, primId)
//   triangle: v0, v1, v2 (xyz), then (r, g, b, 100)

import { PRIMS, PRIM_INDEX } from './meshes.js';
import { SHAPE_IDS } from './shapes.js';

export const TRI_ID = 100;

function build(bmin, bmax, n) {
  const cx = new Float32Array(n), cy = new Float32Array(n), cz = new Float32Array(n);
  for (let i = 0; i < n; i++) { cx[i] = (bmin[i * 3] + bmax[i * 3]) * .5; cy[i] = (bmin[i * 3 + 1] + bmax[i * 3 + 1]) * .5; cz[i] = (bmin[i * 3 + 2] + bmax[i * 3 + 2]) * .5; }
  const C = [cx, cy, cz];
  const idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i;
  const cap = Math.max(1, 2 * n - 1);
  const nmin = new Float32Array(cap * 3), nmax = new Float32Array(cap * 3);
  const L = new Int32Array(cap).fill(-1), Rr = new Int32Array(cap).fill(-1), item = new Int32Array(cap).fill(-1);
  let count = 1;
  const stack = [[0, 0, n]];
  const B = 16;
  const bc = new Int32Array(B), bb = new Float32Array(B * 6);
  const area = (x0, y0, z0, x1, y1, z1) => { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0; return dx * dy + dy * dz + dz * dx; };
  const leftA = new Float32Array(B), leftN = new Int32Array(B);
  while (stack.length) {
    const [node, s, e] = stack.pop();
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    let c0 = [Infinity, Infinity, Infinity], c1 = [-Infinity, -Infinity, -Infinity];
    for (let k = s; k < e; k++) {
      const i = idx[k], o = i * 3;
      if (bmin[o] < x0) x0 = bmin[o]; if (bmin[o + 1] < y0) y0 = bmin[o + 1]; if (bmin[o + 2] < z0) z0 = bmin[o + 2];
      if (bmax[o] > x1) x1 = bmax[o]; if (bmax[o + 1] > y1) y1 = bmax[o + 1]; if (bmax[o + 2] > z1) z1 = bmax[o + 2];
      for (let a = 0; a < 3; a++) { const v = C[a][i]; if (v < c0[a]) c0[a] = v; if (v > c1[a]) c1[a] = v; }
    }
    nmin[node * 3] = x0; nmin[node * 3 + 1] = y0; nmin[node * 3 + 2] = z0;
    nmax[node * 3] = x1; nmax[node * 3 + 1] = y1; nmax[node * 3 + 2] = z1;
    const cnt = e - s;
    if (cnt === 1) { item[node] = idx[s]; continue; }
    // axis with the widest centroid spread
    let ax = 0, ext = c1[0] - c0[0];
    if (c1[1] - c0[1] > ext) { ax = 1; ext = c1[1] - c0[1]; }
    if (c1[2] - c0[2] > ext) { ax = 2; ext = c1[2] - c0[2]; }
    let mid = -1;
    if (ext > 1e-12) {
      const Ca = C[ax], lo = c0[ax], k = B / ext * 0.99999;
      bc.fill(0);
      for (let b = 0; b < B; b++) { bb[b * 6] = bb[b * 6 + 1] = bb[b * 6 + 2] = Infinity; bb[b * 6 + 3] = bb[b * 6 + 4] = bb[b * 6 + 5] = -Infinity; }
      for (let q = s; q < e; q++) {
        const i = idx[q], b = Math.min(B - 1, ((Ca[i] - lo) * k) | 0), o = i * 3, g = b * 6;
        bc[b]++;
        if (bmin[o] < bb[g]) bb[g] = bmin[o]; if (bmin[o + 1] < bb[g + 1]) bb[g + 1] = bmin[o + 1]; if (bmin[o + 2] < bb[g + 2]) bb[g + 2] = bmin[o + 2];
        if (bmax[o] > bb[g + 3]) bb[g + 3] = bmax[o]; if (bmax[o + 1] > bb[g + 4]) bb[g + 4] = bmax[o + 1]; if (bmax[o + 2] > bb[g + 5]) bb[g + 5] = bmax[o + 2];
      }
      // sweep from the left
      let lx0 = Infinity, ly0 = Infinity, lz0 = Infinity, lx1 = -Infinity, ly1 = -Infinity, lz1 = -Infinity, ln = 0;
      for (let b = 0; b < B - 1; b++) {
        const g = b * 6;
        if (bc[b]) {
          lx0 = Math.min(lx0, bb[g]); ly0 = Math.min(ly0, bb[g + 1]); lz0 = Math.min(lz0, bb[g + 2]);
          lx1 = Math.max(lx1, bb[g + 3]); ly1 = Math.max(ly1, bb[g + 4]); lz1 = Math.max(lz1, bb[g + 5]);
        }
        ln += bc[b]; leftN[b] = ln; leftA[b] = ln ? area(lx0, ly0, lz0, lx1, ly1, lz1) : 0;
      }
      let best = Infinity, bestB = -1;
      let rx0 = Infinity, ry0 = Infinity, rz0 = Infinity, rx1 = -Infinity, ry1 = -Infinity, rz1 = -Infinity, rn = 0;
      for (let b = B - 1; b > 0; b--) {
        const g = b * 6;
        if (bc[b]) {
          rx0 = Math.min(rx0, bb[g]); ry0 = Math.min(ry0, bb[g + 1]); rz0 = Math.min(rz0, bb[g + 2]);
          rx1 = Math.max(rx1, bb[g + 3]); ry1 = Math.max(ry1, bb[g + 4]); rz1 = Math.max(rz1, bb[g + 5]);
        }
        rn += bc[b];
        const nl = leftN[b - 1];
        if (!nl || !rn) continue;
        const cost = leftA[b - 1] * nl + area(rx0, ry0, rz0, rx1, ry1, rz1) * rn;
        if (cost < best) { best = cost; bestB = b; }
      }
      if (bestB > 0) {
        // partition: bin < bestB to the left
        let a = s, z = e - 1;
        while (a <= z) {
          const b = Math.min(B - 1, ((Ca[idx[a]] - lo) * k) | 0);
          if (b < bestB) a++; else { const t = idx[a]; idx[a] = idx[z]; idx[z] = t; z--; }
        }
        mid = a;
        if (mid === s || mid === e) mid = -1;
      }
    }
    if (mid < 0) mid = (s + e) >> 1; // identical centroids or degenerate split
    const l = count++, r = count++;
    L[node] = l; Rr[node] = r;
    stack.push([r, mid, e]);
    stack.push([l, s, mid]);
  }
  // sizes (children always have larger temp indices than their parent)
  const size = new Int32Array(count);
  for (let i = count - 1; i >= 0; i--) size[i] = L[i] < 0 ? 1 : 1 + size[L[i]] + size[Rr[i]];
  // preorder with miss links
  const out = new Float32Array(count * 8);
  const st = [[0, 0, -1]]; // [temp, final, miss]
  while (st.length) {
    const [t, f, miss] = st.pop();
    const o = f * 8;
    out[o] = nmin[t * 3]; out[o + 1] = nmin[t * 3 + 1]; out[o + 2] = nmin[t * 3 + 2]; out[o + 3] = miss;
    out[o + 4] = nmax[t * 3]; out[o + 5] = nmax[t * 3 + 1]; out[o + 6] = nmax[t * 3 + 2]; out[o + 7] = item[t];
    if (L[t] >= 0) {
      const fl = f + 1, fr = f + 1 + size[L[t]];
      st.push([Rr[t], fr, miss]);
      st.push([L[t], fl, fr]);
    }
  }
  return { nodes: out, nNodes: count };
}

// Shapes of your own ([{ pos, idx } or null], unit box) get a tree each, once, behind the scene's: an instance only says
// which one, and the shader carries on in that tree with the ray turned into the shape's own space.
// roots[i] = where shape i's tree starts, −1 = none.
function addShapes(R, groups, shapes) {
  const roots = SHAPE_IDS.map(() => -1), N = [R.nodes.subarray(0, R.nNodes * 8)], T = [R.items.subarray(0, R.nItems * 16)]; let nn = R.nNodes, ni = R.nItems;
  R.nInst = R.nItems;
  if (R.nItems) SHAPE_IDS.forEach((id, i) => {
    const s = shapes && shapes[i], g = groups[PRIM_INDEX[id]]; if (!s || !g || !g.length) return;
    const b = bvhFromMesh({ pos: s.pos, idx: s.idx, col: new Float32Array(s.pos.length) }), a = b.nodes.slice(0, b.nNodes * 8);
    for (let k = 0; k < a.length; k += 8) { if (a[k + 3] >= 0) a[k + 3] += nn; if (a[k + 7] >= 0) a[k + 7] += ni; }
    roots[i] = nn; N.push(a); T.push(b.items); nn += b.nNodes; ni += b.nItems;
  });
  const join = (L, n) => { const o = new Float32Array(n); let k = 0; for (const a of L) { o.set(a, k); k += a.length; } return o; };
  if (N.length > 1) { R.nodes = join(N, nn * 8); R.items = join(T, ni * 16); R.nNodes = nn; R.nItems = ni; }
  R.roots = roots; return R;
}

// Instances (renderer groups) → items + BVH.
export function bvhFromInstances(groups, shapes) { return addShapes(instances(groups, shapes), groups, shapes); }
function instances(groups, shapes) {
  let n = 0; for (const g of groups) n += g.length / 16;
  const items = new Float32Array(Math.max(1, n) * 16), bmin = new Float32Array(Math.max(1, n) * 3), bmax = new Float32Array(Math.max(1, n) * 3);
  let k = 0, skipped = 0;
  groups.forEach((g, gi0) => {
    const slot = SHAPE_IDS.indexOf(PRIMS[gi0].id), gi = slot >= 0 && !(shapes && shapes[slot]) ? 0 : gi0; // an empty place: a box
    for (let o = 0; o < g.length; o += 16) {
      const ax = g[o], ay = g[o + 1], az = g[o + 2], bx = g[o + 4], by = g[o + 5], bz = g[o + 6], cx = g[o + 8], cy = g[o + 9], cz = g[o + 10];
      const tx = g[o + 12], ty = g[o + 13], tz = g[o + 14];
      const bcx = by * cz - bz * cy, bcy = bz * cx - bx * cz, bcz = bx * cy - by * cx;
      const cax = cy * az - cz * ay, cay = cz * ax - cx * az, caz = cx * ay - cy * ax;
      const abx = ay * bz - az * by, aby = az * bx - ax * bz, abz = ax * by - ay * bx;
      const det = ax * bcx + ay * bcy + az * bcz;
      const ex = .5 * (Math.abs(ax) + Math.abs(bx) + Math.abs(cx)), ey = .5 * (Math.abs(ay) + Math.abs(by) + Math.abs(cy)), ez = .5 * (Math.abs(az) + Math.abs(bz) + Math.abs(cz));
      const sz = Math.max(ex, ey, ez);
      if (!(Math.abs(det) > 1e-9 * sz * sz * sz) || !isFinite(det)) { skipped++; continue; }
      const id = 1 / det, p = k * 16;
      // inverse rows: (b×c)/det, (c×a)/det, (a×b)/det ; translation −inv·t
      items[p] = bcx * id; items[p + 1] = bcy * id; items[p + 2] = bcz * id; items[p + 3] = -(bcx * tx + bcy * ty + bcz * tz) * id;
      items[p + 4] = cax * id; items[p + 5] = cay * id; items[p + 6] = caz * id; items[p + 7] = -(cax * tx + cay * ty + caz * tz) * id;
      items[p + 8] = abx * id; items[p + 9] = aby * id; items[p + 10] = abz * id; items[p + 11] = -(abx * tx + aby * ty + abz * tz) * id;
      // primitive id + material code × 1000 (material 0 = default)
      items[p + 12] = g[o + 3]; items[p + 13] = g[o + 7]; items[p + 14] = g[o + 11]; items[p + 15] = gi + 1000 * Math.max(0, Math.min(9, Math.round(g[o + 15]) || 0));
      bmin[k * 3] = tx - ex; bmin[k * 3 + 1] = ty - ey; bmin[k * 3 + 2] = tz - ez;
      bmax[k * 3] = tx + ex; bmax[k * 3 + 1] = ty + ey; bmax[k * 3 + 2] = tz + ez;
      k++;
    }
  });
  if (!k) return { nodes: new Float32Array(8), nNodes: 0, items, nItems: 0, skipped };
  const b = build(bmin, bmax, k);
  return { nodes: b.nodes, nNodes: b.nNodes, items: items.subarray(0, k * 16), nItems: k, skipped };
}

// Solid mesh {pos, idx, col} → triangle items + BVH.
export function bvhFromMesh(m) {
  const n = m.idx.length / 3;
  const items = new Float32Array(Math.max(1, n) * 16), bmin = new Float32Array(Math.max(1, n) * 3), bmax = new Float32Array(Math.max(1, n) * 3);
  for (let t = 0; t < n; t++) {
    const p = t * 16;
    let r = 0, g = 0, b = 0;
    for (let v = 0; v < 3; v++) {
      const i = m.idx[t * 3 + v];
      items[p + v * 4] = m.pos[i * 3]; items[p + v * 4 + 1] = m.pos[i * 3 + 1]; items[p + v * 4 + 2] = m.pos[i * 3 + 2]; items[p + v * 4 + 3] = 0;
      r += m.col[i * 3]; g += m.col[i * 3 + 1]; b += m.col[i * 3 + 2];
    }
    items[p + 12] = r / 3; items[p + 13] = g / 3; items[p + 14] = b / 3; items[p + 15] = TRI_ID;
    for (let a = 0; a < 3; a++) {
      const v0 = items[p + a], v1 = items[p + 4 + a], v2 = items[p + 8 + a];
      bmin[t * 3 + a] = Math.min(v0, v1, v2); bmax[t * 3 + a] = Math.max(v0, v1, v2);
    }
  }
  if (!n) return { nodes: new Float32Array(8), nNodes: 0, items, nItems: 0, skipped: 0 };
  const b = build(bmin, bmax, n);
  return { nodes: b.nodes, nNodes: b.nNodes, items, nItems: n, skipped: 0 };
}

export const PRIM_IDS = Object.fromEntries(PRIMS.map((p, i) => [p.id, i]));
