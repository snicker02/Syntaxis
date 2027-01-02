// Syntaxis — voxel → watertight solid mesh (naive surface nets). MIT © 2026 Brad Stefanov (snicker02)
// Every instance is rasterised into an occupancy grid (exact inside tests per primitive), optionally
// thickened (dilation) and smoothed (box blur), then one closed surface is extracted at iso 0.5.

import { PRIMS, buildMesh, PLATE_T, sdfPrim, setEdge, getEdge, setWire, getWire, WIRE_IDS, wireSegments, insideHopper, setHopShape, setShapes, getShape } from './meshes.js';
import { shapeInside } from './shapes.js';

function convexPlanes(id) {
  const m = buildMesh(id, 8), P = [];
  for (let t = 0; t < m.idx.length; t += 3) {
    const a = m.idx[t], b = m.idx[t + 1], c = m.idx[t + 2];
    const A = [m.pos[a * 3], m.pos[a * 3 + 1], m.pos[a * 3 + 2]], B = [m.pos[b * 3], m.pos[b * 3 + 1], m.pos[b * 3 + 2]], C = [m.pos[c * 3], m.pos[c * 3 + 1], m.pos[c * 3 + 2]];
    let nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]);
    let ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
    let nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    const l = Math.hypot(nx, ny, nz); if (l < 1e-12) continue;
    nx /= l; ny /= l; nz /= l;
    let d = nx * A[0] + ny * A[1] + nz * A[2];
    if (d < 0) { nx = -nx; ny = -ny; nz = -nz; d = -d; }
    if (!P.some(p => Math.abs(p[0] - nx) + Math.abs(p[1] - ny) + Math.abs(p[2] - nz) < 1e-4)) P.push([nx, ny, nz, d]);
  }
  return P;
}

function insideTests() {
  const poly = {};
  for (const id of ['tetra', 'octa', 'icosa', 'cbox', 'hex', 'wedge', 'isocorner']) poly[id] = convexPlanes(id);
  const e = getEdge();
  const convex = P => (x, y, z) => { for (let i = 0; i < P.length; i++) { const p = P[i]; if (p[0] * x + p[1] * y + p[2] * z > p[3]) return false; } return true; };
  const band = .5 - 2 * getWire();
  const wire = id => { // within the bar radius of any segment
    const S = wireSegments(id), r2 = getWire() ** 2;
    return (x, y, z) => {
      if (Math.abs(x) > .5 || Math.abs(y) > .5 || Math.abs(z) > .5) return false;
      for (const [a, b] of S) {
        const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
        const h = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
        const dx = px - bx * h, dy = py - by * h, dz = pz - bz * h;
        if (dx * dx + dy * dy + dz * dz <= r2) return true;
      }
      return false;
    };
  };
  return PRIMS.map(p => {
    if (WIRE_IDS.includes(p.id)) return wire(p.id);
    if (p.id === 'hopper') return (x, y, z) => insideHopper(x, y, z);
    const own = getShape(p.id); if (own) return shapeInside(own);
    switch (p.id.startsWith('shape') ? 'box' : p.id) {
      case 'box': return (x, y, z) => Math.abs(x) <= .5 && Math.abs(y) <= .5 && Math.abs(z) <= .5;
      case 'plate': return (x, y, z) => Math.abs(x) <= .5 && Math.abs(y) <= PLATE_T / 2 && Math.abs(z) <= .5;
      case 'sphere': return (x, y, z) => x * x + y * y + z * z <= .25;
      case 'cylinder': return (x, y, z) => Math.abs(y) <= .5 && x * x + z * z <= .25;
      case 'cone': return (x, y, z) => { if (Math.abs(y) > .5) return false; const r = .5 * (.5 - y); return x * x + z * z <= r * r; };
      case 'torus': return (x, y, z) => { const q = Math.sqrt(x * x + z * z) - .35; return q * q + y * y <= .0225; };
      case 'frame': return (x, y, z) => {
        const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
        if (ax > .5 || ay > .5 || az > .5) return false;
        return (ax >= band) + (ay >= band) + (az >= band) >= 2;
      };
      case 'rbox': case 'rcyl': case 'capsule': { const id = p.id; return (x, y, z) => sdfPrim(id, x, y, z, e) <= 0; }
      default: return convex(poly[p.id]);
    }
  });
}

export function buildSolid({ groups, bounds, res = 128, dilate = 0, smooth = 1, keepTiny = true, maxCells = 48e6, edge, wire, hop, shapes }) {
  const t0 = Date.now();
  if (edge != null) setEdge(edge);
  if (wire != null) setWire(wire);
  if (hop) setHopShape(hop);
  if (shapes) setShapes(shapes);
  const tests = insideTests();
  const ext = [bounds.max[0] - bounds.min[0], bounds.max[1] - bounds.min[1], bounds.max[2] - bounds.min[2]];
  const longest = Math.max(ext[0], ext[1], ext[2], 1e-9);
  let vs = longest / Math.max(8, res);
  const pad = 2 + dilate + smooth;
  let nx, ny, nz;
  for (let g = 0; g < 20; g++) {
    nx = Math.ceil(ext[0] / vs) + 2 * pad + 1; ny = Math.ceil(ext[1] / vs) + 2 * pad + 1; nz = Math.ceil(ext[2] / vs) + 2 * pad + 1;
    if (nx * ny * nz <= maxCells) break;
    vs *= 1.1;
  }
  const ox = bounds.min[0] - pad * vs, oy = bounds.min[1] - pad * vs, oz = bounds.min[2] - pad * vs;
  const N = nx * ny * nz, sxy = nx * ny;
  let occ = new Uint8Array(N);
  let col = new Uint8Array(N * 3);
  const mark = (i, j, k, r, g, b) => {
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return;
    const id = i + j * nx + k * sxy; occ[id] = 1; col[id * 3] = r; col[id * 3 + 1] = g; col[id * 3 + 2] = b;
  };
  let instances = 0;
  groups.forEach((G, gi) => {
    const inside = tests[gi];
    for (let o = 0; o < G.length; o += 16) {
      instances++;
      const ax = G[o], ay = G[o + 1], az = G[o + 2], bx = G[o + 4], by = G[o + 5], bz = G[o + 6], cx = G[o + 8], cy = G[o + 9], cz = G[o + 10];
      const tx = G[o + 12], ty = G[o + 13], tz = G[o + 14];
      const r = Math.round(Math.min(1, Math.max(0, G[o + 3])) * 255), g = Math.round(Math.min(1, Math.max(0, G[o + 7])) * 255), b = Math.round(Math.min(1, Math.max(0, G[o + 11])) * 255);
      const ex = .5 * (Math.abs(ax) + Math.abs(bx) + Math.abs(cx)), ey = .5 * (Math.abs(ay) + Math.abs(by) + Math.abs(cy)), ez = .5 * (Math.abs(az) + Math.abs(bz) + Math.abs(cz));
      const bcx = by * cz - bz * cy, bcy = bz * cx - bx * cz, bcz = bx * cy - by * cx;
      const cax = cy * az - cz * ay, cay = cz * ax - cx * az, caz = cx * ay - cy * ax;
      const abx = ay * bz - az * by, aby = az * bx - ax * bz, abz = ax * by - ay * bx;
      const det = ax * bcx + ay * bcy + az * bcz;
      const i0 = Math.ceil((tx - ex - ox) / vs), i1 = Math.floor((tx + ex - ox) / vs);
      const j0 = Math.ceil((ty - ey - oy) / vs), j1 = Math.floor((ty + ey - oy) / vs);
      const k0 = Math.ceil((tz - ez - oz) / vs), k1 = Math.floor((tz + ez - oz) / vs);
      const scale3 = Math.max(ex, ey, ez) ** 3;
      let hit = false;
      if (Math.abs(det) > 1e-9 * scale3 && i1 >= i0 && j1 >= j0 && k1 >= k0) {
        const id = 1 / det;
        for (let k = Math.max(0, k0); k <= Math.min(nz - 1, k1); k++) {
          const pz = oz + k * vs - tz;
          for (let j = Math.max(0, j0); j <= Math.min(ny - 1, j1); j++) {
            const py = oy + j * vs - ty;
            let base = j * nx + k * sxy;
            for (let i = Math.max(0, i0); i <= Math.min(nx - 1, i1); i++) {
              const px = ox + i * vs - tx;
              const lx = (bcx * px + bcy * py + bcz * pz) * id;
              const ly = (cax * px + cay * py + caz * pz) * id;
              const lz = (abx * px + aby * py + abz * pz) * id;
              if (inside(lx, ly, lz)) { const q = base + i; occ[q] = 1; col[q * 3] = r; col[q * 3 + 1] = g; col[q * 3 + 2] = b; hit = true; }
            }
          }
        }
      }
      if (!hit && keepTiny) mark(Math.round((tx - ox) / vs), Math.round((ty - oy) / vs), Math.round((tz - oz) / vs), r, g, b);
    }
  });

  // dilation (6-neighbour, carries colour)
  for (let pass = 0; pass < dilate; pass++) {
    const no = occ.slice(), nc = col.slice();
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) {
      let q = 1 + j * nx + k * sxy;
      for (let i = 1; i < nx - 1; i++, q++) {
        if (occ[q]) continue;
        const nb = occ[q - 1] ? q - 1 : occ[q + 1] ? q + 1 : occ[q - nx] ? q - nx : occ[q + nx] ? q + nx : occ[q - sxy] ? q - sxy : occ[q + sxy] ? q + sxy : -1;
        if (nb >= 0) { no[q] = 1; nc[q * 3] = col[nb * 3]; nc[q * 3 + 1] = col[nb * 3 + 1]; nc[q * 3 + 2] = col[nb * 3 + 2]; }
      }
    }
    occ = no; col = nc;
  }

  // smoothing (separable [1 2 1]/4 blur — keeps flat faces in place, rounds edges)
  let f = new Float32Array(N);
  for (let q = 0; q < N; q++) f[q] = occ[q];
  if (smooth > 0) {
    let tmp = new Float32Array(N);
    for (let pass = 0; pass < smooth; pass++) {
      for (const [st, lim] of [[1, nx], [nx, ny], [sxy, nz]]) {
        for (let q = 0; q < N; q++) {
          const c = st === 1 ? q % nx : st === nx ? ((q / nx) | 0) % ny : (q / sxy) | 0;
          const a = c > 0 ? f[q - st] : 0, b = c < lim - 1 ? f[q + st] : 0;
          tmp[q] = (a + 2 * f[q] + b) * 0.25;
        }
        const s = f; f = tmp; tmp = s;
      }
    }
  }

  // surface nets
  const iso = 0.5;
  const cnx = nx - 1, cny = ny - 1, cnz = nz - 1, csxy = cnx * cny;
  const vidx = new Int32Array(cnx * cny * cnz).fill(-1);
  let pos = new Float32Array(1 << 18), nrm = new Float32Array(1 << 18), vcol = new Float32Array(1 << 18), nv = 0;
  const grow = () => {
    const g = a => { const b = new Float32Array(a.length * 2); b.set(a); return b; };
    pos = g(pos); nrm = g(nrm); vcol = g(vcol);
  };
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8), cq = new Int32Array(8);
  const findColor = (q, out) => {
    const i = q % nx, j = ((q / nx) | 0) % ny, k = (q / sxy) | 0;
    for (let r = 0; r <= 3; r++) {
      let cnt = 0, R = 0, G = 0, B = 0;
      for (let dk = -r; dk <= r; dk++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        const ii = i + di, jj = j + dj, kk = k + dk;
        if (ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz) continue;
        const z = ii + jj * nx + kk * sxy;
        if (occ[z]) { R += col[z * 3]; G += col[z * 3 + 1]; B += col[z * 3 + 2]; cnt++; }
      }
      if (cnt) { out[0] = R / cnt / 255; out[1] = G / cnt / 255; out[2] = B / cnt / 255; return; }
    }
    out[0] = out[1] = out[2] = .75;
  };
  const cc = [0, 0, 0];
  for (let k = 0; k < cnz; k++) for (let j = 0; j < cny; j++) for (let i = 0; i < cnx; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) {
      const q = (i + (c & 1)) + (j + ((c >> 1) & 1)) * nx + (k + ((c >> 2) & 1)) * sxy;
      cq[c] = q; cv[c] = f[q]; if (cv[c] > iso) mask |= 1 << c;
    }
    if (mask === 0 || mask === 255) continue;
    let px = 0, py = 0, pz = 0, ne = 0;
    for (const [a, b] of E) {
      if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const t = (iso - cv[a]) / (cv[b] - cv[a]);
      px += (a & 1) + (((b & 1) - (a & 1)) * t);
      py += ((a >> 1) & 1) + ((((b >> 1) & 1) - ((a >> 1) & 1)) * t);
      pz += ((a >> 2) & 1) + ((((b >> 2) & 1) - ((a >> 2) & 1)) * t);
      ne++;
    }
    px /= ne; py /= ne; pz /= ne;
    if ((nv + 1) * 3 > pos.length) grow();
    pos[nv * 3] = ox + (i + px) * vs; pos[nv * 3 + 1] = oy + (j + py) * vs; pos[nv * 3 + 2] = oz + (k + pz) * vs;
    const gx = (cv[1] + cv[3] + cv[5] + cv[7]) - (cv[0] + cv[2] + cv[4] + cv[6]);
    const gy = (cv[2] + cv[3] + cv[6] + cv[7]) - (cv[0] + cv[1] + cv[4] + cv[5]);
    const gz = (cv[4] + cv[5] + cv[6] + cv[7]) - (cv[0] + cv[1] + cv[2] + cv[3]);
    const gl = Math.hypot(gx, gy, gz) || 1;
    nrm[nv * 3] = -gx / gl; nrm[nv * 3 + 1] = -gy / gl; nrm[nv * 3 + 2] = -gz / gl;
    let best = -1, bv = -1; for (let c = 0; c < 8; c++) if (cv[c] > bv) { bv = cv[c]; best = cq[c]; }
    findColor(best, cc);
    vcol[nv * 3] = cc[0]; vcol[nv * 3 + 1] = cc[1]; vcol[nv * 3 + 2] = cc[2];
    vidx[i + j * cnx + k * csxy] = nv++;
  }
  let idx = new Uint32Array(1 << 18), ni = 0;
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (ni + 6 > idx.length) { const n2 = new Uint32Array(idx.length * 2); n2.set(idx); idx = n2; }
    if (flip) { idx[ni++] = a; idx[ni++] = c; idx[ni++] = b; idx[ni++] = a; idx[ni++] = d; idx[ni++] = c; }
    else { idx[ni++] = a; idx[ni++] = b; idx[ni++] = c; idx[ni++] = a; idx[ni++] = c; idx[ni++] = d; }
  };
  const C = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= cnx || j >= cny || k >= cnz) ? -1 : vidx[i + j * cnx + k * csxy];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = i + j * nx + k * sxy, in0 = f[q] > iso;
    // edge along +x: cells around it vary in (y, z); quad normal (+y × +z) = +x
    if (i < nx - 1 && in0 !== (f[q + 1] > iso)) quad(C(i, j - 1, k - 1), C(i, j, k - 1), C(i, j, k), C(i, j - 1, k), !in0);
    // edge along +y: cells vary in (z, x); (+z × +x) = +y
    if (j < ny - 1 && in0 !== (f[q + nx] > iso)) quad(C(i - 1, j, k - 1), C(i - 1, j, k), C(i, j, k), C(i, j, k - 1), !in0);
    // edge along +z: cells vary in (x, y); (+x × +y) = +z
    if (k < nz - 1 && in0 !== (f[q + sxy] > iso)) quad(C(i - 1, j - 1, k), C(i, j - 1, k), C(i, j, k), C(i - 1, j, k), !in0);
  }
  return {
    pos: pos.slice(0, nv * 3), nrm: nrm.slice(0, nv * 3), col: vcol.slice(0, nv * 3), idx: idx.slice(0, ni),
    verts: nv, tris: ni / 3, grid: [nx, ny, nz], voxel: vs, instances, ms: Date.now() - t0,
  };
}
