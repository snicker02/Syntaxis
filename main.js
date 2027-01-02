// Syntaxis — IFS structure synth. MIT © 2026 Brad Stefanov (snicker02)
import { Renderer } from './engine/renderer.js';
import { loadCampfire, cfReady, usesCampfire, cfMenuItems, cfParams, isCf, importFlame, cfTreeReason, cfTreeOk, cfTreeCount, flameVars, flameVarParams, cfName, CF_PREFIX } from './engine/campfire.js';
import { generate, VARIATIONS, VARS, VAR_BY_ID, VAR_GROUPS, VAR_MENU, makeChaosIterator, usesInversion, MATERIALS, MAT_CODE, gradLut, COLOR_POOLS } from './engine/ifs.js';
import { setShapes, PRIMS, SOLID_SLOT, setEdge, EDGE_DEFAULT, setWire, WIRE_DEFAULT, setHopShape, hopFromState, hopShapeOf, expandHoppers, expandIsoCorners, PRIM_INDEX } from './engine/meshes.js';
import { PRESETS, presetState, M, MAP_DEFAULT, RULE, RULE_DEFAULT, STATE_DEFAULT, randomMaps, sgStateParts } from './engine/presets.js';
import { exportOBJ, exportSTL, exportEisen, countTris, exportMeshSTL, exportMeshOBJ } from './engine/export.js';
import { mulberry32, hexToRgb, affFromMap, decomposeLinear, placeAff } from './engine/math.js';
import { TriEditor, triState, PLANES } from './ui/triangles.js';
import { exportGLB } from './engine/gltf.js';
import { varPickerBox, closeVarPicker, refreshVarPicker } from './ui/varpicker.js';
import { HELP } from './ui/help.js';
import { GIZ_DEFAULT, GIZ_STYLES, GIZ_GROUPS, planeDetail } from './engine/gizmo.js';
import { MAX_LIGHTS, LIGHT_DEFAULT } from './engine/lights.js';
import { GRID_TYPES, GRID_DEFAULTS, GRID_USES } from './ui/grid.js';
import { Flame } from './engine/flame.js';
import { importEisen } from './engine/eisen-import.js';
import { serialize as scriptOf, parse as parseScript, SYNTAX_HELP } from './engine/script.js';
import { mutate } from './engine/mutate.js';
import { surprise } from './engine/surprise.js';
import { OnPicture } from './ui/onpicture.js';
import { BLOCKS, applyBlock } from './engine/blocks.js';
import { drawRuleGraph } from './ui/graphview.js';
import { PathTracer } from './engine/pathtracer.js';
import { encodeVideos, canRecord } from './engine/video.js';
import { morphProblem, lerpState, lerpCam, smooth, growState } from './engine/anim.js';
import { SPACE_GROUPS, SG_DEFAULT, SG_CELL_KEYS, findSpaceGroup, sgLabel, sgSymbol, sgCell } from './engine/spacegroups.js';
import { SHAPE_IDS, TURNS, MAX_TRIS, DEFAULT_TRIS, readShape, isShapeName, simplify, fitShape, isFlat } from './engine/shapes.js';
import { HOP_DEFAULT, HOP_PROFILES, HOP_COLOURS, hopStateParts } from './engine/hopper.js';
import { ISO_DEFAULT, ISO_PATTERNS, ISO_MOTIFS, ISO_BASES, ISO_COLOURS, ISO_SHAPES, ISO_PROFILES, ISO_CORNERS, ISO_USES } from './engine/iso.js';
import { planeDefaults, PLANE_NAMES, FINISHES, PATTERNS, activePlanes, planeGeom } from './engine/planes.js';

const VERSION = '2.18.0';
const $ = id => document.getElementById(id);
const K = k => 'syntaxis.' + k;
const lsGet = (k, d) => { try { const v = localStorage.getItem(K(k)); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(K(k), JSON.stringify(v)); } catch (e) {} markSession(k); };

// ------------------------------------------------------------------ fresh start, resume last session
// Every visit starts fresh: the default structure, render, scene, materials, animation keys, scene image and tab — as
// ⟲ Defaults gives. UI choices stay (theme, panels, layout level, confirm mode). The last session, as it was when the page
// opened, is kept under 'last'; ↺ Resume (top bar, or Structure) brings it back. A visit only replaces 'last' once the
// user has done something that got saved, so opening the page and closing it again doesn't lose the session before.
const SESSION_KEYS = ['state', 'render', 'animAB'];
let userActed = false, sessionTouched = false;
function markSession(k) {
  if (sessionTouched || !userActed || !SESSION_KEYS.includes(k)) return;
  sessionTouched = true;
  try { localStorage.setItem(K('touched'), 'true'); } catch (e) {}
}
for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(ev, () => { userActed = true; }, { capture: true, passive: true });
let lastSession = null;
(() => {
  if (lsGet('touched', true)) { // the previous visit changed something (or predates fresh starts): it becomes 'last'
    const snap = { at: Date.now() };
    for (const k of SESSION_KEYS) { const v = lsGet(k, null); if (v != null) snap[k] = v; }
    if (snap.state && (snap.state.maps || snap.state.rules)) { try { localStorage.setItem(K('last'), JSON.stringify(snap)); } catch (e) {} }
  }
  lastSession = lsGet('last', null);
  if (lastSession && !(lastSession.state && (lastSession.state.maps || lastSession.state.rules))) lastSession = null;
  try { localStorage.setItem(K('touched'), 'false'); for (const k of SESSION_KEYS.concat(['tab'])) localStorage.removeItem(K(k)); } catch (e) {}
})();
const coarse = matchMedia('(pointer: coarse)').matches;
const clone = o => JSON.parse(JSON.stringify(o));

// ------------------------------------------------------------------ state
const RENDER_DEFAULT = {
  texOn: false, texMode: 'tint', texScale: 0.25, texMix: 0.8, texPT: false, // image texture on the structure (Scene → Texture)
  wearOn: false, wearEdge: 0.6, wearW: 0.5, wearStreak: 0.5, wearStreakLen: 0.5, wearPaint: 0.5, wearDirt: 0.3, wearChip: '#c9c4bb', wearRust: '#7a3b1c', // weathering
  az: 35, el: 55, camLight: true, key: 1.15, amb: 0.42, fill: 0.22, spec: 0.22, shin: 40,
  sky: '#cfd9ff', ground: '#5d4c3d', ao: true, aoStr: 0.85, aoRad: 0.05, fog: 0, ptFog: 0, ptFogCol: '#ffffff', ptFogG: 0.6, ptFogExt: 2.5, ptFogTop: 1, bgTop: '#2b2f38', bgBot: '#0c0d11',
  ss: coarse ? 1 : 1.5, spin: false, showMaps: false, pngScale: 2, imgSize: 'view2', imgW: 1920, imgH: 1080, imgLock: true, showFrame: true, stlSize: 100,
  flameBright: 1.2, flameGamma: 2.4, flameVib: 1, flameFade: 0.6, flameSpp: coarse ? 20 : 48, flameExportSpp: 40,
  solidRes: 128, solidDilate: 1, solidSmooth: 1, solidTiny: true, viewSolid: true,
  renderer: 'raster', planes: planeDefaults(), shapeMat: {}, lights: [], showLights: true, lightGap: 0.15,
  ptFinish: 'matte', ptRough: 0.3, ptIor: 1.5, ptShine: 0.04, glow: 3, bloom: 0.8, bloomR: 18,
  vidKind: 'turntable', vidSize: '1920x1080', vidSecs: 6, vidFps: 30, vidTurns: 1, vidEase: true, vidPingPong: false, vidSpp: 48, vidFlameSpp: 25, imgBg: false, imgEnv: false, envStr: 1, envRot: 0, ptBounces: 5, ptSpp: 256, ptSun: 1, ptSoft: 3, ptSky: 1, ptExposure: 1,
  ptAperture: 0, ptFocus: 1, ptFocusPt: null, ptFocusMark: true, ptBgSky: false, ptBands: coarse ? 8 : 4, ptScale: coarse ? 0.5 : 1, ptClamp: 20, ptGlassDepth: 8, ptGlassTint: 1, ptMaxIt: 4000, ptExportSpp: 256,
};
function loadRender(saved) {
  const r = Object.assign({}, RENDER_DEFAULT, saved || {});
  const pd = planeDefaults();
  r.shapeMat = Object.assign({}, (saved && saved.shapeMat) || {});
  // the solid mesh's slot is one past the primitives, so it moves when shapes are added:
  // saves before v2.2 had it at 10, v2.2 at 16; newer saves record it
  { const was = saved ? (saved.shapeMatSolid ?? (saved.shapeMatV ? 16 : 10)) : SOLID_SLOT;
    if (was !== SOLID_SLOT && r.shapeMat[was] != null) { r.shapeMat[SOLID_SLOT] = r.shapeMat[was]; delete r.shapeMat[was]; } }
  r.shapeMatV = 3; r.shapeMatSolid = SOLID_SLOT;
  r.planes = {}; for (const [k] of PLANE_NAMES) {
    r.planes[k] = Object.assign({}, pd[k], (saved && saved.planes && saved.planes[k]) || {});
    r.planes[k].giz = Object.assign({}, pd[k].giz, (saved && saved.planes && saved.planes[k] && saved.planes[k].giz) || {});
  }
  if (saved && saved.pngScale && !saved.imgSize) r.imgSize = 'view' + (+saved.pngScale || 2);
  r.lights = ((saved && Array.isArray(saved.lights)) ? saved.lights : []).slice(0, MAX_LIGHTS).map(l => Object.assign({}, LIGHT_DEFAULT, l));
  return r;
}
let R = loadRender(lsGet('render', {}));
let st = null;          // state being edited
let applied = null;     // state the current result was generated from
let sel = 0, selRule = 0, appliedHasGlass = false, appliedHasGlow = false;
let result = null;
let pending = false;
let confirmMode = lsGet('confirm', true);
let dirty = true, camDirty = true;
const undoStack = [], redoStack = [];
let lastSnap = null;
let home = null;        // the camera the current structure was framed with (Reset view, undo)
let sgDraft = Object.assign({}, SG_DEFAULT), sgInfo = null, sgInfoEl = null, sgFitNext = false;   // Space group section

function sanitize(s) {
  const o = Object.assign(clone(STATE_DEFAULT), s);
  o.maps = (s.maps || []).map(m => Object.assign({}, MAP_DEFAULT, m));
  o.rules = (s.rules || []).map(r => Object.assign({}, RULE_DEFAULT, r, { maps: (r.maps || []).map(m => Object.assign({}, MAP_DEFAULT, m)) }));
  o.copyMap = Object.assign({ tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, s: 1 }, s.copyMap || {});
  o.place = Object.assign({ tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, s: 1 }, s.place || {});
  o.giz = Object.assign({}, GIZ_DEFAULT, s.giz || {});
  if (s.sg) o.sg = Object.assign({}, SG_DEFAULT, s.sg);
  if (s.hop) o.hop = Object.assign({}, HOP_DEFAULT, s.hop);
  if (s.iso) o.iso = Object.assign({}, ISO_DEFAULT, s.iso);
  if (o.mode === 'graph' && !o.rules.length) o.rules = rulesFromMaps(o);
  return o;
}
function rulesFromMaps(s) {
  return [RULE('R1', { draw: s.draw === 'all' ? 'always' : 'leaf', pick: s.pick || 'all' }, s.maps.map(m => Object.assign(clone(m), { target: 0 })))];
}
function initialState() {
  const h = location.hash.match(/^#s=(.+)$/);
  if (h) { try { return sanitize(JSON.parse(decodeURIComponent(escape(atob(h[1]))))); } catch (e) { console.warn('bad share link'); } }
  return presetState(PRESETS[0]); // a fresh start (see above); ↺ Resume brings the last session back
}
st = initialState();
const curMaps = () => (st.mode === 'graph' ? (st.rules[selRule] || st.rules[0]).maps : st.maps);

// ------------------------------------------------------------------ renderer
const canvas = $('view');
// If the graphics driver resets (a frame took too long — Windows gives a GPU about 2 s), the view goes black and the
// browser may switch WebGL off after a few. Say so plainly instead of counting samples into nothing.
let glLost = false;
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault(); glLost = true;
  if (R.renderer === 'pt') { R.renderer = 'raster'; lsSet('render', R); }
  const st_ = document.getElementById('stats');
  if (st_) st_.innerHTML = '<span class="warn">The graphics card stopped responding and the browser reset it. Reload the page; the path tracer was switched off. Before turning it back on, set Render → GPU load to Gentle.</span>';
});
let renderer;
try { renderer = new Renderer(canvas); }
catch (e) { $('err').hidden = false; $('err').textContent = e.message + ' If it worked before, the browser has probably switched WebGL off after a graphics crash: quit it completely (Chrome: ⋮ → Exit) and start it again, or check chrome://gpu.'; throw e; }
renderer.setPlanes(R.planes);

const fitScale = a => 1 / renderer.narrow(a);
const framed = () => Object.assign(camCopy(renderer.cam), { k: fitScale(canvas.width / canvas.height) });
const homeKey = h => JSON.stringify([h.yaw, h.pitch, h.ortho, h.target, +(h.dist / h.k).toPrecision(6)]);
function resize() {
  const r = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    const k1 = fitScale(w / h), k = home ? k1 / home.k : 1; canvas.width = w; canvas.height = h; dirty = camDirty = true;
    if (home && k !== 1) { renderer.cam.dist *= k; home = Object.assign({}, home, { dist: home.dist * k, k: k1 }); }   // a tall, narrow view stands further back so nothing is cut off at the sides
  }
}
new ResizeObserver(() => { dirty = camDirty = true; requestAnimationFrame(() => typeof updateFrame === 'function' && updateFrame()); }).observe($('viewwrap'));

const inSimple = () => !!window.__kit && window.__kit.level === 'simple';
function renderOpts() {
  const o = Object.assign({}, R);
  o.focusMarker = result ? focusPoint() : null;
  // which shapes draw as glass in the fast preview (per-shape table, else the default finish)
  // per shape (from the table, else Default): 0 solid, 1 glass, 2 glow
  o.edge = applied ? applied.edge : EDGE_DEFAULT;
  o.wire = applied ? applied.wire : WIRE_DEFAULT;
  o.hopShape = hopFromState(applied || st);
  o.shapeKind = Array.from({ length: SOLID_SLOT + 1 }, (_, i) => { let f = R.shapeMat[i]; if (!f || f === 'default') f = R.ptFinish; return f === 'glass' ? 1 : f === 'glow' ? 2 : 0; });
  o.anyGlass = o.shapeKind.includes(1) || appliedHasGlass;
  o.anyGlow = o.shapeKind.includes(2) || appliedHasGlow || PLANE_NAMES.some(([k]) => { const p = R.planes[k], G = p.giz; return p.on && G && G.on && (G.glow > 0 || G.mat === 'glow'); });
  if (!o.anyGlass) o.anyGlass = PLANE_NAMES.some(([k]) => { const p = R.planes[k], G = p.giz; return p.on && G && G.on && G.mat === 'glass'; });
  if (inSimple()) o.showMaps = o.showLights = o.focusMarker = false;   // editing marks turned on in Full
  if (R.camLight) o.az = R.az + renderer.cam.yaw * 180 / Math.PI;
  o.viewSolid = !!(R.viewSolid && solidMesh && !solidStale);
  o.lightSel = R.lights.length ? Math.min(selLight, R.lights.length - 1) : -1;
  // markers index the lights that are on; map the selected light to that index
  if (o.lightSel >= 0) o.lightSel = R.lights[o.lightSel].on ? R.lights.slice(0, o.lightSel).filter(l => l.on).length : -1;
  return o;
}

// ------------------------------------------------------------------ flame
const flame = new Flame();
let flameIter = null, flamePix = null;
const flameActive = () => applied && applied.mode === 'chaos' && applied.chaosRender === 'flame' && flameIter;
const flameOpts = () => ({ depthFade: R.flameFade, flameBright: R.flameBright, flameGamma: R.flameGamma, flameVib: R.flameVib });
let interacting = 0;

// ------------------------------------------------------------------ path tracer
let pt = null, ptReset = true, ptJob = null, ptInfo = '', ptKeyReady = null, resultSerial = 0, solidSerial = 0;
const ptBuild = { busy: false, key: null };
let ptWorker = null, ptStatT = 0;
const ptWanted = () => R.renderer === 'pt' && !flameActive() && result;
function ensurePT() {
  if (!pt) pt = new PathTracer(renderer);
  return pt.ok;
}
const ptKey = () => (renderOpts().viewSolid ? 'm' + solidSerial : 'i' + resultSerial) + planeDetPtKey();
// ------------------------------------------------------------------ greebles on the floor and walls
// Built from each plane's own detail settings; shown (and path traced) only while that plane shows.
let planeDetKey = '', planeDetRes = null, planeDetSerial = 0;
function planeDetList() {
  if (!result || !result.count) return [];
  return PLANE_NAMES.filter(([k]) => R.planes[k].on && R.planes[k].giz && R.planes[k].giz.on)
    .map(([k]) => ({ name: k, p: R.planes[k], geom: planeGeom(k, R.planes[k], result.bounds) }));
}
function updatePlaneDetail() {
  const list = planeDetList();
  const key = resultSerial + JSON.stringify(list.map(x => [x.name, x.p.gap, x.p.size, x.p.color, x.p.finish, x.p.giz]));
  if (key === planeDetKey) return;
  planeDetKey = key; planeDetSerial++;
  planeDetRes = list.length ? planeDetail(list, result.bounds) : null;
  renderer.setPlaneDetail(planeDetRes ? planeDetRes.groups : null);
  ptReset = true; dirty = true;
  const nEl = document.querySelector('.plgizcount');
  if (nEl) { const g = planeDetRes && planeDetRes.groups[selPlane], n = g ? g.reduce((t, a2) => t + a2.length / 16, 0) : 0; nEl.textContent = nEl.textContent.replace(/^[\d,.\s]+ parts\./, `${n.toLocaleString()} parts.`); }
}
function activePlaneDetNames() {
  if (!planeDetRes || !result) return [];
  const eye = renderer.camera((canvas.clientWidth || 1) / (canvas.clientHeight || 1)).eye;
  return activePlanes(R.planes, result.bounds, eye).map(p => p.name).filter(k => planeDetRes.groups[k]);
}
const planeDetPtKey = () => { const a = activePlaneDetNames(); return a.length ? ':p' + planeDetSerial + a.join(',') : ''; };
function ptSceneReady() {
  const k = ptKey();
  if (ptKeyReady === k) return true;
  if (!ptBuild.busy) startPtBuild(k);
  return false;
}
// the structure's instances plus the greebles of the planes that show
function withPlaneDetail(groups) {
  const sets = activePlaneDetNames().map(k => planeDetRes.groups[k]);
  return groups.map((g, i) => {
    const extra = sets.map(s => s[i]).filter(a => a && a.length);
    if (!extra.length) return g.slice();
    const out = new Float32Array(g.length + extra.reduce((t, a) => t + a.length, 0));
    out.set(g); let o = g.length; for (const a of extra) { out.set(a, o); o += a.length; }
    return out;
  });
}
function startPtBuild(k) {
  ptBuild.busy = true; ptBuild.key = k;
  const mesh = k[0] === 'm';
  const msg = mesh
    ? { kind: 'mesh', id: k, mesh: { pos: solidMesh.pos.slice(), idx: solidMesh.idx.slice(), col: solidMesh.col.slice() } }
    : { kind: 'inst', id: k, groups: expandIsoCorners(expandHoppers(withPlaneDetail(result.groups), hopFromState(applied || st), MAT_CODE[R.shapeMat[PRIM_INDEX.hopper]] || 0), MAT_CODE[R.shapeMat[PRIM_INDEX.isocorner]] || 0), shapes: ownMeshes() };
  const done = d => {
    ptBuild.busy = false;
    if (d.ok) {
      ptSceneData = d; // picking (focus, light placement) uses it even when the path tracer can't run
      try {
        pt.setScene(d); ptKeyReady = d.id;
        ptInfo = `${fmtN(d.nInst || d.nItems)} ${d.id[0] === 'm' ? 'triangles' : 'objects'} · BVH ${d.ms} ms${d.skipped ? ` · ${d.skipped} flat parts skipped` : ''}`;
      } catch (e) { ptInfo = e.message; }
    } else ptInfo = 'BVH failed: ' + d.error;
    ptReset = true; dirty = true; updateStats();
  };
  const fallback = async () => {
    const B = await import('./engine/bvh.js'); const t0 = Date.now();
    const r = mesh ? B.bvhFromMesh(msg.mesh) : B.bvhFromInstances(msg.groups, msg.shapes);
    done(Object.assign(r, { ok: true, id: k, ms: Date.now() - t0 }));
  };
  try {
    if (!ptWorker) ptWorker = new Worker(new URL('./engine/pt-worker.js?v=' + VERSION, import.meta.url), { type: 'module' });
    ptWorker.onmessage = e => done(e.data);
    ptWorker.onerror = e => { e.preventDefault(); ptWorker = null; fallback(); };
    const tr = mesh ? [msg.mesh.pos.buffer, msg.mesh.idx.buffer, msg.mesh.col.buffer] : msg.groups.map(g => g.buffer);
    ptWorker.postMessage(msg, tr);
  } catch (e) { ptWorker = null; fallback(); }
  updateStats();
}
// ---- depth of field focus: either locked to a picked world point, or a multiple of the orbit distance
let ptSceneData = null, pickingFocus = false;
function focusDist(c) {
  const p = R.ptFocusPt;
  if (p) return Math.max(c.radius * 1e-3, (p[0] - c.eye[0]) * c.fwd[0] + (p[1] - c.eye[1]) * c.fwd[1] + (p[2] - c.eye[2]) * c.fwd[2]);
  return renderer.cam.dist * (R.ptFocus || 1) + (c.back || 0);
}
function ptCam(aspect) { const c = renderer.camera(aspect); c.focus = focusDist(c); return c; }
// Where the focus is, for the on-screen marker (picked point, or the centre of the view at the focus depth).
function focusPoint() {
  if (!(R.renderer === 'pt' && R.ptAperture > 0 && R.ptFocusMark)) return null;
  if (R.ptFocusPt) return R.ptFocusPt;
  const c = renderer.camera(canvas.width / canvas.height), f = focusDist(c);
  return [0, 1, 2].map(k => c.eye[k] + c.fwd[k] * f);
}
function viewRay(cx, cy) {
  const r = canvas.getBoundingClientRect();
  const x = ((cx - r.left) / r.width) * 2 - 1, y = 1 - ((cy - r.top) / r.height) * 2;
  const c = renderer.camera(r.width / r.height);
  if (c.ortho) return { ro: [0, 1, 2].map(k => c.eye[k] + c.right[k] * x * c.halfH * c.aspect + c.up[k] * y * c.halfH), rd: c.fwd.slice(), cam: c };
  const d = [0, 1, 2].map(k => c.fwd[k] + c.right[k] * x * c.tanH * c.aspect + c.up[k] * y * c.tanH);
  const l = Math.hypot(...d);
  return { ro: c.eye, rd: d.map(v => v / l), cam: c };
}
// Ray vs an instance's unit box (every primitive fits in it) through its inverse rows, or vs a triangle.
function hitItem(it, o, ro, rd) {
  if (it[o + 15] % 1000 > 99) {
    const v0 = [it[o], it[o + 1], it[o + 2]], e1 = [it[o + 4] - v0[0], it[o + 5] - v0[1], it[o + 6] - v0[2]], e2 = [it[o + 8] - v0[0], it[o + 9] - v0[1], it[o + 10] - v0[2]];
    const pv = [rd[1] * e2[2] - rd[2] * e2[1], rd[2] * e2[0] - rd[0] * e2[2], rd[0] * e2[1] - rd[1] * e2[0]];
    const det = e1[0] * pv[0] + e1[1] * pv[1] + e1[2] * pv[2]; if (Math.abs(det) < 1e-20) return Infinity;
    const tv = [ro[0] - v0[0], ro[1] - v0[1], ro[2] - v0[2]], u = (tv[0] * pv[0] + tv[1] * pv[1] + tv[2] * pv[2]) / det;
    const qv = [tv[1] * e1[2] - tv[2] * e1[1], tv[2] * e1[0] - tv[0] * e1[2], tv[0] * e1[1] - tv[1] * e1[0]];
    const v = (rd[0] * qv[0] + rd[1] * qv[1] + rd[2] * qv[2]) / det, t = (e2[0] * qv[0] + e2[1] * qv[1] + e2[2] * qv[2]) / det;
    return u >= 0 && v >= 0 && u + v <= 1 && t > 0 ? t : Infinity;
  }
  let tn = -Infinity, tf = Infinity;
  for (let r = 0; r < 3; r++) {
    const lo = it[o + r * 4] * ro[0] + it[o + r * 4 + 1] * ro[1] + it[o + r * 4 + 2] * ro[2] + it[o + r * 4 + 3];
    const ld = it[o + r * 4] * rd[0] + it[o + r * 4 + 1] * rd[1] + it[o + r * 4 + 2] * rd[2];
    if (Math.abs(ld) < 1e-20) { if (Math.abs(lo) > .5) return Infinity; continue; }
    let a = (-.5 - lo) / ld, b = (.5 - lo) / ld; if (a > b) [a, b] = [b, a];
    if (a > tn) tn = a; if (b < tf) tf = b;
  }
  return tn <= tf && tf > 0 ? Math.max(tn, 0) : Infinity;
}
function castScene(ro, rd) {
  let best = Infinity;
  const d = ptSceneData;
  if (d && d.nNodes) { // same stackless walk as the shader
    const n = d.nodes, inv = rd.map(v => 1 / (Math.abs(v) < 1e-20 ? 1e-20 : v));
    let node = 0;
    while (node >= 0) {
      const o = node * 8;
      let tn = -Infinity, tf = Infinity;
      for (let a = 0; a < 3; a++) { let t0 = (n[o + a] - ro[a]) * inv[a], t1 = (n[o + 4 + a] - ro[a]) * inv[a]; if (t0 > t1) [t0, t1] = [t1, t0]; if (t0 > tn) tn = t0; if (t1 < tf) tf = t1; }
      if (tn <= tf && tf > 0 && tn < best) {
        if (n[o + 7] >= 0) { best = Math.min(best, hitItem(d.items, n[o + 7] * 16, ro, rd)); node = n[o + 3]; }
        else node++;
      } else node = n[o + 3];
    }
  }
  const cam = renderer.camera(canvas.width / canvas.height);
  for (const g of activePlanes(R.planes, result.bounds, cam.eye)) {
    const den = g.n[0] * rd[0] + g.n[1] * rd[1] + g.n[2] * rd[2]; if (den >= -1e-9) continue;
    const t = (g.n[0] * (g.c[0] - ro[0]) + g.n[1] * (g.c[1] - ro[1]) + g.n[2] * (g.c[2] - ro[2])) / den;
    if (!(t > 0 && t < best)) continue;
    const q = [0, 1, 2].map(k => ro[k] + rd[k] * t - g.c[k]);
    if (Math.abs(q[0] * g.u[0] + q[1] * g.u[1] + q[2] * g.u[2]) <= g.hu && Math.abs(q[0] * g.v[0] + q[1] * g.v[1] + q[2] * g.v[2]) <= g.hv) best = t;
  }
  return best;
}
function pickFocusAt(cx, cy) {
  pickingFocus = false; canvas.style.cursor = ''; setHint();
  const { ro, rd } = viewRay(cx, cy);
  const t = castScene(ro, rd);
  if (!isFinite(t)) { flash('Nothing there — click on the structure or a plane'); buildRender(); return; }
  R.ptFocusPt = [0, 1, 2].map(k => ro[k] + rd[k] * t);
  lsSet('render', R); ptReset = true; dirty = true;
  buildRender(); flash('Focus set');
}
function startPickFocus() {
  pickingFocus = !pickingFocus;
  if (pickingFocus) ensurePickData();
  if (pickingFocus && placingLight) { placingLight = false; buildScene(); }
  canvas.style.cursor = pickingFocus ? 'crosshair' : '';
  if (pickingFocus) $('hint').textContent = (coarse ? 'Tap' : 'Click') + ' the spot that should be sharp';
  else setHint();
  buildRender();
}
function focusInfo() {
  if (!result) return '';
  const c = renderer.camera(canvas.width / canvas.height), f = focusDist(c);
  return R.ptFocusPt ? `Focus: picked point, ${f.toPrecision(3)} units away (stays locked while you orbit)` : `Focus: ${(+R.ptFocus).toFixed(2)} × orbit distance = ${f.toPrecision(3)} units`;
}
// Auto GPU load: the path tracer times each band (gl.finish) and splits the image into more, smaller bands when one
// takes too long, so no single GPU burst gets near the ~2 s after which Windows resets the graphics card.
let ptBandMul = 4; // start cautious (small bands); it drops back as soon as bands come back fast
const ptEffBands = h => Math.max(1, Math.min(Math.max(1, h >> 1), R.ptBands * ptBandMul));
function ptTimedStep(T, cam, o) {
  const t0 = performance.now();
  pt.step(T, cam, o, result.bounds, R.planes);
  pt.gl.finish();
  return performance.now() - t0;
}
function ptRun() {
  const moving = performance.now() - interacting < 180 || R.spin;
  const ready = ensurePT() && ptSceneReady();
  if (ptJob) {
    if (!ready) return;
    const dt = ptTimedStep(ptJob.T, ptJob.cam, ptJob.opts);
    if (dt > 150 && ptJob.T.bands < ptJob.T.h >> 1) { // too heavy for this GPU: restart the export with smaller bands
      ptBandMul *= 2; pt.resetTarget(ptJob.T, Math.min(ptJob.T.h >> 1, ptJob.T.bands * 2));
    }
    pt.present(ptJob.T, R.ptExposure, canvas.width, canvas.height);
    if (performance.now() - ptStatT > 250) { ptStatT = performance.now(); updateStats(); }
    if (ptJob.T.spp >= ptJob.spp) finishPtJob();
    return;
  }
  if (!ready || moving) {
    if (dirty) { renderer.render(renderOpts()); dirty = false; }
    if (moving) ptReset = true;
    return;
  }
  const w = Math.max(1, Math.round(canvas.width * R.ptScale)), h = Math.max(1, Math.round(canvas.height * R.ptScale));
  const T = pt.ensureView(w, h, ptEffBands(h));
  if (camDirty || ptReset) { pt.resetTarget(T, ptEffBands(h)); camDirty = false; ptReset = false; }
  let stepped = false;
  if (T.spp < R.ptSpp) {
    const dt = ptTimedStep(T, ptCam(w / h), renderOpts()); stepped = true;
    if (dt > 120 && ptEffBands(h) < h >> 1) { ptBandMul *= 2; ptReset = true; }          // heavy: smaller bands
    else if (dt < 12 && ptBandMul > 1 && T.spp > 2) { ptBandMul /= 2; ptReset = true; }  // light again: bigger bands
  }
  if (stepped || dirty) {
    pt.present(T, R.ptExposure, canvas.width, canvas.height);
    if (R.showMaps && !inSimple()) renderer.drawLines(renderer.camera(canvas.width / canvas.height));
    const fp = inSimple() ? null : focusPoint(); if (fp) renderer.drawMarker(renderer.camera(canvas.width / canvas.height), fp, result.bounds.radius * 0.035);
    dirty = false;
    if (!stepped || performance.now() - ptStatT > 250 || T.spp >= R.ptSpp) { ptStatT = performance.now(); updateStats(); }
  }
}
// Draw what the view shows, without overlays, so the canvas can be read in the same task (no preserveDrawingBuffer).
function renderNow() {
  if (flameActive() && flamePix && flamePix.length === canvas.width * canvas.height * 4) renderer.drawImage(flamePix, canvas.width, canvas.height, R);
  else if (ptWanted() && pt && pt.ok && ptSceneReady()) {
    const hh = Math.max(1, Math.round(canvas.height * R.ptScale));
    const T = pt.ensureView(Math.max(1, Math.round(canvas.width * R.ptScale)), hh, ptEffBands(hh));
    if (T.spp > 0) pt.present(T, R.ptExposure, canvas.width, canvas.height); else { const o = renderOpts(); o.hideOverlay = true; renderer.render(o); }
  } else { const o = renderOpts(); o.hideOverlay = true; renderer.render(o); }
  dirty = true;
}
function finishPtJob() {
  const J = ptJob; ptJob = null; updateFrame();
  const deliver = J.onCanvas || (c => c.toBlob(blob => { if (blob) download(blob, 'Syntaxis.png'); }, 'image/png'));
  const px = pt.readPixels(J.T, R.ptExposure);
  pt.freeTarget(J.T);
  const w = J.T.w, h = J.T.h, img = new ImageData(w, h), row = w * 4;
  for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').putImageData(img, 0, 0);
  deliver(c);
  ptReset = true; dirty = true; buildExport(); updateStats();
}
function cancelPtJob() { if (!ptJob) return; if (ptJob.onFail) ptJob.onFail(new Error('render cancelled')); pt.freeTarget(ptJob.T); ptJob = null; updateFrame(); ptReset = true; dirty = true; buildExport(); updateStats(); flash('Render cancelled'); }

let lastT = performance.now();
function tick(t) {
  const dt = Math.min(0.1, (t - lastT) / 1000); lastT = t;
  if (recBusy) { requestAnimationFrame(tick); return; } // the video recorder is borrowing the canvas
  if (animPrev) animPreviewStep(t);
  updatePlaneDetail();
  if (R.spin) { renderer.cam.yaw += dt * 0.35; dirty = camDirty = true; }
  if (flameActive()) {
    resize();
    const w = canvas.width, h = canvas.height;
    if (camDirty || flame.w !== w || flame.h !== h) { flame.reset(w, h); camDirty = false; dirty = true; }
    if (!flamePix || flamePix.length !== w * h * 4) flamePix = new Uint8ClampedArray(w * h * 4);
    let added = 0;
    if (flame.spp < R.flameSpp) added = flame.run(flameIter, renderer.camera(w / h), flameOpts(), performance.now() - interacting < 200 ? 7 : 14);
    if (added || dirty) {
      flame.tone(flamePix, flameOpts(), hexToRgb(R.bgTop), hexToRgb(R.bgBot));
      renderer.drawImage(flamePix, w, h, R);
      dirty = false;
      updateStats();
    }
  } else if (ptWanted()) { resize(); ptRun(); }
  else if (dirty) { resize(); renderer.render(renderOpts()); dirty = false; camDirty = false; }
  requestAnimationFrame(tick);
}
const requestRender = () => { dirty = true; };

// ------------------------------------------------------------------ generation
let regenTimer = 0;
function regen(fit = false) {
  clearTimeout(regenTimer);
  snapshot();
  genFrom(clone(st));
  if (fit || sgFitNext) { renderer.fit(); home = framed(); }
  sgFitNext = false;
  renderer.setMapOverlay(curMaps(), sel, placeAff(applied && applied.place));
  if (solidMesh) { solidStale = true; updateSolidStatus(); }
  pending = false; updateApply();
  lsSet('state', st);
  refreshShapeIfUsedChanged();
  syncScript(); refreshGraph();
  updateStats();
  dirty = camDirty = true;
}
function findMaterials(s) {
  const usesMat = mt => (s.mode === 'graph' ? s.rules : [{ material: 'inherit', maps: s.maps }]).some(r => r.material === mt || r.maps.some(m => m.on && m.material === mt));
  appliedHasGlass = usesMat('glass'); appliedHasGlow = usesMat('glow');
  if (s.giz && s.giz.on) { appliedHasGlass = appliedHasGlass || s.giz.mat === 'glass'; appliedHasGlow = appliedHasGlow || s.giz.mat === 'glow' || s.giz.glow > 0; }
}
function shapesFrom(s) { renderer.setDetail(s.detail); setEdge(s.edge); setWire(s.wire); setHopShape(hopFromState(s)); }
// Generate the structure (and everything that hangs off it) from a state, without touching the editor
function genFrom(s) {
  applied = s;
  findMaterials(s); shapesFrom(s);
  // Campfire variations / a flame: generate once the engine is in (a few MB, loaded the first time it's needed)
  if (usesCampfire(s) && !cfReady()) {
    flash('Loading Campfire’s flame engine…');
    loadCampfire().then(() => { regen(!!s.flame); buildMaps(); }, err => alert('Could not load Campfire’s flame engine: ' + err.message));
  }
  result = generate(s);
  ownLod(result.groups, true);
  resultSerial++;
  renderer.setInstances(result.groups, result.bounds);
  updatePlaneDetail();
  flameIter = s.mode === 'chaos' && s.chaosRender === 'flame' ? makeChaosIterator(applied, { center: result.bounds.center, radius: result.bounds.radius }) : null;
  if (flameIter && flameIter.empty) flameIter = null;
}
function scheduleRegen() { clearTimeout(regenTimer); regenTimer = setTimeout(() => regen(false), 70); }
// Confirm changes may only wait where its switch shows
const confirmOn = () => confirmMode && (!window.__kit || window.__kit.itemShown('confirm'));
function requestRegen() {
  if (confirmOn()) { pending = true; updateApply(); }
  else scheduleRegen();
}
function updateApply() { $('apply').hidden = !pending; $('apply2').hidden = !pending; }
const fmtN = n => n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(0) + 'k' : String(Math.round(n));
function updateStats() {
  if (!result || glLost) return;
  let s;
  if (flameActive()) s = `flame · ${flame.spp.toFixed(1)} / ${R.flameSpp} samples per pixel${flame.spp >= R.flameSpp ? ' · done' : ''}`;
  else if (ptWanted() && pt && !pt.ok) s = `<span class="warn">Path tracing unavailable: ${pt.reason}</span>`;
  else if (ptWanted() && ptJob) s = `<span class="progress">Rendering ${ptJob.T.w}×${ptJob.T.h}: ${ptJob.T.spp} / ${ptJob.spp} samples</span> · Esc cancels`;
  else if (ptWanted() && ptKeyReady !== ptKey()) s = 'path tracer · building BVH…';
  else if (ptWanted() && pt && pt.view) s = `path traced · ${pt.view.spp} / ${R.ptSpp} samples${pt.view.spp >= R.ptSpp ? ' · done' : ''} · ${ptInfo}`;
  else {
    const vs = renderOpts().viewSolid;
    { const gc = document.querySelector('.gizcount'); if (gc) gc.textContent = result.detail != null ? `${result.detail.toLocaleString()} parts${result.detailFull ? ' — the budget is full; larger blocks only' : ''}` : ''; }
    s = `${result.count.toLocaleString()} objects${result.detail ? ` (${fmtN(result.detail)} detail)` : ''}${planeDetRes && planeDetRes.parts ? ` + ${fmtN(planeDetRes.parts)} on planes` : ''} · ${fmtN(renderer.triangleCount(vs))} tris${vs ? ' (solid)' : ''} · ${result.ms.toFixed(0)} ms`;
    if (applied && applied.mode !== 'chaos') s += ` · depth ${result.levels}`;
    if (applied && usesInversion(applied)) s += ' · Möbius order';
  }
  $('stats').innerHTML = s + (result.truncated ? ' · <span class="warn">capped by Max objects</span>' : '') + (result.note ? ` · <span class="warn">${result.note}</span>` : '') + (result.info ? ` · ${result.info}` : '') + (ownNote && !ptWanted() && !flameActive() ? ` · ${esc(ownNote)}` : '');
}

// ------------------------------------------------------------------ undo
function snapshot() {
  const s = JSON.stringify(st);
  if (s === lastSnap) return;
  if (lastSnap) { undoStack.push({ s: lastSnap, home }); if (undoStack.length > 80) undoStack.shift(); redoStack.length = 0; }
  lastSnap = s;
  if (window.__kit) window.__kit.syncHistory();
}
function restore(json) {
  st = sanitize(JSON.parse(json));
  selRule = Math.min(selRule, Math.max(0, st.rules.length - 1));
  sel = Math.min(sel, Math.max(0, curMaps().length - 1));
  buildAll();
  lastSnap = json;
  const keep = lastSnap; regen(false); lastSnap = keep;
}
// each step keeps the camera its structure was framed with: going back to a differently framed one goes back to its view too
function step(from, to) {
  if (!from.length) return;
  to.push({ s: lastSnap, home }); const e = from.pop(); lastSnap = null; restore(e.s);
  if (e.home && home && homeKey(e.home) !== homeKey(home)) { const k = fitScale(canvas.width / canvas.height); home = Object.assign({}, e.home, { dist: e.home.dist * k / e.home.k, k }); setCam(home); }
  if (window.__kit) window.__kit.syncHistory();
}
function undo() { step(undoStack, redoStack); }
function redo() { step(redoStack, undoStack); }

// ------------------------------------------------------------------ UI helpers
function el(tag, cls, html) {
  const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html;
  if (e.className === 'btns') { const pre = lvSec + '.' + lvPart; queueMicrotask(() => nameButtons(e, pre)); }
  return e;
}
// Steady names for My setup (kit/snicker-kit.js): the panels are rebuilt all the time, a control keeps its name.
let lvSec = '', lvPart = '';
const words = t => t.replace(/[^\p{L}\p{N}+°/% ]+/gu, ' ').replace(/\s+/g, ' ').trim();
const lv = (n, key) => { n.dataset.lv = lvSec + '.' + lvPart + key; };
const named = (n, id, label) => { n.dataset.item = lvSec + '.' + lvPart + id; n.dataset.itemLabel = label; return n; };
function nameButtons(row, pre) {   // a row of buttons is one entry; switches in it keep their own unless they share the row
  const t = [...row.querySelectorAll('button')].filter(b => !b.closest('[data-sk="keep"], .sk-cell')).map(b => words(b.textContent)).filter(Boolean);
  if (!t.length || row.dataset.item || row.closest('.modal')) return;
  t.push(...[...row.querySelectorAll('.chk, .sk-tog .sk-lab')].map(c => words(c.textContent)));
  const l = t.join(', '); row.dataset.item = pre + 'b.' + t[0].toLowerCase().replace(/[^a-z0-9]+/g, '-'); row.dataset.itemLabel = l.length > 60 ? l.slice(0, 58).replace(/,?[^,]*$/, '') + '…' : l;
}
const syncers = [];
function onChange(kind) {
  if (kind === 'live') { lsSet('render', R); ptReset = true; requestRender(); }
  else if (kind === 'map') { renderer.setMapOverlay(curMaps(), sel, placeAff(applied && applied.place)); requestRender(); requestRegen(); refreshChips(); syncScript(); refreshGraph(); if (triEd) { triEd.draw(); refreshTriFields(); } }
  else if (kind === 'regen') { requestRegen(); syncScript(); refreshGraph(); }
  else if (kind === 'save') lsSet('render', R);
}
const getter = obj => () => (typeof obj === 'function' ? obj() : obj);
function slider(parent, obj, key, label, min, max, step, kind, opt = {}) {
  const row = el('div', 'row');
  const lab = el('span', 'lab', label); if (opt.title) row.title = opt.title;
  const rng = el('input'); rng.type = 'range'; rng.min = min; rng.max = max; rng.step = step; rng.dataset.label = label; lv(rng, key);
  if (label.length > 12) row.dataset.wide = '';   // the snicker-kit gives long labels a full-width field
  const num = el('input'); num.type = 'number'; num.step = step;
  const dec = Math.max(0, (String(step).split('.')[1] || '').length);
  const get = getter(obj);
  const sync = () => { const v = get()[key]; rng.value = v; num.value = (+v).toFixed(dec); };
  const set = v => {
    if (!isFinite(v)) return;
    get()[key] = opt.int ? Math.round(v) : v;
    if (opt.after) opt.after(v);
    onChange(kind);
  };
  rng.addEventListener('input', () => { num.value = (+rng.value).toFixed(dec); set(+rng.value); });
  num.addEventListener('change', () => { rng.value = num.value; set(+num.value); });
  row.append(lab, rng, num); parent.append(row);
  sync(); syncers.push(sync);
  return { row, sync };
}
function select(parent, obj, key, label, options, kind, after, opt = {}) {
  const row = el('div', 'row wide'); row.append(el('span', 'lab', label));
  if (opt.title) row.title = opt.title;
  const s = el('select'); s.dataset.label = label; lv(s, key);
  const groups = {}; // a third entry puts the option in an <optgroup>
  options.forEach(o => {
    if (!o[2]) { s.append(new Option(o[1], o[0])); return; }
    if (!groups[o[2]]) { groups[o[2]] = document.createElement('optgroup'); groups[o[2]].label = o[2]; s.append(groups[o[2]]); }
    groups[o[2]].append(new Option(o[1], o[0]));
  });
  const get = getter(obj);
  s.value = String(get()[key]);
  s.addEventListener('change', () => {
    const cur = get()[key];
    get()[key] = typeof cur === 'number' ? +s.value : typeof cur === 'boolean' ? s.value === 'true' : s.value;
    if (after) after(s.value);
    onChange(kind);
  });
  row.append(s); parent.append(row);
  syncers.push(() => { s.value = String(get()[key]); });
  return { row, s };
}
function check(parent, obj, key, label, kind, after) {
  const lab = el('label', 'chk'); const c = el('input'); c.type = 'checkbox'; c.dataset.label = label; lv(c, key);
  if (label.length > 12) lab.dataset.wide = '';
  const get = getter(obj);
  c.checked = !!get()[key];
  c.addEventListener('change', () => { get()[key] = c.checked; if (after) after(c.checked); onChange(kind); });
  lab.append(c, document.createTextNode(' ' + label)); parent.append(lab);
  syncers.push(() => { c.checked = !!get()[key]; });
  return lab;
}
function color(parent, obj, key, label, kind, after) {
  const row = el('div', 'row wide'); row.append(el('span', 'lab', label));
  const c = el('input'); c.type = 'color'; c.dataset.label = label; lv(c, key);
  const get = getter(obj);
  c.value = get()[key];
  c.addEventListener('input', () => { get()[key] = c.value; if (after) after(c.value); onChange(kind); });
  row.append(c); parent.append(row);
  syncers.push(() => { c.value = get()[key]; });
  return row;
}
function text(parent, obj, key, label, kind, after) {
  const row = el('div', 'row wide'); row.append(el('span', 'lab', label));
  const i = el('input'); i.type = 'text'; i.dataset.label = label; lv(i, key);
  const get = getter(obj);
  i.value = get()[key];
  i.addEventListener('change', () => { get()[key] = i.value; if (after) after(i.value); onChange(kind); });
  row.append(i); parent.append(row);
  return row;
}
// a number field (Campfire variation parameters have no fixed range)
function numField(parent, label, get, set, int) {
  const row = el('div', 'row'); row.append(el('span', 'lab', label));
  const inp = el('input', 'cfnum'); inp.type = 'number'; inp.step = int ? '1' : 'any'; inp.value = String(+(+get()).toPrecision(8));
  inp.addEventListener('change', () => { const v = int ? Math.round(+inp.value) : +inp.value; if (isFinite(v)) set(v); else inp.value = String(get()); });
  row.append(inp); parent.append(row); return inp;
}
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let cfMenuWait = false, flameNames = null;
// ---- JWildfire / Campfire flames (engine/campfire.js): chaos mode with Campfire's own iterator
async function openFlame(xml, label, index = 0) {
  let imp;
  flash('Opening the flame…');
  try { imp = await importFlame(xml, index); } catch (e) { alert('Could not open the flame: ' + e.message); return false; }
  const s = clone(st);
  s.mode = 'chaos'; s.chaosRender = 'flame'; s.flame = Object.assign({}, imp.flame, { name: imp.flame.name || label || 'flame' });
  s.maps = imp.maps; s.rules = []; s.name = s.flame.name;
  if (s.colorMode === 'depth') s.colorMode = 'hsv';
  flameNames = imp.info.count > 1 ? imp.info.names : null;
  loadState(s, true);
  // face it as Campfire shows it (x right, y up)
  renderer.cam.yaw = 0; renderer.cam.pitch = 0; renderer.fit(); home = framed(); dirty = camDirty = true;
  const notes = [];
  if (imp.info.layers > 1) notes.push(imp.info.layers + ' layers (the first is editable)');
  if (imp.info.warnings.length) notes.push('not supported: ' + imp.info.warnings.slice(0, 3).join(', '));
  flash('Flame “' + s.flame.name + '”' + (notes.length ? ' — ' + notes.join('; ') : ''));
  return true;
}
// the Map palette's flame variations: every variation of the map's transform with its amount and parameters,
// editable; m.fvars keeps the list once anything is changed (before that it comes from the file)
function buildFlameVars(b) {
  lvPart = 'fv.';
  const cur = () => curMaps()[sel];
  const m = cur(), vars = flameVars(st, m), fromFile = !Array.isArray(m.fvars);
  const own = () => { const mm = cur(); if (!Array.isArray(mm.fvars)) mm.fvars = flameVars(st, mm).map(v => clone(v)); return mm.fvars; };
  const redo = () => { buildMaps(); onChange('map'); };
  b.append(el('div', 'note flamevars', (m.fi != null && m.fi >= 0 ? 'Transform ' + (m.fi + 1) + ' of the flame' + (fromFile ? '' : ' (edited)') : 'A new transform') +
    ' — Campfire’s engine runs these in order; this map’s transform, weight and colour replace the transform’s own.'));
  vars.forEach((v, i) => {
    const head = el('div', 'row wide fvhead');
    head.append(el('span', 'lab', '<b>' + esc(v.name) + '</b>' + (v.priority > 0 ? ' · post' : v.priority < 0 ? ' · pre' : '')));
    const hb = el('div', 'btns');
    if (i > 0) button(hb, '↑', () => { const L = own(); [L[i - 1], L[i]] = [L[i], L[i - 1]]; redo(); }, 'Move up');
    button(hb, '✕', () => { own().splice(i, 1); redo(); }, 'Remove ' + v.name);
    head.append(hb); b.append(head);
    const amtNow = Math.abs(+v.amount || 0), ar = Math.max(2, Math.ceil(amtNow * 1.25));
    slider(b, () => own()[i], 'amount', v.name + ' amount', -ar, ar, 0.001, 'map', { title: 'How much of ' + v.name + ' this transform adds (JWildfire’s variation amount)' });
    const defs = {}; cfParams(CF_PREFIX + v.name).forEach(p => { defs[p.k] = +p.d || 0; });
    const view = {};
    const ps = flameVarParams(v.name, v.params).filter(p => p.kind === 'd' || p.kind === 'i');
    for (const pd of ps) Object.defineProperty(view, pd.name, {
      get: () => { const q = own()[i].params; return typeof q[pd.name] === 'number' ? q[pd.name] : pd.value; },
      set: x => { own()[i].params[pd.name] = x; },
    });
    for (const pd of ps) {
      const int = pd.kind === 'i', d = defs[pd.name] ?? 0, now = +pd.value || 0;
      const r = Math.max(int ? 10 : 2, Math.ceil(Math.abs(d) * 2), Math.ceil(Math.abs(now) * 1.25));
      const lo = int && d >= 0 && now >= 0 ? 0 : -r;
      slider(b, view, pd.name, v.name + ' ' + pd.name, lo, r, int ? 1 : 0.001, 'map', int ? { int: true } : {});
    }
  });
  const row = el('div', 'row wide'); row.append(el('span', 'lab', 'Add variation'));
  row.title = 'Add any of Campfire’s JWildfire variations to this transform';
  row.append(varPickerBox({ menu: () => [{ label: 'Campfire / JWildfire', items: cfMenuItems() }], value: '', title: `M${sel + 1}`, onPick: id => {
    own().push({ name: cfName(id), amount: 1, params: {}, priority: null }); redo();
  } }));
  b.append(row);
  if (m.fi != null && m.fi >= 0 && !fromFile) { const rb = el('div', 'btns'); b.append(rb); button(rb, 'Back to the file’s', () => { delete cur().fvars; redo(); }, 'Use the variations from the .flame again'); }
}
function leaveFlame() { delete st.flame; st.maps.forEach(m => { delete m.fi; delete m.fv; delete m.fvars; }); flameNames = null; buildAll(); regen(false); }
function buildFlameBox(b) {
  lvPart = 'flame.';
  b.append(el('div', 'sub2', 'JWildfire / Campfire flame'));
  const bt = el('div', 'btns'); b.append(bt);
  button(bt, '🔥 Open flame…', () => $('loadflame').click(), 'Open a .flame: chaos mode with Campfire’s own iterator (every variation); its transforms become maps you can move in 3D');
  if (!st.flame) return;
  button(bt, 'Leave flame', leaveFlame, 'Back to Syntaxis’s own chaos game (the maps stay)');
  const box = el('div', 'note flamebox');
  box.innerHTML = `<b>${esc(st.flame.name || 'flame')}</b> · ${st.maps.length} maps${st.mode !== 'chaos' ? ' · <span class="warn">the flame runs in Chaos mode</span>' : ''}<br>Campfire draws the points: every variation, final transforms, xaos and post symmetry. Each map’s 3D transform and weight replace its transform’s own; Colour → Gradient by radius recolours.`;
  b.append(box);
  if (flameNames) {
    const sel2 = el('select'); flameNames.forEach((n, i) => sel2.append(new Option((i + 1) + '. ' + (n || 'unnamed'), i)));
    sel2.value = st.flame.index || 0; sel2.title = 'This file has several flames';
    sel2.addEventListener('change', () => openFlame(st.flame.xml, '', +sel2.value));
    b.append(sel2);
  }
}
function button(parent, label, fn, title) { const b = el('button', null, label); if (title) b.title = title; b.addEventListener('click', fn); parent.append(b); return b; }
function body(id) { const b = $(id).querySelector('.body'); b.innerHTML = ''; lvSec = id.slice(4); lvPart = ''; return b; }
const primOpts = (inherit) => [...(inherit ? [['inherit', 'Inherit']] : []), ...PRIMS.filter(p => !SHAPE_IDS.includes(p.id) || ownSlot(p.id) || primUsed(p.id)).map(p => [p.id, p.label])];
const randColor = () => '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0');

function loadState(s, fit = true) { st = sanitize(s); sel = 0; selRule = 0; scriptDirty = false; scriptHold = false; if (fit && st.iso && st.iso.on) isoView(false);
  buildAll(); regen(fit); }

// Everything back to factory settings: structure, render, scene planes, materials, camera. UI choices
// (theme, panel visibility, confirm mode, open tab) are kept. The structure change is an undo step.
function resetDefaults() {
  if (!confirm('Reset everything to defaults?\n\nThe structure goes back to Simple Start (undo brings it back). Render, scene, material and camera settings are reset.')) return;
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  if (pickingFocus) startPickFocus();
  if (placingLight) { placingLight = false; canvas.style.cursor = ''; }
  R = loadRender({}); lsSet('render', R); renderer.setPlanes(R.planes); selPlane = 'floor';
  Object.assign(renderer.cam, { yaw: 0.7, pitch: 0.45, fov: 40, target: [0, 0, 0] });
  scriptLive = true; lsSet('scriptLive', true);
  loadState(presetState(PRESETS[0]));
  ptReset = true; dirty = camDirty = true; updateStats();
  flash('Everything reset to defaults');
}

// Bring back the last session (as it was when this page opened): structure (an undo step), render, scene, materials,
// animation keys and scene image.
async function resumeLast() {
  const L = lastSession;
  if (!L) { flash('There is no earlier session to resume'); return; }
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  if (pickingFocus) startPickFocus();
  if (placingLight) { placingLight = false; canvas.style.cursor = ''; }
  R = loadRender(L.render || {}); lsSet('render', R); renderer.setPlanes(R.planes); selPlane = 'floor';
  animA = animB = null;
  try { const ab = L.animAB; if (ab) { animA = ab.A ? { st: sanitize(ab.A.st), cam: ab.A.cam } : null; animB = ab.B ? { st: sanitize(ab.B.st), cam: ab.B.cam } : null; lsSet('animAB', ab); } } catch (e) { animA = animB = null; }
  if (lastTexImage && !texImg) {
    try { const bmp = await createImageBitmap(lastTexImage.blob); texImg = bmp; texImgName = lastTexImage.name || 'image'; renderer.setTexture(bmp); } catch (e) { /* unreadable: leave none */ }
  }
  if (lastSceneImage && !sceneImg) {
    try { const bmp = await createImageBitmap(lastSceneImage.blob); sceneImg = bmp; sceneImgName = lastSceneImage.name || 'image'; renderer.setImage(bmp); } catch (e) { /* unreadable: leave none */ }
  }
  loadState(L.state);
  ptReset = true; dirty = camDirty = true; updateStats();
  flash('Resumed the last session' + (L.at ? ' (' + new Date(L.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) + ')' : '') + ' — undo goes back to the fresh start');
}

// ------------------------------------------------------------------ Structure
function buildStructure() {
  const b = body('sec-structure');
  const pr = el('div', 'row wide'); pr.append(el('span', 'lab', 'Preset'));
  const ps = el('select'); ps.dataset.label = 'Preset'; lv(ps, 'preset'); ps.append(new Option('— choose —', ''));
  const groups = [['Start', p => p.group === 'start'], ['Tree', p => !p.group && !p.mode && p.pick !== 'one'], ['Tentacles & vines (random walk)', p => !p.mode && p.pick === 'one'], ['Graph (multi-rule)', p => p.mode === 'graph'], ['Chaos game', p => p.mode === 'chaos'], ['Space groups', p => p.group === 'sg'], ['Hopper crystals (bismuth)', p => p.group === 'hop'], ['Isometric sculptures', p => p.group === 'iso']];
  for (const [label, test] of groups) {
    const og = document.createElement('optgroup'); og.label = label;
    PRESETS.forEach((p, i) => { if (test(p)) og.append(new Option(p.name, i)); });
    ps.append(og);
  }
  ps.addEventListener('change', () => { if (ps.value !== '') loadState(presetState(PRESETS[+ps.value])); ps.value = ''; });
  pr.append(ps); b.append(pr);
  const bt = el('div', 'btns'); b.append(bt);
  button(bt, 'Simple start', () => loadState(presetState(PRESETS[0])), 'One box, one map: the simplest structure to build from');
  if (lastSession) button(bt, '↺ Resume last session', resumeLast, 'Bring back where you left off last time: structure, render, scene, materials, animation keys and scene image (every visit starts fresh)');
  button(bt, 'Randomize', randomize, 'New random structure in the current mode');
  button(bt, 'Mutate', () => {
    const rnd = mulberry32((Math.random() * 1e9) | 0); const j = a => (rnd() * 2 - 1) * a;
    const all = st.mode === 'graph' ? st.rules.flatMap(r => r.maps) : st.maps;
    all.forEach(m => {
      m.tx += j(.08); m.ty += j(.08); m.tz += j(.08);
      if (m.kind === 'invert') { m.ir = Math.max(.05, m.ir * (1 + j(.05))); return; }
      m.rx += j(8); m.ry += j(8); m.rz += j(8); const k = 1 + j(.05); m.sx *= k; m.sy *= k; m.sz *= k;
    });
    buildAll(); regen(false);
  }, 'Nudge every map a little');
  button(bt, 'Looks as pictures…', () => pic.openLooks(), 'Every preset as a picture');
  button(bt, 'Mutation grid…', openVariations, 'Changed copies of this structure to pick from');
  button(bt, 'Fit view', () => { renderer.fit(); dirty = camDirty = true; });

  text(b, st, 'name', 'Name', 'none', () => lsSet('state', st));
  select(b, st, 'mode', 'Mode', [['tree', 'Tree recursion (Structure Synth)'], ['graph', 'Graph IFS (multiple rules)'], ['chaos', 'Chaos game (attractor)']], 'none', v => {
    if (v === 'graph' && !st.rules.length) st.rules = rulesFromMaps(st);
    if (v !== 'graph') selRule = 0;
    sel = 0; buildAll(); regen(true);
  });
  if (st.mode !== 'chaos') {
    slider(b, st, 'depth', 'Depth', 0, 1000, 1, 'regen', { int: true, title: 'Recursion levels (global limit, like EisenScript maxdepth)' });
    if (st.mode === 'tree') {
      select(b, st, 'pick', 'Each step', [['all', 'All maps (branching IFS)'], ['one', 'One random map (tentacles)']], 'regen', () => { buildStructure(); buildMaps(); });
      select(b, st, 'draw', 'Draw', [['leaves', 'Leaves only (fractal)'], ['all', 'Every level (growth)']], 'regen', () => buildStructure());
    }
    if (st.mode === 'graph' || st.draw === 'all') slider(b, st, 'minLevel', 'From level', 0, 200, 1, 'regen', { int: true, title: 'Rules set to “always” start drawing at this level' });
    slider(b, st, 'maxObjects', 'Max objects', 1000, 1000000, 1000, 'regen', { int: true, title: 'Budget — recursion stops at the last level that fits' });
    slider(b, st, 'minSize', 'Min size', 0, 0.2, 0.001, 'regen', { title: 'Branches smaller than this are not grown' });
    slider(b, st, 'jitR', 'Jitter rotate°', 0, 45, 0.5, 'regen');
    slider(b, st, 'jitS', 'Jitter scale', 0, 0.4, 0.005, 'regen');
    slider(b, st, 'seed', 'Seed', 1, 9999, 1, 'regen', { int: true });
    { const rb = el('div', 'btns'); b.append(rb); button(rb, '🎲 Build (new seed)', buildNew, 'A new random seed and a rebuild, like Structure Synth’s Build. Key: B'); }
    b.append(el('div', 'sub2', 'Start copies'));
    slider(b, st, 'copies', 'Copies', 1, 200, 1, 'regen', { int: true, title: 'EisenScript “N * { T } R1”: start N copies, copy i gets the transform below applied i times', after: () => { if ((st.copies > 1) !== (copyRows > 0)) buildStructure(); } });
    copyRows = 0;
    if (st.copies > 1) {
      const cmp = () => st.copyMap; lvPart = 'copy.';
      slider(b, cmp, 'ry', 'Copy rot Y°', -180, 180, 0.5, 'regen'); slider(b, cmp, 'rx', 'Copy rot X°', -180, 180, 0.5, 'regen'); slider(b, cmp, 'rz', 'Copy rot Z°', -180, 180, 0.5, 'regen');
      slider(b, cmp, 'tx', 'Copy move X', -2, 2, 0.005, 'regen'); slider(b, cmp, 'ty', 'Copy move Y', -2, 2, 0.005, 'regen'); slider(b, cmp, 'tz', 'Copy move Z', -2, 2, 0.005, 'regen');
      slider(b, cmp, 's', 'Copy scale', 0.5, 1.5, 0.001, 'regen');
      copyRows = 7; lvPart = '';
      b.append(el('div', 'note', 'With a one-random-map rule every copy grows its own random chain — identical starts still diverge.'));
    }
    if (importNotes.length) {
      const nb = el('div', 'note importnotes', '<b>Imported EisenScript:</b><br>' + importNotes.map(n => '• ' + n).join('<br>'));
      const x = el('button', null, 'Dismiss'); x.addEventListener('click', () => { importNotes = []; buildStructure(); }); nb.append(el('br'), x);
      b.append(nb);
    }
    b.append(el('div', 'note', st.mode === 'graph'
      ? 'Graph IFS: every map calls a rule (its target). Rule 1 is the start rule. Rules can stop at a max depth and hand over to a fallback rule — EisenScript’s “rule A maxdepth N > B”. Edit rules in the Rules tab.'
      : 'Every enabled map is applied to every node, level by level — the IFS version of a Structure Synth rule calling itself.'));
  } else {
    slider(b, st, 'chaosN', 'Points', 1000, 1000000, 1000, 'regen', { int: true, title: 'Primitives placed (the flame renderer keeps iterating on its own)' });
    slider(b, st, 'chaosSize', 'Point size', 0.001, 0.2, 0.001, 'regen');
    slider(b, st, 'seed', 'Seed', 1, 9999, 1, 'regen', { int: true });
    { const rb = el('div', 'btns'); b.append(rb); button(rb, '🎲 Build (new seed)', buildNew, 'A new random seed and a rebuild, like Structure Synth’s Build. Key: B'); }
    select(b, st, 'chaosRender', 'Render as', [['prims', 'Primitives (solid)'], ['flame', 'Flame density (glow)']], 'none', () => { buildRender(); buildMaps(); buildTabs(); regen(false); });
    b.append(el('div', 'note', 'Random iteration: maps are picked by weight and may be bent by a flame-style variation. Flame density renders the attractor progressively, like a 3D flame fractal.'));
  }
  buildFlameBox(b); lvPart = '';
  if (usesInversion(st)) b.append(el('div', 'note', 'Sphere inversions present: maps compose in world (Möbius) order and an inversion is never applied twice in a row.'));
  buildPlacement(b);
}

// Placement: move / turn / scale the finished structure as a whole (after it is grown, so depth, min size and
// the shape of the structure don't change). Renderers, planes, lights, the solid mesh and every export follow it.
function buildPlacement(b) {
  b.append(el('div', 'sub2', 'Placement (whole structure)')); lvPart = 'place.';
  const pl = () => st.place;
  slider(b, pl, 'ry', 'Turn Y°', -180, 180, 0.5, 'regen'); slider(b, pl, 'rx', 'Turn X°', -180, 180, 0.5, 'regen'); slider(b, pl, 'rz', 'Turn Z°', -180, 180, 0.5, 'regen');
  slider(b, pl, 's', 'Scale', 0.1, 5, 0.005, 'regen', { title: 'Matters for exports (GLB, OBJ, STL size) — the camera, floor and walls follow the structure' });
  slider(b, pl, 'tx', 'Move X', -10, 10, 0.005, 'regen'); slider(b, pl, 'ty', 'Move Y', -10, 10, 0.005, 'regen'); slider(b, pl, 'tz', 'Move Z', -10, 10, 0.005, 'regen');
  const r = el('div', 'btns'); b.append(r);
  const turn = k => { st.place[k] = ((st.place[k] + 90 + 180) % 360 + 360) % 360 - 180; buildStructure(); regen(true); }; // explicit: applies now
  button(r, '+90° X', () => turn('rx'), 'Tip it forward a quarter turn'); button(r, '+90° Y', () => turn('ry')); button(r, '+90° Z', () => turn('rz'), 'Tip it sideways a quarter turn');
  const r2 = el('div', 'btns'); b.append(r2);
  button(r2, 'Stand on floor', () => {
    regen(false); // take any pending edits first, so the bounds are the structure you see next
    if (!result || !result.count) return;
    const bb = result.bounds, P = st.place;
    P.ty -= bb.min[1]; P.tx -= bb.center[0]; P.tz -= bb.center[2];
    const r6 = v => +v.toFixed(6); P.tx = r6(P.tx); P.ty = r6(P.ty); P.tz = r6(P.tz);
    buildStructure(); regen(true); flash('Lowest point at y = 0, centred on the origin');
  }, 'Put the lowest point at y = 0 and centre it on x and z — the origin exported models are placed by');
  button(r2, 'Reset placement', () => { st.place = { tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, s: 1 }; buildStructure(); regen(true); });
  b.append(el('div', 'note', 'The floor and walls follow the structure wherever it goes; placement sets which way is up and where the origin and size are in exported models.'));
}

let copyRows = 0, importNotes = [];

function randomize() {
  const rnd = mulberry32((Math.random() * 1e9) | 0);
  const s = clone(st); s.name = 'Random'; s.seed = 1 + Math.floor(rnd() * 9999);
  if (s.mode === 'graph') {
    const nr = 2 + Math.floor(rnd() * 2);
    s.rules = [];
    for (let r = 0; r < nr; r++) {
      const maps = randomMaps(rnd, 2 + Math.floor(rnd() * 2)).map(m => Object.assign(m, { target: Math.floor(rnd() * nr) }));
      s.rules.push(RULE('R' + (r + 1), { draw: rnd() < .5 ? 'always' : 'leaf', prim: r === 0 ? 'inherit' : PRIMS[Math.floor(rnd() * 8)].id, colorOn: r > 0 && rnd() < .5, color: randColor() }, maps));
    }
    s.depth = 7;
  } else {
    s.maps = randomMaps(rnd);
    if (s.mode === 'tree') { const n = s.maps.length; s.depth = Math.max(2, Math.min(9, Math.floor(Math.log(60000) / Math.log(n)))); }
  }
  loadState(s);
}

// ------------------------------------------------------------------ Rules (graph)
function buildRules() {
  const sec = $('sec-rules');
  sec.hidden = st.mode !== 'graph';
  const b = body('sec-rules');
  if (st.mode !== 'graph') return;
  if (selRule >= st.rules.length) selRule = 0;
  graphHost = named(el('div', 'rgraph-host'), 'graph', 'Rule graph'); b.append(graphHost);
  const gb = el('div', 'btns'); b.append(gb);
  button(gb, '⤢ Expand graph', openGraph, 'Large rule graph');
  gb.append(el('span', 'note', 'click to edit · drag rule→rule adds a map'));
  refreshGraph();
  const chips = named(el('div', 'maplist'), 'list', 'The rules'); b.append(chips);
  st.rules.forEach((r, i) => {
    const c = el('span', 'chip' + (i === selRule ? ' sel' : ''));
    const sw = el('span', 'sw'); sw.style.background = r.colorOn ? r.color : '#888'; c.append(sw, document.createTextNode((i === 0 ? '▶ ' : '') + (r.name || 'R' + (i + 1))));
    c.addEventListener('click', () => { selRule = i; sel = 0; buildRules(); buildMaps(); renderer.setMapOverlay(curMaps(), sel, placeAff(applied && applied.place)); requestRender(); });
    chips.append(c);
  });
  const bt = el('div', 'btns'); b.append(bt);
  button(bt, '+ Rule', () => { st.rules.push(RULE('R' + (st.rules.length + 1), { draw: 'leaf' }, [])); selRule = st.rules.length - 1; sel = 0; buildRules(); buildMaps(); onChange('map'); });
  button(bt, 'Duplicate', () => { const r = clone(st.rules[selRule]); r.name += 'b'; st.rules.push(r); selRule = st.rules.length - 1; buildRules(); buildMaps(); onChange('map'); });
  button(bt, 'Delete', () => {
    if (st.rules.length <= 1) return;
    const k = selRule;
    st.rules.splice(k, 1);
    st.rules.forEach((r, ri) => {
      r.maps.forEach(m => { if (m.target === k) m.target = ri; else if (m.target > k) m.target--; });
      if (r.fallback === k) r.fallback = -1; else if (r.fallback > k) r.fallback--;
    });
    selRule = Math.max(0, k - 1); sel = 0; buildRules(); buildMaps(); onChange('map');
  });
  button(bt, '▶ Make start', () => {
    if (selRule === 0) return;
    const k = selRule, swap = t => (t === k ? 0 : t === 0 ? k : t);
    [st.rules[0], st.rules[k]] = [st.rules[k], st.rules[0]];
    st.rules.forEach(r => { r.maps.forEach(m => { m.target = swap(m.target); }); if (r.fallback >= 0) r.fallback = swap(r.fallback); });
    selRule = 0; buildRules(); buildMaps(); onChange('map');
  }, 'Make this the rule the structure starts from');
  const cur = () => st.rules[selRule];
  text(b, cur, 'name', 'Name', 'regen', () => { buildRules(); buildMaps(); });
  select(b, cur, 'pick', 'Each visit', [['all', 'All maps (branching)'], ['one', 'One random map (by weight)']], 'regen', () => buildMaps());
  select(b, cur, 'draw', 'Draw', [['leaf', 'Leaves only (when it stops)'], ['always', 'Always (every visit)'], ['never', 'Never (invisible)']], 'regen');
  select(b, cur, 'prim', 'Primitive', primOpts(true), 'regen');
  select(b, cur, 'material', 'Material', MATERIALS, 'regen', null, { title: 'Material for everything this rule draws (wins over map materials and the shape table)' });
  select(b, cur, 'thin', 'Thin axes', [['', 'None (scale with cell)'], ['y', 'Y — panel'], ['yz', 'Y+Z — bar along X'], ['xz', 'X+Z — bar along Y'], ['xy', 'X+Y — bar along Z']], 'regen', () => buildRules(), { title: 'Keep these axes at a fixed world thickness, however stretched the cell is — for frames and panes' });
  if (cur().thin) slider(b, cur, 'thick', 'Thickness', 0.001, 0.2, 0.001, 'regen');
  slider(b, cur, 'shapeScale', 'Shape ×', 0.05, 4, 0.01, 'regen', { title: 'Multiplies the global shape scale for this rule' });
  slider(b, cur, 'shapeStretch', 'Stretch Y ×', 0.05, 8, 0.01, 'regen', { title: 'Multiplies the global Y stretch for this rule' });
  slider(b, cur, 'maxDepth', 'Max depth', 0, 100, 1, 'regen', { int: true, title: 'How many times this rule may call itself in a row (0 = no limit)' });
  select(b, cur, 'fallback', 'Then', [[-1, 'Stop'], ...st.rules.map((r, i) => [i, '→ ' + (r.name || 'R' + (i + 1))])], 'regen');
  const cc = el('div', 'btns'); b.append(cc);
  check(cc, cur, 'colorOn', 'Set colour on entry', 'regen', () => buildRules());
  if (cur().colorOn) color(b, cur, 'color', 'Entry colour', 'regen');
  b.append(el('div', 'note', 'Maps belong to the selected rule — edit them in the Maps tab. Each map’s “Calls rule” sets where the recursion goes next.'));
}

// ------------------------------------------------------------------ Maps
let chipsBox = null;
function refreshChips() {
  if (!chipsBox) return;
  chipsBox.innerHTML = '';
  const maps = curMaps();
  maps.forEach((m, i) => {
    const c = el('span', 'chip' + (i === sel ? ' sel' : '') + (m.on ? '' : ' off'));
    const sw = el('span', 'sw'); sw.style.background = m.color;
    if (m.kind === 'invert') sw.style.borderRadius = '50%';
    let label = 'M' + (i + 1);
    if (st.mode === 'graph') { const t = st.rules[m.target]; label += '→' + (t ? t.name : '?'); }
    c.append(sw, document.createTextNode(label));
    c.addEventListener('click', () => { sel = i; buildMaps(); renderer.setMapOverlay(curMaps(), sel, placeAff(applied && applied.place)); requestRender(); });
    chipsBox.append(c);
  });
}
// ------------------------------------------------------------------ triangle editor (Campfire-style)
// One persistent box, moved into the Maps panel on every rebuild, so a drag is never cut off by a rebuild.
// the editing grid (Campfire's): an editor setting kept in the browser, not in the structure
const triGrid = Object.assign({}, GRID_DEFAULTS, lsGet('triGrid', {}));
let triGridBox = null;
function buildTriGrid() {
  lvSec = 'maps'; lvPart = 'tg.';
  const box = triGridBox; box.innerHTML = '';
  const G = triGrid, upd = () => { lsSet('triGrid', G); triEd.draw(); };
  const top = el('div', 'btns'); box.append(top);
  check(top, G, 'on', 'Grid', 'none', () => { upd(); buildTriGrid(); });
  check(top, G, 'snap', 'Snap', 'none', () => { upd(); buildTriGrid(); });
  top.lastChild.title = 'Dragged corners (or the whole triangle, by its O corner) snap to the grid; rotating snaps to its angles, scaling to its spacing. Hold Alt to drag freely.';
  if (!G.on) return;
  select(box, G, 'type', 'Grid type', GRID_TYPES.filter(t => t[0] !== 'golden'), 'none', () => { upd(); buildTriGrid(); });
  const uses = k => GRID_USES[k].includes(G.type), after = { after: upd };
  if (uses('size')) slider(box, G, 'size', 'Grid size', 0.05, 4, 0.05, 'none', after);
  if (uses('sub')) slider(box, G, 'sub', 'Subdivisions', 1, 10, 1, 'none', { int: true, after: upd });
  if (uses('spokes')) slider(box, G, 'spokes', 'Spokes', 4, 72, 1, 'none', { int: true, after: upd });
  if (uses('angle')) slider(box, G, 'angle', 'Grid angle°', -180, 180, 1, 'none', after);
  slider(box, G, 'opacity', 'Grid opacity', 0.05, 1, 0.01, 'none', after);
  if (G.snap) slider(box, G, 'strength', 'Snap strength', 0, 1, 0.01, 'none', after);
}
let triEd = null, triBox = null, triFields = null, triRows = [], triMapsRef = null, triHadMat = null, triNeedRebuild = false;
function triSelect(i) {
  sel = i; refreshChips(); renderer.setMapOverlay(curMaps(), sel, placeAff(applied && applied.place)); requestRender();
  triEd.draw(); triNeedRebuild = true; // the rest of the panel follows when the pointer is released
}
function triChanged(final) {
  syncers.forEach(f => f()); onChange('map');
  if (final) { const m = curMaps()[sel]; if (!!(m && m.mat) !== triHadMat) buildMaps(); }
}
function refreshTriFields() {
  const m = curMaps()[sel];
  if (!triFields || !m || m.kind === 'invert') return;
  const A = affFromMap(m);
  for (const [inp, get] of triRows) if (document.activeElement !== inp) inp.value = (+get(A)).toFixed(4);
}
function buildTriFields() {
  lvSec = 'maps'; lvPart = 'tri.';
  triFields.innerHTML = ''; triRows = [];
  const m = curMaps()[sel];
  if (!m || m.kind === 'invert') { triFields.append(el('div', 'note', m ? 'Inversions show as dashed circles; edit them with the sliders.' : '')); return; }
  const [a, bb] = PLANES[triState.plane], an = 'xyz'[a], bn = 'xyz'[bb];
  triFields.append(el('span'), el('span', 'h', an), el('span', 'h', bn));
  const rows = [[an.toUpperCase(), A => A[3 * a + a], A => A[3 * a + bb], (L, t, v, w) => { L[3 * a + a] = v; L[3 * a + bb] = w; }],
    [bn.toUpperCase(), A => A[3 * bb + a], A => A[3 * bb + bb], (L, t, v, w) => { L[3 * bb + a] = v; L[3 * bb + bb] = w; }],
    ['O', A => A[9 + a], A => A[9 + bb], (L, t, v, w) => { t[a] = v; t[bb] = w; }]];
  for (const [lab, g1, g2, put] of rows) {
    triFields.append(el('span', 'h', lab));
    const ins = [g1, g2].map(g => { const inp = el('input'); inp.type = 'number'; inp.step = 0.01; triFields.append(inp); triRows.push([inp, g]); return inp; });
    for (const inp of ins) inp.addEventListener('change', () => {
      const v = parseFloat(ins[0].value), w = parseFloat(ins[1].value);
      if (!isFinite(v) || !isFinite(w)) return;
      const B = triEd.base(sel); put(B.L, B.t, v, w); triEd.apply(sel, B.L, B.t); triEd.draw(); triChanged(true);
    });
  }
  refreshTriFields();
}
function mountTriBox(parent) {
  if (!triBox) {
    triBox = document.createElement('details'); triBox.className = 'tribox'; triBox.open = lsGet('triOpen', true);
    const sum = document.createElement('summary'); sum.textContent = 'Triangles'; triBox.append(sum);
    const bar = el('div', 'tribar');
    const seg = (items, key, after) => {
      const sp = el('span', 'seg');
      for (const [v, l, t] of items) {
        const bt = el('button', triState[key] === v ? 'on' : null, l); if (t) bt.title = t;
        bt.addEventListener('click', () => { triState[key] = v; sp.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === bt)); if (after) after(); });
        sp.append(bt);
      }
      return sp;
    };
    bar.append(seg([['XY', 'XY', 'Front: x right, y up'], ['YZ', 'YZ', 'Side: y right, z up'], ['ZX', 'ZX', 'Top: x right, z up']], 'plane', () => { triEd.fit(); buildTriFields(); }));
    bar.append(seg([['move', 'Move'], ['rotate', 'Rotate'], ['scale', 'Scale']], 'mode'));
    button(bar, 'Fit', () => triEd.fit(), 'Fit all triangles in view (or double-click)');
    triBox.append(bar);
    const cv = el('canvas', 'tricanvas'); triBox.append(cv);
    triBox.append(el('div', 'trihint', coarse
      ? 'drag corners / inside · two fingers pan · pinch zoom · double-tap fits'
      : 'corners reshape (O moves the origin) · inside: drag mode · right-drag rotates · wheel on the selected one scales · drag empty space pans · wheel zooms · double-click fits · Alt: no snapping'));
    const ops = el('div', 'btns small');
    for (const [o, l, t] of [['rotL', '⟲ 15°'], ['rotR', '⟳ 15°'], ['up', '×1.1'], ['down', '×0.9'], ['flipX', 'Flip H', 'Mirror the first axis'], ['flipY', 'Flip V', 'Mirror the second axis'], ['reset', 'Reset', 'Identity: no move, rotation or scale']]) button(ops, l, () => triEd.op(o), t);
    triBox.append(ops);
    triFields = el('div', 'affine'); triBox.append(triFields);
    triGridBox = el('div', 'trigrid'); triBox.append(triGridBox);
    triBox.addEventListener('toggle', () => { lsSet('triOpen', triBox.open); if (triBox.open) { triState.fitted = false; triEd.resize(); } });
    parent.append(triBox);
    triEd = new TriEditor(cv, { maps: () => curMaps(), sel: () => sel, select: triSelect, mapOf: i => curMaps()[i], changed: triChanged,
      idle: () => { if (triNeedRebuild) { triNeedRebuild = false; buildMaps(); } }, grid: () => triGrid });
    buildTriGrid();
  } else parent.append(triBox);
  const maps = curMaps(), m = maps[sel];
  triHadMat = !!(m && m.mat);
  if (maps !== triMapsRef) { triMapsRef = maps; if (triBox.open) triEd.fit(); } // another rule or a new structure
  else triEd.draw();
  buildTriFields();
}
function buildMaps() {
  let b = body('sec-maps');
  if (st.hop && st.hop.on) b.append(el('div', 'note warn', 'A <b>hopper crystal</b> is growing in place of the maps (Hopper section). The maps are kept; turn the hopper off to use them again.'));
  if (st.iso && st.iso.on) b.append(el('div', 'note warn', 'An <b>isometric sculpture</b> is built in place of the maps (Isometric section). The maps are kept; turn it off to use them again.'));
  const maps = curMaps();
  if (sel >= maps.length) sel = Math.max(0, maps.length - 1);
  if (st.mode === 'graph') b.append(el('div', 'note', `Maps of rule <b>${st.rules[selRule].name}</b>`));
  chipsBox = named(el('div', 'maplist'), 'list', 'The maps'); b.append(chipsBox); refreshChips();
  const bk = el('select', 'blockpick'); bk.title = 'Insert a ready-made pattern of maps'; bk.dataset.label = 'Building block'; lv(bk, 'block');
  bk.append(new Option('＋ Add a building block…', ''));
  for (const grp of [...new Set(BLOCKS.map(x => x.group))]) {
    if (st.mode === 'chaos' && grp.startsWith('Fill')) continue;
    const og = document.createElement('optgroup'); og.label = grp + (grp.startsWith('Fill') && st.mode !== 'graph' ? ' — switches to Graph mode' : '');
    BLOCKS.filter(x => x.group === grp).forEach(x => og.append(new Option(x.label, x.id)));
    bk.append(og);
  }
  bk.addEventListener('change', () => insertBlock(bk.value));
  b.append(bk);
  const bt = el('div', 'btns'); b.append(bt);
  button(bt, '+ Add', () => { maps.push(M({ tx: .3, s: .5, color: randColor(), target: selRule })); sel = maps.length - 1; buildMaps(); onChange('map'); });
  button(bt, '+ Inversion', () => { maps.push(M({ kind: 'invert', tx: 1.2, ir: .8, s: 1, color: randColor(), target: selRule })); sel = maps.length - 1; buildMaps(); onChange('map'); buildStructure(); }, 'Add a sphere-inversion map');
  button(bt, 'Duplicate', () => { if (!maps.length) return; maps.splice(sel + 1, 0, clone(maps[sel])); sel++; buildMaps(); onChange('map'); });
  button(bt, 'Delete', () => { if (!maps.length || (maps.length <= 1 && st.mode !== 'graph')) return; maps.splice(sel, 1); sel = Math.max(0, sel - 1); buildMaps(); onChange('map'); buildStructure(); });
  button(bt, 'Random', () => {
    if (!maps.length) return;
    const rnd = mulberry32((Math.random() * 1e9) | 0); const nm = randomMaps(rnd, 1)[0];
    maps[sel] = Object.assign(nm, { color: maps[sel].color, target: maps[sel].target }); buildMaps(); onChange('map');
  }, 'Randomize this map');
  const ov = el('div', 'btns'); b.append(ov);
  check(ov, R, 'showMaps', 'Show maps in view', 'live', () => renderer.setMapOverlay(curMaps(), sel, placeAff(applied && applied.place)));
  mountTriBox(b);
  // the selected map's settings have their own section (a second palette beside Maps)
  b = body('sec-map');
  if (maps.length) b.append(el('div', 'note', `Settings for <b>M${sel + 1}</b> — pick another map in Maps.`));
  if (!maps.length) { b.append(el('div', 'note', 'This rule has no maps — it only draws (a terminal rule).')); return; }
  const cur = () => curMaps()[sel];
  const inv = cur().kind === 'invert';
  const top = el('div', 'btns'); b.append(top);
  check(top, cur, 'on', 'Enabled', 'map');
  select(b, cur, 'kind', 'Type', [['affine', 'Affine { x y z rx ry rz s }'], ['invert', 'Sphere inversion']], 'map', () => { buildMaps(); buildStructure(); });
  if (st.mode === 'graph') select(b, cur, 'target', 'Calls rule', st.rules.map((r, i) => [i, r.name || 'R' + (i + 1)]), 'map');
  if (inv) {
    b.append(el('div', 'sub2', 'Mirror sphere'));
    slider(b, cur, 'tx', 'Centre X', -4, 4, 0.005, 'map');
    slider(b, cur, 'ty', 'Centre Y', -4, 4, 0.005, 'map');
    slider(b, cur, 'tz', 'Centre Z', -4, 4, 0.005, 'map');
    slider(b, cur, 'ir', 'Radius', 0.01, 4, 0.005, 'map');
    b.append(el('div', 'note', 'x → c + r²(x − c)/|x − c|². Everything outside the mirror is folded inside it; spheres stay spheres. Shapes that contain the centre are skipped.'));
  } else {
    const hasMat = !!cur().mat;
    const top2 = el('div', 'btns'); b.append(top2);
    if (!hasMat) check(top2, cur, 'lock', 'Uniform scale', 'none', v => { if (v) { const mm = cur(); mm.sy = mm.sz = mm.sx; syncers.forEach(f => f()); onChange('map'); } });
    b.append(el('div', 'sub2', 'Translate'));
    slider(b, cur, 'tx', 'X', -2, 2, 0.005, 'map', { after: () => triEd && triEd.draw() });
    slider(b, cur, 'ty', 'Y', -2, 2, 0.005, 'map', { after: () => triEd && triEd.draw() });
    slider(b, cur, 'tz', 'Z', -2, 2, 0.005, 'map', { after: () => triEd && triEd.draw() });
    if (hasMat) {
      b.append(el('div', 'sub2', 'Own matrix (shear)'));
      const M9 = cur().mat, fx = v => (+v).toFixed(3);
      b.append(el('div', 'note', `This map is sheared (a triangle corner was dragged off square, or the script has an <b>m</b> matrix), so it keeps its own matrix and the rotate/scale sliders are off:<br><code>${[0, 1, 2].map(i => `${fx(M9[i])} ${fx(M9[3 + i])} ${fx(M9[6 + i])}`).join('<br>')}</code>`));
      const rb = el('div', 'btns'); b.append(rb);
      button(rb, 'Remove shear', () => {
        const mm = cur(), d = decomposeLinear(mm.mat);
        delete mm.mat;
        Object.assign(mm, { rx: +d.rx.toFixed(3), ry: +d.ry.toFixed(3), rz: +d.rz.toFixed(3), sx: +d.sx.toFixed(5), sy: +d.sy.toFixed(5), sz: +d.sz.toFixed(5) });
        mm.lock = mm.sx === mm.sy && mm.sy === mm.sz;
        buildMaps(); onChange('map');
      }, 'Back to translate · rotate · scale: keeps each axis’s length and the nearest rotation');
    } else {
    b.append(el('div', 'sub2', 'Rotate (°)'));
    slider(b, cur, 'rx', 'X', -180, 180, 0.5, 'map');
    slider(b, cur, 'ry', 'Y', -180, 180, 0.5, 'map');
    slider(b, cur, 'rz', 'Z', -180, 180, 0.5, 'map');
    b.append(el('div', 'sub2', 'Scale'));
    const lockAfter = v => { const mm = cur(); if (mm.lock) { mm.sx = mm.sy = mm.sz = v; syncers.forEach(f => f()); } };
    slider(b, cur, 'sx', 'X', -1.2, 1.2, 0.0025, 'map', { after: lockAfter });
    slider(b, cur, 'sy', 'Y', -1.2, 1.2, 0.0025, 'map', { after: lockAfter });
    slider(b, cur, 'sz', 'Z', -1.2, 1.2, 0.0025, 'map', { after: lockAfter });
    b.append(el('div', 'note', 'Order: translate · rotate X·Y·Z · scale — exactly EisenScript’s { x y z rx ry rz s }. Negative scale mirrors.'));
    }
  }
  b.append(el('div', 'sub2', st.mode === 'chaos' ? 'Iteration' : 'Branching'));
  if (st.mode !== 'chaos') {
    const one = st.mode === 'graph' ? (st.rules[selRule] || {}).pick === 'one' : st.pick === 'one';
    if (one) slider(b, cur, 'w', 'Weight', 0, 4, 0.01, 'map', { title: 'Chance of this map being the one picked (relative)' });
    slider(b, cur, 'p', 'Branch prob.', 0, 1, 0.01, 'map', { title: 'Chance this branch grows at each node' });
    select(b, cur, 'prim', 'Primitive', primOpts(true), 'map');
    select(b, cur, 'material', 'Material', MATERIALS, 'map', null, { title: 'Material from this branch on (until another map or rule sets one)' });
  } else {
    slider(b, cur, 'w', 'Weight', 0, 1, 0.005, 'map', { title: 'How often the chaos game picks this map' });
    if (st.chaosRender !== 'flame') select(b, cur, 'material', 'Material', MATERIALS, 'map', null, { title: 'Points take the material of the last map that set one (Inherit keeps the previous), as they take colour; wins over the shape table and Default' });
  }
  const flameMap = st.mode === 'chaos' && st.flame && !inv;
  if (flameMap) {
    b.append(el('div', 'sub2', 'Flame variations'));
    buildFlameVars(b); lvPart = '';
  }
  if (!inv && !flameMap) {
    b.append(el('div', 'sub2', 'Variation (bend)'));
    // the first variation lives on the map (vari, vamt, vp); more stack after it in m.vx, each bending the point the one
    // before it made, blended by its own amount
    const varBlock = (k, vs) => {
      if (k) {
        const head = el('div', 'row wide fvhead'); head.append(el('span', 'lab', `<b>Variation ${k + 1}</b>`)); head.title = 'Bends the point the variations above made';
        const hb = el('div', 'btns');
        button(hb, '↑', () => { const X = cur().vx; if (k === 1) { const m0 = cur(), a = { vari: m0.vari, vamt: m0.vamt, vp: m0.vp }; Object.assign(m0, { vari: X[0].vari, vamt: X[0].vamt }); if (X[0].vp) m0.vp = X[0].vp; else delete m0.vp; X[0] = a; if (!a.vp) delete a.vp; } else [X[k - 2], X[k - 1]] = [X[k - 1], X[k - 2]]; buildMaps(); onChange('map'); }, 'Move up');
        button(hb, '✕', () => { const X = cur().vx; X.splice(k - 1, 1); if (!X.length) delete cur().vx; buildMaps(); onChange('map'); }, 'Remove this variation');
        head.append(hb); b.append(head);
      }
      { // Campfire-style picker: search box + big list (desktop) or full-screen sheet (phones)
        const row = el('div', 'row wide'); row.append(el('span', 'lab', 'Variation'));
        row.title = 'Flame-style nonlinear warp applied after this map’s transform. Structure warps suit buildings and towers; boxfold and spherefold are the Mandelbox folds.';
        // chaos mode also lists Campfire's 1000+ JWildfire variations (loaded on demand)
        // Tree / Graph: the ones tested deterministic and smooth (engine/cf-smooth.js); the rest are greyed with why
        // (loaded the first time the list opens, then added to it)
        const menu = () => {
          if (!cfReady()) return [...VAR_MENU, { label: 'Campfire / JWildfire — loading…', items: [] }];
          const items = st.mode === 'chaos' ? cfMenuItems() : cfMenuItems().map(v => { const r = cfTreeReason(v.id); return r ? Object.assign({}, v, { off: r }) : v; });
          return [...VAR_MENU, { label: st.mode === 'chaos' ? 'Campfire / JWildfire' : `Campfire / JWildfire (${cfTreeCount()} smooth ones here)`, items }];
        };
        const onOpen = () => { if (!cfReady() && !cfMenuWait) { cfMenuWait = true; loadCampfire().then(() => { refreshVarPicker(); if (isCf(vs().vari)) buildMaps(); }, () => { cfMenuWait = false; }); } };
        row.append(varPickerBox({ menu, onOpen, value: vs().vari || 'linear', title: `M${sel + 1}` + (k ? ` · variation ${k + 1}` : ''), onPick: id => {
          const mm = vs(); if (mm.vari === id) return;
          mm.vari = id; delete mm.vp;
          if (id !== 'linear' && !(mm.vamt > 0)) mm.vamt = 0.5; // a pick should show something
          buildMaps(); onChange('map');
        } }));
        b.append(row);
      }
      slider(b, vs, 'vamt', k ? `Var. ${k + 1} amount` : 'Var. amount', 0, 1, 0.01, 'map', { title: k ? 'How much of this variation bends the result of the ones above' : '0 = plain affine map, 1 = full variation' });
      if (!cfReady() && isCf(vs().vari)) b.append(el('div', 'note', 'Loading Campfire’s 1000+ JWildfire variations…'));
      const V = VAR_BY_ID[vs().vari];
      if (isCf(vs().vari)) {
        // a Campfire variation: its own parameters (m.vp keeps the changed ones by name)
        const ps = cfParams(vs().vari);
        // sliders like every other control. Campfire gives no ranges, so each one spans its default (and its current
        // value) with room to spare; the number box still takes anything typed past the ends.
        const view = {};
        for (const pd of ps) Object.defineProperty(view, pd.k, {
          get: () => { const vp = vs().vp; return vp && typeof vp[pd.k] === 'number' ? vp[pd.k] : pd.d; },
          set: v => { const mm = vs(); (mm.vp || (mm.vp = {}))[pd.k] = v; },
        });
        for (const pd of ps) {
          const int = pd.kind === 'i', d = +pd.d || 0, now = +view[pd.k] || 0;
          const r = Math.max(int ? 10 : 2, Math.ceil(Math.abs(d) * 2), Math.ceil(Math.abs(now) * 1.25));
          const lo = int && d >= 0 && now >= 0 ? 0 : -r;
          slider(b, view, pd.k, (k ? (k + 1) + ' · ' : '') + pd.label, lo, r, int ? 1 : 0.001, 'map', int ? { int: true } : {});
        }
        const rb = el('div', 'btns'); b.append(rb);
        if (ps.length) button(rb, 'Defaults', () => { delete vs().vp; buildMaps(); onChange('map'); }, 'Back to the variation’s defaults');
        const why = st.mode !== 'chaos' ? (cfTreeReason(vs().vari) || (cfReady() && !cfTreeOk(vs().vari, vs().vp) ? 'random or not finite with these parameters' : '')) : '';
        b.append(el('div', 'note', 'A JWildfire variation run by Campfire’s engine (2D ones keep Z). Var. amount blends it in as with the variations above.' + (why ? ` <span class="warn">Not in ${st.mode === 'graph' ? 'Graph' : 'Tree'} mode (${esc(why)}): here the map acts as linear.</span>` : '')));
      } else if (V && V.params.length) {
        // parameters: m.vp keeps only what was changed; a view object shows defaults for the rest
        const view = {};
        for (const pd of V.params) Object.defineProperty(view, pd.k, {
          get: () => { const vp = vs().vp; return vp && typeof vp[pd.k] === 'number' ? vp[pd.k] : pd.d; },
          set: v => { const mm = vs(); (mm.vp || (mm.vp = {}))[pd.k] = v; },
        });
        for (const pd of V.params) slider(b, view, pd.k, (k ? (k + 1) + ' · ' : '') + pd.label, pd.min, pd.max, pd.step, 'map', pd.step >= 1 ? { int: true } : {});
        if (V.note) b.append(el('div', 'note', V.note));
        const rb = el('div', 'btns'); b.append(rb);
        button(rb, 'Defaults', () => { delete vs().vp; buildMaps(); onChange('map'); }, `Reset the ${V.id} parameters`);
      }
    };
    varBlock(0, cur);
    (cur().vx || []).forEach((_, i) => varBlock(i + 1, () => cur().vx[i]));
    { const ab = el('div', 'btns'); b.append(ab);
      button(ab, '＋ Add variation', () => { const mm = cur(); (mm.vx || (mm.vx = [])).push({ vari: 'linear', vamt: 0.5 }); buildMaps(); onChange('map'); }, 'Stack another variation after these: it bends the point the ones above made'); }
    if (st.mode !== 'chaos') b.append(el('div', 'note', 'The warp acts in this map’s parent frame and compounds down the levels; each copy is bent as a whole, so curves show across many small pieces. Not exported to EisenScript.'));
  }
  b.append(el('div', 'sub2', 'Colour'));
  color(b, cur, 'color', 'Map colour', 'map');
  slider(b, cur, 'hue', 'Hue shift', -60, 60, 0.5, 'map');
  slider(b, cur, 'sat', 'Saturation ×', 0, 2, 0.01, 'map');
  slider(b, cur, 'bri', 'Brightness ×', 0, 1.5, 0.005, 'map');
  if (st.mode !== 'chaos' && st.colorMode === 'hsv') {
    slider(b, cur, 'cb', 'Blend to colour', 0, 0.2, 0.001, 'map', { title: 'Adds this much blend strength toward the map colour each step; mixed in when drawn (EisenScript “blend”)' });
    const sc = el('div', 'btns'); b.append(sc);
    check(sc, cur, 'setc', 'Set map colour (EisenScript “color”)', 'map', () => { if (cur.setc && cur.rndc) { cur.rndc = false; buildMaps(); } });
    check(sc, cur, 'rndc', 'Random colour (“color random”)', 'map', () => { if (cur.rndc && cur.setc) cur.setc = false; buildMaps(); buildColour(); });
    if (cur.rndc) b.append(el('div', 'note', 'Each copy made by this map takes a colour from the colour pool (Colour tab), then this map’s hue / sat / bright.'));
  }
}

// ------------------------------------------------------------------ Shape / Colour
// The material table lists the shapes in use; rebuild only when that set changes (not mid-drag).
let usedShapesKey = '';
function usedShapes() { const u = result ? result.groups.map((g, i) => (g.length ? i : -1)).filter(i => i >= 0) : []; if (solidMesh) u.push(SOLID_SLOT); return u; }
function refreshShapeIfUsedChanged() { const k = usedShapes().join(','); if (k !== usedShapesKey) buildShape(); }
function buildShape() {
  const b = body('sec-shape');
  select(b, st, 'prim', 'Primitive', primOpts(false), 'regen', () => { const i = SHAPE_IDS.indexOf(st.prim); if (i >= 0) { selOwn = i; buildShape(); } });
  buildOwn(b);
  slider(b, st, 'primScale', 'Shape scale', 0.05, 1.5, 0.005, 'regen', { title: 'Size of the primitive inside its frame (1 = fills the unit box)' });
  slider(b, st, 'primAspect', 'Shape stretch Y', 0.05, 6, 0.01, 'regen', { title: 'Lengthen or flatten the primitive along its own Y axis (cylinders → branches, boxes → plates)' });
  slider(b, st, 'detail', 'Round detail', 4, 48, 1, 'regen', { int: true, title: 'Segments for spheres, cylinders, cones and tori' });
  slider(b, st, 'edge', 'Edge size', 0.01, 0.45, 0.005, 'regen', { title: 'How far the Rounded box, Bevelled box and Rounded cylinder round or bevel their edges (in shape units; 0.5 would be fully round)' });
  if (st.prim === 'hopper' || usedShapes().includes(PRIM_INDEX.hopper)) {
    b.append(el('div', 'sub2', 'Hopper shape'));
    slider(b, st, 'hopSteps', 'Steps', 2, 16, 1, 'regen', { int: true, title: 'Square steps (terraces) in the hopper shape' });
    slider(b, st, 'hopHeight', 'Height', 0.1, 1, 0.01, 'regen', { title: 'Hopper height relative to its width. Maps made by the Hopper section place children for the height they were made with' });
    check(b, st, 'hopZig', 'Ziggurat (steps up)', 'regen');
    slider(b, st, 'hopTwist', 'Spiral twist °', -15, 15, 0.1, 'regen', { title: 'Each step turns this much against the one below' });
  }
  slider(b, st, 'wire', 'Bar thickness', 0.005, 0.2, 0.0025, 'regen', { title: 'Radius of the round bars of the wireframe shapes (Cube, Tetrahedron, … edges); the Frame’s square bars are twice this wide' });
  slider(b, st, 'plateAbs', 'Plate thickness', 0, 0.1, 0.001, 'regen', { title: 'Plates (panes) get this thickness in world units however their cell is stretched; 0 = scale with the cell' });
  if (st.mode === 'graph') b.append(el('div', 'note', 'Rules can override the primitive and multiply scale/stretch (Rules tab).'));
  buildGizmo(b); lvPart = '';
  b.append(el('div', 'sub2', 'Materials'));
  select(b, R, 'ptFinish', 'Default', [...FINISHES, ['glass', 'Glass'], ['glow', 'Glow (emissive)']], 'live', () => buildShape(), { title: 'Finish for everything without its own material' });
  slider(b, R, 'ptRough', 'Roughness', 0, 1, 0.01, 'live', { title: 'Glossy / metal / mirror / glass blur — lower is shinier, with tighter highlights' });
  slider(b, R, 'ptShine', 'Glossy shine', 0, 1, 0.01, 'live', { title: 'Path tracer: how much a Glossy surface reflects head-on (0.04 is a plastic or painted coat; edges always reflect more)' });
  slider(b, R, 'ptIor', 'Glass IOR', 1, 2.5, 0.01, 'live');
  slider(b, R, 'ptGlassTint', 'Glass tint', 0, 1, 0.01, 'live', { title: 'How strongly glass is coloured by its shape’s colour. Light passing through several pieces is filtered by each one (red then green lets almost nothing through), so many overlapping coloured pieces turn dark; lower this to keep them clear' });
  // per-shape table: only shapes the current structure uses
  const used = usedShapes(); usedShapesKey = used.join(',');
  if (used.length) b.append(el('div', 'note', 'By shape — e.g. plates as glass, frames as matte:'));
  for (const i of used) {
    const lab = i === SOLID_SLOT ? 'Solid mesh' : PRIMS[i].label;
    if (!R.shapeMat[i]) R.shapeMat[i] = 'default';
    select(b, R.shapeMat, String(i), lab, [['default', 'Default'], ...FINISHES, ['glass', 'Glass'], ['glow', 'Glow (emissive)']], 'live');
  }
  b.append(el('div', 'sub2', 'Glow'));
  slider(b, R, 'glow', 'Glow strength', 0, 20, 0.1, 'live', { title: 'Path tracer: how much light glowing parts give off (they light the scene). Preview: lifts them toward white' });
  slider(b, R, 'bloom', 'Bloom', 0, 3, 0.01, 'live', { title: 'Fast preview: the halo around glowing parts' });
  slider(b, R, 'bloomR', 'Bloom radius', 2, 80, 1, 'live', { int: true, title: 'Fast preview: halo size in pixels (at 900 px tall)' });
  b.append(el('div', 'note', 'Priority: rule material → map material → this table → Default. Glass shows see-through in the fast preview; reflections, refraction and glass shadows need the path tracer (Render tab). Many overlapping coloured glass pieces filter each other’s colours to near black: lower Glass tint, or the IOR, to keep them clear. Glow parts are emissive: in the path tracer they light the scene around them.'));
}

function buildColour() {
  const b = body('sec-colour');
  select(b, st, 'colorMode', 'Colour mode', [['hsv', 'Hue/sat/bright shifts per map'], ['map', 'Blend toward map colours'], ['depth', st.mode === 'chaos' ? 'Gradient by radius' : 'Gradient by depth'], ['index', 'Gradient by map (flame-style)']], 'regen', () => buildColour());
  const gradMode = st.colorMode === 'depth' || st.colorMode === 'index';
  if (gradMode) buildGradient(b); lvPart = '';
  if (!gradMode || !st.grad) {
    color(b, st, 'base', gradMode ? 'Start colour' : 'Base colour', 'regen', () => gradMode && drawGradStrip());
    if (gradMode) { color(b, st, 'end', 'End colour', 'regen', () => drawGradStrip()); if (st.colorMode === 'depth' && st.mode !== 'chaos') check(b, st, 'hueLong', 'Long way round the hue wheel', 'regen'); }
  }
  if (st.colorMode === 'map') slider(b, st, 'blend', 'Blend', 0, 1, 0.01, 'regen');
  if (st.colorMode === 'hsv' && st.mode !== 'chaos') { // the pool for maps with "color random"
    const used = (st.mode === 'graph' ? st.rules.flatMap(r => r.maps) : st.maps).some(m => m.rndc);
    const P = { v: String(st.pool || 'randomhue').startsWith('list:') ? 'list' : st.pool || 'randomhue' };
    select(b, P, 'v', 'Colour pool', [...COLOR_POOLS, ['list', 'List of colours…']], 'none', () => {
      st.pool = P.v === 'list' ? 'list:' + [st.base, st.end, '#f2c14e', '#3a7bd5'].join(',') : P.v; onChange('regen'); buildColour();
    }, { title: 'Where maps set to “Random colour” (EisenScript “color random”) take their colours' });
    if (P.v === 'list') {
      const L = { t: st.pool.slice(5) };
      text(b, L, 't', 'Colours', 'none', () => {
        const ok = L.t.split(',').map(x => x.trim().toLowerCase()).filter(x => /^#[0-9a-f]{3}([0-9a-f]{3})?$/.test(x));
        if (ok.length) { st.pool = 'list:' + ok.join(','); onChange('regen'); }
      });
    }
    if (!used) b.append(el('div', 'note', 'The pool is used by maps set to “Random colour” (Maps tab) and by imported “color random”.'));
  }
  if (st.colorMode === 'index') {
    slider(b, st, 'blend', 'Colour speed', 0.02, 1, 0.01, 'regen', { title: 'How far each step moves a copy’s colour toward its map’s spot on the gradient (flames call it colour speed)' });
    b.append(el('div', 'note', 'Each map owns an even spot along the gradient (M1 at the start, the last map at the end); every copy drifts toward the spots of the maps that made it, as flame colouring does.' + (st.mode === 'graph' ? ' Rule colours are not used in this mode.' : '')));
  }
  b.append(el('div', 'note', st.mode === 'chaos' && st.colorMode === 'hsv' ? 'Chaos mode: each map’s colour is the base colour pushed by its hue/sat/bright settings.' : st.mode === 'graph' ? 'Rules can also set a colour on entry (Rules tab).' : 'Per-map colour settings live in the Maps tab.'));
}

// Iris: the shared snicker02 gradient library (snicker02.github.io/shared/gradients.js). A pick is stored in the
// structure as its fewest stops (st.grad), so it travels with the script, share links and undo.
let gradStrip = null;
function drawGradStrip() {
  if (!gradStrip) return;
  const lut = gradLut(st), g = gradStrip.getContext('2d'), w = gradStrip.width = 256, h = gradStrip.height = 1;
  const id = g.createImageData(w, h);
  for (let i = 0; i < 256; i++) id.data.set([lut[i * 3] * 255, lut[i * 3 + 1] * 255, lut[i * 3 + 2] * 255, 255], i * 4);
  g.putImageData(id, 0, 0);
}
function buildGradient(b) {
  lvPart = 'grad.';
  b.append(el('div', 'sub2', 'Gradient'));
  gradStrip = named(el('canvas', 'gradstrip'), 'strip', 'The gradient'); b.append(gradStrip); drawGradStrip();
  b.append(el('div', 'note', st.grad ? `Iris: <b>${String(st.grad.name || 'gradient').replace(/</g, '&lt;')}</b>` : 'Two colours (start → end). Pick an Iris gradient for more.'));
  const row = el('div', 'btns'); b.append(row);
  const SG = window.SnickerGradients;
  if (SG && SG.buttons) {
    const [pick, rand] = SG.buttons({
      title: 'Gradient for this structure',
      onPick: (rec, how) => {
        const stops = SG.stops(rec, 24).map(x => [+(+x.t).toFixed(4), x.c.toLowerCase()]);
        st.grad = { name: String(rec.name || 'gradient').replace(/_/g, ' '), stops };
        buildColour(); onChange('regen');
        flash(`${how === 'random' ? '🎲 ' : ''}${rec.name}${rec.collection ? ' — ' + rec.collection : ''}`);
      },
      onError: e => flash(e.message),
    });
    row.append(pick, rand);
    button(row, 'Save to Iris', () => {
      try {
        const lut = gradLut(st), cols = [];
        for (let i = 0; i < 256; i++) cols.push([Math.round(lut[i * 3] * 255), Math.round(lut[i * 3 + 1] * 255), Math.round(lut[i * 3 + 2] * 255)]);
        const r = SG.saveLut(`Syntaxis · ${st.grad ? st.grad.name : st.name || 'gradient'}`, cols, ['syntaxis']);
        flash(`Saved “${r.name}” to your Iris library`);
      } catch (e) { flash(e.message); }
    }, 'Put this gradient in your shared Iris gradient library');
  } else b.append(el('div', 'note', 'The Iris gradient library loads from snicker02.github.io; it isn’t reachable here.'));
  if (st.grad) button(row, 'Two colours', () => { st.grad = null; buildColour(); onChange('regen'); }, 'Back to start → end colours');
  if (st.grad) button(row, 'Reverse', () => { st.grad.stops = st.grad.stops.map(([t, c]) => [+(1 - t).toFixed(4), c]).reverse(); buildColour(); onChange('regen'); });
}

// ------------------------------------------------------------------ Render
function buildRender() {
  const b = body('sec-render');
  const flameOn = st.mode === 'chaos' && st.chaosRender === 'flame';
  if (flameOn) {
    b.append(el('div', 'sub2', 'Flame density'));
    slider(b, R, 'flameBright', 'Brightness', 0.1, 5, 0.01, 'live');
    slider(b, R, 'flameGamma', 'Gamma', 1, 6, 0.01, 'live');
    slider(b, R, 'flameVib', 'Vibrancy', 0, 1, 0.01, 'live');
    slider(b, R, 'flameFade', 'Depth fade', 0, 4, 0.01, 'save', { after: () => { camDirty = dirty = true; } });
    slider(b, R, 'flameSpp', 'Quality (spp)', 4, 400, 1, 'save', { int: true, title: 'Samples per pixel to stop at while viewing' });
    b.append(el('div', 'note', 'Keeps iterating while the view is still; orbiting restarts the accumulation. (The path tracer is not used for flame density.)'));
  } else {
    select(b, R, 'renderer', 'Renderer', [['raster', 'Fast preview (raster + AO)'], ['pt', 'Path traced (progressive)']], 'live', () => { buildRender(); buildExport(); dirty = camDirty = true; updateStats(); });
  }
  const PT = R.renderer === 'pt' && !flameOn;
  if (PT) {
    if (pt && !pt.ok) b.append(el('div', 'note warn', 'Unavailable here: ' + pt.reason));
    b.append(el('div', 'note', 'Materials (matte, glossy, metal, mirror, glass) are set in the Shape tab, per rule and per map.'));
    b.append(el('div', 'sub2', 'Path tracing'));
    slider(b, R, 'ptSpp', 'Samples', 8, 4096, 8, 'live', { int: true, title: 'Samples per pixel to stop at' });
    slider(b, R, 'ptBounces', 'Bounces', 1, 12, 1, 'live', { int: true, title: 'Diffuse and glossy bounces per path. Passing through glass doesn’t use these up (see Glass depth)' });
    slider(b, R, 'ptGlassDepth', 'Glass depth', 2, 16, 1, 'live', { int: true, title: 'How many glass surfaces a path may pass through or reflect off before it goes straight through the rest. Bounces and glass share 16 steps per path' });
    slider(b, R, 'ptExposure', 'Exposure', 0.1, 4, 0.01, 'live');
    b.append(el('div', 'sub2', 'Depth of field'));
    slider(b, R, 'ptAperture', 'Blur (aperture)', 0, 2, 0.01, 'live', { title: 'Lens aperture (0 = pin-hole, everything sharp)' });
    const fb = el('div', 'btns'); b.append(fb);
    const pb = button(fb, pickingFocus ? 'Click the view…' : '◎ Pick focus point', startPickFocus, 'Then click or tap the spot that should be sharp');
    if (pickingFocus) pb.classList.add('on');
    button(fb, 'Focus on target', () => { R.ptFocusPt = null; R.ptFocus = 1; onChange('live'); buildRender(); }, 'Focus at the orbit centre');
    const updFI = () => { const fi = $('focusinfo'); if (fi) fi.textContent = focusInfo(); };
    slider(b, R, 'ptFocus', 'Focus distance', 0.05, 4, 0.005, 'live', { title: 'Focus depth as a multiple of the camera’s orbit distance (replaces a picked point)', after: () => { R.ptFocusPt = null; updFI(); } });
    const fc = el('div', 'btns'); b.append(fc); check(fc, R, 'ptFocusMark', 'Show focus marker', 'live');
    const fi = el('div', 'note'); fi.id = 'focusinfo'; fi.textContent = focusInfo(); b.append(fi);
    if (!(R.ptAperture > 0)) b.append(el('div', 'note', 'Raise Blur above 0 to see depth of field.'));
    select(b, R, 'ptBgSky', 'Background', [[false, 'Gradient (as preview)'], [true, 'Sky light']], 'live');
    select(b, R, 'ptBands', 'GPU load', [[16, 'Gentle (16 bands)'], [8, 'Light (8)'], [4, 'Normal (4)'], [2, 'Heavy (2)'], [1, 'Full frame']], 'live', null, { title: 'Each frame traces one band of the image — more bands = smaller GPU bursts. Syntaxis also splits bands further on its own when a band takes over ~0.1 s, so the graphics driver never times out' });
    select(b, R, 'ptScale', 'Resolution', [[0.5, '50%'], [0.75, '75%'], [1, '100%']], 'live');
    slider(b, R, 'ptClamp', 'Firefly clamp', 2, 100, 1, 'live', { int: true });
    b.append(el('div', 'note', 'While you orbit or zoom you see the fast preview; tracing restarts when you stop. Rendering stops at the sample target.'));
  }
  b.append(el('div', 'sub2', 'Light'));
  slider(b, R, 'az', 'Azimuth°', -180, 180, 1, 'live');
  slider(b, R, 'el', 'Elevation°', -10, 90, 1, 'live');
  const c1 = el('div', 'btns'); b.append(c1); check(c1, R, 'camLight', 'Light follows camera', 'live');
  slider(b, R, 'key', PT ? 'Sun' : 'Key light', 0, 2, 0.01, 'live');
  if (PT) {
    slider(b, R, 'ptSoft', 'Sun softness°', 0.2, 20, 0.1, 'live', { title: 'Angular radius of the sun — soft or hard shadows' });
    slider(b, R, 'amb', 'Sky light', 0, 1.5, 0.01, 'live');
  } else {
    slider(b, R, 'fill', 'Fill light', 0, 1, 0.01, 'live');
    slider(b, R, 'amb', 'Ambient', 0, 1.5, 0.01, 'live');
    slider(b, R, 'spec', 'Specular', 0, 1, 0.01, 'live');
    slider(b, R, 'shin', 'Shininess', 2, 200, 1, 'live');
  }
  color(b, R, 'sky', 'Sky colour', 'live');
  color(b, R, 'ground', 'Ground colour', 'live');
  if (!PT) {
    b.append(el('div', 'sub2', 'Ambient occlusion'));
    if (!renderer.depthExt) b.append(el('div', 'note', 'Not available: this browser lacks WEBGL_depth_texture.'));
    const c2 = el('div', 'btns'); b.append(c2); check(c2, R, 'ao', 'Ambient occlusion', 'live');
    slider(b, R, 'aoStr', 'Strength', 0, 1, 0.01, 'live');
    slider(b, R, 'aoRad', 'Radius', 0.005, 0.3, 0.001, 'live');
  }
  buildCamera(b); lvPart = '';
  if (PT) { // volumetric fog: light scatters in it, so the sun and the placed lights make beams — god rays
    b.append(el('div', 'sub2', 'Fog (volumetric)'));
    slider(b, R, 'ptFog', 'Fog density', 0, 3, 0.01, 'live', { title: 'How thick the air is (across the structure’s size). 0 = clear', after: () => { if ((R.ptFog > 0) !== !!b.querySelector('.fogmore')) buildRender(); } });
    if (R.ptFog > 0) {
      const fm = el('div', 'fogmore'); b.append(fm);
      color(fm, R, 'ptFogCol', 'Fog colour', 'live');
      slider(fm, R, 'ptFogG', 'Forward scatter', 0, 0.95, 0.01, 'live', { title: 'Higher: beams glow brightest looking toward the light (mist, haze); 0: even (smoke)' });
      slider(fm, R, 'ptFogTop', 'Fog height', 0.05, 1, 0.01, 'live', { title: 'Lower it for ground fog: the fog box is cut off at this fraction of its height' });
      slider(fm, R, 'ptFogExt', 'Fog extent', 1, 6, 0.05, 'live', { title: 'How far out the fog reaches, in structure radii' });
      fm.append(el('div', 'note', 'God rays: light has to be partly blocked — shine the sun or a placed light (Scene → Lights) through gaps in the structure. Darker sky/ambient makes the beams stand out; more density, more glow. Fog needs more samples to clear.'));
    }
  }
  b.append(el('div', 'sub2', 'View'));
  if (!PT) slider(b, R, 'fog', 'Fog', 0, 4, 0.01, 'live', { title: 'Distance fog in the fast preview. The path tracer has its own, volumetric fog' });
  color(b, R, 'bgTop', 'Background top', 'live');
  color(b, R, 'bgBot', 'Background bottom', 'live');
  if (!PT) select(b, R, 'ss', 'Supersample', [[1, '1× (fast)'], [1.5, '1.5×'], [2, '2× (smooth)']], 'live');
  const c3 = el('div', 'btns'); b.append(c3); check(c3, R, 'spin', 'Auto-rotate', 'live');
  button(c3, 'Reset render', () => {
    const keep = { pngScale: R.pngScale, imgSize: R.imgSize, imgW: R.imgW, imgH: R.imgH, imgLock: R.imgLock, showFrame: R.showFrame, stlSize: R.stlSize, showMaps: R.showMaps, solidRes: R.solidRes, solidDilate: R.solidDilate, solidSmooth: R.solidSmooth, renderer: R.renderer, planes: R.planes };
    R = loadRender(keep); lsSet('render', R); renderer.setPlanes(R.planes); buildAll(); dirty = camDirty = true;
  });
}

// ------------------------------------------------------------------ Scene planes
let selPlane = 'floor';
function buildScene() {
  const b = body('sec-scene');
  b.append(el('div', 'note', 'Planes sit just outside the structure — floor, ceiling and four walls for a full room; walls hide when you orbit behind them. Mirror and metal finishes reflect in both renderers (roughness and shadows show in the path tracer).'));
  const chips = named(el('div', 'planechips'), 'planes', 'Floor, walls, ceiling'); b.append(chips);
  for (const [k, label] of PLANE_NAMES) {
    const c = el('span', 'chip' + (k === selPlane ? ' sel' : '') + (R.planes[k].on ? '' : ' off'));
    const sw = el('span', 'sw'); sw.style.background = R.planes[k].color; c.append(sw, document.createTextNode(label));
    c.addEventListener('click', () => { selPlane = k; buildScene(); });
    chips.append(c);
  }
  const cur = () => R.planes[selPlane];
  const p = cur();
  const top = el('div', 'btns'); b.append(top);
  check(top, cur, 'on', 'Enabled', 'live', () => buildScene());
  const setOn = keys => { for (const [k] of PLANE_NAMES) R.planes[k].on = keys.includes(k); buildScene(); onChange('live'); };
  button(top, 'Floor + walls', () => setOn(['floor', 'back', 'side', 'side2']), 'Floor, back wall and both side walls');
  button(top, 'Full room', () => setOn(['floor', 'back', 'side', 'side2', 'front', 'ceiling']), 'All six: walls you are behind hide themselves, so you can still look in');
  if (selPlane === 'ceiling') b.append(el('div', 'note', 'Gap is the height above the top of the structure. In the path tracer a ceiling shades the sun and sky — light the room with point lights (Lights below) or Glow materials.'));
  if (selPlane === 'front') b.append(el('div', 'note', 'The front wall hides while the camera is outside it, so it mostly shows in reflections and when you orbit in close.'));
  slider(b, cur, 'gap', 'Gap', 0, 1, 0.005, 'live', { title: 'Distance from the structure (× its radius)' });
  slider(b, cur, 'size', 'Size', 0.5, 12, 0.05, 'live', { title: 'Half-size (× structure radius)' });
  select(b, cur, 'pattern', 'Pattern', PATTERNS, 'live', () => buildScene());
  color(b, cur, 'color', p.pattern === 'solid' ? 'Colour' : 'Colour 1', 'live');
  if (p.pattern !== 'solid') {
    color(b, cur, 'color2', p.pattern === 'grid' ? 'Line colour' : 'Colour 2', 'live');
    slider(b, cur, 'scale', 'Tiles across', 1, 80, 1, 'live', { int: true });
  }
  select(b, cur, 'finish', 'Finish', FINISHES, 'live', () => buildScene());
  if (p.finish === 'mirror' || p.finish === 'metal') slider(b, cur, 'mirror', 'Reflectivity', 0, 1, 0.01, 'live');
  if (p.finish !== 'matte') slider(b, cur, 'rough', 'Roughness', 0, 1, 0.01, 'live', { title: 'Blurry reflections (path tracer)' });
  buildPlaneGizmo(b);
  buildLights(b);
  buildSceneImage(b);
  buildTexture(b);
}

// ------------------------------------------------------------------ scene image (from the shelf, a file or a drop)
// One image, used as the background, as the path tracer's environment (equirectangular panorama) and/or as a plane
// texture (pattern "Image"). Kept in this browser (IndexedDB) so it survives a reload; not part of presets.
let sceneImg = null, sceneImgName = '';
const idb = (mode, fn) => new Promise((res, rej) => {
  const rq = indexedDB.open('syntaxis', 1);
  rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
  rq.onerror = () => rej(rq.error);
  rq.onsuccess = () => { const tx = rq.result.transaction('kv', mode), r = fn(tx.objectStore('kv')); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); };
});
async function setSceneImage(blob, name, persist = true) {
  if (!blob) { sceneImg = null; sceneImgName = ''; renderer.setImage(null); if (persist) idb('readwrite', st => st.delete('sceneImage')).catch(() => {}); }
  else {
    const bmp = await createImageBitmap(blob);
    sceneImg = bmp; sceneImgName = name || 'image';
    renderer.setImage(bmp);
    if (persist) idb('readwrite', st => st.put({ blob, name: sceneImgName }, 'sceneImage')).catch(() => {});
    if (!R.imgBg && !R.imgEnv && !Object.values(R.planes).some(p => p.pattern === 'image')) R.imgBg = true; // first use: show it
  }
  lsSet('render', R); ptReset = true; dirty = true; buildScene();
}
// a fresh start leaves the stored image unused; ↺ Resume puts it back (the last session's render settings say where it shows)
let lastSceneImage = null;
idb('readonly', st => st.get('sceneImage')).then(v => { if (v && v.blob) lastSceneImage = v; }).catch(() => {});
function buildSceneImage(b) {
  lvPart = 'img.';
  b.append(el('div', 'sub2', 'Scene image'));
  const row = el('div', 'btns'); b.append(row);
  button(row, sceneImg ? 'Replace image…' : 'Load image…', () => $('loadimg').click(), 'Or drop an image on the view, or send one here from the Shelf');
  if (window.SnickerShelf) button(row, 'From shelf…', () => $('shelfbtn').click());
  if (sceneImg) button(row, 'Remove', () => setSceneImage(null));
  if (!sceneImg) { b.append(el('div', 'note', 'Use a photo or render as the background, as the path tracer’s surroundings (an equirectangular 2:1 panorama lights and reflects best), or tiled on a floor or wall (pattern “Image”).')); return; }
  b.append(el('div', 'note', `${String(sceneImgName).replace(/</g, '&lt;')} · ${sceneImg.width} × ${sceneImg.height}`));
  const r2 = el('div', 'btns'); b.append(r2);
  check(r2, R, 'imgBg', 'Background', 'live');
  check(r2, R, 'imgEnv', 'Environment (path tracer)', 'live', () => buildScene());
  if (R.imgEnv) {
    slider(b, R, 'envStr', 'Environment strength', 0, 8, 0.01, 'live', { title: 'How much light the surroundings give in the path tracer' });
    slider(b, R, 'envRot', 'Environment turn°', -180, 180, 1, 'live');
  }
  b.append(el('div', 'note', 'For a textured floor or wall pick it above and set its Pattern to “Image”; Cell size sets the tile size.'));
}

// ------------------------------------------------------------------ shapes of your own (engine/shapes.js)
// Four places, A to D, each a primitive ("My shape A") like any other. They are kept in this browser (IndexedDB) and stay
// between visits; a structure only says which place it uses. own[i] = { name, mesh (as read), turn, full, tris, fit (as used) }
const own = [null, null, null, null];
let selOwn = 0, ownInto = -1, ownKey = 0;
const ownSlot = id => own[SHAPE_IDS.indexOf(id)];
const ownMeshes = () => own.map(o => o && { key: o.fit.key, pos: o.fit.pos, idx: o.fit.idx });
const primUsed = id => st.prim === id || st.maps.some(m => m.prim === id) || st.rules.some(r => r.prim === id || r.maps.some(m => m.prim === id));
const cleanName = n => String(n || '').replace(/\.(obj|stl)$/i, '').replace(/^Landitory[ -]+(?=\S)/i, '').slice(0, 60) || 'Shape';
function fitOwn(i) {
  const o = own[i]; if (o) {
    if (!o.thin || o.thinAt !== o.tris) { o.thin = simplify(o.mesh, o.tris); o.thinAt = o.tris; }
    o.fit = Object.assign(fitShape(o.thin, o.turn, o.full), { key: ++ownKey });
  }
  PRIMS[PRIM_INDEX[SHAPE_IDS[i]]].label = 'My shape ' + 'ABCD'[i] + (o ? ': ' + o.name : ' (empty)');
  if (result) ownLod(result.groups, true); else setShapes(ownMeshes());
}
// how finely to draw it: all the copies together stay within what a graphics card does quickly. The path tracer and the
// solid mesh don't mind, and use it as it is. Past the last step it is a box
const OWN_TRIS = coarse ? 4e6 : 12e6; let ownNote = '';
function ownLod(groups, keep) {
  let note = '';
  setShapes(own.map((o, i) => {
    if (!o) return null; const n = groups[PRIM_INDEX[SHAPE_IDS[i]]].length / 16, all = o.fit.idx.length / 3; if (n * all <= OWN_TRIS) return o.fit;
    const want = 2 ** Math.floor(Math.log2(OWN_TRIS / n)); o.lod = o.lod && o.lod.key === o.fit.key ? o.lod : { key: o.fit.key };
    let m = want < 24 ? null : o.lod[want]; if (m === undefined) { m = Object.assign(simplify(o.fit, want, true), { key: o.fit.key + '/' + want }); if (m.idx.length / 3 * n > OWN_TRIS * 4) m = null; o.lod[want] = m; }
    note = m ? `${o.name} drawn with ${m.idx.length / 3} triangles a copy for speed` : `too many copies to draw ${o.name}: boxes stand in (the path tracer shows it)`; return m;
  }));
  if (keep) ownNote = note;
}
const saveOwn = i => idb('readwrite', s => { const o = own[i]; return o ? s.put({ name: o.name, mesh: o.mesh, turn: o.turn, full: o.full, tris: o.tris }, SHAPE_IDS[i]) : s.delete(SHAPE_IDS[i]); }).catch(() => flash('This browser did not keep the shape; it is here until you close the page'));
// after a place has changed: the lists, and the structure if it uses it
function ownChanged(i) { fitOwn(i); saveOwn(i); renderer.meshes && (ptReset = true); buildRules(); buildMaps(); buildShape(); if (primUsed(SHAPE_IDS[i])) { resultSerial++; if (solidMesh) { solidStale = true; updateSolidStatus(); } } updateStats(); dirty = true; }
async function addShape(file, name, into = -1) {
  flash('Reading the shape…'); await new Promise(r => setTimeout(r, 40));
  try {
    const { mesh, turn } = await readShape(file, file.name || name);
    let i = into >= 0 ? into : own.findIndex(o => !o); if (i < 0) i = selOwn;
    const was = own[i];
    own[i] = { name: cleanName(name), mesh, turn, full: isFlat(mesh, turn), tris: Math.min(DEFAULT_TRIS, MAX_TRIS) };
    selOwn = i; ownChanged(i); useOwn(i);
    flash(`${own[i].name} is My shape ${'ABCD'[i]}${was && into < 0 ? ' (it took the place of ' + was.name + ')' : ''} — see Shape in Full`);
  } catch (err) { alert('Could not read that shape: ' + err.message); }
}
// a Look picked while a shape of your own is in use is built with that shape
let keepOwn = lsGet('keepOwn', true);
const withOwn = s => (keepOwn && ownSlot(st.prim) ? Object.assign(s, { prim: st.prim }) : s);
// build the structure from it. A crystal, a sculpture or a flame isn't made of primitives, so those start over from one map
function useOwn(i) {
  const id = SHAPE_IDS[i];
  if ((st.hop && st.hop.on) || (st.iso && st.iso.on) || (st.mode === 'chaos' && st.chaosRender === 'flame')) { adoptLook(Object.assign(presetState(PRESETS[0]), { prim: id }), true); return; }
  st.prim = id; buildAll(); regen(false);
}
function buildOwn(b) {
  const o = own[selOwn], L = 'ABCD'[selOwn]; lvPart = 'own.';
  b.append(el('div', 'sub2', 'Shapes of your own'));
  const P = { slot: String(selOwn) };
  select(b, P, 'slot', 'Place', own.map((q, i) => [String(i), 'ABCD'[i] + ': ' + (q ? q.name : 'empty')]), 'none', () => { selOwn = +P.slot; buildShape(); }, { title: 'Four places for shapes of your own. Each is a primitive: pick it above, for a rule, or for a single map' });
  const row = el('div', 'btns'); b.append(row);
  button(row, o ? 'Replace…' : 'Load OBJ or STL…', () => { ownInto = selOwn; $('loadshape').click(); }, 'A 3D model from your device. Or drop one on the view');
  if (window.SnickerShelf) button(row, 'From shelf…', () => $('shelfbtn').click(), 'A 3D model another app put on the Shelf: a city or state from Landitory, for example');
  if (own.some(Boolean)) check(b, () => ({ get v() { return keepOwn; }, set v(x) { keepOwn = x; lsSet('keepOwn', x); } }), 'v', 'Keep my shape when I pick a Look', 'none').title = 'Looks and Surprise me are built with your shape while it is the Primitive. Crystals, isometric sculptures, flames and rules with a primitive of their own stay as they are';
  if (o) { button(row, 'Use it', () => useOwn(selOwn), 'Build the structure from this shape'); button(row, 'Remove', () => { const i = selOwn; own[i] = null; ownChanged(i); }); }
  if (!o) { b.append(el('div', 'note', 'Build with any 3D model: send a city, a county or a state from <a href="https://snicker02.github.io/Landitory/" target="_blank" rel="noopener">Landitory</a> with its Shelf button, or load an OBJ or STL file.')); lvPart = ''; return; }
  const n = o.mesh.idx.length / 3, again = () => ownChanged(selOwn);
  select(b, o, 'turn', 'Turned', TURNS, 'none', again);
  check(b, o, 'full', 'Height fills the box', 'none', again).title = 'On: its height is stretched to the whole unit box, so copies stack without gaps. Off: it keeps its own proportions';
  if (n > 200) {
    const top = Math.min(MAX_TRIS, Math.ceil(n / 100) * 100); if (o.tris > top) o.tris = top; let t = 0;
    slider(b, o, 'tris', 'Triangles', 100, top, 100, 'none', { int: true, title: 'How finely the shape is kept. Every copy has this many, so lower it for structures with thousands of parts', after: () => { clearTimeout(t); t = setTimeout(again, 350); } });
  }
  b.append(el('div', 'note', `My shape ${L}: ${(o.fit.idx.length / 3).toLocaleString()} of its ${n.toLocaleString()} triangles in use. Kept in this browser, so a share link or a saved .json carries the structure but not the shape.`)); lvPart = '';
}
Promise.all(SHAPE_IDS.map((id, i) => idb('readonly', s => s.get(id)).then(v => { if (v && v.mesh && !own[i]) { own[i] = v; fitOwn(i); return true; } }))).then(r => { if (r.some(Boolean)) { buildRules(); buildMaps(); buildShape(); if (SHAPE_IDS.some(primUsed)) regen(false); } }).catch(() => {});

// ------------------------------------------------------------------ texture: an image wrapped on the structure
// Its own image (Load, or Use scene image), projected onto every part from the three axes (triplanar), so no shape
// needs texture coordinates; greebles get it too. Tint multiplies the parts' colours by it, Image colours paints
// with it, Grime takes only its light and dark. Kept in this browser (IndexedDB) like the scene image; a fresh start
// leaves it unused and ↺ Resume puts it back. The path tracer uses it only with "In the path tracer" ticked: that
// builds a second path-tracer program, so the usual one is untouched (if the GPU rejects it, the texture is skipped).
let texImg = null, texImgName = '', lastTexImage = null;
async function setTextureImage(blob, name, persist = true) {
  if (!blob) { texImg = null; texImgName = ''; renderer.setTexture(null); R.texOn = false; if (persist) idb('readwrite', st => st.delete('texImage')).catch(() => {}); }
  else {
    const bmp = await createImageBitmap(blob);
    texImg = bmp; texImgName = name || 'image';
    renderer.setTexture(bmp); R.texOn = true;
    if (persist) idb('readwrite', st => st.put({ blob, name: texImgName }, 'texImage')).catch(() => {});
  }
  lsSet('render', R); ptReset = true; dirty = true; buildScene();
}
idb('readonly', st => st.get('texImage')).then(v => { if (v && v.blob) lastTexImage = v; }).catch(() => {});
const texInput = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true });
document.body.append(texInput);
texInput.addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  setTextureImage(f, f.name).catch(err => alert('Could not read that image: ' + err.message));
  e.target.value = '';
});
function buildTexture(b) {
  lvPart = 'tex.';
  b.append(el('div', 'sub2', 'Texture'));
  const row = el('div', 'btns'); b.append(row);
  button(row, texImg ? 'Replace texture…' : 'Load texture…', () => texInput.click(), 'An image to wrap on the structure and its greebles (rust, grime, concrete, metal plates…)');
  if (sceneImg) button(row, 'Use scene image', async () => { const v = await idb('readonly', st => st.get('sceneImage')).catch(() => null); if (v && v.blob) setTextureImage(v.blob, v.name); }, 'Wrap the scene image on the structure too');
  if (texImg) button(row, 'Remove', () => setTextureImage(null));
  if (!texImg) b.append(el('div', 'note', 'Wrap an image on the structure: it is projected from the three axes, so every shape takes it without seams to set up. Greebles get it too; floors and walls use Scene image → Pattern “Image”.'));
  else {
    b.append(el('div', 'note', `${String(texImgName).replace(/</g, '&lt;')} · ${texImg.width} × ${texImg.height}`));
    const r2 = el('div', 'btns'); b.append(r2);
    check(r2, R, 'texOn', 'Texture the structure', 'live', () => buildScene());
    if (R.texOn) textureControls(b);
  }
  buildWeathering(b);
  if (!(R.texOn && texImg) && !R.wearOn) return;
  const r3 = el('div', 'btns'); b.append(r3);
  check(r3, R, 'texPT', 'In the path tracer (test)', 'live', () => buildScene());
  if (R.texPT && pt && pt.texFail) b.append(el('div', 'note', 'Your GPU could not build the textured path tracer (' + String(pt.texFail).slice(0, 160).replace(/</g, '&lt;') + '); it renders without texture and weathering.'));
  else if (R.texPT) b.append(el('div', 'note', 'If the path tracer stalls or the view goes black with this on, untick it: the plain path tracer is unchanged.'));
  else b.append(el('div', 'note', 'Texture and weathering show in the preview; tick this to path trace them too (a second path-tracer program — try it once on your GPU).'));
}
// Weathering: each part its own paint, chipped edges and a rust halo, rust streaks down the sides from each part's top,
// dirt blotches. Procedural (no image needed); sizes follow the structure.
function buildWeathering(b) {
  lvPart = 'wear.';
  b.append(el('div', 'sub2', 'Weathering'));
  const r = el('div', 'btns'); b.append(r);
  check(r, R, 'wearOn', 'Weather the structure', 'live', () => buildScene());
  if (!R.wearOn) { b.append(el('div', 'note', 'Each part its own paint, chipped edges, rust streaks and dirt — for kitbashed machines (try it on the Machine block preset).')); return; }
  slider(b, R, 'wearPaint', 'Paint variation', 0, 1, 0.01, 'live', { title: 'Each part a little lighter or darker, warmer or cooler — and its own spot of the texture' });
  slider(b, R, 'wearEdge', 'Edge wear', 0, 1, 0.01, 'live', { title: 'Chipped paint along edges and corners, with a rust halo' });
  slider(b, R, 'wearW', 'Wear width', 0.05, 3, 0.01, 'live');
  slider(b, R, 'wearStreak', 'Rust streaks', 0, 1, 0.01, 'live', { title: 'Streaks running down the sides from each part’s top' });
  slider(b, R, 'wearStreakLen', 'Streak length', 0.05, 3, 0.01, 'live');
  slider(b, R, 'wearDirt', 'Dirt', 0, 1, 0.01, 'live');
  color(b, R, 'wearChip', 'Bare metal', 'live');
  color(b, R, 'wearRust', 'Rust', 'live');
}
function textureControls(b) {
  select(b, R, 'texMode', 'Blend', [['tint', 'Tint (colours × image)'], ['image', 'Image colours'], ['grime', 'Grime (light & dark only)']], 'live', null, { title: 'Tint keeps the parts’ colours and darkens/tints them by the image; Image colours paints with the image; Grime uses only its light and dark' });
  slider(b, R, 'texScale', 'Tile size', 0.02, 2, 0.01, 'live', { title: 'How big one copy of the image is, × the structure’s size' });
  slider(b, R, 'texMix', 'Strength', 0, 1, 0.01, 'live');
}

// ------------------------------------------------------------------ placed lights (Scene tab)
// Point lights in both renderers. Positions are in structure radii from its centre, so they keep their place when the
// structure changes. The path tracer adds soft shadows (bulb size) and can show the bulbs; the preview lights without
// shadows. Place one by clicking (or dragging) in the view: on the structure it sits just off the surface.
let selLight = 0, placingLight = false, placeDown = null;
function buildLights(b) {
  lvPart = 'light.';
  b.append(el('div', 'sub2', 'Lights'));
  const chips = named(el('div', 'planechips'), 'list', 'The lights'); b.append(chips);
  R.lights.forEach((l, i) => {
    const c = el('span', 'chip' + (i === selLight ? ' sel' : '') + (l.on ? '' : ' off'));
    const sw = el('span', 'sw'); sw.style.background = l.color; c.append(sw, document.createTextNode('Light ' + (i + 1)));
    c.addEventListener('click', () => { selLight = i; buildScene(); requestRender(); });
    chips.append(c);
  });
  const top = el('div', 'btns'); b.append(top);
  if (R.lights.length < MAX_LIGHTS) button(top, '+ Light', () => {
    const k = R.lights.length, a = (k * 137.5 + 35) * Math.PI / 180;
    R.lights.push(Object.assign({}, LIGHT_DEFAULT, { x: +(1.1 * Math.cos(a)).toFixed(3), z: +(1.1 * Math.sin(a)).toFixed(3), color: ['#ffd9a8', '#a8c8ff', '#ffa8d0', '#b8ffb0'][k % 4] }));
    selLight = k; buildScene(); onChange('live');
  }, `Add a point light (up to ${MAX_LIGHTS})`);
  if (!R.lights.length) { b.append(el('div', 'note', 'Point lights you place yourself, in the preview and the path tracer (with soft shadows there). The sun stays under Render → Light; turn its Key down for lights-only scenes.')); return; }
  selLight = Math.min(selLight, R.lights.length - 1);
  const cur = () => R.lights[selLight];
  button(top, 'Delete', () => { R.lights.splice(selLight, 1); selLight = Math.max(0, selLight - 1); if (placingLight) startPlaceLight(); buildScene(); onChange('live'); });
  const pb = button(top, placingLight ? 'Click the view…' : '◎ Place', startPlaceLight, 'Then click or drag in the view: on the structure the light sits just off the surface; elsewhere at the structure’s depth');
  if (placingLight) pb.classList.add('on');
  const row = el('div', 'btns'); b.append(row);
  check(row, cur, 'on', 'On', 'live', () => buildScene());
  check(row, cur, 'bulb', 'Show bulb', 'live');
  row.lastChild.title = 'Path tracer: the camera sees the bulb itself. Hidden or not, the light still lights the scene, shows in sharp reflections and makes highlights on glossy and metal surfaces';
  color(b, cur, 'color', 'Colour', 'live', () => buildScene());
  slider(b, cur, 'power', 'Strength', 0, 12, 0.05, 'live');
  slider(b, cur, 'reach', 'Reach', 0.05, 6, 0.01, 'live', { title: 'Distance (× structure radius) over which the light stays near full strength; beyond it, it fades with the square of the distance' });
  slider(b, cur, 'x', 'X', -4, 4, 0.01, 'live', { title: '× structure radius from its centre' });
  slider(b, cur, 'y', 'Y', -4, 4, 0.01, 'live', { title: '× structure radius from its centre' });
  slider(b, cur, 'z', 'Z', -4, 4, 0.01, 'live', { title: '× structure radius from its centre' });
  slider(b, cur, 'size', 'Bulb size', 0, 0.5, 0.005, 'live', { title: 'Path tracer: bigger bulbs give softer shadows (× structure radius)' });
  slider(b, R, 'lightGap', 'Place offset', 0, 1, 0.01, 'none', { title: 'How far off the clicked surface a placed light sits (× structure radius)' });
  const r2 = el('div', 'btns'); b.append(r2);
  check(r2, R, 'showLights', 'Show light markers', 'live');
  b.append(el('div', 'note', 'Positions are in structure radii from its centre, so lights stay put when the structure changes. Shadows from placed lights show in the path tracer.'));
}
// clicks on the structure need its BVH: build it now if the path tracer hasn't (fast preview)
function ensurePickData() { if (result) { ensurePT(); ptSceneReady(); } }
function startPlaceLight() {
  placingLight = !placingLight;
  if (placingLight) ensurePickData();
  if (placingLight && pickingFocus) startPickFocus();
  canvas.style.cursor = placingLight ? 'crosshair' : '';
  if (placingLight) $('hint').textContent = (coarse ? 'Tap or drag' : 'Click or drag') + ' in the view to place Light ' + (selLight + 1);
  else setHint();
  buildScene();
}
function placeLightAt(cx, cy) {
  const l = R.lights[selLight]; if (!l || !result) return;
  const { ro, rd, cam } = viewRay(cx, cy), bd = result.bounds, r = bd.radius || 1;
  let t = castScene(ro, rd), p;
  if (isFinite(t)) p = [0, 1, 2].map(k => ro[k] + rd[k] * (t - R.lightGap * r)); // just off the surface, toward the camera
  else { // the plane through the structure's centre, facing the camera
    const den = rd[0] * cam.fwd[0] + rd[1] * cam.fwd[1] + rd[2] * cam.fwd[2];
    t = ((bd.center[0] - ro[0]) * cam.fwd[0] + (bd.center[1] - ro[1]) * cam.fwd[1] + (bd.center[2] - ro[2]) * cam.fwd[2]) / (den || 1);
    p = [0, 1, 2].map(k => ro[k] + rd[k] * t);
  }
  l.x = +((p[0] - bd.center[0]) / r).toFixed(3); l.y = +((p[1] - bd.center[1]) / r).toFixed(3); l.z = +((p[2] - bd.center[2]) / r).toFixed(3);
  syncers.forEach(f => f()); onChange('live');
}

// ------------------------------------------------------------------ Solid
let solidMesh = null, solidStale = false, solidBusy = false, solidWorker = null, solidInfo = '';
function updateSolidStatus() {
  const s = $('solidstatus'); if (!s) return;
  s.innerHTML = solidBusy ? 'Building…' : !solidMesh ? 'Not built yet.' : `${fmtN(solidMesh.tris)} triangles · grid ${solidMesh.grid.join('×')} · ${solidMesh.ms} ms${solidStale ? ' · <span class="warn">out of date — rebuild</span>' : ''}`;
  document.querySelectorAll('.needsolid').forEach(b => { b.disabled = !solidMesh || solidBusy; });
}
function solidDone(mesh) {
  solidBusy = false; solidMesh = mesh; solidStale = false; solidSerial++;
  refreshShapeIfUsedChanged();
  renderer.setSolid(mesh);
  if (!mesh.tris) flash('Nothing solid — raise resolution or Thicken');
  R.viewSolid = true; lsSet('render', R); syncers.forEach(f => f());
  updateSolidStatus(); updateStats(); requestRender();
}
async function buildSolidMesh() {
  if (!result || !result.count || solidBusy) return;
  solidBusy = true; updateSolidStatus();
  const msg = { edge: applied.edge, wire: applied.wire, hop: hopFromState(applied), shapes: ownMeshes(), groups: result.groups.map(g => g.slice()), bounds: result.bounds, res: R.solidRes, dilate: R.solidDilate, smooth: R.solidSmooth, keepTiny: R.solidTiny, maxCells: coarse ? 16e6 : 48e6 };
  const fallback = async () => {
    try { const { buildSolid } = await import('./engine/solid.js'); solidDone(buildSolid(msg)); }
    catch (e) { solidBusy = false; updateSolidStatus(); alert('Solid build failed: ' + e.message); }
  };
  try {
    if (!solidWorker) solidWorker = new Worker(new URL('./engine/solid-worker.js?v=' + VERSION, import.meta.url), { type: 'module' });
    solidWorker.onmessage = e => { if (e.data.ok) solidDone(e.data.mesh); else { solidBusy = false; updateSolidStatus(); alert('Solid build failed: ' + e.data.error); } };
    solidWorker.onerror = e => { e.preventDefault(); solidWorker = null; fallback(); };
    solidWorker.postMessage(msg, msg.groups.map(g => g.buffer));
  } catch (e) { solidWorker = null; fallback(); }
}
function buildSolidSec() {
  const b = body('sec-solid');
  b.append(el('div', 'note', 'Voxelizes the structure and extracts one closed surface — no overlapping shells, ready for slicing.'));
  slider(b, R, 'solidRes', 'Resolution', 32, 320, 8, 'save', { int: true, title: 'Voxels along the longest side' });
  slider(b, R, 'solidDilate', 'Thicken', 0, 4, 1, 'save', { int: true, title: 'Grow by whole voxels — joins dust and keeps thin parts printable' });
  slider(b, R, 'solidSmooth', 'Smooth', 0, 3, 1, 'save', { int: true });
  const c = el('div', 'btns'); b.append(c);
  check(c, R, 'solidTiny', 'Keep parts smaller than a voxel', 'save');
  const bt = el('div', 'btns'); b.append(bt);
  button(bt, 'Build solid', buildSolidMesh).classList.add('primary');
  check(bt, R, 'viewSolid', 'Show solid', 'live', () => updateStats());
  const st2 = el('div', 'note'); st2.id = 'solidstatus'; b.append(st2);
  const ex = el('div', 'btns'); b.append(ex);
  button(ex, 'STL (solid)', () => {
    if (!solidMesh) return;
    const bb = result.bounds, e = Math.max(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]) || 1;
    download(exportMeshSTL(solidMesh, R.stlSize / e), `Syntaxis-${slug()}-solid-${stamp()}.stl`);
  }).classList.add('needsolid');
  button(ex, 'GLB (solid)', () => { if (solidMesh) { try { download(glbBlob(true), `Syntaxis-${slug()}-solid-${stamp()}.glb`); } catch (e) { alert('GLB export failed: ' + e.message); } } }, 'The solid surface as binary glTF, with its colours and the Default material').classList.add('needsolid');
  button(ex, 'OBJ (solid)', () => { if (solidMesh) download(exportMeshOBJ(solidMesh, `Syntaxis-${slug()}-solid`), `Syntaxis-${slug()}-solid-${stamp()}.obj`); }).classList.add('needsolid');
  b.append(el('div', 'note', 'STL size uses the “STL size (mm)” setting in Export. Parts thinner than ~2 voxels vanish when smoothing — raise Resolution or Thicken.'));
  updateSolidStatus();
}

// ------------------------------------------------------------------ Export
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const slug = () => (st.name || 'syntaxis').replace(/[^A-Za-z0-9 _-]+/g, '').trim().replace(/\s+/g, '-') || 'syntaxis';
const stamp = () => (window.SnickerUI ? SnickerUI.stamp() : String(Date.now()));

// ------------------------------------------------------------------ image size (after Campfire's presets)
const SIZE_PRESETS = [
  ['16:9', [[3840, 2160, '4K'], [2560, 1440, 'QHD'], [1920, 1080, 'Full HD'], [1600, 900], [1280, 720, 'HD'], [960, 540], [640, 360]]],
  ['16:10', [[2560, 1600], [1920, 1200], [1440, 900], [1280, 800]]],
  ['4:3', [[1600, 1200], [1024, 768], [800, 600], [640, 480]]],
  ['3:2', [[1800, 1200], [1200, 800]]],
  ['1:1', [[2048, 2048], [1080, 1080], [1024, 1024], [800, 800], [512, 512]]],
  ['4:5 portrait', [[1080, 1350], [800, 1000]]],
  ['9:16 portrait', [[1080, 1920], [720, 1280]]],
  ['21:9', [[2560, 1080]]],
];
const gpuLimit = () => Math.min(renderer.maxTex, renderer.maxVP[0], renderer.maxVP[1]);
// The export size asked for: { w, h, fixed } — fixed = an exact size (preset / custom) rather than a multiple of the view
function exportSize() {
  const v = String(R.imgSize || 'view2');
  if (v.startsWith('view')) { const k = +v.slice(4) || 1, d = Math.min(2, window.devicePixelRatio || 1); return { w: Math.round(canvas.clientWidth * d * k), h: Math.round(canvas.clientHeight * d * k), fixed: false }; }
  if (v === 'custom') return { w: Math.max(16, Math.round(+R.imgW || 1920)), h: Math.max(16, Math.round(+R.imgH || 1080)), fixed: true };
  const [w, h] = v.split('x').map(Number); return { w, h, fixed: true };
}
// What will be written: GPU renders are capped at the GPU's largest texture (scaled down, aspect kept); the CPU flame isn't.
function exportDims() {
  const s = exportSize(); let { w, h } = s, capped = false;
  if (!flameActive()) { const lim = gpuLimit(); if (w > lim || h > lim) { const k = lim / Math.max(w, h); w = Math.floor(w * k); h = Math.floor(h * k); capped = true; } }
  return { w, h, want: s, capped };
}
// An exact size whose shape differs from the view exports what the frame shows: as wide as the view's height allows,
// or, for a wider image, the view's width with the vertical angle narrowed to match.
function withExportFov(w, h, fn, va = (canvas.clientWidth || 1) / (canvas.clientHeight || 1), fixed = exportSize().fixed) { // va: the view's shape, taken before any resize
  const a = w / h, c = renderer.cam, f0 = c.fov;
  if (fixed && a > va) c.fov = 2 * Math.atan(Math.tan(f0 * Math.PI / 360) * va / a) * 180 / Math.PI;
  try { return fn(); } finally { c.fov = f0; }
}
// the frame in the view: what an exact-size export will contain
let frameEl = null;
const noteRefreshers = {}; // Export-tab notes that quote the view's size, refreshed when the view resizes
function updateFrame() {
  for (const f of Object.values(noteRefreshers)) if (f && f.isConnected !== false) try { f(); } catch (e) { /* rebuilt */ }
  if (!frameEl) { frameEl = el('div', 'expframe'); frameEl.append(el('span', 'lbl')); $('viewwrap').append(frameEl); }
  const s = exportSize(), show = s.fixed && R.showFrame && !(ptJob);
  frameEl.hidden = !show; if (!show) return;
  const W = canvas.clientWidth, H = canvas.clientHeight, a = s.w / s.h, va = W / H;
  const fw = a < va ? H * a : W, fh = a < va ? H : W / a;
  Object.assign(frameEl.style, { left: (canvas.offsetLeft + (W - fw) / 2) + 'px', top: (canvas.offsetTop + (H - fh) / 2) + 'px', width: fw + 'px', height: fh + 'px' });
  const d = exportDims();
  frameEl.firstChild.textContent = `${d.w} × ${d.h}`;
}
addEventListener('resize', () => requestAnimationFrame(updateFrame));

// opts (snicker-kit Export): { w, h, onCanvas(canvas), onFail(err) } — an exact size, handed back as a canvas
function savePNG(opts = {}) {
  const ow = canvas.width, oh = canvas.height, lim = gpuLimit(), va = ow / oh;
  let { w, h } = exportDims(); const fixedSize = opts.w ? true : exportSize().fixed;
  if (opts.w) { w = opts.w; h = opts.h; if (!flameActive() && (w > lim || h > lim)) { const k = lim / Math.max(w, h); w = Math.floor(w * k); h = Math.floor(h * k); } }
  const give = c => { if (opts.onCanvas) opts.onCanvas(c); else c.toBlob(blob => { if (blob) download(blob, 'Syntaxis.png'); }, 'image/png'); };
  if (ptWanted() && ensurePT()) {
    if (ptJob) { if (opts.onFail) opts.onFail(new Error('a path-traced render is already running')); return; }
    // progressive hi-res path-traced render; bands keep each GPU burst about the size of a view band
    const viewBandH = Math.max(1, Math.round(oh * R.ptScale) / R.ptBands);
    const T = pt.makeTarget(w, h); pt.resetTarget(T, Math.min(Math.max(1, h >> 1), Math.max(R.ptBands, Math.ceil(h / viewBandH)) * ptBandMul));
    ptJob = { T, cam: withExportFov(w, h, () => ptCam(w / h), va, fixedSize), opts: renderOpts(), spp: R.ptExportSpp, onCanvas: opts.onCanvas, onFail: opts.onFail };
    updateFrame();
    buildExport(); updateStats();
    return;
  }
  if (flameActive()) {
    // high-quality flame render at export size
    const f = new Flame(); f.reset(w, h);
    const it = makeChaosIterator(applied, { center: result.bounds.center, radius: result.bounds.radius, salt: 99 });
    const cam = withExportFov(w, h, () => renderer.camera(w / h), va, fixedSize), target = w * h * (R.flameExportSpp || 40);
    const t0 = performance.now();
    while (f.samples < target && performance.now() - t0 < 60000) f.run(it, cam, flameOpts(), 1e9, Math.min(4e6, target - f.samples));
    const pix = new Uint8ClampedArray(w * h * 4);
    f.tone(pix, flameOpts(), hexToRgb(R.bgTop), hexToRgb(R.bgBot));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').putImageData(new ImageData(pix, w, h), 0, 0);
    give(c);
    return;
  }
  canvas.width = w; canvas.height = h;
  const o = renderOpts(); o.hideOverlay = true;
  if (w * h * (+o.ss || 1) ** 2 > lim * lim) o.ss = 1;
  withExportFov(w, h, () => renderer.render(o), va, fixedSize);
  if (opts.onCanvas) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(canvas, 0, 0); opts.onCanvas(c); }
  else canvas.toBlob(blob => { if (blob) download(blob, 'Syntaxis.png'); }, 'image/png');
  canvas.width = ow; canvas.height = oh; dirty = camDirty = true;
}
// ------------------------------------------------------------------ detail pass ("gizmology")
function buildGizmo(b) {
  lvPart = 'gb.';
  b.append(el('div', 'sub2', 'Detail (greebles)'));
  const G = st.giz;
  const r0 = el('div', 'btns'); b.append(r0);
  check(r0, G, 'on', 'Add detail (greebles)', 'regen', () => buildShape());
  if (!G.on) { b.append(el('div', 'note', 'Panels, pipes, wiring, dishes and more on boxes, plates, cylinders, cones, spheres and the polyhedra — real geometry, so it shadows, path traces and exports. Tori and frames stay plain. Lower Detail size for structures made of many small shapes.')); return; }
  select(b, G, 'style', 'Style', GIZ_STYLES, 'regen', () => buildShape(), { title: 'Mixed picks a style for each face (or each block); My mix picks among the styles you tick' });
  styleChecklist(b, () => st.giz, 'regen', () => buildShape());
  if (G.style === 'mixed' || G.style === 'isomix' || G.style === 'custom') { const rm = el('div', 'btns'); b.append(rm); check(rm, G, 'perBlock', 'One style per block', 'regen'); }
  if (st.iso && st.iso.on) { const rf = el('div', 'btns'); b.append(rf); check(rf, G, 'barFit', 'Size from the bar width', 'regen'); } // isometric sculpture: Detail size 0.25 fits the bars
  slider(b, G, 'density', 'Density', 0, 1, 0.01, 'regen');
  slider(b, G, 'size', 'Detail size', 0.03, 2, 0.01, 'regen', { title: 'Size of the parts relative to the whole structure — the same everywhere, so big blocks get more of them' });
  slider(b, G, 'height', 'Relief', 0.1, 2, 0.01, 'regen', { title: 'How far the parts stand off the faces' });
  const r1 = el('div', 'btns'); b.append(r1);
  check(r1, G, 'top', 'Tops', 'regen'); check(r1, G, 'sides', 'Sides', 'regen'); check(r1, G, 'bottom', 'Undersides', 'regen');
  slider(b, G, 'shade', 'Shade variation', 0, 0.8, 0.01, 'regen', { title: 'Parts take their block’s colour, each a little lighter or darker' });
  if (G.accent == null) G.accent = GIZ_DEFAULT.accent;
  slider(b, G, 'accent', 'Accent paint', 0, 1, 0.01, 'regen', { title: 'Machinery styles: the share of parts painted rust red, cream, blue-grey or ochre' });
  select(b, G, 'mat', 'Part material', [['inherit', 'Same as the block'], ['matte', 'Matte'], ['glossy', 'Glossy'], ['metal', 'Metal'], ['mirror', 'Mirror'], ['glass', 'Glass'], ['glow', 'Glow']], 'regen');
  slider(b, G, 'glow', 'Glow accents', 0, 1, 0.01, 'regen', { title: 'Chance of glowing lights, pins and bus lanes' });
  if (G.glow > 0) color(b, G, 'glowColor', 'Accent colour', 'regen');
  slider(b, G, 'budget', 'Max parts', 1000, 1000000, 1000, 'regen', { int: true, title: 'The biggest blocks get detail first; the rest stay plain once this many parts are placed' });
  slider(b, G, 'seed', 'Seed', 1, 9999, 1, 'regen', { int: true });
  const note = el('div', 'note gizcount'); b.append(note);
  note.textContent = result && result.detail != null ? `${result.detail.toLocaleString()} parts${result.detailFull ? ' — the budget is full; larger blocks only' : ''}` : '';
}

// My mix: a checklist of the single greeble styles, in groups; each face (or tile, or block) picks one of the ticked
// ones. getG: the greeble settings (a function, so it follows state changes); rebuild: redraws the panel.
const GIZ_LABEL = Object.fromEntries(GIZ_STYLES);
function styleChecklist(b, getG, kind, rebuild) {
  const gg = getter(getG);
  if (gg().style !== 'custom') return;
  if (!Array.isArray(gg().styles)) gg().styles = GIZ_DEFAULT.styles.slice(); // older saves: start from the default ticks
  if (gg().plating == null) gg().plating = true;
  const prev = lvPart; lvPart = prev + 'mix.';
  const all = GIZ_GROUPS.flatMap(x => x[1]);
  const top = el('div', 'btns'); b.append(top);
  button(top, 'Tick all', () => { gg().styles = all.slice(); onChange(kind); rebuild(); });
  button(top, 'Clear', () => { gg().styles = []; onChange(kind); rebuild(); });
  button(top, '🎲 Random pick', () => { const L = all.filter(() => Math.random() < 0.35); gg().styles = L.length ? L : [all[Math.floor(Math.random() * all.length)]]; onChange(kind); rebuild(); }, 'Tick a random handful of styles');
  for (const [name, ids] of GIZ_GROUPS) {
    b.append(el('div', 'sub2', name));
    const row = el('div', 'btns'); b.append(row);
    for (const id of ids) {
      // a stand-in object whose "key" is whether the style is ticked (a new array each time, so defaults stay untouched)
      const P = Object.defineProperty({}, id, {
        get: () => (gg().styles || []).includes(id),
        set: v => { const g = gg(), L = (g.styles || []).filter(x => x !== id); if (v) L.push(id); g.styles = L; },
      });
      check(row, P, id, GIZ_LABEL[id] || id, kind, () => { if ((gg().styles || []).length <= 1) rebuild(); });
    }
  }
  const pr = el('div', 'btns'); b.append(pr);
  check(pr, getG, 'plating', 'Plating under machinery', kind);
  if (!(gg().styles || []).length) b.append(el('div', 'note', 'Nothing ticked: faces get Panels.'));
  lvPart = prev;
}
function buildPlaneGizmo(b) {
  lvPart = 'pgb.';
  const G = () => R.planes[selPlane].giz, g = G(), name = (PLANE_NAMES.find(x => x[0] === selPlane) || [0, 'plane'])[1].toLowerCase();
  const r0 = el('div', 'btns'); b.append(r0);
  check(r0, g, 'on', `Greebles on the ${name}`, 'live', () => buildScene());
  if (!g.on) return;
  select(b, G, 'style', 'Style', GIZ_STYLES, 'live', () => buildScene(), { title: 'Mixed picks a style for each tile; My mix picks among the styles you tick' });
  styleChecklist(b, G, 'live', () => buildScene());
  slider(b, G, 'density', 'Density', 0, 1, 0.01, 'live');
  slider(b, G, 'size', 'Detail size', 0.03, 2, 0.01, 'live', { title: 'Relative to the structure, like the structure’s own detail' });
  slider(b, G, 'height', 'Relief', 0.1, 2, 0.01, 'live');
  slider(b, G, 'shade', 'Shade variation', 0, 0.8, 0.01, 'live');
  if (g.accent == null) g.accent = GIZ_DEFAULT.accent;
  slider(b, G, 'accent', 'Accent paint', 0, 1, 0.01, 'live', { title: 'Machinery styles: the share of parts painted rust red, cream, blue-grey or ochre' });
  select(b, G, 'mat', 'Part material', [['inherit', 'Same as the plane'], ['matte', 'Matte'], ['glossy', 'Glossy'], ['metal', 'Metal'], ['mirror', 'Mirror'], ['glass', 'Glass'], ['glow', 'Glow']], 'live');
  slider(b, G, 'glow', 'Glow accents', 0, 1, 0.01, 'live', { after: () => { if ((G().glow > 0) !== !!b.querySelector('.gizacc')) buildScene(); } });
  if (g.glow > 0) { color(b, G, 'glowColor', 'Accent colour', 'live'); b.lastChild.classList.add('gizacc'); }
  slider(b, G, 'budget', 'Max parts', 1000, 500000, 1000, 'live', { int: true });
  slider(b, G, 'seed', 'Seed', 1, 9999, 1, 'live', { int: true });
  const n = planeDetRes && planeDetRes.groups[selPlane] ? planeDetRes.groups[selPlane].reduce((t, a) => t + a.length / 16, 0) : 0;
  b.append(el('div', 'note plgizcount', `${n.toLocaleString()} parts.${selPlane === 'floor' || selPlane === 'ceiling' ? ` The ${name} stays bare ${selPlane === 'floor' ? 'under' : 'over'} the structure.` : ' Parts hide with the wall when you orbit behind it.'} Like the planes themselves, they aren’t part of model exports.`));
}

// ------------------------------------------------------------------ camera: field of view, orthographic, saved views
function buildCamera(b) {
  lvPart = 'cam.';
  b.append(el('div', 'sub2', 'Camera'));
  const moved2 = () => { dirty = camDirty = true; ptReset = true; };
  slider(b, renderer.cam, 'fov', 'Field of view°', 5, 110, 0.5, 'none', { after: moved2, title: 'Narrow = telephoto (flatter), wide = more perspective. In orthographic mode only the framing changes.' });
  const r = el('div', 'btns'); b.append(r);
  check(r, renderer.cam, 'ortho', 'Orthographic', 'none', moved2);
  button(r, 'Save view', () => { R.views = (R.views || []).concat([{ name: 'View ' + ((R.views || []).length + 1), cam: camCopy(renderer.cam) }]).slice(-9); lsSet('render', R); buildRender(); flash('View saved — press its number to return'); },
    'Remember this camera (up to 9). Keys 1–9 jump to saved views.');
  if ((R.views || []).length) {
    const list = el('div', 'viewlist'); b.append(list);
    R.views.forEach((v, i) => {
      const row = el('div', 'btns viewrow');
      button(row, `${i + 1} · ${v.name}${v.cam.ortho ? ' (ortho)' : ''}`, () => gotoView(i), 'Go to this view');
      button(row, '✎', () => { const n = prompt('View name', v.name); if (n) { v.name = n.slice(0, 40); lsSet('render', R); buildRender(); } }, 'Rename');
      button(row, '⟳', () => { v.cam = camCopy(renderer.cam); lsSet('render', R); flash('View ' + (i + 1) + ' updated'); }, 'Replace with the current camera');
      button(row, '✕', () => { R.views.splice(i, 1); lsSet('render', R); buildRender(); }, 'Forget this view');
      list.append(row);
    });
  }
}
function gotoView(i) {
  const v = (R.views || [])[i]; if (!v) return;
  setCam(v.cam); ptReset = true; buildRender(); flash(v.name);
}

// ------------------------------------------------------------------ animation + video
// Turntable (the camera circles), Morph A → B (every number in two saved states blends, camera too) and
// Growth (the structure builds up level by level). Frames are rendered one at a time at full quality, in any
// renderer (path traced and flame included), then encoded to MP4 (H.264) and/or WebM (VP9).
let recBusy = false, recCancel = false, animPrev = null, animA = null, animB = null, animBase = null, animKey = '';
const VID_SIZES = [['view', 'View size'], ['1280x720', '1280 × 720 (HD)'], ['1920x1080', '1920 × 1080 (Full HD)'], ['2560x1440', '2560 × 1440 (QHD)'], ['3840x2160', '3840 × 2160 (4K)'],
  ['1080x1080', '1080 × 1080 (square)'], ['1080x1350', '1080 × 1350 (4:5)'], ['1080x1920', '1080 × 1920 (9:16)'], ['720x1280', '720 × 1280 (9:16)']];
try { const ab = lsGet('animAB', null); if (ab) { animA = ab.A ? { st: sanitize(ab.A.st), cam: ab.A.cam } : null; animB = ab.B ? { st: sanitize(ab.B.st), cam: ab.B.cam } : null; } } catch (e) { /* none */ }
function vidDims() {
  let w, h;
  if (R.vidSize === 'view') { const d = Math.min(2, devicePixelRatio || 1); w = Math.round(canvas.clientWidth * d); h = Math.round(canvas.clientHeight * d); }
  else [w, h] = R.vidSize.split('x').map(Number);
  const lim = Math.min(gpuLimit(), 4096); if (w > lim || h > lim) { const k = lim / Math.max(w, h); w = Math.floor(w * k); h = Math.floor(h * k); }
  return { w: Math.max(2, w & ~1), h: Math.max(2, h & ~1) };
}
const vidFrames = () => Math.max(2, Math.round(R.vidSecs * R.vidFps));
const camCopy = c => ({ yaw: c.yaw, pitch: c.pitch, dist: c.dist, target: c.target.slice(), fov: c.fov, ortho: !!c.ortho });
function setCam(c) { Object.assign(renderer.cam, camCopy(c)); dirty = camDirty = true; }
function animStart() { animBase = { st: clone(applied || st), cam: camCopy(renderer.cam) }; animKey = ''; }
// put the scene at point p (0..1) of the animation
function animAt(p) {
  const K = R.vidKind, turn = 2 * Math.PI * (+R.vidTurns || 0) * p;
  let s = null, cam = animBase.cam;
  if (K === 'morph') {
    let q = R.vidPingPong ? (p < 0.5 ? p * 2 : 2 - p * 2) : p; if (R.vidEase) q = smooth(q);
    s = lerpState(animA.st, animB.st, q); cam = lerpCam(animA.cam, animB.cam, q);
  } else if (K === 'growth') s = growState(animBase.st, p);
  setCam(cam); renderer.cam.yaw += turn;
  if (s) { const k = JSON.stringify(s); if (k !== animKey) { animKey = k; genFrom(s); ptReset = true; } }
}
function animCheck() {
  if (R.vidKind === 'morph') { const why = morphProblem(animA && animA.st, animB && animB.st); if (why) { alert('Morph: ' + why); return false; } }
  if (!result) return false;
  return true;
}
function animRestore() {
  setCam(animBase.cam);
  if (R.vidKind !== 'turntable') { genFrom(clone(st)); renderer.setMapOverlay(curMaps(), sel, placeAff(applied && applied.place)); }
  animBase = null; ptReset = true; dirty = camDirty = true; updateStats();
}
function startPreview() {
  if (recBusy || !animCheck()) return;
  if (animPrev) { stopPreview(); return; }
  animStart(); animPrev = { t0: performance.now() }; buildExport();
}
function stopPreview() { if (!animPrev) return; animPrev = null; animRestore(); buildExport(); }
function animPreviewStep(t) {
  const p = ((t - animPrev.t0) / 1000 / R.vidSecs) % 1;
  animAt(p);
  if (!ptWanted() && !flameActive()) return; // the raster view redraws itself
  dirty = true;
}

async function renderVideoFrame(fc, w, h, va) {
  const fx = fc.getContext('2d');
  if (flameActive()) {
    const f = new Flame(); f.reset(w, h);
    const it = makeChaosIterator(applied, { center: result.bounds.center, radius: result.bounds.radius, salt: 99 });
    const cam = withExportFov(w, h, () => renderer.camera(w / h), va, true), target = w * h * (R.vidFlameSpp || 25);
    while (f.samples < target) { f.run(it, cam, flameOpts(), 1e9, Math.min(2e6, target - f.samples)); await new Promise(r => setTimeout(r, 0)); }
    const pix = new Uint8ClampedArray(w * h * 4);
    f.tone(pix, flameOpts(), hexToRgb(R.bgTop), hexToRgb(R.bgBot));
    fx.putImageData(new ImageData(pix, w, h), 0, 0);
    return;
  }
  if (ptWanted() && ensurePT()) {
    while (!ptSceneReady()) { if (recCancel) return; await new Promise(r => setTimeout(r, 30)); }
    const T = recTarget && recTarget.w === w && recTarget.h === h ? recTarget : (recTarget = pt.makeTarget(w, h));
    pt.resetTarget(T, R.ptBands);
    const cam = withExportFov(w, h, () => ptCam(w / h), va, true), o = renderOpts();
    let last = performance.now();
    while (T.spp < R.vidSpp) {
      if (recCancel) return;
      pt.step(T, cam, o, result.bounds, R.planes);
      if (performance.now() - last > 60) { last = performance.now(); await new Promise(r => setTimeout(r, 0)); }
    }
    const px = pt.readPixels(T, R.ptExposure), img = new ImageData(w, h), row = w * 4;
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row);
    fx.putImageData(img, 0, 0);
    return;
  }
  canvas.width = w; canvas.height = h;
  const o = renderOpts(); o.hideOverlay = true;
  if (w * h * (+o.ss || 1) ** 2 > gpuLimit() ** 2) o.ss = 1;
  withExportFov(w, h, () => renderer.render(o), va, true);
  fx.drawImage(canvas, 0, 0); // same task as the render, so the drawing buffer is still there
}
let recTarget = null;
async function recordVideo(formats) {
  if (recBusy || !animCheck()) return;
  formats = formats.filter(canRecord);
  if (!formats.length) { alert('This browser can’t record video.'); return; }
  stopPreview();
  const { w, h } = vidDims(), n = vidFrames(), fps = +R.vidFps;
  const ow = canvas.width, oh = canvas.height, va = canvas.clientWidth / canvas.clientHeight;
  const fc = document.createElement('canvas'); fc.width = w; fc.height = h;
  recBusy = true; recCancel = false; animStart(); buildExport();
  const bar = el('div', 'recbar'), txt = el('span'); bar.append(txt);
  button(bar, 'Cancel', () => { recCancel = true; });
  $('viewwrap').append(bar);
  try {
    const res = await encodeVideos({
      formats, w, h, fps, count: n, canvas: fc,
      drawFrame: async i => { animAt(i / n); await renderVideoFrame(fc, w, h, va); },
      onProgress: (i, c, f) => { txt.textContent = `Recording ${String(f).toUpperCase()} · frame ${i} / ${c}`; },
      cancelled: () => recCancel,
    });
    if (res && !recCancel) for (const f of formats) if (res[f]) download(res[f], `Syntaxis.${f}`);
    if (recCancel) flash('Recording cancelled');
  } catch (e) { alert('Recording failed: ' + e.message); }
  finally {
    bar.remove();
    if (recTarget) { pt.freeTarget(recTarget); recTarget = null; }
    canvas.width = ow; canvas.height = oh;
    recBusy = false; animRestore(); buildExport();
  }
}
function buildVideo(b) {
  lvPart = 'vid.';
  b.append(el('div', 'sub2', 'Animation & video'));
  select(b, R, 'vidKind', 'Animation', [['turntable', 'Turntable'], ['morph', 'Morph A → B'], ['growth', 'Growth']], 'save', () => buildExport());
  if (R.vidKind === 'morph') {
    const r = el('div', 'btns'); b.append(r);
    const save = () => lsSet('animAB', { A: animA, B: animB });
    button(r, animA ? 'A ✓ (set again)' : 'Set A', () => { animA = { st: clone(st), cam: camCopy(renderer.cam) }; save(); buildExport(); }, 'Store the current structure and camera as the start');
    button(r, animB ? 'B ✓ (set again)' : 'Set B', () => { animB = { st: clone(st), cam: camCopy(renderer.cam) }; save(); buildExport(); }, 'Store the current structure and camera as the end');
    if (animA) button(r, 'Go to A', () => { loadState(animA.st, false); setCam(animA.cam); });
    if (animB) button(r, 'Go to B', () => { loadState(animB.st, false); setCam(animB.cam); });
    const why = morphProblem(animA && animA.st, animB && animB.st);
    b.append(el('div', 'note', why && animA && animB ? '⚠ ' + why + ' Change B from a copy of A (Set A, edit, Set B) so every map has a partner.'
      : 'Set A, change maps, colours, variation amounts or the camera, then Set B. Every number blends; on/off switches, shapes and materials swap halfway.'));
    const r2 = el('div', 'btns'); b.append(r2);
    check(r2, R, 'vidEase', 'Ease in/out', 'save'); check(r2, R, 'vidPingPong', 'There and back (loops)', 'save');
  } else if (R.vidKind === 'growth') b.append(el('div', 'note', (st.mode === 'chaos' ? 'The point cloud fills in' : 'The structure builds up one level at a time') + ' over the first 85%, then holds.'));
  slider(b, R, 'vidTurns', R.vidKind === 'turntable' ? 'Turns' : 'Turns while it plays', -3, 3, 0.25, 'save', { title: 'Times the camera circles the structure; negative turns the other way' });
  slider(b, R, 'vidSecs', 'Length (s)', 1, 60, 0.5, 'save', { after: () => refreshVidNote() });
  select(b, R, 'vidFps', 'Frame rate', [[24, '24 fps'], [30, '30 fps'], [60, '60 fps']], 'save', () => refreshVidNote());
  select(b, R, 'vidSize', 'Video size', VID_SIZES, 'save', () => refreshVidNote());
  if (ptWanted()) slider(b, R, 'vidSpp', 'Samples per frame', 4, 1024, 4, 'save', { int: true, title: 'Path-traced samples for every frame (more = cleaner, slower)' });
  if (flameActive()) slider(b, R, 'vidFlameSpp', 'Flame quality per frame', 4, 200, 1, 'save', { int: true });
  const note = el('div', 'note'); b.append(note);
  const refreshVidNote = () => { const d = vidDims(); note.innerHTML = `<b>${vidFrames()}</b> frames at <b>${d.w} × ${d.h}</b>. Frames render one at a time at full quality, so a path-traced video takes a while; Esc cancels.`; };
  refreshVidNote(); noteRefreshers.vid = refreshVidNote;
  const r3 = el('div', 'btns'); b.append(r3);
  button(r3, animPrev ? 'Stop preview' : 'Preview', startPreview, 'Play it in the view (raster preview, real time)');
  if (recBusy) button(r3, 'Cancel recording', () => { recCancel = true; });
  else {
    button(r3, 'Record MP4 + WebM', () => recordVideo(['mp4', 'webm']));
    button(r3, 'MP4', () => recordVideo(['mp4']));
    button(r3, 'WebM', () => recordVideo(['webm']));
  }
}

// GLB: the instances (materials from each copy, else the shape table, else Default) or the solid mesh
function glbBlob(solidOnly) {
  const cls = f => (!f || f === 'default' ? R.ptFinish : f) || 'matte';
  return exportGLB({
    groups: solidOnly ? [] : result.groups, detail: applied.detail, name: st.name || 'Syntaxis',
    resolve: gi => cls(R.shapeMat[gi]), rough: R.ptRough, ior: R.ptIor, glow: R.glow,
    solid: solidOnly ? solidMesh : null, solidClass: cls(R.shapeMat[SOLID_SLOT]),
  });
}
function bigWarn(kind) {
  const { tris } = countTris(result.groups, applied.detail);
  if (tris > 3e6) return confirm(`This ${kind} will hold ${(tris / 1e6).toFixed(1)} M triangles and may take a while (and a lot of memory). Continue?`);
  return true;
}
function buildExport() {
  const b = body('sec-export');
  b.append(el('div', 'sub2', 'Image'));
  { // sizes as in Campfire: multiples of the view, presets by aspect, or custom
    const opts = [['view1', 'View size', 'View'], ['view2', '2× view', 'View'], ['view3', '3× view', 'View'], ['view4', '4× view', 'View']];
    for (const [g, list] of SIZE_PRESETS) for (const [w, h, tag] of list) opts.push([`${w}x${h}`, `${w} × ${h}${tag ? ' (' + tag + ')' : ''}`, g]);
    opts.push(['custom', 'Custom…', 'Custom']);
    if (!opts.some(o => o[0] === R.imgSize)) R.imgSize = 'view2';
    select(b, R, 'imgSize', 'Image size', opts, 'save', () => { buildExport(); updateFrame(); });
  }
  if (R.imgSize === 'custom') {
    const row = el('div', 'row wide sizerow'); row.append(el('span', 'lab', 'Width × height'));
    const wi = el('input'), hi = el('input'); for (const i of [wi, hi]) { i.type = 'number'; i.min = 16; i.max = 32000; i.step = 1; }
    wi.value = R.imgW; hi.value = R.imgH;
    const ch = (which) => {
      let w = Math.max(16, Math.round(+wi.value || R.imgW)), h = Math.max(16, Math.round(+hi.value || R.imgH));
      if (R.imgLock) { const a = R.imgW / R.imgH; if (which === 'w') h = Math.max(16, Math.round(w / a)); else w = Math.max(16, Math.round(h * a)); }
      R.imgW = w; R.imgH = h; wi.value = w; hi.value = h; onChange('save'); updateFrame(); refreshSizeNote();
    };
    wi.addEventListener('change', () => ch('w')); hi.addEventListener('change', () => ch('h'));
    row.append(wi, el('span', 'x', '×'), hi); b.append(row);
    const cr = el('div', 'btns'); b.append(cr);
    check(cr, R, 'imgLock', 'Lock aspect', 'save');
    button(cr, 'Swap', () => { [R.imgW, R.imgH] = [R.imgH, R.imgW]; buildExport(); updateFrame(); onChange('save'); }, 'Landscape ↔ portrait');
    button(cr, 'View shape', () => { R.imgH = Math.max(16, Math.round(R.imgW * canvas.height / canvas.width)); buildExport(); updateFrame(); onChange('save'); }, 'Keep the width, take the height from the view’s shape');
  }
  const sizeNote = el('div', 'note'); b.append(sizeNote);
  const refreshSizeNote = () => {
    const d = exportDims();
    sizeNote.innerHTML = `Saves <b>${d.w} × ${d.h}</b> px` + (d.capped ? ` — scaled down from ${d.want.w} × ${d.want.h}: this GPU renders at most ${gpuLimit()} px a side (the flame render has no limit).` : '.') +
      (d.want.fixed ? ' The frame in the view shows what it will contain.' : '');
  };
  refreshSizeNote(); noteRefreshers.size = refreshSizeNote;
  if (exportSize().fixed) { const fr = el('div', 'btns'); b.append(fr); check(fr, R, 'showFrame', 'Show frame in the view', 'save', () => updateFrame()); }
  updateFrame();
  if (R.renderer === 'pt' && !(st.mode === 'chaos' && st.chaosRender === 'flame')) {
    slider(b, R, 'ptExportSpp', 'Render samples', 8, 8192, 8, 'save', { int: true, title: 'Samples per pixel for the exported path-traced image' });
    b.append(el('div', 'note', 'Path traced PNGs render progressively at the chosen size; the view shows progress. Esc cancels.'));
  }
  if (ptJob) { const cb2 = el('div', 'btns'); b.append(cb2); button(cb2, 'Cancel render', cancelPtJob); }
  if (st.mode === 'chaos' && st.chaosRender === 'flame') slider(b, R, 'flameExportSpp', 'Flame quality', 8, 400, 1, 'save', { int: true, title: 'Samples per pixel for the exported flame image' });
  const b1 = el('div', 'btns'); b.append(b1); button(b1, 'Save PNG', savePNG);
  buildVideo(b); lvPart = '';
  b.append(el('div', 'sub2', '3D model (instances)'));
  const b2 = el('div', 'btns'); b.append(b2);
  button(b2, 'GLB (glTF)', () => {
    if (!result || !result.count || !bigWarn('GLB')) return;
    try { download(glbBlob(false), `Syntaxis-${slug()}-${stamp()}.glb`); } catch (e) { alert('GLB export failed: ' + e.message); }
  }, 'Binary glTF with materials (matte, glossy, metal, mirror, glass, glow) and vertex colours — opens in Blender, three.js, Windows 3D Viewer');
  button(b2, 'OBJ + MTL', () => {
    if (!result || !result.count || !bigWarn('OBJ')) return;
    const name = `Syntaxis-${slug()}-${stamp()}`;
    const { obj, mtl } = exportOBJ(result.groups, applied.detail, name);
    download(obj, name + '.obj'); setTimeout(() => download(mtl, name + '.mtl'), 300);
  }, 'Wavefront OBJ with vertex colours + an MTL file with one material per colour');
  slider(b, R, 'stlSize', 'STL size (mm)', 10, 300, 1, 'save', { int: true, title: 'Longest side of the printed model' });
  const b3 = el('div', 'btns'); b.append(b3);
  button(b3, 'STL (instances)', () => {
    if (!result || !result.count || !bigWarn('STL')) return;
    const bb = result.bounds, ext = Math.max(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]) || 1;
    download(exportSTL(result.groups, applied.detail, R.stlSize / ext), `Syntaxis-${slug()}-${stamp()}.stl`);
  }, 'Every primitive as its own shell. For one merged printable surface use the Solid tab.');
  b.append(el('div', 'note', 'Instance STL keeps every primitive as its own overlapping shell. The <b>Solid</b> tab builds one watertight surface instead.'));
  b.append(el('div', 'sub2', 'EisenScript'));
  const b4 = el('div', 'btns'); b.append(b4);
  const es = () => exportEisen(Object.assign({}, applied, { bg: R.bgBot }), 'v' + VERSION);
  button(b4, 'Download .es', () => {
    if (applied.hop && applied.hop.on) { alert('A hopper crystal has no EisenScript form — export the geometry (OBJ, STL, glTF) instead.'); return; }
    if (applied.mode === 'chaos') { alert('EisenScript export works for Tree and Graph modes — the chaos game has no Structure Synth equivalent.'); return; }
    download(new Blob([es()], { type: 'text/plain' }), `Syntaxis-${slug()}.es`);
  });
  button(b4, 'Copy script', async () => {
    if (applied.hop && applied.hop.on) { alert('A hopper crystal has no EisenScript form.'); return; }
    if (applied.mode === 'chaos') { alert('EisenScript export works for Tree and Graph modes only.'); return; }
    try { await navigator.clipboard.writeText(es()); flash('EisenScript copied'); } catch (e) { alert(es()); }
  });
  const b4b = el('div', 'btns'); b.append(b4b);
  button(b4b, 'Import script…', () => openImport(), 'Paste EisenScript from Structure Synth / BrowserSynth');
  button(b4b, 'Load .es', () => $('loades').click());
  b.append(el('div', 'note', 'Paste into <a href="https://kronpano.github.io/BrowserSynth/" target="_blank" rel="noopener">BrowserSynth</a> or Structure Synth. Graph rules export as EisenScript rules (with maxdepth &gt; fallback). Inversions and a few Syntaxis-only features are listed in the script header.'));
  b.append(el('div', 'sub2', 'Preset'));
  const b5 = el('div', 'btns'); b.append(b5);
  button(b5, 'Save .json', () => download(new Blob([JSON.stringify({ app: 'Syntaxis', version: VERSION, state: st, render: R }, null, 1)], { type: 'application/json' }), `Syntaxis-${slug()}.json`));
  button(b5, 'Load .json', () => $('loadfile').click());
  button(b5, 'Copy share link', async () => {
    const url = location.href.split('#')[0] + '#s=' + btoa(unescape(encodeURIComponent(JSON.stringify(st))));
    try { await navigator.clipboard.writeText(url); flash('Link copied'); } catch (e) { prompt('Share link', url); }
  });
}
// ------------------------------------------------------------------ EisenScript import
const colorCtx = document.createElement('canvas').getContext('2d');
function cssColor(name) {
  colorCtx.fillStyle = '#010203'; colorCtx.fillStyle = name;
  const v = colorCtx.fillStyle;
  if (v === '#010203' && name.toLowerCase() !== '#010203') return null;
  if (v.startsWith('#')) return v;
  const m = v.match(/[\d.]+/g); return m ? '#' + m.slice(0, 3).map(x => (+x | 0).toString(16).padStart(2, '0')).join('') : null;
}
let lastImport = null; // { text, json }: the EisenScript the current design came from, while it is unedited
function doImport(text, pseed = 1, fit = true) {
  const r = importEisen(text, cssColor, pseed);
  if (r.background) { R.bgTop = r.background; R.bgBot = r.background; lsSet('render', R); }
  importNotes = r.notes;
  loadState(r.state, fit);
  lastImport = { text, json: JSON.stringify(st) };
  if (fit) flash('EisenScript imported');
  return r;
}
// Build (as in Structure Synth): a new random seed and a rebuild, so ambiguous rules (several rules with one name),
// "pick one", chances below 1 and the chaos game all come out differently. An unedited EisenScript import with
// random[a,b] values is imported again, so those are picked afresh too. The camera stays put.
function buildNew() {
  if (recBusy) return;
  const seed = 1 + Math.floor(Math.random() * 9999);
  const unedited = lastImport && JSON.stringify(st) === lastImport.json;
  if (unedited && /random\s*\[/i.test(lastImport.text)) doImport(lastImport.text, seed, false);
  st.seed = seed;
  buildStructure(); regen(false);
  if (unedited) lastImport.json = JSON.stringify(st);
  flash(`🎲 Seed ${seed}`);
}
function openImport() {
  const dlg = $('importdlg'); dlg.hidden = false; $('importerr').textContent = '';
  setTimeout(() => $('importtext').focus(), 0);
}
$('importcancel').addEventListener('click', () => { $('importdlg').hidden = true; });
$('importgo').addEventListener('click', () => {
  try { doImport($('importtext').value); $('importdlg').hidden = true; lsSet('tab', 'sec-structure'); buildTabs(); }
  catch (e) { $('importerr').textContent = e.message; }
});
$('loades').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  f.text().then(t => { try { doImport(t); } catch (err) { alert('Could not import: ' + err.message); } });
  e.target.value = '';
});

$('loadimg').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  setSceneImage(f, f.name).catch(err => alert('Could not read that image: ' + err.message));
  e.target.value = '';
});
$('loadshape').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  addShape(f, f.name, ownInto); ownInto = -1;
  e.target.value = '';
});
// drop on the view: an image becomes the scene image, an .obj or .stl a shape of your own, .es is imported, .json loads as a preset
{
  const vw = $('viewwrap');
  vw.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); vw.classList.add('dropping'); } });
  vw.addEventListener('dragleave', () => vw.classList.remove('dropping'));
  vw.addEventListener('drop', e => {
    vw.classList.remove('dropping');
    const f = e.dataTransfer && e.dataTransfer.files[0]; if (!f) return;
    e.preventDefault();
    if (/^image\//.test(f.type)) setSceneImage(f, f.name).then(() => flash('Scene image loaded — see Scene → Scene image')).catch(err => alert('Could not read that image: ' + err.message));
    else if (/\.es$|\.txt$/i.test(f.name)) f.text().then(t => { try { doImport(t); } catch (err) { alert('Could not import: ' + err.message); } });
    else if (isShapeName(f.name)) addShape(f, f.name);
    else if (/\.(flame|xml)$/i.test(f.name)) f.text().then(t => openFlame(t, f.name.replace(/\.(flame|xml)$/i, '')));
    else if (/\.json$/i.test(f.name)) { const dt = new DataTransfer(); dt.items.add(f); $('loadfile').files = dt.files; $('loadfile').dispatchEvent(new Event('change')); }
  });
}
$('loadflame').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  f.text().then(t => openFlame(t, f.name.replace(/\.(flame|xml)$/i, '')));
  e.target.value = '';
});
$('loadfile').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return;
  f.text().then(t => {
    try {
      const j = JSON.parse(t);
      if (j.render) { R = loadRender(j.render); lsSet('render', R); renderer.setPlanes(R.planes); }
      loadState(j.state || j);
    } catch (err) { alert('Could not read that preset: ' + err.message); }
  });
  e.target.value = '';
});

let flashT = 0;
function flash(msg) { if (window.__kit && !window.__kit.itemShown('hint')) { window.__kit.toast(msg); return; } const h = $('hint'); h.textContent = msg; clearTimeout(flashT); flashT = setTimeout(setHint, 1800); }
function setHint() { $('hint').textContent = coarse ? 'drag orbit · pinch zoom · two fingers pan · double-tap fit' : 'drag orbit · right-drag / shift pan · wheel zoom · double-click fit'; }

// ------------------------------------------------------------------ building blocks
function insertBlock(id) {
  if (!id) return;
  const B = BLOCKS.find(x => x.id === id);
  if (B.graphOnly && st.mode !== 'graph') { st.mode = 'graph'; st.rules = rulesFromMaps(st); selRule = 0; }
  const msg = applyBlock(st, id, selRule);
  sel = Math.max(0, curMaps().length - 1);
  scriptDirty = false;
  buildAll(); onChange('map');
  flash(msg);
}

// ------------------------------------------------------------------ rule graph
let graphHost = null;
const graphCallbacks = {
  onRule: i => { selRule = i; sel = 0; buildRules(); buildMaps(); renderer.setMapOverlay(curMaps(), sel, placeAff(applied && applied.place)); requestRender(); refreshBigGraph(); },
  onMap: (i, j) => {
    selRule = i; sel = j; buildRules(); buildMaps(); renderer.setMapOverlay(curMaps(), sel, placeAff(applied && applied.place)); requestRender(); refreshBigGraph();
    if (document.body.classList.contains('tabbed')) { lsSet('tab', 'sec-maps'); buildTabs(); }
    else $('sec-maps').scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
  onConnect: (a, b) => {
    st.rules[a].maps.push(M({ tx: .25, s: .5, target: b, color: randColor() }));
    selRule = a; sel = st.rules[a].maps.length - 1;
    buildAll(); onChange('map'); refreshBigGraph();
    flash(`Map added: ${st.rules[a].name} → ${st.rules[b].name}`);
  },
};
function refreshGraph() {
  if (st.mode === 'graph' && graphHost && graphHost.isConnected) drawRuleGraph(graphHost, st, { rule: selRule, map: sel }, graphCallbacks, { width: graphHost.clientWidth || 300 });
}
function refreshBigGraph() { if (!$('graphdlg').hidden) drawRuleGraph($('graphbig'), st, { rule: selRule, map: sel }, graphCallbacks, { big: true, width: $('graphbig').clientWidth || 900 }); }
function openGraph() { $('graphdlg').hidden = false; refreshBigGraph(); }
$('graphclose').addEventListener('click', () => { $('graphdlg').hidden = true; });

// ------------------------------------------------------------------ script panel (two-way)
let scriptDirty = false, scriptTimer = 0, scriptHold = false, scriptLive = lsGet('scriptLive', true);
// ------------------------------------------------------------------ space groups
// The Space group section grows the structure from one of the 230 crystallographic space groups: every
// seed point × symmetry operation becomes a map that fixes the seed's image and applies that operation's
// rotation or mirror, shrunk by the contraction. Changing anything here rewrites the maps (Undo restores).
const sgCur = () => st.sg || sgDraft;
function applySG(rebuildSelf = false, fit = false, now = false) {   // now: explicit actions build at once, sliders follow Confirm changes
  const first = !(st.sg && st.sg.on);
  const sg = Object.assign({}, SG_DEFAULT, sgCur(), { on: true });
  const { parts, info } = sgStateParts(sg, st.maxObjects);
  Object.assign(st, parts);
  sgInfo = info;
  if (first) { st.colorMode = 'index'; st.grad = st.grad || null; }
  if (!st.name || st.name === 'Untitled' || /^Space group /.test(st.name)) st.name = `Space group ${info.g.n} ${sgSymbol(info.g.hm)}`;
  sel = 0; selRule = 0; scriptDirty = false;
  if (fit || first) sgFitNext = true;
  buildStructure(); buildRules(); buildMaps(); buildColour();
  if (rebuildSelf || first) buildSG(); else refreshSGInfo();
  buildTabs();
  if (now) { sgFitNext = false; regen(fit || first); } else onChange('map');
}
function sgGo(n) { sgCur().n = ((n - 1) % 230 + 230) % 230 + 1; applySG(true, true, true); }
function refreshSGInfo() {
  if (!sgInfoEl) return;
  const sg = sgCur(), g = SPACE_GROUPS[sg.n - 1], on = st.sg && st.sg.on;
  const sys = g.sys[0].toUpperCase() + g.sys.slice(1);
  let h = `<b>${sgSymbol(g.hm)}</b> (No. ${g.n}) · ${sys} · point group ${g.pg} · ${g.ops.length} operation${g.ops.length > 1 ? 's' : ''}<br>Hall symbol ${g.hall}${g.ex ? ` · example: ${g.ex}` : ''}`;
  if (on && sgInfo && sgInfo.g.n === g.n) {
    h += `<br>${sgInfo.total} maps (${sg.seeds} seed${sg.seeds > 1 ? 's' : ''} × the distinct sites of the group)`;
    if (st.mode === 'tree' && sgInfo.used < sgInfo.total) h += ` · <span class="warn">the tree uses ${sgInfo.used} of them, evenly spaced, so depth ${sgInfo.depth} fits Max objects. Attractor mode uses all.</span>`;
    else if (st.mode === 'tree' && sgInfo.depth < sg.depth) h += ` · <span class="warn">depth lowered to ${sgInfo.depth} to fit Max objects</span>`;
  }
  sgInfoEl.innerHTML = h;
}
function buildSG() {
  const b = body('sec-sg');
  const sg = sgCur(), on = st.sg && st.sg.on;
  if (on && (!sgInfo || sgInfo.g.n !== sg.n)) sgInfo = sgStateParts(Object.assign({}, SG_DEFAULT, sg), st.maxObjects).info;
  if (!on) b.append(el('div', 'note', 'Grow the structure from one of the 230 crystallographic space groups. Each seed point is copied by every symmetry operation of the group, and each copy becomes a map. <b>Changing anything here replaces the current maps</b> (Undo brings them back).'));
  const opts = SPACE_GROUPS.map(g => [g.n, sgLabel(g), g.sys[0].toUpperCase() + g.sys.slice(1)]);
  select(b, sgCur, 'n', 'Group', opts, 'none', () => applySG(true, true, true));
  { // jump: number, symbol or example name (on Enter, so typing 225 doesn't stop at 2 and 22)
    const row = el('div', 'row wide'); row.dataset.wide = ''; row.append(el('span', 'lab', 'Find'));
    const i = el('input'); i.type = 'text'; i.placeholder = 'No., symbol or mineral ⏎'; i.title = 'A number (227), a symbol (Fd-3m) or an example (spinel), then Enter'; i.dataset.label = 'Find';
    i.addEventListener('change', () => { const n = findSpaceGroup(i.value); if (n) sgGo(n); else flash('No space group matches “' + i.value + '”'); });
    row.append(i); b.append(row);
  }
  const nav = el('div', 'btns'); b.append(nav);
  button(nav, '‹ Prev', () => sgGo(sgCur().n - 1), 'Previous space group');
  button(nav, 'Next ›', () => sgGo(sgCur().n + 1), 'Next space group');
  button(nav, '🎲 Group', () => sgGo(1 + Math.floor(Math.random() * 230)), 'A random space group');
  button(nav, '🎲 Seeds', () => { sgCur().seed = 1 + Math.floor(Math.random() * 9999); applySG(true, true, true); }, 'New seed positions');
  if (!on) { const go = el('div', 'btns'); b.append(go); button(go, 'Use this space group', () => applySG(true, true, true), 'Replace the maps with this group’s'); }
  select(b, sgCur, 'as', 'Build as', [['tree', 'Solid (tree recursion)'], ['chaos', 'Attractor (chaos game)']], 'none', () => applySG(true, true, true));
  slider(b, sgCur, 'seeds', 'Seed points', 1, 6, 1, 'none', { int: true, after: () => applySG(), title: 'How many points the group copies; every point gives one map per symmetry site' });
  slider(b, sgCur, 'seed', 'Seed', 1, 9999, 1, 'none', { int: true, after: () => applySG(), title: 'Where the seed points sit in the cell' });
  slider(b, sgCur, 's', 'Contraction', 0.24, 0.68, 0.005, 'none', { after: () => applySG(), title: 'How much each map shrinks: low = sparse dust, high = dense and overlapping' });
  if (sgCur().as !== 'chaos') slider(b, sgCur, 'depth', 'Depth', 1, 6, 1, 'none', { int: true, after: () => applySG(), title: 'Recursion levels. Large groups use fewer of their maps so this depth fits Max objects' });
  b.append(el('div', 'sub2', 'Unit cell'));
  const g = SPACE_GROUPS[sgCur().n - 1];
  check(b, sgCur, 'unlock', 'Unlock (distort freely)', 'none', v => {
    if (v) { const c = sgCell(Object.assign({}, sgCur(), { unlock: false })); Object.assign(sgCur(), { bR: c.b, cR: c.c, al: c.al, be: c.be, ga: c.ga }); }
    applySG(true, false, true);
  });
  const keys = sgCur().unlock ? ['bR', 'cR', 'al', 'be', 'ga'] : SG_CELL_KEYS[g.sys];
  const META = { bR: ['b / a', 0.5, 2, 0.01], cR: ['c / a', 0.5, 2.5, 0.01], al: ['α°', 60, 120, 1], be: ['β°', 60, 120, 1], ga: ['γ°', 60, 120, 1] };
  keys.forEach(k => slider(b, sgCur, k, META[k][0], META[k][1], META[k][2], META[k][3], 'none', { after: () => applySG() }));
  if (!keys.length) b.append(el('div', 'note', 'Cubic: a = b = c and every angle is 90°. Unlock to distort.'));
  else if (!sgCur().unlock) b.append(el('div', 'note', `The sliders are the ones a ${g.sys} cell allows; the rest are fixed by its symmetry.`));
  else b.append(el('div', 'note', 'Unlocked: the cell ignores its crystal system, so the operations are no longer pure rotations and mirrors. Each map is shrunk a little more where needed so it still contracts.'));
  sgInfoEl = named(el('div', 'note'), 'info', 'About the group'); b.append(sgInfoEl); refreshSGInfo();
}

// ------------------------------------------------------------------ hopper crystals
// The Hopper section makes fractal bismuth hopper crystals (engine/hopper.js, from Hopperforge) two ways:
//  • as maps (default): the growth rules become maps of the Hopper primitive in Tree mode, so the Maps section,
//    variations, rules and everything else work on them; changing a setting here rewrites the maps (Undo restores);
//  • free growth: the original random grower, which grows in place of the maps (not editable as maps).
let hopDraft = null;
const hopCur = () => (st.hop ? st.hop : (hopDraft || (hopDraft = Object.assign({}, HOP_DEFAULT, { as: 'maps' }))));
const hopAs = () => hopCur().as || (st.hop && st.hop.on ? 'grow' : 'maps');
// keepHop: called from a Hopper slider being dragged or wheel-scrolled — rewrite the maps and regenerate now, but
// leave the Hopper section's controls in place (rebuilding them would swap out the very field being scrolled) and
// rebuild the other sections once the changes pause.
let hopRebuildT = 0;
function applyHopMaps(fit = false, keepHop = false) {
  const parts = hopStateParts(hopCur(), MAP_DEFAULT);
  Object.assign(st, parts);
  if (st.iso) st.iso.on = false;
  const mat = parts.hop.material, cur = R.shapeMat[PRIM_INDEX.hopper];
  if ((!cur || cur === 'default') && ['matte', 'glossy', 'metal', 'mirror', 'glass', 'glow'].includes(mat)) { R.shapeMat[PRIM_INDEX.hopper] = mat; lsSet('render', R); }
  if (!st.name || st.name === 'Untitled' || !/hopper|bismuth/i.test(st.name)) st.name = 'Hopper crystal';
  sel = 0; selRule = 0; scriptDirty = false;
  if (!keepHop) { buildAll(); regen(fit); syncScript(); return; }
  regen(fit);
  clearTimeout(hopRebuildT);
  hopRebuildT = setTimeout(() => {
    syncers.length = 0; renderer.setPlanes(R.planes);
    buildStructure(); buildRules(); buildMaps(); buildSG(); buildShape(); buildColour(); buildScene(); buildRender(); buildSolidSec(); buildExport();
    buildTabs(); syncScript();
  }, 350);
}
function hopGrow(on) {
  if (on) {
    st.hop = Object.assign({}, HOP_DEFAULT, hopCur(), { on: true, as: 'grow' });
    if (st.iso) st.iso.on = false;
    if (!['box', 'rbox', 'cbox'].includes(st.prim)) st.prim = 'box';
    if (!st.name || st.name === 'Untitled' || !/hopper/i.test(st.name)) st.name = 'Hopper crystal';
  } else if (st.hop) { hopDraft = Object.assign({}, st.hop, { on: false }); delete st.hop; }
  scriptDirty = false;
  buildAll(); regen(true); syncScript();
}
function buildHopper() {
  const b = body('sec-hopper'), H = hopCur, grow = !!(st.hop && st.hop.on), asMaps = hopAs() === 'maps';
  const made = !!(st.hop && !st.hop.on && st.hop.as === 'maps');
  b.append(el('div', 'note', 'Fractal <b>bismuth hopper crystals</b>: stepped square crystals with smaller ones on the corners, sideways off the faces, on the terraces and on top, coloured by the oxide film (gold → magenta → blue → teal).'));
  select(b, H, 'as', 'Build as', [['maps', 'Maps (editable, variations)'], ['grow', 'Free growth (random)']], 'none', v => {
    if (v === 'grow') hopGrow(true); else { if (st.hop && st.hop.on) { st.hop.on = false; } applyHopMaps(true); }
  }, { title: 'Maps: the growth rules become maps of the Hopper shape — edit them, add variations, use rules. Free growth: the original Hopperforge grower, more random, not editable as maps' });
  if (asMaps && !made) {
    b.append(el('div', 'note', 'Makes maps of the <b>Hopper</b> shape in Tree mode: one map per growth rule, its chance as the map’s <b>p</b>. <b>This replaces the current maps</b> (Undo brings them back).'));
    const go = el('div', 'btns'); b.append(go);
    button(go, 'Make hopper maps', () => applyHopMaps(true), 'Replace the maps with the hopper’s').classList.add('primary');
  }
  if (!asMaps && !grow) {
    const go = el('div', 'btns'); b.append(go);
    button(go, 'Grow a hopper crystal', () => hopGrow(true)).classList.add('primary');
  }
  if (made || grow) {
    const bt = el('div', 'btns'); b.append(bt);
    if (grow) {
      button(bt, '🎲 New seed', () => { st.hop.seed = 1 + Math.floor(Math.random() * 9999); syncers.forEach(f => f()); onChange('regen'); }, 'Grow a different crystal with the same settings');
      button(bt, 'Back to maps', () => hopGrow(false), 'Turn free growth off; the maps come back');
    } else {
      button(bt, '🎲 New seed', () => { st.seed = 1 + Math.floor(Math.random() * 9999); syncers.forEach(f => f()); onChange('regen'); }, 'A different random pick of which crystals grow (Structure seed)');
      b.append(el('div', 'note', 'These are ordinary maps now: edit them in <b>Maps</b>, add variations, switch to Graph. Moving a slider here rewrites them from these settings.'));
    }
  }
  if (!made && !grow) return;
  const kind = grow ? 'regen' : 'none', after = grow ? undefined : () => applyHopMaps(false, true);
  const sl = (k, lab, lo, hi, stp, o = {}) => slider(b, H, k, lab, lo, hi, stp, kind, Object.assign({ after }, o));
  const se = (k, lab, opts, o = {}) => select(b, H, k, lab, opts, kind, grow ? null : () => applyHopMaps(false), o);
  if (grow) sl('seed', 'Seed', 1, 9999, 1, { int: true });
  sl('levels', 'Levels', 1, 6, 1, { int: true, title: 'Generations of crystals growing on each other (the fractal depth)' });
  se('profile', 'Profile', HOP_PROFILES, { title: 'Bowl: walls step down into a hollow middle, like a real hopper. Ziggurat: steps rise to the middle' });
  sl('rings', 'Steps', 2, 12, 1, { int: true, title: 'Square rings (terraces) per crystal' });
  if (grow) sl('ringJitter', 'Step jitter', 0, 3, 0.1);
  sl('depth', 'Height', 0.1, 1, 0.01, { title: 'Crystal height relative to its width' });
  if (grow) { sl('aspect', 'Aspect', 0.5, 2, 0.01); sl('aspectJitter', 'Aspect jitter', 0, 0.5, 0.01); }
  sl('twist', 'Spiral twist °', 0, 15, 0.1, { title: 'Each step turns a little against the one below, winding the terraces into a growth spiral' });
  if (grow) { se('chirality', 'Spiral turns', [['random', 'Either way'], ['cw', 'Clockwise'], ['ccw', 'Anticlockwise']]); sl('shell', 'Hollow walls', 0, 1, 0.01); }
  b.append(el('div', 'sub2', 'Growth (the fractal part)'));
  sl('childScale', 'Child size', 0.15, 0.8, 0.01, { title: 'Size of each new crystal relative to the one it grows on' });
  sl('scaleJitter', 'Size jitter', 0, 0.6, 0.01);
  sl('corner', 'On corners', 0, 1, 0.01, { title: 'Chance of a crystal on each rim corner' });
  sl('side', 'Off the faces', 0, 1, 0.01, { title: 'Chance of a crystal growing sideways out of each side face, at 90°' });
  sl('terrace', 'On terraces', 0, 1, 0.01, { title: 'Chance of a small crystal on the middle step' });
  sl('stack', 'Stacked on top', 0, 1, 0.01, { title: 'Chance of a larger crystal seated in the bowl or on top of the ziggurat' });
  b.append(el('div', 'sub2', 'Colour'));
  select(b, H, 'colour', 'Colour by', HOP_COLOURS, kind, () => { if (!grow) applyHopMaps(false); buildHopper(); }, { title: 'Oxide film: the levels run through the thin-film colours (written into the gradient). Iris gradient: the Colour section’s gradient across the levels. Base: the Colour section’s base colour' });
  if (H().colour === 'film') {
    sl('filmBase', 'Film (nm)', 0, 400, 1, { title: 'Oxide thickness on the first crystal: about 40 gold, 60 violet, 140 gold, 160 magenta, 180 blue, 200 teal' });
    sl('filmLevel', 'Thicker per level', 0, 120, 1, { title: 'Each generation’s oxide is this much thicker' });
    if (grow) { sl('filmRing', 'Thicker per step', 0, 30, 0.5); sl('filmJitter', 'Film jitter', 0, 150, 1); }
  }
  if (H().colour === 'level') b.append(el('div', 'note', 'Pick the gradient in <b>Colour</b> (Iris gradients included); it runs from the first level to the last.'));
  if (grow) select(b, H, 'material', 'Material', MATERIALS, 'regen');
  else b.append(el('div', 'note', 'Material: Shape → By shape → Hopper (set to Metal when the maps were made).'));
}

// ------------------------------------------------------------------ isometric sculptures
// engine/iso.js: square bars along the three cube axes only, built in place of the maps. The Isometric view looks down
// the cube diagonal (orthographic), where the axes are 120° apart and the pieces seem to interlock.
let isoDraft = null;
const isoCur = () => (st.iso ? st.iso : (isoDraft || (isoDraft = Object.assign({}, ISO_DEFAULT))));
function isoView(fitNow = true) { // fitNow false: a regen(fit) is on its way and will frame it
  Object.assign(renderer.cam, { yaw: Math.PI / 4, pitch: Math.asin(1 / Math.sqrt(3)), ortho: true });
  dirty = camDirty = true;
  if (fitNow) { renderer.fit(); syncers.forEach(f => f()); }
}
function isoOn(on) {
  if (on) {
    st.iso = Object.assign({}, ISO_DEFAULT, isoCur(), { on: true });
    if (st.hop) st.hop.on = false;
    if (!['box', 'rbox', 'cbox'].includes(st.prim)) st.prim = 'box';
    if (!st.name || st.name === 'Untitled' || !/iso/i.test(st.name)) st.name = 'Isometric sculpture';
  } else if (st.iso) { isoDraft = Object.assign({}, st.iso, { on: false }); delete st.iso; }
  scriptDirty = false;
  if (on) isoView(false);
  buildAll(); regen(true); syncScript();
}
function buildIso() {
  const b = body('sec-iso'), on = !!(st.iso && st.iso.on), I = isoCur;
  b.append(el('div', 'note', '<b>Isometric sculptures</b>: bars along the three cube axes only, like welded “impossible” steel sculptures. In the <b>Isometric view</b> (looking down the cube diagonal) the axes sit 120° apart, cube loops read as flat hexagons, x-y-z runs as triangles, and the bars seem to interlock.'));
  const bt = el('div', 'btns'); b.append(bt);
  if (!on) { button(bt, 'Build an isometric sculpture', () => isoOn(true), 'Builds in place of the maps (they are kept)').classList.add('primary'); return; }
  const pat = I().pattern, uses = ISO_USES[pat] || [];
  button(bt, '◇ Isometric view', isoView, 'Look straight down the cube diagonal, orthographic');
  button(bt, '🎲 New seed', () => {
    st.iso.seed = 1 + Math.floor(Math.random() * 9999);
    // patterns that only vary through Randomness: give it some, or a new seed would change nothing
    if (uses.includes('random') && !(+st.iso.random > 0)) { st.iso.random = 0.35; flash('Randomness set to 0.35 so the seed has something to change'); }
    syncers.forEach(f => f()); onChange('regen');
  }, 'A different random version of this pattern');
  button(bt, 'Back to maps', () => isoOn(false), 'Turn the sculpture off; the maps come back');
  const sl = (k, lab, lo, hi, stp, o = {}) => { if (!o.always && !uses.includes(k)) return; slider(b, I, k, lab, lo, hi, stp, 'regen', o); };
  const se = (k, lab, opts, o = {}) => { if (!o.always && !uses.includes(k)) return; select(b, I, k, lab, opts, 'regen', o.after || null, o); };
  se('pattern', 'Pattern', ISO_PATTERNS, { always: true, after: () => buildIso(), title: 'Hexagon rings and Impossible triangles: cube loops and x-y-z runs that read as flat shapes in the isometric view. Walk / Hooks: random lattice paths repeated around the diagonal. Fractal: every edge of a loop replaced by a small motif. Hilbert: the space-filling curve. Space frame: a grid with random bars removed' });
  slider(b, I, 'seed', 'Seed', 1, 9999, 1, 'regen', { int: true, title: uses.includes('random') ? 'Picks the random variations — only when Randomness is above 0' : 'Picks the random path / layout' });
  sl('random', 'Randomness', 0, 1, 0.01, { title: 'How much the seed varies this pattern: sizes, positions, handedness (rings, triangles), flipped motifs (fractal), turns and cuts (Hilbert). 0 = the regular form, and the seed does nothing' });
  if (pat === 'rings' || pat === 'tribar') {
    sl('size', pat === 'rings' ? 'Ring size' : 'Triangle size', 1, 16, 1, { int: true, title: 'Cube side, in lattice steps' });
    sl('count', pat === 'rings' ? 'Rings' : 'Triangles', 1, 9, 1, { int: true, title: '1–3 are pushed out along the three axes; 4–6 and 7–9 further, alternating handedness' });
    sl('offset', 'Offset', 0, 12, 1, { int: true, title: 'How far each one is pushed out; less than the size makes them interlock' });
    sl('nest', 'Nested inside', 0, 6, 1, { int: true, title: 'Smaller copies inside each one, sharing its centre in the view — triangles 3 steps smaller each, hexagons 2 smaller and turning alternate ways' });
    check(b, I, 'flip', 'Mirror (handedness)', 'regen');
  } else if (pat === 'walk') {
    sl('steps', 'Steps', 2, 60, 1, { int: true, title: 'Turns in the random path' });
    sl('maxRun', 'Longest run', 1, 8, 1, { int: true, title: 'Each straight run is 1 to this many lattice steps' });
  } else if (pat === 'hooks') {
    sl('hooks', 'Hooks', 1, 40, 1, { int: true, title: 'Random short paths, each repeated by the symmetry' });
    sl('hookLen', 'Turns per hook', 2, 8, 1, { int: true });
    sl('maxRun', 'Longest run', 1, 8, 1, { int: true });
    sl('spread', 'Spread', 1, 16, 1, { int: true, title: 'How far from the centre the hooks start' });
  } else if (pat === 'fractal') {
    se('base', 'Start from', ISO_BASES);
    se('motif', 'Motif', ISO_MOTIFS, { title: 'What every edge becomes: F forward, U/D up/down, L/R left/right (one step each); the up direction turns 90° every level so the curve goes 3D' });
    sl('levels', 'Levels', 0, 4, 1, { int: true, title: 'Times every edge is replaced by the motif' });
    check(b, I, 'flip', 'Mirror the loop', 'regen');
  } else if (pat === 'hilbert') {
    sl('order', 'Order', 1, 4, 1, { int: true, title: '1: 8 cells, 2: 64, 3: 512, 4: 4096 — one unbroken path through every cell of the cube' });
  } else if (pat === 'truss') {
    sl('grid', 'Grid', 1, 8, 1, { int: true, title: 'Cells along each side of the grid' });
    sl('keep', 'Bars kept', 0.02, 1, 0.01, { title: 'Chance of keeping each bar (decided once per symmetry group)' });
    se('shape', 'Outline', ISO_SHAPES);
  }
  if (uses.includes('sym')) select(b, I, 'sym', 'Symmetry', [[1, 'None'], [3, '3-fold (turn about the diagonal)'], [6, '6-fold (+ point mirror)']], 'regen');
  b.append(el('div', 'sub2', 'Bars'));
  select(b, I, 'profile', 'Profile', ISO_PROFILES, 'regen', () => buildIso(), { title: 'Square tube (the Shape section’s Box / Rounded / Bevelled box), flat bar, or round rod' });
  slider(b, I, 'bar', 'Bar width', 0.05, 0.9, 0.01, 'regen', { title: 'Bar thickness as a fraction of one lattice step (the smallest step for fractals)' });
  if (I().profile === 'flat') slider(b, I, 'depth', 'Depth', 0.1, 4, 0.01, 'regen', { title: 'The flat bar’s other side, as a multiple of its width' });
  select(b, I, 'corners', 'Corners', ISO_CORNERS, 'regen', null, { title: 'Solid: bars run past each other so corners close up. Notched: bars end at the corner point, leaving a notch. Open: bars stop short, so every run stands apart' });
  select(b, I, 'colour', 'Colour by', ISO_COLOURS, 'regen', null, { title: 'Base colour, or the Colour section’s (Iris) gradient across the directions, along the paths, by piece, or by depth along the view' });
  select(b, I, 'material', 'Material', MATERIALS, 'regen');
  // greebles: the Shape section's detail pass, set up for the bars (on-axis styles, sized from the bar width)
  b.append(el('div', 'sub2', 'Greebles'));
  const G = st.giz, gr = el('div', 'btns'); b.append(gr);
  check(gr, G, 'on', 'Greebles on the bars', 'regen', () => {
    if (G.on && !G.barFit) Object.assign(G, { style: G.style === 'mixed' ? 'isomix' : G.style, barFit: true, size: 0.25 });
    buildIso(); buildShape();
  });
  if (G.on) {
    select(b, G, 'style', 'Greeble style', GIZ_STYLES, 'regen', () => { buildIso(); buildShape(); }, { title: 'Isometric mix and the Isometric styles keep to boxes on the three axes, so they read in the isometric view; the other styles work too. My mix picks among the styles you tick' });
    styleChecklist(b, () => st.giz, 'regen', () => { buildIso(); buildShape(); });
    slider(b, G, 'density', 'Greeble density', 0, 1, 0.01, 'regen');
    slider(b, G, 'size', 'Greeble size', 0.03, 2, 0.01, 'regen', { title: G.barFit ? '0.25 fits the bars' : 'Relative to the whole structure (Size from the bar width is off in Shape → Detail)' });
    slider(b, G, 'height', 'Greeble relief', 0.1, 2, 0.01, 'regen', { title: 'How far the parts stand off the bars (Isometric styles: how many steps high)' });
    slider(b, G, 'seed', 'Greeble seed', 1, 9999, 1, 'regen', { int: true });
    b.append(el('div', 'note', 'More greeble settings (tops / sides / undersides, material, glow, budget) are in Shape → Detail.'));
  }
  b.append(el('div', 'note', 'Brushed steel look: Material Metal, path tracer, a little Roughness, and a lighter background or brighter lights (metal shows what it reflects).'));
}

function buildScriptSec() {
  const b = body('sec-script');
  b.append(el('div', 'note', 'The whole structure as text. Edit it here, or with the controls; each updates the other.'));
  const ta = el('textarea', 'script'); ta.id = 'scripttext'; ta.spellcheck = false; ta.wrap = 'off';
  ta.setAttribute('autocapitalize', 'off'); ta.setAttribute('autocomplete', 'off');
  b.append(ta);
  const msg = el('div', 'scripterr'); msg.id = 'scriptmsg'; b.append(msg);
  const bt = el('div', 'btns'); b.append(bt);
  button(bt, 'Apply', () => applyScript(true), 'Apply the script (Ctrl+Enter)').classList.add('primary');
  button(bt, 'Revert', () => { scriptDirty = false; scriptHold = false; syncScript(); setScriptMsg(''); }, 'Throw away text edits and show the current structure');
  button(bt, 'Copy', async () => { try { await navigator.clipboard.writeText(ta.value); flash('Script copied'); } catch (e) { ta.select(); } });
  const lv = el('label', 'chk'); const c = el('input'); c.type = 'checkbox'; c.checked = scriptLive;
  c.addEventListener('change', () => { scriptLive = c.checked; lsSet('scriptLive', scriptLive); });
  lv.append(c, document.createTextNode(' Live')); lv.title = 'Apply automatically when you pause typing and the script is valid'; bt.append(lv);
  const det = el('details', 'syntax'); det.append(el('summary', null, 'Syntax'));
  const pre = el('pre'); pre.textContent = SYNTAX_HELP; det.append(pre); b.append(det);
  ta.addEventListener('input', () => {
    scriptDirty = true; ta.classList.add('dirty');
    clearTimeout(scriptTimer);
    if (scriptLive) scriptTimer = setTimeout(() => applyScript(false), 650);
  });
  ta.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); applyScript(true); }
    else if (e.key === 'Tab') { e.preventDefault(); const s0 = ta.selectionStart; ta.setRangeText('  ', s0, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); }
  });
  ta.addEventListener('blur', () => { if (scriptHold && !scriptDirty) { scriptHold = false; syncScript(); } });
  msg.addEventListener('click', () => { const ln = +msg.dataset.line; if (ln) gotoLine(ta, ln); });
  syncScript();
}
function gotoLine(ta, ln) {
  const lines = ta.value.split('\n'); let pos = 0;
  for (let i = 0; i < ln - 1 && i < lines.length; i++) pos += lines[i].length + 1;
  ta.focus(); ta.setSelectionRange(pos, pos + (lines[ln - 1] || '').length);
  ta.scrollTop = Math.max(0, (ln - 4) * 17);
}
function setScriptMsg(text, line, ok) {
  const m = $('scriptmsg'); if (!m) return;
  m.className = ok ? 'scriptok' : 'scripterr'; m.textContent = text; m.dataset.line = line || '';
  const ta = $('scripttext'); if (ta) ta.classList.toggle('bad', !!line);
}
function syncScript() {
  const ta = $('scripttext');
  if (!ta || scriptDirty || scriptHold) return;
  const txt = scriptOf(st);
  if (ta.value !== txt) { const top = ta.scrollTop; ta.value = txt; ta.scrollTop = top; }
  ta.classList.remove('dirty', 'bad');
}
function applyScript(explicit) {
  clearTimeout(scriptTimer);
  const ta = $('scripttext'); if (!ta) return;
  const r = parseScript(ta.value, st);
  if (r.errors.length) { const e = r.errors[0]; setScriptMsg(`Line ${e.line}: ${e.msg}`, e.line); return; }
  st = sanitize(r.state);
  selRule = Math.min(selRule, Math.max(0, st.rules.length - 1)); sel = Math.min(sel, Math.max(0, curMaps().length - 1));
  scriptDirty = false; ta.classList.remove('dirty', 'bad');
  scriptHold = !explicit && document.activeElement === ta; // live: don't reformat under the cursor until you leave the box
  buildAll();
  setScriptMsg(explicit ? 'Applied ✓' : 'Live ✓', 0, true);
  if (explicit) { scriptHold = false; regen(false); } else { requestRegen(); renderer.setMapOverlay(curMaps(), sel, placeAff(applied && applied.place)); }
  if (explicit) syncScript();
}

// ------------------------------------------------------------------ looks: pictures, variations, Evolve, Surprise me (ui/onpicture.js)
// A look is { st }: the whole structure. Light, background and camera stay as they are.
const rnd = mulberry32((Date.now() & 0xffffff) ^ 0x9e3779b9);
const LOOK_GROUPS = [['Structures', p => !p.group && !p.mode && p.pick !== 'one'], ['Trees, cities and machines', p => p.mode === 'graph'], ['Tentacles and vines', p => !p.mode && p.pick === 'one'], ['Isometric sculptures', p => p.group === 'iso'],
  ['Bismuth crystals', p => p.group === 'hop'], ['Space groups', p => p.group === 'sg'], ['Dust and flames', p => p.mode === 'chaos'], ['Simple beginnings', p => p.group === 'start']];
const lookName = n => n.replace(/ \((graph|chaos|flame|inversion|free growth|bend|spherefold|twist|swirl)\)$/, '');
const viewAspect = () => (canvas.clientWidth || 1) / (canvas.clientHeight || 1);
const START_CAM = { yaw: 0.7, pitch: 0.45, fov: 40, ortho: false }, ISO_CAM = { yaw: Math.PI / 4, pitch: Math.asin(1 / Math.sqrt(3)), fov: 40, ortho: true };
// where the camera is compared with home, in structure sizes, so a new structure is seen the same way
function camRel() {
  const c = renderer.cam; if (!home || !camMoved()) return null;
  return { zoom: c.dist / home.dist, off: c.target.map((v, i) => (v - home.target[i]) / home.dist) };
}
function placeCam(rel) { if (rel) { const c = renderer.cam, d = c.dist; c.dist *= rel.zoom; c.target = c.target.map((v, i) => v + rel.off[i] * d); } }
function camMoved() {
  const c = renderer.cam, h = home; if (!h) return false;
  return Math.abs(c.pitch - h.pitch) > 1e-3 || (!R.spin && Math.abs(c.yaw - h.yaw) > 1e-3) || Math.abs(c.dist / h.dist - 1) > 1e-3 || !!c.ortho !== !!h.ortho || c.target.some((v, i) => Math.abs(v - h.target[i]) > 1e-3 * h.dist);
}
// Takes a look as the structure being edited: one undo step
function adoptLook(s, fresh) {
  const rel = fresh ? null : camRel(), c = renderer.cam, turned = { yaw: c.yaw, pitch: c.pitch, ortho: c.ortho }, h0 = home;
  st = sanitize(clone(s)); sel = 0; selRule = 0; scriptDirty = false; scriptHold = false; importNotes = [];
  buildAll(); regen(false);
  if (fresh) Object.assign(c, st.iso && st.iso.on ? ISO_CAM : START_CAM);
  else if (h0) Object.assign(c, { yaw: h0.yaw, pitch: h0.pitch, ortho: h0.ortho });
  renderer.fit(); home = framed();
  if (!fresh) { Object.assign(c, turned); placeCam(rel); }
  dirty = camDirty = true;
}
// A small picture of a look, drawn off to the side: the view, its structure and its camera are put back in the same task
async function drawLook(look, w, h) {
  const s = sanitize(clone(look.st)), small = w < 120;
  if (usesCampfire(s) && !cfReady()) await loadCampfire();
  s.maxObjects = Math.min(s.maxObjects, small ? 40000 : w > 400 ? 300000 : 120000); s.chaosN = Math.min(s.chaosN, small ? 30000 : 100000); s.detail = Math.min(s.detail, small ? 8 : 12);
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const c = renderer.cam, cam = camCopy(c), was = [applied, appliedHasGlass, appliedHasGlow], ow = canvas.width, oh = canvas.height, det = renderer.planeDet, rel = look.fresh ? null : camRel();
  try {
    applied = s; findMaterials(s); shapesFrom(s); renderer.planeDet = {};
    const res = generate(s); ownLod(res.groups); renderer.setInstances(res.groups, res.bounds);
    if (look.fresh) Object.assign(c, s.iso && s.iso.on ? ISO_CAM : START_CAM);
    renderer.fit(w / h); placeCam(rel);
    const it = s.mode === 'chaos' && s.chaosRender === 'flame' ? makeChaosIterator(s, { center: res.bounds.center, radius: res.bounds.radius }) : null;
    if (it && !it.empty) {
      const f = new Flame(), pix = new Uint8ClampedArray(w * h * 4); f.reset(w, h); f.run(it, renderer.camera(w / h), flameOpts(), 1500, w * h * (w > 400 ? 60 : 16));
      f.tone(pix, flameOpts(), hexToRgb(R.bgTop), hexToRgb(R.bgBot)); out.getContext('2d').putImageData(new ImageData(pix, w, h), 0, 0);
    } else {
      canvas.width = w; canvas.height = h;
      const o = renderOpts(); Object.assign(o, { hideOverlay: true, viewSolid: false, ss: w > 400 ? 2 : small ? 1 : 1.5, focusMarker: null, showMaps: false, showLights: false });
      renderer.render(o); out.getContext('2d').drawImage(canvas, 0, 0);
    }
  } finally {
    [applied, appliedHasGlass, appliedHasGlow] = was; Object.assign(c, cam); renderer.planeDet = det;
    if (canvas.width !== ow || canvas.height !== oh) { canvas.width = ow; canvas.height = oh; }
    shapesFrom(applied); ownLod(result.groups); renderer.setInstances(result.groups, result.bounds); dirty = true;
    if (!pic.open()) renderNow();   // nothing covers the view: no empty frame
  }
  return out;
}
let spun = false;   // the Pause button only comes up when the structure turns by itself (Auto-rotate)
const pic = new OnPicture({
  version: VERSION, stage: $('viewwrap'), aspect: viewAspect, toast: m => (window.__kit ? window.__kit.toast(m) : flash(m)), ready: () => !!result && !glLost && !recBusy && !ptJob && !animPrev,
  looks: () => LOOK_GROUPS.map(([g, test]) => [g, PRESETS.filter(test).map(p => ({ key: p.name, name: lookName(p.name) }))]),
  pick: k => adoptLook(withOwn(presetState(PRESETS.find(p => p.name === k))), true),
  state: () => ({ st: clone(st) }), adopt: l => adoptLook(l.st, l.fresh), draw: drawLook,
  breed: (l, k) => ({ st: mutate(l.st, Math.max(.35, k * 1.7), rnd) }), surprise: () => ({ st: withOwn(surprise(rnd)), fresh: true }),
  moved: camMoved, resetView: () => { if (home) setCam(home); },
  playing: () => R.spin, canPlay: () => R.spin || spun || (!!window.__kit && window.__kit.level === 'my'), toggle: () => { spun = true; R.spin = !R.spin; onChange('live'); syncers.forEach(f => f()); }
});
const openVariations = () => pic.openGrid(false);
$('varbtn').addEventListener('click', openVariations);
$('buildbtn').addEventListener('click', buildNew);
$('resetall').addEventListener('click', resetDefaults);
$('resumebtn').hidden = !lastSession;
if (lastSession && !location.hash) setTimeout(() => flash('Fresh start — ↺ Resume brings back your last session'), 1500);
$('resumebtn').addEventListener('click', resumeLast);
// shared image shelf (snicker02.github.io/shared/bridge.js): "Save current" takes the current view as a PNG
// (the path-traced or flame image when that's what's showing). Syntaxis doesn't take images in.
if (window.SnickerShelf) {
  const bs = $('shelfbtn'); bs.hidden = false;
  window.SnickerShelf.mount({
    app: 'Syntaxis', button: bs,
    getImage: () => new Promise((res, rej) => { renderNow(); canvas.toBlob(b => (b ? res(b) : rej(new Error('encode failed'))), 'image/png'); }),
    getMeta: () => ({ name: slug() + '.png' }),
    onImage: async (file, item) => { await setSceneImage(file, (item && item.name) || file.name || 'shelf image'); flash('Scene image loaded — see Scene → Scene image'); },
    onFlame: (xml, item) => openFlame(xml, item && item.name),
    onModel: (file, item) => addShape(file, (item && item.name) || file.name || 'Shelf shape'),
  });
}

function buildAll() {
  syncers.length = 0;
  renderer.setPlanes(R.planes);
  buildStructure(); buildRules(); buildMaps(); buildSG(); buildHopper(); buildIso(); buildShape(); buildColour(); buildScene(); buildRender(); buildSolidSec(); buildExport();
  buildTabs();
}

// ------------------------------------------------------------------ phone tabs
const mq = matchMedia('(max-width: 760px), (max-height: 500px) and (orientation: landscape)');
function buildTabs() {
  if (window.SnickerKit) return;   // the snicker-kit (kit-glue.js) makes the phone tabs
  const bar = $('tabbar'); bar.innerHTML = '';
  const secs = [...document.querySelectorAll('#panel .sec')].filter(s => !s.hidden);
  let cur = lsGet('tab', 'sec-structure');
  if (!secs.find(s => s.id === cur)) cur = secs[0].id;
  document.querySelectorAll('#panel .sec').forEach(s => s.classList.toggle('tabon', s.id === cur));
  secs.forEach(s => {
    const b = el('button', s.id === cur ? 'on' : '', s.querySelector('h2').textContent);
    b.addEventListener('click', () => { lsSet('tab', s.id); buildTabs(); $('panel').scrollTop = 0; });
    bar.append(b);
  });
}
// Desktop: Structure/Rules/Maps/Script live in the right panel (#leftside, placed right by CSS order). Phone: every section joins the one tab strip.
const LEFT_IDS = ['sec-structure', 'sec-rules', 'sec-maps', 'sec-map', 'sec-sg', 'sec-hopper', 'sec-iso', 'sec-script'];
function placeSections() {
  const panel = $('panel'), lp = $('leftpanel');
  if (document.body.classList.contains('tabbed')) { const first = panel.firstElementChild; LEFT_IDS.forEach(id => panel.insertBefore($(id), first)); }
  else LEFT_IDS.forEach(id => lp.append($(id)));
}
function applyTabbed() {
  if (window.SnickerKit) { dirty = camDirty = true; return; } document.body.classList.toggle('tabbed', mq.matches); placeSections(); buildTabs(); dirty = camDirty = true; }
for (const [id, cls] of [['toggleL', 'hideL'], ['toggleR', 'hideR']]) {
  if (lsGet(cls, false)) document.body.classList.add(cls);
  $(id).addEventListener('click', () => { const on = document.body.classList.toggle(cls); lsSet(cls, on); dirty = camDirty = true; });
}
mq.addEventListener('change', applyTabbed);

// ------------------------------------------------------------------ camera input
const ptrs = new Map();
let lastTap = 0, lastTapXY = [0, 0], tapHandledAt = 0, gesture = null;
const moved = () => { dirty = camDirty = true; interacting = performance.now(); };
function orbit(dx, dy) { const c = renderer.cam; c.yaw -= dx * 0.008; c.pitch = Math.max(-1.55, Math.min(1.55, c.pitch + dy * 0.008)); moved(); }
function pan(dx, dy) {
  const c = renderer.cam, h = canvas.clientHeight || 1;
  const k = 2 * c.dist * Math.tan(c.fov * Math.PI / 360) / h;
  const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  const right = [cy, 0, -sy], up = [-sy * sp, cp, -cy * sp];
  for (let i = 0; i < 3; i++) c.target[i] += (-dx * right[i] + dy * up[i]) * k;
  moved();
}
function zoom(f) { renderer.cam.dist = Math.max(renderer.bounds.radius * 0.02, Math.min(renderer.bounds.radius * 40, renderer.cam.dist * f)); moved(); }
function fitView() { renderer.fit(); dirty = camDirty = true; }
canvas.addEventListener('contextmenu', e => e.preventDefault());
let pickDown = null;
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  pickDown = pickingFocus && ptrs.size === 1 ? { x: e.clientX, y: e.clientY } : null;
  placeDown = placingLight && ptrs.size === 1 && e.button !== 2 ? { x: e.clientX, y: e.clientY } : null;
  if (placeDown) { placeLightAt(e.clientX, e.clientY); return; }
  if (ptrs.size === 1) gesture = (e.button === 2 || e.shiftKey || e.button === 1) ? 'pan' : 'orbit';
  if (ptrs.size === 2) gesture = 'two';
  if (e.pointerType === 'touch' && ptrs.size === 1) {
    const now = performance.now();
    if (now - lastTap < 320 && Math.hypot(e.clientX - lastTapXY[0], e.clientY - lastTapXY[1]) < 30) { lastTap = 0; tapHandledAt = now; fitView(); }
    else { lastTap = now; lastTapXY = [e.clientX, e.clientY]; }
  }
});
canvas.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  if (ptrs.size === 1) {
    if (placeDown) { placeLightAt(e.clientX, e.clientY); p.x = e.clientX; p.y = e.clientY; return; } // drag the light
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (gesture === 'pan') pan(dx, dy); else orbit(dx, dy);
    p.x = e.clientX; p.y = e.clientY;
  } else if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    const d0 = Math.hypot(a.x - b.x, a.y - b.y), c0 = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    p.x = e.clientX; p.y = e.clientY;
    const d1 = Math.hypot(a.x - b.x, a.y - b.y), c1 = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    if (d1 > 0 && d0 > 0) zoom(d0 / d1);
    pan(c1[0] - c0[0], c1[1] - c0[1]);
  }
});
const endPtr = e => { ptrs.delete(e.pointerId); if (ptrs.size === 1) gesture = 'orbit'; if (!ptrs.size) gesture = null; };
canvas.addEventListener('pointerup', e => {
  // a click (not a drag) while picking sets the focus point
  if (pickingFocus && pickDown && Math.hypot(e.clientX - pickDown.x, e.clientY - pickDown.y) < 8) pickFocusAt(e.clientX, e.clientY);
  pickDown = null;
  if (placeDown) { placeDown = null; startPlaceLight(); flash('Light ' + (selLight + 1) + ' placed'); }
  endPtr(e);
});
canvas.addEventListener('pointercancel', endPtr);
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
canvas.addEventListener('dblclick', () => { if (performance.now() - tapHandledAt < 600) return; fitView(); });

// ------------------------------------------------------------------ header + keys
const cb = $('confirm'); cb.checked = confirmMode;
cb.addEventListener('change', () => { confirmMode = cb.checked; lsSet('confirm', confirmMode); if (!confirmMode && pending) regen(false); });
$('apply').addEventListener('click', () => regen(false));
$('apply2').addEventListener('click', () => regen(false));
$('undo').addEventListener('click', undo);
$('redo').addEventListener('click', redo);
document.addEventListener('keydown', e => {
  const t = e.target, tag = t && t.tagName;
  const typing = tag === 'TEXTAREA' || (tag === 'INPUT' && /^(text|number|search|url|email)$/.test(t.type)) || tag === 'SELECT';
  if (e.key === 'Enter' && pending && !(tag === 'BUTTON' || typing) && $('importdlg').hidden) { e.preventDefault(); regen(false); return; }
  if (e.key === 'Escape' && !$('importdlg').hidden) { $('importdlg').hidden = true; return; }
  if (e.key === 'Escape' && !$('helpdlg').hidden) { $('helpdlg').hidden = true; return; }
  if (e.key === 'Escape' && recBusy) { recCancel = true; return; }
  if (e.key === 'Escape' && animPrev) { stopPreview(); return; }
  if (e.key === 'Escape' && ptJob) { cancelPtJob(); return; }
  if (e.key === 'Escape' && !$('graphdlg').hidden) { $('graphdlg').hidden = true; return; }
  if (e.key === 'Escape' && pickingFocus) { startPickFocus(); return; }
  if (e.key === 'Escape' && placingLight) { startPlaceLight(); return; }
  if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && !recBusy) {
    if (/^[1-9]$/.test(e.key) && (R.views || [])[+e.key - 1]) { gotoView(+e.key - 1); return; }
    if (e.key === 'b' || e.key === 'B') { e.preventDefault(); buildNew(); return; }
    if (e.key === '?' || e.key === 'F1') { e.preventDefault(); openHelp(); return; }
  }
  if ((e.ctrlKey || e.metaKey) && !typing) {
    if (e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
  }
});

// ------------------------------------------------------------------ help
function openHelp(topic) {
  const d = $('helpdlg'), nav = $('helpnav'), body = $('helpbody');
  if (!nav.childElementCount) {
    HELP.forEach((h, i) => {
      const b = el('button', null, h.title); b.dataset.i = i;
      b.addEventListener('click', () => showHelp(i)); nav.append(b);
    });
  }
  const showHelp = i => {
    [...nav.children].forEach((b, k) => b.classList.toggle('sel', k === i));
    body.innerHTML = HELP[i].html; body.scrollTop = 0; lsSet('helpTopic', i);
  };
  showHelp(typeof topic === 'number' ? topic : Math.min(HELP.length - 1, lsGet('helpTopic', 0) | 0));
  d.hidden = false;
}
$('helpbtn').addEventListener('click', () => openHelp());
$('helpclose').addEventListener('click', () => { $('helpdlg').hidden = true; });
$('helpdlg').addEventListener('click', e => { if (e.target === $('helpdlg')) $('helpdlg').hidden = true; });

// ------------------------------------------------------------------ boot
setHint();
buildAll();
buildScriptSec();
applyTabbed();
if (st.iso && st.iso.on) Object.assign(renderer.cam, ISO_CAM);   // a sculpture opens in the isometric view, as when it was picked
resize();
regen(true);
requestAnimationFrame(tick);
// snicker-kit (kit-glue.js) builds the desktop palettes and the phone tabs from this
window.syntaxisKit = {
  size: () => ({ w: canvas.width, h: canvas.height }),
  maxDim: () => gpuLimit(),
  exportCanvas: (w, h) => new Promise((res, rej) => { try { savePNG({ w, h, onCanvas: res, onFail: rej }); } catch (e) { rej(e); } }),
  history: () => ({ undo: undoStack.length > 0, redo: redoStack.length > 0 }),
  undo, redo, pic,
  shown: () => { if (pending && !confirmOn()) regen(false); updateFrame(); dirty = true; },
};
window.__triPts = i => { const T = triEd.tri(curMaps()[i]); return { O: triEd.w2s(...T.O), X: triEd.w2s(...T.X), Y: triEd.w2s(...T.Y) }; };
window.__syntaxis = {
  get st() { return st; }, get result() { return result; }, get flame() { return flame; }, get solid() { return solidMesh; },
  renderer, loadState, regen, PRESETS, presetState, buildSolidMesh, doImport, openFlame, cfReady, R: () => R, get pt() { return pt; }, get ptJob() { return ptJob; }, savePNG, buildAll, get animBusy() { return recBusy; },
};
