// Syntaxis — presets. MIT © 2026 Brad Stefanov (snicker02)
import { GIZ_DEFAULT } from './gizmo.js';
import { affFromParams } from './math.js';
import { SG_DEFAULT, spaceGroupMaps } from './spacegroups.js';
import { hopStateParts } from './hopper.js';

export const MAP_DEFAULT = {
  on: true, kind: 'affine', tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, sx: .5, sy: .5, sz: .5, lock: true, ir: 1,
  w: 1, p: 1, hue: 0, sat: 1, bri: 1, cb: 0, setc: false, color: '#ffffff', prim: 'inherit', material: 'inherit', vari: 'linear', vamt: 0, target: 0, rndc: false,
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
  jitR: 0, jitS: 0, pick: 'all', copies: 1, copyMap: { tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, s: 1 }, place: { tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, s: 1 }, edge: 0.12, wire: 0.03, hopSteps: 6, hopHeight: 0.55, hopZig: false, hopTwist: 2.5, giz: Object.assign({}, GIZ_DEFAULT), chaosN: 200000, chaosSize: 0.02, chaosRender: 'prims',
  prim: 'box', primScale: 1, primAspect: 1, plateAbs: 0, detail: 16,
  colorMode: 'hsv', base: '#e8e4da', end: '#3a7bd5', blend: 0.35, hueLong: false, grad: null, pool: 'randomhue',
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
    // One map, no shrinking: turn 30° and step sideways 12 times → a closed ring.
    name: 'Simple Ring', group: 'start', depth: 11, draw: 'all', prim: 'box', primScale: .6, colorMode: 'hsv', base: '#5fb3e8',
    maps: [M({ tx: 1, ry: 30, s: 1, hue: 30 })],
  },
  {
    // One map: step, turn and shrink a little → a flat spiral curling inward.
    name: 'Simple Spiral', group: 'start', depth: 40, draw: 'all', prim: 'sphere', colorMode: 'hsv', base: '#e85f8a',
    maps: [M({ tx: 1.1, ry: 25, s: .93, hue: 8 })],
  },
  {
    // Two maps that shrink only along X, left and right, leaves only → the Cantor set as a barcode (gaps inside gaps).
    name: 'Simple Slices', group: 'start', depth: 4, prim: 'box', colorMode: 'map', base: '#ffffff', blend: .3,
    maps: [M({ tx: -.33, sx: .33, sy: 1, sz: 1, color: '#f2c14e' }), M({ tx: .33, sx: .33, sy: 1, sz: 1, color: '#4ecdc4' })],
  },
  {
    // Two maps, each tilted and smaller, drawn at every level → a branching tree.
    name: 'Simple Branch', group: 'start', depth: 8, draw: 'all', prim: 'box', primScale: .3, primAspect: 3.2, colorMode: 'depth', base: '#6b4a2b', end: '#9be15d',
    maps: [M({ tx: -.3, ty: .95, rz: 28, s: .7 }), M({ tx: .3, ty: .95, rz: -28, s: .7 })],
  },
  {
    // Three maps at the corners of a triangle, half size → the Sierpinski triangle.
    name: 'Simple Triangle', group: 'start', depth: 5, prim: 'box', colorMode: 'map', base: '#ffffff', blend: .3,
    maps: [M({ tx: -.25, tz: .2165, s: .5, color: '#ff6b6b' }), M({ tx: .25, tz: .2165, s: .5, color: '#ffd93d' }), M({ tz: -.2165, s: .5, color: '#6bcbff' })],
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
    name: 'Folded Sponge (spherefold)', depth: 3, prim: 'box', colorMode: 'map', base: '#f2eee6', blend: .18,
    maps: menger().map(m => Object.assign(m, { vari: 'spherefold', vamt: .6, vp: { minr: .3, fixedr: .7 } })),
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
    // A greeble city in the spirit of box-fold (Amazing Box / KIFS) fractal cities: each tile has a central tower and
    // 8 neighbour cells, each a smaller city, a raised terrace, a comb of fingers, a pipe field or a plaza.
    name: 'Techno City (graph)', mode: 'graph', depth: 40, prim: 'box', colorMode: 'hsv', base: '#b3a4ee', maxObjects: 300000, seed: 11,
    rules: (() => {
      const C = { Start: 0, City: 1, Cell: 2, Terrace: 3, Tower: 4, Comb: 5, Pipes: 6, Plaza: 7, Kiosk: 8, Slab: 9, Solid: 10, Glass: 11, Metal: 12, Bar: 13, Ward: 14 };
      // outskirts: 8 wards around the central tile, a step lower, each a 3×3 field of cells
      const wards = [], wardCells = [];
      for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
        if (x || z) wards.push(M({ tx: x, ty: -.05, tz: z, s: 1, hue: (x - z) * 30, target: C.Ward }));
        wardCells.push(M({ tx: x / 3, ty: .03, tz: z / 3, s: .31, hue: (x * 2 + z) * 14, target: C.Cell }));
      }
      const cells = [];
      for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || z) cells.push(M({ tx: x / 3, ty: .03, tz: z / 3, s: .31, hue: (x * 2 + z) * 14, target: C.Cell }));
      const rings = [];
      for (const y of [1.2, 2.4, 3.6, 4.8]) for (const k of [-.5, .5]) {
        rings.push(M({ ty: y, tz: k, sx: 1.06, sy: .05, sz: .05, target: C.Bar }));
        rings.push(M({ ty: y, tx: k, sx: .05, sy: .05, sz: 1.06, target: C.Bar }));
      }
      const corner = [];
      for (const x of [-.5, .5]) for (const z of [-.5, .5]) {
        corner.push(M({ tx: x, ty: 2.7, tz: z, sx: .06, sy: 5.4, sz: .06, target: C.Bar }));                  // corner pipes
        corner.push(M({ tx: x * 1.55, ty: .35, tz: z * 1.55, sx: .38, sy: .7, sz: .38, p: .75, target: C.Solid })); // annexes
        corner.push(M({ tx: x * 1.55, ty: 1.1, tz: z * 1.55, sx: .05, sy: .9, sz: .05, p: .6, target: C.Bar }));     // annex stacks
      }
      for (const [x, z] of [[-.5, 0], [.5, 0], [0, -.5], [0, .5]]) corner.push(M({ tx: x * .9, ty: 2.4, tz: z * .9, sx: .045, sy: 4.8, sz: .045, target: C.Bar }));
      const fingers = [];
      for (let i = 0; i < 6; i++) fingers.push(M({ tx: -.4 + i * .16, ty: .08, tz: .03, sx: .07, sy: .1, sz: .82, target: C.Metal }));
      return [
        RULE('Start', { draw: 'never' }, [M({ s: 1, target: C.City }), ...wards]),
        RULE('City', { draw: 'never', maxDepth: 4, fallback: C.Kiosk }, [
          M({ ty: .015, sx: .98, sy: .03, sz: .98, target: C.Slab }),
          M({ ty: .06, sx: .32, sy: .06, sz: .32, target: C.Slab }),          // stepped podium
          M({ ty: .1, sx: .26, sy: .04, sz: .26, target: C.Slab }),
          M({ ty: .12, s: .2, target: C.Tower }),
          ...cells,
        ]),
        RULE('Cell', { draw: 'never', pick: 'one' }, [
          M({ s: 1, w: 3, target: C.City }), M({ s: 1, w: 1.6, target: C.Terrace }),
          M({ s: 1, w: .7, target: C.Comb }), M({ ry: 90, s: 1, w: .7, target: C.Comb }),
          M({ s: 1, w: .45, target: C.Pipes }), M({ ry: 90, s: 1, w: .45, target: C.Pipes }), M({ s: 1, w: .5, target: C.Plaza }),
        ]),
        RULE('Terrace', { draw: 'never' }, [
          M({ ty: .06, sx: .94, sy: .12, sz: .94, target: C.Slab }),
          M({ ty: .12, s: .92, target: C.City }),
        ]),
        RULE('Tower', { draw: 'never' }, [
          M({ ty: .3, sx: 1.7, sy: .6, sz: 1.7, target: C.Glass }),           // glass podium
          M({ ty: 2.6, sx: .72, sy: 5.2, sz: .72, target: C.Glass }),         // glass shaft
          M({ ty: 2.6, sx: .34, sy: 5.3, sz: .34, target: C.Solid }),         // copper core
          ...corner, ...rings,
          M({ ty: 5.3, sx: .9, sy: .1, sz: .9, target: C.Metal }),            // cap
          M({ ty: 6.0, sx: .07, sy: 1.4, sz: .07, p: .7, target: C.Bar }),    // antenna
        ]),
        RULE('Comb', { draw: 'never' }, [
          M({ ty: .02, sx: .92, sy: .04, sz: .92, target: C.Slab }),
          ...fingers,
          M({ ty: .14, tz: -.42, sx: .96, sy: .06, sz: .06, target: C.Bar }),
          M({ tx: .3, ty: .04, tz: -.3, s: .16, p: .35, target: C.Tower }),
        ]),
        RULE('Pipes', { draw: 'never' }, [
          M({ ty: .02, sx: .92, sy: .04, sz: .92, target: C.Slab }),
          ...[-.3, 0, .3].map(z => M({ ty: .09, tz: z, sx: .94, sy: .04, sz: .04, target: C.Bar })),
          ...[-.3, 0, .3].map(x => M({ ty: .16, tx: x, sx: .04, sy: .04, sz: .94, target: C.Bar })),
          ...[-.42, .42].flatMap(x => [-.42, .42].map(z => M({ tx: x, ty: .14, tz: z, sx: .05, sy: .24, sz: .05, target: C.Bar }))),
          M({ ty: .16, sx: .22, sy: .28, sz: .22, p: .5, target: C.Glass }),
        ]),
        RULE('Plaza', { draw: 'never' }, [
          M({ ty: .015, sx: .9, sy: .03, sz: .9, target: C.Slab }),
          ...[-.25, .25].flatMap(x => [-.25, .25].map(z => M({ tx: x, ty: .03, tz: z, s: .3, p: .6, target: C.Kiosk }))),
        ]),
        RULE('Kiosk', { draw: 'never' }, [
          M({ ty: .12, sx: .5, sy: .24, sz: .5, target: C.Solid }),
          M({ ty: .3, sx: .3, sy: .14, sz: .3, target: C.Glass }),
        ]),
        RULE('Slab', { draw: 'always', prim: 'box', colorOn: true, color: '#3a3d4c', material: 'glossy' }, []),
        RULE('Solid', { draw: 'always', prim: 'box', colorOn: true, color: '#c4825e', material: 'metal' }, []),
        RULE('Glass', { draw: 'always', prim: 'box', material: 'glass' }, []),
        RULE('Metal', { draw: 'always', prim: 'box', material: 'metal' }, []),
        RULE('Bar', { draw: 'always', prim: 'box', material: 'metal' }, []),
        RULE('Ward', { draw: 'never' }, [M({ ty: .015, sx: .98, sy: .03, sz: .98, target: C.Slab }), ...wardCells]),
      ];
    })(),
  },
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

// Neon City: Techno City with glowing bars (magenta) and panels (cyan) — emissive in the path tracer, bloom in the preview
{
  const i = PRESETS.findIndex(p => p.name.startsWith('Techno City'));
  if (i >= 0) {
    const n = JSON.parse(JSON.stringify(PRESETS[i]));
    n.name = 'Neon City (graph)'; n.base = '#2a2440';
    for (const r of n.rules) {
      if (r.name === 'Bar') Object.assign(r, { material: 'glow', colorOn: true, color: '#ff4fd8' });
      if (r.name === 'Metal') Object.assign(r, { material: 'glow', colorOn: true, color: '#3ad8ff' });
      if (r.name === 'Slab') Object.assign(r, { color: '#1a1b22' });
    }
    PRESETS.splice(i + 1, 0, n);
  }
}
// Greeble City: Techno City with the detail pass — panels, pipes, wiring and chip cells on every block, a few glowing lights
{
  const i = PRESETS.findIndex(p => p.name.startsWith('Neon City'));
  if (i >= 0) {
    const n = JSON.parse(JSON.stringify(PRESETS[i - 1]));
    n.name = 'Greeble City (graph)';
    n.giz = Object.assign({}, GIZ_DEFAULT, { on: true, style: 'mixed', density: 0.7, size: 0.3, height: 0.6, glow: 0.12, glowColor: '#ffb347', budget: 200000, seed: 3 });
    PRESETS.splice(i + 1, 0, n);
  }
}

// Machine block: a cluster of modules (one depth: the core box and five offset boxes) under the machinery greebles —
// portholes, robot arms, cables, balconies, fans, tanks and signboards, some parts in accent paints
PRESETS.push({
  name: 'Machine block', group: 'start', depth: 1, draw: 'all', prim: 'box', colorMode: 'hsv', base: '#bdb5a5',
  maps: [
    M({ tx: .78, ty: .1, tz: .05, sx: .5, sy: .72, sz: .8, bri: .92 }),
    M({ tx: -.72, ty: .2, tz: -.1, sx: .44, sy: .56, sz: .66, bri: 1.05 }),
    M({ ty: -.72, sx: .9, sy: .46, sz: .9, bri: .95 }),
    M({ tx: -.1, ty: .7, sx: .62, sy: .4, sz: .58, bri: 1.02 }),
    M({ tx: .16, ty: -.1, tz: .7, sx: .56, sy: .5, sz: .42, bri: .9 }),
  ],
  giz: Object.assign({}, GIZ_DEFAULT, { on: true, style: 'machine', density: 0.85, size: 0.45, height: 0.7, glow: 0.06, glowColor: '#ffb347', accent: 0.22, budget: 250000, seed: 5 }),
});

// Space groups: maps generated from a crystallographic group (engine/spacegroups.js) when the preset loads.
const SGP = (name, sg, o) => Object.assign({ name, group: 'sg', sg, colorMode: 'index', blend: .35, maps: [] }, o);
PRESETS.push(
  SGP('Rock salt · Fm3̄m', { n: 225, seeds: 1, seed: 4, s: .42, depth: 2 }, { prim: 'box', base: '#e9e3d6', end: '#3a7bd5' }),
  SGP('Quartz · P3₂21', { n: 154, seeds: 2, seed: 2, s: .5, depth: 4 }, { prim: 'octa', base: '#f2e9ff', end: '#8a5cd6' }),
  SGP('Rutile · P4₂/mnm', { n: 136, seeds: 2, seed: 7, s: .45, depth: 3 }, { prim: 'box', base: '#ffd08a', end: '#b5482a' }),
  SGP('Pyrite · Pa3̄', { n: 205, seeds: 1, seed: 3, s: .45, depth: 3 }, { prim: 'box', base: '#f3d36b', end: '#6b5a2a' }),
  SGP('Graphite · P6₃/mmc', { n: 194, seeds: 1, seed: 5, s: .45, depth: 3 }, { prim: 'sphere', base: '#9fb4c8', end: '#1d2733' }),
  SGP('P2₁2₁2₁ · screw axes (attractor)', { n: 19, seeds: 2, seed: 1, s: .42, as: 'chaos' }, { chaosN: 250000, chaosSize: .008, prim: 'box', base: '#ffffff', end: '#3db6ff' }),
  SGP('I4₁/a · glide planes (flame)', { n: 88, seeds: 1, seed: 1, s: .35, as: 'chaos' }, { chaosRender: 'flame', chaosN: 300000, chaosSize: .01, prim: 'octa', base: '#ff6fc8', end: '#3db6ff' }),
);

// Hopper crystals: a fractal bismuth hopper crystal (engine/hopper.js, from Hopperforge) instead of maps.
const HOPP = (name, hop, o) => Object.assign({ name, group: 'hop', hop: Object.assign({ on: true, as: 'grow' }, hop), prim: 'box', maps: [], maxObjects: 200000 }, o);
const HOPM = (name, hop, o) => Object.assign({ name, group: 'hop', hop: Object.assign({ as: 'maps' }, hop), maps: [], maxObjects: 200000 }, o);
PRESETS.push(
  HOPM('Hopper maps', { levels: 5 }),
  HOPM('Hopper maps · twisted ziggurat', { levels: 5, profile: 'ziggurat', twist: 6, stack: 0.6, corner: 0.4, side: 0.25, filmBase: 140, filmLevel: 22 }),
  HOPM('Hopper maps · swirled', { levels: 5, corner: 0.7, side: 0.3 }, { hopVar: { vari: 'swirl', vamt: 0.25 } }),
  HOPP('Bismuth hopper (free growth)', { seed: 7, levels: 4 }),
  HOPP('Ziggurat towers (free growth)', { seed: 21, levels: 4, profile: 'ziggurat', stack: 0.65, corner: 0.35, side: 0.2, terrace: 0.3, filmBase: 140, filmLevel: 22 }),
  HOPP('Vicsek bloom (free growth)', { seed: 3, levels: 5, corner: 1, side: 0, terrace: 0, stack: 0, childScale: 0.42, scaleJitter: 0, aspectJitter: 0, ringJitter: 0, twist: 0, filmBase: 40, filmLevel: 40, filmJitter: 0 }),
  HOPP('Skeletal hopper (free growth)', { seed: 12, levels: 4, rings: 9, shell: 0.3, terrace: 0.7, twist: 4, filmBase: 160, filmLevel: 30 }),
);

// Isometric sculptures (engine/iso.js): square bars along the cube axes, instead of maps.
const ISOP = (name, iso, o) => Object.assign({ name, group: 'iso', iso: Object.assign({ on: true }, iso), prim: 'box', maps: [], base: '#c9ccd2' }, o);
PRESETS.push(
  ISOP('Interlocked hexagons', { pattern: 'rings', size: 6, count: 3, offset: 2, bar: 0.5 }),
  ISOP('Six hexagons', { pattern: 'rings', size: 5, count: 6, offset: 2, bar: 0.45 }),
  ISOP('Lattice snowflake', { pattern: 'walk', seed: 11, steps: 10, maxRun: 4, sym: 6, bar: 0.5 }),
  ISOP('Lattice knot', { pattern: 'walk', seed: 27, steps: 18, maxRun: 2, sym: 3, bar: 0.35 }),
  ISOP('Stepped hexagon', { pattern: 'fractal', base: 'hex', motif: 'FUFDF', levels: 2, sym: 1, bar: 0.4 }),
  ISOP('Corkscrew loop', { pattern: 'fractal', base: 'hex', motif: 'FUFLFDFRF', levels: 2, sym: 1, bar: 0.35 }),
  ISOP('Impossible triangle', { pattern: 'tribar', size: 8, count: 1, bar: 0.6 }),
  ISOP('Nested impossible triangles', { pattern: 'tribar', size: 10, count: 1, nest: 3, bar: 0.42 }),
  ISOP('Triangles & hexagons', { pattern: 'rings', size: 7, count: 3, offset: 2, nest: 1, bar: 0.5 }),
  ISOP('Welded hooks', { pattern: 'hooks', seed: 5, hooks: 6, hookLen: 3, maxRun: 3, spread: 4, sym: 6, bar: 0.5, profile: 'flat', depth: 1.6 }),
  ISOP('Hilbert cube', { pattern: 'hilbert', order: 3, bar: 0.45 }),
  ISOP('Space frame', { pattern: 'truss', seed: 9, grid: 5, keep: 0.3, shape: 'octa', sym: 6, bar: 0.25, profile: 'round' }),
  // isometric greebles (Shape → Detail, sized from the bar width)
  ISOP('Greebled impossible triangle', { pattern: 'tribar', size: 8, count: 1, bar: 0.5 }, { giz: Object.assign({}, GIZ_DEFAULT, { on: true, style: 'isomix', barFit: true, size: 0.25, density: 0.7, height: 0.6, glow: 0.08, seed: 4 }) }),
  ISOP('Ziggurat rings', { pattern: 'rings', size: 6, count: 3, offset: 2, bar: 0.55 }, { giz: Object.assign({}, GIZ_DEFAULT, { on: true, style: 'isoblocks', barFit: true, size: 0.25, density: 0.8, height: 0.7, glow: 0.05, seed: 7 }) }),
  ISOP('Stair hexagons', { pattern: 'rings', size: 7, count: 3, offset: 2, nest: 1, bar: 0.5 }, { giz: Object.assign({}, GIZ_DEFAULT, { on: true, style: 'isostairs', barFit: true, size: 0.25, density: 0.6, height: 0.6, glow: 0, seed: 2 }) }),
  ISOP('Meander triangles', { pattern: 'tribar', size: 10, count: 1, nest: 2, bar: 0.5 }, { giz: Object.assign({}, GIZ_DEFAULT, { on: true, style: 'meander', barFit: true, size: 0.25, density: 1, height: 0.5, glow: 0, seed: 1 }) }),
);

export function presetState(p) {
  const s = JSON.parse(JSON.stringify(STATE_DEFAULT));
  Object.assign(s, JSON.parse(JSON.stringify(p)));
  delete s.group;
  s.maps = (p.maps || []).map(m => Object.assign({}, MAP_DEFAULT, m));
  s.rules = (p.rules || []).map(r => Object.assign({}, RULE_DEFAULT, r, { maps: r.maps.map(m => Object.assign({}, MAP_DEFAULT, m)) }));
  if (p.sg) Object.assign(s, sgStateParts(Object.assign({}, SG_DEFAULT, p.sg, { on: true }), s.maxObjects).parts);
  if (p.hop && p.hop.as === 'maps') Object.assign(s, hopStateParts(p.hop, MAP_DEFAULT));
  if (p.hopVar) { s.maps.forEach(m => Object.assign(m, p.hopVar)); delete s.hopVar; }
  return s;
}

// The state fields a space group sets: its maps, tree or chaos mode and (tree) the depth that fits Max objects.
export function sgStateParts(sg, maxObjects) {
  const r = spaceGroupMaps(sg, maxObjects);
  const parts = { sg, maps: r.maps.map(m => Object.assign({}, MAP_DEFAULT, m)), rules: [], mode: sg.as === 'chaos' ? 'chaos' : 'tree', pick: 'all', draw: 'leaves' };
  if (parts.mode === 'tree') parts.depth = r.depth;
  return { parts, info: r };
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
