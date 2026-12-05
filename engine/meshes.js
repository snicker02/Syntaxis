// Syntaxis — primitive meshes. All fit the unit box centred on the origin (−0.5..0.5),
// matching Structure Synth / BrowserSynth conventions (cylinder/cone along Y).
// MIT © 2026 Brad Stefanov (snicker02)

export const PRIMS = [
  { id: 'box',      label: 'Box',          es: 'box' },
  { id: 'sphere',   label: 'Sphere',       es: 'sphere' },
  { id: 'cylinder', label: 'Cylinder',     es: 'cylinder' },
  { id: 'cone',     label: 'Cone',         es: 'cone' },
  { id: 'torus',    label: 'Torus',        es: 'torus' },
  { id: 'tetra',    label: 'Tetrahedron',  es: 'tetra' },
  { id: 'octa',     label: 'Octahedron',   es: 'octa' },
  { id: 'icosa',    label: 'Icosahedron',  es: 'icosa' },
  { id: 'frame',    label: 'Frame (edges)', es: 'grid' },
  { id: 'plate',    label: 'Plate (flat)', es: 'box' },
];
export const PLATE_T = 0.04; // plate thickness (unit box Y)
export const PRIM_INDEX = Object.fromEntries(PRIMS.map((p, i) => [p.id, i]));

class MB {
  constructor() { this.p = []; this.n = []; this.i = []; }
  v(x, y, z, nx, ny, nz) { this.p.push(x, y, z); this.n.push(nx, ny, nz); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  // flat triangle with computed normal
  ftri(A, B, C) {
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
    const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const a = this.v(...A, nx, ny, nz), b = this.v(...B, nx, ny, nz), c = this.v(...C, nx, ny, nz);
    this.tri(a, b, c);
  }
  // axis-aligned box from min to max
  box(x0, y0, z0, x1, y1, z1) {
    const P = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    const F = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]];
    for (const f of F) { this.ftri(P[f[0]], P[f[1]], P[f[2]]); this.ftri(P[f[0]], P[f[2]], P[f[3]]); }
  }
  done() {
    return { pos: new Float32Array(this.p), nrm: new Float32Array(this.n), idx: new Uint16Array(this.i), tris: this.i.length / 3, verts: this.p.length / 3 };
  }
}

function polyhedron(V, F, scale) {
  const m = new MB();
  // centre-outward orientation check so every face points out
  for (const f of F) {
    const A = V[f[0]].map(c => c * scale), B = V[f[1]].map(c => c * scale), C = V[f[2]].map(c => c * scale);
    const cx = A[0] + B[0] + C[0], cy = A[1] + B[1] + C[1], cz = A[2] + B[2] + C[2];
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * cx + ny * cy + nz * cz < 0) m.ftri(A, C, B); else m.ftri(A, B, C);
  }
  return m.done();
}

export function buildMesh(id, detail = 16) {
  const seg = Math.max(4, Math.round(detail));
  const m = new MB();
  switch (id) {
    case 'box': m.box(-.5, -.5, -.5, .5, .5, .5); return m.done();
    case 'plate': m.box(-.5, -PLATE_T / 2, -.5, .5, PLATE_T / 2, .5); return m.done();
    case 'sphere': {
      const rings = Math.max(3, Math.round(seg / 2));
      for (let r = 0; r <= rings; r++) {
        const th = Math.PI * r / rings, st = Math.sin(th), ct = Math.cos(th);
        for (let s = 0; s <= seg; s++) {
          const ph = 2 * Math.PI * s / seg, x = st * Math.cos(ph), z = st * Math.sin(ph);
          m.v(.5 * x, .5 * ct, .5 * z, x, ct, z);
        }
      }
      for (let r = 0; r < rings; r++) for (let s = 0; s < seg; s++) {
        const a = r * (seg + 1) + s, b = a + seg + 1;
        if (r > 0) m.tri(a, a + 1, b);
        if (r < rings - 1) m.tri(a + 1, b + 1, b);
      }
      return m.done();
    }
    case 'cylinder':
    case 'cone': {
      const top = id === 'cone' ? 0 : .5;
      const slope = id === 'cone' ? .5 : 0; // normal y component for cone side
      const nl = Math.hypot(1, slope);
      for (let s = 0; s <= seg; s++) {
        const a = 2 * Math.PI * s / seg, x = Math.cos(a), z = Math.sin(a);
        m.v(.5 * x, -.5, .5 * z, x / nl, slope / nl, z / nl);
        m.v(top * x, .5, top * z, x / nl, slope / nl, z / nl);
      }
      for (let s = 0; s < seg; s++) { const a = 2 * s; m.tri(a, a + 1, a + 3); m.tri(a, a + 3, a + 2); }
      // caps
      const cb = m.v(0, -.5, 0, 0, -1, 0);
      const ring0 = m.p.length / 3;
      for (let s = 0; s < seg; s++) { const a = 2 * Math.PI * s / seg; m.v(.5 * Math.cos(a), -.5, .5 * Math.sin(a), 0, -1, 0); }
      for (let s = 0; s < seg; s++) m.tri(cb, ring0 + s, ring0 + (s + 1) % seg);
      if (top > 0) {
        const ct = m.v(0, .5, 0, 0, 1, 0);
        const ring1 = m.p.length / 3;
        for (let s = 0; s < seg; s++) { const a = 2 * Math.PI * s / seg; m.v(top * Math.cos(a), .5, top * Math.sin(a), 0, 1, 0); }
        for (let s = 0; s < seg; s++) m.tri(ct, ring1 + (s + 1) % seg, ring1 + s);
      }
      return m.done();
    }
    case 'torus': {
      const R = .35, r = .15, tub = Math.max(4, Math.round(seg / 2));
      for (let i = 0; i <= seg; i++) {
        const u = 2 * Math.PI * i / seg, cu = Math.cos(u), su = Math.sin(u);
        for (let j = 0; j <= tub; j++) {
          const v = 2 * Math.PI * j / tub, cv = Math.cos(v), sv = Math.sin(v);
          m.v((R + r * cv) * cu, r * sv, (R + r * cv) * su, cv * cu, sv, cv * su);
        }
      }
      for (let i = 0; i < seg; i++) for (let j = 0; j < tub; j++) {
        const a = i * (tub + 1) + j, b = a + tub + 1;
        m.tri(a, b, a + 1); m.tri(a + 1, b, b + 1);
      }
      return m.done();
    }
    case 'tetra':
      return polyhedron([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], [[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]], .5);
    case 'octa':
      return polyhedron([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
        [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]], .5);
    case 'icosa': {
      const t = (1 + Math.sqrt(5)) / 2;
      const V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
      const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
        [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
      return polyhedron(V, F, .5 / Math.hypot(1, t));
    }
    case 'frame': {
      const w = .06, a = .5, b = .5 - w;
      // 4 edges along each axis
      for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
        const y0 = sy < 0 ? -a : b, z0 = sz < 0 ? -a : b;
        m.box(-a, y0, z0, a, y0 + w, z0 + w);
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const x0 = sx < 0 ? -a : b, z0 = sz < 0 ? -a : b;
        m.box(x0, -b, z0, x0 + w, b, z0 + w);
      }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const x0 = sx < 0 ? -a : b, y0 = sy < 0 ? -a : b;
        m.box(x0, y0, -b, x0 + w, y0 + w, b);
      }
      return m.done();
    }
  }
  return buildMesh('box');
}
