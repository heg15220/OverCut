/**
 * A processed car GLB as the race view wants a car (RF-3D-01, RF-3D-05).
 *
 * The pipeline delivers every car the same way: metres, Y up, nose to -Z,
 * origin on the rear axle at ground level, and four wheel nodes (wheel_fl,
 * wheel_fr, wheel_rl, wheel_rr) whose origin is the hub. The procedural cars
 * the view already draws face +X with the origin mid-wheelbase, and expose
 * `userData.wheels` as { pivot, spin, steer, radius } (spin about z, steer
 * about y). This wraps a GLB in that same contract, so `Race3D` moves a real
 * car and a procedural one with the same code.
 *
 * Levels of detail load by need (RNF-02, RNF-03): the race asks only for LOD2,
 * and a car asks for LOD1 / LOD0 the first time the camera comes within
 * `UPGRADE_MARGIN` of the distance where that level shows while in view of
 * that camera. A grid of 22 cars
 * no longer downloads 66 files up front; only the cars the cameras actually
 * get close to fetch their heavier levels. `THREE.LOD` then picks by distance.
 *
 * Close-ups (showroom, podium: `closeUp`) only ever show the car at a few
 * metres, so they skip LOD1 and load LOD2 (a body in a blink) and then the
 * best level there is: the manifest's `hero` (LOD0 geometry with textures up to
 * 2048 px, built only for the showroom) or LOD0 (`hero: false`, e.g. the podium,
 * three cars at 15 m). The race never loads `hero`.
 *
 * Moving flaps (RF-3D-05, RF-SIM-08; three/aeroFlaps.js): an entry may name its flap nodes,
 *   flapNodes: { rear: { node, axis?: "x", sign?: 1, chordM? }, front: [{ node, axis?, sign? }] }
 * (node origin on the hinge, axis in the GLB frame); `userData.setAero(rear, front)` then turns them
 * by the era's angle in a year with moving flaps (cameras.json aeroFlaps). Without the key, or before
 * the GLB arrives, it drives the placeholder's flaps only. HUD-PIT HP-3: levelFrom fills the key from
 * data/car-flaps.json (three/assets/carFlaps.js) when the pipeline split the car (status split); the rear
 * angle uses the measured chordM.
 */

import * as THREE from "three";
import { carSpec } from "../carBody";
import { aeroFlapsFor, flapEase, frontFlapAngle, rearFlapAngle } from "../aeroFlaps";
import { LOD_DISTANCES } from "./manifest";
import { loadGltf } from "./loader";
import { anisotropyFor } from "../studio";
import { attachWheelDisplay, compoundBandMaterial, groovePaintMaterial, tyreMarkingEraOf, tyreMarkingOf } from "../carModel";
import TYRE_MARKINGS from "../../data/balance/tyre-markings.json";
import { WHEEL_DISPLAY, wheelLayoutFor } from "../wheelDisplay";
import { driverEyeOf, glbDirToCar, glbPointToCar, steeringOf, wheelScreenPose } from "./steering";
import { createWheelPivot, wheelFrameOf } from "../steeringRig";
import { hideGlbDriver } from "./helmets";
import { carFlapsOf, flapNodesFrom } from "./carFlaps";

/** A heavier level is requested a little before it is needed, so it is usually there when it shows. */
export const UPGRADE_MARGIN = 1.15;

const TEXTURE_SLOTS = ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap", "clearcoatMap", "clearcoatNormalMap", "clearcoatRoughnessMap", "specularIntensityMap", "specularColorMap"];

/** Anisotropic filtering on every texture of a loaded model: decals and stripes stay sharp at a grazing angle. */
const sharpen = (root, anisotropy) => {
  if (anisotropy <= 1) return;
  root.traverse((node) => {
    if (!node.isMesh) return;
    (Array.isArray(node.material) ? node.material : [node.material]).forEach((material) => {
      TEXTURE_SLOTS.forEach((slot) => {
        const texture = material?.[slot];
        if (texture && texture.anisotropy < anisotropy) {
          texture.anisotropy = anisotropy;
          texture.needsUpdate = true;
        }
      });
    });
  });
};

const TYRE_MARKINGS_RUBBER = TYRE_MARKINGS.rubber;
const WHEEL_NODES = ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"];

/**
 * RF-3D-02 / RF-SIM-03: the compound's sidewall marking on a GLB wheel - the procedural car's band (carModel.js
 * compoundBandMaterial, opaque) as a ring on both faces of the tyre from the rim's edge out, so the marking the model
 * brings drawn in never shows, and in the grooved-tyre seasons with a painted groove (tyre-markings.json) a thin band
 * round the tread on that groove. Children of the wheel node, so they spin, steer and leave the car with the wheel at a
 * stop. The tyre's axle is the shortest side of the node's own box (its width), the ring's outer edge its radius; the
 * rim's share of the radius is the season's (carBody.js carSpec tf.rim / tf.r). Returns the meshes, hidden until a
 * compound is fitted (none for a node without geometry).
 */
/** One shared plain-rubber material per colour (tyre-markings.json rubber), for the GLB tyres' own sidewalls. */
const plainRubber = new Map();
const TYRE_MATERIAL = /tyre|tire|pirelli|bridgestone|goodyear|michelin|sidewall/i;
const TREAD_MATERIAL = /tread/i;
export const plainTyreSidewalls = (node) => {
  node.traverse((child) => {
    if (!child.isMesh || !child.material || Array.isArray(child.material)) return;
    const name = child.material.name || "";
    if (!TYRE_MATERIAL.test(name) || TREAD_MATERIAL.test(name)) return;
    const colour = TYRE_MARKINGS_RUBBER;
    if (!plainRubber.has(colour)) {
      const material = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.9, metalness: 0 });
      material.name = "plain_tyre_sidewall";
      material.userData.shared = true;
      plainRubber.set(colour, material);
    }
    child.material = plainRubber.get(colour);
  });
};

const ringGeometries = new Map();
export const compoundBandsOf = (node, year = 2024) => {
  node.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(node.matrixWorld).invert();
  const box = new THREE.Box3();
  const part = new THREE.Box3();
  const local = new THREE.Matrix4();
  node.traverse((child) => {
    if (!child.isMesh || !child.geometry) return;
    if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
    local.multiplyMatrices(inverse, child.matrixWorld);
    box.union(part.copy(child.geometry.boundingBox).applyMatrix4(local));
  });
  if (box.isEmpty()) return [];
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const axis = size.x <= size.y && size.x <= size.z ? "x" : size.y <= size.z ? "y" : "z";
  const radius = Math.max(...["x", "y", "z"].filter((key) => key !== axis).map((key) => size[key] / 2));
  if (!(radius > 0.05)) return [];
  const spec = carSpec(year);
  const rimShare = spec.tf && spec.tf.rim && spec.tf.r ? (spec.tf.rim / spec.tf.r) * 1.04 : 0.62;
  // The tyre's own faces: the node also holds the rim, the brake and the upright, which stand out of the tyre (up to
  // 12 cm inboard on the 2012 Red Bull), so the faces are the axial extremes of the vertices between the rim's edge
  // and the tread, about the wheel's centre (the box's, where the tread is round).
  const radial = ["x", "y", "z"].filter((k) => k !== axis);
  let lo = Infinity;
  let hi = -Infinity;
  const v = new THREE.Vector3();
  node.traverse((child) => {
    if (!child.isMesh || !child.geometry || !child.geometry.attributes.position || child.name === "compound-band" || child.name === "groove-paint") return;
    const position = child.geometry.attributes.position;
    local.multiplyMatrices(inverse, child.matrixWorld);
    const step = Math.max(1, Math.floor(position.count / 6000));
    for (let i = 0; i < position.count; i += step) {
      v.fromBufferAttribute(position, i).applyMatrix4(local);
      const r = Math.hypot(v[radial[0]] - centre[radial[0]], v[radial[1]] - centre[radial[1]]);
      if (r < radius * rimShare * 1.02 || r > radius * 0.98) continue;
      if (v[axis] < lo) lo = v[axis];
      if (v[axis] > hi) hi = v[axis];
    }
  });
  if (Number.isFinite(lo) && Number.isFinite(hi) && hi - lo > 0.05) {
    size[axis] = hi - lo;
    centre[axis] = (hi + lo) / 2;
  }
  const key = `${Math.round(radius * 1000)}|${Math.round(rimShare * 1000)}`;
  if (!ringGeometries.has(key)) ringGeometries.set(key, new THREE.RingGeometry(radius * rimShare, radius * 0.995, 48, 1));
  const geometry = ringGeometries.get(key);
  const rings = [-1, 1].map((side) => {
    const ring = new THREE.Mesh(geometry);
    ring.name = "compound-band";
    ring.position.copy(centre);
    ring.position[axis] += side * (size[axis] / 2 + 0.002);
    // RingGeometry faces +Z: turned so it faces out along the axle on each side.
    if (axis === "x") ring.rotation.y = side * (Math.PI / 2);
    else if (axis === "y") ring.rotation.x = -side * (Math.PI / 2);
    else if (side < 0) ring.rotation.y = Math.PI;
    ring.renderOrder = 1;
    // Hidden until a compound is fitted (createAssetCar paints it).
    ring.visible = false;
    node.add(ring);
    return ring;
  });
  const era = tyreMarkingEraOf(year);
  if (era.style === "groove" && era.grooveCount) {
    const offset = -size[axis] / 2 + (size[axis] * Math.min(era.grooveIndex, era.grooveCount)) / (era.grooveCount + 1);
    const band = new THREE.CylinderGeometry(radius * 1.002, radius * 1.002, Math.min(0.014, size[axis] * 0.05), 48, 1, true);
    if (axis === "x") band.rotateZ(Math.PI / 2);
    else if (axis === "z") band.rotateX(Math.PI / 2);
    const groove = new THREE.Mesh(band);
    groove.name = "groove-paint";
    groove.position.copy(centre);
    groove.position[axis] += offset;
    groove.visible = false;
    groove.userData.groove = true;
    node.add(groove);
    rings.push(groove);
  }
  return rings;
};

/** Wheel proxies with the procedural car's interface; `sync` copies them onto every LOD level. */
const wheelProxies = (asset) =>
  WHEEL_NODES.map((name) => {
    const pivot = new THREE.Object3D();
    const spin = new THREE.Object3D();
    pivot.add(spin);
    return { name, pivot, spin, steer: name.startsWith("wheel_f"), radius: asset.metrics?.wheelRadiusM?.[name] || 0.33 };
  });

/** One LOD level: the GLB scene turned to face +X and centred on the middle of the wheelbase. */
export const levelFrom = (gltf, asset, renderer = null) => {
  // The steering node's name when data/car-steering.json says the pipeline split it.
  if (asset && asset.steeringNode === undefined) {
    const row = steeringOf(asset);
    asset = { ...asset, steeringNode: row?.node?.status === "split" ? row.node.name : null };
  }
  // HUD-PIT HP-3: the flap nodes when data/car-flaps.json says the pipeline split them (status split); a fallback
  // row (or none) leaves the GLB with its fixed wing, as before.
  if (asset && asset.flapNodes === undefined) {
    asset = { ...asset, flapNodes: flapNodesFrom(carFlapsOf(asset), asset.season) };
  }
  const holder = new THREE.Group();
  sharpen(gltf.scene, anisotropyFor(renderer));
  const scene = gltf.scene.clone(true);
  scene.rotation.y = -Math.PI / 2; // -Z forward -> +X forward
  scene.position.x = -(asset.metrics?.wheelbaseM || 3.2) / 2;
  scene.traverse((node) => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = false;
    }
  });
  holder.add(scene);
  // A model that brings its own driver: hidden only when driver-figure.json glbDriverMeshes says so; our
  // driver then sits in it (three/assets/helmets.js dressDriver).
  hideGlbDriver(scene, asset);
  const wheels = {};
  WHEEL_NODES.forEach((name) => {
    const node = scene.getObjectByName(name);
    if (node) {
      node.rotation.order = "YXZ";
      wheels[name] = node;
    }
  });
  holder.userData.wheelNodes = wheels;
  // RF-SIM-03: the sidewall the model brings painted with ITS compound (a "tyre"/"tire" material: generic_tyre_sof on
  // the 2012 cars) is drawn as plain rubber, so only our compound marking shows (it left a yellow medium band by the
  // rim under our red soft ring).
  Object.values(wheels).forEach((node) => plainTyreSidewalls(node));
  holder.userData.compoundBands = Object.values(wheels).flatMap((node) => compoundBandsOf(node, asset?.season ?? 2024));
  // RF-3D-05 / RF-SIM-01: the steering wheel split into its own node by the pipeline (data/car-steering.json node,
  // tools/assets/blender/split_steering.py): turned about its local Z (the column) from its rest rotation.
  const steer = asset?.steeringNode && scene.getObjectByName(asset.steeringNode);
  holder.userData.steeringNode = steer ? { node: steer, rest: steer.quaternion.clone() } : null;
  holder.userData.flapNodes = flapNodesOf(scene, asset);
  return holder;
};

/**
 * The GLB's named flap nodes for its season (asset.flapNodes), each with the angle it turns fully
 * open and its rest rotation; [] when the entry names none or the year has no moving flap.
 */
export const flapNodesOf = (scene, asset) => {
  const row = aeroFlapsFor(asset?.season);
  const named = asset?.flapNodes;
  if (!row || !named) return [];
  const wanted = [];
  if (named.rear && named.rear.node) wanted.push({ ...named.rear, part: "rear", maxAngle: rearFlapAngle(row, named.rear.chordM || 0.2) });
  (Array.isArray(named.front) ? named.front : []).forEach((entry) => {
    if (entry && entry.node && frontFlapAngle(row) > 0) wanted.push({ ...entry, part: "front", maxAngle: frontFlapAngle(row) });
  });
  return wanted
    .map((entry) => {
      const node = scene.getObjectByName(entry.node);
      if (!node) return null;
      const axis = entry.axis === "y" || entry.axis === "z" ? entry.axis : "x";
      return { node, axis, sign: entry.sign === -1 ? -1 : 1, part: entry.part, maxAngle: entry.maxAngle, rest: node.rotation[axis] };
    })
    .filter(Boolean);
};

/**
 * A car object that shows `placeholder` (the procedural car) until the GLB
 * arrives. Resolves nothing and never throws: if loading fails the
 * placeholder simply stays.
 */
export const createAssetCar = ({ asset, placeholder, renderer, year, closeUp = false, hero = closeUp }) => {
  const car = new THREE.Group();
  car.name = "asset-car";
  car.add(placeholder);
  const lod = new THREE.LOD();
  lod.visible = false;
  car.add(lod);
  const proxies = wheelProxies(asset);
  const spec = carSpec(year);
  const half = (asset.metrics?.wheelbaseM || 3.2) / 2;
  car.userData.spec = { ...placeholder.userData.spec, era: spec.era, front: half, rear: -half };
  car.userData.wheels = placeholder.userData.wheels;
  // RF-SIM-03: the compound shows on whichever car is drawn - the placeholder's bands and every loaded GLB level's
  // rings (compoundBandsOf) - and a level that arrives later paints the compound already fitted.
  // Starts with the compound the placeholder was built with: Race3D only repaints when it changes, so a GLB that
  // waited for its first change showed the marking its model brings drawn in until the first stop.
  let fitted = placeholder.userData.compound ?? null;
  const paintPlaceholder = placeholder.userData.setCompound || (() => {});
  const paintLevel = (level) => {
    if (fitted === null) return;
    const material = compoundBandMaterial(fitted, year, true);
    const paint = tyreMarkingOf(fitted, year).groove;
    (level.userData.compoundBands || []).forEach((ring) => {
      if (ring.userData.groove) {
        ring.visible = Boolean(paint);
        if (paint) ring.material = groovePaintMaterial(paint);
        return;
      }
      ring.material = material;
      ring.visible = true;
    });
    // Development only: what each GLB car paints, for browser checks (window.__ocTyreDebug).
    if (process.env.NODE_ENV === "development" && typeof window !== "undefined") {
      window.__ocTyreDebug = window.__ocTyreDebug || {};
      window.__ocTyreDebug[asset.id || asset.file || "car"] = { fitted, rings: (level.userData.compoundBands || []).map((ring) => ({ visible: ring.visible, groove: Boolean(ring.userData.groove), at: ring.getWorldPosition(new THREE.Vector3()).toArray().map((n) => Math.round(n * 100) / 100) })) };
    }
  };
  car.userData.setCompound = (next) => {
    fitted = next;
    paintPlaceholder(next);
    levels.forEach(paintLevel);
  };
  // The steering-wheel screen on the real car too (CAM-C4 VIEW-15, three/carModel.js): on the model's own
  // wheel as the asset pipeline measured it (data/car-steering.json, three/assets/steering.js); a car without
  // a measurement keeps the single global offset from the era's head (wheelDisplay.assetOffset).
  // `userData.wheelScreen` is that GLB pose; it is only drawn once the GLB shows (swapIn): until then (or if
  // the GLB never arrives) the screen is the placeholder's own, on the procedural wheel it goes with (RF-3D-05).
  const layout = wheelLayoutFor(year);
  const steering = steeringOf(asset);
  // RF-3D-05 / RF-SIM-01 (three/steeringRig.js): a car whose wheel the pipeline split into its own node turns it with
  // the engine's steerWheel; the screen rides on a pivot with the node's own frame. Without the node (fallback: no
  // wheel measured, only the model's screen, or rejected in review) nothing of the GLB's cockpit turns.
  const node = steering?.node?.status === "split" ? steering.node : null;
  const steerFrame = node ? wheelFrameOf({ centre: glbPointToCar(node.pivot, half * 2), axis: glbDirToCar(node.axis), up: glbDirToCar(node.up) }) : null;
  const steerPivot = steerFrame ? createWheelPivot(steerFrame) : null;
  if (steerPivot) car.add(steerPivot);
  const screenPose = layout ? wheelScreenPose(steering, half * 2, layout.size || WHEEL_DISPLAY.size) : null;
  attachWheelDisplay(car, { ...spec, ...car.userData.spec, year }, WHEEL_DISPLAY.assetOffset || WHEEL_DISPLAY.offset, screenPose, screenPose ? steerPivot : null);
  const glbDisplay = car.userData.setDisplay;
  if (glbDisplay) car.userData.setDisplay = (frame) => (lod.visible ? glbDisplay(frame) : placeholder.userData.setDisplay?.(frame));
  // The driver's eye on the measured wheel (RF-3D-04; cameras.json driverEye): the driver-eye onboards ride
  // there once the GLB shows; before, the procedural head of the placeholder (spec.head).
  const driverEye = driverEyeOf(steering, half * 2);
  car.userData.asset = asset;
  // The procedural car shown until the GLB arrives, and who wants to know when the GLB shows (the
  // seated driver of three/assets/helmets.js).
  car.userData.placeholder = placeholder;
  car.userData.shown = false;
  car.userData.onShow = [];
  // How many levels have arrived: a close-up re-bakes its contact shadow when this changes.
  car.userData.loaded = 0;
  const levels = [];

  /** Copy the proxy wheel angles onto the GLB wheel nodes of every loaded level. */
  car.userData.sync = () => {
    if (!levels.length) return;
    levels.forEach((level) => {
      proxies.forEach((proxy) => {
        const node = level.userData.wheelNodes[proxy.name];
        if (!node) return;
        // Proxy spin is about +Z of the +X-forward frame = +X of the GLB frame.
        node.rotation.x = proxy.spin.rotation.z;
        node.rotation.y = proxy.steer ? proxy.pivot.rotation.y : 0;
      });
    });
  };

  /**
   * RF-3D-05 / RF-SIM-01: the steering wheel by `angle` (rad, + = clockwise from the driver; engine/sim/steering.js
   * steerWheel): the GLB node of every loaded level (a turn of -angle about its column, local Z) and the screen's
   * pivot; the placeholder's procedural wheel too, for as long as it shows.
   */
  car.userData.steeringFrame = steerFrame;
  const spinQ = new THREE.Quaternion();
  const columnZ = new THREE.Vector3(0, 0, 1);
  car.userData.setSteer = (angle) => {
    placeholder.userData.setSteer?.(angle);
    if (!steerFrame) return;
    steerPivot.userData.turn(angle);
    spinQ.setFromAxisAngle(columnZ, -angle);
    for (let k = 0; k < levels.length; k += 1) {
      const split = levels[k].userData.steeringNode;
      if (split) split.node.quaternion.copy(split.rest).multiply(spinQ);
    }
  };

  /** RF-3D-05: the flaps' opening (0..1), on the placeholder and on every loaded level's named nodes. */
  car.userData.setAero = (rear, front) => {
    placeholder.userData.setAero?.(rear, front);
    for (let k = 0; k < levels.length; k += 1) {
      const nodes = levels[k].userData.flapNodes;
      for (let j = 0; j < nodes.length; j += 1) {
        const flap = nodes[j];
        flap.node.rotation[flap.axis] = flap.rest + flap.sign * flap.maxAngle * flapEase(flap.part === "rear" ? rear : front);
      }
    }
  };

  const swapIn = () => {
    if (lod.visible) return;
    lod.visible = true;
    placeholder.visible = false;
    if (driverEye) car.userData.spec.driverEye = driverEye;
    car.userData.wheels = proxies;
    car.userData.shown = true;
    (car.userData.onShow || []).forEach((listener) => listener());
  };

  const load = ({ entry, distance }) => {
    loadGltf(entry.file, renderer)
      .then((gltf) => {
        const object = levelFrom(gltf, asset, renderer);
        paintLevel(object);
        levels.push(object);
        lod.addLevel(object, distance);
        car.userData.loaded += 1;
        swapIn();
      })
      .catch(() => {});
  };

  const lightest = asset.lods.length - 1;
  if (closeUp) {
    // LOD2 for a body in a blink, then the best level; both always in view whatever the distance.
    [
      { entry: asset.lods[lightest], distance: Infinity },
      { entry: (hero && asset.hero) || asset.lods[0], distance: 0 },
    ]
      .filter((step, index, list) => step.entry && (index === 0 || step.entry !== list[0].entry))
      .forEach(load);
    return car;
  }

  // Race: the lightest level now, the others when the camera first comes near enough.
  const distanceOf = (level) => LOD_DISTANCES[level] ?? level * 40;
  load({ entry: asset.lods[lightest], distance: distanceOf(lightest) });
  let next = lightest - 1; // the next level to ask for
  const world = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const frustum = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  const sphere = new THREE.Sphere(world, 3.5);
  /** Is the car in the camera's view? (cameras without a projection, e.g. in tests, count as yes) */
  const inView = (camera) => {
    if (!camera.projectionMatrix) return true;
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewProjection);
    return frustum.intersectsSphere(sphere);
  };
  /** Ask for every level whose range the camera at `distance` metres is (nearly) in. */
  car.userData.upgradeFor = (distance) => {
    while (next >= 0 && distance < distanceOf(next + 1) * UPGRADE_MARGIN) {
      load({ entry: asset.lods[next], distance: distanceOf(next) });
      next -= 1;
    }
  };
  const update = lod.update.bind(lod);
  lod.update = (camera) => {
    if (next >= 0) {
      eye.setFromMatrixPosition(camera.matrixWorld);
      world.setFromMatrixPosition(lod.matrixWorld);
      const distance = eye.distanceTo(world) / (camera.zoom || 1);
      if (distance < distanceOf(next + 1) * UPGRADE_MARGIN && inView(camera)) car.userData.upgradeFor(distance);
    }
    update(camera);
  };
  return car;
};
