// Frame-accurate video encoding: frames are rendered one by one (as slowly as they need, path traced included),
// encoded with WebCodecs and written into an MP4 (H.264) or WebM (VP9 / VP8) container built here — no libraries.
// Browsers without WebCodecs fall back to MediaRecorder, fed one frame at a time.

const u8 = a => new Uint8Array(a);
const be32 = v => u8([(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
const be16 = v => u8([(v >> 8) & 255, v & 255]);
const ascii = s => u8([...s].map(c => c.charCodeAt(0)));
function cat(parts) {
  let n = 0; for (const p of parts) n += p.length;
  const o = new Uint8Array(n); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o;
}

// ------------------------------------------------------------------ MP4 (ISO BMFF), one video track, one chunk
function box(type, ...parts) { const body = cat(parts); return cat([be32(8 + body.length), ascii(type), body]); }
const full = (type, ver, flags, ...parts) => box(type, u8([ver, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255]), ...parts);
const MATRIX = cat([0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000].map(be32));

function mp4(chunks, avcC, w, h, fps) {
  const ts = Math.round(fps * 1000), delta = 1000, n = chunks.length, dur = n * delta, durMs = Math.round(n * 1000 / fps);
  const ftyp = box('ftyp', ascii('isom'), be32(0x200), ascii('isom'), ascii('iso2'), ascii('avc1'), ascii('mp41'));
  let dataLen = 0; for (const c of chunks) dataLen += c.data.length;
  const mdatHead = cat([be32(8 + dataLen), ascii('mdat')]);
  const dataStart = ftyp.length + mdatHead.length;
  const avc1 = box('avc1',
    u8(6), be16(1), u8(16), be16(w), be16(h), be32(0x00480000), be32(0x00480000), be32(0), be16(1),
    u8(32), be16(0x18), be16(0xffff), box('avcC', avcC));
  const keys = []; chunks.forEach((c, i) => c.key && keys.push(i + 1));
  const stbl = box('stbl',
    full('stsd', 0, 0, be32(1), avc1),
    full('stts', 0, 0, be32(1), be32(n), be32(delta)),
    full('stss', 0, 0, be32(keys.length), ...keys.map(be32)),
    full('stsc', 0, 0, be32(1), be32(1), be32(n), be32(1)),
    full('stsz', 0, 0, be32(0), be32(n), ...chunks.map(c => be32(c.data.length))),
    full('stco', 0, 0, be32(1), be32(dataStart)));
  const minf = box('minf', full('vmhd', 0, 1, u8(8)), box('dinf', full('dref', 0, 0, be32(1), full('url ', 0, 1))), stbl);
  const mdia = box('mdia',
    full('mdhd', 0, 0, be32(0), be32(0), be32(ts), be32(dur), be16(0x55c4), be16(0)),
    full('hdlr', 0, 0, be32(0), ascii('vide'), u8(12), ascii('Syntaxis video\0')),
    minf);
  const tkhd = full('tkhd', 0, 3, be32(0), be32(0), be32(1), be32(0), be32(durMs), u8(8), be16(0), be16(0), be16(0), be16(0), MATRIX, be32(w << 16), be32(h << 16));
  const mvhd = full('mvhd', 0, 0, be32(0), be32(0), be32(1000), be32(durMs), be32(0x00010000), be16(0x0100), u8(10), MATRIX, u8(24), be32(2));
  const moov = box('moov', mvhd, box('trak', tkhd, mdia));
  return new Blob([ftyp, mdatHead, ...chunks.map(c => c.data), moov], { type: 'video/mp4' });
}

// ------------------------------------------------------------------ WebM (Matroska subset)
const ebmlId = id => { const b = []; while (id > 0) { b.unshift(id & 255); id = Math.floor(id / 256); } return u8(b); };
const vsize = n => { const b = new Uint8Array(8); b[0] = 1; for (let i = 7; i >= 1; i--) { b[i] = n % 256; n = Math.floor(n / 256); } return b; };
const el = (id, ...parts) => { const body = cat(parts); return cat([ebmlId(id), vsize(body.length), body]); };
const uint = (id, v) => { const b = []; do { b.unshift(v % 256); v = Math.floor(v / 256); } while (v > 0); return el(id, u8(b)); };
const str = (id, s) => el(id, ascii(s));
const f64 = (id, v) => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, v); return el(id, b); };

function webm(chunks, codec, w, h, fps) {
  const head = el(0x1A45DFA3, uint(0x4286, 1), uint(0x42F7, 1), uint(0x42F2, 4), uint(0x42F3, 8), str(0x4282, 'webm'), uint(0x4287, 4), uint(0x4285, 2));
  const durMs = chunks.length * 1000 / fps;
  const info = el(0x1549A966, uint(0x2AD7B1, 1000000), f64(0x4489, durMs), str(0x4D80, 'Syntaxis'), str(0x5741, 'Syntaxis'));
  const tracks = el(0x1654AE6B, el(0xAE, uint(0xD7, 1), uint(0x73C5, 1), uint(0x9C, 0), uint(0x83, 1), str(0x86, codec), el(0xE0, uint(0xB0, w), uint(0xBA, h))));
  const clusters = []; let cur = null, base = 0;
  chunks.forEach((c, i) => {
    const t = Math.round(i * 1000 / fps);
    if (!cur || c.key || t - base > 30000) { if (cur) clusters.push(el(0x1F43B675, ...cur)); cur = [uint(0xE7, t)]; base = t; }
    const rel = t - base, hdr = u8([0x81, (rel >> 8) & 255, rel & 255, c.key ? 0x80 : 0]);
    cur.push(el(0xA3, hdr, c.data));
  });
  if (cur) clusters.push(el(0x1F43B675, ...cur));
  return new Blob([head, el(0x18538067, info, tracks, ...clusters)], { type: 'video/webm' });
}

// ------------------------------------------------------------------ encoder
const even = v => Math.max(2, v & ~1);
async function pickConfig(format, w, h, fps, bitrate) {
  const list = format === 'mp4' ? ['avc1.640034', 'avc1.4D0034', 'avc1.640033', 'avc1.42E034', 'avc1.42E01F'] : ['vp09.00.41.08', 'vp09.00.40.08', 'vp8'];
  for (const codec of list) {
    const cfg = { codec, width: w, height: h, bitrate, framerate: fps, latencyMode: 'quality' };
    if (format === 'mp4') cfg.avc = { format: 'avc' };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch (e) { /* next */ }
  }
  return null;
}
export const webCodecs = () => typeof VideoEncoder === 'function' && typeof VideoFrame === 'function';
export function canRecord(format) {
  if (webCodecs()) return true;
  return typeof MediaRecorder === 'function' && MediaRecorder.isTypeSupported(format === 'mp4' ? 'video/mp4' : 'video/webm');
}

// Encode `count` frames into each of `formats` ('mp4', 'webm'). drawFrame(i) must leave frame i on `canvas`
// (a 2D canvas of size w × h). With WebCodecs every format is encoded in the same pass, so each frame renders once.
// onProgress(i, count, format); cancelled() → stop early. Resolves to { mp4: Blob, webm: Blob }, or null when cancelled.
export async function encodeVideos({ formats, w, h, fps, count, canvas, drawFrame, onProgress, cancelled, bitrate }) {
  w = even(w); h = even(h);
  bitrate = bitrate || Math.round(Math.min(60e6, w * h * fps * 0.2));
  const out = {}, wc = [], rest = [];
  for (const f of formats) {
    const cfg = webCodecs() ? await pickConfig(f, w, h, fps, bitrate) : null;
    if (cfg) wc.push({ f, cfg }); else rest.push(f);
  }
  if (wc.length) {
    const r = await encodeWC(wc, { w, h, fps, count, canvas, drawFrame, onProgress, cancelled });
    if (!r) return null; Object.assign(out, r);
  }
  for (const f of rest) {
    const blob = await encodeMR({ format: f, w, h, fps, count, canvas, drawFrame, onProgress, cancelled, bitrate });
    if (!blob) return null; out[f] = blob;
  }
  return out;
}

async function encodeWC(list, { w, h, fps, count, canvas, drawFrame, onProgress, cancelled }) {
  let err = null;
  const sinks = list.map(({ f, cfg }) => {
    const k = { f, cfg, chunks: [], desc: null };
    k.enc = new VideoEncoder({
      output: (c, meta) => {
        const data = new Uint8Array(c.byteLength); c.copyTo(data);
        k.chunks.push({ data, key: c.type === 'key' });
        const d = meta && meta.decoderConfig && meta.decoderConfig.description;
        if (d && !k.desc) k.desc = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0));
      },
      error: e => { err = e; },
    });
    k.enc.configure(cfg);
    return k;
  });
  const us = 1e6 / fps, gop = Math.max(1, Math.round(fps * 2)), label = list.map(x => x.f).join(' + ');
  for (let i = 0; i < count; i++) {
    if (err) throw err;
    if (cancelled && cancelled()) { for (const k of sinks) k.enc.close(); return null; }
    await drawFrame(i);
    if (cancelled && cancelled()) { for (const k of sinks) k.enc.close(); return null; }
    const vf = new VideoFrame(canvas, { timestamp: Math.round(i * us), duration: Math.round(us) });
    for (const k of sinks) k.enc.encode(vf, { keyFrame: i % gop === 0 });
    vf.close();
    while (sinks.some(k => k.enc.encodeQueueSize > 3)) await new Promise(r => setTimeout(r, 4));
    if (onProgress) onProgress(i + 1, count, label);
  }
  const out = {};
  for (const k of sinks) {
    await k.enc.flush(); k.enc.close();
    if (err) throw err;
    if (k.f === 'mp4') {
      if (!k.desc) throw new Error('The H.264 encoder gave no decoder configuration.');
      out.mp4 = mp4(k.chunks, k.desc, w, h, fps);
    } else out.webm = webm(k.chunks, k.cfg.codec.startsWith('vp09') ? 'V_VP9' : 'V_VP8', w, h, fps);
  }
  return out;
}

// Fallback: MediaRecorder on a capture stream, one requested frame per rendered frame, paced at the frame rate.
async function encodeMR({ format, w, h, fps, count, canvas, drawFrame, onProgress, cancelled, bitrate }) {
  const types = format === 'mp4' ? ['video/mp4;codecs=avc1', 'video/mp4'] : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const type = typeof MediaRecorder === 'function' && types.find(t => MediaRecorder.isTypeSupported(t));
  if (!type) throw new Error(`This browser can't record ${format.toUpperCase()} video.`);
  // MediaRecorder needs a canvas it can stream from; copy each frame onto a 2D canvas of the right size
  const out = document.createElement('canvas'); out.width = w; out.height = h; const cx = out.getContext('2d');
  const stream = out.captureStream(0), track = stream.getVideoTracks()[0];
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: bitrate });
  const parts = []; rec.ondataavailable = e => e.data.size && parts.push(e.data);
  const stopped = new Promise(r => { rec.onstop = r; });
  rec.start();
  const ms = 1000 / fps; let t0 = performance.now();
  for (let i = 0; i < count; i++) {
    if (cancelled && cancelled()) { rec.stop(); await stopped; return null; }
    await drawFrame(i);
    cx.drawImage(canvas, 0, 0, w, h);
    const wait = t0 + i * ms - performance.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait)); else t0 -= wait;
    if (track.requestFrame) track.requestFrame();
    if (onProgress) onProgress(i + 1, count, format);
  }
  await new Promise(r => setTimeout(r, ms));
  rec.stop(); await stopped;
  return new Blob(parts, { type: type.split(';')[0] });
}
