/**
 * A processed car GLB as the race view wants a car (RF-3D-01, RF-3D-05).
 *
 * The pipeline delivers every car the same way: metres, Y up, nose to -Z,
 * origin on the rear axle at ground level, and wheel nodes (wheel_fl, wheel_fr,
 * wheel_rl, wheel_rr, plus wheel_ml/mr for a tandem) at the hubs. The procedural cars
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
import { AERO_FLAPS, aeroFlapsFor, flapEase, frontFlapAngle, rearFlapAngle } from "../aeroFlaps";
import { LOD_DISTANCES } from "./manifest";
import { loadGltf } from "./loader";
import { anisotropyFor } from "../studio";
import { attachWheelDisplay, compoundBandMaterial, groovePaintMaterial, tyreMarkingEraOf, tyreMarkingOf } from "../carModel";
import TYRE_MARKINGS from "../../data/balance/tyre-markings.json";
import { WHEEL_DISPLAY, wheelLayoutFor } from "../wheelDisplay";
import { driverEyeOf, glbDirToCar, glbPointToCar, steeringOf, wheelScreenPose } from "./steering";
import { createWheelPivot, wheelFrameOf } from "../steeringRig";
import { hideGlbDriver } from "./helmets";
import { carFlapsOf, flapNodesFrom, noDerivatives } from "./carFlaps";
import { applyDamage, restOf } from "../fx/carDamage";
import { tyreProfileOf } from "./carTyres";
import { fitTread, paintGrooveOffset } from "./formulaTread";
import PERIOD from "../../data/balance/formula-tyres.json";
import { tyreSupplierId } from "../../tyreIdentity";
import { measureProfile, profileSurface, weldedSidewallGeometry } from "../tyreSidewall";
import { applySuspension } from "../suspension";
import cameraData from "../../data/balance/cameras.json";

// start-procedure.md §3: a long lens shows a far car as large as a near one (cameras.json lodRefVfovDeg).
const LOD_REF_TAN = Math.tan(((cameraData.lodRefVfovDeg ?? 50) * Math.PI) / 360);
/** How much nearer than its distance a car looks through `camera` (≥ 1: a lens wider than the reference changes nothing). */
export const lensZoomOf = (camera) => (camera && camera.isPerspectiveCamera && camera.fov > 0 ? Math.max(1, LOD_REF_TAN / Math.tan((camera.fov * Math.PI) / 360)) : 1);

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
// A few older imports declare an empty list. Keep looking for the standard hubs.
const wheelNamesOf = (asset) => asset.wheelNodes?.length ? asset.wheelNodes : WHEEL_NODES;

/**
 * One shared plain-rubber material per colour (tyre-markings.json rubber), for the tyre sidewalls of a GLB the
 * pipeline did not split (a "tyre"/"tire" material). A split GLB (data/car-tyres.json) already brings its tyres as
 * plain-rubber meshes `tyre_fl|fr|rl|rr` with no texture, whatever material its author shared with them.
 */
const plainRubber = new Map();
const TYRE_MATERIAL = /tyre|tire|pirelli|bridgestone|goodyear|michelin|dunlop|avon|firestone|sidewall/i;
const WELDED_WALL = { "2019-red-bull": "Meshpart3Mtl", "2021-alpine": "tyre_side" };
const TREAD_MATERIAL = /tread/i;
export const plainTyreSidewalls = (node) => {
  node.traverse((child) => {
    if (!child.isMesh || !child.material || Array.isArray(child.material)) return;
    if (child.material.userData?.periodSidewall) return;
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

const OWN_MESHES = new Set(["compound-band", "groove-paint"]);
const grooveGeometries = new Map();

/**
 * RF-SIM-03 / RF-3D-05: the compound's marking on a GLB wheel node - on both faces of the tyre, a surface that follows
 * the sidewall's bulge (three/tyreSidewall.js profileSurface) from the rim's edge to the tread, a few millimetres out of
 * the rubber, carrying the sidewall drawing (three/carModel.js compoundBandMaterial, opaque: it also hides whatever the
 * model brings drawn in); and in the grooved-tyre seasons with a painted groove (tyre-markings.json) a thin band round
 * the tread on that groove. The profile is the pipeline's (`profile`, data/car-tyres.json via carTyres.js
 * tyreProfileOf); without it, measured on the node's own vertices (measureProfile, with the era's rim from
 * carBody.js carSpec). Children of the wheel node, so they spin, steer and leave the car with the wheel at a stop.
 * Returns the meshes, hidden until a compound is fitted (none for a node without geometry).
 */
export const compoundBandsOf = (node, year = 2024, profile = null, nativeWall = null) => {
  let measured = null;
  if (profile && Array.isArray(profile.rows) && profile.rows.length >= 2) {
    measured = { axis: "x", centre: profile.centre || [0, 0, 0], rows: profile.rows, radius: profile.radius || profile.rows[profile.rows.length - 1][0], source: "pipeline" };
  } else {
    const spec = carSpec(year);
    const rimShare = spec.tf && spec.tf.rim && spec.tf.r ? (spec.tf.rim / spec.tf.r) * 1.04 : 0.62;
    measured = measureProfile(node, rimShare, { skip: (child) => OWN_MESHES.has(child.name) });
    if (measured) measured.source = "measured";
  }
  if (!measured) return [];
  const { axis, centre, rows, radius } = measured;
  // The new separated mesh carries matching UVs on both faces. Use those
  // directly instead of drawing over the rubber with two more shells.
  if (nativeWall) nativeWall.userData.profileSource = measured.source;
  const bands = nativeWall ? [nativeWall] : [-1, 1].map((side) => {
    const band = new THREE.Mesh(profileSurface(rows, side, { centre, axis }));
    band.name = "compound-band";
    band.userData.side = side;
    band.userData.profileSource = measured.source;
    band.renderOrder = 1;
    // Hidden until a compound is fitted (createAssetCar paints it).
    band.visible = false;
    node.add(band);
    return band;
  });
  const era = tyreMarkingEraOf(year);
  if (era.style === "groove" && era.grooveCount) {
    // The tread's width: between the two faces' shoulders (the profile's outermost row).
    const last = rows[rows.length - 1];
    const width = last[1] + last[2];
    const offset = nativeWall ? paintGrooveOffset(node, era) : -last[1] + (width * Math.min(era.grooveIndex, era.grooveCount)) / (era.grooveCount + 1);
    // Keep the stripe down inside the second channel from the inboard edge.
    const detailed = nativeWall?.material.userData.recessed;
    const ringRadius = detailed ? radius - PERIOD.grooves.depthM + 0.0007 : radius * 1.002;
    const ringWidth = nativeWall ? PERIOD.grooves.widthM * 0.69 : Math.min(0.014, width * 0.05);
    const key = [axis, ringRadius, ringWidth].join("|");
    if (!grooveGeometries.has(key)) {
      const ring = new THREE.CylinderGeometry(ringRadius, ringRadius, ringWidth, nativeWall ? 96 : 48, 1, true);
      ring.userData.shared = true;
      if (axis === "x") ring.rotateZ(Math.PI / 2);
      else if (axis === "z") ring.rotateX(Math.PI / 2);
      grooveGeometries.set(key, ring);
    }
    const groove = new THREE.Mesh(grooveGeometries.get(key));
    groove.name = "groove-paint";
    groove.position.fromArray(centre);
    groove.position[axis] += offset;
    groove.visible = false;
    groove.userData.groove = true;
    node.add(groove);
    bands.push(groove);
  }
  return bands;
};

/** Wheel proxies with the procedural car's interface; `sync` copies them onto every LOD level. */
const wheelProxies = (asset) =>
  wheelNamesOf(asset).map((name) => {
    const pivot = new THREE.Object3D();
    const spin = new THREE.Object3D();
    pivot.add(spin);
    const tandem = name.startsWith("wheel_m");
    const steeringRatio = tandem ? -asset.metrics.wheelHubs[name][2] / asset.metrics.wheelbaseM : 1;
    return { name, pivot, spin, steeringRatio, steer: tandem || name.startsWith("wheel_f"), radius: asset.metrics?.wheelRadiusM?.[name] || 0.33 };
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
  const carriers = {};
  wheelNamesOf(asset).forEach((name) => {
    const node = scene.getObjectByName(name);
    if (node) {
      // Steer (Y) outside camber (Z, INCIDENTS INC-5 damage) outside the spin (X): with no camber the same as YXZ.
      node.rotation.order = "YZX";
      wheels[name] = node;
      // The caliper and non-rotating 2009 fairing are on the upright. They stay
      // on the car when the pit crew slides the rotating assembly off the axle.
      const carrier = asset.formulaId && scene.getObjectByName("carrier_" + name.slice(6));
      if (carrier && carrier.parent === node.parent) {
        carrier.rotation.order = "YZX";
        carriers[name] = carrier;
      }
    }
  });
  holder.userData.wheelNodes = wheels;
  holder.userData.wheelCarriers = carriers;
  // RF-3D-05 (three/suspension.js): each wheel's hub in the car frame (+x forward, +z right; the pipeline's measured
  // hub, else the node's origin) and the car's up in its parent's frame, so the body can pitch and roll over wheels
  // that keep to the road.
  holder.updateMatrixWorld(true);
  const halfBase = (asset.metrics?.wheelbaseM || 3.2) / 2;
  holder.userData.suspension = Object.entries(wheels).map(([name, node]) => {
    const hub = asset.metrics?.wheelHubs?.[name];
    const at = hub ? new THREE.Vector3(-hub[2] - halfBase, hub[1], hub[0]) : node.getWorldPosition(new THREE.Vector3());
    const inverse = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().copy(node.parent.matrixWorld).invert());
    const up = new THREE.Vector3(0, 1, 0).applyMatrix3(inverse);
    const radius = asset.metrics?.wheelRadiusM?.[name];
    const rest = hub && radius > 0 ? radius - at.y : 0;
    const corner = WHEEL_NODES.indexOf(name.replace("wheel_m", "wheel_f"));
    return { node, x: at.x, z: at.z, corner, rest, up: { x: up.x, y: up.y, z: up.z }, applied: 0 };
  });
  Object.entries(carriers).forEach(([name, carrier]) => {
    const suspension = holder.userData.suspension;
    const hub = suspension.find((part) => part.node === wheels[name]);
    suspension.push({ ...hub, node: carrier });
  });
  // RF-SIM-03: the sidewall the model brings painted with ITS compound (a "tyre"/"tire" material: generic_tyre_sof on
  // the 2012 cars) is drawn as plain rubber, so only our compound marking shows (it left a yellow medium band by the
  // rim under our red soft ring).
  Object.values(wheels).forEach((node) => plainTyreSidewalls(node));
  // The marking follows the sidewall the pipeline measured (data/car-tyres.json), else one measured here.
  holder.userData.treads = [];
  holder.userData.compoundBands = Object.entries(wheels).flatMap(([name, node]) => {
    const profile = tyreProfileOf(asset, name);
    let wall = null;
    if (asset?.formulaId && profile) {
      node.traverse((child) => {
        const flags = child.material?.userData;
        if (flags?.periodSidewall) wall = child;
        if (flags?.periodTread) holder.userData.treads.push({ node, dry: child, profile });
      });
    }
    return compoundBandsOf(node, asset?.season ?? 2024, profile, wall);
  });
  const weldedMaterial = asset.metrics?.wheels === "static" && WELDED_WALL[`${asset.season}-${asset.teamRef}`];
  if (weldedMaterial) {
    scene.traverse((node) => {
      if (!node.isMesh || node.material?.name !== weldedMaterial) return;
      node.geometry = weldedSidewallGeometry(node.geometry);
      holder.userData.compoundBands.push(node);
    });
  }
  // RF-3D-05 / RF-SIM-01: the steering wheel split into its own node by the pipeline (data/car-steering.json node,
  // tools/assets/blender/split_steering.py): turned about its local Z (the column) from its rest rotation.
  const steer = asset?.steeringNode && scene.getObjectByName(asset.steeringNode);
  holder.userData.steeringNode = steer ? { node: steer, rest: steer.quaternion.clone() } : null;
  holder.userData.flapNodes = flapNodesOf(scene, asset);
  holder.userData.damageNodes = damageNodesOf(scene, wheels, asset, holder.userData.flapNodes, carriers);
  return holder;
};

/**
 * INCIDENTS INC-5 (RF-DEV-08, RF-3D-05): the nodes the damage is drawn on in one GLB level - the pipeline's
 * `front_wing` with its endplates `front_wing_ep_l/_r` (data/car-frontwing.json; absent on a fallback car, which then
 * shows only the wheel damage) and the wheel nodes. Never on a no-derivatives model (SRS 3.3: its nodes stay as they
 * are). The front flaps of active aero ride on the wing and go with it.
 */
export const damageNodesOf = (scene, wheels, asset, flapNodes = [], carriers = {}) => {
  if (noDerivatives(asset)) return null;
  const wing = scene.getObjectByName("front_wing");
  const wheelNodes = {};
  Object.entries(wheels || {}).forEach(([name, node]) => {
    wheelNodes[name.slice(6)] = { node, carrier: carriers[name], side: Math.sign(node.position.x) || (name.endsWith("l") ? -1 : 1), applied: 0 };
  });
  return {
    frame: "glb",
    wing: wing ? { node: wing, rest: restOf(wing) } : null,
    plates: { l: scene.getObjectByName("front_wing_ep_l") || null, r: scene.getObjectByName("front_wing_ep_r") || null },
    flaps: wing ? (flapNodes || []).filter((flap) => flap.part === "front").map((flap) => flap.node) : [],
    wheels: wheelNodes,
  };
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
      // Blender's travel uses both chord lines and the actual closed gap.
      // Models without it keep the per-era fallback.
      const calibrated = asset.formulaId && Number.isFinite(entry.angleRad) && entry.angleRad > 0;
      const maxAngle = calibrated ? Math.min(AERO_FLAPS.maxRearAngleRad, entry.angleRad) : entry.maxAngle;
      const flap = { node, axis, sign: entry.sign === -1 ? -1 : 1, part: entry.part, maxAngle, rest: node.rotation[axis] };
      const hinge = entry.hinge;
      if (calibrated && entry.part === "front" && Array.isArray(hinge) && hinge.length === 3 && hinge.every(Number.isFinite)) {
        const direction = new THREE.Vector3().fromArray(hinge);
        if (direction.lengthSq() > 0) {
          flap.direction = direction.normalize();
          flap.restQ = node.quaternion.clone();
          flap.turnQ = new THREE.Quaternion();
        }
      }
      return flap;
    })
    .filter(Boolean);
};

/** Absolute rotation about the two bearing centres. Reuse the same quaternions every frame. */
export const poseFlap = (flap, share) => {
  const radians = flap.sign * flap.maxAngle * flapEase(share);
  if (flap.direction) {
    flap.turnQ.setFromAxisAngle(flap.direction, radians);
    flap.node.quaternion.copy(flap.restQ).multiply(flap.turnQ);
  } else {
    flap.node.rotation[flap.axis] = flap.rest + radians;
  }
};

/** RF-SIM-03. Both streamed race LODs and the showroom use the same fitting. */
export function fitLevelCompound(level, asset, year, compound) {
  const supplier = asset?.tyres?.supplier || tyreSupplierId(year, asset?.teamRef);
  const fitted = compound ?? "dry";
  const material = compoundBandMaterial(fitted, year, true, supplier);
  const paint = tyreMarkingOf(fitted, year).groove;
  for (const ring of level.userData.compoundBands || []) {
    if (ring.userData.groove) {
      ring.visible = Boolean(paint);
      if (paint) ring.material = groovePaintMaterial(paint);
    } else {
      ring.material = material;
      ring.visible = true;
    }
  }
  for (const tread of level.userData.treads || []) fitTread(tread, fitted);
}

/**
 * A car object that shows `placeholder` (the procedural car) until the GLB
 * arrives. Resolves nothing and never throws: if loading fails the
 * placeholder simply stays. `dress(level)` runs on each level as it arrives, still at rest (three/ownCar/ownCar.js).
 */
export const createAssetCar = ({ asset, placeholder, renderer, year, closeUp = false, hero = closeUp, dress = null, prepareLevel = null }) => {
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
    fitLevelCompound(level, asset, year, fitted);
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
  // Development only: fit a compound on every GLB car built so far from a browser check
  // (window.__ocTyreCars.<id>.forEach((fit) => fit("soft"))).
  if (process.env.NODE_ENV === "development" && typeof window !== "undefined") {
    const id = asset.id || `${asset.season}-${asset.teamRef}`;
    window.__ocTyreCars = window.__ocTyreCars || {};
    window.__ocTyreCars[id] = [...(window.__ocTyreCars[id] || []), (next) => car.userData.setCompound(next)];
  }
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
  // Dash-mounted instruments (e.g. the FW45) stay in the cockpit when
  // the driver turns the wheel. The column and both hands still rotate.
  attachWheelDisplay(car, { ...spec, ...car.userData.spec, year }, WHEEL_DISPLAY.assetOffset || WHEEL_DISPLAY.offset, screenPose, screenPose && !steering?.fixed ? steerPivot : null);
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

  // RF-3D-05 (three/suspension.js): the body's own pitch and roll undone at the wheels, on the placeholder and on every
  // loaded level (a level that arrives later catches up on the next frame).
  car.userData.setSuspension = (pitch, roll, offsets) => {
    placeholder.userData.setSuspension?.(pitch, roll, offsets);
    levels.forEach((level) => applySuspension(level.userData.suspension, pitch, roll, offsets));
  };

  /** Copy the proxy wheel angles onto the GLB wheel nodes of every loaded level. */
  car.userData.sync = () => {
    if (!levels.length) return;
    levels.forEach((level) => {
      proxies.forEach((proxy) => {
        const node = level.userData.wheelNodes[proxy.name];
        if (!node) return;
        // Proxy spin is about +Z of the +X-forward frame = +X of the GLB frame.
        node.rotation.x = proxy.spin.rotation.z;
        const steer = proxy.steer ? proxy.pivot.rotation.y : 0;
        node.rotation.y = proxy.steeringRatio === 1 ? steer : Math.atan(proxy.steeringRatio * Math.tan(steer));
        const fixed = level.userData.wheelCarriers[proxy.name];
        if (fixed) fixed.rotation.y = node.rotation.y;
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

  /**
   * INCIDENTS INC-5 (RF-DEV-08): the engine's damage as a look (three/fx/carDamage.js damageLookOf), on the placeholder
   * and on every loaded level; a level that arrives later gets the last look.
   */
  let damageLook = null;
  car.userData.setDamage = (look) => {
    damageLook = look;
    placeholder.userData.setDamage?.(look);
    for (let k = 0; k < levels.length; k += 1) applyDamage(levels[k].userData.damageNodes, look);
  };
  /** The front wing as drawn now (the shown GLB level's node, else the placeholder's group), for a lost part's copy. */
  car.userData.frontWingNode = () => {
    if (lod.visible && lod.levels.length) {
      const shown = lod.levels.find((level) => level.object.visible) || lod.levels[0];
      const node = shown.object.userData.damageNodes?.wing?.node;
      if (node) return node;
    }
    return placeholder.userData.frontWingNode || null;
  };

  /** RF-3D-05: the flaps' opening (0..1), on the placeholder and on every loaded level's named nodes. */
  car.userData.setAero = (rear, front) => {
    placeholder.userData.setAero?.(rear, front);
    for (let k = 0; k < levels.length; k += 1) {
      const nodes = levels[k].userData.flapNodes;
      for (let j = 0; j < nodes.length; j += 1) {
        const flap = nodes[j];
        poseFlap(flap, flap.part === "rear" ? rear : front);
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
    return loadGltf(entry.file, renderer)
      .then(async (gltf) => {
        const object = levelFrom(gltf, asset, renderer);
        dress?.(object);
        if (prepareLevel && levels.length) await prepareLevel(object);
        paintLevel(object);
        if (damageLook) applyDamage(object.userData.damageNodes, damageLook);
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
  // Resolved also on error: the procedural fallback is then the first level.
  car.userData.firstLevel = load({ entry: asset.lods[lightest], distance: distanceOf(lightest) });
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
    // The level by the distance the car looks at through this lens (lensZoomOf), not only by metres.
    const lens = lensZoomOf(camera);
    if (next >= 0) {
      eye.setFromMatrixPosition(camera.matrixWorld);
      world.setFromMatrixPosition(lod.matrixWorld);
      const distance = eye.distanceTo(world) / ((camera.zoom || 1) * lens);
      if (distance < distanceOf(next + 1) * UPGRADE_MARGIN && inView(camera)) car.userData.upgradeFor(distance);
    }
    // THREE.LOD reads only matrixWorld and zoom of the camera.
    update(lens > 1 ? { matrixWorld: camera.matrixWorld, zoom: (camera.zoom || 1) * lens } : camera);
  };
  return car;
};
