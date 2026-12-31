/**
 * HUD-PIT HP-5 (docs/manager/HUD-PIT.md §6.2): the pit crew of the race view behind the HP-0 hook
 * `pitCrewRig.update(entry, pose, stopPlan, ctx)`, called by three/Race3D.js once per car and frame. RF-SIM-12,
 * RF-STF-07, RF-3D-02, RF-3D-04, RF-3D-06, RNF-02, RNF-04, RNF-05, RNF-07.
 *
 * What it draws, all from three/pitCrew.js on the engine's stop clock (trail `stopT`, the stop plan `stopPlan` of
 * planStop; the quick replay, without either, gets pitCrew.genericStopPlan stretched to the stop):
 *  - the crew of the era at its posts (data/balance/pit-crew.json): the generated mechanic of data/pit-crew-assets.json,
 *    dressed by three/crewLook.js and posed by three/pitCrewBody.js (feet planted, hands on what they hold), or the
 *    capsules at the same posts when the files are missing (public/manager-assets is not in git; RF-3D-02);
 *  - their tools, put where they work on this car (three/pitCrewWork.js), and the place around them (three/pitBox.js);
 *  - the car lifted, its own wheels coming off and copies of them, on the new compound, going on inside each corner's
 *    window; the old compound held until the last gun is on (syncCompound);
 *  - a nose change with the car's own front wing: the old one carried away, the new one brought and fitted;
 *  - the lollipop raised, or the lights turning green, on release.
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
import { damageLookOf } from "./fx/carDamage";
import { own } from "./fx/strays";
import { boxPointOf, etaToBox } from "../components/director/pitSequence";
import { pitPoseAtMetres } from "../engine/trackGeometry";
import { pitBoxPoseOf } from "./pitLanePose";
import broadcast from "../data/balance/broadcast.json";
import pitBalance from "../data/balance/race-pit.json";
import CREW_ASSETS from "../data/pit-crew-assets.json";
import { rulesFor } from "../engine/rules";
import { crewLayoutFor, crewPoseInto, crewStateFor, genericStopPlan, PIT_CREW } from "./pitCrew";
import { WHEELS } from "../engine/sim/pitStop";
import { loadGltfUrl } from "./assets/loader";
import { kitBrandOf, suitOf } from "./ownKit/kit";
import { dressCrew, paintTool, sharedMaterial, steady, teamKitOf } from "./crewLook";
import { createPitBox } from "./pitBox";
import { createBodySolver, createGrip, EXTRA_BONES, FIGURE_BONES, POSES } from "./pitCrewBody";
import { copyWheels, copyWing, gripsInto, levelsOf, poseTool, surveyCar, toolsOf, wingNodesOf } from "./pitCrewWork";
import { createOwnGarages } from "./ownKit/garageKit";

const CREW_LEAD_SEC = broadcast.sequences.pitStop.crewLeadSec;
const BOX_DECEL = pitBalance.pitLane.boxDecel;
const CAPSULE = PIT_CREW.capsule;
const LOD = PIT_CREW.lod;
/** glTF node names as three's GLTFLoader keeps them (PropertyBinding.sanitizeNodeName drops the dots). */
export const boneNodeName = (bone) => THREE.PropertyBinding.sanitizeNodeName(bone);

/** The URL of a file of the crew manifest, versioned by its hash (RNF-04). */
export const crewAssetUrl = (file, manifest = CREW_ASSETS) => `${process.env.PUBLIC_URL || ""}${manifest.baseUrl || "/manager-assets/crew/"}${file}?v=${manifest.hash || "0"}`;
/** Cache Storage family of the crew files (cacheStore.namedCache): a new manifest hash drops the old files. */
export const crewCacheFamily = (manifest = CREW_ASSETS) => ({ prefix: "overcut-manager-crew-", hash: manifest.hash || "0" });

// ------------------------------------------------------------------ shared geometry and materials (RNF-02)

let capsuleGeometry = null;
let headGeometry = null;
const capsuleMaterial = (color) => sharedMaterial(`capsule|${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
const helmetMaterial = () => sharedMaterial("capsule|helmet", () => new THREE.MeshStandardMaterial({ color: CAPSULE.helmetColor, roughness: 0.4 }));
const geometries = () => {
  if (!capsuleGeometry) {
    capsuleGeometry = new THREE.CapsuleGeometry(CAPSULE.radiusM, CAPSULE.lengthM, 4, 8);
    headGeometry = new THREE.SphereGeometry(CAPSULE.headM, 10, 8);
  }
  return { capsule: capsuleGeometry, head: headGeometry };
};

// ------------------------------------------------------------------ the GLB of the figure and the tools

/**
 * The parsed crew files of `manifest` (figure by LOD, tools by id), loaded once per rig on first need. Resolves to
 * { figure: { lod0, lod1, lod2 }, tools: { id: Object3D } }; a missing manifest or file leaves its slot null (capsules,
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

/** Nose, tail and half width of the procedural car, from its own meshes. */
const endsOf = (car) => {
  if (!car.isObject3D) return {};
  const body = car.userData.placeholder || car;
  body.updateWorldMatrix(true, true);
  const inverse = new THREE.Matrix4().copy(car.matrixWorld).invert();
  const box = new THREE.Box3();
  const part = new THREE.Box3();
  const matrix = new THREE.Matrix4();
  body.traverse((mesh) => {
    if (!mesh.isMesh || mesh.isSkinnedMesh) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    box.union(part.copy(mesh.geometry.boundingBox).applyMatrix4(matrix.multiplyMatrices(inverse, mesh.matrixWorld)));
  });
  return box.isEmpty() ? {} : { noseX: box.max.x, tailX: box.min.x, wingHalf: Math.min(1, box.max.z) };
};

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
    const tyre = Object.values(metrics.wheelWidthM || {}).filter(Number.isFinite);
    return {
      frontX: half,
      rearX: -half,
      ...(Number.isFinite(metrics.noseZ) && { noseX: -metrics.noseZ - half }),
      ...(Number.isFinite(metrics.tailZ) && { tailX: -metrics.tailZ - half }),
      ...(Number.isFinite(metrics.widthM) && { wingHalf: metrics.widthM / 2 }),
      ...(tyre.length && { tyreHalf: Math.max(...tyre) / 2 }),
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
  const ends = endsOf(object);
  return { frontX: front, rearX: rear, trackHalf: half, wheelRadius: radius || PIT_CREW.defaultGeometry.wheelRadius, ...ends };
};
export { carGeometryOf };

/** The wheels the view can move, by corner: [{ wheel, node, axis, sign, rest, unit, hub }] (procedural pivots or GLB nodes). */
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
  for (let i = 0; i < state.members.length; i += 1) {
    state.members[i].z += shift;
    state.members[i].walk = shift;
  }
  state.wing.old.dz += state.wing.old.visible ? shift : 0;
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
  return { group, members: [], layout: null, state: null, plan: null, near: false, built: null, active: false, anchor: { x: 0, z: 0, heading: 0, ground: 0, pitch: 0, roll: 0 }, wheels: null, quick: { total: 0 }, loose: [], wings: null, wingFitted: false, box: null, survey: null, work: { survey: null, lift: 0, out: { fl: 0, fr: 0, rl: 0, rr: 0 } } };
};

/**
 * The race's pit-crew rig on `scene`: one crew per car, built the first time the car needs it.
 *
 *   update(entry, pose, stopPlan, ctx)  ctx = { car, x, z, ground, circuit?, fullTank? }: Race3D's per-car record (its `object`
 *                                       is the car), the pose this frame, the engine's stop plan (or null), where the
 *                                       car is drawn and the circuit (its pit lane path places the waiting crew).
 *                                       Returns the crew group, or null.
 *   crews                               the Map car id → crew group (for tests and the director).
 *   ready                               resolves when the crew files were looked for (loaded or not).
 *
 * Options: { manifest (data/pit-crew-assets.json), renderer, load (loader.loadGltfUrl) }.
 */
/** The rules the crew works to: the season's, or those of a career on full tanks (no hose; engine/refuelling.js). */
const crewRules = (year, fullTank) => (fullTank ? { ...rulesFor(Number.isFinite(year) ? year : 2024), refuelling: false } : null);

export const createPitCrewRig = (scene, { manifest = CREW_ASSETS, renderer = null, load = loadGltfUrl } = {}) => {
  const crews = new Map();
  const records = new Map();
  // Per car: the compound fitted before its stop and the one painted on it (syncCompound).
  const tyres = new Map();
  // Per team: where its box is (seen at a stop of one of its cars) and which car its crew is serving.
  const boxes = new Map();
  const figureRig = manifest && manifest.figure && manifest.figure.joints && manifest.figure.hands ? manifest.figure : null;
  const solver = figureRig ? createBodySolver(figureRig) : null;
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

  /** Metres from the camera to a point of `record`'s crew; near everything before the first frame is drawn. */
  const at = new THREE.Vector3();
  const distanceTo = (record, x = 0, z = 0) => {
    if (!cameraSeen) return LOD.farM - 1;
    const cos = Math.cos(record.anchor.heading);
    const sin = Math.sin(record.anchor.heading);
    return camera.distanceTo(at.set(record.anchor.x + x * cos - z * sin, record.anchor.ground, record.anchor.z + x * sin + z * cos));
  };
  const levelAt = (d) => (d < LOD.midM ? "lod0" : d < LOD.farM ? "lod1" : "lod2");

  const toolObject = (id, brand) => {
    const source = assets.tools[id];
    return source ? paintTool(source.clone(true), brand) : null;
  };

  /** The figure of a member at one level of detail, made when it is first that near (RNF-02). */
  const figureAt = (member, level) => {
    const source = assets.figure[level] || assets.figure.lod0 || assets.figure.lod1 || assets.figure.lod2;
    if (!source) return null;
    if (!member.figures[level]) {
      const figure = dressCrew(cloneSkinned(source), member.kit, member.look, member.who);
      figure.scale.setScalar(member.scale);
      if (level !== "lod2") figure.traverse((node) => {
        node.castShadow = node.isMesh === true;
      });
      const bones = FIGURE_BONES.map((bone) => figure.getObjectByName(boneNodeName(bone)) || null);
      member.figures[level] = { object: figure, bones: bones.slice(0, FIGURE_BONES.length - EXTRA_BONES.length).every(Boolean) ? bones : null };
      member.root.add(figure);
    }
    Object.entries(member.figures).forEach(([name, figure]) => {
      figure.object.visible = name === level;
    });
    return member.figures[level];
  };

  /** Build the crew of `record` for its layout: the men, their tools, the loose wheels and wings, and the place. */
  const build = (record, object, car, year, brand) => {
    record.box?.dispose();
    record.group.clear();
    record.members = [];
    const geo = geometries();
    const { layout } = record;
    const kit = { brand: brand || teamKitOf(car), year, short: car.teamShort || car.short || "", name: car.teamName || "" };
    const hasFigure = Boolean(assets.figure.lod0 || assets.figure.lod1 || assets.figure.lod2);
    layout.members.forEach((m) => {
      const root = new THREE.Group();
      root.name = `crew-${m.id}`;
      const who = `${car.teamRef || car.teamId || car.id}|${m.id}`;
      const member = { root, figures: {}, kind: m.kind, who, kit, look: layout.look, scale: 1 + (steady(who) * 2 - 1) * PIT_CREW.crewLook.scale, tools: [], grips: [createGrip(), createGrip()] };
      if (!hasFigure) {
        const body = new THREE.Mesh(geo.capsule, capsuleMaterial(brand ? suitOf(brand, year).base : car.color));
        body.position.y = CAPSULE.centreM;
        const head = new THREE.Mesh(geo.head, helmetMaterial());
        head.position.y = CAPSULE.headHeightM;
        root.add(body, head);
      }
      toolsOf(m.kind, layout).forEach(({ id, spec, points }) => {
        const tool = { id, spec, points, object: toolObject(id, kit.brand), pos: new THREE.Vector3(), rot: new THREE.Quaternion(), lever: 0, arm: null, armAt: null };
        if (tool.object) {
          tool.arm = tool.object.getObjectByName("lever") || null;
          tool.armAt = tool.arm ? tool.arm.position.clone() : null;
          record.group.add(tool.object);
        }
        member.tools.push(tool);
      });
      record.group.add(root);
      record.members.push(member);
    });
    const toolBy = (kind, wheel = null) => {
      const k = layout.members.findIndex((m) => m.kind === kind && (!wheel || m.wheel === wheel));
      return k >= 0 ? record.members[k].tools[0] : null;
    };
    const guns = Object.fromEntries(WHEELS.map((w) => [w, toolBy("gunner", w)]).filter(([, tool]) => tool && tool.object));
    const nozzle = toolBy("refuelNozzle");
    record.box = createPitBox({ layout, geometry: record.layout.geometry, brand: kit.brand, tool: (id) => toolObject(id, kit.brand), guns, nozzle: nozzle?.object ? nozzle : null, hoseHands: record.hose, own: Boolean(brand), dressed: Object.keys(assets.tools).length > 0 });
    record.group.add(record.box.group);
    copyLoose(record, object, car);
    record.built = layout;
    record.loadedLevels = object?.userData?.loaded || 0;
  };

  /**
   * The wheels and front wings that leave or join the car, as copies of its own: the old ones as they are now, the new
   * ones with this stop's compound and no damage. The car lends each look for a moment and gets its own back.
   */
  const copyLoose = (record, object, car) => {
    record.loose = [];
    record.wings = null;
    if (!object || !object.isObject3D) return;
    restoreCar(record);
    const near = record.near ? 0 : 1;
    if (record.layout.tyres && object.userData.setCompound) {
      record.wheels = movableWheelsOf(object);
      const now = tyres.get(car.id)?.shown || car.compound || null;
      const next = record.plan.compound || car.compound || null;
      const old = copyWheels(object, record.wheels, near);
      if (next) object.userData.setCompound(next);
      const spare = copyWheels(object, record.wheels, near);
      if (now) object.userData.setCompound(now);
      old.forEach((o, k) => {
        record.group.add(o.group, spare[k].group);
        record.loose.push({ wheel: o.wheel, hub: o.hub, old: o.group, spare: spare[k].group });
      });
    }
    if (record.layout.wing) {
      const old = copyWing(object, near);
      object.userData.setDamage?.(damageLookOf(null));
      const spare = copyWing(object, near);
      const look = record.entry?.damageLook;
      if (look) object.userData.setDamage?.(look);
      if (old && spare) {
        record.group.add(old, spare);
        record.wings = { old, spare };
      }
    }
  };

  /** Put the car's wheels and its front wing back where they were (end of a stop, a jump out of it). */
  const restoreCar = (record) => {
    record.wheels?.forEach((w) => {
      w.node.position[w.axis] = w.rest;
      w.node.visible = true;
    });
    record.wheels = null;
    record.wingNodes?.forEach(({ node, shown }) => {
      node.visible = shown;
    });
    record.wingNodes = null;
  };

  const applyCar = (record, object, state, stopping, fresh) => {
    if (!object || !stopping) {
      if (record.wheels || record.wingNodes) restoreCar(record);
      return;
    }
    object.position.y += state.lift;
    if (!record.wheels) record.wheels = movableWheelsOf(object);
    for (let k = 0; k < record.wheels.length; k += 1) {
      const w = record.wheels[k];
      const ws = state.wheels[w.wheel];
      w.node.position[w.axis] = w.rest + w.sign * (ws ? ws.out : 0) * w.unit;
      // From the hand-over the copies are what is seen, until the whole car wears the new compound.
      w.node.visible = !(ws && ws.old.visible && record.loose.length) || fresh;
    }
    if (!record.wings) return;
    if (state.wing.state === "off") {
      if (!record.wingNodes) {
        record.wingNodes = levelsOf(object).flatMap((level) => wingNodesOf(level, object)).map((node) => ({ node, shown: node.visible }));
      }
      record.wingNodes.forEach(({ node }) => {
        node.visible = false;
      });
    } else if (record.wingNodes) {
      record.wingNodes.forEach(({ node, shown }) => {
        node.visible = shown;
      });
      record.wingNodes = null;
    }
    // The new nose is whole; the engine repairs the car at the pit exit (stepRace.js syncParts).
    const fitted = state.wing.state === "on";
    if (fitted !== record.wingFitted) {
      record.wingFitted = fitted;
      object.userData.setDamage?.(fitted ? damageLookOf(null) : record.entry?.damageLook || damageLookOf(null));
    }
  };

  /**
   * The compound the car shows (RF-SIM-12, HUD-PIT §6.2), every frame and for every car, crew drawn or not. The live
   * race decides a stop and fits its compound (race.js applyPitStop: car.compound) when the car enters the pit lane in
   * the engine - ahead of the race clock the view draws - and Race3D repaints the car as soon as car.compound changes.
   * So the compound fitted before the stop (`before`, taken while the car is out of the lane with no stop planned) is
   * held from that moment until the new tyres are on: once every gun is on (car-wide, the procedural car and the GLB's
   * compound rings paint the whole car), or the car is past its box (RELEASE / EXIT_ROAD, the crew lingering).
   * Returns whether the car wears the tyres of this stop. Before 07/12/2026 the rig took `before` from car.compound whenever the pose was out of the lane, so it was already
   * the new compound when the stop began and the colour never changed in the box.
   */
  const syncCompound = (entry, object, car, pose, record) => {
    if (!object || !object.userData || !object.userData.setCompound) return true;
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
    return tyre.done;
  };

  /** Where a wheel slot of the state is in the car frame: its hub, the slot's offsets and the lift while it is there. */
  const placeSlot = (out, loose, slot, layout, lift) => {
    const g = layout.geometry;
    const home = Math.max(0, 1 - (Math.abs(slot.dx) + Math.abs(slot.out - PIT_CREW.wheelSwap.wheelPullM)) / 0.4);
    return out.set(loose.hub.x + slot.dx, slot.y + loose.hub.y - g.wheelRadius + lift * home, Math.sign(loose.hub.z) * (Math.abs(loose.hub.z) + slot.out));
  };
  const placeFitted = (out, loose, ws, lift) => out.set(loose.hub.x, loose.hub.y + lift, Math.sign(loose.hub.z) * (Math.abs(loose.hub.z) + ws.out));
  const placeWing = (out, slot, survey) => out.set(slot.dx, slot.up * Math.max(0, PIT_CREW.wingSwap.carryM - (survey.wing?.y || 0)), slot.dz);

  /** What the hands of a member find in this instant (three/pitCrewWork.js gripsInto). */
  const heldOf = (record, state) => ({
    hose: record.layout.refuelCrew ? record.hose : null,
    wheelAt(m, out) {
      const loose = record.loose.find((l) => l.wheel === m.wheel);
      const ws = state.wheels[m.wheel];
      if (!loose || !ws) return 0;
      const pose = m.w > 0.5 ? m.poseB : m.poseA;
      const takes = m.kind === "wheelOff" || (m.kind === "wheelChanger" && (pose === "grab" || pose === "pull" || pose === "drop"));
      if (takes && ws.old.visible) placeSlot(out, loose, ws.old, record.layout, state.lift);
      else if (!takes && ws.spare.visible) placeSlot(out, loose, ws.spare, record.layout, state.lift);
      else placeFitted(out, loose, ws, state.lift);
      return record.layout.geometry.wheelRadius;
    },
    wingAt(m, out) {
      if (!record.wings || !record.survey.wing) return false;
      const slot = m.kind === "noseOff" ? state.wing.old : state.wing.spare;
      placeWing(out, slot, record.survey);
      out.x += record.survey.wing.edgeX;
      out.y += record.survey.wing.y;
      return true;
    },
  });

  const job = { a: null, b: null, w: 0, ax: 0, az: 0, bx: 0, bz: 0, walk: 0, wx: 0, wz: 0, grips: null };
  const paint = (record, state, fresh) => {
    const { layout, survey } = record;
    const near = record.near;
    const { work, held } = record;
    work.survey = survey;
    work.lift = state.lift;
    WHEELS.forEach((w) => {
      work.out[w] = state.wheels[w].out;
    });
    if (near && layout.refuelCrew) {
      // The hose goes through the hands of the man behind the nozzle.
      const m = state.members.find((member) => member.kind === "refuelHose");
      if (m) {
        const cos = Math.cos(m.yaw);
        const sin = Math.sin(m.yaw);
        ["front", "back"].forEach((end, k) => {
          const [x, y, z] = PIT_CREW.box.fuelHose.hands[k];
          record.hose[end].set(m.x - x * sin - z * cos, y, m.z + x * cos - z * sin);
        });
      }
    }
    for (let k = 0; k < record.members.length; k += 1) {
      const member = record.members[k];
      const m = state.members[k];
      const d = distanceTo(record, m.x, m.z);
      const drawn = d < LOD.silhouetteM;
      member.root.visible = drawn;
      member.root.position.set(m.x, m.rootY, m.z);
      member.root.rotation.y = -Math.PI / 2 - m.yaw;
      member.tools.forEach((tool) => {
        poseTool(tool, m, work);
        if (!tool.object) return;
        tool.object.visible = drawn;
        tool.object.position.copy(tool.pos);
        tool.object.quaternion.copy(tool.rot);
        if (tool.arm) {
          const pivot = tool.points.pivot;
          const y = tool.armAt.y - pivot[1];
          const z = tool.armAt.z - pivot[2];
          const cos = Math.cos(tool.lever);
          const sin = Math.sin(tool.lever);
          tool.arm.position.set(tool.armAt.x, pivot[1] + y * cos - z * sin, pivot[2] + y * sin + z * cos);
          tool.arm.rotation.x = tool.lever;
        }
      });
      if (!drawn) continue;
      const figure = figureAt(member, levelAt(d));
      const table = POSES[member.kind];
      const a = table && table[m.poseA];
      if (!figure || !figure.bones || !a) continue;
      const b = table[m.poseB] || a;
      if (solver && near) {
        // Where the poses before and after stand, in the member's own frame (x right, z behind him).
        const cos = Math.cos(m.yaw);
        const sin = Math.sin(m.yaw);
        const inFrame = (dx, dz) => [-dx * sin + dz * cos, -dx * cos - dz * sin];
        job.a = a;
        job.b = b;
        job.w = m.w;
        [job.ax, job.az] = inFrame(m.ax - m.x, m.az - (m.z - m.walk));
        [job.bx, job.bz] = inFrame(m.bx - m.x, m.bz - (m.z - m.walk));
        job.walk = Math.abs(m.walk);
        [job.wx, job.wz] = inFrame(0, Math.sign(m.walk));
        job.grips = gripsInto(member.grips, m, member.tools, work, held);
        const { q } = solver.solve(job);
        for (let i = 0; i < FIGURE_BONES.length; i += 1) if (figure.bones[i]) figure.bones[i].quaternion.copy(q[FIGURE_BONES[i]]);
        member.root.position.y = solver.rootY();
      } else {
        for (let i = 0; i < FIGURE_BONES.length - EXTRA_BONES.length; i += 1) figure.bones[i].quaternion.copy(a.q[FIGURE_BONES[i]]).slerp(b.q[FIGURE_BONES[i]], m.w);
      }
    }
    record.loose.forEach((loose) => {
      const ws = state.wheels[loose.wheel];
      loose.old.visible = ws.old.visible;
      if (ws.old.visible) placeSlot(loose.old.position, loose, ws.old, layout, state.lift);
      loose.spare.visible = ws.spare.visible || (ws.fitted && !fresh);
      if (ws.spare.visible) placeSlot(loose.spare.position, loose, ws.spare, layout, state.lift);
      else if (ws.fitted) placeFitted(loose.spare.position, loose, ws, state.lift);
    });
    if (record.wings) {
      const { old, spare } = record.wings;
      old.visible = state.wing.old.visible;
      spare.visible = state.wing.spare.visible;
      placeWing(old.position, state.wing.old, survey);
      placeWing(spare.position, state.wing.spare, survey);
    }
    record.box.group.visible = near;
    if (near) record.box.update(state.release.up);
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

  const update = (entry, pose, stopPlan, { car, x, z, ground, circuit = null, fullTank = false }) => {
    let record = records.get(car.id);
    if (record) record.entry = entry;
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
    // (Not while it still comes in: a waiting crew holds its waiting poses until the car is on its marks.)
    const lingering = Boolean(record && record.active && pose.inPit && !pose.garage && !stopped && !waiting && Math.hypot(x - record.anchor.x, z - record.anchor.z) < LOD.lingerM);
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
      record.entry = entry;
      record.hose = { front: new THREE.Vector3(), back: new THREE.Vector3() };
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
      record.anchor.pitch = box ? box.pitch : 0;
      record.anchor.roll = box ? box.roll : 0;
      record.quick.total = 0;
    }
    if (stopped) {
      record.anchor.x = x;
      record.anchor.z = z;
      record.anchor.heading = pose.heading;
      record.anchor.ground = ground;
      // The floor of the lane as the car stands on it (Race3D.js pit surface): the crew and the marks lie on it too.
      record.anchor.pitch = object?.rotation?.z || 0;
      record.anchor.roll = object?.rotation?.x || 0;
      // The team's box, for its crews to wait at from the lane entry on the next stops (once per stop, RNF-02).
      if (Number.isFinite(pose.laneS) && (!box || box.busy !== car.id)) {
        const own = box || { x: 0, z: 0, heading: 0, ground: 0, pitch: 0, roll: 0, laneS: 0, busy: null };
        own.x = x;
        own.z = z;
        own.heading = pose.heading;
        own.ground = ground;
        own.laneS = pose.laneS;
        own.pitch = record.anchor.pitch;
        own.roll = record.anchor.roll;
        boxes.set(teamKey, own);
      }
    }
    if (box || boxes.has(teamKey)) boxes.get(teamKey).busy = car.id;
    record.active = true;
    const group = record.group;
    group.visible = true;
    group.position.set(record.anchor.x, record.anchor.ground, record.anchor.z);
    group.rotation.set(record.anchor.roll, -record.anchor.heading, record.anchor.pitch, "YXZ");

    // The stop's clock: the engine's (step race), or the quick replay's time left in the box.
    let stopT = Number.isFinite(pose.stopT) ? pose.stopT : null;
    let plan = stopPlan;
    const year = object?.userData?.spec?.year;
    if (!plan && stopped && typeof pose.pitPhase === "string") {
      // The step race stopped the car without a plan: a stop-go penalty, no crew work (stopPlanOf is null for it).
      if (!record.plan || !record.plan.penalty) plan = { ...genericStopPlan({ year, rules: crewRules(year, fullTank), stopTotal: pose.stopTotal || 0, tyres: false, fuel: false }), penalty: true };
      else plan = record.plan;
    } else if (!plan && stopped) {
      if (Number.isFinite(pose.stopTotal) && pose.stopTotal > 0) record.quick.total = pose.stopTotal;
      else if (Number.isFinite(pose.stopLeft)) record.quick.total = Math.max(record.quick.total, pose.stopLeft);
      if (stopT === null && Number.isFinite(pose.stopLeft)) stopT = Math.max(0, record.quick.total - pose.stopLeft);
      if (!record.plan || !record.plan.generic || Math.abs(record.plan.stationary - record.quick.total) > 1e-6) plan = genericStopPlan({ year, rules: crewRules(year, fullTank), stopTotal: record.quick.total || 0 });
      else plan = record.plan;
    }
    if (!plan) plan = record.plan || genericStopPlan({ year, rules: crewRules(year, fullTank), stopTotal: 0 });
    if (lingering) stopT = Infinity;
    else if (!stopped) stopT = null;

    // A new stop (or the first frame): resolve it once (RNF-02) with this car's geometry.
    if (plan !== record.plan) {
      record.plan = plan;
      const geometry = { ...PIT_CREW.defaultGeometry, ...carGeometryOf(object) };
      if (record.wheels || record.wingNodes) restoreCar(record);
      record.survey = surveyCar(object?.isObject3D ? object : null, geometry, garageSideOf(circuit));
      if (record.survey.wing) geometry.wingHalf = record.survey.wing.half;
      record.layout = crewLayoutFor(plan, { year, rules: crewRules(year, fullTank), team: car.teamRef || car.teamId || null, geometry, garageSide: garageSideOf(circuit) });
      record.state = crewStateFor(record.layout);
      record.held = heldOf(record, record.state);
      record.wingFitted = false;
      record.built = null;
    }
    record.near = distanceTo(record) < LOD.fullCrewM;
    if (record.built !== record.layout || record.loadedLevels !== (object?.userData?.loaded || 0)) build(record, object, car, year, brand);
    crewPoseInto(record.state, record.layout, stopT);
    // HP-5 (07/12/2026): once the car is released the crew goes back to the garage - walking towards it
    // (pit-crew.json retreat.walkM) as the car pulls away, gone when it is lod.lingerM off - instead of standing in
    // the lane with the old wheels. A function of the car's drawn distance from its box (RNF-05).
    if (lingering) retreatInto(record.state, Math.hypot(x - record.anchor.x, z - record.anchor.z) / Math.max(1e-6, LOD.lingerM), garageSideOf(circuit));
    const fresh = syncCompound(entry, object, car, pose, record);
    paint(record, record.state, fresh);
    applyCar(record, object, record.state, stopped && Number.isFinite(stopT), fresh);
    return group;
  };
  return { update, crews, garages, get ready() { return ensureAssets(); } };
};

export default createPitCrewRig;
