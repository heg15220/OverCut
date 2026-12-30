/** Offline only. RF-SIM-03, RF-3D-01/02/05/06, SRS §7.2.
 * Extract the two original OverCut tyre profiles with the game's own
 * fitted materials. Never export bodywork or third-party car geometry.
 */
import * as THREE from 'three';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {decompress} from 'three/examples/jsm/utils/WebGLTextureUtils.js';
import {gltfLoader} from 'manager/three/assets/loader.js';
import {levelFrom, fitLevelCompound} from 'manager/three/assets/assetCar.js';
import {expandOwnCar} from 'manager/three/ownCar/ownCarAsset.js';

const renderer = new THREE.WebGLRenderer();
const loader = gltfLoader(renderer);
const exporter = new GLTFExporter();
exporter.setTextureUtils({decompress: (texture, size) => decompress(texture, size, renderer)});
let level, asset;

window.loadTyres = async year => {
  asset = expandOwnCar(year);
  const source = await fetch('/' + asset.hero.file).then(r => r.arrayBuffer());
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', source))]
    .map(x => x.toString(16).padStart(2, '0')).join('');
  if (source.byteLength !== asset.hero.bytes || !hash.startsWith(asset.hero.sha256))
    throw Error('Wrong source for ' + asset.era);
  level = levelFrom(await loader.parseAsync(source, ''), asset, renderer);
  level.updateMatrixWorld(true);
  return {era: asset.era, sha256: hash};
};

// Flatten the source's quantised coordinates into metres relative to the
// hub. Keep normals and UVs, without requiring Meshopt in the GLB viewer.
function extract(mesh, hub, name) {
  const geometry = new THREE.BufferGeometry();
  for (const key of ['position', 'normal', 'uv']) {
    const attr = mesh.geometry.attributes[key];
    if (!attr) continue;
    const values = new Float32Array(attr.count * attr.itemSize);
    for (let i = 0; i < attr.count; i++) {
      for (let j = 0; j < attr.itemSize; j++) values[i * attr.itemSize + j] = attr.getComponent(i, j);
    }
    geometry.setAttribute(key, new THREE.BufferAttribute(values, attr.itemSize));
  }
  if (mesh.geometry.index) geometry.setIndex(mesh.geometry.index.clone());
  geometry.applyMatrix4(hub.matrixWorld.clone().invert().multiply(mesh.matrixWorld));
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  const part = new THREE.Mesh(geometry, mesh.material);
  part.name = name;
  return part;
}

window.exportTyres = async ({year, supplier, compound}) => {
  asset.tyres.supplier = supplier;
  fitLevelCompound(level, asset, year, compound);
  level.updateMatrixWorld(true);
  const scene = new THREE.Scene();
  const parts = level.userData.compoundBands;
  let mark, png;
  for (const [name, side, z] of [['wheel_fl', 'front', -.5], ['wheel_rl', 'rear', .5]]) {
    const hub = level.userData.wheelNodes[name];
    const tread = level.userData.treads.find(t => t.node === hub);
    const group = new THREE.Group();
    group.name = side;
    group.position.z = z;
    const attached = [];
    hub.traverse(m => { if (parts.includes(m) && m.visible) attached.push(m); });
    const wall = attached.find(m => !m.userData.groove);
    const groove = attached.find(m => m.userData.groove);
    mark = wall.material.userData.marking;
    png = wall.material.map.image.toDataURL('image/png').split(',')[1];
    group.add(extract(wall, hub, side + '_wall'));
    group.add(extract(tread.dry.visible ? tread.dry : tread.rain, hub, side + '_tread'));
    if (groove) group.add(extract(groove, hub, side + '_groove'));
    scene.add(group);
  }
  const bytes = await exporter.parseAsync(scene, {binary: true, maxTextureSize: 1024});
  const copy = await loader.parseAsync(bytes, '');
  for (const side of ['front', 'rear']) {
    const wall = copy.scene.getObjectByName(side + '_wall');
    const tread = copy.scene.getObjectByName(side + '_tread');
    const size = new THREE.Box3().setFromObject(tread).getSize(new THREE.Vector3());
    if (!wall.material.map || !tread.material.map || !(size.y > .4 && size.y < .9))
      throw Error('Invalid tyre export ' + [year, supplier, compound, side]);
  }
  const glb = await new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.readAsDataURL(new Blob([bytes]));
  });
  return {glb, png, mark};
};
