// RF-3D-02/03 RNF-02. Rasterise polygon rings together (even-odd rule
// preserves islands and courtyards). Store row runs instead of web tiles.
import fs from "node:fs";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { tiles } from "./maps.mjs";
import { projection } from "./elevation.mjs";

const types = {
  wood: 1,
  forest: 1,
  grass: 2,
  meadow: 2,
  farmland: 3,
  farm: 3,
  commercial: 4,
  industrial: 4,
  residential: 4,
  railway: 4,
  retail: 4,
  sand: 5,
  rock: 5,
  scrub: 6,
  wetland: 6,
};
const size = 256;
function paint(data, rings, category) {
  const hits = new Map();
  for (const ring of rings) {
    let [a, b] = ring.at(-1);
    for (const [x, y] of ring) {
      const start = Math.max(0, Math.ceil(Math.min(y, b))),
        end = Math.min(size, Math.ceil(Math.max(y, b)));
      for (let j = start; j < end; j++) {
        if (!hits.has(j)) hits.set(j, []);
        hits.get(j).push(a + ((x - a) * (j - b)) / (y - b));
      }
      a = x;
      b = y;
    }
  }
  for (const [row, xs] of hits) {
    xs.sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i += 2) {
      const lo = Math.max(0, Math.ceil(xs[i - 1])),
        hi = Math.min(size, Math.ceil(xs[i]));
      if (hi > lo) data.fill(category, row * size + lo, row * size + hi);
    }
  }
}

export function cover(site, terrain) {
  const { local } = projection(site);
  const buffer = new Uint8Array(size * size);
  const scale = (size - 1) / ((terrain.n - 1) * terrain.step);
  const sources = tiles(site).map(({ x, y, z, file }) => {
    const bin = fs.readFileSync(file);
    const layers = new VectorTile(new Pbf(bin)).layers;
    return { x, y, z, layers };
  });
  for (const name of ["landuse", "landcover", "building", "water"]) {
    for (const { x, y, z, layers } of sources) {
      const layer = layers[name];
      if (!layer) continue;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i);
        if (f.type !== 3) continue;
        const category = name === "water" ? 7 : name === "building" ? 8 : types[f.properties.class];
        if (!category) continue;
        const rings = f.loadGeometry().map((ring) =>
          ring.map((p) => {
            const u = (x + p.x / f.extent) / 2 ** z,
              v = (y + p.y / f.extent) / 2 ** z;
            const [a, b] = local([
              u * 360 - 180,
              (Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180) / Math.PI,
            ]);
            return [(a - terrain.x) * scale, (b - terrain.z) * scale];
          }),
        );
        paint(buffer, rings, category);
      }
    }
  }
  const runs = [];
  for (let i = 0; i < buffer.length; ) {
    let end = i + 1;
    while (buffer[end] === buffer[i]) end++;
    runs.push((end - i) * 10 + buffer[i]);
    i = end;
  }
  return runs;
}
