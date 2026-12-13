/**
 * RF-3D-02/03/04, RF-SIM-10/11, RNF-02/05/07, SRS §7.2.
 * Attach the simulation's lap × lateral field to surveyed road vertices.
 * Two roads at the same XZ can belong to very different parts of a lap.
 * Preserve the GLB and the save's path. Only material attributes change.
 */
import * as THREE from "three";
import { gridOf, lineAt } from "../../engine/trackData";
import { enableWetSurface, patchWetShader, puddleField, sectorCoordOf } from "../rain/wetSurface";
import { framesFor } from "./roadTerrain";
import { extendGridPaint, ribbonFrames, visitRoadSections } from "./road";
import { applyUsage } from "./usage";

const names = ["aOcLat", "aOcLine", "aOcSector", "aOcLowL", "aOcLowR", "aOcLap", "aAtBend"];

// A 3D metre of inclined ribbon is not a metre on the saved XZ path.
// Convert by station, proportionally inside each individual segment.
export function roadCoordinates(site, circuit, road, slots) {
  const frames = framesFor(site);
  const visible = ribbonFrames(site, frames);
  extendGridPaint(site, road, slots, { frames, visible });
  const n = frames.length - 1;
  const { distShare } = circuit;
  const field = puddleField({ ...circuit, elevation: site.points.map(p => p[1]) });
  const batches = new Map();
  const stride = names.length;
  const strip = (name, section, period, rows = visible) => {
    const mesh = road.getObjectByName("atlas-" + name);
    if (!mesh?.geometry.attributes.position || !mesh.material?.isMeshStandardMaterial) return;
    if (!batches.has(name)) {
      const count = mesh.geometry.attributes.position.count;
      batches.set(name, { mesh, values: new Float32Array(count * stride), index: 0 });
    }
    const batch = batches.get(name);
    let i = 0;
    // Tiny boxes near the end of the lap do not need a full forward scan.
    if (rows !== visible && rows[0].distance > frames[n].distance / 2) {
      i = n - 1;
      while (i > 0 && rows[0].distance < frames[i].distance) i--;
    }
    rows.forEach((f, row) => {
      while (i < n - 1 && f.distance >= frames[i + 1].distance) i++;
      const a = frames[i], b = frames[i + 1];
      const t = (f.distance - a.distance) / (b.distance - a.distance || 1);
      const share = distShare[i] + (distShare[i + 1] - distShare[i]) * t;
      const line = lineAt(circuit, share).line;
      const low = arr => arr[i] + (arr[(i + 1) % n] - arr[i]) * t;
      const sector = sectorCoordOf(share, circuit.sectors);
      const left = low(field.left), right = low(field.right);
      const bend = a.bend + (b.bend - a.bend) * t;
      for (const [offset] of section(f, row)) {
        const { values } = batch;
        const k = batch.index;
        values[k] = offset;
        values[k + 1] = line;
        values[k + 2] = sector;
        values[k + 3] = left;
        values[k + 4] = right;
        values[k + 5] = share;
        values[k + 6] = bend;
        batch.index += stride;
      }
    });
  };
  visitRoadSections(site, visible, road, strip);
  const materials = new Map();
  // A stale export must never sample another lane or another surface's
  // attributes. Keep its original dry material if its topology differs.
  const valid = new Set();
  const invalid = new Set();
  for (const { mesh, values, index } of batches.values()) {
    if (index && index === values.length) valid.add(mesh.material);
    else invalid.add(mesh.material);
  }
  for (const [kind, { mesh, values }] of batches) {
    if (!valid.has(mesh.material) || invalid.has(mesh.material)) continue;
    const buffer = new THREE.InterleavedBuffer(values, stride);
    names.forEach((name, k) => mesh.geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 1, k)));
    if (!materials.has(mesh.material)) materials.set(mesh.material, kind);
  }
  return materials;
}

// Share one small GPU texture and one upload per weather sample. All the
// materials are owned by this single race and released with the GLB.
function shareFilm(material, uniforms) {
  const prior = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    prior.call(material, shader, renderer);
    patchWetShader(shader, uniforms);
  };
  material.customProgramCacheKey = () => key + "|atlas-film";
  material.needsUpdate = true;
}

export function raceSurface(site, circuit, road, slots) {
  const batches = roadCoordinates(site, circuit, road, slots);
  const grid = gridOf(circuit);
  let film;
  for (const [material, kind] of batches) {
    if (film) shareFilm(material, film.uniforms);
    else film = enableWetSurface(material);
    if (kind === "asphalt" || kind === "dirt") applyUsage(material, kind, circuit, grid, slots);
  }
  return site.id === 74 ? null : film;
}
