/** RF-3D-03/05, RNF-02. Local occlusion directly under the four contact
 * patches, independent of the key light, shadow-map range and night tier.
 * All wheels share one instanced draw. No extra light or depth pass. */
import * as THREE from "three";
import LOOK from "../../data/balance/view-look.json";

export function tyreShadows(capacity) {
  const { patchLengthM, patchWidthM, opacity } = LOOK.tyreContact;
  const size = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = ((i % size) + 0.5) * 2 / size - 1;
    const y = (Math.floor(i / size) + 0.5) * 2 / size - 1;
    pixels[i * 4 + 3] = 255 * Math.max(0, 1 - x * x - y * y) ** 2;
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const material = new THREE.MeshBasicMaterial({
    map, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(patchLengthM, patchWidthM), material, capacity * 4);
  mesh.count = 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const matrix = new THREE.Matrix4();
  const update = (entries) => {
    mesh.count = 0;
    for (const { object, road, axles, tyreOffsets, yaw } of entries) {
      if (!object.visible || !axles || !road) continue;
      const { x, y, z } = object.position;
      const fx = Math.cos(yaw), fz = Math.sin(yaw);
      const rise = Math.sin(road.pitch), bank = Math.sin(road.roll);
      for (let i = 0; i < 4; i++) {
        const a = i < 2 ? axles.front : axles.rear;
        const b = (i < 2 ? axles.frontHalf : axles.rearHalf) * (i % 2 ? 1 : -1);
        matrix.set(
          fx, fz, 0, x + a * fx - b * fz,
          rise, -bank, 1, y + a * rise + b * bank + tyreOffsets[i],
          fz, -fx, 0, z + a * fz + b * fx,
          0, 0, 0, 1,
        );
        mesh.setMatrixAt(mesh.count++, matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  return { mesh, update, dispose() {
    mesh.dispose();
    mesh.geometry.dispose();
    material.dispose();
    map.dispose();
  } };
}
