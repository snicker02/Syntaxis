// Syntaxis — building blocks: one-click map patterns. MIT © 2026 Brad Stefanov (snicker02)
// Recursion blocks add maps that call the current rule. Fill blocks (graph mode) add maps that call
// small terminal rules (Bar, Glass, Panel, Column, Solid), creating them on first use.
import { M, INV, RULE } from './presets.js';
import { affFromParams } from './math.js';

const PAL = ['#ff6b5a', '#ffc23c', '#4fd08b', '#3db6ff', '#9b7bff', '#ff6fc8', '#7fe0d6', '#e0e0e0'];
const AX = { x: 'tx', y: 'ty', z: 'tz' }, SC = { x: 'sx', y: 'sy', z: 'sz' };

function split(axis, a) { // two children along an axis, sizes a and 1-a
  const b = 1 - a;
  const m1 = { sx: 1, sy: 1, sz: 1, [AX[axis]]: -0.5 + a / 2, [SC[axis]]: a };
  const m2 = { sx: 1, sy: 1, sz: 1, [AX[axis]]: 0.5 - b / 2, [SC[axis]]: b };
  return [M(m1), M(m2)];
}
function hinge(rx, ry, rz, s) { // branch hinged at the top of the parent (unit length)
  const A = affFromParams(0, 0, 0, rx, ry, rz, s, s, s), h = 0.5;
  return M({ tx: A[3] * h, ty: h + A[4] * h, tz: A[5] * h, rx, ry, rz, s });
}

export const TERMINALS = {
  Bar: () => RULE('Bar', { draw: 'always', prim: 'box', colorOn: true, color: '#3a3e44', material: 'matte', thin: 'yz', thick: 0.016 }, []),
  Glass: () => RULE('Glass', { draw: 'always', prim: 'plate', colorOn: true, color: '#cfeef2', material: 'glass', thin: 'y', thick: 0.012 }, []),
  Panel: () => RULE('Panel', { draw: 'always', prim: 'plate', colorOn: true, color: '#ecebe6', material: 'matte', thin: 'y', thick: 0.012 }, []),
  Solid: () => RULE('Solid', { draw: 'always', prim: 'box', colorOn: true, color: '#e2dfd8', material: 'matte' }, []),
  Ball: () => RULE('Ball', { draw: 'always', prim: 'sphere', colorOn: true, color: '#d9e3ff', material: 'glossy' }, []),
};

// Each block: { id, group, label, graphOnly?, pickOne?, make(ctx) → [{ map, terminal? }] }
export const BLOCKS = [
  { id: 'splitx', group: 'Subdivide', label: 'Split X 50/50', make: () => split('x', .5) },
  { id: 'splity', group: 'Subdivide', label: 'Split Y 50/50', make: () => split('y', .5) },
  { id: 'splitz', group: 'Subdivide', label: 'Split Z 50/50', make: () => split('z', .5) },
  { id: 'splitx3', group: 'Subdivide', label: 'Split X 30/70', make: () => split('x', .3) },
  { id: 'splity3', group: 'Subdivide', label: 'Split Y 30/70', make: () => split('y', .3) },
  { id: 'splitz3', group: 'Subdivide', label: 'Split Z 30/70', make: () => split('z', .3) },
  { id: 'corners', group: 'Subdivide', label: '8 corners (Cantor)', make: () => { const o = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) o.push(M({ tx: x * .25, ty: y * .25, tz: z * .25, s: .5, color: PAL[o.length % 8] })); return o; } },
  { id: 'grid3', group: 'Subdivide', label: '3×3 grid (flat)', make: () => { const o = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) o.push(M({ tx: i / 3, tz: j / 3, sx: 1 / 3, sy: 1, sz: 1 / 3 })); return o; } },
  { id: 'menger', group: 'Fractals', label: 'Menger sponge (20)', make: () => { const o = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) { if ((x === 0) + (y === 0) + (z === 0) >= 2) continue; o.push(M({ tx: x / 3, ty: y / 3, tz: z / 3, s: 1 / 3, color: PAL[o.length % 8] })); } return o; } },
  { id: 'sierp', group: 'Fractals', label: 'Sierpinski tetra (4)', make: () => [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map((v, i) => M({ tx: v[0] * .25, ty: v[1] * .25, tz: v[2] * .25, s: .5, color: PAL[i] })) },
  { id: 'octa', group: 'Fractals', label: 'Octahedral (6)', make: () => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((v, i) => M({ tx: v[0] * .25, ty: v[1] * .25, tz: v[2] * .25, s: .5, color: PAL[i] })) },
  { id: 'pearls', group: 'Fractals', label: 'Kissing inversions (6)', make: () => { const D = 0.5 / (1 - Math.SQRT1_2), R = D * Math.SQRT1_2; return [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((v, i) => INV(v[0] * D, v[1] * D, v[2] * D, R, { color: PAL[i] })); } },
  { id: 'spiral', group: 'Growth', label: 'Spiral step', make: () => [M({ tx: .3, ty: .1, ry: 12, rz: 6, s: .99, hue: 1 })] },
  { id: 'helix', group: 'Growth', label: 'Helix step', make: () => [M({ tx: .42, ty: .2, ry: 12, s: .988, hue: 1.4 })] },
  { id: 'branch2', group: 'Growth', label: 'Branch pair (±30°)', make: () => [hinge(0, 0, 30, .7), hinge(0, 0, -30, .7)] },
  { id: 'branch3', group: 'Growth', label: 'Branch trio (3D)', make: () => [hinge(0, 0, 32, .7), hinge(0, 120, 30, .68), hinge(0, 240, 34, .66)] },
  { id: 'tentacle', group: 'Growth', label: 'Tentacle curls (picks one)', pickOne: true, make: () => [M({ tx: .3, ty: .1, ry: 12, rz: 6, s: .99, hue: 1, sat: .99 }), M({ tx: .3, ty: .1, ry: -12, rz: -6, s: .99, sat: .99 })] },
  { id: 'mirror', group: 'Growth', label: 'Mirror copy (X)', make: () => [M({ sx: -1, sy: 1, sz: 1 })] },
  { id: 'bars', group: 'Fill (graph)', label: 'Frame bars (12 edges)', graphOnly: true, make: () => { const o = []; for (const a of [-.5, .5]) for (const b of [-.5, .5]) { o.push({ map: M({ ty: a, tz: b, s: 1 }), terminal: 'Bar' }); o.push({ map: M({ tx: a, tz: b, rz: 90, s: 1 }), terminal: 'Bar' }); o.push({ map: M({ tx: a, ty: b, ry: 90, s: 1 }), terminal: 'Bar' }); } return o; } },
  { id: 'panes', group: 'Fill (graph)', label: 'Glass panes (floor + 2 walls)', graphOnly: true, make: () => [
    { map: M({ ty: -.46, sx: .96, sy: 1, sz: .96 }), terminal: 'Glass' },
    { map: M({ rx: 90, tz: .46, sx: .96, sy: 1, sz: .96, p: .6 }), terminal: 'Glass' },
    { map: M({ rz: 90, tx: .46, sx: 1, sy: .96, sz: .96, p: .6 }), terminal: 'Glass' }] },
  { id: 'roof', group: 'Fill (graph)', label: 'Roof panel', graphOnly: true, make: () => [{ map: M({ ty: .46, sx: .96, sy: 1, sz: .96 }), terminal: 'Panel' }] },
  { id: 'column', group: 'Fill (graph)', label: 'Corner column', graphOnly: true, make: () => [{ map: M({ tx: .4, tz: .4, rz: 90, sx: .96, sy: 1, sz: 1 }), terminal: 'Bar' }] },
  { id: 'solid', group: 'Fill (graph)', label: 'Solid block', graphOnly: true, make: () => [{ map: M({ ty: -.25, sx: .55, sy: .35, sz: .5 }), terminal: 'Solid' }] },
  { id: 'ball', group: 'Fill (graph)', label: 'Sphere in the middle', graphOnly: true, make: () => [{ map: M({ s: .5 }), terminal: 'Ball' }] },
];

// Apply a block to state `st` for rule index `ri` (graph) or the tree maps. Returns a summary string.
export function applyBlock(st, id, ri) {
  const B = BLOCKS.find(b => b.id === id);
  if (!B) return '';
  if (B.graphOnly && st.mode !== 'graph') return 'Fill blocks need Graph mode';
  const items = B.make().map(x => (x && x.map ? x : { map: x }));
  const maps = st.mode === 'graph' ? st.rules[ri].maps : st.maps;
  const made = [];
  for (const it of items) {
    let target = st.mode === 'graph' ? ri : 0;
    if (it.terminal) {
      let ti = st.rules.findIndex(r => r.name === it.terminal);
      if (ti < 0) { st.rules.push(TERMINALS[it.terminal]()); ti = st.rules.length - 1; made.push(it.terminal); }
      target = ti;
    }
    maps.push(Object.assign(it.map, { target }));
  }
  if (B.pickOne) { if (st.mode === 'graph') st.rules[ri].pick = 'one'; else st.pick = 'one'; }
  return `Added ${items.length} map${items.length > 1 ? 's' : ''}: ${B.label}${made.length ? ` (new rule${made.length > 1 ? 's' : ''} ${made.join(', ')})` : ''}`;
}
