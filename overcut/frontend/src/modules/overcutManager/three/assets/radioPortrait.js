// RF-3D-05/06, RNF-02. One static side portrait per helmet, never a renderer per chat row.
import * as THREE from "three";
import { loadGltfUrl } from "./loader";
import { helmetCacheFamily, helmetUrl } from "./helmetPick";
import { prepareHelmetScene } from "./helmets";

const portraits = new Map();
let renderer;
let retire;
const studio = () => {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(300, 240, false);
  }
  clearTimeout(retire);
  retire = setTimeout(() => {
    renderer.dispose();
    renderer.forceContextLoss();
    renderer = null;
  }, 3000);
  return renderer;
};

const render = async (pick) => {
  const file = pick.asset.lods[0].file;
  const gltf = await loadGltfUrl(helmetUrl(file), studio(), { family: helmetCacheFamily(), label: file });
  // The parsed GLB and its materials belong to the race loader.
  const helmet = gltf.scene.clone(true);
  prepareHelmetScene(helmet, pick);
  helmet.rotation.y = -Math.PI / 2;
  const scene = new THREE.Scene();
  scene.add(helmet);
  const bounds = new THREE.Box3().setFromObject(helmet);
  if (bounds.isEmpty()) throw new Error("Empty helmet");
  const size = bounds.getSize(new THREE.Vector3());
  const extent = Math.max(size.y, size.x / 1.25) * 0.57;
  const camera = new THREE.OrthographicCamera(-1.25 * extent, 1.25 * extent, extent, -extent, 0.01 * extent, 20 * extent);
  const centre = bounds.getCenter(new THREE.Vector3());
  camera.position.copy(centre).addScaledVector(new THREE.Vector3(0.30, 0.15, 1), 6 * extent);
  camera.lookAt(centre);
  const light = (color, intensity, x, y, z) => {
    const lamp = new THREE.DirectionalLight(color, intensity);
    lamp.position.set(x, y, z);
    scene.add(lamp);
  };
  scene.add(new THREE.HemisphereLight(0xfffcf6, 0x9caeca, 1.8));
  light(0xffffff, 2.4, 3, 5, 4);
  light(0xb9dbff, 3, -3, 2, -2);
  light(0xffecd4, 0.8, 2, -1, 1);
  const output = studio();
  output.render(scene, camera);
  return output.domElement.toDataURL();
};

export const radioPortrait = (pick) => {
  if (!portraits.has(pick.key)) {
    if (portraits.size >= 24) portraits.delete(portraits.keys().next().value);
    portraits.set(pick.key, render(pick).catch(() => {
      portraits.delete(pick.key);
      return null;
    }));
  }
  return portraits.get(pick.key);
};
