/**
 * The driver in every car: his helmet of that season and the generic driver of the era in the team's
 * suit (RF-3D-02, RF-3D-04, RF-3D-05, RF-3D-06, RNF-02, RNF-03, RNF-04, RNF-07, SRS §6).
 *
 *   - Which helmet: three/assets/helmetPick.js (design for driver and year, nearest earlier design, or the
 *     team-colour fallback; the GLB of that design on the shell of that year).
 *   - The primitive helmet the procedural car draws (three/carModel.js, `userData.helmet`) is painted with
 *     the design's facts at once (our own rendering of colours and layout: no images, no logos) and stays
 *     while the helmet GLB loads, or for good when the pipeline has not built it.
 *   - The helmet GLB loads through the asset loader and its own Cache Storage family, by levels of detail
 *     like the cars: the lightest first, the heavier ones when a camera comes near (driver-figure.json
 *     helmetLodDistances). Every GLB is the CC BY base model (data/helmet-base.json, credited in the
 *     manifest's `base` and the showroom) painted with the design; `prepareHelmetScene` fits its parts to
 *     the year (driver-figure.json helmetGlb).
 *   - GLB cars: the driver sits by the measured wheel (data/car-steering.json): the head at the measured
 *     eye (+ seat.headFromEye), the hands on the rim. A GLB's own driver (driver-figure.json
 *     glbDriverMeshes) is hidden only when the data says so. The body is the era's GLB from the helmet
 *     manifest when there is one, else a torso of our own; the suit wears the team's colours of the season.
 *   - Onboards from the driver's eyes (driver-figure.json hideOwnHeadOnboards, the Visor) hide the own
 *     head and helmet (`setOwnHeadHidden`); every other camera sees them.
 */

import * as THREE from "three";
import { paintDesign, painterFrame } from "./helmetPainter";
import { carSpec, proceduralWheelFrame } from "../carBody";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils";
import { loadGltfUrl } from "./loader";
import { createBodyIk, createWheelPivot, frameQuaternion, gripMatrices, gripsTurned, turnQuaternion, wheelFrameOf } from "../steeringRig";
import { CELEBRATION } from "../../engine/celebration";
import { createGlove } from "../celebration/glove";
import { punch } from "../celebration/wallMoves";
import { driverEyeOf, glbDirToCar, glbPointToCar, steeringOf } from "./steering";
import { FIGURE, baseMaterialName, bodyFor, glbDriverOf, helmetCacheFamily, helmetFor, helmetUrl, HELMET_MANIFEST } from "./helmetPick";
import cockpitData from "../../data/car-cockpit.json";
import cameraData from "../../data/balance/cameras.json";
import { racewearLevels } from "./racewear";
import { kitBrandOf, suitOf } from "../ownKit/kit";
import { ownHelmetSlot, ownPrimitiveMaterial } from "../ownKit/helmetPaint";
import { suitMaterialFor } from "../ownKit/suitMaterial";

export { paintDesign, painterFrame, zoneOf } from "./helmetPainter";

const P = FIGURE.painter;
const PROC = FIGURE.procedural;


const textureCache = new Map();
/** The painted texture of a design, or null where there is no 2D canvas (tests, workers). */
export const helmetTexture = (design) => {
  const key = `${design.id}|${design.base}`;
  if (textureCache.has(key)) return textureCache.get(key);
  let texture = null;
  if (typeof document !== "undefined") {
    try {
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = P.textureSize;
      const g = canvas.getContext && canvas.getContext("2d");
      if (g) {
        paintDesign(g, design, painterFrame(canvas.width, canvas.height));
        texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
      }
    } catch {
      texture = null;
    }
  }
  textureCache.set(key, texture);
  return texture;
};

const materialCache = new Map();
/** The shell material of a design: its painted texture (or its base colour) with its finish. Shared. */
export const helmetMaterialFor = (design) => {
  if (design.own) return ownPrimitiveMaterial(design);
  const key = `${design.id}|${design.base}|${design.finish || "gloss"}`;
  if (materialCache.has(key)) return materialCache.get(key);
  const finish = P.finishes[design.finish || "gloss"] || P.finishes.gloss;
  const map = helmetTexture(design);
  const material = new THREE.MeshPhysicalMaterial({ color: map ? "#ffffff" : design.base, map, roughness: finish.roughness, metalness: finish.metalness, clearcoat: finish.clearcoat });
  material.name = `helmet:${design.id}`;
  material.userData.shared = true;
  materialCache.set(key, material);
  return material;
};

const visorCache = new Map();
export const visorMaterialFor = (tint = "smoke") => {
  if (visorCache.has(tint)) return visorCache.get(tint);
  const material = new THREE.MeshPhysicalMaterial({ color: P.visorTints[tint] || P.visorTints.smoke, roughness: 0.05, metalness: 0.6, clearcoat: 1 });
  material.userData.shared = true;
  visorCache.set(tint, material);
  return material;
};

const suitCache = new Map();
/**
 * The suit of a team in a season: its first colour (neutral before team colours, suit.eraNeutralTo); an own team's, the
 * base of the overalls it designed (RF-CAR-06).
 */
export const suitColorOf = (year, team = {}) => (kitBrandOf(team) ? suitOf(kitBrandOf(team), year).base : year <= FIGURE.suit.eraNeutralTo || !team.color ? FIGURE.suit.neutralColor : team.color);
const suitMaterial = (color) => {
  if (!suitCache.has(color)) {
    const material = new THREE.MeshStandardMaterial({ color, roughness: FIGURE.suit.roughness });
    material.userData.shared = true;
    suitCache.set(color, material);
  }
  return suitCache.get(color);
};
const gloves = () => suitMaterial(FIGURE.suit.glovesColor);
const ARM_AXIS = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------ where the driver sits

const unit = (v) => {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** The measured cockpit rim beside a GLB car's head (data/car-cockpit.json, tools/assets/cockpit_rims.mjs), or null. */
export const cockpitOf = (asset, data = cockpitData) => {
  const row = asset?.formulaId ? asset.cockpit : asset ? data?.cars?.[`${asset.season}-${asset.teamRef}`] : null;
  return row && row.status === "measured" ? row : null;
};

/** How far the head centre sits above the cockpit rim in `year` (driver-figure.json seat.headAboveRimM), or null. */
export const headAboveRimFor = (year) => {
  const row = (FIGURE.seat.headAboveRimM?.eras || []).find((era) => era.from <= year && year <= era.to);
  return row ? row.m : null;
};

/**
 * Head centre and the two grips (left, right) in the car object's frame (+X ahead, +Z right). A GLB car
 * with a measured rim: the measured eye and wheel; otherwise the era's procedural head and wheel. A GLB car
 * with a measured cockpit rim (data/car-cockpit.json) has its head at the era's height above that rim
 * (seat.headAboveRimM): the wheel alone put it 3-22 cm too high, chin, neck and shoulders above the rim.
 */
export const seatFor = ({ year, asset = null, spec = carSpec(year), cockpit = cockpitData } = {}) => {
  const steering = asset ? steeringOf(asset) : null;
  const wheelbase = asset?.metrics?.wheelbaseM || 3.2;
  const eye = steering ? driverEyeOf(steering, wheelbase) : null;
  const rim = cockpitOf(asset, cockpit);
  const aboveRim = rim ? headAboveRimFor(year) : null;
  const seatedY = (y) => (aboveRim === null ? y : rim.rimM + aboveRim);
  // A reviewed car whose measured wheel left the head over the engine cover moves it along the car (headDxM).
  const dx = (aboveRim !== null && rim.headDxM) || 0;
  // A dashboard LCD is not a rim. The 1994 Ferrari has a separate wheel
  // measurement for the hands. Keep the original head and eye placement.
  const split = steering?.node?.status === "split" ? steering.node : null;
  if (eye || split?.rimM) {
    // The fitted head socket on our halo chassis also drives the body,
    // shoulders and arm IK. Keep the existing helmet asset and scale.
    const socket = rim?.headM;
    const head = Array.isArray(socket) && socket.length === 3 && socket.every(Number.isFinite)
      ? glbPointToCar(socket, wheelbase)
      : eye
      ? [eye[0] + FIGURE.seat.headFromEye[0] + dx, seatedY(eye[1] + FIGURE.seat.headFromEye[1]), eye[2]]
      : [spec.head[0] + dx, seatedY(spec.head[1]), 0];
    const centre = glbPointToCar(split?.pivot || steering.centre, wheelbase);
    const normal = unit(glbDirToCar(split?.axis || steering.normal));
    const up = unit(glbDirToCar(split?.up || steering.up));
    const right = unit(cross(up, normal));
    const side = split?.extentM?.side;
    const width = side?.length === 2 && side[1] > side[0] ? side[1] - side[0] : (split?.rimM || steering.rimM)[0];
    const half = (width / 2) * FIGURE.seat.gripShare;
    const grips = [-1, 1].map((side) => add(add(centre, right, side * half), up, -FIGURE.seat.gripDrop));
    return { head, grips, wheel: { centre, axis: normal, up }, measured: true, onRim: aboveRim !== null };
  }
  const hx = spec.head[0] + dx;
  const hy = seatedY(spec.head[1]);
  const w = PROC.wheelFromHead;
  // The MP4/13 has a fixed rim behind a separately measured dashboard.
  const fixed = FIGURE.seat.fixedGripsM?.[`${asset?.season}-${asset?.teamRef}`];
  const ahead = asset?.lods?.length ? cameraData.wheelDisplay.assetOffset.ahead : w.ahead;
  const [x, y, half] = fixed || [hx + ahead, hy + w.up, w.halfWidth];
  const grips = [-1, 1].map((side) => [x, y, side * half]);
  // The rim the grips sit on: the procedural wheel's tilt, centred between the grips.
  const own = proceduralWheelFrame(spec);
  const wheel = { centre: [x, y, 0], axis: own.axis, up: own.up };
  return { head: [hx, hy, 0], grips, wheel, measured: Boolean(fixed), onRim: aboveRim !== null };
};

/** Shoulder, elbow and hand of each arm: a two-bone arm, the elbow dropped down and out. */
export const armsFor = (seat) => {
  const s = PROC.shoulderFromHead;
  return seat.grips.map((grip, index) => {
    const side = index === 0 ? -1 : 1;
    const shoulder = [seat.head[0] + s.ahead, seat.head[1] + s.up, seat.head[2] + side * s.side];
    const reach = [grip[0] - shoulder[0], grip[1] - shoulder[1], grip[2] - shoulder[2]];
    const d = Math.hypot(...reach) || 1e-6;
    const L1 = PROC.upperArmM;
    const L2 = PROC.forearmM;
    const dir = reach.map((value) => value / d);
    let elbow;
    if (d >= L1 + L2) elbow = add(shoulder, dir, (L1 / (L1 + L2)) * d);
    else {
      const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
      const bendRaw = [0, -1 - PROC.elbowDrop, side * 0.6];
      const along = bendRaw[0] * dir[0] + bendRaw[1] * dir[1] + bendRaw[2] * dir[2];
      const bend = unit(add(bendRaw, dir, -along));
      elbow = add(add(shoulder, dir, a), bend, h);
    }
    return { shoulder, elbow, hand: grip };
  });
};

let armParts = null;
/** A unit sleeve (length 1 along +Y from the origin) and a glove, shared by every primitive arm. */
const armGeometry = () => {
  if (!armParts) {
    armParts = {
      sleeve: new THREE.CylinderGeometry(PROC.armRadiusM, PROC.armRadiusM, 1, PROC.segments, 1, false).translate(0, 0.5, 0),
      hand: new THREE.SphereGeometry(PROC.handRadiusM, PROC.segments, Math.max(4, PROC.segments / 2)),
    };
  }
  return armParts;
};

/** Lay a unit sleeve from `a` to `b` (radius scaled by `k`). */
const laySleeve = (mesh, a, b, k = 1) => {
  const from = new THREE.Vector3(...a);
  const along = new THREE.Vector3(...b).sub(from);
  const length = along.length() || 1e-6;
  mesh.position.copy(from);
  mesh.quaternion.setFromUnitVectors(ARM_AXIS, along.divideScalar(length));
  mesh.scale.set(k, length, k);
};

/**
 * The arms of a seated driver in the suit's colour, gloves on the grips: upper arm, forearm and glove per side as
 * their own meshes, so `userData.setGrips(grips)` can move the hands with a turning wheel (three/steeringRig.js;
 * RF-3D-04, RF-3D-05) without building geometry.
 */
export const buildArms = (seat, suitColor) => {
  const group = new THREE.Group();
  group.name = "driver-arms";
  const parts = armGeometry();
  const sleeve = suitMaterial(suitColor);
  const sides = seat.grips.map(() => {
    const upper = new THREE.Mesh(parts.sleeve, sleeve);
    const fore = new THREE.Mesh(parts.sleeve, sleeve);
    const hand = new THREE.Mesh(parts.hand, gloves());
    [upper, fore, hand].forEach((mesh) => {
      mesh.castShadow = true;
      group.add(mesh);
    });
    return { upper, fore, hand };
  });
  group.userData.setGrips = (grips) => {
    armsFor({ ...seat, grips }).forEach(({ shoulder, elbow, hand }, index) => {
      laySleeve(sides[index].upper, shoulder, elbow);
      laySleeve(sides[index].fore, elbow, hand, 0.85);
      sides[index].hand.position.set(...hand);
    });
  };
  group.userData.setGrips(seat.grips);
  return group;
};

/** Our own primitive helmet (the same shape as three/carModel.js's), centred on the origin. */
let primitiveGeometry = null;
export const helmetPrimitive = () => {
  if (!primitiveGeometry) {
    const shell = new THREE.SphereGeometry(PROC.helmetRadiusM, 28, 20, Math.PI);
    shell.scale(...PROC.helmetScale);
    const visor = new THREE.SphereGeometry(PROC.helmetRadiusM * 1.022, 24, 8, -0.95, 1.9, 1.2, 0.45);
    visor.rotateY(Math.PI / 2);
    primitiveGeometry = { shell, visor };
  }
  return primitiveGeometry;
};

let torsoGeometry = null;
const torso = () => {
  if (!torsoGeometry) {
    const t = PROC.torso;
    torsoGeometry = new THREE.CapsuleGeometry(t.radiusM, t.lengthM, 4, PROC.segments);
    torsoGeometry.rotateZ((t.tiltDeg * Math.PI) / 180);
  }
  return torsoGeometry;
};

// ------------------------------------------------------------------ GLB levels

const materialsOf = (node) => (Array.isArray(node.material) ? node.material : node.material ? [node.material] : []);

/**
 * Make a helmet GLB of the pipeline (shell and parts of the CC BY base, data/helmet-base.json, painted
 * with the design's livery) right for the design and year it is shown in (driver-figure.json helmetGlb;
 * RF-3D-02, RF-3D-05, SRS §6):
 *   - era parts the year's shell has not got are hidden (no HANS posts before 2003, no spoiler or top
 *     intake before their era), a guard should a GLB ever carry them;
 *   - the visor strip shows only with the design's strip colour or in the Zylon era;
 *   - the livery texture wraps (its UVs leave [0,1] at the nape);
 *   - the see-through parts (visor, strip, tear-off) draw after the shell and cast no shadow.
 *   - an own team's design (`design.own`, RF-CAR-06) is painted on the shell another design lends.
 * Older GLBs with other node names are left as they are. Returns what it changed, for the tests.
 */
export const prepareHelmetScene = (scene, { design = null, shell = null, closeUp = false } = {}, config = FIGURE.helmetGlb) => {
  const features = shell?.features || {};
  const slotOf = Object.fromEntries(Object.entries(config.materials).map(([slot, name]) => [name, slot]));
  const see = new Set(config.transparentMaterials);
  const hidden = [];
  const hide = new Set(
    Object.entries(config.eraParts)
      .filter(([, feature]) => features[feature] === false)
      .map(([role]) => config.nodes[role]),
  );
  if (!design?.visorStrip && !features.zylon) hide.add(config.nodes.visorStrip);
  scene.traverse((node) => {
    if (hide.has(node.name) && node.visible) {
      node.visible = false;
      hidden.push(node.name);
    }
    if (!node.isMesh) return;
    const slots = materialsOf(node).map((material) => slotOf[baseMaterialName(material.name)]);
    const clear = slots.some((slot) => see.has(slot));
    node.castShadow = !clear;
    if (clear) node.renderOrder = config.transparentRenderOrder;
    if (design?.own) {
      const next = materialsOf(node).map((material, k) => ownHelmetSlot(design, slots[k], material, closeUp));
      node.material = Array.isArray(node.material) ? next : next[0];
      return;
    }
    materialsOf(node).forEach((material, k) => {
      if (slots[k] === "livery" && material.map && material.map.wrapS !== THREE.RepeatWrapping) {
        material.map.wrapS = THREE.RepeatWrapping;
        material.map.needsUpdate = true;
      }
    });
  });
  return { hidden };
};

const glbLevel = (gltf, prepare = null, skinned = false) => {
  const wrapper = new THREE.Group();
  // A skinned body (the era's driver) needs its own bones: Object3D.clone would share the original skeleton.
  const scene = skinned ? cloneSkinned(gltf.scene) : gltf.scene.clone(true);
  scene.rotation.y = -Math.PI / 2; // -Z forward -> +X forward, as the cars (assetCar.levelFrom)
  scene.traverse((node) => {
    if (node.isMesh) node.castShadow = true;
  });
  if (prepare) prepareHelmetScene(scene, prepare);
  wrapper.add(scene);
  return wrapper;
};

/**
 * A helmet GLB by levels of detail: the lightest now (all of them in a close-up), the heavier ones when a
 * camera comes within their distance (helmetLodDistances x upgradeMargin). `onShow` runs once the first
 * level is in.
 */
export const createHelmetLod = ({ asset, design = null, shell = null, manifest = HELMET_MANIFEST, renderer = null, closeUp = false, onShow = () => {}, load = loadGltfUrl }) => {
  const lod = new THREE.LOD();
  lod.name = "helmet-glb";
  lod.visible = false;
  const distances = FIGURE.helmetLodDistances;
  const distanceOf = (level) => distances[Math.min(level, distances.length - 1)] ?? level * 10;
  const family = helmetCacheFamily(manifest);
  const fetchLevel = (level) => {
    const entry = asset.lods[level];
    if (!entry) return;
    load(helmetUrl(entry.file, manifest), renderer, { family, label: entry.file })
      .then((gltf) => {
        if (lod.userData.disposed) return;
        lod.addLevel(glbLevel(gltf, { design, shell, closeUp }), closeUp ? 0 : distanceOf(level));
        if (!lod.visible) {
          lod.visible = true;
          onShow();
        }
      })
      .catch(() => {});
  };
  const lightest = asset.lods.length - 1;
  if (closeUp) {
    fetchLevel(lightest);
    if (lightest > 0) fetchLevel(0);
    return lod;
  }
  fetchLevel(lightest);
  let next = lightest - 1;
  const eye = new THREE.Vector3();
  const at = new THREE.Vector3();
  const update = lod.update.bind(lod);
  lod.update = (camera) => {
    if (next >= 0) {
      eye.setFromMatrixPosition(camera.matrixWorld);
      at.setFromMatrixPosition(lod.matrixWorld);
      const distance = eye.distanceTo(at) / (camera.zoom || 1);
      while (next >= 0 && distance < distanceOf(next + 1) * FIGURE.upgradeMargin) {
        fetchLevel(next);
        next -= 1;
      }
    }
    update(camera);
  };
  return lod;
};

/**
 * Tint a body GLB's suit materials with the team's colours, and its gloves and boots with suit.glovesColor /
 * suit.bootsColor (driver-figure.json glbFrame). The skinned body includes a second head.
 * Give its materials private copies so the visor never hides another driver's face or changes the cache.
 * `own` ({ brand, year, short, name, closeUp }): the overalls an own team designed (RF-CAR-06, three/ownKit).
 */
export const tintSuit = (root, color, color2 = null, own = null) => {
  const suit = new Set(FIGURE.glbFrame.suitMaterials);
  const accent = new Set(FIGURE.glbFrame.suitAccentMaterials);
  const glove = new Set(FIGURE.glbFrame.glovesMaterials || []);
  const boot = new Set(FIGURE.glbFrame.bootsMaterials || []);
  const headMaterials = [];
  root.traverse((node) => {
    if (!node.isMesh) return;
    const list = Array.isArray(node.material) ? node.material : [node.material];
    const next = list.map((material) => {
      const name = baseMaterialName(material?.name);
      if (FIGURE.glbFrame.headMaterials.includes(name)) {
        const copy = material.clone();
        headMaterials.push(copy);
        return copy;
      }
      if (own && (suit.has(name) || accent.has(name))) return suitMaterialFor({ mesh: node, frame: root.children.length === 1 ? root.children[0] : root, material, slot: suit.has(name) ? "suit" : "trim", ...own });
      const tint = suit.has(name) ? color : accent.has(name) && color2 ? color2 : glove.has(name) ? FIGURE.suit.glovesColor : boot.has(name) ? FIGURE.suit.bootsColor : null;
      if (!tint) return material;
      const copy = material.clone();
      copy.color?.set(tint);
      return copy;
    });
    node.material = Array.isArray(node.material) ? next : next[0];
  });
  return headMaterials;
};

/** Hide a GLB car's own driver when driver-figure.json says so (materials by name). */
export const hideGlbDriver = (root, asset) => {
  const own = glbDriverOf(asset);
  if (!own || !own.hide) return 0;
  const names = new Set(own.materials);
  let hidden = 0;
  root.traverse((node) => {
    if (!node.isMesh) return;
    (Array.isArray(node.material) ? node.material : [node.material]).forEach((material) => {
      if (material && names.has(baseMaterialName(material.name)) && material.visible) {
        material.visible = false;
        hidden += 1;
      }
    });
  });
  return hidden;
};

// ------------------------------------------------------------------ dressing a car

/** Paint the design on a primitive helmet ({ shell, visor, stripe } meshes). */
const paintPrimitive = (helmet, design) => {
  if (!helmet) return;
  if (helmet.shell) helmet.shell.material = helmetMaterialFor(design);
  if (helmet.visor) helmet.visor.material = visorMaterialFor(design.visorTint);
  // The procedural stripe is the old generic look; the design draws its own.
  if (helmet.stripe) helmet.stripe.visible = false;
};
const showPrimitive = (helmet, visible) => {
  if (!helmet) return;
  if (helmet.shell) helmet.shell.visible = visible;
  if (helmet.visor) helmet.visor.visible = visible;
};

/**
 * One head: the primitive (painted) and, when the pipeline built it, the helmet GLB at `at` (head centre
 * in the head group's frame). Replaces whatever GLB the head showed for another pick.
 */
const dressHead = (slot, pick, { at, renderer, closeUp, manifest, load }) => {
  if (slot.lod) {
    slot.lod.userData.disposed = true;
    slot.group.remove(slot.lod);
    slot.lod = null;
  }
  paintPrimitive(slot.helmet, pick.design);
  showPrimitive(slot.helmet, true);
  if (!pick.asset) return;
  const lod = createHelmetLod({ asset: pick.asset, design: pick.design, shell: pick.shell, manifest, renderer, closeUp, load, onShow: () => showPrimitive(slot.helmet, false) });
  lod.position.set(...at);
  slot.group.add(lod);
  slot.lod = lod;
};

// Swap only the suit and arms. Retain the car's head group across body changes.
const mountBody = ({ rig, figure, head, fallback, body, suit, team, year, renderer, closeUp, manifest, load }) => {
  const { arms, seat } = rig;
  rig.setBodyDistance = racewearLevels({
    body, closeUp,
    load: (url, opts) => load(url, renderer, opts),
    original: entry => load(helmetUrl(entry.file, manifest), renderer, { family: helmetCacheFamily(manifest), label: entry.file }),
    install(gltf) {
      const level = glbLevel(gltf, null, true);
      const brand = kitBrandOf(team);
      const headMaterials = tintSuit(level, suit, team.color2 || null, brand && { brand, year, short: team.short, name: team.name, closeUp });
      level.updateMatrixWorld(true);
      const socket = level.getObjectByName(FIGURE.glbFrame.headSocketNode);
      // Without a socket node, the entry's headSocketM (GLB frame: -Z ahead) turned like the level.
      const given = Array.isArray(body.headSocketM) ? new THREE.Vector3(...body.headSocketM).applyAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2) : new THREE.Vector3();
      const offset = socket ? new THREE.Vector3().setFromMatrixPosition(socket.matrixWorld) : given;
      level.position.set(seat.head[0] - offset.x, seat.head[1] - offset.y, seat.head[2] - offset.z);
      level.name = "driver-body";
      return { level, headMaterials, ik: null };
    },
    show(next, previous) {
      if (previous) figure.remove(previous.level);
      const { level } = next;
      // The visor may already be on air when a download finishes or a cached LOD returns.
      rig.headMaterials = next.headMaterials;
      rig.headMaterials.forEach(material => { material.visible = head.visible; });
      figure.add(level);
      fallback.visible = false;
      if (!next.ik) next.ik = createBodyIk(level, FIGURE.glbFrame.armBones, FIGURE.glbFrame.gripNodes, FIGURE.steer.elbowInward);
      rig.ik = next.ik;
      rig.body = level;
      arms.visible = !(FIGURE.glbFrame.armsFrom === "glb" && rig.ik);
      rig.angle = null;
      poseRig(rig, rig.lastAngle || 0);
    },
  });
};

/**
 * The figure of a GLB car: head (primitive + GLB), body (era GLB or our torso), arms on the measured rim. `rig`
 * (three/steeringRig.js) carries what turns the hands with the wheel: the primitive arms, the seat's grips and rim,
 * and, once the body GLB is in, its arm IK (`rig.ik`, retargeted from the body's own rim to this car's).
 */
const buildGlbFigure = ({ year, asset, team, renderer, closeUp, manifest, load, rig: given = {} }) => {
  const seat = seatFor({ year, asset });
  const figure = new THREE.Group();
  figure.name = "driver-figure";
  const head = new THREE.Group();
  head.name = "driver-head";
  head.position.set(...seat.head);
  const geometry = helmetPrimitive();
  const helmet = { shell: new THREE.Mesh(geometry.shell), visor: new THREE.Mesh(geometry.visor) };
  helmet.shell.name = "helmet-shell";
  helmet.visor.name = "helmet-visor";
  helmet.shell.castShadow = true;
  head.add(helmet.shell, helmet.visor);
  figure.add(head);
  const suit = suitColorOf(year, team);
  const arms = buildArms(seat, suit);
  figure.add(arms);
  const rig = { ...given, arms, seat, ik: null, body: null };
  // An unmeasured GLB may ship without a wheel. Reuse the car's era-specific
  // rim at the fallback grip centre, sharing its material and geometry.
  if (!seat.measured && !rig.frame && asset.lods?.length) {
    const rim = rig.owner?.userData.placeholder?.userData.steering?.pivot?.getObjectByName("steering-wheel");
    if (rim) {
      rig.frame = wheelFrameOf(seat.wheel);
      rig.reserveWheel = createWheelPivot(rig.frame);
      rig.reserveWheel.add(rim.clone());
      figure.add(rig.reserveWheel);
    }
  }
  // The 1970s seats predate the first supplied, non-HANS torso.
  const body = bodyFor(year, manifest) || (year >= 1976 && year < 1980 ? bodyFor(1980, manifest) : null);
  const placeTorso = () => {
    const t = PROC.torso;
    const mesh = new THREE.Mesh(torso(), suitMaterial(suit));
    mesh.name = "driver-torso";
    mesh.position.set(seat.head[0] + t.fromHead.ahead, seat.head[1] + t.fromHead.up, seat.head[2]);
    figure.add(mesh);
    return mesh;
  };
  const fallback = placeTorso();
  if (body?.lods?.length) {
    mountBody({ rig, figure, head, fallback, body, suit, team, year, renderer, closeUp, manifest, load });
  }
  return { figure, slot: { group: head, helmet, lod: null }, seat, rig };
};

const CHEER = CELEBRATION.cockpit;
const PALM_UP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (CHEER.palmTurnDeg * Math.PI) / 180);
const _place = new THREE.Vector3();
const _turned = new THREE.Quaternion();
const _size = new THREE.Vector3();
const _wrist = new THREE.Vector3();
const _elbow = new THREE.Vector3();
const _along = new THREE.Vector3();
const _palm = new THREE.Vector3();
const smoothK = (k) => k * k * (3 - 2 * k);

/** Where hand `index` (0 left, 1 right) goes in a gesture: [ahead, up, right] from the helmet's centre (m). */
const cheerPoint = (spec, index, at) => {
  const side = index ? 1 : -1;
  // A punch goes up fast, holds and comes down slower; a wave and a clap swing.
  const beat = spec.shape === "punch" ? punch(at * spec.beatHz) : Math.sin(at * spec.beatHz * Math.PI * 2);
  return [spec.at[0], spec.at[1] + (spec.beatM || 0) * beat, side * (spec.at[2] + (spec.swingM || 0) * beat + (spec.openM || 0) * (0.5 + 0.5 * beat))];
};

/**
 * RF-3D-04 (celebration.json cockpit): the hands of a driver who celebrates, off the wheel and back on it. `rig.cheer` =
 * { id, at, k (0-1), hand (the one used alone: 0 left, 1 right) } or null. True when it posed the arms.
 */
const cheerRig = (rig, turning) => {
  const { cheer } = rig;
  const frame = rig.frame || rig.restFrame;
  if (!cheer || !frame) {
    if (rig.cheering) {
      rig.cheering = false;
      rig.hands = null;
      rig.angle = null;
      rig.ik?.sides?.forEach((side) => side.bones[3].scale.setScalar(1));
      rig.gloves?.forEach((glove) => glove.hide());
    }
    return false;
  }
  rig.cheering = true;
  const spec = CHEER.gestures[cheer.id];
  // Both hands only with the wheel nearly straight: else one stays on it.
  const two = spec.hands === 2 && Math.abs(turning) < CHEER.bothMaxWheelRad;
  const k = smoothK(Math.max(0, Math.min(1, cheer.k)));
  const grips = gripsTurned(frame, rig.seat.grips, turning);
  // Eased: a hand joins the other, or goes from one gesture to the next, at the speed of an arm.
  const hands = rig.hands || (rig.hands = { up: [0, 0], at: [null, null] });
  const ease = rig.cheerEase ?? 1;
  const up = hands.up.map((was, index) => {
    const want = two || index === cheer.hand ? k : 0;
    hands.up[index] = Math.abs(want - was) < 0.01 ? want : was + (want - was) * ease;
    return hands.up[index];
  });
  const goals = grips.map((grip, index) => {
    if (!up[index]) return grip;
    const aim = cheerPoint(spec, index, cheer.at);
    const to = hands.at[index] ? hands.at[index].map((value, axis) => value + (aim[axis] - value) * Math.min(1, ease * 1.6)) : aim;
    hands.at[index] = to;
    return grip.map((value, axis) => value + (rig.seat.head[axis] + to[axis] - value) * up[index]);
  });
  rig.reserveWheel?.userData.turn(turning);
  if (rig.arms?.visible) rig.arms.userData.setGrips(goals);
  if (rig.ik && rig.owner) {
    rig.owner.updateWorldMatrix(true, false);
    const matrices = gripMatrices(frame, rig.seat.grips, turning, rig.owner.matrixWorld);
    const base = frameQuaternion(frame).premultiply(turnQuaternion(frame, turning));
    rig.ik.sides.forEach((side) => side.bones[3].scale.setScalar(1));
    rig.ik.solve(matrices.map((matrix, index) => {
      if (!up[index]) return matrix;
      _turned.copy(base).slerp(PALM_UP.clone().multiply(base), up[index]);
      return matrix.compose(_place.fromArray(goals[index]), _turned, _size.set(1, 1, 1)).premultiply(rig.owner.matrixWorld);
    }));
  }
  if (!rig.gloves && rig.arms?.parent) {
    rig.gloves = [0, 1].map((index) => createGlove(index));
    rig.gloves.forEach((glove) => rig.arms.parent.add(glove.mesh));
  }
  rig.gloves?.forEach((glove, index) => {
    // Off the rim the hand lets go of its shape: the glove takes the place of the one closed round the wheel.
    if (!(up[index] > 0.12)) {
      glove.hide();
      return;
    }
    const side = rig.ik?.sides?.[index];
    _wrist.fromArray(goals[index]);
    _along.set(0, 1, 0);
    if (side && rig.owner) {
      const [, , fore, palm] = side.bones;
      const { parent } = glove.mesh;
      parent.updateWorldMatrix(true, false);
      palm.updateWorldMatrix(true, false);
      parent.worldToLocal(_wrist.setFromMatrixPosition(palm.matrixWorld));
      parent.worldToLocal(_elbow.setFromMatrixPosition(fore.matrixWorld));
      // The hand goes on from the forearm, a little more upright.
      _along.addScaledVector(_elbow.subVectors(_wrist, _elbow).normalize(), 1.2).normalize();
      palm.scale.setScalar(0.001);
    }
    // The palm to the front; to the other hand in a clap.
    _palm.set(cheer.id === "clapHigh" ? 0.15 : 1, 0, cheer.id === "clapHigh" ? (index ? -1 : 1) : 0);
    glove.pose(cheer.id === "finger" ? "finger" : cheer.id === "fist" ? "fist" : "open", _wrist, _along, _palm);
  });
  return true;
};

/**
 * Turn a rig's hands to the wheel at `angle` (rad, + clockwise from the driver): the grips turn about the column of
 * `rig.frame` (the wheel that turns; none: the hands stay at rest on `rig.seat.wheel`), the primitive arms follow,
 * the body GLB by IK in the world frame of `rig.owner` (the car). Skipped when the angle has not moved.
 */
const poseRig = (rig, angle) => {
  const turning = rig.frame ? angle : 0;
  if (cheerRig(rig, turning)) return;
  if (rig.angle !== null && rig.angle !== undefined && Math.abs(turning - rig.angle) < (FIGURE.steer?.minDeltaRad ?? 0.002)) return;
  rig.angle = turning;
  rig.reserveWheel?.userData.turn(turning);
  const frame = rig.frame || rig.restFrame;
  if (!frame) return;
  if (rig.arms?.visible) rig.arms.userData.setGrips(gripsTurned(frame, rig.seat.grips, turning));
  if (rig.ik && rig.owner) {
    rig.owner.updateWorldMatrix(true, false);
    rig.ik.solve(gripMatrices(frame, rig.seat.grips, turning, rig.owner.matrixWorld));
  }
};

/**
 * Put the driver into a car built by three/carModel.js buildCar or three/assets/assetCar.js
 * createAssetCar. `context`: { driverId, year, grandPrixId?, round?, calendar?, team: { id, color,
 * color2, and for an own team brand, short, name }, renderer?, closeUp? }. Returns the controller kept in `car.userData.driver`:
 * { pick, key, heads, update(patch) } - `update` re-picks (e.g. once the season's calendar is known) and
 * redraws only when the helmet changed.
 */
export const dressDriver = (car, context, { index, manifest = HELMET_MANIFEST, load = loadGltfUrl, isPublic } = {}) => {
  const ctx = { team: {}, ...context };
  const asset = car.userData.asset || null;
  const placeholder = asset ? car.userData.placeholder || null : car;
  const year = ctx.year;
  const options = { manifest, renderer: ctx.renderer || null, closeUp: Boolean(ctx.closeUp), load };
  const slots = [];
  const heads = [];
  const rigs = [];

  if (placeholder?.userData.helmet) {
    const [hx, hy] = (placeholder.userData.spec || carSpec(year)).head;
    slots.push({ slot: { group: placeholder.userData.head, helmet: placeholder.userData.helmet, lod: null }, at: [hx, hy, 0] });
    if (placeholder.userData.head) heads.push(placeholder.userData.head);
    // Arms on the procedural wheel; the torso is the car's own (carModel.js belt, in the suit colour). They turn with
    // the procedural wheel (carModel.js userData.steering).
    const seat = seatFor({ year, spec: placeholder.userData.spec || carSpec(year) });
    const arms = buildArms(seat, suitColorOf(year, ctx.team));
    placeholder.add(arms);
    const frame = placeholder.userData.steering?.frame || null;
    rigs.push({ arms, seat, frame, restFrame: frame, owner: placeholder, ik: null, visible: () => placeholder.visible !== false });
  }

  let figure = null;
  const own = glbDriverOf(asset);
  if (asset && (!own || own.seatOwn)) {
    const rig = { frame: car.userData.steeringFrame || null, owner: car };
    const built = buildGlbFigure({ year, asset, team: ctx.team, ...options, rig });
    figure = built.figure;
    const own = built.rig;
    own.restFrame = wheelFrameOf(built.seat.wheel);
    own.visible = () => figure.visible;
    rigs.push(own);
    // Shown with the GLB car (assetCar.js onShow): until then the placeholder's own driver is on screen.
    figure.visible = Boolean(car.userData.shown);
    (car.userData.onShow = car.userData.onShow || []).push(() => {
      figure.visible = true;
    });
    car.add(figure);
    slots.push({ slot: built.slot, at: [0, 0, 0] });
    heads.push(built.slot.group);
  }

  rigs.forEach((rig) => {
    if (!rig.restFrame) rig.restFrame = rig.frame || wheelFrameOf(rig.seat.wheel);
  });
  const headTurn = { yaw: 0, pitch: 0, on: false };
  const controller = {
    // The pit crew and the garage of an own team dress as its drivers do (three/pitCrewRig.js; RF-CAR-06).
    team: ctx.team,
    pick: null,
    key: null,
    heads,
    figure,
    rigs,
    /**
     * RF-3D-04 / RF-3D-05: the hands with the steering wheel at `angle` (rad, + clockwise from the driver). Only for a
     * car the camera is `near` (driver-figure.json steer.ikMaxDistanceM, Race3D): far ones keep their last pose.
     */
    steer(angle, near = true) {
      rigs.forEach((rig) => {
        rig.lastAngle = angle;
        if (near && rig.visible()) poseRig(rig, angle);
      });
    },
    /**
     * RF-3D-04: the gesture of a driver who celebrates past the flag (cheerRig), null = both hands on the wheel. The head goes
     * with it: `look` = degrees to the right (the wall, the stands), eased over `dt`, up and nodding with the arm.
     */
    cheer(gesture, look = 0, dt = 0) {
      const { upDeg, nodDeg, easeRate } = CHEER.head;
      const spec = gesture ? CHEER.gestures[gesture.id] : null;
      const beat = spec ? (spec.shape === "punch" ? punch(gesture.at * spec.beatHz) : 0.5 + 0.5 * Math.sin(gesture.at * spec.beatHz * Math.PI * 2)) * gesture.k : 0;
      const ease = 1 - Math.exp(-easeRate * dt);
      headTurn.yaw += ((-look * Math.PI) / 180 - headTurn.yaw) * ease;
      headTurn.pitch += (((spec ? upDeg * gesture.k : 0) + nodDeg * beat) * Math.PI / 180 - headTurn.pitch) * ease;
      if (gesture || look || headTurn.on) {
        headTurn.on = Boolean(gesture || look) || Math.abs(headTurn.yaw) + Math.abs(headTurn.pitch) > 0.002;
        heads.forEach((head) => {
          head.rotation.y = headTurn.on ? headTurn.yaw : 0;
          head.rotation.z = headTurn.on ? headTurn.pitch : 0;
        });
      }
      rigs.forEach((rig) => {
        rig.cheer = gesture;
        rig.cheerEase = 1 - Math.exp(-CHEER.handRate * dt);
      });
    },
    setBodyDistance(distance) {
      rigs.forEach(rig => rig.setBodyDistance?.(distance));
    },
    update(patch = {}) {
      Object.assign(ctx, patch);
      const pick = helmetFor(ctx, { ...(index ? { index } : {}), manifest, ...(isPublic === undefined ? {} : { isPublic }) });
      if (pick.key === controller.key) return false;
      controller.pick = pick;
      controller.key = pick.key;
      slots.forEach(({ slot, at }) => dressHead(slot, pick, { ...options, at }));
      return true;
    },
  };
  controller.update();
  car.userData.driver = controller;
  // The car's own setSteer (carModel.js / assetCar.js: the rim and its screen) now also moves the hands.
  const turnWheel = car.userData.setSteer;
  car.userData.setSteer = (angle, near = true) => {
    turnWheel?.(angle);
    controller.steer(angle, near);
  };
  return controller;
};

/** Hide (or show again) a car's own head and helmet: for the onboards from the driver's eyes (RF-3D-04). */
export const setOwnHeadHidden = (car, hidden) => {
  const heads = car?.userData.driver?.heads || (car?.userData.head ? [car.userData.head] : []);
  heads.forEach((head) => {
    head.visible = !hidden;
  });
  car?.userData.driver?.rigs?.forEach(rig => {
    rig.headMaterials?.forEach(material => { material.visible = !hidden; });
  });
};
