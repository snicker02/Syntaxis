// Syntaxis — brand-new structures for Surprise me. MIT © 2026 Brad Stefanov (snicker02)
// Picks a kind (symmetric trees, spirals, random-walk vines, isometric sculptures, hopper crystals, space groups or a
// reworked preset) and fills it with random but sensible settings. Everything comes back as an ordinary structure.
import { M, STATE_DEFAULT, PRESETS, presetState } from './presets.js';
import { ISO_DEFAULT, ISO_MOTIFS } from './iso.js';
import { HOP_DEFAULT } from './hopper.js';
import { SG_DEFAULT, SPACE_GROUPS } from './spacegroups.js';
import { GIZ_DEFAULT } from './gizmo.js';
import { mutate } from './mutate.js';

const clone = o => JSON.parse(JSON.stringify(o));
const PALETTES = [
  ['#2b1055', '#7597de', '#f7d9c4'], ['#ff512f', '#f09819', '#fff1c1'], ['#0f2027', '#2c7a7b', '#e0f7e9'], ['#42275a', '#c0577e', '#ffd1a9'],
  ['#1b2a49', '#3a7bd5', '#8ef6e4'], ['#5a3d24', '#c98b4b', '#f4e4c1'], ['#134e4a', '#5fbf77', '#f6f1a7'], ['#3d0c11', '#d80032', '#f9dec9'],
  ['#e8e4da', '#8d99ae', '#2b2d42'], ['#ffd166', '#ef476f', '#118ab2'], ['#e63946', '#f1faee', '#457b9d'], ['#f2c14e', '#f78154', '#4d9078'],
];

export function surprise(rnd) {
  const r = (a, b) => a + (b - a) * rnd(), int = (a, b) => Math.floor(r(a, b + 1)), any = a => a[Math.floor(rnd() * a.length)], yes = p => rnd() < p, sign = () => (yes(.5) ? 1 : -1);
  const pal = any(PALETTES), P = yes(.5) ? pal : pal.slice().reverse();
  const S = o => Object.assign(clone(STATE_DEFAULT), { name: 'Surprise', seed: int(1, 9999), base: P[0], end: P[2], blend: +r(.25, .5).toFixed(2), grad: { name: 'surprise', stops: P.map((c, i) => [i / 2, c]) } }, o);
  const solid = () => any(['box', 'rbox', 'box', 'octa', 'tetra', 'sphere', 'cylinder', 'cbox']);
  const kinds = {
    // the same map turned evenly about the upright axis, with or without one in the middle
    ring() {
      const n = int(3, 7), up = r(-.25, .35), s = r(.34, .52), d = r(.5, .75), tip = any([0, 0, 45, 90, r(-60, 60)]), spin = any([0, 0, 45, r(-90, 90)]), maps = [];
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2;
        maps.push(M({ tx: d * Math.sin(a), ty: up, tz: d * Math.cos(a), rx: tip, ry: i / n * 360 + spin, s, color: P[i % 3] }));
      }
      if (yes(.6)) maps.push(M({ ty: up + r(.3, .7), ry: r(0, 60), s: r(.4, .6), color: P[2] }));
      const all = yes(.5);
      return S({ maps, prim: solid(), draw: all ? 'all' : 'leaves', primScale: all ? +r(.4, .75).toFixed(2) : 1, depth: Math.max(2, Math.min(6, Math.floor(Math.log(30000) / Math.log(maps.length)))), colorMode: any(['index', 'depth', 'map']), detail: 12 });
    },
    // one long winding arm, copied around, sometimes with a side shoot
    spiral() {
      const s = +r(.965, .988).toFixed(3), t = sign(), maps = [M({ tx: r(0, .35), ty: r(.18, .42), rx: r(-3, 9), ry: t * r(5, 24), rz: r(-6, 9), s })];
      if (yes(.35)) maps.push(M({ ty: .3, rx: r(35, 70), ry: r(0, 180), s: r(.35, .5), p: .06 }));
      const n = int(1, 7);
      return S({ maps, prim: any(['box', 'rbox', 'sphere', 'octa', 'cylinder', 'cbox']), draw: 'all', depth: int(70, 160), primScale: +r(.6, 1).toFixed(2), primAspect: +any([1, 1, r(.3, .7), r(1.4, 2.4)]).toFixed(2),
        copies: n, copyMap: { tx: 0, ty: 0, tz: 0, rx: 0, ry: +(360 / n).toFixed(2), rz: 0, s: 1 }, maxObjects: 40000, colorMode: 'depth', detail: 14 });
    },
    // each copy wanders by its own dice
    vines() {
      const s = +r(.984, .992).toFixed(3), a = r(8, 16), z = r(4, 8), step = r(.24, .32), n = int(6, 26);
      return S({ pick: 'one', draw: 'all', depth: 320, minSize: .1, maxObjects: 60000, prim: any(['sphere', 'sphere', 'box', 'octa']), detail: 10, copies: n,
        copyMap: { tx: 0, ty: 0, tz: 0, rx: 0, ry: +any([360 / n, 137.5]).toFixed(2), rz: 0, s: 1 }, colorMode: 'depth',
        maps: [M({ tx: step, ty: r(.08, .2), ry: a, rz: z, s }), M({ tx: step, ty: r(.08, .2), ry: -a, rz: -z, s }), ...(yes(.4) ? [M({ tx: step, ty: .1, rx: r(5, 14), s, w: .4 })] : [])] });
    },
    iso() {
      const pattern = any(['rings', 'rings', 'tribar', 'walk', 'walk', 'hooks', 'fractal', 'hilbert', 'truss']);
      const iso = Object.assign({}, ISO_DEFAULT, { on: true, pattern, seed: int(1, 9999), size: int(5, 10), count: int(2, 6), offset: int(1, 4), nest: int(0, 2), flip: yes(.5), random: yes(.4) ? +r(.2, .6).toFixed(2) : 0,
        steps: int(8, 22), maxRun: int(2, 4), sym: any([3, 6]), hooks: int(5, 14), hookLen: int(2, 5), spread: int(3, 8), base: any(['hex', 'tribar', 'square']), motif: any(ISO_MOTIFS)[0], levels: int(1, 2), order: int(1, 3), grid: int(3, 5), keep: +r(.2, .45).toFixed(2),
        shape: any(['cube', 'octa', 'hex']), bar: +r(.25, .55).toFixed(2), profile: yes(.8) ? 'square' : 'round', colour: any(['axis', 'path', 'piece', 'depth']) });
      return S({ iso, giz: Object.assign({}, GIZ_DEFAULT, yes(.25) ? { on: true, style: any(['isomix', 'isostairs', 'meander']), barFit: true, size: .25, density: .7, height: .5, glow: 0 } : {}) });
    },
    hopper() {
      const ownColors = yes(.3);
      return S({ maxObjects: 60000, colorMode: 'depth', hop: Object.assign({}, HOP_DEFAULT, { on: true, as: 'grow', seed: int(1, 9999), levels: int(3, 4), profile: any(['bowl', 'bowl', 'ziggurat']), rings: int(4, 8), depth: +r(.35, .8).toFixed(2), twist: +any([0, r(1, 5)]).toFixed(1),
        childScale: +r(.38, .55).toFixed(2), corner: +r(.3, .8).toFixed(2), side: +r(.1, .6).toFixed(2), terrace: +r(.2, .6).toFixed(2), stack: +r(.1, .5).toFixed(2), filmBase: int(20, 260), filmLevel: int(15, 60), colour: ownColors ? 'level' : 'film' }) });
    },
    spacegroup() {
      const p = { name: 'Surprise', sg: Object.assign({}, SG_DEFAULT, { n: any(SPACE_GROUPS.slice(74)).n, seed: int(1, 9999), s: +r(.36, .5).toFixed(3), depth: int(2, 3) }), maxObjects: 40000, colorMode: 'index', prim: any(['sphere', 'octa', 'box', 'rbox']), detail: 10, primScale: +r(.7, 1.1).toFixed(2) };
      return Object.assign(presetState(p), { base: P[0], end: P[2], blend: .4, grad: { name: 'surprise', stops: P.map((c, i) => [i / 2, c]) }, seed: int(1, 9999) });
    },
    // a preset taken somewhere else: strongly changed, new dice, new colors
    rework() {
      const p = any(PRESETS.filter(q => !q.iso && !q.hop && !q.sg && !/^(Simple|Cantor)/.test(q.name)));
      const s = mutate(presetState(p), 1.3, rnd); s.name = 'Surprise'; s.seed = int(1, 9999);
      if (s.mode !== 'graph') { s.base = P[0]; s.end = P[2]; if (s.colorMode === 'map') s.maps.forEach((m, i) => { m.color = P[i % 3]; }); }
      return s;
    },
  };
  return kinds[any(['ring', 'ring', 'spiral', 'spiral', 'vines', 'iso', 'iso', 'hopper', 'spacegroup', 'rework', 'rework'])]();
}
