// Space groups (engine/spacegroups.js): every map Syntaxis builds is the intended affine, fixes its site and contracts;
// on a cell that obeys its crystal system it is exactly a rotation or mirror times the contraction.
// usage: node tests/spacegroups.mjs
const sgm = await import('../engine/spacegroups.js');
const { affFromMap } = await import('../engine/math.js');
const pre = await import('../engine/presets.js');
const ifs = await import('../engine/ifs.js');
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } };

ok(sgm.SPACE_GROUPS.length === 230, '230 groups');
ok(sgm.SPACE_GROUPS.reduce((a, g) => a + g.ops.length, 0) === 4425, '4425 operations');
for (const unlock of [false, true]) for (let n = 1; n <= 230; n++) {
  const sg = Object.assign({}, sgm.SG_DEFAULT, { n, seeds: 2, seed: n, unlock, bR: 1.3, cR: 0.8, al: 80, be: 100, ga: 110, as: 'chaos' });
  const { list } = sgm.sgAffines(sg), { maps } = sgm.spaceGroupMaps(sg);
  ok(maps.length === list.length && maps.length > 0, `${n}: map count`);
  maps.forEach((m, i) => {
    const A = affFromMap(m), a = list[i], q = a.site;
    let e = 0;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) e = Math.max(e, Math.abs(A[3 * c + r] - a.L[3 * r + c]));
      e = Math.max(e, Math.abs(A[r] * q[0] + A[3 + r] * q[1] + A[6 + r] * q[2] + A[9 + r] - q[r]));
    }
    ok(e < 1e-5, `${n} map ${i}: affine error ${e}`);
    for (let c = 0; c < 3; c++) ok(Math.hypot(A[3 * c], A[3 * c + 1], A[3 * c + 2]) < 0.99, `${n} map ${i}: contracts`);
    if (!unlock) for (let i2 = 0; i2 < 3; i2++) for (let j = 0; j < 3; j++) {
      const d = A[3 * i2] * A[3 * j] + A[3 * i2 + 1] * A[3 * j + 1] + A[3 * i2 + 2] * A[3 * j + 2];
      ok(Math.abs(d - (i2 === j ? sg.s * sg.s : 0)) < 1e-9, `${n} map ${i}: orthogonal`);
    }
  });
}
// tree mode stays within Max objects
for (const n of [1, 75, 191, 225, 229]) {
  const s = pre.presetState({ name: 't', sg: { n, seeds: 3, depth: 4 }, maps: [] });
  ok(Math.pow(s.maps.length, s.depth) <= s.maxObjects, `${n}: tree fits Max objects`);
  ok(ifs.generate(s).count > 0, `${n}: generates`);
}
for (const [q, n] of [['227', 227], ['Fd-3m', 227], ['p4_2/mnm', 136], ['P42/mnm', 136], ['quartz', 154], ['zzz', 0]]) ok(sgm.findSpaceGroup(q) === n, `find ${q}`);
console.log(fails ? `${fails} failures` : 'space groups: all checks passed');
process.exit(fails ? 1 : 0);
