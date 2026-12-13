/** RF-3D-02/03/04, RNF-02/03, SRS §7.2. The close branches and their
 * four distant projections use the same material, colour and placement.
 * No additional asset requests or per-tree objects. Repack the instance
 * buffers only when a tree actually changes detail level.
 */
import * as THREE from "three";
import { applyCanopyLighting } from "./canopyLighting";

function projections(planes, original) {
  const pos = [], uv = [], indices = [], normals = [], colors = [];
  for (let i = 0; i < planes.length; i++) {
    const row = i >> 1;
    const column = 2 + i % 2;
    const base = i * 4;
    pos.push(...planes[i]);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    const angle = i * Math.PI / 3;
    for (const [x, y] of [[0, 1], [1, 1], [1, 0], [0, 0]]) {
      uv.push((column + x) / 4, (row + y) / 2);
      const side = i === 3 ? 0 : (x - 0.5) * 1.24;
      const normal = new THREE.Vector3(Math.cos(angle) * side, 1, Math.sin(angle) * side).normalize();
      normals.push(...normal.toArray());
      // The four quadrants share a continuous canopy lighting function.
      colors.push(1, 1, 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  for (const [key, values, n] of [["position", pos, 3], ["normal", normals, 3], ["color", colors, 3], ["uv", uv, 2]]) {
    geo.setAttribute(key, new THREE.Float32BufferAttribute(values, n));
  }
  geo.setIndex(indices);
  // Camera occlusion always uses the physical extent of the detailed tree.
  if (!original.boundingBox) original.computeBoundingBox();
  geo.boundingBox = original.boundingBox.clone();
  return geo;
}

export function canopyLOD(mesh, planes) {
  const count = mesh.count;
  const far = new THREE.InstancedMesh(projections(planes, mesh.geometry), mesh.material, count);
  applyCanopyLighting(mesh.material, mesh.geometry.boundingBox);
  far.name = mesh.name + "-distance";
  far.count = 0;
  far.userData.cameraVolume = true;
  far.receiveShadow = mesh.receiveShadow;
  far.castShadow = mesh.castShadow;
  mesh.computeBoundingSphere();
  far.boundingSphere = mesh.boundingSphere.clone();
  const matrices = mesh.instanceMatrix.array.slice();
  const tint = mesh.instanceColor?.array.slice();
  if (tint) far.instanceColor = mesh.instanceColor.clone();
  for (const item of [mesh, far]) {
    item.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    item.instanceColor?.setUsage(THREE.DynamicDrawUsage);
  }
  // The scene owner disposes each instanced buffer before walking its
  // materials. The near mesh retains ownership of the shared shader and map.
  far.addEventListener("dispose", () => { far.material = null; });
  mesh.add(far);

  const localCamera = new THREE.Vector3();
  const previous = new THREE.Vector3();
  const state = new Uint8Array(count);
  const inverse = new THREE.Matrix4();
  const location = new THREE.Vector3();
  const centre = mesh.geometry.boundingBox.getCenter(new THREE.Vector3());
  const transform = new THREE.Matrix4();
  const origins = new Float32Array(count * 3);
  const radii = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    transform.fromArray(matrices, i * 16);
    location.copy(centre).applyMatrix4(transform).toArray(origins, i * 3);
    const size = Math.hypot(matrices[i * 16 + 4], matrices[i * 16 + 5], matrices[i * 16 + 6]);
    radii[i] = THREE.MathUtils.clamp(105 + size * 8, 148, 322);
  }
  let previousZoom = 0;
  return camera => {
    mesh.updateWorldMatrix(true, false);
    camera.getWorldPosition(localCamera).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
    // A long TV lens can resolve foliage farther away than the onboard shot.
    const zoom = THREE.MathUtils.clamp(camera.projectionMatrix.elements[5] / 1.8, 0.8, 3);
    if (previous.distanceToSquared(localCamera) < 100 && Math.abs(zoom - previousZoom) < 0.06) return;
    previous.copy(localCamera);
    previousZoom = zoom;
    let changed = false;
    for (let i = 0; i < count; i++) {
      const radius = radii[i] * zoom * (state[i] ? 0.9 : 1.1);
      const distant = Number(location.fromArray(origins, i * 3).distanceToSquared(localCamera) > radius * radius);
      if (state[i] !== distant) {
        changed = true;
        state[i] = distant;
      }
    }
    if (!changed) return;
    mesh.count = far.count = 0;
    for (let i = 0; i < count; i++) {
      const item = state[i] ? far : mesh;
      const slot = item.count++;
      const matrix = item.instanceMatrix.array;
      for (let j = 0; j < 16; j++) matrix[slot * 16 + j] = matrices[i * 16 + j];
      if (tint) {
        const color = item.instanceColor.array;
        for (let j = 0; j < 3; j++) color[slot * 3 + j] = tint[i * 3 + j];
      }
    }
    for (const item of [mesh, far]) {
      if (!item.count) continue;
      item.instanceMatrix.needsUpdate = true;
      if (tint) item.instanceColor.needsUpdate = true;
    }
  };
}
