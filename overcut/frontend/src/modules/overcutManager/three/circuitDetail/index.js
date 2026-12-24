/**
 * RF-3D-01/03/04, RF-SIM-11, RNF-02/03/04/07, SRS §7.2.
 * Each view owns its material hooks. GLTFLoader keeps the source meshes and
 * KTX2 images for the next preview or race. Never bake over a licensed atlas.
 */
import * as THREE from "three";
import tuning from "../../data/balance/circuit-detail.json";
import { enableWorldWet, worldMaskFor } from "../rain/worldWet";
import { applyRoadDetail, roadKind } from "./road";
import { applyNatureDetail, natureKind } from "./nature";
import { applyStructureDetail, structureKinds } from "./structures";
import { sepangFascia } from "./sepang";

function cloneSurface(source, lit) {
  if (!lit || !source.isMeshBasicMaterial) return source.clone();
  // Fuji was exported unlit. Its cutouts and vertex colours must survive
  // conversion before the road can receive shadows or reflect the sky.
  const material = new THREE.MeshStandardMaterial();
  THREE.Material.prototype.copy.call(material, source);
  material.color.copy(source.color);
  material.map = source.map;
  material.alphaMap = source.alphaMap;
  material.name = source.name;
  return material;
}

// Hidden authoring markers in the imported GLBs are rendered as solid
// cubes on the grid. Ranges are half-open in triangles, 12 per cube.
// Only drop those indices on the measured topology, never on a re-export.
const markers = {
  "austin-1": { name:"cota_pits_33", count:41871, hash:2913809134, ranges:[[4937,4937+31*12]] },
  "monza-6": { name:"logoansa_92", count:2412, hash:145385968, ranges:[[12,24],[28*12,31*12],[32*12,58*12]] },
};
function cleanGrid(node, marker) {
  const geometry = node.geometry;
  const indices = geometry.index?.array;
  if (node.material.name !== marker.name || indices?.length !== marker.count) return null;
  const hash = indices.reduce((h, i) => Math.imul(h ^ i, 16777619), 2166136261) >>> 0;
  if (hash !== marker.hash) return null;
  const clean = geometry.clone();
  let length = indices.length;
  for (let k=marker.ranges.length-1; k>=0; k--) {
    const [first,after] = marker.ranges[k];
    clean.index.array.copyWithin(first*3,after*3,length);
    length -= (after-first)*3;
  }
  clean.setIndex(new THREE.BufferAttribute(clean.index.array.slice(0,length), 1));
  node.geometry = clean;
  return clean;
}

export function detailCircuit(scene, { id, renderer, quality, circuit = null }) {
  const structures = structureKinds(id);
  const repaired = [];
  const copies = new Map();
  const maps = new Map();
  const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), tuning.anisotropy[quality]);
  const context = { id, quality, circuit, time: { value: 0 }, wetness: { value: 0 } };
  const batches = [];
  function copy(source) {
    if (copies.has(source)) return copies.get(source);
    const structure = structures.get(source.name);
    const nature = natureKind(source.name, id);
    const road = roadKind(source.name, id);
    const material = cloneSurface(source, structure || road || nature);
    copies.set(source, material);
    if (material.isMeshStandardMaterial) {
      batches.push({ material, structure, nature, road });
      // Cloning a sampler retains the compressed mip chain and texture
      // transform. A low-cost preview must not downgrade a running race.
      const map = material.map;
      if (map && map.anisotropy < anisotropy && (structure || road || nature)) {
        if (!maps.has(map)) {
          const sampler = map.clone();
          sampler.anisotropy = anisotropy;
          sampler.needsUpdate = true;
          maps.set(map, sampler);
        }
        material.map = maps.get(map);
      }
    }
    return material;
  }
  scene.traverse(node => {
    if (!node.isMesh) return;
    if (markers[id]) {
      const geometry = cleanGrid(node, markers[id]);
      if (geometry) repaired.push(geometry);
    }
    node.material = Array.isArray(node.material) ? node.material.map(copy) : copy(node.material);
  });
  const removeFascia = id === "sepang-1" && circuit ? sepangFascia(scene, anisotropy) : null;
  // Install the common film first. Its mask also locates the two tyre
  // paths on a dry track. Open water has a separate dielectric surface.
  const wet = circuit && enableWorldWet(
    batches.filter(batch => batch.nature !== "water").map(batch => batch.material),
    worldMaskFor(circuit)
  );
  for (const { material, structure, nature, road } of batches) {
    if (structure) applyStructureDetail(material, structure, context);
    if (road) applyRoadDetail(material, road, context);
    if (nature) applyNatureDetail(material, nature, context);
  }
  return {
    update(seconds, wetness, look) {
      context.time.value = seconds;
      context.wetness.value = wetness;
      wet?.update(look);
    },
    dispose() {
      wet?.dispose();
      removeFascia?.();
      repaired.forEach(geometry => geometry.dispose());
      copies.forEach(material => material.dispose());
      maps.forEach(sampler => sampler.dispose());
      context.finishMap?.dispose();
    },
  };
}
