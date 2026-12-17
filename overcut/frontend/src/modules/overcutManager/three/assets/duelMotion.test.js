/**
 * RF-SIM-07, RF-3D-04/05, RNF-02/05, SRS §7.2. Compare the same change of lane on
 * two cars from a mixed grid, including every race LOD. Local GLBs live outside Git.
 */
import fs from "fs";
import path from "path";
import * as THREE from "three";
import { steerAt } from "../../components/raceClock";
import { laneCurvature, steerFor, steeringSetup } from "../../engine/sim/steering";
import { carAssetFor } from "./manifest";
import { createAssetCar } from "./assetCar";
import { loadGltf } from "./loader";

jest.mock("./loader", () => ({ loadGltf: jest.fn() }));

const root = path.join(__dirname, "../../../../../public/manager-assets/cars");
const installed = fs.existsSync(path.join(root, "formula")) ? it : it.skip;

// Exercise the shipped transforms, pivots and hierarchy without a WebGL context or texture decoder.
const loadRig = async (file) => {
  const bytes = fs.readFileSync(path.join(root, "..", file));
  const gltf = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
  const build = (index) => {
    const row = gltf.nodes[index];
    const node = new THREE.Group();
    node.name = row.name || "";
    if (row.translation) node.position.fromArray(row.translation);
    if (row.rotation) node.quaternion.fromArray(row.rotation);
    if (row.scale) node.scale.fromArray(row.scale);
    if (row.matrix) node.applyMatrix4(new THREE.Matrix4().fromArray(row.matrix));
    for (const child of row.children || []) node.add(build(child));
    return node;
  };
  const scene = new THREE.Group();
  for (const index of gltf.scenes[gltf.scene || 0].nodes) scene.add(build(index));
  return { scene };
};

installed("the OverCut W12 and Sketchfab RB16B follow one interpolated attack and counter-steer", async () => {
  loadGltf.mockImplementation(loadRig);
  const assets = ["mercedes", "red-bull"].map((team) => carAssetFor(2021, team, { isPublic: false }));
  expect(assets[0].formulaId).toBeTruthy();
  expect(assets[1].source).toContain("sketchfab.com");
  const cars = assets.map((asset) => {
    const car = createAssetCar({ asset, placeholder: new THREE.Group(), renderer: null, year: 2021 });
    car.userData.upgradeFor(0);
    return car;
  });
  await Promise.all(cars.map((car) => car.userData.firstLevel));
  const setup = steeringSetup(2021, "bahrain", 3.6);
  const trail = [0, 6, 0, -6, 0].map((a) => {
    const angles = steerFor(setup, laneCurvature(setup, 60, a, 0.25), 60);
    return { sr: [Math.round(angles.steerRoad * 1000)], sw: [Math.round(angles.steerWheel * 1000)] };
  });
  for (let k = 1; k < trail.length; k += 1) {
    for (const f of [0, 0.5, 1]) {
      const { steerRoad, steerWheel } = steerAt(trail[k - 1], trail[k], f, 0);
      for (const car of cars) {
        const rig = car.userData;
        expect(rig.loaded).toBe(3);
        for (const wheel of rig.wheels) {
          if (wheel.steer) wheel.pivot.rotation.y = -steerRoad;
          wheel.spin.rotation.z = -(k + f) / wheel.radius;
        }
        rig.sync();
        rig.setSteer(steerWheel);
        for (const { object } of car.children.find((child) => child.isLOD).levels) {
          const { wheelNodes, wheelCarriers, steeringNode } = object.userData;
          for (const side of ["l", "r"]) {
            expect(wheelNodes["wheel_f" + side].rotation.y).toBeCloseTo(-steerRoad, 8);
            expect(wheelNodes["wheel_r" + side].rotation.y).toBe(0);
            const carrier = wheelCarriers["wheel_f" + side];
            if (carrier) expect(carrier.rotation.y).toBeCloseTo(-steerRoad, 8);
          }
          const turn = steeringNode.rest.clone().invert().multiply(steeringNode.node.quaternion);
          expect(turn.z).toBeCloseTo(-Math.sin(steerWheel / 2), 6);
        }
      }
    }
  }
});
