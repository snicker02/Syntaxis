// Animation helpers (pure): blending two states (A → B morph), cameras, growth and easing.

const HEX = /^#[0-9a-f]{6}$/i;
const ROUND = new Set(['depth', 'minLevel', 'maxObjects', 'copies', 'chaosN', 'detail', 'maxDepth', 'target', 'fallback']);
const KEEP = new Set(['seed', 'name']);

const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgbHex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

// Why A and B can't be blended, or '' when they can: same mode, same rules, same number of maps in each.
export function morphProblem(A, B) {
  if (!A || !B) return 'Set both A and B first.';
  if (A.mode !== B.mode) return 'A and B use different modes.';
  if (A.mode === 'graph') {
    if (A.rules.length !== B.rules.length) return 'A and B have a different number of rules.';
    if (A.rules.some((r, i) => r.maps.length !== B.rules[i].maps.length)) return 'A rule has a different number of maps in A and B.';
  } else if (A.maps.length !== B.maps.length) return 'A and B have a different number of maps.';
  return '';
}

// Blend any two values of the same shape; numbers ease, colours mix, everything else switches halfway.
export function lerpValue(a, b, t, key) {
  if (KEEP.has(key)) return a;
  if (typeof a === 'number' && typeof b === 'number') { const v = a + (b - a) * t; return ROUND.has(key) ? Math.round(v) : v; }
  if (typeof a === 'string' && typeof b === 'string' && HEX.test(a) && HEX.test(b)) { const x = hexRgb(a), y = hexRgb(b); return rgbHex(x.map((v, i) => v + (y[i] - v) * t)); }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return t < 0.5 ? a : b;
    return a.map((v, i) => lerpValue(v, b[i], t, key));
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const o = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(k in b)) o[k] = a[k]; else if (!(k in a)) o[k] = b[k]; else o[k] = lerpValue(a[k], b[k], t, k);
    }
    return o;
  }
  return t < 0.5 ? a : b;
}
export const lerpState = (A, B, t) => lerpValue(A, B, t, '');

export function lerpCam(a, b, t) {
  let dy = (b.yaw - a.yaw) % (2 * Math.PI); if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI;
  return {
    yaw: a.yaw + dy * t, pitch: a.pitch + (b.pitch - a.pitch) * t,
    dist: Math.exp(Math.log(a.dist) + (Math.log(b.dist) - Math.log(a.dist)) * t),
    target: a.target.map((v, i) => v + (b.target[i] - v) * t), fov: a.fov + (b.fov - a.fov) * t, ortho: t < 0.5 ? !!a.ortho : !!b.ortho,
  };
}

export const smooth = t => t * t * (3 - 2 * t);

// Growth: the structure builds up level by level (Tree / Graph) or point by point (chaos game) over the first 85%.
export function growState(s, p) {
  const q = Math.min(1, p / 0.85), o = JSON.parse(JSON.stringify(s));
  if (s.mode === 'chaos') o.chaosN = Math.max(200, Math.round(s.chaosN * q * q));
  else { const D = Math.max(1, s.depth | 0); o.depth = Math.min(D, 1 + Math.floor(q * D)); if (o.minLevel > o.depth) o.minLevel = o.depth; }
  return o;
}
