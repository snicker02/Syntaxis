// Syntaxis — solid mesher worker. MIT © 2026 Brad Stefanov (snicker02)
import { buildSolid } from './solid.js';

self.onmessage = e => {
  try {
    const r = buildSolid(e.data);
    self.postMessage({ ok: true, mesh: r }, [r.pos.buffer, r.nrm.buffer, r.col.buffer, r.idx.buffer]);
  } catch (err) {
    self.postMessage({ ok: false, error: String(err && err.message || err) });
  }
};
