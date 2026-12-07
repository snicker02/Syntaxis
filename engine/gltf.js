// Syntaxis — binary glTF 2.0 (.glb) export with materials.
// Geometry is merged per (primitive shape × material): instanced glTF can't hold sheared copies, which IFS maps make.
// Each part carries POSITION, NORMAL, COLOR_0 (vertex colours, normalised bytes) and 32-bit indices.
// Materials map Syntaxis finishes onto glTF PBR: matte, glossy, metal, mirror; glass with KHR_materials_transmission +
// KHR_materials_ior; glow with emissive colour + KHR_materials_emissive_strength (one material per glow colour, since
// vertex colours don't reach the emissive channel). Y is up in both, so no axis change.
// MIT © 2026 Brad Stefanov (snicker02)
import { PRIMS, buildMesh } from './meshes.js';

const CLASS_BY_CODE = ['', 'matte', 'glossy', 'metal', 'mirror', 'glass', 'glow'];

// opts: { groups, detail, resolve(primIndex) → class for code 0 (shape table / Default), rough, ior, glow, solid, solidClass, name }
export function exportGLB(opts) {
  const { groups, detail = 16, resolve = () => 'matte', rough = 0.3, ior = 1.5, glow = 3, solid = null, solidClass = 'matte', name = 'Syntaxis' } = opts;
  const bin = [], bufferViews = [], accessors = [], meshes = [], nodes = [], materials = [], matIndex = new Map();
  let binLen = 0;
  const used = new Set();
  const addView = (arr, target) => {
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    const pad = (4 - (binLen % 4)) % 4; if (pad) { bin.push(new Uint8Array(pad)); binLen += pad; }
    bufferViews.push(Object.assign({ buffer: 0, byteOffset: binLen, byteLength: bytes.length }, target ? { target } : {}));
    bin.push(bytes); binLen += bytes.length;
    return bufferViews.length - 1;
  };
  const addAcc = (arr, type, compType, count, extra) => { accessors.push(Object.assign({ bufferView: addView(arr, extra && extra.target), componentType: compType, count, type }, extra && extra.acc || {})); return accessors.length - 1; };
  const r1 = v => Math.min(1, Math.max(0.02, v));
  const material = (cls, glowRGB) => {
    const key = cls === 'glow' ? 'glow:' + glowRGB.map(v => v.toFixed(3)).join(',') : cls;
    if (matIndex.has(key)) return matIndex.get(key);
    const pbr = { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.9 };
    const m = { name: cls, pbrMetallicRoughness: pbr };
    if (cls === 'glossy') pbr.roughnessFactor = r1(rough * 0.5);
    else if (cls === 'metal') { pbr.metallicFactor = 1; pbr.roughnessFactor = r1(rough); }
    else if (cls === 'mirror') { pbr.metallicFactor = 1; pbr.roughnessFactor = 0.02; }
    else if (cls === 'glass') {
      pbr.roughnessFactor = r1(rough * 0.3);
      m.extensions = { KHR_materials_transmission: { transmissionFactor: 1 }, KHR_materials_ior: { ior } };
      used.add('KHR_materials_transmission'); used.add('KHR_materials_ior');
    } else if (cls === 'glow') {
      m.name = 'glow ' + glowRGB.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
      m.emissiveFactor = glowRGB.slice(0, 3);
      if (glow !== 1) { m.extensions = { KHR_materials_emissive_strength: { emissiveStrength: Math.max(0, glow) } }; used.add('KHR_materials_emissive_strength'); }
    }
    materials.push(m); matIndex.set(key, materials.length - 1);
    return materials.length - 1;
  };
  const q = v => Math.round(Math.min(1, Math.max(0, v)) * 31) / 31; // glow colours share materials when close
  const prims = [];
  // one glTF primitive from vertex/index arrays
  const addPrim = (P, N, C, I, mat) => {
    const nv = P.length / 3, mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
    const pos = addAcc(P, 'VEC3', 5126, nv, { target: 34962, acc: { min: mn, max: mx } });
    const nrm = addAcc(N, 'VEC3', 5126, nv, { target: 34962 });
    const col = addAcc(C, 'VEC4', 5121, nv, { target: 34962, acc: { normalized: true } });
    const idx = addAcc(I, 'SCALAR', 5125, I.length, { target: 34963 });
    prims.push({ attributes: { POSITION: pos, NORMAL: nrm, COLOR_0: col }, indices: idx, material: mat });
  };

  groups.forEach((g, gi) => {
    const cnt = g.length / 16; if (!cnt) return;
    const mesh = buildMesh(PRIMS[gi].id, detail);
    // bucket instances by material (glow: by colour too)
    const buckets = new Map();
    for (let i = 0; i < cnt; i++) {
      const o = i * 16, code = Math.round(g[o + 15]) % 1000, cls = CLASS_BY_CODE[code] || resolve(gi);
      const key = cls === 'glow' ? `glow:${q(g[o + 3])},${q(g[o + 7])},${q(g[o + 11])}` : cls;
      if (!buckets.has(key)) buckets.set(key, { cls, list: [], rgb: [q(g[o + 3]), q(g[o + 7]), q(g[o + 11])] });
      buckets.get(key).list.push(i);
    }
    for (const B of buckets.values()) {
      // split very large parts so no single buffer gets enormous
      const per = Math.max(1, Math.floor(4e6 / mesh.verts));
      for (let s0 = 0; s0 < B.list.length; s0 += per) {
        const list = B.list.slice(s0, s0 + per), nv = list.length * mesh.verts;
        const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Uint8Array(nv * 4), I = new Uint32Array(list.length * mesh.idx.length);
        let vb = 0, ib = 0;
        for (const i of list) {
          const o = i * 16;
          const a = [g[o], g[o + 1], g[o + 2]], b = [g[o + 4], g[o + 5], g[o + 6]], c = [g[o + 8], g[o + 9], g[o + 10]], t = [g[o + 12], g[o + 13], g[o + 14]];
          // normal matrix: cofactors (inverse-transpose up to scale), sign-corrected for mirrored copies
          const bc = cr(b, c), ca = cr(c, a), ab = cr(a, b), det = a[0] * bc[0] + a[1] * bc[1] + a[2] * bc[2], sg = det < 0 ? -1 : 1;
          const rgb = [g[o + 3], g[o + 7], g[o + 11]].map(v => Math.round(Math.min(1, Math.max(0, v)) * 255));
          for (let v = 0; v < mesh.verts; v++) {
            const x = mesh.pos[v * 3], y = mesh.pos[v * 3 + 1], z = mesh.pos[v * 3 + 2], k = (vb + v) * 3;
            P[k] = a[0] * x + b[0] * y + c[0] * z + t[0]; P[k + 1] = a[1] * x + b[1] * y + c[1] * z + t[1]; P[k + 2] = a[2] * x + b[2] * y + c[2] * z + t[2];
            const nx = mesh.nrm[v * 3], ny = mesh.nrm[v * 3 + 1], nz = mesh.nrm[v * 3 + 2];
            let X = (bc[0] * nx + ca[0] * ny + ab[0] * nz) * sg, Y = (bc[1] * nx + ca[1] * ny + ab[1] * nz) * sg, Z = (bc[2] * nx + ca[2] * ny + ab[2] * nz) * sg;
            const L = Math.hypot(X, Y, Z) || 1; N[k] = X / L; N[k + 1] = Y / L; N[k + 2] = Z / L;
            C.set([rgb[0], rgb[1], rgb[2], 255], (vb + v) * 4);
          }
          for (let t2 = 0; t2 < mesh.idx.length; t2 += 3) {
            let i0 = mesh.idx[t2], i1 = mesh.idx[t2 + 1], i2 = mesh.idx[t2 + 2];
            if (det < 0) { const sw = i1; i1 = i2; i2 = sw; }
            I[ib++] = vb + i0; I[ib++] = vb + i1; I[ib++] = vb + i2;
          }
          vb += mesh.verts;
        }
        addPrim(P, N, C, I, material(B.cls, B.rgb));
      }
    }
  });
  if (solid) { // the watertight solid mesh (Solid tab), one part
    const nv = solid.pos.length / 3, C = new Uint8Array(nv * 4);
    for (let i = 0; i < nv; i++) C.set([solid.col[i * 3], solid.col[i * 3 + 1], solid.col[i * 3 + 2]].map(v => Math.round(Math.min(1, Math.max(0, v)) * 255)).concat(255), i * 4);
    addPrim(new Float32Array(solid.pos), new Float32Array(solid.nrm), C, new Uint32Array(solid.idx), material(solidClass, [1, 1, 1]));
  }
  if (!prims.length) throw new Error('nothing to export');
  meshes.push({ name, primitives: prims }); nodes.push({ name, mesh: 0 });
  const json = {
    asset: { version: '2.0', generator: 'Syntaxis (snicker02)' },
    scene: 0, scenes: [{ name, nodes: [0] }], nodes, meshes, materials, accessors, bufferViews,
    buffers: [{ byteLength: binLen }],
  };
  if (used.size) json.extensionsUsed = [...used];
  // GLB container: header, JSON chunk (space-padded), BIN chunk (zero-padded)
  const enc = new TextEncoder().encode(JSON.stringify(json));
  const jsonLen = Math.ceil(enc.length / 4) * 4, binPadLen = Math.ceil(binLen / 4) * 4;
  const total = 12 + 8 + jsonLen + 8 + binPadLen;
  const head = new DataView(new ArrayBuffer(20));
  head.setUint32(0, 0x46546C67, true); head.setUint32(4, 2, true); head.setUint32(8, total, true);
  head.setUint32(12, jsonLen, true); head.setUint32(16, 0x4E4F534A, true);
  const jsonChunk = new Uint8Array(jsonLen).fill(0x20); jsonChunk.set(enc);
  const binHead = new DataView(new ArrayBuffer(8)); binHead.setUint32(0, binPadLen, true); binHead.setUint32(4, 0x004E4942, true);
  const tail = new Uint8Array(binPadLen - binLen);
  return new Blob([head.buffer, jsonChunk, binHead.buffer, ...bin, tail], { type: 'model/gltf-binary' });
}
function cr(u, v) { return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; }
