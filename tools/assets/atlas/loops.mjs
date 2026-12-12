// SRS §7.2 RF-3D-02. Join split centrelines by shared vertices, never by
// nearest endpoint (nearby roads can be at different levels).
import { projection } from "./elevation.mjs";
const dist = ([x, z], [a, b]) => Math.hypot(x - a, z - b);

export function loop(site, ways) {
  const { local } = projection(site);
  const nodes = new Map();
  function vertex(p) {
    const key = p[0].toFixed(6) + "," + p[1].toFixed(6);
    if (!nodes.has(key)) nodes.set(key, { id: nodes.size, p, xy: local(p), edges: new Map() });
    return nodes.get(key);
  }
  for (const way of ways) {
    let prev;
    for (const point of way) {
      const v = vertex(point);
      if (prev && v !== prev) {
        const d = dist(prev.xy, v.xy);
        prev.edges.set(v, d);
        v.edges.set(prev, d);
      }
      prev = v;
    }
  }
  const ends = Array.from(nodes.values()).filter((v) => v.edges.size < 2);
  while (ends.length) {
    const v = ends.pop();
    for (const w of v.edges.keys()) {
      w.edges.delete(v);
      if (w.edges.size === 1) ends.push(w);
    }
    v.edges.clear();
  }
  // Start only at junctions, except in components that are already loops.
  const seen = new Set(),
    seeds = [];
  for (const v of nodes.values()) {
    if (!v.edges.size) continue;
    if (v.edges.size > 2) seeds.push(v);
    if (seen.has(v)) continue;
    const stack = [v];
    let ring = true;
    while (stack.length) {
      const u = stack.pop();
      if (seen.has(u)) continue;
      seen.add(u);
      if (u.edges.size !== 2) ring = false;
      for (const w of u.edges.keys()) stack.push(w);
    }
    if (ring) seeds.push(v);
  }
  let best = null,
    score = Infinity,
    budget = 1500000;
  const path = [];
  seen.clear();
  function inspect(length) {
    if (path.length < 6) return;
    let cost = Math.abs(length / site.length - 1);
    if (cost >= score) return;
    for (let i = 0; i < path.length; i++) {
      const a = path[(i + path.length - 1) % path.length].xy,
        b = path[i].xy,
        c = path[(i + 1) % path.length].xy;
      const cosine =
        ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) / (dist(a, b) * dist(b, c));
      if (cosine < 0.3) cost += (0.3 - cosine) * 0.16;
    }
    if (cost < score) {
      score = cost;
      best = path.map((v) => v.p);
    }
  }
  for (const start of seeds) {
    function visit(v, length) {
      if (--budget < 0 || length > site.length * 1.25) return;
      seen.add(v);
      path.push(v);
      for (const [w, d] of v.edges) {
        if (w === start && path.length > 2) inspect(length + d);
        if (!seen.has(w) && (w.edges.size === 2 || w.id >= start.id)) visit(w, length + d);
      }
      seen.delete(v);
      path.pop();
    }
    visit(start, 0);
  }
  return best;
}
