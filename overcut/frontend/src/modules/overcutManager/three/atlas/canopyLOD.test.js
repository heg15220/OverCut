/** RF-3D-02/03/04, RNF-02/03/04, SRS §7.2. */
import * as THREE from "three";
import { canopyLOD } from "./canopyLOD";
import { applyCanopyLighting } from "./canopyLighting";
import { applyNatureDetail } from "../circuitDetail/nature";
import { disposeTree } from "../studio";

function fixture() {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ map: new THREE.Texture() }), 4);
  mesh.name = "atlas-broad";
  mesh.position.x = 100;
  const scale = new THREE.Matrix4().makeScale(5, 10, 5);
  for (const [i, x] of [5, 90, 225, 710].entries()) {
    mesh.setMatrixAt(i, scale.setPosition(x, 0, 0));
    mesh.setColorAt(i, new THREE.Color((i + 1) / 8, 0.4, 0.1));
  }
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 2000);
  camera.position.x = 100;
  const planes = Array.from({ length: 4 }, () => [-1,0,0, 1,0,0, 1,1,0, -1,1,0]);
  const update = canopyLOD(mesh, planes);
  return { mesh, far: mesh.getObjectByName("atlas-broad-distance"), update, camera };
}

function locations(mesh) {
  const m = new THREE.Matrix4(), c = new THREE.Color();
  return Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, m);
    mesh.getColorAt(i, c);
    return [m.elements[12], m.elements[5], c.r];
  });
}

test("RF-3D-03 preserves all tree identities when following the car, cutting to TV and returning", () => {
  const { mesh, far, update, camera } = fixture();
  const original = locations(mesh);
  expect(far.geometry.index.count / 3).toBe(8);
  expect(far.material).toBe(mesh.material);
  expect(far.geometry.boundingBox.equals(mesh.geometry.boundingBox)).toBe(true);
  update(camera);
  expect(locations(mesh)).toEqual(original.slice(0, 2));
  expect(locations(far)).toEqual(original.slice(2));
  const uploads = mesh.instanceMatrix.version;
  update(camera);
  camera.position.x += 32;
  update(camera);
  expect(mesh.instanceMatrix.version).toBe(uploads); // Hysteresis across the boundary
  camera.zoom = 3;
  camera.updateProjectionMatrix();
  update(camera);
  expect(locations(mesh)).toEqual(original.slice(0, 3));
  camera.zoom = 1;
  camera.updateProjectionMatrix();
  camera.position.x = 820;
  update(camera);
  expect(locations(far)).toEqual(original.slice(0, 3));
  expect(locations(mesh)).toEqual(original.slice(3));
  camera.position.y = 1200;
  update(camera);
  expect(mesh.count).toBe(0);
  expect(locations(far)).toEqual(original);
  camera.position.set(100, 0, 0);
  update(camera);
  expect([...locations(mesh), ...locations(far)]).toEqual(original);
});

test("each shader, texture, far geometry and instance buffer is released exactly once", () => {
  const { mesh, far, update, camera } = fixture();
  update(camera);
  const spies = [mesh.material, mesh.material.map, mesh.geometry, far.geometry, mesh, far]
    .map(item => jest.spyOn(item, "dispose"));
  mesh.traverse(item => { if (item.isInstancedMesh) item.dispose(); });
  disposeTree(mesh);
  for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1);
});

test("the four original tiles form a continuous 2x2 shell with shared lighting", () => {
  const { far } = fixture();
  const { uv, color } = far.geometry.attributes;
  const points = new Set();
  for (let i = 0; i < uv.count; i++) {
    const x = 4 * uv.getX(i) - 3;
    const y = 1 - 2 * uv.getY(i);
    expect([-1, 0, 1]).toContain(x);
    expect([-1, 0, 1]).toContain(y);
    expect([color.getX(i), color.getY(i), color.getZ(i)]).toEqual([1, 1, 1]);
    points.add([x, y].join(","));
  }
  expect(points.size).toBe(9);
});

test("RF-3D-04 composes foliage lighting with weather and keeps the original alpha atlas", () => {
  const ctx = { id: 87, time: { value: 1 }, wetness: { value: .4 }, quality: "high" };
  const map = new THREE.Texture();
  const mat = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, alphaTest: .32 });
  const bounds = new THREE.Box3(new THREE.Vector3(-1, .2, -.5), new THREE.Vector3(1, 1, .5));
  applyNatureDetail(mat, "foliage", ctx);
  const previous = mat.customProgramCacheKey();
  applyCanopyLighting(mat, bounds);
  const key = mat.customProgramCacheKey();
  expect(key).toContain(previous);
  expect(key).not.toBe(previous);
  applyCanopyLighting(mat, bounds);
  expect(mat.customProgramCacheKey()).toBe(key);
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
  const p = { uniforms: {}, vertexShader, fragmentShader };
  mat.onBeforeCompile(p);
  expect(p.uniforms.ocNatTime).toBe(ctx.time);
  expect(p.uniforms.ocNatWet).toBe(ctx.wetness);
  expect(p.uniforms.ocCrownHalf.value.toArray()).toEqual([1, .4, .5]);
  expect(p.uniforms.ocCrownOrigin.value.toArray()).toEqual([0, .6, 0]);
  expect(p.vertexShader).toContain("ocCrownTile");
  expect(p.vertexShader.indexOf("vec2 patchXY")).toBeLessThan(p.vertexShader.indexOf("vOcNature ="));
  expect(p.fragmentShader).toContain("ocCrownBlend");
  expect(p.fragmentShader).toContain("normal *= faceDirection");
  expect(p.fragmentShader).toContain("ocNatGust");
  expect(p.fragmentShader).toContain("#include <alphatest_fragment>");
  expect(mat.map).toBe(map);
  expect(mat.alphaTest).toBe(.32);
  expect(mat.transparent).toBe(false);
  mat.dispose();
});

test("no alteration of materials without a standard textured canopy", () => {
  for (const mat of [new THREE.MeshBasicMaterial(), new THREE.MeshStandardMaterial()]) {
    const original = mat.onBeforeCompile;
    applyCanopyLighting(mat, null);
    expect(mat.onBeforeCompile).toBe(original);
    expect(mat.userData.ocCanopyLighting).toBeUndefined();
  }
});
