// Syntaxis — Campfire's flame engine (the campfire/ git submodule, snicker02/Campfire), loaded on demand.
//  · cf:<name> variations: any of Campfire's 1000+ JWildfire variations on a map, evaluated by Campfire's own
//    transform step (identity affine + that one variation at amount 1, Z preserved), then blended by Var. amount
//    exactly like Syntaxis's own warps: p = q + (V(q) − q)·amount.
//  · flames: a JWildfire / Campfire .flame becomes chaos-mode maps, and the chaos game is Campfire's FlameIterator
//    itself (every variation, final transforms, xaos, post symmetries, layers). Each map's full 3D affine replaces
//    its transform's affine, so moving, rotating, shearing a map in 3D is exact.
// World ↔ flame space: F = diag(1, −1, −1) (the flame's y points down the screen; a half turn about X keeps
// handedness), so a flame looks in Syntaxis's front view as Campfire draws it.
// MIT © 2026 Brad Stefanov (snicker02)

import { CF_SMOOTH, CF_NOT_SMOOTH } from './cf-smooth.js';

export const CF_PREFIX = 'cf:';
let CF = null, loading = null;
export const cfReady = () => !!CF;
export const isCf = id => typeof id === 'string' && id.startsWith(CF_PREFIX);
export const cfName = id => id.slice(CF_PREFIX.length);

export function loadCampfire() {
  if (CF) return Promise.resolve(CF);
  if (!loading) loading = Promise.all([
    import('../campfire/engine/iterator.js'), import('../campfire/engine/flamexml.js'), import('../campfire/engine/flame.js'),
    import('../campfire/engine/variations/registry.js'), import('../campfire/engine/variations/varbase.js'), import('../campfire/engine/variations/images.js'),
  ]).then(([it, fx, fl, reg, vb, img]) => (CF = { it, fx, fl, reg, vb, img })).catch(e => { loading = null; throw e; });
  return loading;
}

// does this state need Campfire?
export function usesCampfire(st) {
  if (st.flame && st.flame.xml) return true;
  const maps = [...(st.maps || []), ...(st.rules || []).flatMap(r => r.maps || [])];
  return maps.some(m => m && isCf(m.vari));
}

// ---------------------------------------------------------------- variations
let infos = null;
// [{ id, name, label, params: [{ k, label, d, kind }], note }] — every Campfire variation, for the picker
export function cfMenuItems() {
  if (!CF) return [];
  if (!infos) {
    infos = CF.reg.variationNames().map(n => {
      let ps = [];
      try { const i = CF.reg.variationInfo(n); ps = i ? i.params.map(p => ({ k: p.name, label: p.name, d: p.value, kind: p.kind })) : []; } catch (e) { ps = []; }
      return { id: CF_PREFIX + n, name: n, label: n + ' (Campfire)', params: ps, note: 'JWildfire variation, Campfire engine' };
    });
  }
  return infos;
}
// Tree / Graph mode place copies with the variation's local linearisation, so they take only the variations that
// tools/cf-classify.mjs found deterministic, finite and smooth (engine/cf-smooth.js, default parameters). Changed
// parameters are checked again here (same call twice, two seeds, finite), once per parameter set.
export const cfTreeReason = id => (CF_SMOOTH.has(cfName(id)) ? '' : CF_NOT_SMOOTH[cfName(id)] || 'not tested');
const treeOk = new Map();
export function cfTreeOk(id, vp) {
  if (!CF_SMOOTH.has(cfName(id))) return false;
  const keys = vp ? Object.keys(vp).filter(k => typeof vp[k] === 'number') : [];
  if (!keys.length) return true;
  const key = id + JSON.stringify(vp);
  if (treeOk.has(key)) return treeOk.get(key);
  let ok = !!CF;
  if (ok) {
    const a = cfCompile(id, vp, 1), b = cfCompile(id, vp, 777);
    ok = !!(a && b);
    const o1 = [0, 0, 0], o2 = [0, 0, 0], o3 = [0, 0, 0];
    for (let i = 0; ok && i < 12; i++) {
      const x = Math.sin(i * 1.7) * 1.2, y = Math.cos(i * 2.3) * 1.1, z = Math.sin(i * 0.9 + 1) * 0.8;
      a.f(x, y, z, [], o1); a.f(x, y, z, [], o2); b.f(x, y, z, [], o3);
      ok = o1.every((v, k) => isFinite(v) && v === o2[k] && v === o3[k]);
    }
  }
  if (treeOk.size > 200) treeOk.clear();
  treeOk.set(key, ok);
  return ok;
}
export const cfTreeCount = () => CF_SMOOTH.size;

export function cfParams(id) {
  if (!CF) return [];
  const it = cfMenuItems().find(v => v.id === id);
  return it ? it.params : [];
}

function makeCtx(rnd) {
  return {
    random: n => (n === undefined ? rnd() : Math.trunc(rnd() * n)),
    isPreserveZCoordinate: () => true, // 2D variations carry z (Syntaxis is 3D)
    isPreview: () => false, getFrame: () => 1, getThreadId: () => 0,
    getRandGen: () => ({ random: n => (n === undefined ? rnd() : Math.trunc(rnd() * n)) }),
    getFlameRenderer: () => ({ getFlame: () => ({ getWhiteLevel: () => 200, setAntialiasAmount: () => {} }) }),
  };
}
const xorRand = seed => { let s = (seed >>> 0) || 0x9e3779b9; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };

// { f(x, y, z, p, out), p: [], id } like compileVar's, or null (not loaded / unknown / failed to init).
// vp: the map's changed parameters by name (the rest stay at the variation's defaults)
export function cfCompile(id, vp, seed = 1) {
  if (!CF) return null;
  const name = cfName(id);
  if (!CF.reg.hasVariation(name)) return null;
  const { newXForm, newVariation, newLayer } = CF.fl;
  const params = {};
  for (const [k, v] of Object.entries(vp || {})) if (typeof v === 'number' && isFinite(v)) params[k] = v;
  // a pre_ / post_ variation works on the point the normal variations made: linear3D gives it the point itself
  let pri = 0; try { const inf = CF.reg.variationInfo(name); pri = inf ? inf.priority : 0; } catch (e) { pri = 0; }
  const vars = [newVariation(name, 1, params)];
  if (pri !== 0) vars.push(newVariation('linear3D', 1));
  const model = newXForm({ variations: vars, colorType: 'NONE' });
  const L = newLayer(); L.xforms = [model];
  const layerProxy = { getXForms: () => L.xforms, getFinalXForms: () => L.finalXForms, getPalette: () => L.palette, getWeight: () => 1 };
  const warnings = new Set(), ctx = makeCtx(xorRand(seed));
  let xf;
  try { xf = CF.it._compileXForm(model, false, ctx, layerProxy, warnings); } catch (e) { return null; }
  if (!xf.pre.length && !xf.norm.length && !xf.postv.length) return null;
  const src = new CF.vb.XYZPoint(), dst = new CF.vb.XYZPoint(), pal = new Float64Array(768), T = CF.it.newTemps();
  const tp = CF.it._transformPoint;
  return {
    id, p: [],
    f(x, y, z, _p, out) {
      src.clear(); src.x = x; src.y = y; src.z = z;
      tp(xf, ctx, src, dst, pal, T);
      out[0] = dst.x; out[1] = dst.y; out[2] = dst.z;
      return out;
    },
  };
}

// ---------------------------------------------------------------- flames
// world (Syntaxis) <-> flame: F = diag(1, -1, -1); a 12-float column-major affine A (A[0..8] linear, A[9..11] t)
const conjF = A => [A[0], -A[1], -A[2], -A[3], A[4], A[5], -A[6], A[7], A[8], A[9], -A[10], -A[11]];
// JWildfire's 3D affine as transformPoint applies it: XY, then YZ, then ZX, then the translations
function xformAffine(x) {
  const I = [1, 0, 0, 1, 0, 0], c = x.coefs || I, yz = x.yz || I, zx = x.zx || I;
  const XY = [c[0], c[1], 0, c[2], c[3], 0, 0, 0, 1];
  const YZ = [1, 0, 0, 0, yz[0], yz[1], 0, yz[2], yz[3]];
  const ZX = [zx[0], 0, zx[1], 0, 1, 0, zx[2], 0, zx[3]];
  const mul = (A, B) => { const o = new Array(9); for (let col = 0; col < 3; col++) for (let r = 0; r < 3; r++) o[col * 3 + r] = A[r] * B[col * 3] + A[3 + r] * B[col * 3 + 1] + A[6 + r] * B[col * 3 + 2]; return o; };
  const L = mul(ZX, mul(YZ, XY));
  return [...L, c[4] + zx[4], c[5] + yz[4], yz[5] + zx[5]];
}
const parsedCache = new Map();
function parsed(xml) {
  let r = parsedCache.get(xml);
  if (!r) { r = CF.fx.parseFlames(xml); parsedCache.clear(); parsedCache.set(xml, r); }
  return r;
}
function baseFlame(flameRef) {
  const res = parsed(flameRef.xml);
  const f = res.flames[Math.min(res.flames.length - 1, flameRef.index | 0)];
  if (!f) return null;
  const L = f.layers.find(l => l.visible && l.xforms.length);
  if (!L) return null;
  return { f, L, res };
}

// a transform's variations as a map keeps them (editable): [{ name, amount, params: { name: value }, priority }]
const copyVars = vs => (vs || []).map(v => ({ name: v.name, amount: +v.amount, params: JSON.parse(JSON.stringify(v.params || {})), priority: v.priority ?? null }));
// the variations a flame map starts from: its own edited list, else its transform's in the file, else linear
export function flameVars(st, m) {
  if (Array.isArray(m.fvars)) return m.fvars;
  if (CF && st.flame && m.fi >= 0) { const b = baseFlame(st.flame); if (b && b.L.xforms[m.fi]) return copyVars(b.L.xforms[m.fi].variations); }
  return [{ name: 'linear', amount: 1, params: {}, priority: null }];
}
// a variation's parameters as they apply with the given values ([{ name, kind, value }]); kind 'd' | 'i' | ...
export function flameVarParams(name, params) {
  if (!CF) return [];
  try { return CF.reg.visibleParams(name, params); } catch (e) { return []; }
}
export const flameVarNames = () => (CF ? CF.reg.variationNames() : []);
const is3DFlame = f => Math.abs(f.camPitch || 0) > 1e-9 || Math.abs(f.camYaw || 0) > 1e-9 || Math.abs(f.camPerspective || 0) > 1e-9 || Math.abs(f.camBank || 0) > 1e-9;
// a .flame -> { flame: { xml, index, name }, maps (Syntaxis map fields), info } (Campfire must be loaded)
export async function importFlame(xml, index = 0) {
  await loadCampfire();
  const res = parsed(xml);
  if (!res.flames.length) throw new Error('no flame in that file');
  index = Math.min(res.flames.length - 1, Math.max(0, index | 0));
  const b = baseFlame({ xml, index });
  if (!b) throw new Error('the flame has no transforms');
  await CF.img.ensureFlameImages(b.f).catch(() => false);
  const pal = b.L.palette;
  const maps = b.L.xforms.map((x, i) => {
    const A = conjF(xformAffine(x));
    const ci = Math.max(0, Math.min(255, Math.round((x.color || 0) * 255))), c = pal[ci] || [255, 255, 255];
    return {
      kind: 'affine', on: true, fi: i, w: Math.max(0, x.weight), mat: A.slice(0, 9).map(v => +v), tx: A[9], ty: A[10], tz: A[11],
      color: '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''),
      vari: 'linear', vamt: 0,
      fv: (x.variations || []).map(v => v.name + (v.amount === 1 ? '' : ' ' + +(+v.amount).toFixed(3))).join(' + ') || 'linear',
      fvars: copyVars(x.variations),
    };
  });
  return {
    flame: { xml, index, name: b.f.name || '' }, maps,
    info: { count: res.flames.length, names: res.flames.map(f => f.name || ''), warnings: [...res.warnings], finals: b.L.finalXForms.length, is3D: is3DFlame(b.f), layers: b.f.layers.filter(l => l.visible && l.xforms.length).length },
  };
}

// The chaos iterator for a flame state: { fill(n, out, mats) } (6 floats a point: xyz, rgb), or null.
// opts: { seed, depth (x, y, z, out, o) for colouring by distance }
export function makeFlameIterator(st, maps, opts = {}) {
  if (!CF || !st.flame) return null;
  const b = baseFlame(st.flame);
  if (!b) return null;
  const { cloneFlame, newXForm } = CF.fl;
  const f = cloneFlame(b.f), L = f.layers.find(l => l.visible && l.xforms.length), orig = b.L.xforms;
  const aff = maps.filter(m => m.kind !== 'invert');
  if (!aff.length) return null;
  L.xforms = aff.map(m => {
    const src = m.fi >= 0 && orig[m.fi] ? JSON.parse(JSON.stringify(orig[m.fi])) : newXForm();
    src.weight = Math.max(0, +m.w || 0);
    if (Array.isArray(m.fvars)) src.variations = m.fvars.filter(v => CF.reg.hasVariation(v.name))
      .map(v => ({ name: v.name, amount: +v.amount || 0, params: Object.assign({}, v.params), priority: v.priority ?? null }));
    const row = m.fi >= 0 && orig[m.fi] ? orig[m.fi].modWeights || [] : [];
    src.modWeights = aff.map(m2 => (m2.fi >= 0 && row[m2.fi] !== undefined ? row[m2.fi] : 1));
    return src;
  });
  f.solidRendering = false; f.trailMode = 'OFF';
  // a 2D flame (no 3D camera): its 2D variations carry z, so maps moved or turned in 3D make depth. Its own points
  // all have z = 0, so this changes nothing until a map leaves the plane. A 3D flame keeps its own setting.
  if (!is3DFlame(b.f)) f.preserveZ = true;
  class Capture extends CF.it.FlameIterator {
    project(q) {
      if (this.n >= this.cap) return;
      const o = this.n * 6, out = this.out, x = q.x, y = -q.y, z = -q.z;
      if (!(Math.abs(x) + Math.abs(y) + Math.abs(z) < 1e5)) return;
      out[o] = x; out[o + 1] = y; out[o + 2] = z;
      if (this.depth) this.depth(x, y, z, out, o + 3);
      else { out[o + 3] = q.redColor * CS; out[o + 4] = q.greenColor * CS; out[o + 5] = q.blueColor * CS; }
      this.n++;
    }
  }
  const CS = 256 / (200 * 255); // RenderColor (0..~199) -> 0..1
  let it;
  try { it = new Capture(f, 64, 64, ((opts.seed || 1) * 2654435761) >>> 0); } catch (e) { return null; }
  it.aa = false; it.n = 0; it.cap = 0; it.out = null;
  it.depth = opts.depth || null; // (x, y, z, out, o): colour by distance (Syntaxis's "gradient by radius")
  // each map's 3D affine (in flame space) replaces its transform's own: the first pre step
  const xfs = it.layers.length ? it.layers[0].xfs : [];
  xfs.forEach((xf, i) => {
    const A = conjF(affOf(aff[i]));
    xf.hasXY = xf.hasYZ = xf.hasZX = false;
    xf.pre.unshift({
      amount: 1, proxy: xf.proxy, inv: false, enforced: false,
      f: { transform(ctx, px, aT) { const x = aT.x, y = aT.y, z = aT.z; aT.x = A[0] * x + A[3] * y + A[6] * z + A[9]; aT.y = A[1] * x + A[4] * y + A[7] * z + A[10]; aT.z = A[2] * x + A[5] * y + A[8] * z + A[11]; } },
    });
  });
  // the iterator fused on construction would have used the old affines: start over
  for (const Ly of it.layers) Ly.fused = false;
  const per = Math.max(1, it.layers.length);
  return {
    flame: true, warnings: [...it.warnings],
    fill(n, out, mats) {
      // at most ~20 ms a call (slow variations, or a flame hiding most points: the caller just calls again), so a
      // frame of the density renderer or a regeneration never blocks the page for long
      it.out = out; it.cap = n; it.n = 0;
      let budget = n * 8;
      const t0 = performance.now();
      while (it.n < n && budget > 0) {
        const k = Math.min(1024, Math.ceil((n - it.n) / per) + 32); it.iterate(k, null); budget -= k * per;
        if (performance.now() - t0 > 20) break;
      }
      if (mats) mats.fill(0, 0, it.n);
      return it.n;
    },
  };
}
let affOf = null; // set by ifs.js (affFromMap), so this module needs nothing from Syntaxis
export function setAffOf(fn) { affOf = fn; }
