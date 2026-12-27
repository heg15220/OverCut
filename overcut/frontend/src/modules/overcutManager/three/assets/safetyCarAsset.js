/**
 * The safety car's GLB (RF-3D-01, RF-3D-02, RF-3D-04, RF-3D-05; SRS §3.3, §7.3).
 *
 * data/safety-car.json (tools/assets/build_assets.py safetycar) names the processed model: the
 * "Mercedes SLS Safety Car" of Dave Love (CC BY 4.0, modified: OverCut livery, no third-party
 * marks). Same convention as the cars (metres, Y up, nose to -Z, origin on the rear axle at ground
 * level, wheel_fl/fr/rl/rr nodes), plus the light bar's two halves in the materials sc_light_l and
 * sc_light_r.
 *
 * `createSafetyCarAsset` wraps the procedural safety car (three/safetyCarModel.js) the way
 * createAssetCar wraps a procedural F1 car: the placeholder shows until the GLB arrives, the same
 * `setLights([left, right])` and `roll(metres)` drive both, and if loading fails the placeholder
 * stays. A build that may not show the model (public builds: riskRipped) never asks for it.
 */

import * as THREE from "three";
import data from "../../data/safety-car.json";
import broadcast from "../../data/balance/broadcast.json";
import dynamics from "../../data/balance/safety-car-dynamics.json";
import { loadGltfUrl } from "./loader";
import { allowed, LOD_DISTANCES } from "./manifest";

const LOOK = broadcast.scView.model;
const BODY = dynamics.view;
const WHEELS = ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"];
const WHEEL_KEY = { wheel_fl: "fl", wheel_fr: "fr", wheel_rl: "rl", wheel_rr: "rr" };

/** The safety car's entry when this build may show it and it has files, else null. */
export const safetyCarAsset = (options = {}, entry = data) => (allowed(entry, options) && entry.lods?.length ? entry : null);

/** URL of one of its files, versioned by its hash. */
export const safetyCarUrl = (file, entry = data) => `${process.env.PUBLIC_URL || ""}${entry.baseUrl}${file}?v=${entry.hash || "0"}`;

/** The wheel turn (rad about the node's own X) after rolling `metres` forward on a wheel of `radius` m. */
export const wheelTurnOf = (metres, radius) => (radius > 0 ? -metres / radius : 0);

/**
 * One loaded level: the GLB turned to the view's frame (+X forward, centred on the wheelbase, like
 * assetCar.levelFrom), its wheel nodes with their radius and the two light materials (own copies,
 * so another instance's flashing never shows here).
 */
export const safetyCarLevel = (gltf, entry = data) => {
  const holder = new THREE.Group();
  const scene = gltf.scene.clone(true);
  scene.rotation.y = -Math.PI / 2; // -Z forward -> +X forward
  scene.position.x = -(entry.metrics?.wheelbaseM || 2.7) / 2;
  const lights = [];
  scene.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = false;
    const swap = (material) => {
      const index = (entry.lightMaterials || []).indexOf(material?.name);
      if (index < 0) return material;
      const own = material.clone();
      lights.push({ material: own, index });
      return own;
    };
    node.material = Array.isArray(node.material) ? node.material.map(swap) : swap(node.material);
  });
  holder.add(scene);
  // PF-3: the body and the light bar on a pivot at the middle of the wheelbase, pivotHeightM above the ground
  // (safety-car-dynamics.json view), so they roll and pitch while the wheels stay on the road.
  const chassis = new THREE.Group();
  chassis.name = "chassis";
  chassis.position.set(0, BODY.pivotHeightM, -(entry.metrics?.wheelbaseM || 2.7) / 2);
  chassis.rotation.order = "ZXY";
  scene.add(chassis);
  ["body", "lightbar_lens"].forEach((name) => {
    const node = scene.getObjectByName(name);
    if (node) chassis.attach(node);
  });
  holder.userData.chassis = chassis;
  holder.userData.wheels = WHEELS.map((name) => ({ node: scene.getObjectByName(name), radius: entry.wheels?.[WHEEL_KEY[name]]?.radius || 0.33, front: name === "wheel_fl" || name === "wheel_fr" })).filter((wheel) => wheel.node);
  holder.userData.wheels.forEach(({ node }) => {
    node.rotation.order = "YXZ";
  });
  holder.userData.lights = lights;
  return holder;
};

/**
 * PF-3: one level's attitude - the chassis' pitch (+ nose up) and roll (+ right side down) in the car's frame, and the
 * front wheels' steer (+ to the right). In the GLB's own frame (nose to -Z, right to +X): a positive rotation about X
 * raises the nose at -Z (pitch as it is), the right side goes down with a negative rotation about Z (−roll), and a
 * wheel steered right turns its -Z forward towards +X, a negative rotation about Y (−steer).
 */
export const poseLevel = (level, { pitch = 0, roll = 0, steer = 0, spun = 0 } = {}) => {
  const chassis = level.userData.chassis;
  if (chassis) {
    chassis.rotation.x = pitch;
    chassis.rotation.z = -roll;
  }
  level.userData.wheels.forEach(({ node, radius, front }) => {
    node.rotation.x = wheelTurnOf(spun, radius);
    node.rotation.y = front ? -steer : 0;
  });
};

/** Paint a level's light bar: each half's brightness (0..1) as the procedural bar does (broadcast.json scView.model). */
export const paintLights = (level, levels, look = LOOK) => {
  const lit = new THREE.Color(look.lightBase);
  const off = new THREE.Color(look.lightOff);
  const glow = new THREE.Color(look.lightOn);
  level.userData.lights.forEach(({ material, index }) => {
    const value = levels[index] ?? 0;
    material.color.copy(off).lerp(lit, value);
    if (material.emissive) material.emissive.copy(glow);
    material.emissiveIntensity = look.emissiveOn * value;
  });
};

/** Ask for its lightest level now, before the grid's cars: createSafetyCarAsset finds it already loading (RNF-02). */
export const primeSafetyCar = (renderer, asset = safetyCarAsset()) => {
  const level = asset ? asset.lods.length - 1 : -1;
  if (level >= 0) loadGltfUrl(safetyCarUrl(asset.lods[level].file, asset), renderer, { label: `safety-car lod${level}` }).catch(() => {});
};

export const createSafetyCarAsset = ({ asset, placeholder, renderer }) => {
  const car = new THREE.Group();
  car.name = "safety-car";
  car.add(placeholder);
  const lod = new THREE.LOD();
  lod.visible = false;
  car.add(lod);
  const levels = [];
  let lights = [0, 0];
  let spun = 0;
  let attitude = { pitch: 0, roll: 0, steer: 0 };
  const pose = (level) => {
    paintLights(level, lights);
    poseLevel(level, { ...attitude, spun });
  };
  car.userData.setLights = (next) => {
    lights = next;
    placeholder.userData.setLights?.(next);
    levels.forEach((level) => paintLights(level, lights));
  };
  car.userData.roll = (metres) => {
    spun += metres;
    placeholder.userData.roll?.(metres);
    levels.forEach((level) => poseLevel(level, { ...attitude, spun }));
  };
  // PF-3: the body's pitch and roll and the front wheels' steer (three/safetyCarView.js scAttitudeOf, eased).
  car.userData.setAttitude = (next) => {
    attitude = { pitch: next.pitch || 0, roll: next.roll || 0, steer: next.steer || 0 };
    placeholder.userData.setAttitude?.(attitude);
    levels.forEach((level) => poseLevel(level, { ...attitude, spun }));
  };
  car.userData.loaded = 0;
  const lightest = asset.lods.length - 1;
  // The lightest level first (a body at once), then the others for the camera to pick by distance.
  [lightest, ...asset.lods.map((_, level) => level).filter((level) => level !== lightest)].forEach((level) => {
    loadGltfUrl(safetyCarUrl(asset.lods[level].file, asset), renderer, { label: `safety-car lod${level}` })
      .then((gltf) => {
        const object = safetyCarLevel(gltf, asset);
        pose(object);
        levels.push(object);
        lod.addLevel(object, LOD_DISTANCES[level] ?? level * 40);
        car.userData.loaded += 1;
        lod.visible = true;
        placeholder.visible = false;
      })
      .catch(() => {});
  });
  return car;
};
