// RF-3D-02 RNF-02. Simplify mapped footprints to oriented blocks aligned
// with their longest facade. Use render_height, never infer from the DEM.
import fs from "node:fs";
import { VectorTile, classifyRings } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { buildingTiles } from "./maps.mjs";
import { projection } from "./elevation.mjs";

export function buildings(site, points) {
  // Exclude demolished and temporary indoor venues from modern mapping.
  if ([43, 74, 84, 114, 116, 130, 136, 145, 229, 231, 240, 242].includes(site.id)) return [];
  const { local } = projection(site);
  const blocks = [];
  const samples = points.filter((_, i) => !(i % 8));
  for (const { file, x, y, z } of buildingTiles(site, points)) {
    const layer = new VectorTile(new Pbf(fs.readFileSync(file))).layers.building;
    if (!layer) continue;
    for (let i = 0; i < layer.length; i++) {
      const f = layer.feature(i),
        h = f.properties.render_height;
      if (f.type !== 3 || !h || f.properties.hide_3d || f.properties.render_min_height > 0) continue;
      // Vector tiles group hundreds of disjoint polygons with the same
      // attributes in one feature. Keep the exterior of each polygon.
      for (const [ring] of classifyRings(f.loadGeometry())) {
        if (ring.length < 4 || ring.some((p) => p.x <= 0 || p.y <= 0 || p.x >= f.extent || p.y >= f.extent))
          continue;
        let yaw = 0,
          max = 0;
        const coords = ring.map((p) => {
          const u = (x + p.x / f.extent) / 2 ** z,
            v = (y + p.y / f.extent) / 2 ** z;
          return local([360 * u - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180) / Math.PI]);
        });
        for (let j = 1; j < coords.length; j++) {
          const dx = coords[j][0] - coords[j - 1][0],
            dz = coords[j][1] - coords[j - 1][1];
          const d = dx * dx + dz * dz;
          if (d > max) {
            max = d;
            yaw = -Math.atan2(dz, dx);
          }
        }
        const c = Math.cos(yaw),
          s = Math.sin(yaw);
        const u = coords.map(([a, b]) => a * c - b * s),
          v = coords.map(([a, b]) => a * s + b * c);
        const width = Math.max(...u) - Math.min(...u),
          depth = Math.max(...v) - Math.min(...v);
        if (Math.min(width, depth) < 4 || Math.max(width, depth) > 240) continue;
        const a = Math.min(...u) + width / 2,
          b = Math.min(...v) + depth / 2;
        const px = c * a + s * b,
          pz = -s * a + c * b;
        let d = Infinity;
        for (const [x, , z] of samples) d = Math.min(d, (px - x) ** 2 + (pz - z) ** 2);
        if (d > 250 ** 2) continue;
        blocks.push({
          score: d / (1 + h / 40),
          values: [
            Math.round(px),
            Math.round(pz),
            Math.round(yaw * 1000) / 1000,
            Math.round(width),
            Math.round(depth),
            h,
          ],
        });
      }
    }
  }
  return blocks
    .sort((a, b) => a.score - b.score)
    .slice(0, 320)
    .map((o) => o.values);
}
