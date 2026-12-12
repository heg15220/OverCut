/** RF-3D-01/02/03, RNF-02/03/04, §7.2. Retain the bytes in Cache
 * Storage, not 150 parsed scenes. The active viewer owns its GPU objects.
 */
import manifest from "../../data/atlasModels.json";
import { assetUrl } from "../assets/manifest";
import { gltfLoader, fetchCached } from "../assets/loader";
import { disposeTree } from "../studio";
import { applyNatureDetail } from "../circuitDetail/nature";
import { applyRoadDetail } from "../circuitDetail/road";
import { seededStream } from "../crowd/crowdModel";
import { atlasCrowd } from "./surroundings";
import { distantCrown } from "./surroundingsFlora";
import { foliageLOD } from "./surroundingsLayout";

const family = { prefix: "overcut-atlas-glb-", hash: manifest.hash };
const model = site => manifest.models[site.id];
export const atlasModelUrl = site => model(site) ? assetUrl(model(site).path, manifest) : null;

function release(scene) {
  scene.traverse(item => { if (item.isInstancedMesh) item.dispose(); });
  disposeTree(scene);
}

function restore(site, scene) {
  const road = scene.getObjectByName("atlas-road");
  const surroundings = scene.getObjectByName("atlas-surroundings");
  const { atlasId, stands } = scene.userData;
  if (atlasId !== site.id || !Array.isArray(stands) || !surroundings ||
      !road?.getObjectByName("atlas-terrain") ||
      !road.getObjectByName(site.surface === "dirt" ? "atlas-dirt" : "atlas-asphalt")) {
    throw new Error("Atlas model does not match route");
  }
  const context = { id: site.id, quality: "high", time: { value: 0 }, wetness: { value: 0 } };
  const finishes = {
    asphalt: "asphalt", dirt: "gravel", kerb: "kerb", paint: "paint", concrete: "runoff",
    shoulder: site.kind === "street" ? "runoff" : "gravel",
  };
  const lods = [];
  const random = seededStream("atlas-lod:" + site.id);
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.castShadow = !!mesh.userData.castShadow;
    mesh.receiveShadow = !!mesh.userData.receiveShadow;
    const mat = mesh.material;
    if (mat.map) mat.map.anisotropy = 8;
    const kind = mesh.name.slice(6);
    if (kind === "terrain") {
      const soil = site.landscape === "desert" || site.landscape === "urban";
      applyNatureDetail(mat, soil ? "soil" : "grass", context);
    }
    if (kind === "paint") Object.assign(mat, { polygonOffset: true, polygonOffsetUnits: -2, polygonOffsetFactor: -1 });
    if (finishes[kind]) applyRoadDetail(mat, finishes[kind], context);
    if (mesh.isInstancedMesh && ["palm", "conifer", "broad"].includes(kind)) {
      lods.push(foliageLOD(mesh, distantCrown(kind, random)));
    }
  });
  const crowd = atlasCrowd(site, stands);
  surroundings.add(crowd.group);
  surroundings.userData.update = (camera, elapsed) => {
    for (const update of lods) update(camera);
    crowd.advance(camera, elapsed);
  };
  surroundings.userData.dispose = () => {
    crowd.dispose();
    surroundings.remove(crowd.group);
  };
  return { road, surroundings };
}

export async function readAtlasModel(site, renderer, cancelled) {
  const url = atlasModelUrl(site);
  if (!url) return null;
  let timeout;
  try {
    const bytes = await Promise.race([
      fetchCached(url, { family }),
      new Promise(resolve => { timeout = setTimeout(() => resolve(null), 8000); }),
    ]);
    if (!bytes || bytes.byteLength !== model(site).bytes || cancelled()) return null;
    const { scene } = await gltfLoader(renderer).parseAsync(bytes, "");
    if (cancelled()) {
      release(scene);
      return null;
    }
    try {
      return restore(site, scene);
    } catch (error) {
      release(scene);
      throw error;
    }
  } finally {
    clearTimeout(timeout);
  }
}
