// Syntaxis — progressive WebGL1 path tracer. MIT © 2026 Brad Stefanov (snicker02)
//
// • Scene: BVH (stackless, miss links) over instanced primitives (analytic intersections in local
//   space) or over the solid mesh's triangles, plus up to six scene planes (a full room).
// • Lighting: sky (hemisphere colours) + soft sun with next-event estimation; sun disc seen in mirrors.
// • Materials: matte, glossy, metal, mirror, glass for the structure; matte/glossy/metal/mirror planes.
// • Thin-lens depth of field. Running-average accumulation in a float target, rendered in horizontal
//   bands so one frame never asks the GPU for too much at once (avoids driver timeouts).

import { compile, program, dirFrom, LOOK_GLSL, lookUniforms } from './renderer.js';
import { buildMesh, PLATE_T, PRIMS, PRIM_INDEX, SOLID_SLOT, convexPlanes, edgeOf, CAPSULE_R, WIRE_IDS, wireSegments, wireOf } from './meshes.js';
const NS = SOLID_SLOT + 1; // per-shape table size: the primitives, then the solid mesh
import { SHAPE_IDS } from './shapes.js';
const OWN = PRIM_INDEX[SHAPE_IDS[0]]; // from here on: shapes of your own
import { hexToRgb } from './math.js';
import { lightsWorld } from './lights.js';
import { activePlanes, FINISH_ID, PATTERN_ID } from './planes.js';

const TEXW = 2048;

const PT_FS = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uNodes, uItems, uPrev;
uniform sampler2D uImg; uniform float uImgBg, uImgEnv, uEnvStr, uEnvRot, uPlaneImg; uniform vec2 uBgScale; // the scene image
#ifdef STRUCT_TEX
// the structure's look (texture, weathering): only in the program built with STRUCT_TEX — the plain one is unchanged.
// trace() leaves the hit part's own-space point, size, random and top here.
vec3 gLoc = vec3(0.0), gLen = vec3(0.0), gHsh = vec3(0.0); float gTop = 0.0;
${LOOK_GLSL}
#endif
uniform vec2 uNodeDim, uItemDim, uRes;
uniform float uHasScene, uMaxIt, uEps;
uniform vec3 uEye, uFwd, uRight, uUp;
uniform float uTanH, uAspect, uAperture, uFocus, uOrtho, uOH;
uniform float uFrame, uN, uBandLo, uBandHi, uBounces, uClamp, uGlassDepth, uGlassTint;
uniform vec3 uSun, uSunCol, uSkyTop, uSkyBot, uBgTop, uBgBot;
uniform float uSunCos, uSunRad, uBgSky;
uniform float uMatFinish, uMatRough, uMatIor, uShine, uGlow;
uniform float uShapeMat[${NS}]; // per primitive id (${SOLID_SLOT} = solid-mesh triangles): finish id, or −1 = default
uniform vec4 uPoly[72]; uniform vec2 uPR[${PRIMS.length}]; // convex shapes' planes, and each shape's range in them
uniform vec4 uRoots; // where the tree of each shape of your own starts
uniform float uEdge; // edge size of the rounded shapes
uniform sampler2D uWire; uniform vec2 uWireDim; uniform vec2 uWR[${WIRE_IDS.length}]; uniform float uWireR; // wireframes: bar end points (2 texels each), each shape's range, bar radius
uniform vec3 uPC[6], uPN[6], uPU[6], uPV[6], uPCol1[6], uPCol2[6];
uniform vec4 uPH[6]; // hu, hv, on, cell
uniform vec4 uPM[6]; // pattern, finish, rough, mirror strength
uniform float uLN; uniform vec3 uLP[4], uLC[4], uLR[4]; // placed lights: position, colour·power, (reach, size, bulb)
uniform float uFogD, uFogG; uniform vec3 uFogAlb, uFogMin, uFogMax; // volumetric fog: density (1/world unit), forward scatter, colour, its box

vec3 hs;
float rnd(){ hs.z += 1.0; vec3 p3 = fract(hs * vec3(.1031,.1030,.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }

vec4 tx(sampler2D t, vec2 dim, float i){ float y = floor((i + 0.5) / dim.x); float x = i - y * dim.x; return texture2D(t, (vec2(x, y) + 0.5) / dim); }
vec3 safeInv(vec3 d){ return 1.0 / mix(d, vec3(1e-20), step(abs(d), vec3(1e-20))); }

float hitBoxL(vec3 ro, vec3 rd, vec3 c, vec3 h, out vec3 n){
  vec3 inv = safeInv(rd);
  vec3 t0 = (c - h - ro) * inv, t1 = (c + h - ro) * inv;
  vec3 a = min(t0, t1), b = max(t0, t1);
  float tn = max(max(a.x, a.y), a.z), tf = min(min(b.x, b.y), b.z);
  if (tn > tf || tf < uEps) return -1.0;
  float t = tn > uEps ? tn : tf;
  vec3 p = (ro + rd * t - c) / h, q = abs(p);
  n = q.x > q.y && q.x > q.z ? vec3(sign(p.x), 0.0, 0.0) : (q.y > q.z ? vec3(0.0, sign(p.y), 0.0) : vec3(0.0, 0.0, sign(p.z)));
  return t;
}
float quadRoot(float a, float b, float c, float lo, float hi, out float t2){ // a t² + 2b t + c
  t2 = -1.0;
  float d = b * b - a * c;
  if (d < 0.0 || abs(a) < 1e-20) return -1.0;
  d = sqrt(d);
  float r0 = (-b - d) / a, r1 = (-b + d) / a;
  if (r0 > r1) { float s = r0; r0 = r1; r1 = s; }
  t2 = r1;
  return r0;
}
// intersection with a unit primitive in local space; returns t (same parameter as the world ray) and local normal
// signed distance of the rounded shapes (rounded box ${PRIM_INDEX.rbox}, rounded cylinder ${PRIM_INDEX.rcyl}, capsule ${PRIM_INDEX.capsule})
float sdfPrim(float id, vec3 p){
  float e = uEdge;
  if (id < ${PRIM_INDEX.rbox}.5) { vec3 q = abs(p) - vec3(0.5 - e); return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - e; }
  if (id < ${PRIM_INDEX.rcyl}.5) { vec2 d = vec2(length(p.xz) - 0.5 + e, abs(p.y) - 0.5 + e); return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - e; }
  float c = clamp(p.y, -${(0.5 - CAPSULE_R).toFixed(4)}, ${(0.5 - CAPSULE_R).toFixed(4)}); return length(vec3(p.x, p.y - c, p.z)) - ${CAPSULE_R.toFixed(4)};
}
// convex shape from its planes uPoly[lo..hi)
float hitConvex(vec2 R, vec3 ro, vec3 rd, inout vec3 n){
  float tE = -1e30, tX = 1e30; vec3 nE = n, nX = n;
  for (int i = 0; i < 72; i++) {
    float fi = float(i);
    if (fi < R.x) continue;
    if (fi >= R.y) break;
    vec4 P = uPoly[i];
    float den = dot(P.xyz, rd), num = P.w - dot(P.xyz, ro);
    if (abs(den) < 1e-20) { if (num < 0.0) return -1.0; continue; }
    float t = num / den;
    if (den < 0.0) { if (t > tE) { tE = t; nE = P.xyz; } }
    else { if (t < tX) { tX = t; nX = P.xyz; } }
  }
  if (tE > tX || tX < uEps) return -1.0;
  if (tE > uEps) { n = nE; return tE; }
  n = nX; return tX;
}
// round bar (capsule) from pa to pb, radius r; d is unit length; nearest entry or exit beyond tmin
float capHit(vec3 ro, vec3 d, vec3 pa, vec3 pb, float r, float tmin){
  vec3 ba = pb - pa, oa = ro - pa;
  float baba = dot(ba, ba), bard = dot(ba, d), baoa = dot(ba, oa);
  float a = baba - bard * bard, b = baba * dot(d, oa) - baoa * bard, c = baba * dot(oa, oa) - baoa * baoa - r * r * baba;
  float best = -1.0, h = b * b - a * c;
  if (h >= 0.0 && a > 1e-12) {
    float s = sqrt(h);
    for (int k = 0; k < 2; k++) {
      float t = (-b + (k == 0 ? -s : s)) / a, y = baoa + t * bard;
      if (t > tmin && y > 0.0 && y < baba && (best < 0.0 || t < best)) best = t;
    }
  }
  for (int e = 0; e < 2; e++) { // the round ends
    vec3 oc = ro - (e == 0 ? pa : pb);
    float bb = dot(d, oc), hh = bb * bb - dot(oc, oc) + r * r;
    if (hh < 0.0) continue;
    float s = sqrt(hh);
    for (int k = 0; k < 2; k++) {
      float t = -bb + (k == 0 ? -s : s), y = baoa + t * bard;
      bool side = e == 0 ? y <= 0.0 : y >= baba;
      if (side && t > tmin && (best < 0.0 || t < best)) best = t;
    }
  }
  return best;
}
float hitWire(float id, vec3 ro, vec3 rd, out vec3 n){
  vec3 bnn; if (hitBoxL(ro, rd, vec3(0.0), vec3(0.5), bnn) < 0.0 && max(abs(ro.x), max(abs(ro.y), abs(ro.z))) > 0.5) return -1.0;
  vec2 R = vec2(0.0);
  for (int i = 0; i < ${WIRE_IDS.length}; i++) if (float(i + ${PRIM_INDEX[WIRE_IDS[0]]}) == id) R = uWR[i];
  float L = length(rd); vec3 d = rd / L;
  float best = -1.0; vec3 A = vec3(0.0), B = vec3(1.0);
  for (int i = 0; i < 64; i++) {
    float fi = R.x + float(i);
    if (fi >= R.y) break;
    vec3 pa = tx(uWire, uWireDim, fi * 2.0).xyz, pb = tx(uWire, uWireDim, fi * 2.0 + 1.0).xyz;
    float t = capHit(ro, d, pa, pb, uWireR, uEps * L);
    if (t > 0.0 && (best < 0.0 || t < best)) { best = t; A = pa; B = pb; }
  }
  if (best < 0.0) return -1.0;
  vec3 p = ro + d * best, ba = B - A, pa2 = p - A;
  n = pa2 - ba * clamp(dot(pa2, ba) / dot(ba, ba), 0.0, 1.0);
  return best / L;
}
float hitPrim(float id, vec3 ro, vec3 rd, out vec3 n){
  n = vec3(0.0, 1.0, 0.0);
  if (id > ${PRIM_INDEX[WIRE_IDS[0]]}.0 - 0.5) return hitWire(id, ro, rd, n);
  if (id > ${PRIM_INDEX.plate}.5) { // the edge shapes
    float k = id - ${PRIM_INDEX.rbox}.0;
    vec2 R = vec2(0.0);
    for (int i = 0; i < ${PRIMS.length}; i++) if (float(i) == id) R = uPR[i];
    if (R.y > R.x) return hitConvex(R, ro, rd, n); // bevelled box, hex prism, wedge
    // rounded box / rounded cylinder / capsule: sphere tracing inside the unit box
    vec3 bnn; if (hitBoxL(ro, rd, vec3(0.0), vec3(0.5), bnn) < 0.0) return -1.0;
    float L = length(rd); vec3 d = rd / L, inv = safeInv(rd);
    vec3 a0 = (vec3(-0.5) - ro) * inv, a1 = (vec3(0.5) - ro) * inv, mn = min(a0, a1), mx = max(a0, a1);
    float sT = max(max(max(mn.x, mn.y), mn.z), uEps) * L, se = min(min(mx.x, mx.y), mx.z) * L;
    // a ray that starts inside (glass, after refracting in) marches on -sdf to find its way out; it first steps off
    // the surface it just crossed, or it would 'hit' it again at once and stay trapped (glass rendered black)
    float sg = sdfPrim(id, ro + d * sT) < 0.0 ? -1.0 : 1.0;
    if (sg < 0.0) sT += 4e-4;
    for (int i = 0; i < 128; i++) {
      vec3 p = ro + d * sT;
      float dist = sg * sdfPrim(id, p);
      if (dist < 2e-5) {
        vec2 h = vec2(1e-4, -1e-4);
        n = h.xyy * sdfPrim(id, p + h.xyy) + h.yyx * sdfPrim(id, p + h.yyx) + h.yxy * sdfPrim(id, p + h.yxy) + h.xxx * sdfPrim(id, p + h.xxx);
        return sT / L;
      }
      sT += max(dist, 1e-5);
      if (sT > se) break;
    }
    return -1.0;
  }
  if (id < 0.5) return hitBoxL(ro, rd, vec3(0.0), vec3(0.5), n);
  if (id < 1.5) { // sphere
    float t2; float t = quadRoot(dot(rd, rd), dot(ro, rd), dot(ro, ro) - 0.25, 0.0, 0.0, t2);
    if (t < uEps) t = t2;
    if (t < uEps) return -1.0;
    n = (ro + rd * t) * 2.0; return t;
  }
  if (id < 2.5 || (id > 2.5 && id < 3.5)) { // cylinder (2) / cone (3)
    bool cone = id > 2.5;
    float best = -1.0; vec3 bn = n;
    float a, b, c;
    if (!cone) { a = rd.x*rd.x + rd.z*rd.z; b = ro.x*rd.x + ro.z*rd.z; c = ro.x*ro.x + ro.z*ro.z - 0.25; }
    else { float k2 = 0.25; float hy = 0.5 - ro.y; a = rd.x*rd.x + rd.z*rd.z - k2*rd.y*rd.y; b = ro.x*rd.x + ro.z*rd.z + k2*hy*rd.y; c = ro.x*ro.x + ro.z*ro.z - k2*hy*hy; }
    float t2; float t1 = quadRoot(a, b, c, 0.0, 0.0, t2);
    for (int k = 0; k < 2; k++) {
      float t = k == 0 ? t1 : t2;
      if (t > uEps && (best < 0.0 || t < best)) {
        vec3 p = ro + rd * t;
        if (abs(p.y) <= 0.5) { best = t; bn = cone ? vec3(p.x, 0.25 * (0.5 - p.y), p.z) : vec3(p.x, 0.0, p.z); }
      }
    }
    for (int k = 0; k < 2; k++) { // caps (cone: base only)
      float y = k == 0 ? -0.5 : 0.5;
      if (cone && k == 1) continue;
      if (abs(rd.y) > 1e-20) {
        float t = (y - ro.y) / rd.y;
        vec3 p = ro + rd * t;
        if (t > uEps && (best < 0.0 || t < best) && p.x*p.x + p.z*p.z <= 0.25) { best = t; bn = vec3(0.0, y * 2.0, 0.0); }
      }
    }
    n = bn; return best;
  }
  if (id < 4.5) { // torus: sphere tracing inside its box
    vec3 bnn; float tb = hitBoxL(ro, rd, vec3(0.0), vec3(0.5, 0.15, 0.5), bnn);
    if (tb < 0.0) return -1.0;
    float L = length(rd); vec3 d = rd / L;
    vec3 inv = safeInv(rd);
    vec3 a0 = (vec3(-0.5,-0.15,-0.5) - ro) * inv, a1 = (vec3(0.5,0.15,0.5) - ro) * inv;
    vec3 mn = min(a0, a1), mx = max(a0, a1);
    float s = max(max(max(mn.x, mn.y), mn.z), uEps) * L, se = min(min(mx.x, mx.y), mx.z) * L;
    vec3 p0 = ro + d * s; // starting inside (glass): march out on -sdf, after stepping off the surface just crossed
    float sg = length(vec2(length(p0.xz) - 0.35, p0.y)) - 0.15 < 0.0 ? -1.0 : 1.0;
    if (sg < 0.0) s += 4e-4;
    for (int i = 0; i < 96; i++) {
      vec3 p = ro + d * s;
      float dist = sg * (length(vec2(length(p.xz) - 0.35, p.y)) - 0.15);
      if (dist < 1e-4) { vec2 q = normalize(p.xz) * 0.35; n = p - vec3(q.x, 0.0, q.y); return s / L; }
      s += max(dist, 1e-5);
      if (s > se) break;
    }
    return -1.0;
  }
  if (id < 7.5) { // tetra 5, octa 6, icosa 7: convex polyhedra
    vec2 R = id < 5.5 ? uPR[5] : (id < 6.5 ? uPR[6] : uPR[7]);
    return hitConvex(R, ro, rd, n);
  }
  if (id < 8.5) { // frame: 12 bars
    float w = 2.0 * uWireR, best = -1.0; vec3 bn = n;
    for (int i = 0; i < 12; i++) {
      float ax = floor(float(i) / 4.0), k = mod(float(i), 4.0);
      float s1 = mod(k, 2.0) < 0.5 ? -1.0 : 1.0, s2 = k < 1.5 ? -1.0 : 1.0;
      float e = 0.5 - w * 0.5;
      vec3 c, h;
      if (ax < 0.5) { c = vec3(0.0, s1 * e, s2 * e); h = vec3(0.5, w * 0.5, w * 0.5); }
      else if (ax < 1.5) { c = vec3(s1 * e, 0.0, s2 * e); h = vec3(w * 0.5, 0.5 - w, w * 0.5); }
      else { c = vec3(s1 * e, s2 * e, 0.0); h = vec3(w * 0.5, w * 0.5, 0.5 - w); }
      vec3 nn; float t = hitBoxL(ro, rd, c, h, nn);
      if (t > 0.0 && (best < 0.0 || t < best)) { best = t; bn = nn; }
    }
    n = bn; return best;
  }
  return hitBoxL(ro, rd, vec3(0.0), vec3(0.5, ${(PLATE_T / 2).toFixed(4)}, 0.5), n); // plate
}

#ifdef STRUCT_TEX
// the part's own-space point, world size (1 / row length), centre and top (columns = rows / length²)
void partLook(vec4 r0, vec4 r1, vec4 r2, vec3 p){
  vec3 il = vec3(dot(r0.xyz, r0.xyz), dot(r1.xyz, r1.xyz), dot(r2.xyz, r2.xyz));
  gLoc = p; gLen = inversesqrt(il);
  vec3 T = -(r0.xyz * (r0.w / il.x) + r1.xyz * (r1.w / il.y) + r2.xyz * (r2.w / il.z));
  gTop = T.y + 0.5 * (abs(r0.y) / il.x + abs(r1.y) / il.y + abs(r2.y) / il.z);
  gHsh = fract(sin(vec3(dot(T, vec3(12.9898, 78.233, 37.719)), dot(T, vec3(39.346, 11.135, 83.155)), dot(T, vec3(73.156, 52.235, 9.151)))) * 43758.5453);
}
#endif
// Scene hit. kind: 0 none, 1 structure, 2 plane. mp = (material code, primitive id). Returns t.
float structFinish(vec2 mp);
bool gSkipGlass = false; // set once a path has used up its glass budget: it then goes straight through any more glass
float trace(vec3 ro, vec3 rd, float tmax, bool anyHit, out vec3 nW, out vec3 col, out float kind, out float pid, out vec2 mp){
  float best = tmax; kind = 0.0; pid = 0.0; nW = vec3(0.0, 1.0, 0.0); col = vec3(1.0); mp = vec2(0.0);
  for (int i = 0; i < 6; i++) {
    if (uPH[i].z < 0.5) continue;
    float den = dot(uPN[i], rd);
    if (den >= -1e-9) continue; // one-sided: only from the front
    float t = dot(uPN[i], uPC[i] - ro) / den;
    if (t <= uEps || t >= best) continue;
    vec3 q = ro + rd * t - uPC[i];
    if (abs(dot(q, uPU[i])) > uPH[i].x || abs(dot(q, uPV[i])) > uPH[i].y) continue;
    best = t; kind = 2.0; pid = float(i); nW = uPN[i];
    if (anyHit) return t;
  }
  if (uHasScene > 0.5) {
    vec3 inv = safeInv(rd);
    float node = 0.0;
    // inside a shape of your own: the same walk goes on in its tree, with the ray in its space (t stays the same)
    bool own = false; float back = -1.0, oprim = 0.0, ocode = 0.0; vec3 o = ro, d = rd, ocol = vec3(1.0); vec4 w0 = vec4(0.0), w1 = w0, w2 = w0;
    for (int it = 0; it < 8192; it++) {
      if (float(it) >= uMaxIt) break;
      if (node < 0.0) { if (!own) break; own = false; node = back; o = ro; d = rd; inv = safeInv(rd); if (node < 0.0) break; }
      vec4 a = tx(uNodes, uNodeDim, node * 2.0), b = tx(uNodes, uNodeDim, node * 2.0 + 1.0);
      vec3 t0 = (a.xyz - o) * inv, t1 = (b.xyz - o) * inv;
      vec3 mn = min(t0, t1), mx = max(t0, t1);
      float tn = max(max(mn.x, mn.y), mn.z), tf = min(min(mx.x, mx.y), mx.z);
      if (tn <= tf && tf > 0.0 && tn < best) {
        if (b.w >= 0.0) {
          float id = b.w * 4.0;
          vec4 r0 = tx(uItems, uItemDim, id), r1 = tx(uItems, uItemDim, id + 1.0), r2 = tx(uItems, uItemDim, id + 2.0), cc = tx(uItems, uItemDim, id + 3.0);
          float t = -1.0; vec3 nl;
          float mcode = floor(cc.w / 1000.0 + 0.0005), prim = cc.w - mcode * 1000.0;
          bool skipIt = false;
          if (gSkipGlass && !own) skipIt = abs(structFinish(vec2(mcode, prim > 99.0 ? ${SOLID_SLOT}.0 : prim)) - 4.0) < 0.5; // glass: passed through
          if (skipIt) {}
          else if (prim > 99.0) { // triangle (world space, or the space of the shape we are in)
            vec3 e1 = r1.xyz - r0.xyz, e2 = r2.xyz - r0.xyz, pv = cross(d, e2);
            float det = dot(e1, pv);
            if (abs(det) > 1e-20) {
              float id2 = 1.0 / det; vec3 tv = o - r0.xyz;
              float u = dot(tv, pv) * id2;
              vec3 qv = cross(tv, e1);
              float v = dot(d, qv) * id2;
              float tt = dot(e2, qv) * id2;
              if (u >= 0.0 && v >= 0.0 && u + v <= 1.0 && tt > uEps) { t = tt; nl = cross(e1, e2); }
            }
            if (t > 0.0 && t < best && own) {
              best = t; kind = 1.0; col = ocol; mp = vec2(ocode, oprim);
              nW = nl.x * w0.xyz + nl.y * w1.xyz + nl.z * w2.xyz;
              if (anyHit) return t;
#ifdef STRUCT_TEX
              partLook(w0, w1, w2, o + d * t);
#endif
            } else if (t > 0.0 && t < best) { best = t; kind = 1.0; col = cc.rgb; nW = nl; mp = vec2(mcode, ${SOLID_SLOT}.0);
#ifdef STRUCT_TEX
              gLen = vec3(0.0); // the solid mesh: no parts to weather
#endif
              if (anyHit) return t; }
          } else {
            vec3 lo = vec3(dot(r0.xyz, ro) + r0.w, dot(r1.xyz, ro) + r1.w, dot(r2.xyz, ro) + r2.w);
            vec3 ld = vec3(dot(r0.xyz, rd), dot(r1.xyz, rd), dot(r2.xyz, rd));
            if (prim > ${OWN}.0 - 0.5) { // a shape of your own: on into its tree
              float k = prim - ${OWN}.0; node = k < 0.5 ? uRoots.x : k < 1.5 ? uRoots.y : k < 2.5 ? uRoots.z : uRoots.w;
              own = true; back = a.w; oprim = prim; ocode = mcode; ocol = cc.rgb; w0 = r0; w1 = r1; w2 = r2; o = lo; d = ld; inv = safeInv(ld);
              continue;
            }
            t = hitPrim(prim, lo, ld, nl);
            if (t > 0.0 && t < best) {
              best = t; kind = 1.0; col = cc.rgb; mp = vec2(mcode, prim);
              nW = nl.x * r0.xyz + nl.y * r1.xyz + nl.z * r2.xyz; // inverse-transpose
              if (anyHit) return t;
#ifdef STRUCT_TEX
              partLook(r0, r1, r2, lo + ld * t);
#endif
            }
          }
          node = a.w;
        } else node += 1.0;
      } else node = a.w;
    }
  }
  return best;
}

// finish of a structure hit: its own material, else the per-shape table, else the default
float structFinish(vec2 mp){
  if (mp.x > 0.5) return mp.x - 1.0;
  float f = uMatFinish;
  for (int i = 0; i < ${NS}; i++) if (float(i) == mp.y && uShapeMat[i] > -0.5) f = uShapeMat[i];
  return f;
}
vec3 sky(vec3 d){
  if (uImgEnv > 0.5) { // equirectangular environment: longitude around Y (turned by uEnvRot), latitude up
    float u = atan(d.z, d.x) / 6.2831853 + 0.5 + uEnvRot, v = acos(clamp(d.y, -1.0, 1.0)) / 3.1415927;
    return pow(texture2D(uImg, vec2(fract(u), 1.0 - v)).rgb, vec3(2.2)) * uEnvStr;
  }
  return mix(uSkyBot, uSkyTop, clamp(d.y * 0.5 + 0.5, 0.0, 1.0));
}
vec3 cosHemi(vec3 n){
  float r1 = rnd() * 6.2831853, r2 = rnd(), r = sqrt(r2);
  vec3 t = normalize(abs(n.x) > 0.5 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
  vec3 b = cross(n, t);
  return normalize(t * cos(r1) * r + b * sin(r1) * r + n * sqrt(1.0 - r2));
}
vec3 inSphere(){ float z = rnd() * 2.0 - 1.0, a = rnd() * 6.2831853, r = sqrt(max(0.0, 1.0 - z*z)); return vec3(r * cos(a), r * sin(a), z) * pow(rnd(), 0.3333); }
vec3 glossDir(vec3 r, vec3 n, float rough){ vec3 d = normalize(r + inSphere() * rough); return dot(d, n) > 0.0 ? d : r; }
vec3 sunDir(){ // uniform in the sun's cone
  float cz = 1.0 - rnd() * (1.0 - uSunCos), a = rnd() * 6.2831853, s = sqrt(max(0.0, 1.0 - cz*cz));
  vec3 t = normalize(abs(uSun.y) < 0.99 ? cross(uSun, vec3(0.0, 1.0, 0.0)) : cross(uSun, vec3(1.0, 0.0, 0.0)));
  vec3 b = cross(uSun, t);
  return normalize(t * cos(a) * s + b * sin(a) * s + uSun * cz);
}
// ---- volumetric fog: a homogeneous medium filling a box. Light is scattered by it (Henyey–Greenstein phase), so the sun
// and the placed lights shine through it in beams where the structure lets them — god rays.
vec2 fogSeg(vec3 ro, vec3 rd){ // where a ray is inside the fog box: (t in, t out)
  vec3 inv = 1.0 / vec3(abs(rd.x) > 1e-9 ? rd.x : 1e-9, abs(rd.y) > 1e-9 ? rd.y : 1e-9, abs(rd.z) > 1e-9 ? rd.z : 1e-9);
  vec3 t0 = (uFogMin - ro) * inv, t1 = (uFogMax - ro) * inv;
  vec3 a = min(t0, t1), b = max(t0, t1);
  return vec2(max(max(a.x, a.y), max(a.z, 0.0)), min(min(b.x, b.y), b.z));
}
float fogTr(vec3 ro, vec3 rd, float dist){ // transmittance along a ray up to dist
  if (uFogD <= 0.0) return 1.0;
  vec2 s = fogSeg(ro, rd);
  return exp(-uFogD * max(0.0, min(s.y, dist) - s.x));
}
float hgPhase(float c){ float g = uFogG, d = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (12.566371 * d * sqrt(d)); }
vec3 hgSample(vec3 w){ // a new direction around w, Henyey–Greenstein distributed
  float g = uFogG, u = rnd(), c;
  if (abs(g) < 1e-3) c = 1.0 - 2.0 * u;
  else { float q = (1.0 - g * g) / (1.0 - g + 2.0 * g * u); c = (1.0 + g * g - q * q) / (2.0 * g); }
  float sn = sqrt(max(0.0, 1.0 - c * c)), a = rnd() * 6.2831853;
  vec3 t = normalize(abs(w.x) > 0.5 ? cross(w, vec3(0.0, 1.0, 0.0)) : cross(w, vec3(1.0, 0.0, 0.0)));
  vec3 b = cross(w, t);
  return normalize(t * cos(a) * sn + b * sin(a) * sn + w * c);
}
// sunlight reaching a point: glass tints it, anything else blocks; the fog thins it
vec3 sunVis(vec3 so, vec3 L){
  vec3 tr = vec3(1.0); vec3 p0 = so;
  for (int g = 0; g < 5; g++) {
    vec3 dn, dc; float dk, dp; vec2 dm;
    float st = trace(so, L, 1e30, false, dn, dc, dk, dp, dm);
    if (dk < 0.5) return tr * fogTr(p0, L, 1e30);
    if (dk > 1.5 || abs(structFinish(dm) - 4.0) > 0.5 || g == 4) return vec3(0.0);
    tr *= mix(vec3(1.0), pow(clamp(dc, 0.0, 1.0), vec3(2.2)), uGlassTint) * 0.9;
    so = so + L * (st + uEps * 4.0);
  }
  return vec3(0.0);
}
// nearest visible light bulb along a ray (before tmax): returns its t, writes its colour
float bulbHit(vec3 ro, vec3 rd, float tmax, float seeAll, out vec3 lc){
  float best = tmax; lc = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uLN) break;
    if ((uLR[i].z < 0.5 && seeAll < 0.5) || uLR[i].y <= 0.0) continue;
    vec3 oc = ro - uLP[i]; float b = dot(oc, rd), c = dot(oc, oc) - uLR[i].y * uLR[i].y, h = b * b - c;
    if (h < 0.0) continue;
    float t = -b - sqrt(h);
    if (t > uEps && t < best) { best = t; lc = uLC[i]; }
  }
  return best;
}
// One placed light, picked at random (weighted by the count), at a random point of its bulb, with a shadow ray
// (glass lets tinted light through). Returns the light arriving at ro (0 when blocked) and its direction.
vec3 sampleLight(vec3 ro, out vec3 Ld){
  float fi = min(floor(rnd() * uLN), uLN - 1.0);
  vec3 lp = vec3(0.0), lc = vec3(0.0), lr = vec3(1.0, 0.0, 0.0);
  for (int i = 0; i < 4; i++) if (float(i) == fi) { lp = uLP[i]; lc = uLC[i]; lr = uLR[i]; }
  vec3 q = lp + normalize(inSphere() + vec3(1e-6)) * lr.y;
  Ld = q - ro; float dist = length(Ld); Ld /= max(dist, 1e-9);
  float att = lr.x * lr.x / (lr.x * lr.x + dist * dist) * fogTr(ro, Ld, dist);
  vec3 so = ro, tr = vec3(1.0); float left = dist;
  for (int g = 0; g < 5; g++) {
    vec3 dn, dc; float dk, dp; vec2 dm;
    float st = trace(so, Ld, left, false, dn, dc, dk, dp, dm);
    if (dk < 0.5) return lc * att * tr * uLN;
    if (dk > 1.5 || abs(structFinish(dm) - 4.0) > 0.5 || g == 4) return vec3(0.0); // only glass lets light through
    tr *= mix(vec3(1.0), pow(clamp(dc, 0.0, 1.0), vec3(2.2)), uGlassTint) * 0.9;
    so = so + Ld * (st + uEps * 4.0); left -= st + uEps * 4.0;
    if (left <= 0.0) return lc * att * tr * uLN;
  }
  return vec3(0.0);
}
vec3 invTone(vec3 c){ vec3 s = pow(c, vec3(2.2)); return s / max(vec3(1e-4), 1.0 - 0.12 * s); }

void main(){
  vec4 prev = texture2D(uPrev, vUv);
  if (gl_FragCoord.y < uBandLo || gl_FragCoord.y >= uBandHi) { gl_FragColor = prev; return; }
  hs = vec3(gl_FragCoord.xy, uFrame * 13.7 + 1.0);
  vec2 px = (gl_FragCoord.xy + vec2(rnd(), rnd()) - 0.5) / uRes * 2.0 - 1.0;
  vec3 dir = normalize(uFwd + uRight * px.x * uTanH * uAspect + uUp * px.y * uTanH);
  vec3 ro0 = uEye;
  if (uOrtho > 0.5) { dir = uFwd; ro0 = uEye + uRight * px.x * uOH * uAspect + uUp * px.y * uOH; } // parallel rays
  vec3 ro = ro0, rd = dir;
  if (uAperture > 0.0) {
    float a = rnd() * 6.2831853, r = sqrt(rnd()) * uAperture;
    vec3 fp = ro0 + dir * (uFocus / dot(dir, uFwd));
    ro = ro0 + (uRight * cos(a) + uUp * sin(a)) * r;
    rd = normalize(fp - ro);
  }
  vec3 acc = vec3(0.0), thr = vec3(1.0);
  bool spec = true;   // camera ray or a pure specular chain from it: the sun disc is visible
  bool diffuse = false; // after a diffuse bounce the sun is reached only by next-event estimation (no caustic fireflies)
  float seeBulbs = 1.0; // 1: bulbs set to show (camera, through glass) · 2: every bulb (sharp reflections) · 0: none
  // bnc counts bounces (diffuse, glossy, fog); passing into or out of glass doesn't, it has its own budget (uGlassDepth),
  // so a cluster of glass pieces stays see-through instead of turning black when the bounces run out
  int bnc = 0; float glassN = 0.0; gSkipGlass = false;
  for (int it = 0; it < 76; it++) {
    if (float(bnc) >= uBounces) break;
    vec3 nW, col; float kind, pid; vec2 mp;
    float t = trace(ro, rd, 1e30, false, nW, col, kind, pid, mp);
    float tFar = kind < 0.5 ? 1e30 : t, tScat = 1e30;
    if (uFogD > 0.0) { // free flight through the fog: does the ray scatter before it gets there?
      vec2 fs = fogSeg(ro, rd);
      if (fs.y > fs.x) { float d = fs.x - log(max(1e-7, 1.0 - rnd())) / uFogD; if (d < min(fs.y, tFar)) tScat = d; }
    }
    if (seeBulbs > 0.5 && uLN > 0.5) { // a bulb in front of whatever was hit
      vec3 lc; float tb = bulbHit(ro, rd, min(tFar, tScat), seeBulbs > 1.5 ? 1.0 : 0.0, lc);
      if (tb < min(tFar, tScat)) { acc += thr * (lc * 2.0 + vec3(0.5)); break; }
    }
    if (tScat < 1e29) { // scattered by the fog: light it directly (sun + one placed light), then carry on in a new direction
      vec3 p = ro + rd * tScat;
      thr *= uFogAlb;
      vec3 L = sunDir();
      acc += thr * uSunCol * 3.14159265 * hgPhase(dot(rd, L)) * sunVis(p, L);
      if (uLN > 0.5) { vec3 Ld; vec3 Li = sampleLight(p, Ld); acc += thr * Li * 3.14159265 * hgPhase(dot(rd, Ld)); }
      ro = p; rd = hgSample(rd);
      spec = false; diffuse = true; seeBulbs = 0.0;
      if (bnc >= 3) { float q = max(thr.r, max(thr.g, thr.b)); if (rnd() > q) break; thr /= max(q, 1e-3); }
      bnc++;
      continue;
    }
    if (kind < 0.5) {
      if (it == 0 && uImgBg > 0.5) acc += thr * invTone(texture2D(uImg, (gl_FragCoord.xy / uRes - 0.5) * uBgScale + 0.5).rgb);
      else if (it == 0 && uBgSky < 0.5) acc += thr * invTone(mix(uBgBot, uBgTop, gl_FragCoord.y / uRes.y));
      else {
        acc += thr * sky(rd);
        if (spec && dot(rd, uSun) > uSunCos) acc += thr * uSunCol * uSunRad;
      }
      break;
    }
    vec3 p = ro + rd * t;
    vec3 n = normalize(nW);
    float finish = uMatFinish, rough = uMatRough, mstr = 1.0;
    vec3 alb;
    if (kind > 1.5) {
      vec4 H = vec4(0.0), Mm = vec4(0.0); vec3 c1 = vec3(1.0), c2 = vec3(1.0), C = vec3(0.0), U = vec3(1.0, 0.0, 0.0), V = vec3(0.0, 0.0, 1.0);
      for (int i = 0; i < 6; i++) if (float(i) == pid) { H = uPH[i]; Mm = uPM[i]; c1 = uPCol1[i]; c2 = uPCol2[i]; C = uPC[i]; U = uPU[i]; V = uPV[i]; }
      vec2 g = vec2(dot(p - C, U), dot(p - C, V)) / H.w;
      vec3 c = c1;
      if (Mm.x > 0.5 && Mm.x < 1.5) { vec2 f = floor(g); c = mod(f.x + f.y, 2.0) < 0.5 ? c1 : c2; }
      else if (Mm.x > 2.5) c = uPlaneImg > 0.5 ? texture2D(uImg, vec2(g.x, -g.y)).rgb : c1;
      else if (Mm.x > 1.5) { vec2 f = abs(fract(g) - 0.5); c = 0.5 - max(f.x, f.y) < 0.04 ? c2 : c1; }
      alb = pow(c, vec3(2.2)); finish = Mm.y; rough = Mm.z; mstr = Mm.w;
    } else {
      alb = pow(clamp(col, 0.0, 1.0), vec3(2.2)); finish = structFinish(mp);
#ifdef STRUCT_TEX
      if (finish < 3.5) alb = lookAlb(alb, p, n, gLoc, gLen, gHsh, gTop, bnc == 0 ? 1.0 : 0.0); // not glass or glow; wear on first hits
#endif
    }
    bool inside = dot(n, rd) > 0.0;
    vec3 nf = inside ? -n : n; // facing the incoming ray
    if (finish > 4.5 && kind < 1.5) { acc += thr * alb * uGlow; break; } // glow: an emitter (found by every path, so it lights the scene)
    if (finish > 3.5 && kind < 1.5) { // glass
      float eta = inside ? uMatIor : 1.0 / uMatIor;
      float cosi = -dot(rd, nf);
      float k = 1.0 - eta * eta * (1.0 - cosi * cosi);
      float F0 = (1.0 - uMatIor) / (1.0 + uMatIor); F0 *= F0;
      float F = F0 + (1.0 - F0) * pow(1.0 - cosi, 5.0);
      if (k < 0.0 || rnd() < F) { rd = glossDir(reflect(rd, nf), nf, rough * 0.3); ro = p + nf * uEps * 2.0; if (!diffuse) seeBulbs = 2.0; }
      else { rd = normalize(eta * rd + (eta * cosi - sqrt(k)) * nf); ro = p - nf * uEps * 2.0; if (!inside) thr *= mix(vec3(1.0), alb, uGlassTint); } // each piece entered filters by its colour
      spec = !diffuse;
      glassN += 1.0; if (glassN >= uGlassDepth) gSkipGlass = true; // budget used: the rest of the glass lets it straight through
      continue;
    }
    ro = p + nf * uEps * 2.0;
    float pSpec = finish > 2.5 ? mstr : (finish > 1.5 ? 1.0 : (finish > 0.5 ? uShine + (1.0 - uShine) * pow(1.0 - max(0.0, -dot(rd, nf)), 5.0) : 0.0));
    if (rnd() < pSpec) { // specular lobe
      vec3 r = reflect(rd, nf);
      float er = finish > 2.5 ? rough * 0.15 : rough; // the lobe's spread
      vec3 tint = finish > 1.5 && finish < 2.5 ? alb : (finish > 2.5 ? mix(vec3(0.92), alb, 0.25) : vec3(1.0));
      if (er < 0.05) seeBulbs = diffuse ? 0.0 : 2.0; // sharp: bulbs (hidden ones too) show in the reflection itself
      else {
        seeBulbs = 0.0;
        if (uLN > 0.5) { // blurry: the lights' highlight, sampled directly (normalised Phong lobe around the reflection)
          vec3 Ld; vec3 Li = sampleLight(ro, Ld);
          float ndl2 = dot(nf, Ld), cr = dot(r, Ld);
          if (ndl2 > 0.0 && cr > 0.0) { float e = clamp(2.0 / (er * er), 2.0, 4000.0); acc += thr * tint * Li * ndl2 * (e + 2.0) * 0.1591549 * pow(cr, e); }
        }
      }
      rd = glossDir(r, nf, er);
      thr *= tint;
      spec = !diffuse;
    } else { // diffuse with sun next-event estimation
      vec3 L = sunDir();
      float ndl = dot(nf, L);
      if (ndl > 0.0) acc += thr * alb * uSunCol * ndl * sunVis(ro, L); // glass tints, anything else blocks, fog thins
      if (uLN > 0.5) { // one placed light (see sampleLight)
        vec3 Ld; vec3 Li = sampleLight(ro, Ld);
        float ndl2 = dot(nf, Ld);
        if (ndl2 > 0.0) acc += thr * alb * Li * ndl2;
      }
      rd = cosHemi(nf);
      thr *= alb;
      spec = false; diffuse = true; seeBulbs = 0.0;
    }
    if (bnc >= 3) { float q = max(thr.r, max(thr.g, thr.b)); if (rnd() > q) break; thr /= max(q, 1e-3); }
    bnc++;
  }
  acc = min(acc, vec3(uClamp));
  if (acc.x != acc.x || acc.y != acc.y || acc.z != acc.z) acc = vec3(0.0);
  gl_FragColor = vec4(mix(prev.rgb, acc, 1.0 / (uN + 1.0)), 1.0);
}`;

const SHOW_FS = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uAcc; uniform float uExp;
void main(){
  vec3 c = texture2D(uAcc, vUv).rgb * uExp;
  c = pow(c / (1.0 + c * 0.12), vec3(1.0 / 2.2));
  gl_FragColor = vec4(c, 1.0);
}`;

const QUAD_VS = `attribute vec2 aP; varying vec2 vUv; void main(){ vUv=aP*0.5+0.5; gl_Position=vec4(aP,0.0,1.0); }`;

// planes of every convex shape (n·p ≤ d), packed into one table, and each shape's [start, end) in it
function polyPlanes(edge) {
  const planes = [], ranges = new Float32Array(PRIMS.length * 2);
  PRIMS.forEach((p, i) => {
    let P = [];
    if (p.id === 'tetra' || p.id === 'octa' || p.id === 'icosa') {
      const m = buildMesh(p.id, 8);
      for (let t = 0; t < m.idx.length; t += 3) {
        const a = m.idx[t], b = m.idx[t + 1], c = m.idx[t + 2];
        const A = [m.pos[a * 3], m.pos[a * 3 + 1], m.pos[a * 3 + 2]], B = [m.pos[b * 3], m.pos[b * 3 + 1], m.pos[b * 3 + 2]], C = [m.pos[c * 3], m.pos[c * 3 + 1], m.pos[c * 3 + 2]];
        let nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]);
        let ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]);
        let nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
        const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
        let d = nx * A[0] + ny * A[1] + nz * A[2];
        if (d < 0) { nx = -nx; ny = -ny; nz = -nz; d = -d; }
        if (!P.some(q => Math.abs(q[0] - nx) + Math.abs(q[1] - ny) + Math.abs(q[2] - nz) < 1e-4)) P.push([nx, ny, nz, d]);
      }
    } else if (p.id !== 'isocorner') P = convexPlanes(p.id, edge); // corner pieces reach the tracer as boxes (expandIsoCorners)
    ranges[i * 2] = planes.length; planes.push(...P); ranges[i * 2 + 1] = planes.length;
  });
  if (planes.length > 72) throw new Error('convex planes: ' + planes.length + ' > 72');
  const flat = new Float32Array(72 * 4); flat.set(planes.flat());
  return { planes: flat, ranges };
}

export class PathTracer {
  constructor(renderer) {
    this.r = renderer; const gl = this.gl = renderer.gl;
    this.ok = false; this.reason = '';
    const ft = gl.getExtension('OES_texture_float');
    if (!ft) { this.reason = 'This browser lacks float textures (OES_texture_float).'; return; }
    gl.getExtension('WEBGL_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float');
    const hf = gl.getExtension('OES_texture_half_float');
    // pick a renderable accumulation format
    this.accType = null;
    for (const type of [gl.FLOAT, hf && hf.HALF_FLOAT_OES]) {
      if (!type) continue;
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 4, 4, 0, gl.RGBA, type, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      const okk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(t);
      if (okk) { this.accType = type; break; }
    }
    if (!this.accType) { this.reason = 'This GPU cannot render to float textures.'; return; }
    try {
      this.pt = program(gl, QUAD_VS, PT_FS, ['aP']);
      this.show = program(gl, QUAD_VS, SHOW_FS, ['aP']);
    } catch (e) { this.reason = e.message; return; }
    this.poly = polyPlanes(); this.polyEdge = edgeOf();
    this.wireTex = null; this.wireR = -1;
    this.nodesTex = null; this.itemsTex = null; this.nNodes = 0; this.nItems = 0;
    this.view = null; this.job = null;
    this.frame = 0;
    this.ok = true;
  }

  dataTex(data, texels) {
    const gl = this.gl;
    const h = Math.max(1, Math.ceil(texels / TEXW));
    const buf = new Float32Array(TEXW * h * 4); buf.set(data.subarray(0, Math.min(data.length, buf.length)));
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, TEXW, h, 0, gl.RGBA, gl.FLOAT, buf);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { t, dim: [TEXW, h] };
  }

  setScene(d) {
    const gl = this.gl;
    if (this.nodesTex) { gl.deleteTexture(this.nodesTex.t); gl.deleteTexture(this.itemsTex.t); }
    const rows = Math.ceil(Math.max(d.nNodes * 2, d.nItems * 4) / TEXW);
    if (rows > this.r.maxTex) throw new Error('Scene too large for this GPU’s textures.');
    this.nodesTex = this.dataTex(d.nodes, Math.max(1, d.nNodes) * 2);
    this.itemsTex = this.dataTex(d.items, Math.max(1, d.nItems) * 4);
    this.nNodes = d.nNodes; this.nItems = d.nItems; this.roots = d.roots || [-1, -1, -1, -1];
    this.resetAll();
  }

  makeTarget(w, h) {
    const gl = this.gl;
    const mk = () => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, this.accType, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { t, f };
    };
    return { w, h, a: mk(), b: mk(), band: 0, bands: 1, counts: null, spp: 0 };
  }
  freeTarget(T) {
    if (!T) return; const gl = this.gl;
    for (const x of [T.a, T.b]) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); }
  }
  resetTarget(T, bands) {
    const gl = this.gl;
    T.bands = Math.max(1, bands | 0); T.band = 0; T.counts = new Float32Array(T.bands); T.spp = 0;
    for (const x of [T.a, T.b]) { gl.bindFramebuffer(gl.FRAMEBUFFER, x.f); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  ensureView(w, h, bands) {
    if (!this.view || this.view.w !== w || this.view.h !== h) { this.freeTarget(this.view); this.view = this.makeTarget(w, h); this.resetTarget(this.view, bands); }
    else if (this.view.bands !== bands) this.resetTarget(this.view, bands);
    return this.view;
  }
  resetAll() { if (this.view) this.resetTarget(this.view, this.view.bands); }

  // Render one band into target T.
  // the program for this render: the plain one, or (texture on, and "in the path tracer" ticked) the STRUCT_TEX one,
  // built the first time it's asked for. If that fails, texFail says why and the plain one carries on.
  wantsTex(o) { return !!(o.texPT && ((o.texOn && this.r.tex) || o.wearOn)); }
  progFor(o) {
    if (!this.wantsTex(o) || this.texFail) return this.pt;
    if (!this.ptTex) {
      try { this.ptTex = program(this.gl, QUAD_VS, PT_FS.replace('precision highp float;', 'precision highp float;\n#define STRUCT_TEX'), ['aP']); }
      catch (e) { this.texFail = e.message || 'could not build'; return this.pt; }
    }
    return this.ptTex;
  }
  step(T, cam, o, bounds, planes) {
    const gl = this.gl, P = this.progFor(o), u = P.u;
    const bandH = Math.ceil(T.h / T.bands), b = T.band;
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.b.f); gl.viewport(0, 0, T.w, T.h);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(P.p);
    this.r.bindQuad();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.a.t); gl.uniform1i(u.uPrev, 0);
    const has = this.nItems > 0 && this.nodesTex;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, has ? this.nodesTex.t : T.a.t); gl.uniform1i(u.uNodes, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, has ? this.itemsTex.t : T.a.t); gl.uniform1i(u.uItems, 2);
    { // the scene image (background, environment, plane texture)
      const img = this.r.img, ok = !!img;
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, ok ? img.t : T.a.t); gl.uniform1i(u.uImg, 3);
      gl.uniform1f(u.uImgBg, ok && o.imgBg ? 1 : 0); gl.uniform1f(u.uImgEnv, ok && o.imgEnv ? 1 : 0);
      gl.uniform1f(u.uEnvStr, o.envStr ?? 1); gl.uniform1f(u.uEnvRot, (o.envRot ?? 0) / 360);
      gl.uniform1f(u.uPlaneImg, ok ? 1 : 0);
      if (ok) { const ia = img.w / img.h, va = T.w / T.h; gl.uniform2f(u.uBgScale, ia > va ? va / ia : 1, ia > va ? 1 : ia / va); }
      gl.activeTexture(gl.TEXTURE0);
    }
    if (P === this.ptTex) { // the structure's texture (unit 5) and weathering
      const tx = this.r.tex, ton = !!(o.texOn && tx);
      gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, ton ? tx.t : T.a.t); gl.uniform1i(u.uTex, 5); gl.activeTexture(gl.TEXTURE0);
      gl.uniform1f(u.uTexOn, ton ? 1 : 0);
      lookUniforms(gl, u, o, bounds);
      gl.uniform1f(u.uTexScale, 1 / Math.max(1e-6, (+o.texScale || 0.25) * ((bounds && bounds.radius) || 1)));
      gl.uniform1f(u.uTexMix, Math.min(1, Math.max(0, o.texMix ?? 0.8)));
      gl.uniform1f(u.uTexMode, { tint: 0, image: 1, grime: 2 }[o.texMode] ?? 0);
      gl.uniform1f(u.uTexAvg, ton ? tx.avg : 0.2);
    }
    gl.uniform2fv(u.uNodeDim, has ? this.nodesTex.dim : [1, 1]); gl.uniform2fv(u.uItemDim, has ? this.itemsTex.dim : [1, 1]);
    gl.uniform1f(u.uHasScene, has ? 1 : 0);
    gl.uniform2f(u.uRes, T.w, T.h);
    gl.uniform4fv(u.uRoots, this.roots || [-1, -1, -1, -1]);
    gl.uniform1f(u.uMaxIt, this.roots && this.roots.some(r => r >= 0) ? 8192 : o.ptMaxIt || 4000);
    gl.uniform1f(u.uEps, bounds.radius * 2e-5);
    gl.uniform3fv(u.uEye, cam.eye); gl.uniform3fv(u.uFwd, cam.fwd); gl.uniform3fv(u.uRight, cam.right); gl.uniform3fv(u.uUp, cam.up);
    gl.uniform1f(u.uTanH, cam.tanH); gl.uniform1f(u.uAspect, cam.aspect); gl.uniform1f(u.uOrtho, cam.ortho ? 1 : 0); gl.uniform1f(u.uOH, cam.halfH || 1);
    gl.uniform1f(u.uAperture, (o.ptAperture || 0) * bounds.radius * 0.1);
    gl.uniform1f(u.uFocus, cam.focus);
    gl.uniform1f(u.uFrame, (this.frame++ % 100000) + Math.random());
    gl.uniform1f(u.uN, T.counts[b]);
    gl.uniform1f(u.uBandLo, b * bandH); gl.uniform1f(u.uBandHi, Math.min(T.h, (b + 1) * bandH));
    gl.uniform1f(u.uBounces, o.ptBounces || 4); gl.uniform1f(u.uGlassDepth, o.ptGlassDepth || 8); gl.uniform1f(u.uGlassTint, o.ptGlassTint ?? 1); gl.uniform1f(u.uClamp, o.ptClamp || 20);
    const L = dirFrom(o.az ?? 40, o.el ?? 50);
    gl.uniform3fv(u.uSun, L);
    const key = o.key ?? 1;
    gl.uniform3fv(u.uSunCol, [key * 1.0, key * 0.97, key * 0.92].map(x => x * (o.ptSun ?? 1)));
    const ang = Math.max(0.2, o.ptSoft ?? 3) * Math.PI / 180;
    const cosA = Math.cos(ang);
    gl.uniform1f(u.uSunCos, cosA);
    gl.uniform1f(u.uSunRad, Math.PI / (2 * Math.PI * (1 - cosA))); // E = π·key spread over the disc
    const amb = (o.amb ?? 0.5) * (o.ptSky ?? 1);
    // same radiance scale as the raster view's hemisphere light (colours × ambient)
    gl.uniform3fv(u.uSkyTop, hexToRgb(o.sky || '#cfd9ff').map(x => x * amb));
    gl.uniform3fv(u.uSkyBot, hexToRgb(o.ground || '#5d4c3d').map(x => x * amb));
    gl.uniform3fv(u.uBgTop, hexToRgb(o.bgTop || '#2b2f38')); gl.uniform3fv(u.uBgBot, hexToRgb(o.bgBot || '#0c0d11'));
    gl.uniform1f(u.uBgSky, o.ptBgSky ? 1 : 0);
    gl.uniform1f(u.uMatFinish, FINISH_ID[o.ptFinish || 'matte'] ?? 0); gl.uniform1f(u.uMatRough, o.ptRough ?? 0.3); gl.uniform1f(u.uMatIor, o.ptIor ?? 1.5); gl.uniform1f(u.uShine, Math.min(1, Math.max(0, o.ptShine ?? 0.04))); gl.uniform1f(u.uGlow, Math.max(0, o.glow ?? 3));
    const sm = o.shapeMat || {};
    gl.uniform1fv(u.uShapeMat, Array.from({ length: NS }, (_, i) => { const f = sm[i]; return f && f !== 'default' ? (FINISH_ID[f] ?? -1) : -1; }));
    { // wireframe bars: rebuilt when the bar thickness changes
      const r = wireOf(o.wire); gl.activeTexture(gl.TEXTURE4);   // its own unit: making it on unit 0 pushed out the picture so far (stripes in the first frame)
      if (this.wireR !== r) {
        if (this.wireTex) gl.deleteTexture(this.wireTex.t);
        const data = [], R = [];
        for (const id of WIRE_IDS) { const S = wireSegments(id, r); R.push(data.length / 8, data.length / 8 + S.length); for (const [a, b] of S) data.push(...a, 0, ...b, 0); }
        this.wireTex = this.dataTex(new Float32Array(data), data.length / 4); this.wireRanges = R; this.wireR = r;
      }
      gl.bindTexture(gl.TEXTURE_2D, this.wireTex.t); gl.uniform1i(u.uWire, 4); gl.activeTexture(gl.TEXTURE0);
      gl.uniform2fv(u.uWireDim, this.wireTex.dim); gl.uniform2fv(u.uWR, this.wireRanges); gl.uniform1f(u.uWireR, r);
    }
    { const e = edgeOf(o.edge); if (this.polyEdge !== e) { this.poly = polyPlanes(e); this.polyEdge = e; } }
    gl.uniform4fv(u.uPoly, this.poly.planes); gl.uniform2fv(u.uPR, this.poly.ranges); gl.uniform1f(u.uEdge, edgeOf(o.edge));
    { // volumetric fog: optical depth ptFog across the structure's radius, in a box ptFogExt radii out, cut at ptFogTop of its height
      const r = bounds.radius, e = r * (o.ptFogExt || 2.5), c = bounds.center, on = (o.ptFog || 0) > 0;
      gl.uniform1f(u.uFogD, on ? o.ptFog / r : 0); gl.uniform1f(u.uFogG, Math.max(-0.9, Math.min(0.95, o.ptFogG ?? 0.6)));
      gl.uniform3fv(u.uFogAlb, hexToRgb(o.ptFogCol || '#ffffff').map(x => Math.pow(x, 2.2)));
      const lo = c[1] - e, hi = lo + 2 * e * Math.max(0.02, Math.min(1, o.ptFogTop ?? 1));
      gl.uniform3fv(u.uFogMin, [c[0] - e, lo, c[2] - e]); gl.uniform3fv(u.uFogMax, [c[0] + e, hi, c[2] + e]);
    }
    { const Lw = lightsWorld(o.lights, bounds); gl.uniform1f(u.uLN, Lw.n); if (Lw.n) { gl.uniform3fv(u.uLP, Lw.P); gl.uniform3fv(u.uLC, Lw.C); gl.uniform3fv(u.uLR, Lw.R); } }
    const act = planes ? activePlanes(planes, bounds, cam.eye) : [];
    const PC = [], PN = [], PU = [], PV = [], C1 = [], C2 = [], PH = [], PM = [];
    for (let i = 0; i < 6; i++) {
      const g = act[i];
      if (!g) { PC.push(0, 0, 0); PN.push(0, 1, 0); PU.push(1, 0, 0); PV.push(0, 0, 1); C1.push(1, 1, 1); C2.push(1, 1, 1); PH.push(1, 1, 0, 1); PM.push(0, 0, 0, 0); continue; }
      const p = g.p;
      PC.push(...g.c); PN.push(...g.n); PU.push(...g.u); PV.push(...g.v); C1.push(...hexToRgb(p.color)); C2.push(...hexToRgb(p.color2));
      PH.push(g.hu, g.hv, 1, Math.max(1e-6, 2 * g.hu / Math.max(1, p.scale)));
      PM.push(PATTERN_ID[p.pattern] || 0, FINISH_ID[p.finish] || 0, p.rough ?? 0.2, p.mirror ?? 0.8);
    }
    gl.uniform3fv(u.uPC, PC); gl.uniform3fv(u.uPN, PN); gl.uniform3fv(u.uPU, PU); gl.uniform3fv(u.uPV, PV);
    gl.uniform3fv(u.uPCol1, C1); gl.uniform3fv(u.uPCol2, C2); gl.uniform4fv(u.uPH, PH); gl.uniform4fv(u.uPM, PM);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const s = T.a; T.a = T.b; T.b = s;
    T.counts[b]++;
    T.band = (b + 1) % T.bands;
    if (T.band === 0) T.spp++;
  }

  // Tone-map target T onto the current framebuffer (canvas or an RGBA8 target).
  present(T, exposure, w, h) {
    const gl = this.gl, S = this.show;
    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(S.p);
    this.r.bindQuad();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.a.t); gl.uniform1i(S.u.uAcc, 0);
    gl.uniform1f(S.u.uExp, exposure ?? 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // Read a finished target as RGBA8 pixels (row 0 = bottom).
  readPixels(T, exposure) {
    const gl = this.gl;
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, T.w, T.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    this.present(T, exposure, T.w, T.h);
    const px = new Uint8Array(T.w * T.h * 4);
    gl.readPixels(0, 0, T.w, T.h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(t);
    return px;
  }
}
