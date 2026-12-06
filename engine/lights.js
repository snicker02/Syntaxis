// Syntaxis — placeable point lights, shared by the raster preview and the path tracer.
// A light's position is relative to the structure: world = centre + radius · (x, y, z), so lights keep their place
// when the structure is rebuilt or rescaled. Falloff (both renderers): reach² / (reach² + d²) — full strength up close,
// inverse-square far away; reach and the path tracer's bulb size are also in structure radii.
// MIT © 2026 Brad Stefanov (snicker02)
import { hexToRgb } from './math.js';

export const MAX_LIGHTS = 4;
export const LIGHT_DEFAULT = { on: true, x: 0.9, y: 1.1, z: 0.9, color: '#ffd9a8', power: 1.5, reach: 1, size: 0.05, bulb: true };

// → { n, P: Float32Array(12), C: Float32Array(12), R: Float32Array(12) } with R = (reach, size, bulb) in world units
export function lightsWorld(lights, bounds) {
  const P = new Float32Array(12), C = new Float32Array(12), R = new Float32Array(12);
  let n = 0;
  if (lights && bounds) for (const l of lights) {
    if (!l || !l.on || n >= MAX_LIGHTS) continue;
    const r = bounds.radius || 1, c = bounds.center || [0, 0, 0], rgb = hexToRgb(l.color || '#ffffff'), k = Math.max(0, +l.power || 0);
    P.set([c[0] + r * (+l.x || 0), c[1] + r * (+l.y || 0), c[2] + r * (+l.z || 0)], n * 3);
    C.set([rgb[0] * k, rgb[1] * k, rgb[2] * k], n * 3);
    R.set([Math.max(1e-4, (+l.reach || 1) * r), Math.max(0, (+l.size || 0) * r), l.bulb ? 1 : 0], n * 3);
    n++;
  }
  return { n, P, C, R };
}
