// Syntaxis — path tracer BVH worker. MIT © 2026 Brad Stefanov (snicker02)
import { bvhFromInstances, bvhFromMesh } from './bvh.js';

self.onmessage = e => {
  const t0 = Date.now();
  try {
    const d = e.data;
    const r = d.kind === 'mesh' ? bvhFromMesh(d.mesh) : bvhFromInstances(d.groups, d.shapes);
    r.ms = Date.now() - t0; r.id = d.id;
    const items = r.items.slice(); // own buffer for transfer
    self.postMessage({ ok: true, id: d.id, nodes: r.nodes, nNodes: r.nNodes, items, nItems: r.nItems, nInst: r.nInst, roots: r.roots, skipped: r.skipped, ms: r.ms }, [r.nodes.buffer, items.buffer]);
  } catch (err) {
    self.postMessage({ ok: false, id: e.data && e.data.id, error: String(err && err.message || err) });
  }
};
