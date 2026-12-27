/**
 * HUD-PIT HP-5 (docs/manager/HUD-PIT.md §6.2): the pit crew of the race view behind the HP-0 hook
 * `pitCrewRig.update(entry, pose, stopPlan, ctx)`, called by three/Race3D.js once per car and frame. RF-SIM-12,
 * RF-STF-07, RF-3D-02, RF-3D-04, RF-3D-06, RNF-02, RNF-04, RNF-05, RNF-07.
 *
 * What it draws, all from three/pitCrew.js crewPoseAt on the engine's stop clock (trail `stopT`, the stop plan
 * `stopPlan` of planStop; the quick replay, without either, gets pitCrew.genericStopPlan stretched to the stop):
 *  - the crew of the era at its posts around the car's box (data/balance/pit-crew.json), each in the pose of its
 *    role for this instant - the generated mechanic of data/pit-crew-assets.json (a skinned GLB with 15 bones, posed
 *    by hand like three/steeringRig.js: no AnimationMixer) with its tool on its hand, or, when that file or its GLB is
 *    missing (public/manager-assets is not in git), the capsules of before (shared geometry) at the same posts, at
 *    the pose's height (RF-3D-02);
 *  - the car lifted by the jacks and each wheel coming off and going back on inside its own window (the procedural
 *    car's `userData.wheels` pivots or the GLB's wheel nodes; a generic tyre for the cars listed in
 *    wheelSwap.useProxy), the old compound held from the moment the live race fits the new one until the last gun is
 *    on (syncCompound; car-wide on the procedural car and on the GLB's compound rings), the spare wheels in the hands
 *    of the men who fit them and the old ones carried away by the men who take them off (wheelSwap.carry);
 *  - the lollipop raised, or the lights gantry turning green, on release.
 * Every team's crew waits at its box on the lane's path `crewLeadSec` before its car arrives (CAM-3, broadcast.json
 * sequences.pitStop) and stays there after the release until the car is `lod.lingerM` away.
 *
 * Performance (RNF-02): geometries, materials and parsed GLB shared by every team (materials cached by colour); the
 * figures and tools of a car are built once per stop layout and LOD tier; nothing is allocated in the per-frame path;
 * figures (LOD0 within `lod.fullCrewM`/2 of the camera, LOD1 beyond) up to `lod.silhouetteM`, nothing further; the
 * capsules only when the crew files are missing. The camera
 * comes from a probe mesh that draws nothing (onBeforeRender), because the hook does not receive it.
 */

import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { own } from "./fx/strays";
import { boxPointOf, etaToBox } from "../components/director/pitSequence";
import { pitPoseAtMetres } from "../engine/trackGeometry";
import { pitBoxPoseOf } from "./pitLanePose";
import broadcast from "../data/balance/broadcast.json";
import pitBalance from "../data/balance/race-pit.json";
import CREW_ASSETS from "../data/pit-crew-assets.json";
import { COMPOUND_COLORS } from "./carModel";
import { crewLayoutFor, crewPoseInto, crewStateFor, genericStopPlan, PIT_CREW } from "./pitCrew";
import { WHEELS } from "../engine/sim/pitStop";
import { loadGltfUrl } from "./assets/loader";
import { kitBrandOf, suitOf } from "./ownKit/kit";
import { crewMaterialFor, crewToolColour } from "./ownKit/crewKit";
import { createOwnGarages } from "./ownKit/garageKit";

const CREW_LEAD_SEC = broadcast.sequences.pitStop.crewLeadSec;
const BOX_DECEL = pitBalance.pitLane.boxDecel;
const CAPSULE = PIT_CREW.capsule;
const LOD = PIT_CREW.lod;
const BONES = ["root", "pelvis", "spine", "chest", "head", "upperArm.L", "upperArm.R", "foreArm.L", "foreArm.R", "hand.L", "hand.R", "thigh.L", "thigh.R", "shin.L", "shin.R"];
const DEG = Math.PI / 180;

/** glTF node names as three's GLTFLoader keeps them (PropertyBinding.sanitizeNodeName drops the dots). */
export const boneNodeName = (bone) => THREE.PropertyBinding.sanitizeNodeName(bone);

/** The poses as quaternions, once (RNF-02): POSE_Q[kind][pose] = Quaternion[15] in BONES order. */
const POSE_Q = Object.fromEntries(
  Object.entries(PIT_CREW.poses || {}).map(([kind, table]) => [
    kind,
    Object.fromEntries(Object.entries(table).map(([name, pose]) => [name, BONES.map((bone) => new THREE.Quaternion().fromArray(pose.bones[bone] || [0, 0, 0, 1]))])),
  ]),
);

/** The URL of a file of the crew manifest, versioned by its hash (RNF-04). */
export const crewAssetUrl = (file, manifest = CREW_ASSETS) => `${process.env.PUBLIC_URL || ""}${manifest.baseUrl || "/manager-assets/crew/"}${file}?v=${manifest.hash || "0"}`;
/** Cache Storage family of the crew files (cacheStore.namedCache): a new manifest hash drops the old files. */
export const crewCacheFamily = (manifest = CREW_ASSETS) => ({ prefix: "overcut-manager-crew-", hash: manifest.hash || "0" });

// ------------------------------------------------------------------ shared geometry and materials (RNF-02)

let capsuleGeometry = null;
let headGeometry = null;
let tyreGeometry = null;
const materialCache = new Map();
const sharedMaterial = (key, make) => {
  if (!materialCache.has(key)) materialCache.set(key, make());
  return materialCache.get(key);
};
const capsuleMaterial = (color) => sharedMaterial(`capsule|${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
const helmetMaterial = () => sharedMaterial("capsule|helmet", () => new THREE.MeshStandardMaterial({ color: CAPSULE.helmetColor, roughness: 0.4 }));
const tyreMaterial = (compound) => sharedMaterial(`tyre|${compound || "none"}`, () => new THREE.MeshStandardMaterial({ color: "#151515", roughness: 0.85, emissive: new THREE.Color(COMPOUND_COLORS[compound] || "#151515"), emissiveIntensity: compound ? 0.12 : 0 }));
const bandMaterial = (compound) => sharedMaterial(`band|${compound || "none"}`, () => new THREE.MeshStandardMaterial({ color: COMPOUND_COLORS[compound] || "#e8e4d8", roughness: 0.6 }));

const geometries = () => {
  if (!capsuleGeometry) {
    capsuleGeometry = new THREE.CapsuleGeometry(CAPSULE.radiusM, CAPSULE.lengthM, 4, 8);
    headGeometry = new THREE.SphereGeometry(CAPSULE.headM, 10, 8);
    // A generic tyre of radius 1 (scaled to the car's wheel), axle along z (the car frame's lateral axis).
    tyreGeometry = new THREE.CylinderGeometry(1, 1, 0.9, 20, 1, false).rotateX(Math.PI / 2);
  }
  return { capsule: capsuleGeometry, head: headGeometry, tyre: tyreGeometry };
};

// ------------------------------------------------------------------ the GLB of the figure and the tools

/**
 * Tint a cloned figure for a team: suit slots in the team colours, gloves and boots dark (pit-crew.json tint). `own`
 * ({ brand, year, short, name }): an own team's overalls and helmet instead (RF-CAR-06, three/ownKit).
 */
const tintFigure = (root, color, color2, own = null) => {
  const tint = PIT_CREW.tint;
  root.traverse((node) => {
    if (!node.isMesh) return;
    const swap = (material) => {
      const name = material.name || "";
      const kit = own && crewMaterialFor({ mesh: node, frame: root, material, ...own });
      if (kit) return kit;
      const colour =
        name === "suit_primary" || name === "crew_helmet" ? color : name === "suit_secondary" ? (tint.secondaryFromColor2 && color2) || color : name === "gloves" ? tint.gloves : name === "boots" ? tint.boots : name === "visor" ? tint.visor : null;
      if (!colour) return material;
      return sharedMaterial(`figure|${name}|${colour}`, () => {
        const copy = material.clone();
        copy.color?.set(colour);
        return copy;
      });
    };
    node.material = Array.isArray(node.material) ? node.material.map(swap) : swap(node.material);
    node.frustumCulled = false;
  });
};

/**
 * The parsed crew files of `manifest` (figure by LOD, tools by id), loaded once per rig on first need. Resolves to
 * { figure: { lod0, lod1 }, tools: { id: Object3D } }; a missing manifest or file leaves its slot null (capsules,
 * no tool) - never throws (RF-3D-02).
 */
const loadCrewAssets = (manifest, renderer, load) => {
  const family = crewCacheFamily(manifest);
  const fetchOne = (file) => (file ? Promise.resolve().then(() => load(crewAssetUrl(file, manifest), renderer, { family, label: file })).then((gltf) => gltf.scene).catch(() => null) : Promise.resolve(null));
  const figureLods = manifest.figure && Array.isArray(manifest.figure.lod) ? manifest.figure.lod : [];
  const tools = Array.isArray(manifest.tools) ? manifest.tools : [];
  return Promise.all([
    Promise.all(figureLods.map((lod) => fetchOne(lod.file).then((scene) => [lod.name, scene]))),
    Promise.all(tools.map((tool) => fetchOne((tool.lod && tool.lod[0] && tool.lod[0].file) || tool.file).then((scene) => [tool.id, scene]))),
  ]).then(([figures, toolScenes]) => ({ figure: Object.fromEntries(figures.filter(([, s]) => s)), tools: Object.fromEntries(toolScenes.filter(([, s]) => s)) }));
};

// ------------------------------------------------------------------ the car: lift, wheels, compound

/**
 * The car's geometry for the crew posts (car frame): axles, half track and wheel radius.
 *
 * A GLB car (three/assets/assetCar.js) measures them in its manifest (`userData.asset.metrics`: wheelbase, front and
 * rear track, wheel radii; the GLB is centred on the middle of the wheelbase) - its `userData.wheels` are angle
 * proxies at the origin, not wheels: before 07/12/2026 the crew of every GLB car was laid out round a car with no
 * wheelbase and no track, so the wheel men stood beside the cockpit, inside the car and in the onboard camera
 * (Albert Park 2012, Ferrari). The procedural car's wheel pivots are its wheels. A geometry with no wheelbase or no
 * track falls back to the spec's axles and pit-crew.json defaultGeometry.
 */
const carGeometryOf = (object) => {
  const metrics = object?.userData?.asset?.metrics;
  if (metrics && Number.isFinite(metrics.wheelbaseM) && metrics.wheelbaseM > 1) {
    const half = metrics.wheelbaseM / 2;
    const tracks = [metrics.trackFrontM, metrics.trackRearM].filter(Number.isFinite);
    const radii = Object.values(metrics.wheelRadiusM || {}).filter(Number.isFinite);
    const middle = metrics.wheelHubs?.wheel_ml;
    return {
      frontX: half,
      rearX: -half,
      ...(middle && { tandem: { x: -middle[2] - half, trackHalf: Math.abs(middle[0]), radius: metrics.wheelRadiusM.wheel_ml } }),
      trackHalf: tracks.length ? Math.max(...tracks) / 2 : PIT_CREW.defaultGeometry.trackHalf,
      wheelRadius: radii.length ? Math.max(...radii) : PIT_CREW.defaultGeometry.wheelRadius,
    };
  }
  const wheels = object?.userData?.wheels;
  const fromSpec = () => {
    const spec = object?.userData?.spec;
    return spec && Number.isFinite(spec.front) && Number.isFinite(spec.rear) && spec.front - spec.rear > 1 ? { frontX: spec.front, rearX: spec.rear } : {};
  };
  if (!Array.isArray(wheels) || wheels.length < 4) return fromSpec();
  let front = -Infinity;
  let rear = Infinity;
  let half = 0;
  let radius = 0;
  wheels.forEach((w) => {
    const p = w.pivot.position;
    front = Math.max(front, p.x);
    rear = Math.min(rear, p.x);
    half = Math.max(half, Math.abs(p.z));
    radius = Math.max(radius, w.radius || 0);
  });
  if (!(front - rear > 1) || !(half > 0.3)) return fromSpec();
  return { frontX: front, rearX: rear, trackHalf: half, wheelRadius: radius || PIT_CREW.defaultGeometry.wheelRadius };
};
export { carGeometryOf };

/** The wheels the view can move, by corner: [{ wheel, node, axis, sign, rest }] (procedural pivots or GLB nodes). */
const movableWheelsOf = (object) => {
  const out = [];
  if (!object) return out;
  const lod = object.children ? object.children.find((child) => child.isLOD) : null;
  const glbShown = lod && lod.visible && lod.levels.length > 0;
  if (glbShown) {
    object.updateWorldMatrix(true, true);
    const carScale = object.getWorldScale(new THREE.Vector3()).x || 1;
    lod.levels.forEach((level) => {
      const nodes = level.object.userData.wheelNodes || {};
      Object.entries(nodes).forEach(([name, node]) => {
        if (!node) return;
        // The P34's two adjacent front hubs share the same side's stop timing.
        const wheel = name.slice(6).replace(/^m/, "f");
        if (!WHEELS.includes(wheel)) return;
        // The GLB frame: the axle is the node's parent X (assetCar.js sync); outward = the side its rest x is on;
        // `unit` turns car metres into the parent's units (once per stop, RNF-02).
        const parentScale = node.parent ? node.parent.getWorldScale(new THREE.Vector3()).x || carScale : carScale;
        out.push({ wheel, node, axis: "x", sign: Math.sign(node.position.x) || (wheel[1] === "l" ? -1 : 1), rest: node.position.x, unit: carScale / parentScale });
      });
    });
    return out;
  }
  (object.userData.wheels || []).forEach((w) => {
    const p = w.pivot.position;
    const wheel = `${p.x >= 0 ? "f" : "r"}${p.z >= 0 ? "r" : "l"}`;
    out.push({ wheel, node: w.pivot, axis: "z", sign: Math.sign(p.z) || 1, rest: p.z, unit: 1 });
  });
  return out;
};

/** The garage side of the lane in the car frame (+1 = +z, the right of travel): circuit.pit.side, right without one. */
const garageSideOf = (circuit) => (circuit && circuit.pit && circuit.pit.side < 0 ? -1 : 1);

/**
 * The crew walking back to the garage after the release (`k` = 0..1 of the way, from the car's distance from its
 * box): every man moved towards the garage side by retreat.walkM × ease(k), the old wheels in their hands with them.
 */
export const retreatInto = (state, k, garageSide) => {
  const t = Math.max(0, Math.min(1, k));
  const shift = PIT_CREW.retreat.walkM * t * t * (3 - 2 * t) * garageSide;
  if (!shift) return state;
  for (let i = 0; i < state.members.length; i += 1) state.members[i].z += shift;
  for (let w = 0; w < WHEELS.length; w += 1) {
    const slot = state.wheels[WHEELS[w]];
    if (slot && slot.old.visible) slot.old.out += (WHEELS[w][1] === "l" ? -1 : 1) * shift;
  }
  return state;
};

const createRecord = (scene) => {
  const group = own(new THREE.Group(), "crew");
  group.visible = false;
  if (scene) scene.add(group);
  return { group, members: [], layout: null, state: null, plan: null, tier: null, built: null, active: false, anchor: { x: 0, z: 0, heading: 0, ground: 0 }, wheels: null, wheelsOf: null, quick: { total: 0 }, spares: null, gantry: null };
};

/**
 * The race's pit-crew rig on `scene`: one crew per car, built the first time the car needs it.
 *
 *   update(entry, pose, stopPlan, ctx)  ctx = { car, x, z, ground, circuit? }: Race3D's per-car record (its `object`
 *                                       is the car), the pose this frame, the engine's stop plan (or null), where the
 *                                       car is drawn and the circuit (its pit lane path places the waiting crew).
 *                                       Returns the crew group, or null.
 *   crews                               the Map car id → crew group (for tests and the director).
 *   ready                               resolves when the crew files were looked for (loaded or not).
 *
 * Options: { manifest (data/pit-crew-assets.json), renderer, load (loader.loadGltfUrl) }.
 */
export const createPitCrewRig = (scene, { manifest = CREW_ASSETS, renderer = null, load = loadGltfUrl } = {}) => {
  const crews = new Map();
  const records = new Map();
  // Per car: the compound fitted before its stop and the one painted on it (syncCompound).
  const tyres = new Map();
  // Per team: where its box is (seen at a stop of one of its cars) and which car its crew is serving.
  const boxes = new Map();
  const wheelTool = manifest && Array.isArray(manifest.tools) ? manifest.tools.find((tool) => tool.id === "wheel") : null;
  const wheelToolRadius = (wheelTool && wheelTool.nominalRadiusM) || PIT_CREW.defaultGeometry.wheelRadius;
  const camera = new THREE.Vector3();
  let cameraSeen = false;
  // The own teams' garages (RF-CAR-06): nothing is built for a grid of real teams.
  const garages = createOwnGarages(scene);
  let assets = { figure: {}, tools: {} };
  let ready = null;
  const hasFiles = Boolean(manifest && ((manifest.figure && manifest.figure.lod && manifest.figure.lod.length) || (manifest.tools && manifest.tools.length)));
  const ensureAssets = () => {
    if (!ready) {
      ready = hasFiles ? loadCrewAssets(manifest, renderer, load).then((found) => {
        assets = found;
        records.forEach((record) => {
          record.built = null;
        });
        return found;
      }) : Promise.resolve(assets);
    }
    return ready;
  };

  // The camera, from a probe that is drawn every frame and writes nothing (the hook does not receive the camera).
  const probe = own(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })), "crew");
  probe.frustumCulled = false;
  probe.onBeforeRender = (_renderer, _scene, cam) => {
    camera.copy(cam.position);
    cameraSeen = true;
  };
  if (scene) scene.add(probe);
  // The crew files are fetched with the race, not when the first crew is needed: the first crew waiting for its car
  // was drawn as capsules while its figures loaded.
  if (hasFiles) ensureAssets();

  // The figures at every distance they are drawn at (LOD0 near, LOD1 further); the capsules only stand in for missing
  // crew files (build), never for distance: a crew waiting far from the camera used to be capsules that turned into
  // figures as the camera came closer.
  const tierFor = (record) => {
    if (!cameraSeen) return "full1";
    const d = camera.distanceTo(record.group.position);
    if (d > LOD.silhouetteM) return "none";
    return d > LOD.fullCrewM / 2 ? "full1" : "full0";
  };

  const toolObject = (id, brand = null) => {
    const source = assets.tools[id];
    if (!source) return null;
    const tool = source.clone(true);
    if (brand) {
      tool.traverse((node) => {
        const colour = node.isMesh ? crewToolColour(brand, node.material.name) : null;
        if (!colour) return;
        const { material } = node;
        node.material = sharedMaterial(`own-tool|${material.name}|${colour}`, () => {
          const copy = material.clone();
          copy.color.set(colour);
          return copy;
        });
      });
    }
    return tool;
  };

  const attachTool = (member, kind, figureBones, brand) => {
    const spec = PIT_CREW.tools[kind];
    if (!spec) return;
    const tool = toolObject(spec.tool, brand);
    if (!tool) return;
    tool.position.fromArray(spec.offset);
    tool.rotation.set(spec.rotDeg[0] * DEG, spec.rotDeg[1] * DEG, spec.rotDeg[2] * DEG);
    const hand = spec.attach !== "member" && figureBones ? figureBones[BONES.indexOf(spec.attach)] : null;
    if (hand) hand.add(tool);
    else {
      if (spec.attach !== "member") tool.position.add(new THREE.Vector3().fromArray(PIT_CREW.tools.handFallback));
      member.root.add(tool);
    }
    member.tool = tool;
  };

  /** Build the members of `record` for its layout and LOD tier (figures or capsules), the spares and the gantry. */
  const build = (record, car, year, brand) => {
    record.group.clear();
    record.members = [];
    const geo = geometries();
    const tier = record.tier;
    if (tier === "none") {
      record.built = tier;
      return;
    }
    const lodName = tier === "full1" ? "lod1" : "lod0";
    const figureSource = tier === "capsule" ? null : assets.figure[lodName] || assets.figure.lod0 || assets.figure.lod1 || null;
    record.layout.members.forEach((m) => {
      const root = new THREE.Group();
      root.name = `crew-${m.id}`;
      const member = { root, bones: null, kind: m.kind, tool: null };
      if (figureSource) {
        const figure = cloneSkinned(figureSource);
        tintFigure(figure, car.color, car.color2, brand && { brand, year, short: car.teamShort || car.short, name: car.teamName });
        const bones = BONES.map((bone) => figure.getObjectByName(boneNodeName(bone)) || null);
        member.bones = bones.every(Boolean) ? bones : null;
        root.add(figure);
      } else {
        const body = new THREE.Mesh(geo.capsule, capsuleMaterial(brand ? suitOf(brand, year).base : car.color));
        body.position.y = CAPSULE.centreM;
        const head = new THREE.Mesh(geo.head, helmetMaterial());
        head.position.y = CAPSULE.headHeightM;
        root.add(body, head);
      }
      attachTool(member, m.kind, member.bones, brand);
      record.group.add(root);
      record.members.push(member);
    });
    // Spare and old wheels per corner (a generic tyre, or the wheel tool of the manifest), and the lights gantry.
    record.spares = [];
    if (record.layout.tyres) {
      const g = record.layout.geometry;
      const hubs = g.tandem ? [...WHEELS, "ml", "mr"] : WHEELS;
      hubs.forEach((hub) => {
        const wheel = hub.replace(/^m/, "f");
        const front = wheel[0] === "f";
        const small = front && g.tandem;
        const axle = hub[0] === "m" ? g.tandem.x : front ? g.frontX : g.rearX;
        const radius = small ? g.tandem.radius : g.wheelRadius;
        const halfTrack = small ? g.tandem.trackHalf : g.trackHalf;
        const make = (compound) => {
          const tool = toolObject("wheel", brand);
          if (tool) {
            tool.traverse((node) => {
              if (node.isMesh && node.material && node.material.name === "tyre_band") node.material = bandMaterial(compound);
            });
            return tool;
          }
          return new THREE.Mesh(geo.tyre, tyreMaterial(compound));
        };
        const spare = make(record.plan.compound || car.compound || null);
        const before = tyres.get(car.id);
        const old = make((before && before.before) || null);
        // The tyre blanket only on the new wheel (the old one comes off bare).
        old.traverse((node) => {
          if (node.name === "blanket") node.visible = false;
        });
        spare.visible = false;
        old.visible = false;
        record.group.add(spare, old);
        record.spares.push({ wheel, spare, old, axle, radius, halfTrack });
      });
    }
    record.gantry = null;
    if (record.layout.release.mode === "lights") {
      const gantry = toolObject("lightsGantry");
      if (gantry) {
        const place = record.layout.release.place;
        gantry.position.set(place.x, record.layout.release.heightM, place.z);
        gantry.rotation.y = -place.yaw - Math.PI / 2;
        const red = [];
        const green = [];
        gantry.traverse((node) => {
          if (node.isMesh && node.material && node.material.name === "lamp_red") red.push(node);
          if (node.isMesh && node.material && node.material.name === "lamp_green") green.push(node);
        });
        record.group.add(gantry);
        record.gantry = { object: gantry, red, green };
      }
    }
    record.built = tier;
  };

  /** Put the car's wheels back where they were (end of a stop, a jump out of it). */
  const restoreCar = (record) => {
    if (record.wheels) {
      record.wheels.forEach((w) => {
        w.node.position[w.axis] = w.rest;
        if (w.proxyHidden) w.node.visible = true;
      });
      record.wheels = null;
    }
  };

  const applyCar = (record, object, state, stopping) => {
    if (!object || !stopping) return;
    object.position.y += state.lift;
    if (!record.wheels) record.wheels = movableWheelsOf(object);
    const proxy = PIT_CREW.wheelSwap.useProxy.includes(object.userData?.asset?.id);
    for (let k = 0; k < record.wheels.length; k += 1) {
      const w = record.wheels[k];
      const out = state.wheels[w.wheel] ? state.wheels[w.wheel].out : 0;
      if (proxy) {
        w.node.visible = out <= 0;
        w.proxyHidden = true;
      } else w.node.position[w.axis] = w.rest + w.sign * out * w.unit;
    }
  };

  /**
   * The compound the car shows (RF-SIM-12, HUD-PIT §6.2), every frame and for every car, crew drawn or not. The live
   * race decides a stop and fits its compound (race.js applyPitStop: car.compound) when the car enters the pit lane in
   * the engine - ahead of the race clock the view draws - and Race3D repaints the car as soon as car.compound changes.
   * So the compound fitted before the stop (`before`, taken while the car is out of the lane with no stop planned) is
   * held from that moment until the new tyres are on: once every gun is on (car-wide, the procedural car and the GLB's
   * compound rings paint the whole car), or the car is past its box (RELEASE / EXIT_ROAD, the crew lingering).
   * Before 07/12/2026 the rig took `before` from car.compound whenever the pose was out of the lane, so it was already
   * the new compound when the stop began and the colour never changed in the box.
   */
  const syncCompound = (entry, object, car, pose, record) => {
    if (!object || !object.userData || !object.userData.setCompound) return;
    let tyre = tyres.get(car.id);
    if (!tyre) {
      tyre = { before: null, shown: undefined, seen: undefined, done: false };
      tyres.set(car.id, tyre);
    }
    // What Race3D painted this frame (it repaints on its own when car.compound changes).
    if (entry && entry.compound !== tyre.seen) {
      tyre.seen = entry.compound;
      tyre.shown = entry.compound;
    }
    const pending = Boolean(car.stopPlan) || Boolean(pose.inPit);
    if (!pending) {
      tyre.before = car.compound || null;
      tyre.done = false;
    }
    if (pending && (pose.pitPhase === "RELEASE" || pose.pitPhase === "EXIT_ROAD")) tyre.done = true;
    if (record && record.active && record.layout && record.layout.tyres && record.state && Number.isFinite(record.state.t)) {
      let fresh = record.state.t > -Infinity;
      for (let k = 0; k < WHEELS.length; k += 1) if (!record.state.wheels[WHEELS[k]].fresh) fresh = false;
      if (fresh) tyre.done = true;
    }
    const want = pending && !tyre.done && tyre.before && tyre.before !== car.compound ? tyre.before : car.compound;
    if (want && want !== tyre.shown) {
      object.userData.setCompound(want);
      tyre.shown = want;
    }
  };

  const paint = (record, state) => {
    const L = record.layout;
    for (let k = 0; k < record.members.length; k += 1) {
      const member = record.members[k];
      const m = state.members[k];
      member.root.position.set(m.x, m.rootY, m.z);
      member.root.rotation.y = -Math.PI / 2 - m.yaw;
      if (member.bones && m.poseA) {
        const table = POSE_Q[member.kind];
        const qa = table && table[m.poseA];
        const qb = (table && table[m.poseB]) || qa;
        if (qa) for (let b = 0; b < BONES.length; b += 1) member.bones[b].quaternion.copy(qa[b]).slerp(qb[b], m.w);
      }
    }
    if (record.spares && L.tyres) {
      const g = L.geometry;
      record.spares.forEach(({ wheel, spare, old, axle, radius, halfTrack }) => {
        const ws = state.wheels[wheel];
        const side = wheel[1] === "l" ? -1 : 1;
        const place = (obj, slot) => {
          obj.visible = slot.visible;
          obj.position.set(axle + slot.dx, slot.y + (radius - g.wheelRadius), side * (halfTrack + slot.out));
          obj.scale.setScalar(obj.isMesh && obj.geometry === tyreGeometry ? radius : radius / wheelToolRadius);
        };
        place(spare, ws.spare);
        place(old, ws.old);
      });
    }
    if (record.gantry) {
      record.gantry.red.forEach((node) => {
        node.visible = !state.release.up;
      });
      record.gantry.green.forEach((node) => {
        node.visible = state.release.up;
      });
    }
  };

  /**
   * Where the crew waits for a car braking into its box (BOX_APPROACH, crewLeadSec before it stops): its box on the
   * lane's own path - the engine's metres along the lane (pose.laneS) plus the braking distance v²/(2·boxDecel), the
   * same rule the director uses (pitSequence boxPointOf) - with the lane's heading there. Without the circuit or the
   * lane metres (older trails), pitSequence's straight-line estimate. Once per stop (RNF-02).
   */
  const waitingPointOf = (pose, circuit, car) => {
    // HP-4/HP-5 (07/12/2026): the team's box on the working lane by the garages (the engine's box metres, moved off
    // the fast lane: three/pitLanePose.js pitBoxPoseOf), where its car will stop - never on the line cars drive along.
    const own = circuit && car ? pitBoxPoseOf(circuit, car) : null;
    if (own) return own;
    if (circuit && circuit.pit && Array.isArray(circuit.pit.path) && circuit.pit.path.length > 1 && Number.isFinite(pose.laneS) && Number.isFinite(pose.v) && BOX_DECEL > 0) {
      return pitPoseAtMetres(circuit, pose.laneS + (Math.max(0, pose.v) * Math.max(0, pose.v)) / (2 * BOX_DECEL));
    }
    return boxPointOf(pose);
  };

  const update = (entry, pose, stopPlan, { car, x, z, ground, circuit = null }) => {
    let record = records.get(car.id);
    const object = entry ? entry.object : null;
    const brand = kitBrandOf(car) || kitBrandOf(object?.userData?.driver?.team);
    if (brand) garages.sync(brand, car, circuit, x, z, ground, object?.userData?.spec?.year);
    const stopped = Boolean(pose.stopped || pose.pitPhase === "STATIONARY") && !pose.garage;
    // Every team's crew is in its box before its car arrives (not only the car on air's): crewLeadSec before it stops
    // while it brakes for the box, and - once the view knows where the team's box is (a stop of either of its cars) -
    // from the moment the car is in the lane with a stop planned, still short of the box (the engine's lane metres).
    const teamKey = car.teamId || car.teamRef || car.id;
    const box = boxes.get(teamKey) || null;
    const early = Boolean(box && !stopped && pose.inPit && !pose.garage && (stopPlan || car.stopPlan) && Number.isFinite(pose.laneS) && pose.laneS < box.laneS && pose.pitPhase !== "RELEASE" && pose.pitPhase !== "EXIT_ROAD" && (!box.busy || box.busy === car.id));
    const waiting = !stopped && (early || etaToBox(pose) <= CREW_LEAD_SEC);
    const lingering = Boolean(record && record.active && pose.inPit && !pose.garage && !stopped && Math.hypot(x - record.anchor.x, z - record.anchor.z) < LOD.lingerM);
    if (!stopped && !waiting && !lingering) {
      if (box && box.busy === car.id) box.busy = null;
      if (record) {
        if (record.active) restoreCar(record);
        record.active = false;
        record.group.visible = false;
        record.quick.total = 0;
      }
      syncCompound(entry, object, car, pose, null);
      return record ? record.group : null;
    }
    if (!record) {
      record = createRecord(scene);
      records.set(car.id, record);
      crews.set(car.id, record.group);
      ensureAssets();
    }
    // Where the box is: the waiting point on the lane, then the car's own spot once it stopped, held until the crew goes.
    if (!record.active) {
      const at = early ? null : waiting ? waitingPointOf(pose, circuit, car) : null;
      record.anchor.x = early ? box.x : at ? at.x : x;
      record.anchor.z = early ? box.z : at ? at.y : z;
      record.anchor.heading = early ? box.heading : at ? at.heading : pose.heading;
      record.anchor.ground = early ? box.ground : ground;
      record.quick.total = 0;
    }
    if (stopped) {
      record.anchor.x = x;
      record.anchor.z = z;
      record.anchor.heading = pose.heading;
      record.anchor.ground = ground;
      // The team's box, for its crews to wait at from the lane entry on the next stops (once per stop, RNF-02).
      if (Number.isFinite(pose.laneS) && (!box || box.busy !== car.id)) {
        const own = box || { x: 0, z: 0, heading: 0, ground: 0, laneS: 0, busy: null };
        own.x = x;
        own.z = z;
        own.heading = pose.heading;
        own.ground = ground;
        own.laneS = pose.laneS;
        boxes.set(teamKey, own);
      }
    }
    if (box || boxes.has(teamKey)) boxes.get(teamKey).busy = car.id;
    record.active = true;
    const group = record.group;
    group.visible = true;
    group.position.set(record.anchor.x, record.anchor.ground, record.anchor.z);
    group.rotation.y = -record.anchor.heading;

    // The stop's clock: the engine's (step race), or the quick replay's time left in the box.
    let stopT = Number.isFinite(pose.stopT) ? pose.stopT : null;
    let plan = stopPlan;
    const year = object?.userData?.spec?.year;
    if (!plan && stopped && typeof pose.pitPhase === "string") {
      // The step race stopped the car without a plan: a stop-go penalty, no crew work (stopPlanOf is null for it).
      if (!record.plan || !record.plan.penalty) plan = { ...genericStopPlan({ year, stopTotal: pose.stopTotal || 0, tyres: false, fuel: false }), penalty: true };
      else plan = record.plan;
    } else if (!plan && stopped) {
      if (Number.isFinite(pose.stopTotal) && pose.stopTotal > 0) record.quick.total = pose.stopTotal;
      else if (Number.isFinite(pose.stopLeft)) record.quick.total = Math.max(record.quick.total, pose.stopLeft);
      if (stopT === null && Number.isFinite(pose.stopLeft)) stopT = Math.max(0, record.quick.total - pose.stopLeft);
      if (!record.plan || !record.plan.generic || Math.abs(record.plan.stationary - record.quick.total) > 1e-6) plan = genericStopPlan({ year, stopTotal: record.quick.total || 0 });
      else plan = record.plan;
    }
    if (!plan) plan = record.plan || genericStopPlan({ year, stopTotal: 0 });
    if (lingering) stopT = Infinity;
    else if (!stopped) stopT = null;

    // A new stop (or the first frame): resolve it once (RNF-02) with this car's geometry.
    if (plan !== record.plan) {
      record.plan = plan;
      record.layout = crewLayoutFor(plan, { year, team: car.teamRef || car.teamId || null, geometry: carGeometryOf(object), garageSide: garageSideOf(circuit) });
      record.state = crewStateFor(record.layout);
      record.built = null;
    }
    const tier = tierFor(record);
    if (tier !== record.tier) {
      record.tier = tier;
      record.built = null;
    }
    if (record.built !== record.tier) build(record, car, year, brand);
    crewPoseInto(record.state, record.layout, stopT);
    // HP-5 (07/12/2026): once the car is released the crew goes back to the garage - walking towards it
    // (pit-crew.json retreat.walkM) as the car pulls away, gone when it is lod.lingerM off - instead of standing in
    // the lane with the old wheels. A function of the car's drawn distance from its box (RNF-05).
    if (lingering) retreatInto(record.state, Math.hypot(x - record.anchor.x, z - record.anchor.z) / Math.max(1e-6, LOD.lingerM), garageSideOf(circuit));
    paint(record, record.state);
    applyCar(record, object, record.state, stopped && Number.isFinite(stopT));
    syncCompound(entry, object, car, pose, record);
    return group;
  };
  return { update, crews, garages, get ready() { return ensureAssets(); } };
};

export default createPitCrewRig;
