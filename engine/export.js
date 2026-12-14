// Syntaxis — exporters: OBJ+MTL, binary STL (instances or solid mesh), EisenScript.
// MIT © 2026 Brad Stefanov (snicker02)

import { PRIMS, buildMesh, PLATE_T } from './meshes.js';
import { rulesFor, gradLut, lutAt } from './ifs.js';

const f = v => (Math.abs(v) < 5e-7 ? '0' : (+(+v).toFixed(5)).toString());

function xf(g, o, x, y, z, out) {
  out[0] = g[o] * x + g[o + 4] * y + g[o + 8] * z + g[o + 12];
  out[1] = g[o + 1] * x + g[o + 5] * y + g[o + 9] * z + g[o + 13];
  out[2] = g[o + 2] * x + g[o + 6] * y + g[o + 10] * z + g[o + 14];
  return out;
}
function xn(g, o, nx, ny, nz, out) { // cofactor (inverse-transpose) normal transform
  const ax = g[o], ay = g[o + 1], az = g[o + 2], bx = g[o + 4], by = g[o + 5], bz = g[o + 6], cx = g[o + 8], cy = g[o + 9], cz = g[o + 10];
  const bcx = by * cz - bz * cy, bcy = bz * cx - bx * cz, bcz = bx * cy - by * cx;
  const cax = cy * az - cz * ay, cay = cz * ax - cx * az, caz = cx * ay - cy * ax;
  const abx = ay * bz - az * by, aby = az * bx - ax * bz, abz = ax * by - ay * bx;
  const s = (ax * bcx + ay * bcy + az * bcz) < 0 ? -1 : 1;
  const X = (bcx * nx + cax * ny + abx * nz) * s, Y = (bcy * nx + cay * ny + aby * nz) * s, Z = (bcz * nx + caz * ny + abz * nz) * s;
  const l = Math.hypot(X, Y, Z) || 1; out[0] = X / l; out[1] = Y / l; out[2] = Z / l; return out;
}
function det(g, o) {
  const ax = g[o], ay = g[o + 1], az = g[o + 2], bx = g[o + 4], by = g[o + 5], bz = g[o + 6], cx = g[o + 8], cy = g[o + 9], cz = g[o + 10];
  return ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
}

export function countTris(groups, detail) {
  let t = 0, v = 0;
  groups.forEach((g, i) => { if (g.length) { const m = buildMesh(PRIMS[i].id, detail); t += m.tris * g.length / 16; v += m.verts * g.length / 16; } });
  return { tris: t, verts: v };
}

// OBJ with per-vertex colours (v x y z r g b) and an MTL with one material per quantised colour.
export function exportOBJ(groups, detail, name, levels = 16) {
  const mtlName = name + '.mtl';
  const parts = [`# Syntaxis IFS structure\n# vertex colours included (v x y z r g b)\nmtllib ${mtlName}\no ${name}\n`];
  const mats = new Map();
  let vBase = 1;
  const P = [0, 0, 0], N = [0, 0, 0];
  const q = c => Math.round(Math.min(1, Math.max(0, c)) * (levels - 1));
  groups.forEach((g, gi) => {
    const cnt = g.length / 16; if (!cnt) return;
    const mesh = buildMesh(PRIMS[gi].id, detail);
    const byMat = new Map();
    for (let i = 0; i < cnt; i++) {
      const o = i * 16, key = q(g[o + 3]) + '_' + q(g[o + 7]) + '_' + q(g[o + 11]);
      if (!byMat.has(key)) byMat.set(key, []);
      byMat.get(key).push(i);
    }
    parts.push(`g ${PRIMS[gi].id}\n`);
    for (const [key, list] of byMat) {
      const mname = 'c' + key;
      if (!mats.has(mname)) mats.set(mname, key.split('_').map(v => +v / (levels - 1)));
      let buf = [`usemtl ${mname}\n`];
      for (const i of list) {
        const o = i * 16, r = f(g[o + 3]), gg = f(g[o + 7]), b = f(g[o + 11]);
        for (let v = 0; v < mesh.verts; v++) {
          xf(g, o, mesh.pos[v * 3], mesh.pos[v * 3 + 1], mesh.pos[v * 3 + 2], P);
          buf.push(`v ${f(P[0])} ${f(P[1])} ${f(P[2])} ${r} ${gg} ${b}\n`);
        }
        for (let v = 0; v < mesh.verts; v++) {
          xn(g, o, mesh.nrm[v * 3], mesh.nrm[v * 3 + 1], mesh.nrm[v * 3 + 2], N);
          buf.push(`vn ${f(N[0])} ${f(N[1])} ${f(N[2])}\n`);
        }
        const flip = det(g, o) < 0;
        for (let t = 0; t < mesh.idx.length; t += 3) {
          let a = mesh.idx[t], b2 = mesh.idx[t + 1], c = mesh.idx[t + 2];
          if (flip) { const s = b2; b2 = c; c = s; }
          buf.push(`f ${a + vBase}//${a + vBase} ${b2 + vBase}//${b2 + vBase} ${c + vBase}//${c + vBase}\n`);
        }
        vBase += mesh.verts;
        if (buf.length > 20000) { parts.push(buf.join('')); buf = []; }
      }
      parts.push(buf.join(''));
    }
  });
  const mtl = ['# Syntaxis materials\n'];
  for (const [m, c] of mats) mtl.push(`newmtl ${m}\nKa 0 0 0\nKd ${f(c[0])} ${f(c[1])} ${f(c[2])}\nKs 0.1 0.1 0.1\nNs 30\nd 1\nillum 2\n\n`);
  return { obj: new Blob(parts, { type: 'text/plain' }), mtl: new Blob(mtl, { type: 'text/plain' }), materials: mats.size };
}

// Binary STL of the instances. Y-up → Z-up; triangles wound to agree with the transformed normals.
export function exportSTL(groups, detail, scale = 1) {
  const { tris } = countTris(groups, detail);
  const buf = new ArrayBuffer(84 + tris * 50), dv = new DataView(buf);
  stlHeader(dv, 'Syntaxis IFS structure (binary STL)', tris);
  let p = 84;
  const A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0], N = [0, 0, 0];
  groups.forEach((g, gi) => {
    const cnt = g.length / 16; if (!cnt) return;
    const m = buildMesh(PRIMS[gi].id, detail);
    for (let i = 0; i < cnt; i++) {
      const o = i * 16;
      for (let t = 0; t < m.idx.length; t += 3) {
        const a = m.idx[t], b = m.idx[t + 1], c = m.idx[t + 2];
        xf(g, o, m.pos[a * 3], m.pos[a * 3 + 1], m.pos[a * 3 + 2], A);
        xf(g, o, m.pos[b * 3], m.pos[b * 3 + 1], m.pos[b * 3 + 2], B);
        xf(g, o, m.pos[c * 3], m.pos[c * 3 + 1], m.pos[c * 3 + 2], C);
        xn(g, o, m.nrm[a * 3] + m.nrm[b * 3] + m.nrm[c * 3], m.nrm[a * 3 + 1] + m.nrm[b * 3 + 1] + m.nrm[c * 3 + 1], m.nrm[a * 3 + 2] + m.nrm[b * 3 + 2] + m.nrm[c * 3 + 2], N);
        p = stlTri(dv, p, A, B, C, N, scale);
      }
    }
  });
  return new Blob([buf], { type: 'model/stl' });
}

// Binary STL of a solid mesh {pos, nrm, idx} — one closed surface.
export function exportMeshSTL(mesh, scale = 1) {
  const tris = mesh.idx.length / 3;
  const buf = new ArrayBuffer(84 + tris * 50), dv = new DataView(buf);
  stlHeader(dv, 'Syntaxis solid (binary STL)', tris);
  let p = 84;
  const P = mesh.pos, I = mesh.idx;
  const A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0];
  for (let t = 0; t < I.length; t += 3) {
    for (const [V, i] of [[A, I[t]], [B, I[t + 1]], [C, I[t + 2]]]) { V[0] = P[i * 3]; V[1] = P[i * 3 + 1]; V[2] = P[i * 3 + 2]; }
    p = stlTri(dv, p, A, B, C, null, scale);
  }
  return new Blob([buf], { type: 'model/stl' });
}

function stlHeader(dv, text, tris) {
  for (let i = 0; i < 80; i++) dv.setUint8(i, i < text.length ? text.charCodeAt(i) : 32);
  dv.setUint32(80, tris, true);
}
// Writes one facet. If N (reference normal) is given, the winding is flipped to agree with it.
function stlTri(dv, p, A, B, C, N, scale) {
  const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const swap = N ? nx * N[0] + ny * N[1] + nz * N[2] < 0 : false;
  if (swap) { nx = -nx; ny = -ny; nz = -nz; }
  const l = Math.hypot(nx, ny, nz) || 1;
  // Y-up → Z-up for printing: (x, y, z) → (x, −z, y)
  dv.setFloat32(p, nx / l, true); dv.setFloat32(p + 4, -nz / l, true); dv.setFloat32(p + 8, ny / l, true);
  let q = p + 12;
  for (const v of (swap ? [A, C, B] : [A, B, C])) { dv.setFloat32(q, v[0] * scale, true); dv.setFloat32(q + 4, -v[2] * scale, true); dv.setFloat32(q + 8, v[1] * scale, true); q += 12; }
  dv.setUint16(p + 48, 0, true);
  return p + 50;
}

// OBJ of a solid mesh with vertex colours + normals.
export function exportMeshOBJ(mesh, name) {
  const parts = [`# Syntaxis solid mesh\n# vertex colours included (v x y z r g b)\no ${name}\n`];
  let buf = [];
  const P = mesh.pos, N = mesh.nrm, C = mesh.col, I = mesh.idx, nv = P.length / 3;
  for (let i = 0; i < nv; i++) {
    buf.push(`v ${f(P[i * 3])} ${f(P[i * 3 + 1])} ${f(P[i * 3 + 2])} ${f(C[i * 3])} ${f(C[i * 3 + 1])} ${f(C[i * 3 + 2])}\n`);
    if (buf.length > 20000) { parts.push(buf.join('')); buf = []; }
  }
  for (let i = 0; i < nv; i++) {
    buf.push(`vn ${f(N[i * 3])} ${f(N[i * 3 + 1])} ${f(N[i * 3 + 2])}\n`);
    if (buf.length > 20000) { parts.push(buf.join('')); buf = []; }
  }
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] + 1, b = I[t + 1] + 1, c = I[t + 2] + 1;
    buf.push(`f ${a}//${a} ${b}//${b} ${c}//${c}\n`);
    if (buf.length > 20000) { parts.push(buf.join('')); buf = []; }
  }
  parts.push(buf.join(''));
  return new Blob(parts, { type: 'text/plain' });
}

// EisenScript (Structure Synth / BrowserSynth) for tree and graph modes.
const trOf = (m, st) => {
  const t = [];
  if (m.tx) t.push('x ' + f(m.tx)); if (m.ty) t.push('y ' + f(m.ty)); if (m.tz) t.push('z ' + f(m.tz));
  if (m.mat && m.mat.length === 9) { const M = m.mat; t.push('m ' + [0, 1, 2].map(i => `${f(M[i])} ${f(M[3 + i])} ${f(M[6 + i])}`).join(' ')); }
  else {
    if (m.rx) t.push('rx ' + f(m.rx)); if (m.ry) t.push('ry ' + f(m.ry)); if (m.rz) t.push('rz ' + f(m.rz));
    if (m.sx === m.sy && m.sy === m.sz) { if (m.sx !== 1) t.push('s ' + f(m.sx)); } else t.push(`s ${f(m.sx)} ${f(m.sy)} ${f(m.sz)}`);
  }
  if (!st) return t.join(' ');
  if (st.colorMode === 'hsv') {
    if (m.rndc) t.push('color random'); else if (m.setc) t.push('color ' + m.color);
    if (m.hue) t.push('hue ' + f(m.hue)); if (m.sat !== 1) t.push('sat ' + f(m.sat)); if (m.bri !== 1) t.push('b ' + f(m.bri));
    if (m.cb > 0) t.push(`blend ${m.color} ${f(m.cb)}`);
  } else if (st.colorMode === 'map') t.push(`blend ${m.color} ${f(st.blend)}`);
  else if (st.colorMode === 'depth') t.push('hue ' + f(depthHueStep(st)));
  else if (st.colorMode === 'index') { // flame-style: blend toward the gradient colour at this map's spot
    const r = rulesFor(st).find(r => r.maps.includes(m)), on = r ? r.maps.filter(x => x.on) : [m], i = on.indexOf(m);
    const c = lutAt(gradLut(st), on.length > 1 ? i / (on.length - 1) : 0.5, [0, 0, 0]);
    t.push(`blend #${c.map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')} ${f(st.blend)}`);
  }
  return t.join(' ');
};
// the placement (if any) as one more block in front: EisenScript applies { place } before the copies and the rule
const placeBlock = st => {
  const P = st.place || {}, sc = P.s ?? 1;
  if (!((+P.tx || 0) || (+P.ty || 0) || (+P.tz || 0) || (+P.rx || 0) || (+P.ry || 0) || (+P.rz || 0) || +sc !== 1)) return '';
  return `{ ${trOf({ tx: +P.tx || 0, ty: +P.ty || 0, tz: +P.tz || 0, rx: +P.rx || 0, ry: +P.ry || 0, rz: +P.rz || 0, sx: sc, sy: sc, sz: sc })} } `;
};
const startLine = (st, color, name) => {
  const n = Math.max(1, st.copies | 0 || 1), cm = st.copyMap || {};
  if (n === 1) return `{ color ${color} } ${placeBlock(st)}${name}`;
  const T = trOf({ tx: +cm.tx || 0, ty: +cm.ty || 0, tz: +cm.tz || 0, rx: +cm.rx || 0, ry: +cm.ry || 0, rz: +cm.rz || 0, sx: cm.s ?? 1, sy: cm.s ?? 1, sz: cm.s ?? 1 });
  return `{ color ${color} } ${placeBlock(st)}${n} * { ${T} } ${name}`;
};
const shapeOf = (st, r) => {
  const pa = st.primAspect || 1, ps = st.primScale || 1;
  const pid = r && r.prim && r.prim !== 'inherit' ? r.prim : st.prim;
  const sc = ps * ((r && r.shapeScale) || 1), sy = sc * pa * ((r && r.shapeStretch) || 1) * (pid === 'plate' ? PLATE_T : 1);
  return (sc !== 1 || sy !== 1) ? (sc === sy ? `{ s ${f(sc)} } ` : `{ s ${f(sc)} ${f(sy)} ${f(sc)} } `) : '';
};
function commonNotes(st, maps) {
  const notes = [];
  if (st.minLevel > 0) notes.push('"draw from level" is not exported');
  if (st.jitR > 0 || st.jitS > 0) notes.push('jitter is not exported');
  if (maps.some(m => m.prim && m.prim !== 'inherit')) notes.push('per-map primitive overrides are not exported');
  if (maps.some(m => m.kind !== 'invert' && m.mat)) notes.push('sheared maps are written as "m" matrices: Structure Synth multiplies them in; BrowserSynth replaces the whole current matrix with them (its own bug), so those parts land in the wrong place there');
  if (maps.some(m => m.kind !== 'invert' && ((m.vamt > 0 && m.vari && m.vari !== 'linear') || (Array.isArray(m.vx) && m.vx.length)))) notes.push('flame-style variations (bends) have no EisenScript equivalent; the maps were exported unbent');
  if (maps.some(m => m.kind === 'invert')) notes.push('sphere-inversion maps have no EisenScript equivalent and were left out');
  if (st.colorMode === 'depth') notes.push('depth gradient colouring is approximated with hue steps' + (st.grad ? ' between the start and end colours (the Iris gradient is not carried over)' : ''));
  if (st.colorMode === 'index') notes.push('gradient-by-map colouring is approximated by blending toward each map’s gradient colour');
  if (maps.some(m => m.material && m.material !== 'inherit') || (st.rules || []).some(r => r.material && r.material !== 'inherit')) notes.push('materials (glass, metal…) are Syntaxis render settings and are not exported');
  return notes;
}
function header(st, version, desc, notes) {
  const L = [`// Syntaxis ${version} — "${st.name || 'untitled'}"`, `// ${desc}`, '// Transform order per map: { x y z rx ry rz s } (same as Syntaxis).'];
  notes.forEach(n => L.push('// note: ' + n));
  return L;
}

export function exportEisen(st, version) {
  if (st.mode === 'graph') return exportEisenGraph(st, version);
  const prim = (PRIMS.find(p => p.id === st.prim) || PRIMS[0]).es;
  const maps = st.maps.filter(m => m.on && m.kind !== 'invert');
  const one = st.pick === 'one';
  const L = header(st, version, `IFS with ${maps.length} map(s), depth ${st.depth}, ${one ? 'one random map per step' : 'all maps per step'}.`, commonNotes(st, st.maps.filter(m => m.on)));
  L.push('', `set maxdepth ${st.depth + 3 + (placeBlock(st) ? 1 : 0)}`, `set maxobjects ${st.maxObjects}`);
  L.push(`set minsize ${f(st.minSize || 0)}`, `set seed ${st.seed}`, `set background ${st.bg || '#202020'}`, ...(st.pool && st.pool !== 'randomhue' ? [`set colorpool ${st.pool}`] : []), '');
  L.push(startLine(st, st.base, 'R1'), '');
  const shape = shapeOf(st, null);
  const all = st.draw === 'all';
  const md = all ? st.depth + 1 : st.depth;
  const head = (w) => `rule R1${w != null ? ` w ${f(w)}` : ''} maxdepth ${md}${all ? '' : ' > Leaf'} {`;
  if (one) {
    maps.forEach(m => {
      const w = Math.max(0, +m.w || 0) || 1;
      const p = m.p < 1 ? m.p : 1;
      L.push(head(w * p)); if (all) L.push(`  ${shape}${prim}`); L.push(`  { ${trOf(m, st)} } R1`, '}');
      if (p < 1) { L.push(head(w * (1 - p))); L.push(`  ${shape}${prim}`, '}'); }
    });
  } else {
    const calls = [];
    maps.forEach((m, i) => {
      if (m.p < 1) {
        L.push(`rule B${i + 1} w ${f(m.p)} { { ${trOf(m, st)} } R1 }`, `rule B${i + 1} w ${f(1 - m.p)} { }`);
        calls.push(`  B${i + 1}`);
      } else calls.push(`  { ${trOf(m, st)} } R1`);
    });
    L.push(head(null)); if (all) L.push(`  ${shape}${prim}`); calls.forEach(c => L.push(c)); L.push('}');
  }
  if (!all) L.push('', `rule Leaf { ${shape}${prim} }`);
  return L.join('\n') + '\n';
}

// Graph IFS → compact EisenScript (named rules, maxdepth > fallback). Exact when no rule that has
// children draws "leaves only" and drawing starts at level 0 — otherwise the unrolled form is used.
function graphCompactOK(st, rules) {
  return !(st.minLevel > 0) && rules.every(r => r.draw !== 'leaf' || !r.maps.some(m => m.on && m.kind !== 'invert'));
}
function exportEisenGraphCompact(st, version, rules) {
  const names = rules.map((r, i) => safeName(r.name, i));
  const gprim = (PRIMS.find(p => p.id === st.prim) || PRIMS[0]).es;
  const out = header(st, version, `Graph-directed IFS with ${rules.length} rule(s), depth ${st.depth}.`, commonNotes(st, rules.flatMap(r => r.maps.filter(m => m.on))));
  // BrowserSynth's global depth counts transform pushes; the start line pushes once per loop
  const startLoops = ((st.copies | 0) > 1 ? 2 : 1) + (placeBlock(st) ? 1 : 0);
  out.push('', `set maxdepth ${st.depth + 1 + startLoops}`, `set maxobjects ${st.maxObjects}`);
  out.push(`set minsize ${f(st.minSize || 0)}`, `set seed ${st.seed}`, `set background ${st.bg || '#202020'}`, ...(st.pool && st.pool !== 'randomhue' ? [`set colorpool ${st.pool}`] : []), '');
  out.push(startLine(st, rules[0].colorOn ? rules[0].color : st.base, names[0]), '');
  rules.forEach((R, r) => {
    const maps = R.maps.filter(m => m.on && m.kind !== 'invert');
    const prim = R.prim && R.prim !== 'inherit' ? (PRIMS.find(p => p.id === R.prim) || PRIMS[0]).es : gprim;
    const draw = R.draw === 'always' || (R.draw === 'leaf' && !maps.length);
    const drawLine = draw ? `  ${shapeOf(st, R)}${prim}` : null;
    const md = R.maxDepth > 0 ? ` maxdepth ${R.maxDepth}${R.fallback >= 0 && R.fallback < rules.length ? ' > ' + names[R.fallback] : ''}` : '';
    const call = m => {
      const t = Math.min(rules.length - 1, Math.max(0, m.target | 0));
      const tint = t !== r && rules[t].colorOn ? `color ${rules[t].color} ` : '';
      return `{ ${tint}${trOf(m, st)} } ${names[t]}`;
    };
    if (R.pick === 'one' && maps.length) {
      maps.forEach(m => {
        const w = Math.max(0, +m.w || 0) || 1, p = m.p < 1 ? m.p : 1;
        out.push(`rule ${names[r]} w ${f(w * p)}${md} {`); if (drawLine) out.push(drawLine); out.push('  ' + call(m), '}');
        if (p < 1) { out.push(`rule ${names[r]} w ${f(w * (1 - p))}${md} {`); if (drawLine) out.push(drawLine); out.push('}'); }
      });
    } else {
      const calls = [];
      maps.forEach((m, j) => {
        if (m.p < 1) { const bn = `${names[r]}_b${j + 1}`; out.push(`rule ${bn} w ${f(m.p)} { ${call(m)} }`, `rule ${bn} w ${f(1 - m.p)} { }`); calls.push('  ' + bn); }
        else calls.push('  ' + call(m));
      });
      out.push(`rule ${names[r]}${md} {`); if (drawLine) out.push(drawLine); calls.forEach(c => out.push(c)); out.push('}');
    }
    out.push('');
  });
  return out.join('\n') + '\n';
}

// Graph IFS → EisenScript, unrolled by level: one EisenScript rule per (rule, level, depth-counter) state.
// Exact for leaves/always/never drawing, max depth and fallbacks.
function exportEisenGraph(st, version) {
  const rules = rulesFor(st);
  if (graphCompactOK(st, rules)) return exportEisenGraphCompact(st, version, rules);
  const names = rules.map((r, i) => safeName(r.name, i));
  const D = Math.max(0, st.depth | 0), minLevel = st.minLevel | 0;
  const gprim = (PRIMS.find(p => p.id === st.prim) || PRIMS[0]).es;
  const live = rules.map(r => r.maps.filter(m => m.on && m.kind !== 'invert'));
  const slot = []; let K = 0; rules.forEach((r, i) => { slot[i] = r.maxDepth > 0 ? K++ : -1; });
  const resolve = (r, cnt) => {
    for (let g = 0; g < 16; g++) {
      const R = rules[r];
      if (!R) return null;
      if (slot[r] < 0 || cnt[slot[r]] <= R.maxDepth) return [r, cnt];
      if (!(R.fallback >= 0 && R.fallback < rules.length)) return null;
      r = R.fallback;
    }
    return null;
  };
  const enter = (t, cnt) => { const c = cnt.slice(); if (slot[t] >= 0) c[slot[t]]++; return resolve(t, c); };
  const key = s => s[0] + ':' + s[1].join(',');
  const stName = (s, k) => `${names[s[0]]}_${k}${s[1].some(x => x) ? '_' + s[1].join('_') : ''}`;
  const allMaps = rules.flatMap(r => r.maps.filter(m => m.on));
  const notes = commonNotes(st, allMaps);
  const out = header(st, version, `Graph-directed IFS with ${rules.length} rule(s), depth ${D}, unrolled by level (Rule_level[_counters]).`, notes);
  out.push('', `set maxdepth ${D + 3 + (placeBlock(st) ? 1 : 0)}`, `set maxobjects ${st.maxObjects}`);
  out.push(`set minsize ${f(st.minSize || 0)}`, `set seed ${st.seed}`, `set background ${st.bg || '#202020'}`, ...(st.pool && st.pool !== 'randomhue' ? [`set colorpool ${st.pool}`] : []), '');
  const c0 = new Array(K).fill(0); if (slot[0] >= 0) c0[slot[0]] = 1;
  const start = resolve(0, c0);
  if (!start) return out.join('\n') + '\n// (start rule is dropped immediately)\n';
  out.push(startLine(st, rules[start[0]].colorOn ? rules[start[0]].color : st.base, stName(start, 0)), '');
  const body = [];
  let level = new Map([[key(start), start]]);
  for (let k = 0; k <= D && level.size; k++) {
    const next = new Map();
    for (const s of level.values()) {
      const r = s[0], R = rules[r], maps = live[r];
      const prim = R.prim && R.prim !== 'inherit' ? (PRIMS.find(p => p.id === R.prim) || PRIMS[0]).es : gprim;
      const shape = shapeOf(st, R);
      const name = stName(s, k);
      const callOf = m => {
        const t = Math.min(rules.length - 1, Math.max(0, m.target | 0));
        const ch = enter(t, s[1]);
        if (!ch) return null;
        next.set(key(ch), ch);
        const tint = ch[0] !== r && rules[ch[0]].colorOn ? `color ${rules[ch[0]].color} ` : '';
        return `{ ${tint}${trOf(m, st)} } ${stName(ch, k + 1)}`;
      };
      const drawAlways = R.draw === 'always' && k >= minLevel;
      if (R.pick === 'one' && maps.length && k < D) {
        maps.forEach(m => {
          const w = Math.max(0, +m.w || 0) || 1, p = m.p < 1 ? m.p : 1;
          const call = callOf(m);
          const leafHere = !call;
          body.push(`rule ${name} w ${f(w * p)} {`);
          if (drawAlways || (R.draw === 'leaf' && leafHere)) body.push(`  ${shape}${prim}`);
          if (call) body.push('  ' + call);
          body.push('}');
          if (p < 1) { body.push(`rule ${name} w ${f(w * (1 - p))} {`); if (R.draw !== 'never') body.push(`  ${shape}${prim}`); body.push('}'); }
        });
        continue;
      }
      const calls = [];
      if (k < D) maps.forEach((m, j) => {
        const call = callOf(m); if (!call) return;
        if (m.p < 1) {
          const bn = `${name}_b${j + 1}`;
          body.push(`rule ${bn} w ${f(m.p)} { ${call} }`, `rule ${bn} w ${f(1 - m.p)} { }`);
          calls.push('  ' + bn);
        } else calls.push('  ' + call);
      });
      const leaf = k === D || !calls.length;
      const draw = R.draw === 'always' ? k >= minLevel : R.draw === 'leaf' ? leaf : false;
      body.push(`rule ${name} {`);
      if (draw) body.push(`  ${shape}${prim}`);
      calls.forEach(c => body.push(c));
      body.push('}');
    }
    level = next;
  }
  return out.concat(body).join('\n') + '\n';
}

function safeName(n, i) {
  const s = String(n || '').replace(/[^A-Za-z0-9_]/g, '');
  return /^[A-Za-z_]/.test(s) ? s : 'R' + (i + 1);
}

function depthHueStep(st) {
  const h = s => { const n = parseInt(s.slice(1), 16); const r = (n >> 16 & 255), g = (n >> 8 & 255), b = n & 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0; let H = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; H *= 60; return H < 0 ? H + 360 : H; };
  let dh = h(st.end) - h(st.base); if (dh > 180) dh -= 360; if (dh < -180) dh += 360;
  return st.depth ? dh / st.depth : 0;
}
