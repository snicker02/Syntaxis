// Syntaxis — progressive 3D flame density renderer for chaos mode. MIT © 2026 Brad Stefanov (snicker02)
// Points from the chaos game are projected through the camera and splatted (bilinear) into a
// float histogram (rgb·w, w). Tone mapping is the flame recipe: log density → alpha, gamma, vibrancy.

export class Flame {
  constructor() { this.w = 0; this.h = 0; this.H = null; this.samples = 0; this.buf = new Float32Array(6 * 16384); }

  reset(w, h) {
    if (w !== this.w || h !== this.h || !this.H) { this.w = w; this.h = h; this.H = new Float32Array(w * h * 4); }
    else this.H.fill(0);
    this.samples = 0;
  }

  get spp() { return this.samples / Math.max(1, this.w * this.h); }

  // Run the iterator for up to `ms` milliseconds (or `maxPts` points).
  run(iter, cam, opt, ms = 12, maxPts = Infinity) {
    const t0 = performance.now();
    const VP = cam.VP, W = this.w, Hh = this.h, H = this.H, buf = this.buf;
    const fade = opt.depthFade || 0, near0 = cam.dc - cam.radius, span = 2 * cam.radius;
    let done = 0;
    while (done < maxPts && performance.now() - t0 < ms) {
      const n = iter.fill(Math.min(16384, maxPts - done), buf);
      if (!n) break;
      for (let i = 0; i < n; i++) {
        const o = i * 6, x = buf[o], y = buf[o + 1], z = buf[o + 2];
        const cw = VP[3] * x + VP[7] * y + VP[11] * z + VP[15];
        if (cw <= 1e-6) continue;
        const sx = ((VP[0] * x + VP[4] * y + VP[8] * z + VP[12]) / cw * 0.5 + 0.5) * W - 0.5;
        const sy = (0.5 - (VP[1] * x + VP[5] * y + VP[9] * z + VP[13]) / cw * 0.5) * Hh - 0.5;
        if (sx < 0 || sy < 0 || sx >= W - 1 || sy >= Hh - 1) continue;
        let wgt = 1;
        if (fade > 0) wgt = Math.exp(-fade * Math.max(0, cw - near0) / span);
        const fx = sx | 0, fy = sy | 0, tx = sx - fx, ty = sy - fy;
        const r = buf[o + 3] * wgt, g = buf[o + 4] * wgt, b = buf[o + 5] * wgt;
        let q = (fy * W + fx) * 4, k = (1 - tx) * (1 - ty);
        H[q] += r * k; H[q + 1] += g * k; H[q + 2] += b * k; H[q + 3] += wgt * k;
        q += 4; k = tx * (1 - ty);
        H[q] += r * k; H[q + 1] += g * k; H[q + 2] += b * k; H[q + 3] += wgt * k;
        q += W * 4 - 4; k = (1 - tx) * ty;
        H[q] += r * k; H[q + 1] += g * k; H[q + 2] += b * k; H[q + 3] += wgt * k;
        q += 4; k = tx * ty;
        H[q] += r * k; H[q + 1] += g * k; H[q + 2] += b * k; H[q + 3] += wgt * k;
      }
      done += n;
    }
    this.samples += done;
    return done;
  }

  // Tone map into RGBA8 (row 0 = top). bgTop/bgBot are [r,g,b] 0..1.
  tone(out, opt, bgTop, bgBot) {
    const W = this.w, Hh = this.h, H = this.H;
    const spp = Math.max(1e-6, this.spp);
    const bright = opt.flameBright ?? 1, gamma = Math.max(0.2, opt.flameGamma ?? 2.2), vib = opt.flameVib ?? 1;
    const ref = Math.log(1 + 40);
    const ig = 1 / gamma;
    for (let y = 0; y < Hh; y++) {
      const t = 1 - y / Math.max(1, Hh - 1);
      const br = bgBot[0] + (bgTop[0] - bgBot[0]) * t, bg = bgBot[1] + (bgTop[1] - bgBot[1]) * t, bb = bgBot[2] + (bgTop[2] - bgBot[2]) * t;
      for (let x = 0; x < W; x++) {
        const q = (y * W + x) * 4, a = H[q + 3];
        let r = br, g = bg, b = bb;
        if (a > 0) {
          const dens = a / spp;
          let al = Math.min(1, bright * Math.log(1 + dens) / ref);
          const ga = Math.pow(al, ig);
          const cr = H[q] / a, cg = H[q + 1] / a, cb = H[q + 2] / a;
          // vibrancy: gamma on alpha (vivid) vs gamma per channel (washed)
          const pr = Math.pow(Math.min(1, cr * al), ig), pg = Math.pow(Math.min(1, cg * al), ig), pb = Math.pow(Math.min(1, cb * al), ig);
          const fr = cr * ga * vib + pr * (1 - vib), fg = cg * ga * vib + pg * (1 - vib), fb = cb * ga * vib + pb * (1 - vib);
          r = fr + r * (1 - ga); g = fg + g * (1 - ga); b = fb + b * (1 - ga);
        }
        out[q] = r * 255; out[q + 1] = g * 255; out[q + 2] = b * 255; out[q + 3] = 255;
      }
    }
    return out;
  }
}
