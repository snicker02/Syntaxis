// Syntaxis — mutations for the variations gallery. MIT © 2026 Brad Stefanov (snicker02)
import { M } from './presets.js';
import { PRIMS } from './meshes.js';
import { VARIATIONS, VAR_BY_ID } from './ifs.js';
import { affFromParams } from './math.js';
import { ISO_USES, ISO_MOTIFS, ISO_DEFAULT } from './iso.js';
import { HOP_DEFAULT } from './hopper.js';

const clone = o => JSON.parse(JSON.stringify(o));

// Identity "hop" maps (graph plumbing like Block → SplitX) are left alone so the structure's logic survives.
const isHop = m => m.kind !== 'invert' && !m.mat && !m.tx && !m.ty && !m.tz && !m.rx && !m.ry && !m.rz && m.sx === 1 && m.sy === 1 && m.sz === 1;

// strength: 0.5 subtle, 1 medium, 2 wild
export function mutate(st0, strength, rnd) {
  const st = clone(st0), k = strength;
  const g = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const chance = p => rnd() < p;
  // built in place of the maps: an isometric sculpture or a free-growing hopper crystal changes by its own settings
  if ((st.iso && st.iso.on) || (st.hop && st.hop.on)) {
    const iso = !!(st.iso && st.iso.on), o = iso ? (st.iso = Object.assign({}, ISO_DEFAULT, st.iso)) : (st.hop = Object.assign({}, HOP_DEFAULT, st.hop)), uses = iso ? ISO_USES[o.pattern] || [] : null;
    const R = iso ? { size: [2, 16, 1], count: [1, 9, 1], offset: [0, 12, 1], nest: [0, 4, 1], steps: [4, 60, 1], maxRun: [1, 6, 1], hooks: [2, 40, 1], hookLen: [2, 8, 1], spread: [1, 16, 1], levels: [1, 3, 1], order: [1, 3, 1], grid: [2, 7, 1], keep: [.08, .8, .01] }
      : { rings: [2, 12, 1], depth: [.1, 1, .01], twist: [0, 15, .1], childScale: [.25, .62, .01], corner: [0, 1, .01], side: [0, 1, .01], terrace: [0, 1, .01], stack: [0, 1, .01], filmBase: [0, 400, 1], filmLevel: [0, 120, 1] };
    let n = 0;
    for (const key in R) {
      if (uses && !uses.includes(key)) continue;
      if (!chance(0.3 + 0.25 * Math.min(1.5, k))) continue;
      const [lo, hi, step] = R[key], was = +o[key];
      let v = was + g() * (hi - lo) * 0.07 * k;
      if (step === 1 && Math.round(v) === was) v = was + (chance(.5) ? 1 : -1);
      o[key] = +(Math.min(hi, Math.max(lo, Math.round(v / step) * step))).toFixed(3); if (o[key] !== was) n++;
    }
    if (iso) {
      o.bar = +Math.min(.8, Math.max(.12, o.bar + g() * .06 * k)).toFixed(2);
      if (uses.includes('random')) { if (o.random > 0) o.random = +Math.min(1, Math.max(.05, o.random + g() * .12 * k)).toFixed(2); else if (chance(.35 * k)) o.random = +(.15 + .3 * rnd()).toFixed(2); }
      if (uses.includes('motif') && chance(.25 * k)) o.motif = ISO_MOTIFS[Math.floor(rnd() * ISO_MOTIFS.length)][0];
      if (uses.includes('flip') && chance(.2 * k)) o.flip = !o.flip;
    }
    if (!n || chance(.4 * k)) { o.seed = 1 + Math.floor(rnd() * 9999); if (iso && uses.includes('random') && !(o.random > 0)) o.random = .25; }
    if (chance(.4 * k)) { st.base = shiftHex(st.base, g() * 30 * k); st.end = shiftHex(st.end, g() * 30 * k); }
    st.name = (st0.name || 'Untitled').replace(/ \(variation\)$/, '') + ' (variation)';
    return st;
  }
  const lists = st.mode === 'graph' ? st.rules.map(r => r.maps) : [st.maps];
  // machines and cities (many rules handing over to each other): small upright nudges to a few parts, new dice and new
  // colors all round. Moving everything a little would only pull such a structure to pieces.
  if (st.mode === 'graph' && st.rules.length > 3) {
    const all = lists.flat().filter(m => !isHop(m) && m.kind !== 'invert' && !m.mat), n = Math.min(all.length, 2 + Math.round(all.length * .08 * k));
    for (let i = 0; i < n; i++) {
      const m = all[Math.floor(rnd() * all.length)], low = .3 * Math.min(1, k);
      if (chance(.6)) { const s = Math.exp(g() * .22 * k); if (chance(.5)) { m.sy = Math.min(1.02, m.sy * s); m.lock = false; } else if (Math.max(m.sx, m.sz) * s <= 1.02) { m.sx *= s; m.sz *= s; m.lock = false; } }
      if (chance(.5)) { m.tx += g() * .05 * low; m.tz += g() * .05 * low; }
      if (chance(.5)) m.ty += g() * .08 * low;
      if (chance(.3)) m.ry += chance(.5) ? 90 * (1 + Math.floor(rnd() * 3)) : g() * 12 * low;
      if (m.p < 1 && chance(.7)) m.p = Math.min(1, Math.max(.05, m.p + g() * .15 * k));
      ['tx', 'ty', 'tz', 'ry', 'sx', 'sy', 'sz', 'p'].forEach(key => { m[key] = +(+m[key]).toFixed(4); });
    }
    const turn = chance(.75) ? g() * 70 * k : 0;
    if (turn) { st.base = shiftHex(st.base, turn); for (const r of st.rules) { if (r.colorOn) r.color = shiftHex(r.color, turn); for (const m of r.maps) m.color = shiftHex(m.color, turn); } }
    st.seed = 1 + Math.floor(rnd() * 9999); if (st.giz) st.giz.seed = 1 + Math.floor(rnd() * 9999);
    st.name = (st0.name || 'Untitled').replace(/ \(variation\)$/, '') + ' (variation)';
    return st;
  }
  let touched = 0;
  for (const maps of lists) {
    for (const m of maps) {
      if (isHop(m)) continue;
      if (!chance(0.35 + 0.3 * Math.min(1, k))) continue;
      touched++;
      if (m.kind === 'invert') {
        m.tx += g() * 0.08 * k; m.ty += g() * 0.08 * k; m.tz += g() * 0.08 * k;
        m.ir = Math.max(0.05, m.ir * Math.exp(g() * 0.05 * k));
      } else {
        m.tx += g() * 0.06 * k; m.ty += g() * 0.06 * k; m.tz += g() * 0.06 * k;
        if (m.mat) { // own (sheared) matrix: turn and rescale it a little as a whole
          const Q = affFromParams(0, 0, 0, g() * 8 * k, g() * 8 * k, g() * 8 * k, 1, 1, 1), sc = Math.exp(g() * 0.05 * k), L = m.mat, o = [];
          for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o.push(+((Q[r] * L[3 * c] + Q[3 + r] * L[3 * c + 1] + Q[6 + r] * L[3 * c + 2]) * sc).toFixed(6));
          m.mat = o;
        } else {
        m.rx += g() * 8 * k; m.ry += g() * 8 * k; m.rz += g() * 8 * k;
        if (chance(0.06 * k)) { const a = ['rx', 'ry', 'rz'][Math.floor(rnd() * 3)]; m[a] = -m[a]; }
        if (m.lock !== false && chance(1 - 0.25 * k)) {
          const s = Math.exp(g() * 0.05 * k); m.sx *= s; m.sy *= s; m.sz *= s;
        } else { m.sx *= Math.exp(g() * 0.06 * k); m.sy *= Math.exp(g() * 0.06 * k); m.sz *= Math.exp(g() * 0.06 * k); m.lock = false; }
        // keep branching maps contractive so the structure doesn't explode
        for (const a of ['sx', 'sy', 'sz']) if (Math.abs(m[a]) > 1.02) m[a] = Math.sign(m[a]) * 1.02;
        }
        // flame-style variations: nudge an existing bend; medium/wild may add or swap one
        if (m.vamt > 0 && m.vari !== 'linear') m.vamt = +Math.min(1, Math.max(0, m.vamt + g() * 0.1 * k)).toFixed(3);
        if (k >= 1 && chance(0.08 * k)) { m.vari = VARIATIONS[1 + Math.floor(rnd() * (VARIATIONS.length - 1))]; delete m.vp; if (!(m.vamt > 0)) m.vamt = +(0.15 + 0.25 * rnd()).toFixed(3); }
        // and the variation's own parameters
        const V = m.vamt > 0 ? VAR_BY_ID[m.vari] : null;
        if (V && V.params.length && chance(0.35 * k)) {
          const pd = V.params[Math.floor(rnd() * V.params.length)], cur = m.vp && typeof m.vp[pd.k] === 'number' ? m.vp[pd.k] : pd.d;
          let v = Math.min(pd.max, Math.max(pd.min, cur + g() * (pd.max - pd.min) * 0.08 * k));
          v = pd.step >= 1 ? Math.round(v) : +v.toFixed(4);
          (m.vp || (m.vp = {}))[pd.k] = v;
        }
      }
      m.hue += g() * 6 * k;
      if (m.p < 1) m.p = Math.min(1, Math.max(0.02, m.p + g() * 0.08 * k));
      if (st.mode === 'chaos') m.w = Math.max(0.005, m.w * Math.exp(g() * 0.25 * k));
      ['tx', 'ty', 'tz', 'rx', 'ry', 'rz', 'sx', 'sy', 'sz', 'hue'].forEach(key => { m[key] = +(+m[key]).toFixed(4); });
    }
    // wild: sometimes add or drop a map
    if (k >= 1.5 && maps.length && !maps.every(isHop)) {
      if (chance(0.25) && maps.length > 2) maps.splice(Math.floor(rnd() * maps.length), 1);
      else if (chance(0.2)) {
        const src = maps[Math.floor(rnd() * maps.length)];
        const n = M(Object.assign(clone(src), { tx: src.tx + g() * 0.3, ty: src.ty + g() * 0.3, rz: src.rz + g() * 40 }));
        n.lock = src.lock; maps.push(n);
      }
    }
  }
  if (!touched) { // make sure something changes
    const all = lists.flat().filter(m => !isHop(m));
    if (all.length) { const m = all[Math.floor(rnd() * all.length)]; m.rz += 10 * k; m.tx += 0.05 * k; }
  }
  if (chance(0.3 * k)) st.seed = 1 + Math.floor(rnd() * 9999);
  if (st.mode === 'tree' && !st.prim.startsWith('shape') && chance(0.06 * k)) st.prim = PRIMS[Math.floor(rnd() * 9)].id;
  if (chance(0.25 * k)) st.base = shiftHex(st.base, g() * 25 * k);
  st.name = (st0.name || 'Untitled').replace(/ \(variation\)$/, '') + ' (variation)';
  return st;
}

function shiftHex(hex, dh) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, gg = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), d = mx - mn;
  let h = 0; if (d) { h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4; h *= 60; }
  h = ((h + dh) % 360 + 360) % 360;
  const s = mx ? d / mx : 0, v = mx, c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  const [R, G, B] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [R, G, B].map(t => Math.round((t + m) * 255).toString(16).padStart(2, '0')).join('');
}
