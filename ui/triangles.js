// Syntaxis — affine triangle editor (after Campfire's): every map of the current rule drawn as a triangle in one plane
// of its 3D affine. O is where the map puts the parent's centre; the X and Y corners are O plus the map's first and
// second axis (the images of the parent's unit axes). Faint quads show where each child box lands in that plane.
// With the grid on (Campfire's grid, ui/grid.js) and Snap ticked, a dragged corner (or the whole triangle, by its
// O corner) is pulled to the grid's nodes and lines, rotation to its angles and scaling to its spacing; Alt drags freely.
//
// Drag a corner: O moves the origin only, X / Y reshape that axis (shear is kept exactly as the map's own matrix).
// Drag inside: Move / Rotate / Scale by the drag mode; the right mouse button always rotates about O.
// Wheel over the selected triangle scales it; elsewhere the wheel zooms. Drag empty space to pan, pinch to zoom,
// two fingers to pan; double-click / double-tap fits the view.
import { affFromMap, setMapLinear } from '../engine/math.js';
import { gridOf, drawGrid, gridSnap, snapAngle, snapLength } from './grid.js';

export const PLANES = { XY: [0, 1], YZ: [1, 2], ZX: [0, 2] };
const AX = ['x', 'y', 'z'];

// view state outlives the editor (the Maps panel is rebuilt often)
export const triState = { plane: 'XY', mode: 'move', cx: 0.25, cy: 0.25, ppu: 0, fitted: false };

export class TriEditor {
  // api: { maps(), sel(), select(i), changed(final), mapOf(i) }
  constructor(canvas, api) {
    this.cv = canvas; this.api = api; this.ctx = canvas.getContext('2d');
    this.pointers = new Map(); this.drag = null; this.lastTap = { t: 0, x: 0, y: 0 };
    this.W = 1; this.H = 1; this.dpr = 1;
    canvas.addEventListener('pointerdown', e => this.down(e));
    canvas.addEventListener('pointermove', e => this.move(e));
    canvas.addEventListener('pointerup', e => this.up(e));
    canvas.addEventListener('pointercancel', e => this.up(e, true));
    canvas.addEventListener('wheel', e => this.wheel(e), { passive: false });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('dblclick', e => { e.preventDefault(); this.fit(); });
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
    if (!triState.fitted) this.fit();
  }
  destroy() { this.ro.disconnect(); }
  resize() {
    const r = this.cv.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    this.W = r.width; this.H = r.height; this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.cv.width = Math.round(this.W * this.dpr); this.cv.height = Math.round(this.H * this.dpr);
    if (!triState.ppu || !triState.fitted) this.fit(); else this.draw();
  }
  axes() { return PLANES[triState.plane]; }
  axisNames() { const [a, b] = this.axes(); return [AX[a], AX[b]]; }

  // world (plane coords) ↔ screen (CSS px); vertical axis up
  w2s(h, v) { return [this.W / 2 + (h - triState.cx) * triState.ppu, this.H / 2 - (v - triState.cy) * triState.ppu]; }
  s2w(x, y) { return [triState.cx + (x - this.W / 2) / triState.ppu, triState.cy - (y - this.H / 2) / triState.ppu]; }
  local(e) { const r = this.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  // triangle of map m in plane coords: O, X, Y
  tri(m) {
    const A = affFromMap(m), [a, b] = this.axes();
    const O = [A[9 + a], A[9 + b]];
    return { A, O, X: [O[0] + A[3 * a + a], O[1] + A[3 * a + b]], Y: [O[0] + A[3 * b + a], O[1] + A[3 * b + b]] };
  }
  fit() {
    const rc = this.cv.getBoundingClientRect();
    if (rc.width < 2 || rc.height < 2) { triState.fitted = false; return; } // hidden: fit when it shows
    const maps = this.api.maps();
    let x0 = -0.6, x1 = 1.1, y0 = -0.6, y1 = 1.1;
    for (const m of maps) {
      if (m.kind === 'invert') {
        const [a, b] = this.axes(), c = [[m.tx, m.ty, m.tz][a], [m.tx, m.ty, m.tz][b]], r = +m.ir || 1;
        x0 = Math.min(x0, c[0] - r); x1 = Math.max(x1, c[0] + r); y0 = Math.min(y0, c[1] - r); y1 = Math.max(y1, c[1] + r);
        continue;
      }
      const T = this.tri(m);
      for (const p of [T.O, T.X, T.Y]) if (isFinite(p[0]) && isFinite(p[1])) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    }
    const span = Math.max(x1 - x0, y1 - y0, 0.5);
    triState.cx = (x0 + x1) / 2; triState.cy = (y0 + y1) / 2;
    triState.ppu = Math.min(this.W, this.H) * 0.86 / span;
    triState.fitted = true;
    this.draw();
  }

  // the view as the grid needs it: plane units ↔ CSS pixels, pixels per unit, the canvas size
  gridMap() { return { P: (x, y) => this.w2s(x, y), toW: (sx, sy) => this.s2w(sx, sy), ppu: triState.ppu, W: this.W, H: this.H }; }
  grid() { return gridOf(this.api.grid ? this.api.grid() : null); }

  // ---------------------------------------------------------------- drawing
  draw() {
    const g = this.ctx, d = this.dpr;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height);
    g.setTransform(d, 0, 0, d, 0, 0);
    if (!triState.ppu) return;
    const grid = this.grid();
    if (grid) drawGrid(g, grid, this.gridMap());
    // without the grid: a faint lattice every 0.25 (bolder each unit) and the axes
    const [wx0, wy1] = this.s2w(0, 0), [wx1, wy0] = this.s2w(this.W, this.H);
    const step = triState.ppu > 60 ? 0.25 : triState.ppu > 20 ? 1 : 5;
    g.lineWidth = 1;
    if (!grid) for (let x = Math.ceil(wx0 / step) * step; x <= wx1; x += step) {
      const s = this.w2s(x, 0)[0]; g.strokeStyle = Math.abs(x) < 1e-9 ? 'rgba(255,255,255,.28)' : Math.abs(x % 1) < 1e-9 ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.045)';
      g.beginPath(); g.moveTo(s + .5, 0); g.lineTo(s + .5, this.H); g.stroke();
    }
    if (!grid) for (let y = Math.ceil(wy0 / step) * step; y <= wy1; y += step) {
      const s = this.w2s(0, y)[1]; g.strokeStyle = Math.abs(y) < 1e-9 ? 'rgba(255,255,255,.28)' : Math.abs(y % 1) < 1e-9 ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.045)';
      g.beginPath(); g.moveTo(0, s + .5); g.lineTo(this.W, s + .5); g.stroke();
    }
    const [an, bn] = this.axisNames();
    g.fillStyle = 'rgba(255,255,255,.45)'; g.font = '11px system-ui';
    g.fillText(an + ' →', this.W - 28, this.w2s(0, 0)[1] - 5);
    g.fillText(bn + ' ↑', this.w2s(0, 0)[0] + 5, 12);
    // the parent box and the reference (identity) triangle
    g.setLineDash([4, 4]); g.strokeStyle = 'rgba(255,255,255,.35)';
    this.poly([[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.2)'; this.poly([[0, 0], [1, 0], [0, 1]]); g.stroke();
    g.setLineDash([]);

    const maps = this.api.maps(), sel = this.api.sel();
    const order = maps.map((m, i) => i).sort((i, j) => (i === sel) - (j === sel));
    const [a, b] = this.axes();
    // child boxes first (under every triangle)
    for (const i of order) {
      const m = maps[i]; if (m.kind === 'invert') continue;
      const A = affFromMap(m), q = [];
      for (const [u, v] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) {
        const p = [0, 0, 0]; p[a] = u; p[b] = v;
        q.push([A[a] * p[0] + A[3 + a] * p[1] + A[6 + a] * p[2] + A[9 + a], A[b] * p[0] + A[3 + b] * p[1] + A[6 + b] * p[2] + A[9 + b]]);
      }
      g.globalAlpha = (m.on ? 1 : .4) * (i === sel ? .16 : .08); g.fillStyle = m.color || '#fff';
      this.poly(q); g.fill();
      g.globalAlpha = (m.on ? 1 : .4) * (i === sel ? .5 : .25); g.strokeStyle = m.color || '#fff'; g.stroke();
      g.globalAlpha = 1;
    }
    for (const i of order) {
      const m = maps[i], isSel = i === sel, col = m.color || '#fff';
      g.globalAlpha = m.on ? 1 : .45;
      if (m.kind === 'invert') {
        const c = [[m.tx, m.ty, m.tz][a], [m.tx, m.ty, m.tz][b]], s = this.w2s(c[0], c[1]);
        g.setLineDash([5, 4]); g.strokeStyle = col; g.lineWidth = isSel ? 2 : 1.2;
        g.beginPath(); g.arc(s[0], s[1], Math.max(2, (+m.ir || 1) * triState.ppu), 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
        g.fillStyle = col; g.font = (isSel ? 'bold ' : '') + '12px system-ui'; g.fillText('M' + (i + 1), s[0] - 8, s[1] + 4);
        g.globalAlpha = 1; continue;
      }
      const T = this.tri(m), P = { O: this.w2s(...T.O), X: this.w2s(...T.X), Y: this.w2s(...T.Y) };
      g.lineWidth = isSel ? 2 : 1.2; g.strokeStyle = col;
      if (!isSel) g.globalAlpha *= .6;
      this.spoly([P.O, P.X, P.Y]);
      if (isSel) { g.fillStyle = col; g.globalAlpha = .13; g.fill(); g.globalAlpha = m.on ? 1 : .45; }
      g.stroke();
      const r = isSel ? 6 : 3.5;
      for (const k of ['O', 'X', 'Y']) {
        const p = P[k];
        g.beginPath(); g.arc(p[0], p[1], r, 0, Math.PI * 2);
        g.fillStyle = k === 'O' ? col : '#111'; g.fill(); g.strokeStyle = col; g.stroke();
        if (isSel) { g.fillStyle = '#fff'; g.font = '11px system-ui'; g.fillText(k === 'O' ? 'O' : (k === 'X' ? an : bn).toUpperCase(), p[0] + 8, p[1] - 6); }
      }
      g.fillStyle = col; g.font = (isSel ? 'bold ' : '') + '12px system-ui';
      g.fillText('M' + (i + 1) + (m.mat ? '*' : ''), (P.O[0] + P.X[0] + P.Y[0]) / 3 - 7, (P.O[1] + P.X[1] + P.Y[1]) / 3 + 4);
      g.globalAlpha = 1;
    }
    // where the grid pulled the dragged point
    if (this.snapShow) {
      const sp = this.w2s(this.snapShow.x, this.snapShow.y);
      g.beginPath(); g.arc(sp[0], sp[1], 7, 0, Math.PI * 2);
      g.strokeStyle = '#fdba74'; g.lineWidth = 1.5; g.stroke();
    }
  }
  poly(pts) { this.spoly(pts.map(p => this.w2s(p[0], p[1]))); }
  spoly(P) { const g = this.ctx; g.beginPath(); g.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length; i++) g.lineTo(P[i][0], P[i][1]); g.closePath(); }

  // ---------------------------------------------------------------- hit test (selected first)
  hit(sx, sy, coarse) {
    const maps = this.api.maps(), sel = this.api.sel(), R = coarse ? 22 : 11;
    const order = maps.map((m, i) => i).sort((i, j) => (j === sel) - (i === sel));
    const [a, b] = this.axes();
    for (const i of order) {
      const m = maps[i]; if (m.kind === 'invert') continue;
      const T = this.tri(m);
      for (const k of ['X', 'Y', 'O']) { const p = this.w2s(...T[k]); if (Math.hypot(p[0] - sx, p[1] - sy) <= R) return { i, part: k }; }
    }
    for (const i of order) {
      const m = maps[i];
      if (m.kind === 'invert') {
        const c = this.w2s([m.tx, m.ty, m.tz][a], [m.tx, m.ty, m.tz][b]);
        if (Math.abs(Math.hypot(c[0] - sx, c[1] - sy) - (+m.ir || 1) * triState.ppu) < R || Math.hypot(c[0] - sx, c[1] - sy) < R) return { i, part: 'inv' };
        continue;
      }
      const T = this.tri(m);
      if (inTri([sx, sy], this.w2s(...T.O), this.w2s(...T.X), this.w2s(...T.Y))) return { i, part: 'in' };
    }
    return null;
  }

  // ---------------------------------------------------------------- editing
  // L: 9 (column-major), t: 3. Writes back through setMapLinear (rotate·scale when exact, else the map's matrix).
  apply(i, L, t) {
    const m = this.api.mapOf(i);
    m.tx = +t[0].toFixed(6); m.ty = +t[1].toFixed(6); m.tz = +t[2].toFixed(6);
    setMapLinear(m, L);
  }
  base(i) { const A = affFromMap(this.api.mapOf(i)); return { L: Array.from(A.slice(0, 9)), t: [A[9], A[10], A[11]] }; }
  // in-plane rotation by angle (radians) applied after the map: L' = Rp·L
  static rotL(L, a, b, ang) {
    const c = Math.cos(ang), s = Math.sin(ang), o = L.slice();
    for (let k = 0; k < 3; k++) { const u = L[3 * k + a], v = L[3 * k + b]; o[3 * k + a] = u * c - v * s; o[3 * k + b] = u * s + v * c; }
    return o;
  }
  // buttons: rotL / rotR / up / down / flipX / flipY / reset
  op(name) {
    const i = this.api.sel(), m = this.api.mapOf(i);
    if (!m || m.kind === 'invert') return;
    const [a, b] = this.axes(), B = this.base(i);
    let L = B.L, t = B.t;
    if (name === 'rotL') L = TriEditor.rotL(L, a, b, 15 * Math.PI / 180);
    else if (name === 'rotR') L = TriEditor.rotL(L, a, b, -15 * Math.PI / 180);
    else if (name === 'up' || name === 'down') { const k = name === 'up' ? 1.1 : 1 / 1.1; L = L.map(v => v * k); }
    else if (name === 'flipX') for (let r = 0; r < 3; r++) L[3 * a + r] = -L[3 * a + r];
    else if (name === 'flipY') for (let r = 0; r < 3; r++) L[3 * b + r] = -L[3 * b + r];
    else if (name === 'reset') { L = [1, 0, 0, 0, 1, 0, 0, 0, 1]; t = [0, 0, 0]; }
    this.apply(i, L, t);
    this.api.changed(true); this.draw();
  }

  // ---------------------------------------------------------------- pointers
  down(e) {
    try { this.cv.setPointerCapture(e.pointerId); } catch (err) { }
    const p = this.local(e);
    this.pointers.set(e.pointerId, { x: p[0], y: p[1] });
    if (this.pointers.size === 1) {
      const coarse = e.pointerType === 'touch' || e.pointerType === 'pen';
      const h = this.hit(p[0], p[1], coarse);
      if (h) {
        if (h.i !== this.api.sel()) this.api.select(h.i);
        if (h.part === 'inv') { this.drag = { type: 'none' }; this.draw(); return; }
        const force = e.pointerType === 'mouse' && e.button === 2 ? 'rotate' : null;
        const B = this.base(h.i);
        this.drag = { type: 'tri', h, B, start: p, startW: this.s2w(...p), moved: false, force };
      } else this.drag = { type: 'pan', start: p, cx: triState.cx, cy: triState.cy, moved: false };
    } else if (this.pointers.size === 2) {
      if (this.drag && this.drag.type === 'tri' && this.drag.moved) this.pendingFinal = true;
      const [q, r] = [...this.pointers.values()];
      const mid = [(q.x + r.x) / 2, (q.y + r.y) / 2];
      this.drag = { type: 'pinch', d0: Math.hypot(q.x - r.x, q.y - r.y) || 1, ppu0: triState.ppu, W0: this.s2w(...mid), moved: false };
    }
  }
  move(e) {
    const pt = this.pointers.get(e.pointerId); if (!pt) return;
    const p = this.local(e); pt.x = p[0]; pt.y = p[1];
    const d = this.drag; if (!d) return;
    if (d.type === 'pan') {
      if (!d.moved && Math.hypot(p[0] - d.start[0], p[1] - d.start[1]) < 3) return;
      d.moved = true;
      triState.cx = d.cx - (p[0] - d.start[0]) / triState.ppu; triState.cy = d.cy + (p[1] - d.start[1]) / triState.ppu;
      this.draw();
    } else if (d.type === 'pinch') {
      const [q, r] = [...this.pointers.values()]; if (!q || !r) return;
      d.moved = true;
      const mid = [(q.x + r.x) / 2, (q.y + r.y) / 2];
      triState.ppu = d.ppu0 * (Math.hypot(q.x - r.x, q.y - r.y) || 1) / d.d0;
      // keep the world point that started under the midpoint under it (zoom + two-finger pan)
      triState.cx = d.W0[0] - (mid[0] - this.W / 2) / triState.ppu; triState.cy = d.W0[1] + (mid[1] - this.H / 2) / triState.ppu;
      this.draw();
    } else if (d.type === 'tri') {
      if (!d.moved && Math.hypot(p[0] - d.start[0], p[1] - d.start[1]) < 2) return;
      d.moved = true;
      const [a, b] = this.axes(), W = this.s2w(...p);
      const dx = W[0] - d.startW[0], dy = W[1] - d.startW[1];
      const L = d.B.L.slice(), t = d.B.t.slice();
      const O = [t[a], t[b]];
      const part = d.force ? 'in' : d.h.part, mode = d.force || triState.mode;
      // grid snapping (Alt held: off): the dragged corner, or O when the whole triangle moves; rotation to the
      // grid's angles, scaling to its spacing
      const grid = this.grid(), gs = this.api.grid ? this.api.grid() : null;
      const snap = grid && gs.snap && !e.altKey ? +gs.strength || 0 : 0, GM = this.gridMap();
      this.snapShow = null;
      const S = (x, y) => {
        if (!(snap > 0)) return [x, y];
        const r = gridSnap(grid, snap, x, y, GM);
        if (r.hit) this.snapShow = r.hit;
        return [r.x, r.y];
      };
      if (part === 'O') { // move the origin only; X and Y corners stay put
        const X = [O[0] + L[3 * a + a], O[1] + L[3 * a + b]], Y = [O[0] + L[3 * b + a], O[1] + L[3 * b + b]];
        [t[a], t[b]] = S(O[0] + dx, O[1] + dy);
        L[3 * a + a] = X[0] - t[a]; L[3 * a + b] = X[1] - t[b]; L[3 * b + a] = Y[0] - t[a]; L[3 * b + b] = Y[1] - t[b];
      } else if (part === 'X') { const [x, y] = S(O[0] + L[3 * a + a] + dx, O[1] + L[3 * a + b] + dy); L[3 * a + a] = x - O[0]; L[3 * a + b] = y - O[1]; }
      else if (part === 'Y') { const [x, y] = S(O[0] + L[3 * b + a] + dx, O[1] + L[3 * b + b] + dy); L[3 * b + a] = x - O[0]; L[3 * b + b] = y - O[1]; }
      else if (mode === 'move') { [t[a], t[b]] = S(O[0] + dx, O[1] + dy); }
      else {
        const a0 = Math.atan2(d.startW[1] - O[1], d.startW[0] - O[0]), a1 = Math.atan2(W[1] - O[1], W[0] - O[0]);
        if (mode === 'rotate') {
          let da = a1 - a0;
          if (snap > 0) { // the X arm's direction onto the grid's angles; the whole child turns with it
            const ax = Math.atan2(L[3 * a + b], L[3 * a + a]) + da, ax2 = snapAngle(grid, snap, ax);
            da += ax2 - ax;
          }
          const R = TriEditor.rotL(L, a, b, da); for (let k = 0; k < 9; k++) L[k] = R[k];
        } else {
          const r0 = Math.hypot(d.startW[0] - O[0], d.startW[1] - O[1]) || 1e-9;
          let s = Math.hypot(W[0] - O[0], W[1] - O[1]) / r0;
          if (snap > 0) { // the X arm's length onto the grid's spacing
            const len = Math.hypot(L[3 * a + a], L[3 * a + b]) * s, len2 = snapLength(grid, snap, len, GM);
            if (len > 0 && len2 !== len) s *= len2 / len;
          }
          for (let k = 0; k < 9; k++) L[k] *= s;
        }
      }
      this.apply(d.h.i, L, t);
      this.api.changed(false); this.draw();
    }
  }
  up(e, cancel) {
    const pt = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    try { this.cv.releasePointerCapture(e.pointerId); } catch (err) { }
    const d = this.drag;
    if (this.pointers.size === 0) {
      if (this.snapShow) { this.snapShow = null; this.draw(); }
      if ((d && d.moved && d.type === 'tri') || this.pendingFinal) { this.pendingFinal = false; this.drag = null; this.api.changed(true); }
      else if (d && !d.moved && !cancel && pt && d.type !== 'pinch' && e.pointerType !== 'mouse') {
        // double-tap fits (mouse uses dblclick)
        const now = performance.now();
        if (now - this.lastTap.t < 320 && Math.hypot(pt.x - this.lastTap.x, pt.y - this.lastTap.y) < 24) { this.lastTap.t = 0; this.fit(); }
        else this.lastTap = { t: now, x: pt.x, y: pt.y };
      }
      this.drag = null;
      if (this.api.idle) this.api.idle();
    } else if (this.pointers.size === 1 && d && d.type === 'pinch') {
      const [q] = [...this.pointers.values()];
      this.drag = { type: 'pan', start: [q.x, q.y], cx: triState.cx, cy: triState.cy, moved: false };
    }
  }
  wheel(e) {
    e.preventDefault();
    const p = this.local(e), k = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015));
    if (!this.drag) {
      const h = this.hit(p[0], p[1], false);
      if (h && h.i === this.api.sel() && h.part !== 'inv') { // scale the selected triangle about O
        const B = this.base(h.i);
        this.apply(h.i, B.L.map(v => v * k), B.t);
        this.api.changed(false); this.draw();
        clearTimeout(this.wheelT); this.wheelT = setTimeout(() => this.api.changed(true), 350);
        return;
      }
    }
    const W0 = this.s2w(...p);
    triState.ppu *= k;
    const W1 = this.s2w(...p);
    triState.cx += W0[0] - W1[0]; triState.cy += W0[1] - W1[1];
    this.draw();
  }
}

function inTri(P, a, b, c) {
  const s = (p1, p2, p3) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]);
  const d1 = s(P, a, b), d2 = s(P, b, c), d3 = s(P, c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}
