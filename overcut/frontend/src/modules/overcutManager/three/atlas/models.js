/** RF-3D-01/02/03, RNF-02/03/04, §7.2. Retain the bytes in Cache
 * Storage, not 150 parsed scenes. The active viewer owns its GPU objects.
 */
import manifest from "../../data/atlasModels.json";
import { assetUrl } from "../assets/manifest";
import { gltfLoader, fetchCached } from "../assets/loader";
import { disposeTree } from "../studio";
import { applyNatureDetail } from "../circuitDetail/nature";
import { applyRoadDetail } from "../circuitDetail/road";
import { applyStructureDetail } from "../circuitDetail/structures";
import { seededStream } from "../crowd/crowdModel";
import { atlasCrowd } from "./surroundings";
import { distantCrown } from "./surroundingsFlora";
import { foliageLOD } from "./surroundingsLayout";
import { canopyLOD } from "./canopyLOD";
import { applyFacadeDetail } from "./facadeDetail";
import { applySurveyGround } from "./terrainDetail";

const family = { prefix: "overcut-atlas-glb-", hash: manifest.hash };
const model = site => manifest.models[site.id];
// Only known physical batches. Keep translucent wire, timing signs, painted
// sponsor panels and the separate glass/roof materials on their own shaders.
const protection = new Map([
  ["wall-units", "wall"], ["concrete", "wall"], ["fence-steel", "metal"],
  ["steel", "metal"], ["stand-steel", "metal"], ["tyre-barrier", "tyres"],
  ["stand-base", "wall"], ["foam-barrier", "mixed"],
]);
export const atlasModelUrl = site => model(site) ? assetUrl(model(site).path, manifest) : null;

function release(scene) {
  scene.traverse(item => { if (item.isInstancedMesh) item.dispose(); });
  disposeTree(scene);
}

function restore(site, scene, race) {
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
    asphalt: "asphalt", dirt: "gravel", kerb: "kerb", paint: "paint", concrete: "runoff", runoff: "runoff", sidewalk: "runoff", gravel: "gravel",
    access: "asphalt", "lane-markers": "paint",
    "pit-lane": site.surface === "dirt" && ![79, 91].includes(site.id) ? "gravel" : "asphalt", "pit-paint": "paint",
  };
  const film = race?.prepareRoad?.(road);
  const lods = [];
  const projected = [], ground = [], crowns = [];
  const structures = new Set();
  const random = seededStream("atlas-lod:" + site.id);
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.castShadow = !!mesh.userData.castShadow;
    mesh.receiveShadow = !!mesh.userData.receiveShadow;
    const mat = mesh.material;
    if (mat.map) mat.map.anisotropy = 8;
    const kind = mesh.name.slice(6);
    if (site.kind !== "street" && protection.has(kind) && mat.isMeshStandardMaterial && !structures.has(mat)) {
      applyStructureDetail(mat, protection.get(kind), context);
      structures.add(mat);
    }
    // The live start rig replaces only the passive timing panel.
    if (site.id === 37 && race && (kind === "rudskogen-finish" || kind === "rudskogen-name"))
      mesh.visible = false;
    if (kind === "water" || kind === "chicago-water") applyNatureDetail(mat, "water", context);
    if (kind === "hills") mesh.userData.cameraCutaway = true;
    if (["broad", "palm", "conifer", "hedge"].includes(kind)) applyNatureDetail(mat, "foliage", context);
    if (kind === "turf") applyNatureDetail(mat, "grass", context);
    if (kind === "wire" || kind === "fence-mesh") mat.alphaToCoverage = !race || !!race.multisampled;
    applyFacadeDetail(mesh, context);
    // At Oran Park, thin hangers above the upper lane would fill the only
    // opening in the camera grid. Keep both decks and arches as occluders.
    if (site.id === 116 && kind === "crossover-ties") mesh.userData.cameraCutaway = true;
    if (kind === "expo-lamps" || kind === "venue-lights") {
      mat.emissive.set(0xffefd1);
      mat.emissiveIntensity = 1.15;
    }
    // Street venues: luminaires, and a lining that no daylight reaches.
    if (kind === "street-lamps") {
      mat.emissive.set(0xfff0cf);
      mat.emissiveIntensity = 0.9;
    }
    if (kind === "tunnel") {
      mat.emissive.set(0xffdfb0);
      mat.emissiveIntensity = 0.16;
      mesh.userData.cameraCutaway = true;
    }
    if (site.id === 74 && ["expo-ceiling", "expo-truss", "expo-lamps"].includes(kind)) {
      // The race is indoors. Cut away only the overhead members when
      // top-down TV cameras move above the 9.3 m high-bay lights.
      mesh.userData.cameraCutaway = true;
      const level = site.points?.[0]?.[1] ?? 0;
      lods.push(camera => {
        mesh.visible = camera.position.y - level < (mesh.visible ? 9.1 : 8.6);
      });
    }
    if (["terrain", "shoulder", "verge-ends"].includes(kind)) ground.push(mat);
    if (kind === "paint" || kind === "pit-paint") {
      Object.assign(mat, { polygonOffset: true, polygonOffsetUnits: -2, polygonOffsetFactor: -1 });
    }
    if (finishes[kind] && !structures.has(mat)) applyRoadDetail(mat, finishes[kind], context);
    if (mesh.isInstancedMesh && ["trunks", "palm", "conifer", "broad"].includes(kind)) {
      mesh.userData.cameraVolume = true;
    }
    if (mesh.isInstancedMesh && ["palm", "conifer", "broad"].includes(kind)) {
      crowns.push(mesh);
      if (mesh.userData.canopyPlanes?.length === 4) projected.push(mesh);
      else lods.push(foliageLOD(mesh, distantCrown(kind, random)));
    }
  });
  if (context.finishMap) {
    // The preview and the race dispose their scene trees independently.
    // Bind the shared map to the actual materials, including cancellation.
    const releaseFinish = ({ target }) => {
      target.removeEventListener("dispose", releaseFinish);
      if (structures.delete(target) && !structures.size) context.finishMap.dispose();
    };
    for (const mat of structures) mat.addEventListener("dispose", releaseFinish);
  }
  applySurveyGround(ground, crowns, context);
  // Attach projected crowns only once the imported tree has been traversed.
  for (const mesh of projected) {
    lods.push(canopyLOD(mesh, mesh.userData.canopyPlanes));
    // The race compositor uses a single-sample HDR target. Partial
    // coverage there leaks into the output alpha as white fog fringes.
    mesh.material.alphaToCoverage = !race || !!race.multisampled;
  }
  if (race) {
    // Race3D owns a single crowd, shared with the audio and replay systems.
    return { scene, stands, detail: {
      update(time, wetness, look, camera) {
        context.time.value = time;
        context.wetness.value = site.id === 74 ? 0 : wetness;
        film?.update(look);
        for (const update of lods) update(camera);
      },
      dispose: () => release(scene),
    } };
  }
  const crowd = atlasCrowd(site, stands);
  surroundings.add(crowd.group);
  surroundings.userData.update = (camera, elapsed) => {
    context.time.value = elapsed || 0;
    for (const update of lods) update(camera);
    crowd.advance(camera, elapsed);
  };
  surroundings.userData.dispose = () => {
    crowd.dispose();
    surroundings.remove(crowd.group);
  };
  return { road, surroundings };
}

export async function readAtlasModel(site, renderer, cancelled, race = false) {
  const url = atlasModelUrl(site);
  if (!url) return null;
  const expectedBytes = model(site).bytes;
  const bytes = await fetchCached(url, { family, expectedBytes });
  if (!bytes || bytes.byteLength !== expectedBytes || cancelled()) return null;
  const { scene } = await gltfLoader(renderer).parseAsync(bytes, "");
  if (cancelled()) {
    release(scene);
    return null;
  }
  try {
    return restore(site, scene, race);
  } catch (error) {
    release(scene);
    throw error;
  }
}
