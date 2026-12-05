// Syntaxis — presets. MIT © 2026 Brad Stefanov (snicker02)
import { affFromParams } from './math.js';

export const MAP_DEFAULT = {
  on: true, kind: 'affine', tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, sx: .5, sy: .5, sz: .5, lock: true, ir: 1,
  w: 1, p: 1, hue: 0, sat: 1, bri: 1, cb: 0, setc: false, color: '#ffffff', prim: 'inherit', material: 'inherit', vari: 'linear', vamt: 0, target: 0,
};
export const M = o => {
  const m = Object.assign({}, MAP_DEFAULT, o);
  if (o.s !== undefined) { m.sx = m.sy = m.sz = o.s; delete m.s; }
  m.lock = m.sx === m.sy && m.sy === m.sz;
  return m;
};
// Sphere-inversion map: centre (x, y, z), radius r.
export const INV = (x, y, z, r, o = {}) => M(Object.assign({ kind: 'invert', tx: x, ty: y, tz: z, ir: r, s: 1 }, o));

export const RULE_DEFAULT = {
  name: 'R1', draw: 'leaf', prim: 'inherit', maxDepth: 0, fallback: -1,
  colorOn: false, color: '#ffffff', shapeScale: 1, shapeStretch: 1, pick: 'all', material: 'inherit', thin: '', thick: 0.015, maps: [],
};
export const RULE = (name, o, maps) => Object.assign({}, RULE_DEFAULT, { name }, o, { maps });

export const STATE_DEFAULT = {
  name: 'Untitled', mode: 'tree', depth: 4, minLevel: 0, draw: 'leaves', maxObjects: 200000, minSize: 0, seed: 1,
  jitR: 0, jitS: 0, pick: 'all', copies: 1, copyMap: { tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, s: 1 }, chaosN: 200000, chaosSize: 0.02, chaosRender: 'prims',
  prim: 'box', primScale: 1, primAspect: 1, plateAbs: 0, detail: 16,
  colorMode: 'hsv', base: '#e8e4da', end: '#3a7bd5', blend: 0.35, hueLong: false,
  maps: [], rules: [],
};

// A branch that hinges at the top of its parent: child centre = parent top + R·(0, half child length, 0).
function branch(rx, ry, rz, s, len, extra = {}) {
  const A = affFromParams(0, 0, 0, rx, ry, rz, s, s, s);
  const h = 0.5 * len;
  return M(Object.assign({ tx: A[3] * h, ty: h + A[4] * h, tz: A[5] * h, rx, ry, rz, s }, extra));
}

// The 12 edges of the unit cell as bars along local X (rotated for Y and Z edges), calling `target`.
function cellBars(target, p = 1) {
  const out = [];
  for (const a of [-.5, .5]) for (const b of [-.5, .5]) {
    out.push(M({ ty: a, tz: b, s: 1, p, target }));            // along X
    out.push(M({ tx: a, tz: b, rz: 90, s: 1, p, target }));     // along Y
    out.push(M({ tx: a, ty: b, ry: 90, s: 1, p, target }));     // along Z
  }
  return out;
}

const PAL = ['#ff6b5a', '#ffc23c', '#4fd08b', '#3db6ff', '#9b7bff', '#ff6fc8', '#7fe0d6', '#e0e0e0'];
const AXES6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const TETRA4 = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];

function menger(extra = {}) {
  const maps = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    if ((x === 0) + (y === 0) + (z === 0) >= 2) continue;
    maps.push(M(Object.assign({ tx: x / 3, ty: y / 3, tz: z / 3, s: 1 / 3, color: PAL[maps.length % 8] }, extra)));
  }
  return maps;
}
function cantor() {
  const maps = []; let i = 0;
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1])
    maps.push(M({ tx: x * .3, ty: y * .3, tz: z * .3, s: .4, hue: (i++ - 3.5) * 6, color: PAL[i % 8] }));
  return maps;
}
// Tangent mirror spheres around a central ball of radius ½ (unit primitive).
const OCT_D = 0.5 / (1 - Math.SQRT1_2), OCT_R = OCT_D * Math.SQRT1_2;            // 6 mirrors, octahedron
const TET_D = 0.5 / (1 - Math.sqrt(2 / 3)), TET_R = TET_D * Math.sqrt(2 / 3);    // 4 mirrors, tetrahedron

export const PRESETS = [
  {
    // The simplest possible IFS: one box, one map. Each copy moves up, turns 18° and shrinks a little.
    name: 'Simple Start', group: 'start', depth: 12, draw: 'all', prim: 'box', colorMode: 'hsv', base: '#e8a25f',
    maps: [M({ ty: 1.05, ry: 18, s: .88, hue: 14, color: '#e8a25f' })],
  },
  {
    name: 'Menger Sponge', depth: 3, prim: 'box', colorMode: 'map', base: '#f2eee6', blend: .18,
    maps: menger(),
  },
  {
    name: 'Sierpinski Tetrahedra', depth: 6, prim: 'tetra', colorMode: 'map', base: '#ffffff', blend: .3,
    maps: TETRA4.map((v, i) => M({ tx: v[0] * .25, ty: v[1] * .25, tz: v[2] * .25, s: .5, color: ['#ffb347', '#ff5e62', '#4facfe', '#43e97b'][i] })),
  },
  {
    name: 'Spiral Stair', depth: 150, draw: 'all', prim: 'box', colorMode: 'hsv', base: '#ff8a3d', maxObjects: 60000, seed: 4,
    maps: [
      M({ tx: .42, ty: .2, ry: 12, sx: .988, sy: .988, sz: .988, hue: 1.4, color: '#ff8a3d' }),
      M({ tx: 0, ty: .9, s: .45, p: .06, hue: 40, bri: .95, color: '#3db6ff' }),
    ],
    primAspect: .35, primScale: .95, minSize: 0.06,
  },
  {
    name: 'Branching Tree', depth: 9, draw: 'all', prim: 'cylinder', colorMode: 'depth', base: '#5a3d24', end: '#a6e35f', detail: 12,
    primScale: .22, primAspect: 4.5,
    maps: [
      branch(0, 0, 32, .7, .99, { color: '#9be15d' }),
      branch(0, 120, 30, .68, .99, { color: '#9be15d' }),
      branch(0, 240, 34, .66, .99, { color: '#9be15d' }),
    ],
  },
  {
    name: 'Sphere Flake', depth: 5, draw: 'all', prim: 'sphere', colorMode: 'hsv', base: '#d9e3ff', detail: 20,
    maps: AXES6.map((v, i) => M({ tx: v[0] * .72, ty: v[1] * .72, tz: v[2] * .72, s: .44, hue: 14, sat: 1.25, color: PAL[i] })),
  },
  {
    name: 'Cantor Dust', depth: 4, prim: 'box', colorMode: 'hsv', base: '#7fd1ff', primScale: .92,
    maps: cantor(),
  },
  {
    name: 'Arcology', depth: 18, draw: 'all', prim: 'box', colorMode: 'hsv', base: '#c8c2b4', maxObjects: 80000, seed: 7,
    maps: [
      M({ ty: 1.02, sx: .94, sy: .94, sz: .94, ry: 4, bri: .98, color: '#c8c2b4' }),
      M({ tx: .9, ty: .1, ry: 90, sx: .55, sy: .35, sz: .55, p: .45, hue: 8, color: '#e07a5f' }),
      M({ tz: .9, ty: .1, ry: -90, sx: .55, sy: .35, sz: .55, p: .45, hue: -8, color: '#3d5a80' }),
    ],
  },
  {
    name: 'Coral', depth: 11, draw: 'all', prim: 'sphere', colorMode: 'depth', base: '#ff7a59', end: '#ffe3a3', detail: 12, jitR: 14, jitS: .08, seed: 3, maxObjects: 120000,
    maps: [
      M({ ty: .55, rz: 22, s: .82, p: .9 }),
      M({ ty: .55, rz: -22, ry: 90, s: .8, p: .75 }),
      M({ ty: .5, rx: 30, ry: 45, s: .7, p: .35 }),
    ],
  },
  {
    name: 'Sierpinski Octahedron', depth: 5, prim: 'octa', colorMode: 'map', base: '#f4efe4', blend: .3,
    maps: AXES6.map((v, i) => M({ tx: v[0] * .25, ty: v[1] * .25, tz: v[2] * .25, s: .5, color: PAL[i] })),
  },
  // ---------------- flame-style variations on structures (each map is V∘A, as in the chaos game)
  {
    name: 'Bent Sponge (bend)', depth: 3, prim: 'box', colorMode: 'map', base: '#f2eee6', blend: .18,
    maps: menger().map(m => Object.assign(m, { vari: 'bend', vamt: .6 })),
  },
  {
    name: 'Twisted Tree (twist)', depth: 9, draw: 'all', prim: 'cylinder', colorMode: 'depth', base: '#5a3d24', end: '#a6e35f', detail: 12,
    primScale: .22, primAspect: 4.5,
    maps: [
      branch(0, 0, 32, .7, .99, { color: '#9be15d', vari: 'twist', vamt: .6 }),
      branch(0, 120, 30, .68, .99, { color: '#9be15d', vari: 'twist', vamt: .6 }),
      branch(0, 240, 34, .66, .99, { color: '#9be15d', vari: 'twist', vamt: .6 }),
    ],
  },
  {
    name: 'Swirl Dragon (swirl)', depth: 6, prim: 'tetra', colorMode: 'map', base: '#ffffff', blend: .3,
    maps: TETRA4.map((v, i) => M({ tx: v[0] * .25, ty: v[1] * .25, tz: v[2] * .25, s: .5, color: ['#ffb347', '#ff5e62', '#4facfe', '#43e97b'][i], vari: 'swirl', vamt: .8 })),
  },
  // ---------------- random-walk chains (Structure Synth ambiguous rules)
  {
    name: 'Tentacles', depth: 400, draw: 'all', pick: 'one', copies: 24, prim: 'sphere', detail: 12, colorMode: 'hsv',
    base: '#5a1a8c', minSize: 0.12, maxObjects: 120000, seed: 11,
    maps: [
      M({ tx: .28, ty: .12, ry: 14, rz: 7, s: .988, hue: -1.2, sat: .996, bri: 1.006, color: '#ffd27a' }),
      M({ tx: .28, ty: .12, ry: -14, rz: -7, s: .988, sat: .996, bri: 1.006, cb: .012, color: '#ffd27a' }),
    ],
  },
  {
    name: 'Corkscrews', depth: 400, draw: 'all', pick: 'one', copies: 7, prim: 'sphere', detail: 12, colorMode: 'hsv',
    base: '#ff2a10', minSize: 0.08, maxObjects: 120000, seed: 5,
    copyMap: { tx: 0, ty: 0, tz: 0, rx: 0, ry: 51.43, rz: 0, s: 1 },
    maps: [
      M({ tx: .3, ty: .1, ry: 13, rz: 6, s: .99, hue: .7, sat: .992, w: 1, color: '#ffffff' }),
      M({ tx: .3, ty: .1, ry: 13, rz: -7, s: .99, sat: .992, w: .7, color: '#ffffff' }),
    ],
  },
  {
    name: 'Kelp Forest', depth: 400, draw: 'all', pick: 'one', copies: 30, prim: 'sphere', detail: 10, colorMode: 'hsv',
    base: '#2d6a2f', minSize: 0.1, maxObjects: 120000, seed: 21,
    copyMap: { tx: .35, ty: 0, tz: 0, rx: 0, ry: 137.5, rz: 0, s: 1 },
    maps: [
      M({ ty: .3, rx: 5, ry: 9, s: .993, hue: .5, bri: 1.003, w: 1 }),
      M({ ty: .3, rx: -5, ry: -9, s: .993, hue: .5, bri: 1.003, w: 1 }),
      M({ ty: .3, rz: 7, s: .993, hue: -.3, w: .5 }),
    ],
  },
  // ---------------- graph-directed
  {
    name: 'Tree with Leaves (graph)', mode: 'graph', depth: 10, prim: 'cylinder', colorMode: 'hsv', base: '#5e4126', detail: 12,
    primScale: .22, primAspect: 4.5,
    rules: [
      RULE('Branch', { draw: 'always', maxDepth: 7, fallback: 1 }, [
        branch(0, 0, 32, .7, .99, { target: 0, bri: 1.04, hue: 2, color: '#8a6a45' }),
        branch(0, 125, 30, .68, .99, { target: 0, bri: 1.04, hue: 2, color: '#8a6a45' }),
        branch(0, 245, 35, .66, .99, { target: 0, bri: 1.04, hue: 2, color: '#8a6a45' }),
      ]),
      RULE('Leaf', { draw: 'always', prim: 'sphere', colorOn: true, color: '#7ccf4a', shapeScale: 2.6, shapeStretch: .22 }, []),
    ],
  },
  {
    name: 'Fern Fronds (graph)', mode: 'graph', depth: 26, prim: 'box', colorMode: 'hsv', base: '#3b6b2a', maxObjects: 150000,
    rules: [
      RULE('Stem', { draw: 'always', shapeScale: .14, shapeStretch: 7, maxDepth: 22 }, [
        M({ ty: .92, rz: 3.5, ry: 11, s: .93, target: 0, bri: 1.01 }),
        M({ tx: -.06, ty: .45, rz: 62, ry: 0, s: .42, target: 1, hue: 6 }),
        M({ tx: .06, ty: .45, rz: -62, ry: 0, s: .42, target: 1, hue: 6 }),
      ]),
      RULE('Frond', { draw: 'always', shapeScale: .1, shapeStretch: 8, maxDepth: 12, fallback: -1 }, [
        M({ ty: .9, rz: -5, s: .88, target: 1, bri: 1.02 }),
        M({ tx: -.05, ty: .4, rz: 70, rx: 15, s: .32, target: 2 }),
        M({ tx: .05, ty: .4, rz: -70, rx: 15, s: .32, target: 2 }),
      ]),
      RULE('Leaflet', { draw: 'always', prim: 'sphere', shapeScale: .55, shapeStretch: 2.2, colorOn: true, color: '#8bd450' }, []),
    ],
  },
  {
    name: 'Menger ↔ Tetrix (graph)', mode: 'graph', depth: 4, prim: 'box', colorMode: 'hsv', base: '#e9a25f',
    rules: [
      RULE('Menger', { draw: 'leaf' }, menger({ target: 1, hue: 0, color: '#f0a35e' }).map((m, i) => Object.assign(m, { hue: (i % 5) * 9 - 18, bri: .97 + (i % 3) * .02 }))),
      RULE('Tetrix', { draw: 'leaf' }, TETRA4.map((v, i) => M({ tx: v[0] * .25, ty: v[1] * .25, tz: v[2] * .25, s: .5, target: 0, hue: 40 + i * 25, sat: 1.1, color: '#4fa8d6' }))),
    ],
  },
  {
    // Recursive box subdivision (the classic Structure Synth "greeble" technique): a Block randomly splits along
    // X, Y or Z into two child Blocks (50/50 or 30/70), stops, or leaves a void. Each final Cell gets a frame of
    // constant-thickness bars, glass panes, white panels, columns, boxes, nested cells and the odd rooftop box.
    name: 'Glass Megastructure (graph)', mode: 'graph', depth: 46, prim: 'box', colorMode: 'hsv', base: '#9a9a9a', maxObjects: 400000, seed: 4, plateAbs: 0.012,
    rules: [
      RULE('Start', { draw: 'never' }, [M({ sx: 3.2, sy: 1.1, sz: 1.7, target: 1 })]),
      RULE('Block', { pick: 'one', draw: 'never', maxDepth: 11, fallback: 8 }, [
        M({ s: 1, w: 1.2, target: 2 }), M({ s: 1, w: 1.2, target: 3 }),
        M({ s: 1, w: 0.8, target: 4 }), M({ s: 1, w: 0.8, target: 5 }),
        M({ s: 1, w: 1.0, target: 6 }), M({ s: 1, w: 1.0, target: 7 }),
        M({ s: 1, w: 0.3, target: 8 }),   // stop → cell
        M({ s: 1, w: 0.09, target: 13 }), // void
      ]),
      RULE('SplitX', { draw: 'never' }, [M({ tx: -.25, sx: .5, sy: 1, sz: 1, target: 1 }), M({ tx: .25, sx: .5, sy: 1, sz: 1, target: 1 })]),
      RULE('SplitX37', { draw: 'never' }, [M({ tx: -.35, sx: .3, sy: 1, sz: 1, target: 1 }), M({ tx: .15, sx: .7, sy: 1, sz: 1, target: 1 })]),
      RULE('SplitY', { draw: 'never' }, [M({ ty: -.25, sx: 1, sy: .5, sz: 1, target: 1 }), M({ ty: .25, sx: 1, sy: .5, sz: 1, target: 1 })]),
      RULE('SplitY37', { draw: 'never' }, [M({ ty: -.35, sx: 1, sy: .3, sz: 1, target: 1 }), M({ ty: .15, sx: 1, sy: .7, sz: 1, target: 1 })]),
      RULE('SplitZ', { draw: 'never' }, [M({ tz: -.25, sx: 1, sy: 1, sz: .5, target: 1 }), M({ tz: .25, sx: 1, sy: 1, sz: .5, target: 1 })]),
      RULE('SplitZ37', { draw: 'never' }, [M({ tz: -.35, sx: 1, sy: 1, sz: .3, target: 1 }), M({ tz: .15, sx: 1, sy: 1, sz: .7, target: 1 })]),
      RULE('Cell', { draw: 'never', maxDepth: 2 }, [
        ...cellBars(9, .8),                                                       // frame: 12 bars
        M({ ty: -.46, sx: .96, sy: 1, sz: .96, p: .45, target: 10 }),            // glass floor pane
        M({ rx: 90, tz: .46, sx: .96, sy: 1, sz: .96, p: .35, target: 10 }),     // glass wall (z)
        M({ rz: 90, tx: .46, sx: 1, sy: .96, sz: .96, p: .35, target: 10 }),     // glass wall (x)
        M({ ty: .1, sx: .7, sy: 1, sz: .7, p: .2, target: 10 }),                 // inner glass shelf
        M({ ty: .46, sx: .96, sy: 1, sz: .96, p: .25, target: 12 }),             // white roof panel
        M({ rx: 90, tz: -.46, sx: .8, sy: 1, sz: .6, p: .18, target: 12 }),      // white wall panel
        M({ ty: -.25, sx: .55, sy: .35, sz: .5, p: .22, target: 11 }),           // solid block
        M({ tx: .4, tz: .4, sx: .07, sy: .96, sz: .07, p: .3, target: 9 }),      // column (thin bar)
        M({ tx: -.2, ty: .2, tz: -.15, s: .45, p: .3, target: 8 }),              // nested cell
        M({ ty: .75, sx: .5, sy: .5, sz: .5, p: .04, target: 8 }),               // rooftop box
      ]),
      RULE('Bar', { draw: 'always', prim: 'box', colorOn: true, color: '#3a3e44', material: 'matte', thin: 'yz', thick: 0.016 }, []),
      RULE('Glass', { draw: 'always', prim: 'plate', colorOn: true, color: '#cfeef2', material: 'glass' }, []),
      RULE('Box', { draw: 'always', prim: 'box', colorOn: true, color: '#e2dfd8', material: 'matte' }, []),
      RULE('Panel', { draw: 'always', prim: 'plate', colorOn: true, color: '#ecebe6', material: 'matte' }, []),
      RULE('Void', { draw: 'never' }, []),
    ],
  },
  // ---------------- inversion (Möbius / Kleinian)
  {
    name: 'Kissing Pearls (inversion)', depth: 5, draw: 'all', prim: 'sphere', detail: 18, colorMode: 'map', base: '#f4f1ea', blend: .45,
    maps: AXES6.map((v, i) => INV(v[0] * OCT_D, v[1] * OCT_D, v[2] * OCT_D, OCT_R, { color: PAL[i] })),
  },
  {
    name: 'Tetra Pearls (inversion)', depth: 7, draw: 'all', prim: 'sphere', detail: 18, colorMode: 'hsv', base: '#ffd27a',
    maps: TETRA4.map((v, i) => { const k = TET_D / Math.sqrt(3); return INV(v[0] * k, v[1] * k, v[2] * k, TET_R, { hue: 22, sat: 1.05, bri: .97, color: PAL[i] }); }),
  },
  // ---------------- chaos
  {
    name: 'Fern (chaos)', mode: 'chaos', chaosN: 250000, chaosSize: .035, prim: 'box', colorMode: 'map', base: '#2f7d32', blend: .25,
    maps: [
      M({ sx: .0, sy: .16, sz: .05, w: .01, color: '#6b4a2b' }),
      M({ ty: 1.6, rz: -2.7, ry: 6, sx: .85, sy: .85, sz: .85, w: .85, color: '#8bd450' }),
      M({ ty: 1.6, rz: 49, ry: 40, sx: .305, sy: .341, sz: .32, w: .07, color: '#3fa34d' }),
      M({ ty: .44, rz: -60, ry: -40, sx: -.30, sy: .369, sz: .33, w: .07, color: '#2a6f3c' }),
    ],
  },
  {
    name: 'Swirl Nebula (flame)', mode: 'chaos', chaosRender: 'flame', chaosN: 300000, chaosSize: .018, prim: 'octa', colorMode: 'map', base: '#ffffff', blend: .2,
    maps: [
      M({ tx: .5, ty: .3, rz: 30, s: .55, color: '#ff6fc8', vari: 'swirl', vamt: .45 }),
      M({ tx: -.5, ty: .2, ry: 70, s: .6, color: '#3db6ff', vari: 'spherical', vamt: .25 }),
      M({ tz: .5, ty: -.4, rx: 50, s: .5, color: '#ffc23c', vari: 'bubble', vamt: .6 }),
      M({ ty: .6, rx: -20, rz: 90, s: .45, color: '#7fe0d6', vari: 'sinusoidal', vamt: .5 }),
    ],
  },
  {
    name: 'Kleinian Dust (flame)', mode: 'chaos', chaosRender: 'flame', chaosN: 300000, chaosSize: .01, prim: 'octa', colorMode: 'map', base: '#ffffff', blend: .3,
    maps: AXES6.map((v, i) => INV(v[0] * OCT_D, v[1] * OCT_D, v[2] * OCT_D, OCT_R * 1.04, { color: PAL[i] })),
  },
];

export function presetState(p) {
  const s = JSON.parse(JSON.stringify(STATE_DEFAULT));
  Object.assign(s, JSON.parse(JSON.stringify(p)));
  delete s.group;
  s.maps = (p.maps || []).map(m => Object.assign({}, MAP_DEFAULT, m));
  s.rules = (p.rules || []).map(r => Object.assign({}, RULE_DEFAULT, r, { maps: r.maps.map(m => Object.assign({}, MAP_DEFAULT, m)) }));
  return s;
}

export function randomMaps(rnd, count) {
  const n = count || 2 + Math.floor(rnd() * 4);
  const maps = [];
  const r = (a, b) => a + (b - a) * rnd();
  for (let i = 0; i < n; i++) {
    const s = r(.35, .68);
    const uni = rnd() < .65;
    maps.push(M({
      tx: r(-.7, .7), ty: r(-.7, .7), tz: r(-.7, .7),
      rx: rnd() < .5 ? 0 : Math.round(r(-90, 90)), ry: rnd() < .4 ? 0 : Math.round(r(-180, 180)), rz: rnd() < .5 ? 0 : Math.round(r(-90, 90)),
      sx: s, sy: uni ? s : s * r(.6, 1.3), sz: uni ? s : s * r(.6, 1.3),
      hue: Math.round(r(-30, 30)), sat: 1, bri: +r(.9, 1.05).toFixed(2),
      color: '#' + Math.floor(r(0, 0xffffff)).toString(16).padStart(6, '0'),
    }));
  }
  return maps;
}
