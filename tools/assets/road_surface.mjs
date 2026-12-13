// La superficie de la malla GLB de un circuito bajo un punto (RF-3D-03, RF-3D-05): rayos verticales contra los
// triángulos horizontales cerca de la spline, indexados por celdas de 2 m. La usan tools/assets/grid_height.mjs
// (medida) y tools/assets/road_profile.mjs (perfil transversal de la calzada para la vista).
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";

const CELL = 2;

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });

const mul = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

/** Triangles of the GLB near the road (within `margin` m of a spline point), indexed by 2 m cells in x/z. */
export const indexMesh = async (file, points, margin = 30, support = null, onlyNode = null) => {
  const doc = await io.read(file);
  const near = new Set();
  const key = (i, j) => i * 100003 + j;
  const r = Math.ceil(margin / CELL);
  let lowY = Infinity;
  let highY = -Infinity;
  points.forEach(([x, y, z]) => {
    lowY = Math.min(lowY, y);
    highY = Math.max(highY, y);
    const i0 = Math.floor(x / CELL);
    const j0 = Math.floor(z / CELL);
    for (let di = -r; di <= r; di += 1) for (let dj = -r; dj <= r; dj += 1) near.add(key(i0 + di, j0 + dj));
  });
  const cells = new Map();
  const tris = [];
  for (const node of doc.getRoot().listNodes()) {
    if (onlyNode && node.getName() !== onlyNode) continue;
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue;
      const pos = prim.getAttribute("POSITION");
      if (!pos) continue;
      const count = pos.getCount();
      const world = new Float64Array(count * 3);
      const e = [];
      for (let v = 0; v < count; v += 1) {
        pos.getElement(v, e);
        const w = mul(m, e[0], e[1], e[2]);
        world[v * 3] = w[0];
        world[v * 3 + 1] = w[1];
        world[v * 3 + 2] = w[2];
      }
      const idx = prim.getIndices();
      const n = idx ? idx.getCount() : count;
      for (let t = 0; t + 2 < n; t += 3) {
        const a = (idx ? idx.getScalar(t) : t) * 3;
        const b = (idx ? idx.getScalar(t + 1) : t + 1) * 3;
        const c = (idx ? idx.getScalar(t + 2) : t + 2) * 3;
        const ys = [world[a + 1], world[b + 1], world[c + 1]];
        if (Math.max(...ys) < lowY - 25 || Math.min(...ys) > highY + 25) continue;
        // Facing up or down (winding varies): walls never carry a wheel.
        const ux = world[b] - world[a];
        const uy = world[b + 1] - world[a + 1];
        const uz = world[b + 2] - world[a + 2];
        const vx = world[c] - world[a];
        const vy = world[c + 1] - world[a + 1];
        const vz = world[c + 2] - world[a + 2];
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        const len = Math.hypot(nx, ny, nz);
        if (!(len > 0) || Math.abs(ny) / len < 0.5) continue;
        const id = tris.length;
        if (support) support.add(world[a], world[a + 1], world[a + 2], world[b], world[b + 1], world[b + 2], world[c], world[c + 1], world[c + 2]);
        tris.push([world[a], world[a + 1], world[a + 2], world[b], world[b + 1], world[b + 2], world[c], world[c + 1], world[c + 2]]);
        const i0 = Math.floor(Math.min(world[a], world[b], world[c]) / CELL);
        const i1 = Math.floor(Math.max(world[a], world[b], world[c]) / CELL);
        const j0 = Math.floor(Math.min(world[a + 2], world[b + 2], world[c + 2]) / CELL);
        const j1 = Math.floor(Math.max(world[a + 2], world[b + 2], world[c + 2]) / CELL);
        if ((i1 - i0 + 1) * (j1 - j0 + 1) > 250000) continue;
        for (let i = i0; i <= i1; i += 1)
          for (let j = j0; j <= j1; j += 1) {
            const k = key(i, j);
            if (!near.has(k)) continue;
            let list = cells.get(k);
            if (!list) cells.set(k, (list = []));
            list.push(id);
          }
      }
    }
  }
  /** Heights of the mesh under (x, z). */
  const hits = (x, z) => {
    const list = cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || [];
    const out = [];
    for (const id of list) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = tris[id];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-12) continue;
      const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
      const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      const l3 = 1 - l1 - l2;
      if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) continue;
      out.push(l1 * ay + l2 * by + l3 * cy);
    }
    return out;
  };
  return { hits, triangles: tris.length };
};

export const surfaceNear = (mesh, x, z, ref, window = 3) => {
  let best = null;
  for (const y of mesh.hits(x, z)) if (Math.abs(y - ref) <= window && (best === null || Math.abs(y - ref) < Math.abs(best - ref))) best = y;
  return best;
};
