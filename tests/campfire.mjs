// Campfire variations and flames in Syntaxis (engine/campfire.js). usage: node tests/campfire.mjs
import { readFileSync } from 'fs';
const cf = await import('../engine/campfire.js');
const ifs = await import('../engine/ifs.js');
const pre = await import('../engine/presets.js');
const { FlameIterator } = await import('../campfire/engine/iterator.js');
const { parseFlames } = await import('../campfire/engine/flamexml.js');
let bad = 0;
const check = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
await cf.loadCampfire();
const n = cf.cfMenuItems().length;
check(n > 1000, `${n} Campfire variations listed for the picker`);
// a variation through Campfire's transform step: swirl by its formula, z kept
const o = [0, 0, 0]; cf.cfCompile('cf:swirl', {}).f(0.3, -0.2, 0.7, [], o);
const r2 = 0.13;
check(Math.abs(o[0] - (0.3 * Math.sin(r2) + 0.2 * Math.cos(r2))) < 1e-12 && Math.abs(o[1] - (0.3 * Math.cos(r2) - 0.2 * Math.sin(r2))) < 1e-12 && o[2] === 0.7, 'cf:swirl = swirl, z preserved');
const j = cf.cfCompile('cf:julian', { power: 3 }); j.f(0.3, -0.2, 0.7, [], o);
check(isFinite(o[0]) && o[2] === 0.7, 'cf:julian with a parameter');
check(cf.cfCompile('cf:no_such_thing', {}) === null, 'an unknown name gives none');
// a flame: maps, and the cloud vs Campfire's own (y flipped)
const xml = readFileSync(new URL('./flames/test-roll.flame', import.meta.url), 'utf8');
const imp = await cf.importFlame(xml);
check(imp.maps.length === 3 && imp.maps[1].fv === 'curl 0.8 + linear 0.3' && imp.info.finals === 1, 'a flame: 3 maps with their variations, 1 final');
const st = Object.assign(JSON.parse(JSON.stringify(pre.STATE_DEFAULT)), { mode: 'chaos', seed: 1, flame: imp.flame, maps: imp.maps.map(m => Object.assign({}, pre.MAP_DEFAULT, m)) });
const N = 200000, out = new Float32Array(N * 6), k = ifs.makeChaosIterator(st).fill(N, out);
class Cap extends FlameIterator { project(q) { if (this.n < this.cap) { this.o[this.n * 2] = q.x; this.o[this.n * 2 + 1] = -q.y; this.n++; } } }
const ci = new Cap(parseFlames(xml).flames[0], 64, 64, 5); ci.o = new Float32Array(N * 2); ci.n = 0; ci.cap = N; ci.aa = false;
while (ci.n < N) ci.iterate(10000, null);
const G = 64, grid = (get, n) => { const g = new Float64Array(G * G); for (let i = 0; i < n; i++) { const [x, y] = get(i); const c = Math.floor((x + 3) / 6 * G), r = Math.floor((y + 3) / 6 * G); if (c >= 0 && c < G && r >= 0 && r < G) g[r * G + c]++; } return Array.from(g, v => Math.log1p(v)); };
const corr = (a, b) => { const n = a.length, ma = a.reduce((s, x) => s + x) / n, mb = b.reduce((s, x) => s + x) / n; let sab = 0, sa = 0, sb = 0; for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; } return sab / Math.sqrt(sa * sb); };
const ref = grid(i => [ci.o[i * 2], ci.o[i * 2 + 1]], N);
const c0 = corr(grid(i => [out[i * 6], out[i * 6 + 1]], k), ref), c1 = corr(grid(i => [out[i * 6], -out[i * 6 + 1]], k), ref);
check(k === N && c0 > 0.97 && c0 > c1 + 0.1, `the flame's cloud matches Campfire's: correlation ${c0.toFixed(3)} (mirrored ${c1.toFixed(3)})`);
// moving a map out of the plane gives depth (2D variations carry z)
st.maps[0].tz = 0.5; ifs.makeChaosIterator(st).fill(20000, out);
let z = 0; for (let i = 0; i < 20000; i++) z += Math.abs(out[i * 6 + 2]);
check(z / 20000 > 0.1, `a map moved in Z lifts the flame into 3D (mean |z| ${(z / 20000).toFixed(2)})`);
// plain chaos maps with Campfire variations, through generate()
const st2 = Object.assign(JSON.parse(JSON.stringify(pre.STATE_DEFAULT)), { mode: 'chaos', seed: 1, chaosN: 5000, maps: [
  Object.assign({}, pre.MAP_DEFAULT, { tx: .5, sx: .5, sy: .5, sz: .5, vari: 'cf:julian', vamt: 1, vp: { power: 3 } }),
  Object.assign({}, pre.MAP_DEFAULT, { tx: -.5, sx: .5, sy: .5, sz: .5, vari: 'cf:dc_gnarly', vamt: .7 })] });
check(cf.usesCampfire(st2) && ifs.generate(st2).count === 5000, 'chaos maps with cf: variations generate');
process.exit(bad ? 1 : 0);
