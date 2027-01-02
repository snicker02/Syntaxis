// Syntaxis — WebGL1 raster renderer: instanced primitives, solid mesh, scene planes with planar
// mirror reflections, screen-space ambient occlusion, flame-image path. MIT © 2026 Brad Stefanov (snicker02)

import { PRIMS, buildMesh, EDGE_PRIMS, getEdge, SOLID_SLOT, WIRE_IDS, getWire, hopKey, getShape } from './meshes.js';
import { m4Perspective, m4Ortho, m4LookAt, m4Mul, hexToRgb, affFromMap } from './math.js';
import { activePlanes, PATTERN_ID, PLANE_NAMES } from './planes.js';
import { lightsWorld } from './lights.js';

// The structure's look: image texture and weathering, shared by the preview and the opt-in path-tracer program.
// lookAlb(albedo, world point, normal, point in the part's own unit space, the part's world size along its three axes
// (0: not a part, e.g. the solid mesh), a per-part random vec3, the part's top in world y)
export const LOOK_GLSL = `
uniform sampler2D uTex; uniform float uTexOn, uTexScale, uTexMix, uTexMode, uTexAvg;
uniform float uWearOn, uWearEdge, uWearW, uStreak, uStreakLen, uPaint, uDirt; uniform vec3 uChipCol, uRustCol;
float lkH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float lkN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(lkH(i), lkH(i + vec3(1.0, 0.0, 0.0)), f.x), mix(lkH(i + vec3(0.0, 1.0, 0.0)), lkH(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(lkH(i + vec3(0.0, 0.0, 1.0)), lkH(i + vec3(1.0, 0.0, 1.0)), f.x), mix(lkH(i + vec3(0.0, 1.0, 1.0)), lkH(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }
float lkF(vec3 p){ return 0.62 * lkN(p) + 0.38 * lkN(p * 2.37 + 7.1); }
// full: 1 for what the eye sees directly; 0 skips the wear, streaks and dirt (the path tracer's later bounces)
vec3 lookAlb(vec3 alb, vec3 W, vec3 nrm, vec3 loc, vec3 len, vec3 hsh, float top, float full){
  bool part = uWearOn > 0.5 && len.x > 0.0;
  if (part) { // each part its own paint: a little lighter or darker, warmer or cooler
    alb *= 1.0 + (hsh.x - 0.5) * uPaint * 0.8;
    alb *= mix(vec3(1.0), vec3(1.0 + (hsh.y - 0.5) * 0.16, 1.0, 1.0 - (hsh.y - 0.5) * 0.16), uPaint);
  }
  if (uTexOn > 0.5) { // the image, projected from the three axes; with weathering each part takes its own spot of it
    vec3 bw = pow(abs(nrm), vec3(4.0)); bw /= (bw.x + bw.y + bw.z + 1e-6);
    vec3 q = W * uTexScale + (part ? hsh * 17.0 : vec3(0.0));
    vec3 t = texture2D(uTex, q.zy).rgb * bw.x + texture2D(uTex, q.xz).rgb * bw.y + texture2D(uTex, q.xy).rgb * bw.z;
    vec3 tl = pow(t, vec3(2.2));
    if (uTexMode < 0.5) alb *= mix(vec3(1.0), tl / uTexAvg, uTexMix);                    // tint
    else if (uTexMode < 1.5) alb = mix(alb, tl, uTexMix);                                // the image's colours
    else alb *= mix(1.0, dot(tl, vec3(0.2126, 0.7152, 0.0722)) / uTexAvg, uTexMix);      // grime
  }
  if (!part || full < 0.5) return alb;
  float w = uWearW;
  // edge wear: the distance to the nearest edge is the middle one of the three distances to the part's faces
  vec3 d = (0.5 - abs(loc)) * len;
  float mn = min(d.x, min(d.y, d.z)), mx = max(d.x, max(d.y, d.z)), e = d.x + d.y + d.z - mn - mx;
  float nz = lkF(W / w * 0.7);
  float chip = smoothstep(w, 0.0, e - (nz - 0.5) * w * 1.6) * uWearEdge;
  float rust = smoothstep(w * 3.5, w * 0.8, e - (nz - 0.5) * w * 2.5) * uWearEdge;
  alb = mix(alb, uRustCol, clamp(rust * 0.65, 0.0, 1.0));
  alb = mix(alb, uChipCol, clamp(chip, 0.0, 1.0));
  // rust streaks down the sides from each part's top, in thin random columns
  float side = 1.0 - smoothstep(0.45, 0.8, abs(nrm.y));
  vec2 hz = vec2(-nrm.z, nrm.x); hz /= max(1e-6, length(hz));
  float col = lkN(vec3(dot(W.xz, hz) / (w * 2.2), hsh.z * 31.0, 0.5));
  float st = smoothstep(0.55, 0.85, col) * exp(-max(0.0, top - W.y) / max(1e-5, uStreakLen)) * (0.6 + 0.4 * nz);
  alb = mix(alb, uRustCol * 0.55, clamp(st * side * uStreak, 0.0, 1.0));
  // dirt: soft dark blotches
  alb *= 1.0 - uDirt * 0.7 * smoothstep(0.42, 0.78, lkN(W / (w * 7.0) + hsh));
  return alb;
}`;

// Shading happens in the original (unreflected) space; uRefl moves the geometry into the mirror.
const SCENE_VS = `
attribute vec3 aPos; attribute vec3 aNrm;
attribute vec4 i0; attribute vec4 i1; attribute vec4 i2; attribute vec4 i3;
uniform mat4 uVP; uniform mat4 uRefl; uniform float uShapeGlass; // per-shape class from the table: 0 solid, 1 glass, 2 glow
varying vec3 vN; varying vec3 vC; varying vec3 vW; varying vec3 vWR; varying float vGlass; varying float vGlow;
varying vec3 vL; varying vec3 vLen; varying vec3 vH; varying float vTop; // for the look: part space, size, random, top
void main(){
  float m = floor(i3.w + 0.5);  // material code: 5 = glass, 6 = glow, 0 = default (per-shape table)
  vGlass = (m > 4.5 && m < 5.5) || (m < 0.5 && uShapeGlass > 0.5 && uShapeGlass < 1.5) ? 1.0 : 0.0;
  vGlow = (m > 5.5 && m < 6.5) || (m < 0.5 && uShapeGlass > 1.5) ? 1.0 : 0.0;
  vec3 a=i0.xyz, b=i1.xyz, c=i2.xyz;
  vec3 w = a*aPos.x + b*aPos.y + c*aPos.z + i3.xyz;
  vec3 bc=cross(b,c), ca=cross(c,a), ab=cross(a,b);
  float d = dot(a,bc);
  vN = (bc*aNrm.x + ca*aNrm.y + ab*aNrm.z) * (d<0.0 ? -1.0 : 1.0);
  vC = vec3(i0.w, i1.w, i2.w);
  vW = w;
  vL = aPos; vLen = vec3(length(a), length(b), length(c));
  vH = fract(sin(vec3(dot(i3.xyz, vec3(12.9898, 78.233, 37.719)), dot(i3.xyz, vec3(39.346, 11.135, 83.155)), dot(i3.xyz, vec3(73.156, 52.235, 9.151)))) * 43758.5453);
  vTop = i3.y + 0.5 * (abs(a.y) + abs(b.y) + abs(c.y));
  vWR = (uRefl*vec4(w,1.0)).xyz;
  gl_Position = uVP*vec4(vWR,1.0);
}`;

const SOLID_VS = `
attribute vec3 aPos; attribute vec3 aNrm; attribute vec3 aCol;
uniform mat4 uVP; uniform mat4 uRefl; uniform float uShapeGlass;
varying vec3 vN; varying vec3 vC; varying vec3 vW; varying vec3 vWR; varying float vGlass; varying float vGlow;
varying vec3 vL; varying vec3 vLen; varying vec3 vH; varying float vTop;
void main(){ vL=vec3(0.0); vLen=vec3(0.0); vH=vec3(0.0); vTop=0.0; vGlass=uShapeGlass > 0.5 && uShapeGlass < 1.5 ? 1.0 : 0.0; vGlow=uShapeGlass > 1.5 ? 1.0 : 0.0; vN=aNrm; vC=aCol; vW=aPos; vWR=(uRefl*vec4(aPos,1.0)).xyz; gl_Position=uVP*vec4(vWR,1.0); }`;

const SCENE_FS = `
precision highp float;
varying vec3 vN; varying vec3 vC; varying vec3 vW; varying vec3 vWR; varying float vGlass; varying float vGlow;
varying vec3 vL; varying vec3 vLen; varying vec3 vH; varying float vTop;
uniform vec3 uEye, uL, uL2, uSky, uGround, uFogCol;
uniform float uAmb, uKey, uFill, uSpec, uShin, uFog, uFogStart, uFogScale, uPass, uGlowLift;
uniform float uClipOn; uniform vec3 uClipN, uClipC, uClipU, uClipV, uEyeC; uniform vec2 uClipH;
uniform float uLN; uniform vec3 uLP[4], uLC[4], uLR[4]; // placed lights: position, colour·power, (reach, size, bulb)
${LOOK_GLSL}
void main(){
  // pass 0 draws opaque parts, pass 1 draws glass translucently on top
  if (uPass < 0.5 ? vGlass > 0.5 : vGlass < 0.5) discard;
  if (uClipOn > 0.5) {
    // reflected geometry: only behind the mirror, and only where seen through its rectangle
    if (dot(vWR - uClipC, uClipN) > 0.0) discard;
    vec3 d = vWR - uEyeC;
    float dn = dot(uClipN, d);
    if (abs(dn) < 1e-9) discard;
    vec3 q = uEyeC + d * (dot(uClipN, uClipC - uEyeC) / dn) - uClipC;
    if (abs(dot(q, uClipU)) > uClipH.x || abs(dot(q, uClipV)) > uClipH.y) discard;
  }
  vec3 V = normalize(uEye - vW);
  float ln = length(vN);
  vec3 n = ln > 1e-20 ? vN/ln : V;
  if (dot(n,V) < 0.0) n = -n;
  vec3 alb = pow(clamp(vC,0.0,1.0), vec3(2.2));
  if ((uTexOn > 0.5 || uWearOn > 0.5) && vGlow < 0.5 && vGlass < 0.5) alb = lookAlb(alb, vW, n, vL, vLen, vH, vTop, 1.0);
  float ndl = max(dot(n,uL),0.0);
  vec3 H = normalize(uL+V);
  float sp = ndl > 0.0 ? pow(max(dot(n,H),0.0), uShin) * uSpec : 0.0;
  vec3 hemi = mix(uGround, uSky, n.y*0.5+0.5);
  vec3 col = alb*(hemi*uAmb + uKey*ndl*vec3(1.0,0.97,0.92) + uFill*max(dot(n,uL2),0.0)*vec3(0.85,0.9,1.0)) + vec3(sp);
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uLN) break;
    vec3 d = uLP[i] - vW; float dd = dot(d, d) + 1e-12; vec3 l = d * inversesqrt(dd);
    float nd = max(dot(n, l), 0.0), rr = uLR[i].x * uLR[i].x, att = rr / (rr + dd);
    float s2 = nd > 0.0 ? pow(max(dot(n, normalize(l + V)), 0.0), uShin) * uSpec : 0.0;
    col += (alb * nd + s2) * uLC[i] * att;
  }
  col = pow(col/(1.0+col*0.12), vec3(1.0/2.2));
  if (uFog > 0.0) {
    float z = length(uEyeC - vWR);
    float f = 1.0 - exp(-uFog*max(0.0, z-uFogStart)/uFogScale);
    col = mix(col, uFogCol, f);
  }
  if (uPass > 0.5) { // glass: tinted, more opaque and brighter at grazing angles
    float fr = pow(1.0 - abs(dot(n, V)), 3.0);
    gl_FragColor = vec4(mix(col, vec3(1.0), fr * 0.6), 0.22 + 0.55 * fr + sp * 0.3);
    return;
  }
  if (vGlow > 0.5) { // glow: unlit, its own colour at full strength; alpha 0.5 marks it for the bloom (COMP_FS)
    vec3 g = clamp(vC, 0.0, 1.0);
    gl_FragColor = vec4(mix(g, vec3(1.0), 0.15 * uGlowLift), 0.5);
    return;
  }
  gl_FragColor = vec4(col,1.0);
}`;

const PLANE_VS = `
attribute vec2 aP;
uniform mat4 uVP; uniform vec3 uC, uU, uV; uniform vec2 uH;
varying vec3 vW; varying vec2 vUV;
void main(){ vUV = aP*uH; vW = uC + uU*vUV.x + uV*vUV.y; gl_Position = uVP*vec4(vW,1.0); }`;

const PLANE_FS = `
precision highp float;
varying vec3 vW; varying vec2 vUV;
uniform vec3 uN, uEye, uL, uSky, uGround, uCol1, uCol2, uBgTop, uBgBot, uFogCol;
uniform float uPat, uCell, uAmb, uKey, uRefl, uSpec, uMode, uFog, uFogStart, uFogScale;
uniform float uLN; uniform vec3 uLP[4], uLC[4], uLR[4];
uniform sampler2D uImg; uniform float uImgOn; // the scene image, tiled when the pattern is 'image'
void main(){
  vec3 V = normalize(uEye - vW);
  if (uMode < 0.5) { // environment fill behind reflections
    vec3 R = reflect(-V, uN);
    gl_FragColor = vec4(mix(uBgBot, uBgTop, clamp(R.y*0.5+0.5, 0.0, 1.0)), 1.0);
    return;
  }
  vec2 g = vUV / uCell;
  vec3 c = uCol1;
  if (uPat > 0.5 && uPat < 1.5) { vec2 f = floor(g); c = mod(f.x + f.y, 2.0) < 0.5 ? uCol1 : uCol2; }
  else if (uPat > 2.5) c = uImgOn > 0.5 ? texture2D(uImg, vec2(g.x, -g.y)).rgb : uCol1;
  else if (uPat > 1.5) { vec2 f = abs(fract(g) - 0.5); float e = 0.5 - max(f.x, f.y); c = e < 0.04 ? uCol2 : uCol1; }
  vec3 alb = pow(c, vec3(2.2));
  float ndl = max(dot(uN, uL), 0.0);
  vec3 hemi = mix(uGround, uSky, uN.y*0.5+0.5);
  vec3 H = normalize(uL + V);
  float sp = ndl > 0.0 ? pow(max(dot(uN, H), 0.0), 60.0) * uSpec : 0.0;
  vec3 col = alb*(hemi*uAmb + uKey*ndl*vec3(1.0,0.97,0.92)) + vec3(sp);
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uLN) break;
    vec3 d = uLP[i] - vW; float dd = dot(d, d) + 1e-12; vec3 l = d * inversesqrt(dd);
    float nd = max(dot(uN, l), 0.0), rr = uLR[i].x * uLR[i].x, att = rr / (rr + dd);
    float s2 = nd > 0.0 ? pow(max(dot(uN, normalize(l + V)), 0.0), 60.0) * uSpec : 0.0;
    col += (alb * nd + s2) * uLC[i] * att;
  }
  col = pow(col/(1.0+col*0.12), vec3(1.0/2.2));
  if (uFog > 0.0) {
    float f = 1.0 - exp(-uFog*max(0.0, length(uEye - vW)-uFogStart)/uFogScale);
    col = mix(col, uFogCol, f);
  }
  gl_FragColor = vec4(col * (1.0 - uRefl), 1.0); // blended over the reflection (dst × reflectivity)
}`;

const QUAD_VS = `attribute vec2 aP; varying vec2 vUv; void main(){ vUv=aP*0.5+0.5; gl_Position=vec4(aP,0.0,1.0); }`;

const AO_FS = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uDepth; uniform vec2 uTexel;
uniform float uNear, uFar, uTanH, uAspect, uRadius, uOrtho, uOH;
uniform vec3 uK[16];
float lin(float d){ if (uOrtho > 0.5) return uNear + d * (uFar - uNear); float z=d*2.0-1.0; return 2.0*uNear*uFar/(uFar+uNear - z*(uFar-uNear)); }
vec3 vpos(vec2 uv){ float z=lin(texture2D(uDepth,uv).r); return vec3((uv*2.0-1.0)*vec2(uTanH*uAspect,uTanH)*(uOrtho > 0.5 ? uOH / uTanH : z), -z); }
void main(){
  float d = texture2D(uDepth,vUv).r;
  if (d >= 1.0) { gl_FragColor = vec4(1.0); return; }
  vec3 P = vpos(vUv);
  vec3 px=vpos(vUv+vec2(uTexel.x,0.0)), nx=vpos(vUv-vec2(uTexel.x,0.0));
  vec3 py=vpos(vUv+vec2(0.0,uTexel.y)), ny=vpos(vUv-vec2(0.0,uTexel.y));
  vec3 dx = abs(px.z-P.z) < abs(nx.z-P.z) ? px-P : P-nx;
  vec3 dy = abs(py.z-P.z) < abs(ny.z-P.z) ? py-P : P-ny;
  vec3 N = normalize(cross(dx,dy));
  if (dot(N,-P) < 0.0) N = -N;
  vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
  float ang = (cell.x + cell.y*4.0) * 0.392699 + 0.2;
  vec3 rv = vec3(cos(ang), sin(ang), 0.37);
  vec3 T = normalize(rv - N*dot(rv,N)); vec3 B = cross(N,T);
  float occ = 0.0;
  for (int i=0;i<16;i++){
    vec3 k = uK[i];
    vec3 S = P + (T*k.x + B*k.y + N*k.z)*uRadius;
    if (S.z > -uNear) continue;
    vec2 suv = (S.xy/(uOrtho > 0.5 ? uOH / uTanH : -S.z))/vec2(uTanH*uAspect,uTanH)*0.5+0.5;
    if (suv.x<0.0||suv.y<0.0||suv.x>1.0||suv.y>1.0) continue;
    float sz = lin(texture2D(uDepth,suv).r);
    float range = smoothstep(0.0,1.0, uRadius/max(1e-6,abs(-P.z - sz)));
    occ += (sz <= -S.z - uRadius*0.025 ? 1.0 : 0.0) * range;
  }
  float ao = 1.0 - occ/16.0;
  gl_FragColor = vec4(ao, ao, ao, 1.0);
}`;

const COMP_FS = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uCol, uAO, uDepth;
uniform vec2 uTexel;
uniform float uUseAO, uAoStr, uNear, uFar, uFog, uFogStart, uFogScale, uBloom, uBloomR, uOrtho;
uniform vec3 uBgTop, uBgBot;
uniform sampler2D uImg; uniform float uBgImg; uniform vec2 uBgScale; // the scene image as background ('cover' fit)
float lin(float d){ if (uOrtho > 0.5) return uNear + d * (uFar - uNear); float z=d*2.0-1.0; return 2.0*uNear*uFar/(uFar+uNear - z*(uFar-uNear)); }
// colour target alpha: 1 solid, 0.5 glow (with depth), else glass coverage over nothing (no depth)
float isGlow(vec2 uv){ float a = texture2D(uCol, uv).a; return (a > 0.25 && a < 0.75 && texture2D(uDepth, uv).r < 1.0) ? 1.0 : 0.0; }
void main(){
  vec3 bg = uBgImg > 0.5 ? texture2D(uImg, (vUv - 0.5) * uBgScale + 0.5).rgb : mix(uBgBot, uBgTop, vUv.y);
  vec3 bloom = vec3(0.0);
  if (uBloom > 0.0) { // glow parts spill light around them: a golden-angle spiral of taps
    for (int i = 0; i < 24; i++) {
      float a = float(i) * 2.399963, t = (float(i) + 0.5) / 24.0, rr = sqrt(t) * uBloomR;
      vec2 uv = vUv + vec2(cos(a), sin(a)) * rr * uTexel;
      bloom += texture2D(uCol, uv).rgb * isGlow(uv) * (1.0 - t);
    }
    bloom *= uBloom / 6.0;
  }
  float d = texture2D(uDepth, vUv).r;
  if (d >= 1.0) { // no depth: background, under any glass drawn here (colour premultiplied by its coverage)
    vec4 g = texture2D(uCol, vUv);
    gl_FragColor = vec4(g.rgb + bg * (1.0 - g.a) + bloom, 1.0); return;
  }
  vec3 c = texture2D(uCol, vUv).rgb;
  float glow = isGlow(vUv);
  float zc = lin(d);
  if (uUseAO > 0.5 && glow < 0.5) {
    float s = 0.0, w = 0.0;
    for (int i=-2;i<2;i++) for (int j=-2;j<2;j++){
      vec2 o = (vec2(float(i),float(j))+0.5)*uTexel;
      float zz = lin(texture2D(uDepth, vUv+o).r);
      float wt = exp(-abs(zz-zc)/(zc*0.02+1e-6));
      s += texture2D(uAO, vUv+o).r*wt; w += wt;
    }
    float ao = s/max(w,1e-6);
    c *= mix(1.0, ao, uAoStr);
  }
  if (uFog > 0.0) {
    float f = 1.0 - exp(-uFog*max(0.0, zc-uFogStart)/uFogScale);
    c = mix(c, bg, f);
  }
  gl_FragColor = vec4(c + bloom, 1.0);
}`;

const IMG_FS = `precision mediump float; varying vec2 vUv; uniform sampler2D uImg; void main(){ gl_FragColor = vec4(texture2D(uImg, vec2(vUv.x, 1.0-vUv.y)).rgb, 1.0); }`;

const LINE_VS = `attribute vec3 aPos; attribute vec3 aCol; uniform mat4 uVP; varying vec3 vC; void main(){ vC=aCol; gl_Position=uVP*vec4(aPos,1.0); }`;
const LINE_FS = `precision mediump float; varying vec3 vC; void main(){ gl_FragColor=vec4(vC,1.0); }`;

export const SHADERS = { SCENE_VS, SOLID_VS, SCENE_FS, PLANE_VS, PLANE_FS, QUAD_VS, AO_FS, COMP_FS, IMG_FS, LINE_VS, LINE_FS };

export function compile(gl, type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(s));
  return s;
}
export function program(gl, vs, fs, attribs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Link: ' + gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); const name = info.name.replace(/\[0\]$/, ''); u[name] = gl.getUniformLocation(p, info.name); }
  return { p, u };
}

// weathering uniforms (both renderers): sizes relative to the structure's radius
export function lookUniforms(gl, u, o, bounds) {
  if (u.uWearOn === undefined) return;
  const r = (bounds && bounds.radius) || 1, cl = x => Math.min(1, Math.max(0, +x || 0));
  gl.uniform1f(u.uWearOn, o.wearOn ? 1 : 0);
  gl.uniform1f(u.uWearEdge, cl(o.wearEdge ?? 0.6)); gl.uniform1f(u.uWearW, Math.max(1e-6, (+o.wearW || 0.5) * r * 0.012));
  gl.uniform1f(u.uStreak, cl(o.wearStreak ?? 0.5)); gl.uniform1f(u.uStreakLen, Math.max(1e-6, (+o.wearStreakLen || 0.5) * r * 0.15));
  gl.uniform1f(u.uPaint, cl(o.wearPaint ?? 0.5)); gl.uniform1f(u.uDirt, cl(o.wearDirt ?? 0.3));
  const lin = h => hexToRgb(h).map(x => Math.pow(x, 2.2));
  gl.uniform3fv(u.uChipCol, lin(o.wearChip || '#c9c4bb')); gl.uniform3fv(u.uRustCol, lin(o.wearRust || '#7a3b1c'));
}
const IDENT4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
// Reflection across the plane through c with unit normal n (column-major 4x4).
function reflectM4(n, c) {
  const d = n[0] * c[0] + n[1] * c[1] + n[2] * c[2];
  const m = new Float32Array(16);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) m[j * 4 + i] = (i === j ? 1 : 0) - 2 * n[i] * n[j];
  for (let i = 0; i < 3; i++) m[12 + i] = 2 * d * n[i];
  m[15] = 1;
  return m;
}
const refl3 = (v, n, c) => { // reflect a point
  const d = (v[0] - c[0]) * n[0] + (v[1] - c[1]) * n[1] + (v[2] - c[2]) * n[2];
  return [v[0] - 2 * d * n[0], v[1] - 2 * d * n[1], v[2] - 2 * d * n[2]];
};

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: false, premultipliedAlpha: false });
    if (!gl) throw new Error('WebGL is not available in this browser.');
    this.gl = gl;
    this.inst = gl.getExtension('ANGLE_instanced_arrays');
    if (!this.inst) throw new Error('This browser lacks ANGLE_instanced_arrays (WebGL instancing).');
    this.depthExt = gl.getExtension('WEBGL_depth_texture');
    this.uintExt = gl.getExtension('OES_element_index_uint');
    this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.maxVP = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    this.scene = program(gl, SCENE_VS, SCENE_FS, ['aPos', 'aNrm', 'i0', 'i1', 'i2', 'i3']);
    this.solidP = program(gl, SOLID_VS, SCENE_FS, ['aPos', 'aNrm', 'aCol']);
    this.planeP = program(gl, PLANE_VS, PLANE_FS, ['aP']);
    this.ao = program(gl, QUAD_VS, AO_FS, ['aP']);
    this.comp = program(gl, QUAD_VS, COMP_FS, ['aP']);
    this.img = program(gl, QUAD_VS, IMG_FS, ['aP']);
    this.line = program(gl, LINE_VS, LINE_FS, ['aPos', 'aCol']);
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.imgTex = null; this.imgW = 0; this.imgH = 0;
    this.meshes = {}; this.detail = 16;
    this.groups = PRIMS.map(() => ({ buf: gl.createBuffer(), n: 0 }));
    this.solid = null;
    this.lineBuf = gl.createBuffer(); this.lineN = 0;
    this.fb = null; this.fbW = 0; this.fbH = 0;
    const K = []; let s = 12345;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 16; i++) {
      let x, y, z, l;
      do { x = r() * 2 - 1; y = r() * 2 - 1; z = r(); l = Math.hypot(x, y, z); } while (l > 1 || l < 0.1);
      const sc = 0.15 + 0.85 * ((i + 1) / 16) ** 2;
      K.push(x / l * sc, y / l * sc, Math.max(0.15, z / l) * sc);
    }
    this.kernel = new Float32Array(K);
    this.bounds = { center: [0, 0, 0], radius: 1, min: [-1, -1, -1], max: [1, 1, 1] };
    this.cam = { yaw: 0.7, pitch: 0.45, dist: 4, target: [0, 0, 0], fov: 40 };
    this.planes = null;
  }

  mesh(id) {
    const own = getShape(id);
    if (own) { // a shape of your own: one buffer at a time
      const k = 'own:' + id, had = this.meshes[k]; if (had && had.key === own.key) return had;
      if (had) { this.gl.deleteBuffer(had.vb); this.gl.deleteBuffer(had.ib); }
      return (this.meshes[k] = Object.assign(this.upload(buildMesh(id)), { key: own.key }));
    }
    const key = id + ':' + this.detail + (EDGE_PRIMS.has(id) ? ':' + getEdge() : '') + (id === 'frame' || WIRE_IDS.includes(id) ? ':w' + getWire() : '') + (id === 'hopper' ? ':h' + hopKey() : '');
    if (this.meshes[key]) return this.meshes[key];
    return (this.meshes[key] = this.upload(buildMesh(id, this.detail)));
  }
  upload(m) {
    const gl = this.gl;
    const inter = new Float32Array(m.verts * 6);
    for (let i = 0; i < m.verts; i++) inter.set([m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2], m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2]], i * 6);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, inter, gl.STATIC_DRAW);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
    return { vb, ib, n: m.idx.length, tris: m.tris, data: m };
  }

  setDetail(d) { this.detail = d; }
  setPlanes(planes) { this.planes = planes; }

  setInstances(groups, bounds) {
    const gl = this.gl;
    groups.forEach((g, i) => {
      const G = this.groups[i];
      gl.bindBuffer(gl.ARRAY_BUFFER, G.buf);
      gl.bufferData(gl.ARRAY_BUFFER, g.length ? g : new Float32Array(16), gl.STATIC_DRAW);
      G.n = g.length / 16;
    });
    if (bounds) this.bounds = bounds;
  }

  // greebles on the scene planes: { name: groups } — drawn only while their plane shows (walls hide from behind)
  setPlaneDetail(map) {
    const gl = this.gl;
    for (const k in (this.planeDet || {})) for (const G of this.planeDet[k]) gl.deleteBuffer(G.buf);
    this.planeDet = {};
    for (const k in (map || {})) {
      this.planeDet[k] = map[k].map(g => {
        const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, g.length ? g : new Float32Array(16), gl.STATIC_DRAW);
        return { buf, n: g.length / 16 };
      });
    }
  }
  activePlaneDetail(eye) {
    if (!this.planeDet || !this.planes) return [];
    return activePlanes(this.planes, this.bounds, eye).map(p => this.planeDet[p.name]).filter(Boolean);
  }

  setSolid(m) {
    const gl = this.gl;
    if (this.solid) { gl.deleteBuffer(this.solid.vb); if (this.solid.ib) gl.deleteBuffer(this.solid.ib); this.solid = null; }
    if (!m || !m.tris) return;
    const nv = m.pos.length / 3;
    const pack = (n, src) => { const a = new Float32Array(n * 9); for (let i = 0; i < n; i++) a.set(src(i), i * 9); return a; };
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    let ib = null, count = m.idx.length, indexed = true;
    if (this.uintExt || nv < 65536) {
      gl.bufferData(gl.ARRAY_BUFFER, pack(nv, i => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2], m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2], m.col[i * 3], m.col[i * 3 + 1], m.col[i * 3 + 2]]), gl.STATIC_DRAW);
      ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.uintExt ? m.idx : new Uint16Array(m.idx), gl.STATIC_DRAW);
    } else {
      indexed = false;
      gl.bufferData(gl.ARRAY_BUFFER, pack(count, k => { const i = m.idx[k]; return [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2], m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2], m.col[i * 3], m.col[i * 3 + 1], m.col[i * 3 + 2]]; }), gl.STATIC_DRAW);
    }
    this.solid = { vb, ib, count, indexed, tris: m.idx.length / 3, uint: !!this.uintExt };
  }

  triangleCount(viewSolid) {
    if (viewSolid && this.solid) return this.solid.tris;
    let t = 0; this.groups.forEach((g, i) => { if (g.n) t += g.n * this.mesh(PRIMS[i].id).tris; });
    for (const k in (this.planeDet || {})) this.planeDet[k].forEach((g, i) => { if (g.n) t += g.n * this.mesh(PRIMS[i].id).tris; });
    return t;
  }

  // how much a tall, narrow view (width / height below 1) cuts from what fits in the height
  narrow(a) { const t = this.cam.fov * Math.PI / 360; return a < 1 ? Math.sin(Math.atan(Math.tan(t) * a)) / Math.sin(t) : 1; }
  fit(a = this.canvas.width / this.canvas.height) {
    const b = this.bounds, f = b.frame && this.cam.ortho ? b.frame : b; // frame: an isometric sculpture's outline on screen
    this.cam.target = f.center.slice();
    this.cam.dist = f.radius / Math.sin(this.cam.fov * Math.PI / 360) * 1.08 / this.narrow(a);
  }

  setMapOverlay(maps, selected, place) {
    const P = [];
    const corners = [];
    for (let i = 0; i < 8; i++) corners.push([(i & 1) - .5, ((i >> 1) & 1) - .5, ((i >> 2) & 1) - .5]);
    const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const add = (M, col) => {
      const w = corners.map(c => [M[0] * c[0] + M[3] * c[1] + M[6] * c[2] + M[9], M[1] * c[0] + M[4] * c[1] + M[7] * c[2] + M[10], M[2] * c[0] + M[5] * c[1] + M[8] * c[2] + M[11]]);
      for (const [a, b] of E) P.push(...w[a], ...col, ...w[b], ...col);
      const o = [M[9], M[10], M[11]], x = [M[9] + M[0] * .5, M[10] + M[1] * .5, M[11] + M[2] * .5];
      P.push(...o, ...col, ...x, ...col);
    };
    const sphere = (c, R, col) => {
      const n = 48;
      for (let ax = 0; ax < 3; ax++) for (let i = 0; i < n; i++) {
        const a0 = 2 * Math.PI * i / n, a1 = 2 * Math.PI * (i + 1) / n;
        const pt = a => { const u = Math.cos(a) * R, v = Math.sin(a) * R; return ax === 0 ? [c[0], c[1] + u, c[2] + v] : ax === 1 ? [c[0] + u, c[1], c[2] + v] : [c[0] + u, c[1] + v, c[2]]; };
        P.push(...pt(a0), ...col, ...pt(a1), ...col);
      }
    };
    add([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], [.55, .55, .6]);
    const tmp = new Float64Array(12);
    (maps || []).forEach((m, i) => {
      if (!m.on) return;
      const c = hexToRgb(m.color || '#ffffff');
      const sel = i === selected, k = sel ? 1 : 0.45, e = sel ? .15 : 0;
      const col = [c[0] * k + e, c[1] * k + e, c[2] * k + e];
      if (m.kind === 'invert') sphere([m.tx, m.ty, m.tz], Math.max(1e-6, +m.ir || 1), col);
      else add(affFromMap(m, tmp), col);
    });
    if (place) for (let i = 0; i < P.length; i += 6) { // the overlay follows the structure's placement
      const x = P[i], y = P[i + 1], z = P[i + 2], A = place;
      P[i] = A[0] * x + A[3] * y + A[6] * z + A[9]; P[i + 1] = A[1] * x + A[4] * y + A[7] * z + A[10]; P[i + 2] = A[2] * x + A[5] * y + A[8] * z + A[11];
    }
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(P), gl.DYNAMIC_DRAW);
    this.lineN = P.length / 6;
  }

  ensureFB(w, h) {
    const gl = this.gl;
    if (this.fb && this.fbW === w && this.fbH === h) return;
    const tex = (fmt, type, filter) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, fmt, type, null); return t;
    };
    if (this.fb) {
      gl.deleteFramebuffer(this.fb.scene); gl.deleteFramebuffer(this.fb.aoF);
      gl.deleteTexture(this.fb.col); gl.deleteTexture(this.fb.depth); gl.deleteTexture(this.fb.aoT);
    }
    const col = tex(gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
    const depth = tex(gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST);
    const scene = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, scene);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, col, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    const aoT = tex(gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST);
    const aoF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, aoF);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, aoT, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.fb = { scene, col, depth, aoF, aoT, ok }; this.fbW = w; this.fbH = h;
  }

  // Scene radius for clipping includes enabled planes.
  sceneRadius() {
    let R = this.bounds.radius;
    if (this.planes) for (const [k] of PLANE_NAMES) { const p = this.planes[k]; if (p && p.on) R = Math.max(R, this.bounds.radius * (p.size * 1.5 + p.gap + 1)); }
    return R;
  }

  camera(aspect) {
    const c = this.cam, b = this.bounds, SR = this.sceneRadius();
    // orthographic: the same framing (half height = dist · tan(fov/2)) seen from far back along the view line
    const ortho = !!c.ortho, back = ortho ? Math.max(SR, b.radius * 1.5) * 2 + c.dist : 0, D = c.dist + back;
    const cp = Math.cos(c.pitch), eye = [c.target[0] + D * cp * Math.sin(c.yaw), c.target[1] + D * Math.sin(c.pitch), c.target[2] + D * cp * Math.cos(c.yaw)];
    const dc = Math.hypot(eye[0] - b.center[0], eye[1] - b.center[1], eye[2] - b.center[2]);
    const far = dc + Math.max(b.radius * 1.5, SR) + 1e-3;
    const near = Math.max(far * 2e-5, Math.min(dc - b.radius * 1.5, dc - SR), b.radius * 0.002);
    const fovy = c.fov * Math.PI / 180;
    const halfH = c.dist * Math.tan(fovy / 2);
    const P = ortho ? m4Ortho(halfH * aspect, halfH, near, far) : m4Perspective(fovy, aspect, near, far), V = m4LookAt(eye, c.target, [0, 1, 0]);
    // camera basis for the path tracer
    const fwd = [c.target[0] - eye[0], c.target[1] - eye[1], c.target[2] - eye[2]]; const fl = Math.hypot(...fwd) || 1;
    const F = fwd.map(x => x / fl), Rr = [F[2], 0, -F[0]]; const rl = Math.hypot(...Rr) || 1; const Rt = Rr.map(x => -x / rl);
    const U = [Rt[1] * F[2] - Rt[2] * F[1], Rt[2] * F[0] - Rt[0] * F[2], Rt[0] * F[1] - Rt[1] * F[0]];
    return { eye, near, far, VP: m4Mul(P, V), tanH: Math.tan(fovy / 2), dc, radius: b.radius, fwd: F, right: Rt, up: U, aspect, ortho, halfH, back };
  }

  render(o) {
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height;
    if (!W || !H) return;
    const ss = Math.max(0.5, +o.ss || 1);
    let fw = Math.round(W * ss), fh = Math.round(H * ss);
    const lim = Math.min(this.maxTex, this.maxVP[0], this.maxVP[1]);
    if (fw > lim || fh > lim) { const k = lim / Math.max(fw, fh); fw = Math.floor(fw * k); fh = Math.floor(fh * k); }
    const cam = this.camera(W / H);
    const L = dirFrom(o.az ?? 40, o.el ?? 50), L2 = dirFrom((o.az ?? 40) + 180, 20);
    const bgTop = hexToRgb(o.bgTop || '#2a2d35'), bgBot = hexToRgb(o.bgBot || '#0d0e12');
    const fogStart = Math.max(0, cam.dc - this.bounds.radius), fogScale = this.bounds.radius * 2;
    const ctx = { o, cam, L, L2, bgTop, bgBot, fogStart, fogScale, lightsW: lightsWorld(o.lights, this.bounds) };

    if (!this.depthExt) return this.renderDirect(ctx, W, H);
    this.ensureFB(fw, fh);
    if (!this.fb.ok) return this.renderDirect(ctx, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb.scene); gl.viewport(0, 0, fw, fh);
    // alpha 0 = nothing drawn; glass adds coverage there without writing depth (see COMP_FS)
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    ctx.fogCol = [0, 0, 0]; ctx.fog = 0; ctx.compFog = true;
    this.drawWorld(ctx);

    const useAO = !!o.ao && (o.aoStr ?? 0) > 0;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    this.bindQuad();
    if (useAO) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb.aoF); gl.viewport(0, 0, fw, fh);
      const A = this.ao; gl.useProgram(A.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.fb.depth); gl.uniform1i(A.u.uDepth, 0);
      gl.uniform2f(A.u.uTexel, 1 / fw, 1 / fh);
      gl.uniform1f(A.u.uNear, cam.near); gl.uniform1f(A.u.uFar, cam.far); gl.uniform1f(A.u.uOrtho, cam.ortho ? 1 : 0); gl.uniform1f(A.u.uOH, cam.halfH);
      gl.uniform1f(A.u.uTanH, cam.tanH); gl.uniform1f(A.u.uAspect, W / H);
      gl.uniform1f(A.u.uRadius, this.bounds.radius * (o.aoRad ?? 0.06));
      gl.uniform3fv(A.u.uK, this.kernel);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    const C = this.comp; gl.useProgram(C.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.fb.col); gl.uniform1i(C.u.uCol, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.fb.aoT); gl.uniform1i(C.u.uAO, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.fb.depth); gl.uniform1i(C.u.uDepth, 2);
    gl.uniform2f(C.u.uTexel, 1 / fw, 1 / fh);
    gl.uniform1f(C.u.uUseAO, useAO ? 1 : 0); gl.uniform1f(C.u.uAoStr, o.aoStr ?? 0.8);
    gl.uniform1f(C.u.uNear, cam.near); gl.uniform1f(C.u.uFar, cam.far); gl.uniform1f(C.u.uOrtho, cam.ortho ? 1 : 0);
    gl.uniform1f(C.u.uFog, o.fog || 0); gl.uniform1f(C.u.uFogStart, fogStart); gl.uniform1f(C.u.uFogScale, fogScale);
    gl.uniform3fv(C.u.uBgTop, bgTop); gl.uniform3fv(C.u.uBgBot, bgBot);
    this.bindImage(C, 3, !!o.imgBg);
    if (o.imgBg && this.img) { const ia = this.img.w / this.img.h, va = fw / fh; gl.uniform2f(C.u.uBgScale, ia > va ? va / ia : 1, ia > va ? 1 : ia / va); }
    gl.uniform1f(C.u.uBloom, o.anyGlow ? Math.max(0, o.bloom ?? 0.8) : 0); gl.uniform1f(C.u.uBloomR, Math.max(1, (o.bloomR ?? 18) * fh / 900));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.activeTexture(gl.TEXTURE0);
    if (o.showMaps && !o.hideOverlay) this.drawLines(cam);
    if (o.focusMarker && !o.hideOverlay) this.drawMarker(cam, o.focusMarker, this.bounds.radius * 0.035);
    if (o.showLights && !o.hideOverlay) this.drawLightMarkers(cam, ctx.lightsW, o.lightSel);
  }

  bindQuad() {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (let i = 1; i < 6; i++) gl.disableVertexAttribArray(i);
  }

  drawImage(pixels, w, h, o) {
    const gl = this.gl;
    if (!this.imgTex) {
      this.imgTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.imgTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.imgTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    const u8 = pixels instanceof Uint8Array ? pixels : new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.length);
    if (w !== this.imgW || h !== this.imgH) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, u8); this.imgW = w; this.imgH = h; }
    else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, u8);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    this.bindQuad();
    gl.useProgram(this.img.p); gl.uniform1i(this.img.u.uImg, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (o && o.showMaps && !o.hideOverlay) this.drawLines(this.camera(this.canvas.width / this.canvas.height));
  }

  renderDirect(ctx, W, H) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    const bg = [(ctx.bgTop[0] + ctx.bgBot[0]) / 2, (ctx.bgTop[1] + ctx.bgBot[1]) / 2, (ctx.bgTop[2] + ctx.bgBot[2]) / 2];
    gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    ctx.fogCol = bg; ctx.fog = ctx.o.fog || 0;
    this.drawWorld(ctx);
    if (ctx.o.showMaps && !ctx.o.hideOverlay) this.drawLines(ctx.cam);
    if (ctx.o.focusMarker && !ctx.o.hideOverlay) this.drawMarker(ctx.cam, ctx.o.focusMarker, this.bounds.radius * 0.035);
    if (ctx.o.showLights && !ctx.o.hideOverlay) this.drawLightMarkers(ctx.cam, ctx.lightsW, ctx.o.lightSel);
  }

  // Planes (+ their reflections) and the structure.
  drawWorld(ctx) {
    const gl = this.gl, o = ctx.o, cam = ctx.cam;
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    const planes = this.planes ? activePlanes(this.planes, this.bounds, cam.eye) : [];
    const reflOf = p => p.finish === 'mirror' ? p.mirror : p.finish === 'metal' ? p.mirror * 0.85 : p.finish === 'glossy' ? 0.12 : 0;
    // 1) mirror planes: environment fill, then the reflected structure (clipped to the mirror)
    for (const g of planes) {
      if (reflOf(g.p) <= 0) continue;
      gl.depthMask(false);
      this.drawPlane(ctx, g, 0, 0);
      gl.depthMask(true);
      const Rm = reflectM4(g.n, g.c);
      const clip = { n: g.n, c: g.c, u: g.u, v: g.v, h: [g.hu, g.hv], eyeS: refl3(cam.eye, g.n, g.c) };
      this.drawStructure(ctx, Rm, clip);
    }
    // 2) plane surfaces (blended over their reflections)
    for (const g of planes) {
      const r = reflOf(g.p);
      if (r > 0) {
        gl.enable(gl.BLEND);
        const tint = g.p.finish === 'metal' ? hexToRgb(g.p.color) : [1, 1, 1];
        gl.blendColor(tint[0] * r, tint[1] * r, tint[2] * r, r);
        gl.blendFunc(gl.ONE, gl.CONSTANT_COLOR);
      }
      this.drawPlane(ctx, g, 1, r);
      gl.disable(gl.BLEND);
    }
    // 3) the structure
    this.drawStructure(ctx, IDENT4, null);
  }

  drawPlane(ctx, g, mode, refl) {
    const gl = this.gl, P = this.planeP, o = ctx.o, p = g.p;
    gl.useProgram(P.p);
    this.bindQuad();
    gl.uniformMatrix4fv(P.u.uVP, false, ctx.cam.VP);
    gl.uniform3fv(P.u.uC, g.c); gl.uniform3fv(P.u.uU, g.u); gl.uniform3fv(P.u.uV, g.v); gl.uniform2f(P.u.uH, g.hu, g.hv);
    gl.uniform3fv(P.u.uN, g.n); gl.uniform3fv(P.u.uEye, ctx.cam.eye); gl.uniform3fv(P.u.uL, ctx.L);
    gl.uniform3fv(P.u.uSky, hexToRgb(o.sky || '#c9d6ff')); gl.uniform3fv(P.u.uGround, hexToRgb(o.ground || '#5a4a3c'));
    gl.uniform3fv(P.u.uCol1, hexToRgb(p.color)); gl.uniform3fv(P.u.uCol2, hexToRgb(p.color2));
    gl.uniform3fv(P.u.uBgTop, ctx.bgTop); gl.uniform3fv(P.u.uBgBot, ctx.bgBot);
    gl.uniform1f(P.u.uPat, PATTERN_ID[p.pattern] || 0);
    this.bindImage(P, 4, p.pattern === 'image');
    gl.uniform1f(P.u.uCell, Math.max(1e-6, 2 * g.hu / Math.max(1, p.scale)));
    gl.uniform1f(P.u.uAmb, o.amb ?? 0.5); gl.uniform1f(P.u.uKey, o.key ?? 1);
    gl.uniform1f(P.u.uRefl, refl); gl.uniform1f(P.u.uSpec, p.finish === 'matte' ? 0 : p.finish === 'glossy' ? 0.35 : 0.6);
    gl.uniform1f(P.u.uMode, mode);
    this.lightUniforms(P, ctx);
    gl.uniform1f(P.u.uFog, ctx.fog || 0); gl.uniform1f(P.u.uFogStart, ctx.fogStart); gl.uniform1f(P.u.uFogScale, ctx.fogScale);
    gl.uniform3fv(P.u.uFogCol, ctx.fogCol || [0, 0, 0]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // the scene image (background, path-traced environment, plane texture): padded to a power of two so it can tile
  setImage(src) {
    const gl = this.gl;
    if (this.img) { gl.deleteTexture(this.img.t); this.img = null; }
    if (!src) return;
    const max = Math.min(4096, this.maxTex), p2 = v => Math.min(max, 2 ** Math.round(Math.log2(Math.max(2, v))));
    const w = p2(src.width), h = p2(src.height), c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(src, 0, 0, w, h);
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    this.img = { t, w: src.width, h: src.height };
  }
  // the structure's texture image: like the scene image (power of two, mipmapped, repeating); keeps its mean light
  // (linear) so Tint and Grime keep the parts about as bright as before
  setTexture(src) {
    const gl = this.gl;
    if (this.tex) { gl.deleteTexture(this.tex.t); this.tex = null; }
    if (!src) return;
    const max = Math.min(2048, this.maxTex), p2 = v => Math.min(max, 2 ** Math.round(Math.log2(Math.max(2, v))));
    const w = p2(src.width), h = p2(src.height), c = document.createElement('canvas'); c.width = w; c.height = h;
    const cx = c.getContext('2d'); cx.drawImage(src, 0, 0, w, h);
    let avg = 0.2;
    try { // mean linear luminance from a 32 × 32 copy
      const s = document.createElement('canvas'); s.width = s.height = 32; const sx = s.getContext('2d'); sx.drawImage(c, 0, 0, 32, 32);
      const d = sx.getImageData(0, 0, 32, 32).data, lin = x => Math.pow(x / 255, 2.2); let t = 0;
      for (let i = 0; i < d.length; i += 4) t += 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]);
      avg = Math.max(0.03, t / (d.length / 4));
    } catch (e) {}
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    this.tex = { t, w: src.width, h: src.height, avg };
  }
  bindImage(S, unit, on) {
    const gl = this.gl, ok = on && !!this.img;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, ok ? this.img.t : null);
    gl.uniform1i(S.u.uImg, unit);
    if (S.u.uImgOn !== undefined) gl.uniform1f(S.u.uImgOn, ok ? 1 : 0);
    if (S.u.uBgImg !== undefined) gl.uniform1f(S.u.uBgImg, ok ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
  }
  lightUniforms(S, ctx) {
    const gl = this.gl, Lw = ctx.lightsW;
    gl.uniform1f(S.u.uLN, Lw ? Lw.n : 0);
    if (Lw && Lw.n) { gl.uniform3fv(S.u.uLP, Lw.P); gl.uniform3fv(S.u.uLC, Lw.C); gl.uniform3fv(S.u.uLR, Lw.R); }
  }
  sceneUniforms(S, ctx, Rm, clip) {
    const gl = this.gl, o = ctx.o, cam = ctx.cam;
    gl.useProgram(S.p);
    this.lightUniforms(S, ctx);
    gl.uniformMatrix4fv(S.u.uVP, false, cam.VP);
    gl.uniformMatrix4fv(S.u.uRefl, false, Rm);
    gl.uniform3fv(S.u.uEye, clip ? clip.eyeS : cam.eye); gl.uniform3fv(S.u.uEyeC, cam.eye);
    gl.uniform3fv(S.u.uL, ctx.L); gl.uniform3fv(S.u.uL2, ctx.L2);
    gl.uniform1f(S.u.uClipOn, clip ? 1 : 0);
    if (clip) { gl.uniform3fv(S.u.uClipN, clip.n); gl.uniform3fv(S.u.uClipC, clip.c); gl.uniform3fv(S.u.uClipU, clip.u); gl.uniform3fv(S.u.uClipV, clip.v); gl.uniform2fv(S.u.uClipH, clip.h); }
    gl.uniform3fv(S.u.uSky, hexToRgb(o.sky || '#c9d6ff')); gl.uniform3fv(S.u.uGround, hexToRgb(o.ground || '#5a4a3c'));
    gl.uniform1f(S.u.uAmb, o.amb ?? 0.55); gl.uniform1f(S.u.uKey, o.key ?? 1.0); gl.uniform1f(S.u.uFill, o.fill ?? 0.25);
    gl.uniform1f(S.u.uSpec, o.spec ?? 0.25); gl.uniform1f(S.u.uShin, o.shin ?? 40); gl.uniform1f(S.u.uGlowLift, Math.min(1, Math.max(0, ((o.glow ?? 3) - 1) / 6)));
    gl.uniform1f(S.u.uFog, ctx.fog || 0); gl.uniform1f(S.u.uFogStart, ctx.fogStart); gl.uniform1f(S.u.uFogScale, ctx.fogScale);
    gl.uniform3fv(S.u.uFogCol, ctx.fogCol || [0, 0, 0]);
    this.texUniforms(S, o, 6);
  }
  // the structure's image texture (unit `unit`): on, tile size (× the structure's radius), mix, mode, image's mean light
  texUniforms(S, o, unit) {
    const gl = this.gl, on = !!(o.texOn && this.tex);
    if (S.u.uTex === undefined) { lookUniforms(gl, S.u, o, this.bounds); return; }
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, on ? this.tex.t : null); gl.uniform1i(S.u.uTex, unit); gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(S.u.uTexOn, on ? 1 : 0);
    gl.uniform1f(S.u.uTexScale, 1 / Math.max(1e-6, (+o.texScale || 0.25) * (this.bounds.radius || 1)));
    gl.uniform1f(S.u.uTexMix, Math.min(1, Math.max(0, o.texMix ?? 0.8)));
    gl.uniform1f(S.u.uTexMode, { tint: 0, image: 1, grime: 2 }[o.texMode] ?? 0);
    gl.uniform1f(S.u.uTexAvg, on ? this.tex.avg : 0.2);
    lookUniforms(gl, S.u, o, this.bounds);
  }

  // opaque pass, then (if anything is glass) a translucent glass pass
  drawStructure(ctx, Rm, clip) {
    const gl = this.gl;
    this.drawStructurePass(ctx, Rm, clip, 0);
    if (ctx.o.anyGlass) {
      gl.enable(gl.BLEND); gl.depthMask(false);
      // colour: over; alpha: coverage, so glass with nothing behind it keeps its share for the background
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.drawStructurePass(ctx, Rm, clip, 1);
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
  }

  drawStructurePass(ctx, Rm, clip, pass) {
    const gl = this.gl, I = this.inst, o = ctx.o;
    const sg = o.shapeKind || []; // per shape: 0 solid, 1 glass, 2 glow
    if (o.viewSolid && this.solid) {
      const S = this.solidP, s = this.solid;
      this.sceneUniforms(S, ctx, Rm, clip);
      gl.uniform1f(S.u.uPass, pass); gl.uniform1f(S.u.uShapeGlass, sg[SOLID_SLOT] || 0);
      for (let k = 3; k < 6; k++) gl.disableVertexAttribArray(k);
      gl.bindBuffer(gl.ARRAY_BUFFER, s.vb);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 24);
      I.vertexAttribDivisorANGLE(2, 0);
      if (s.indexed) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.ib); gl.drawElements(gl.TRIANGLES, s.count, s.uint ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0); }
      else gl.drawArrays(gl.TRIANGLES, 0, s.count);
      gl.disableVertexAttribArray(2);
      const pd = this.activePlaneDetail(ctx.cam.eye);
      if (pd.length) { const S2 = this.scene; this.sceneUniforms(S2, ctx, Rm, clip); gl.uniform1f(S2.u.uPass, pass); for (const set of pd) this.drawGroups(set, sg); this.endGroups(); }
      return;
    }
    const S = this.scene;
    this.sceneUniforms(S, ctx, Rm, clip);
    gl.uniform1f(S.u.uPass, pass);
    // reflections: shading stays in original space (original lights, eye mirrored into that space)
    this.drawGroups(this.groups, sg);
    for (const set of this.activePlaneDetail(ctx.cam.eye)) this.drawGroups(set, sg);
    this.endGroups();
  }
  drawGroups(groups, sg) {
    const gl = this.gl, I = this.inst, S = this.scene;
    for (let i = 0; i < PRIMS.length; i++) {
      const G = groups[i]; if (!G || !G.n) continue;
      const M = this.mesh(PRIMS[i].id);
      gl.uniform1f(S.u.uShapeGlass, sg[i] || 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, M.vb);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      gl.bindBuffer(gl.ARRAY_BUFFER, G.buf);
      for (let k = 0; k < 4; k++) { gl.enableVertexAttribArray(2 + k); gl.vertexAttribPointer(2 + k, 4, gl.FLOAT, false, 64, 16 * k); I.vertexAttribDivisorANGLE(2 + k, 1); }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, M.ib);
      I.drawElementsInstancedANGLE(gl.TRIANGLES, M.n, gl.UNSIGNED_SHORT, 0, G.n);
    }
  }
  endGroups() {
    const gl = this.gl, I = this.inst;
    for (let k = 0; k < 4; k++) { I.vertexAttribDivisorANGLE(2 + k, 0); gl.disableVertexAttribArray(2 + k); }
  }

  // Focus marker for depth of field: a small 3D cross plus a ring facing the camera.
  // placed lights: a small star in the light's colour, a ring for the selected one
  drawLightMarkers(cam, Lw, selIdx) {
    if (!Lw || !Lw.n) return;
    for (let i = 0; i < Lw.n; i++) {
      const c = [Lw.C[i * 3], Lw.C[i * 3 + 1], Lw.C[i * 3 + 2]], m = Math.max(c[0], c[1], c[2], 1e-6);
      this.drawMarker(cam, [Lw.P[i * 3], Lw.P[i * 3 + 1], Lw.P[i * 3 + 2]], this.bounds.radius * (i === selIdx ? 0.05 : 0.035), c.map(v => 0.35 + 0.65 * v / m), i === selIdx);
    }
  }
  drawMarker(cam, p, size, color, ring = true) {
    if (!p) return;
    const gl = this.gl, Lp = this.line, s = size, P = [];
    const col = color || [1, .8, .25];
    for (let a = 0; a < 3; a++) { const d = [0, 0, 0]; d[a] = s; P.push(p[0] - d[0], p[1] - d[1], p[2] - d[2], ...col, p[0] + d[0], p[1] + d[1], p[2] + d[2], ...col); }
    if (color) for (const [a, b] of [[1, 1], [1, -1]]) { // diagonals: a star, so lights read differently from the focus mark
      const d = [0, 1, 2].map(k => (cam.right[k] * a + cam.up[k] * b) * s * 0.7);
      P.push(p[0] - d[0], p[1] - d[1], p[2] - d[2], ...col, p[0] + d[0], p[1] + d[1], p[2] + d[2], ...col);
    }
    if (ring) for (let i = 0; i < 32; i++) {
      const a0 = 2 * Math.PI * i / 32, a1 = 2 * Math.PI * (i + 1) / 32;
      const pt = a => [0, 1, 2].map(k => p[k] + (cam.right[k] * Math.cos(a) + cam.up[k] * Math.sin(a)) * s * 1.6);
      P.push(...pt(a0), ...col, ...pt(a1), ...col);
    }
    if (!this.markBuf) this.markBuf = gl.createBuffer();
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(Lp.p);
    gl.uniformMatrix4fv(Lp.u.uVP, false, cam.VP);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.markBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(P), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    for (let i = 2; i < 6; i++) gl.disableVertexAttribArray(i);
    gl.drawArrays(gl.LINES, 0, P.length / 6);
  }

  drawLines(cam) {
    if (!this.lineN) return;
    const gl = this.gl, Lp = this.line;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(Lp.p);
    gl.uniformMatrix4fv(Lp.u.uVP, false, cam.VP);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    for (let i = 2; i < 6; i++) gl.disableVertexAttribArray(i);
    gl.drawArrays(gl.LINES, 0, this.lineN);
  }
}

export function dirFrom(az, el) {
  const a = az * Math.PI / 180, e = el * Math.PI / 180;
  return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
}
