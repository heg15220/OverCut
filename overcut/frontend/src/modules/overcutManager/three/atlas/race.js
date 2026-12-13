// RF-3D-02/03. The atlas renderer and simulator share sample order and right-positive bank.
import { loadSite } from "../../components/atlas/atlasData";
import manifest from "../../data/atlasModels.json";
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

async function matchingSite(circuit, cancelled) {
  const site = await loadSite(circuit.atlasId);
  if (cancelled() || site.points.length !== circuit.points.length) return null;
  // RF-SIM-12. A saved weekend can predate an infield survey even if
  // the racing line did not change. Keep that session on its own pit deck.
  const pit = circuit.pit;
  const current = manifest.models[site.id]?.survey?.pit;
  if (pit?.atlas && (pit.kind !== current?.kind || (pit.hash && pit.hash !== current?.hash))) return null;
  // Same vertex count does not guarantee that the start line or direction
  // is the same. Never put a car from an old replay on the wrong embankment.
  if (site.points.some(([x, , z], i) => Math.hypot(
    circuit.points[i].x - x, circuit.points[i].y - z,
  ) > 0.1)) return null;
  return site;
}

// RF-3D-01/02/03, RNF-02/04. Reuse the versioned bytes and camera LODs.
// The briefing needs neither a live crowd nor grid, tyre or pit simulation.
export async function loadAtlasPreview(circuit, renderer, cancelled) {
  const site = await matchingSite(circuit, cancelled);
  if (!site || cancelled()) return null;
  const model = await readAtlasModel(site, renderer, cancelled, { multisampled:true });
  if (!model) return null;
  return { ...model, spline:site, survey:manifest.models[site.id].survey };
}

export async function loadAtlasRace(circuit, renderer, cancelled, gridSize = 0, multisampled = false) {
  const site = await matchingSite(circuit, cancelled);
  if (!site || cancelled()) return null;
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
