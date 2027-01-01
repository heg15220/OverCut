// RF-3D-05/06, RNF-02. One static side portrait per helmet, never a renderer per chat row.
import * as THREE from "three";
import { loadGltfUrl } from "./loader";
import { compileInBackground } from "./compileGate";
import { helmetCacheFamily, helmetUrl } from "./helmetPick";
import { prepareHelmetScene } from "./helmets";

const portraits = new Map();
let renderer;
let retire;
let pending = 0;
const studio = () => {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(300, 240, false);
  }
  return renderer;
};

// One studio serves concurrent portraits. Fetch and shader linking can
// both outlive the idle timeout, especially while the race is loading.
const release = () => {
  pending -= 1;
  if (pending || !renderer) return;
  retire = setTimeout(() => {
    renderer.dispose();
    renderer.forceContextLoss();
    renderer = null;
  }, 3000);
};

const render = async (pick) => {
  const file = pick.asset.lods[0].file;
  const output = studio();
  const gltf = await loadGltfUrl(helmetUrl(file), output, { family: helmetCacheFamily(), label: file });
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
  // First radio or replay of a driver: let the WebGL driver link while
  // the track keeps drawing. Only export the completed portrait.
  if (output.extensions.has("KHR_parallel_shader_compile")) {
    await compileInBackground(output, scene, camera);
  }
  output.render(scene, camera);
  return new Promise((resolve, reject) => {
    output.domElement.toBlob((blob) => {
      if (!blob) return reject(new Error("Empty portrait"));
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reader.onabort = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  });
};

export const radioPortrait = (pick) => {
  if (!portraits.has(pick.key)) {
    if (portraits.size >= 24) portraits.delete(portraits.keys().next().value);
    clearTimeout(retire);
    pending += 1;
    const task = render(pick).catch(() => {
      if (portraits.get(pick.key) === task) portraits.delete(pick.key);
      return null;
    }).finally(release);
    portraits.set(pick.key, task);
  }
  return portraits.get(pick.key);
};
