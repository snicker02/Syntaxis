// Syntaxis — scene planes (floor, ceiling and four walls — a full room), shared by the raster and path-traced renderers.
// MIT © 2026 Brad Stefanov (snicker02)
import { GIZ_DEFAULT } from './gizmo.js';

export const FINISHES = [['matte', 'Matte'], ['glossy', 'Glossy'], ['metal', 'Metal'], ['mirror', 'Mirror']];
export const FINISH_ID = { matte: 0, glossy: 1, metal: 2, mirror: 3, glass: 4, glow: 5 };
export const PATTERNS = [['solid', 'Solid'], ['checker', 'Checker'], ['grid', 'Grid lines'], ['image', 'Image (scene image)']];
export const PATTERN_ID = { solid: 0, checker: 1, grid: 2, image: 3 };

export const PLANE_NAMES = [['floor', 'Floor'], ['back', 'Back wall'], ['side', 'Left wall'], ['side2', 'Right wall'], ['front', 'Front wall'], ['ceiling', 'Ceiling']];
export const MAX_PLANES = 6;

export function planeDefaults() {
  const base = { on: false, gap: 0.02, size: 3, color: '#cfcac0', color2: '#9d988e', pattern: 'checker', scale: 10, finish: 'matte', rough: 0.25, mirror: 0.75 };
  const giz = () => Object.assign({}, GIZ_DEFAULT, { on: false, style: 'panels', budget: 60000 });
  const o = {
    floor: Object.assign({}, base, { on: false }),
    back: Object.assign({}, base, { color: '#c4c9d1', color2: '#9aa0aa', pattern: 'solid' }),
    side: Object.assign({}, base, { color: '#c9c1cf', color2: '#a097a8', pattern: 'solid' }),
    side2: Object.assign({}, base, { color: '#cfc9c1', color2: '#a8a097', pattern: 'solid' }),
    front: Object.assign({}, base, { color: '#c1cfc9', color2: '#97a8a0', pattern: 'solid' }),
    ceiling: Object.assign({}, base, { gap: 0.6, color: '#e2ded6', color2: '#b8b3aa', pattern: 'solid' }),
  };
  for (const k in o) o[k].giz = giz();
  return o;
}

// World geometry for one plane given the structure bounds.
// Returns { name, n (outward normal, toward the structure), c (centre), u, v (unit tangents), hu, hv (half sizes) }.
export function planeGeom(name, p, b) {
  const r = b.radius, half = Math.max(0.1, p.size) * r;
  const floorY = b.min[1] - p.gap * r;
  if (name === 'floor') return { name, n: [0, 1, 0], c: [b.center[0], floorY, b.center[2]], u: [1, 0, 0], v: [0, 0, 1], hu: half, hv: half };
  // walls stand on the floor level and rise from it
  const fy = b.min[1] - 0.02 * r;
  if (name === 'back') return { name, n: [0, 0, 1], c: [b.center[0], fy + half, b.min[2] - p.gap * r], u: [1, 0, 0], v: [0, 1, 0], hu: half, hv: half };
  if (name === 'front') return { name, n: [0, 0, -1], c: [b.center[0], fy + half, b.max[2] + p.gap * r], u: [-1, 0, 0], v: [0, 1, 0], hu: half, hv: half };
  if (name === 'side2') return { name, n: [-1, 0, 0], c: [b.max[0] + p.gap * r, fy + half, b.center[2]], u: [0, 0, -1], v: [0, 1, 0], hu: half, hv: half };
  // the ceiling hangs `gap` above the top of the structure
  if (name === 'ceiling') return { name, n: [0, -1, 0], c: [b.center[0], b.max[1] + p.gap * r, b.center[2]], u: [1, 0, 0], v: [0, 0, -1], hu: half, hv: half };
  return { name, n: [1, 0, 0], c: [b.min[0] - p.gap * r, fy + half, b.center[2]], u: [0, 0, 1], v: [0, 1, 0], hu: half, hv: half };
}

// Active planes (enabled and the camera is on their front side — walls hide when seen from behind).
export function activePlanes(planes, bounds, eye) {
  const out = [];
  for (const [name] of PLANE_NAMES) {
    const p = planes && planes[name];
    if (!p || !p.on) continue;
    const g = planeGeom(name, p, bounds);
    const side = (eye[0] - g.c[0]) * g.n[0] + (eye[1] - g.c[1]) * g.n[1] + (eye[2] - g.c[2]) * g.n[2];
    if (side <= 0) continue;
    out.push(Object.assign(g, { p }));
  }
  return out;
}
