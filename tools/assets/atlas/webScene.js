/** RF-3D-01/02/03/04, RNF-02/03/04, SRS §7.2. Browser entry for check_web.mjs.
 * Use the real loader, renderer, crowd, LOD updates and release manifest.
 */
import * as THREE from "three";
import { loadSite } from "manager/components/atlas/atlasData";
import { atlasRoute } from "manager/components/atlas/AtlasViewCamera";
import { readAtlasModel } from "manager/three/atlas/models";
import { createRenderer, disposeTree } from "manager/three/studio";
import manifest from "manager/data/atlasModels.json";

const canvas = document.querySelector("canvas");
const renderer = createRenderer(canvas);
renderer.setSize(512, 288);
const context = renderer.getContext();
const pixels = new Uint8Array(512 * 288 * 4);
const next = () => new Promise(resolve => requestAnimationFrame(resolve));

function forest(scene) {
  let fine = 0, coarse = 0, allTriangles = 0, triangles = 0;
  scene.traverse(item => {
    if (!item.isInstancedMesh || !item.count) return;
    if (!item.boundingSphere) item.computeBoundingSphere();
    if (!Number.isFinite(item.boundingSphere.radius)) throw Error(item.name + " invalid bounds");
    if (!item.userData.cameraVolume || item.name === "atlas-trunks") return;
    const projected = item.name.endsWith("-distance");
    if (projected) coarse += item.count;
    else fine += item.count;
    triangles += item.geometry.index.count * item.count / 3;
    allTriangles += (projected ? item.parent : item).geometry.index.count * item.count / 3;
  });
  return { fine, coarse, triangles, allTriangles };
}

async function draw(scene, camera) {
  const before = renderer.info.render.frame;
  const start = performance.now();
  // The actual renderer may need to compile shader variants before exposing a frame.
  while (before === renderer.info.render.frame) {
    if (performance.now() - start > 20000) throw Error("No rendered frame");
    renderer.render(scene, camera);
    if (before === renderer.info.render.frame) await next();
  }
  context.readPixels(0, 0, 512, 288, context.RGBA, context.UNSIGNED_BYTE, pixels);
  const glError = context.getError();
  if (glError !== context.NO_ERROR || context.isContextLost()) {
    throw Error(`WebGL 0x${glError.toString(16)} lost=${context.isContextLost()} ` +
      JSON.stringify(renderer.info.memory));
  }
  const values = new Set();
  for (let i=0; i<pixels.length; i+=196) values.add(pixels[i] + pixels[i+1]*256 + pixels[i+2]*65536);
  if (values.size < 12) throw Error("Blank image");
  return { calls: renderer.info.render.calls, colours: values.size };
}

window.inspectCourse = async id => {
  const site = await loadSite(id);
  const model = manifest.models[id];
  const result = await readAtlasModel(site, renderer, () => false);
  if (!result) throw Error("No geographic GLB");
  const { road, surroundings } = result;
  const scene = new THREE.Scene();
  scene.add(road, surroundings, new THREE.HemisphereLight(0xfff9df, 0xb9c9d9, 2.3));
  scene.background = new THREE.Color(0xacc4d7);
  try {
    if (!road.getObjectByName("atlas-terrain") || !road.getObjectByName("atlas-hills") ||
      !surroundings.getObjectByName("crowd-root")) throw Error("Incomplete venue");
    let textures = 0;
    scene.traverse(item => { if (item.material?.map?.isCompressedTexture) textures++; });
    if (!textures) throw Error("Missing KTX2");
    const camera = new THREE.PerspectiveCamera(59, 16/9, .12, 34000);
    const route = atlasRoute(site);
    const stats = [];
    for (const [phase, t] of [["drive", .39], ["aerial", .7]]) {
      route.follow(camera, phase, t, new THREE.Vector3());
      surroundings.userData.update(camera, t);
      const vegetation = forest(scene);
      if (vegetation.fine + vegetation.coarse !== model.survey.trees) throw Error("Lost instances");
      stats.push({ phase, ...vegetation, ...await draw(scene, camera) });
    }
    return { id, sha256:model.sha256, textures, stats, memory:{ ...renderer.info.memory } };
  } finally {
    surroundings.userData.dispose();
    scene.traverse(item => { if (item.isInstancedMesh) item.dispose(); });
    disposeTree(scene);
    scene.clear();
  }
};
window.sceneState = () => {
  const vendor = context.getExtension("WEBGL_debug_renderer_info");
  return { ...renderer.info.memory, programs:renderer.info.programs.length,
    gpu:vendor ? context.getParameter(vendor.UNMASKED_RENDERER_WEBGL) : context.getParameter(context.RENDERER) };
};
window.releaseScene = () => renderer.dispose();
