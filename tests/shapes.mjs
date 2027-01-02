// Syntaxis — shapes of your own: reading, thinning, inside test, and the path tracer's two-level tree. node tests/shapes.mjs [file.obj …]
import fs from 'fs';
import { parseSTL, readShape, simplify, fitShape, shapeInside, shapeMesh, SHAPE_IDS } from '../engine/shapes.js';
import { PRIMS, PRIM_INDEX, setShapes, buildMesh } from '../engine/meshes.js';
import { bvhFromInstances } from '../engine/bvh.js';
let bad = 0; const ok = (v, t) => { console.log(v ? 'ok  ' : 'FAIL', t); if (!v) bad++; };
const volume = m => { let V = 0; for (let t = 0; t < m.idx.length; t += 3) { const [A, B, C] = [0, 1, 2].map(k => [0, 1, 2].map(a => m.pos[m.idx[t + k] * 3 + a])); V += A[0] * (B[1] * C[2] - B[2] * C[1]) + A[1] * (B[2] * C[0] - B[0] * C[2]) + A[2] * (B[0] * C[1] - B[1] * C[0]); } return V / 6; };
const open = m => { const E = new Map(); for (let t = 0; t < m.idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = m.idx[t + k], b = m.idx[t + (k + 1) % 3], q = a < b ? a + ',' + b : b + ',' + a; E.set(q, (E.get(q) || 0) + (a < b ? 1 : -1)); } return [...E.values()].filter(Boolean).length; };
const file = (t, name) => Object.assign(new Blob([t]), { name });
const obj = m => { let s = ''; for (let i = 0; i < m.pos.length; i += 3) s += `v ${m.pos[i]} ${m.pos[i + 1]} ${m.pos[i + 2]}\n`; for (let t = 0; t < m.idx.length; t += 3) s += `f ${m.idx[t] + 1}/1/1 ${m.idx[t + 1] + 1} ${m.idx[t + 2] + 1}\n`; return s; };
const torus = (await readShape(file(obj(buildMesh('torus', 120)), 'torus.obj'))).mesh, V0 = volume(torus);
ok(!open(torus) && V0 > 0, `torus read closed, ${torus.idx.length / 3} triangles, volume ${V0.toFixed(4)}`);
for (const n of [3000, 600, 200]) { const s = simplify(torus, n); ok(s.idx.length / 3 <= n && !open(s) && Math.abs(volume(s) / V0 - 1) < (n < 1000 ? .06 : .02), `thinned to ${s.idx.length / 3}: volume ${(volume(s) / V0 * 100).toFixed(1)} %`); }
{ const inside = shapeInside(torus); let wrong = 0, near = 0; for (let i = 0; i < 20000; i++) { const p = [0, 1, 2].map(() => Math.random() - .5), d = Math.hypot(Math.hypot(p[0], p[2]) - .35, p[1]) - .15; if (Math.abs(d) < .002) { near++; continue; } if (inside(...p) !== d < 0) wrong++; } ok(!wrong, `inside test agrees with the torus (${wrong} wrong of ${20000 - near})`); }
{ const m = { pos: torus.pos, idx: Uint32Array.from(torus.idx) }; for (let t = 0; t < m.idx.length; t += 3) [m.idx[t], m.idx[t + 1]] = [m.idx[t + 1], m.idx[t]]; ok(volume((await readShape(file(obj(m), 'x.obj'))).mesh) > 0, 'an inside-out file is turned round'); }
for (const [t, w] of [['nope', 'no triangles'], ['v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 9\n', 'damaged']]) { let m = ''; try { await readShape(file(t, 'bad.obj')); } catch (e) { m = e.message; } ok(m.includes(w), 'refused: ' + m); }
ok(parseSTL(new TextEncoder().encode('solid a\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet').buffer).pos.length === 9, 'text STL');
// the two-level walk, as the shader does it, against trying every triangle
function walk(R, ro, rd) {
  const N = R.nodes, T = R.items; let own = false, back = -1, node = 0, best = Infinity, o = ro, d = rd, steps = 0;
  for (;;) {
    if (node < 0) { if (!own) break; own = false; node = back; o = ro; d = rd; if (node < 0) break; } steps++;
    const k = node * 8; let tn = -Infinity, tf = Infinity; for (let a = 0; a < 3; a++) { const i = 1 / (d[a] || 1e-20), x = (N[k + a] - o[a]) * i, y = (N[k + 4 + a] - o[a]) * i; tn = Math.max(tn, Math.min(x, y)); tf = Math.min(tf, Math.max(x, y)); }
    if (!(tn <= tf && tf > 0 && tn < best)) { node = N[k + 3]; continue; } if (N[k + 7] < 0) { node++; continue; }
    const q = N[k + 7] * 16, prim = T[q + 15];
    if (prim === 100) { const t = tri(T, q, o, d); if (t < best) best = t; node = N[k + 3]; continue; }
    const row = (v, w, r) => T[q + r * 4] * v[0] + T[q + r * 4 + 1] * v[1] + T[q + r * 4 + 2] * v[2] + w * T[q + r * 4 + 3];
    back = N[k + 3]; own = true; o = [0, 1, 2].map(r => row(ro, 1, r)); d = [0, 1, 2].map(r => row(rd, 0, r)); node = R.roots[prim - PRIM_INDEX.shape1];
  }
  return [best, steps];
}
function tri(T, q, o, d) { const v = i => [T[q + i * 4], T[q + i * 4 + 1], T[q + i * 4 + 2]], sub = (a, b) => a.map((x, i) => x - b[i]), cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; const a = v(0), e1 = sub(v(1), a), e2 = sub(v(2), a), p = cr(d, e2), D = dt(e1, p); if (Math.abs(D) < 1e-20) return Infinity; const s = sub(o, a), u = dt(s, p) / D, c = cr(s, e1), w = dt(d, c) / D, t = dt(e2, c) / D; return u >= 0 && w >= 0 && u + w <= 1 && t > 1e-6 ? t : Infinity; }
{
  const A = fitShape(simplify(torus, 300)), B = fitShape((await readShape(file(obj(buildMesh('wedge')), 'w.obj'))).mesh), shapes = [A, null, B, null], groups = PRIMS.map(() => []), all = [];
  for (let i = 0; i < 60; i++) { const s = i % 2 ? 2 : 0, M = Array.from({ length: 9 }, () => Math.random() * 2 - 1), t = [0, 1, 2].map(() => Math.random() * 8 - 4); groups[PRIM_INDEX[SHAPE_IDS[s]]].push(M[0], M[1], M[2], 1, M[3], M[4], M[5], 1, M[6], M[7], M[8], 1, ...t, 0);
    const m = shapes[s], P = k => [0, 1, 2].map(a => M[a] * m.pos[k * 3] + M[3 + a] * m.pos[k * 3 + 1] + M[6 + a] * m.pos[k * 3 + 2] + t[a]); for (let q = 0; q < m.idx.length; q += 3) { const x = P(m.idx[q]), y = P(m.idx[q + 1]), z = P(m.idx[q + 2]); all.push(...x, 0, ...y, 0, ...z, 0); } }
  const R = bvhFromInstances(groups.map(g => new Float32Array(g)), shapes); let wrong = 0, hits = 0, most = 0;
  for (let i = 0; i < 1500; i++) { const o = [0, 1, 2].map(() => Math.random() * 16 - 8), d = o.map(v => -v + Math.random() * 6 - 3); let b = Infinity; for (let q = 0; q < all.length; q += 12) b = Math.min(b, tri(all, q, o, d)); const [w, n] = walk(R, o, d); most = Math.max(most, n); if (b < Infinity) hits++; if (b !== w && !(Math.abs(b - w) < 1e-3)) wrong++; }
  ok(wrong <= 1 && hits > 200, `the two-level tree finds the same hit as every triangle (${hits} hits, ${wrong} wrong, at most ${most} steps)`);
  setShapes([Object.assign(A, { key: 1 }), null, null, null]); ok(buildMesh('shape1').tris === A.idx.length / 3 && buildMesh('shape2').tris === 12, 'as a primitive; an empty place is a box');
}
for (const f of process.argv.slice(2)) {
  const t0 = Date.now(), { mesh } = await readShape(file(fs.readFileSync(f), f)), t1 = Date.now(), V = volume(mesh); console.log(f, mesh.idx.length / 3, 'triangles, open edges', open(mesh), t1 - t0, 'ms');
  for (const n of [20000, 3000, 1000, 300]) { const t = Date.now(), s = simplify(mesh, n), M = shapeMesh(fitShape(s)); console.log('   ', n, '→', s.idx.length / 3, 'volume', (volume(s) / V * 100).toFixed(1) + ' %', 'points', M.verts, Date.now() - t, 'ms'); }
}
console.log(bad ? bad + ' failed' : 'all ok'); process.exit(bad ? 1 : 0);
