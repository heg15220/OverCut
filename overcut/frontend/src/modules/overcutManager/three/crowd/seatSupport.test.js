/** RF-3D-01/03/04, RNF-02/07. Camera and audience share one geometry pass. */
import * as THREE from "three";
import { buildHeightField } from "../assets/assetCircuit";
import { seatSupport } from "./seatSupport";

test("project each seat onto the closest real tread, skipping roofs, gaps, foliage and lakes", async () => {
  const scene = new THREE.Group();
  function tread(x, y, kind) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshStandardMaterial());
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, 0.5);
    mesh.material.userData.ocNature = kind;
    scene.add(mesh);
  }
  tread(0.5, 0.3);
  tread(0.5, 1);
  tread(1.5, 0.1, "foliage");
  tread(2.5, 0.1, "water");
  tread(3.5, 6);
  const position = new Float32Array([0.5,0,0.5, 1.5,0,0.5, 2.5,0,0.5, 3.5,0,0.5, 0.5,0.9,0.5]);
  const ready = jest.fn();
  const field = await buildHeightField(scene, [[0,0,0], [4,0,2]], {
    margin: 0, cell: 2, seatProbe: grid => seatSupport({ count: 5, position }, grid, 1.25, ready),
  });
  expect(field).toBeTruthy();
  expect(ready).toHaveBeenCalledTimes(1);
  const delta = ready.mock.calls[0][0];
  expect(delta[0]).toBeCloseTo(0.3);
  expect([...delta.slice(1, 4)]).toEqual([Infinity, Infinity, Infinity]);
  expect(delta[4]).toBeCloseTo(0.1);
  scene.children.forEach(mesh => {
    mesh.geometry.dispose();
    mesh.material.dispose();
  });
});
