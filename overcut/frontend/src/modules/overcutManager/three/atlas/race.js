// RF-3D-02/03. The atlas renderer and simulator share sample order and right-positive bank.
import { loadSite } from "../../components/atlas/atlasData";
import { readAtlasModel } from "./models";
import { raceSurface } from "./roadFilm";
import { pitSurface } from "./pitSurface";

export function atlasSurface(circuit, points) {
  const { distShare } = circuit;
  const slopes = points.map(p => Math.tan((p[3] || 0) * Math.PI / 180));
  return (progress, lateral = 0) => {
    const s = progress - Math.floor(progress);
    let lo = 0;
    let hi = distShare.length - 1;
    while (hi > lo + 1) {
      const mid = (lo + hi) >> 1;
      if (distShare[mid] <= s) lo = mid;
      else hi = mid;
    }
    const f = (s - distShare[lo]) / (distShare[hi] - distShare[lo] || 1);
    const next = hi % points.length;
    return (points[lo][1] + lateral * slopes[lo]) * (1 - f) + (points[next][1] + lateral * slopes[next]) * f;
  };
}

export async function loadAtlasRace(circuit, renderer, cancelled, gridSize = 0, multisampled = false) {
  const site = await loadSite(circuit.atlasId);
  if (cancelled() || site.points.length !== circuit.points.length) return null;
  // Same vertex count does not guarantee that the start line or direction
  // is the same. Never put a car from an old replay on the wrong embankment.
  if (site.points.some(([x, , z], i) => Math.hypot(
    circuit.points[i].x - x, circuit.points[i].y - z,
  ) > 0.1)) return null;
  const model = await readAtlasModel(site, renderer, cancelled, {
    multisampled,
    prepareRoad: road => raceSurface(site, circuit, road, gridSize),
  });
  if (!model) return null;
  return { ...model, heightAt: atlasSurface(circuit, site.points),
    pitSurface: pitSurface(circuit, model.scene),
    // The visibility and tyre grids take [east, elevation, south] in
    // metres. The compact XZ decimetre stream is only for saved calendars.
    spline: { points: site.points.map(([x, y, z]) => [x, y, z]) } };
}
