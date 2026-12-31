/**
 * Track marshals of the live view (INCIDENTS INC-5 §5; RF-3D-04, RF-SIM-10, RNF-02, RNF-05, RNF-07).
 *
 * From the engine's `marshals` events (§3.2: post, s, side, flag yellow | double | blue | none, carId?): at the post -
 * behind the edge of the road on its side (engine/trackData.js roadRoomAt, fx.marshals.postBehindEdgeM) - marshals in
 * orange overalls wave their flag; with a car stopped there (carId, the engine's motion STOPPED / CRASHED / PARKED or a
 * retired car) others push it from the track side towards the barrier, and when it burns (smoke kind fire) one holds
 * the extinguisher at its rear. A post stands from its event until one with flag "none" closes it, or lingerSec.
 *
 * The figure is the pit crew's (data/pit-crew-assets.json, built by tools/assets/build_assets.py crew: MakeHuman CC0 body,
 * Miopass CC-BY helmet, own overalls), tinted with fx.marshals.suit and posed by hand from data/balance/pit-crew.json
 * poses (release.up for the flag arm, stabiliser.hold to push, extinguisher.engage), like three/pitCrewRig.js; without
 * the crew files, capsules in the same colours (RF-3D-02). The flag's swing and the cloth's ripple are functions of the
 * race clock (RNF-05). Figures pooled up to fx.marshals.maxFigures per quality and only within lodM of the camera
 * (RNF-02); the cloth is one shared geometry rippled once per frame.
 */

import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import LOOK from "../../data/balance/view-look.json";
import CREW_ASSETS from "../../data/pit-crew-assets.json";
import { PIT_CREW } from "../pitCrew";
import { boneNodeName, crewAssetUrl, crewCacheFamily } from "../pitCrewRig";
import { wearHead } from "../crewLook";
import { loadGltfUrl } from "../assets/loader";
import { eventTimeOf, shareOf } from "../fx/debris";

export const MARSHALS = LOOK.fx.marshals;
const BONES = ["root", "pelvis", "spine", "chest", "head", "upperArm.L", "upperArm.R", "foreArm.L", "foreArm.R", "hand.L", "hand.R", "thigh.L", "thigh.R", "shin.L", "shin.R"];
const ARM_R = BONES.indexOf("upperArm.R");
const DEG = Math.PI / 180;
const STOPPED_MOTIONS = new Set([3, 4, 6]);

const levelOf = (quality, table) => table[quality] ?? table.medium;

const poseQ = (kind, name) => {
  const pose = PIT_CREW.poses?.[kind]?.[name];
  return BONES.map((bone) => new THREE.Quaternion().fromArray((pose && pose.bones[bone]) || [0, 0, 0, 1]));
};
const POSES = { flag: poseQ("release", "up"), push: poseQ("stabiliser", "hold"), extinguisher: poseQ("extinguisher", "engage"), stand: poseQ("release", "down") };

const TO_HAND = { L: ["root", "pelvis", "spine", "chest", "upperArm.L", "foreArm.L", "hand.L"], R: ["root", "pelvis", "spine", "chest", "upperArm.R", "foreArm.R", "hand.R"] };
/** Put `object` in a hand of the figure so that in `pose` it stands as `turn` says, its point `at` in the grip. */
const holdIn = (object, side, pose, turn, at, rig) => {
  const hand = TO_HAND[side].reduce((q, bone) => q.multiply(pose[BONES.indexOf(bone)]), new THREE.Quaternion());
  object.quaternion.copy(hand.invert()).multiply(turn);
  const grip = rig ? new THREE.Vector3().fromArray(rig.hands[side].grip) : new THREE.Vector3();
  object.position.copy(at).negate().applyQuaternion(object.quaternion).add(grip);
};
const FLAG_TURN = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0, -0.45));
const UPRIGHT = new THREE.Quaternion();

/**
 * The posts on duty at `tau` from the event list (pure): Map post → { post, s, side, flag, carId, t }, the latest
 * event of each post at or before `tau`; a post whose latest flag is "none", or older than lingerSec, is off.
 */
export const postsAt = (events, tau, cfg = MARSHALS) => {
  const latest = new Map();
  (events || []).forEach((event) => {
    if (!event || event.type !== "marshals") return;
    const t = eventTimeOf(event);
    if (t === null || t > tau) return;
    const key = String(event.post ?? `${event.s}|${event.side}`);
    const prev = latest.get(key);
    if (!prev || t >= prev.t) latest.set(key, { ...event, t, key });
  });
  latest.forEach((post, key) => {
    if (post.flag === "none" || tau - post.t > cfg.lingerSec) latest.delete(key);
  });
  return latest;
};

/**
 * RF-SIM-10: the posts showing a blue flag (pure): fixed places every bluePostEveryM along the lap, the first one ahead
 * of each car the engine shows it to. `shares` = those cars' lap shares, `length` the lap (m). One post per place.
 */
export const bluePostsAt = (shares, length, cfg = MARSHALS) => {
  const count = Math.max(1, Math.round(length / cfg.bluePostEveryM));
  const places = new Set((shares || []).filter(Number.isFinite).map((share) => (Math.floor((((share % 1) + 1) % 1) * count) + 1) % count));
  return [...places].sort((a, b) => a - b).map((k) => ({ key: `blue-${k}`, s: k / count, side: k % 2 ? 1 : -1, flag: "blue" }));
};

/**
 * Where the figures of a post stand (pure): [{ role: "flag" | "push" | "extinguisher", x, z, face }] in the world
 * (`face` = the angle in the xz plane they look along). `place` = { x, z, heading } of the post's lap point on the
 * centreline, `edge` the road's edge on the post's side (m from the centreline, signed), `car` the stopped car
 * ({ x, z, yaw, fire }) or null.
 */
export const postLayout = (post, place, edge, car, cfg = MARSHALS) => {
  const side = post.side < 0 ? -1 : 1;
  const nx = -Math.sin(place.heading);
  const nz = Math.cos(place.heading);
  const out = [];
  const lat = edge + side * cfg.postBehindEdgeM;
  const towardTrack = Math.atan2(-nz * side, -nx * side);
  for (let k = 0; k < cfg.perPost; k += 1) {
    const along = (k - (cfg.perPost - 1) / 2) * 1.4;
    out.push({ role: "flag", x: place.x + nx * lat + Math.cos(place.heading) * along, z: place.y + nz * lat + Math.sin(place.heading) * along, face: towardTrack });
  }
  if (car) {
    // Pushers on the track side of the car, facing it (pushing it towards the barrier on the post's side).
    const half = 1.0 + cfg.carGapM;
    const cx = Math.cos(car.yaw);
    const cz = Math.sin(car.yaw);
    const toBarrier = Math.atan2(nz * side, nx * side);
    for (let k = 0; k < cfg.pushers; k += 1) {
      const along = (k - (cfg.pushers - 1) / 2) * 1.8;
      out.push({ role: "push", x: car.x - nx * side * half + cx * along, z: car.z - nz * side * half + cz * along, face: toBarrier });
    }
    if (car.fire) out.push({ role: "extinguisher", x: car.x - cx * (2.6 + cfg.extinguisherM) - nx * side * 0.6, z: car.z - cz * (2.6 + cfg.extinguisherM) - nz * side * 0.6, face: Math.atan2(cz, cx) });
  }
  return out;
};

/** The flag arm's swing at `tau` for figure `k` (rad): fx.marshals.waveDeg × sin(2π waveHz τ + phase). */
export const waveAngle = (tau, k = 0, cfg = MARSHALS) => cfg.waveDeg * DEG * Math.sin(2 * Math.PI * cfg.waveHz * tau + k * 1.7);

/**
 * The marshals: `{ object, update(input), ready, dispose(), stats }`.
 *   update({ tau, events, circuit, poseAt(share) → {x, y, heading}, roomAt(share) → {lo, hi} | null,
 *            groundAt(share, lat, x, z) → y, carAt(carId) → { x, y, z, yaw, motion, fire, retired } | null, camera })
 */
export const createMarshals = ({ quality = "medium", renderer = null, manifest = CREW_ASSETS, load = loadGltfUrl } = {}) => {
  const group = new THREE.Group();
  group.name = "marshals";
  group.userData.owner = "marshals";
  const capacity = Math.max(0, levelOf(quality, MARSHALS.maxFigures));
  const stats = { posts: 0, figures: 0 };
  let figureSource = null;
  let extinguisherSource = null;
  const figureFile = manifest?.figure?.lod?.find((lod) => lod.name === "lod1")?.file || manifest?.figure?.file || null;
  const extFile = manifest?.tools?.find((tool) => tool.id === "extinguisher")?.lod?.[0]?.file || null;
  const family = crewCacheFamily(manifest);
  const fetchScene = (file) => (file ? Promise.resolve().then(() => load(crewAssetUrl(file, manifest), renderer, { family, label: file })).then((gltf) => gltf.scene).catch(() => null) : Promise.resolve(null));
  const ready = Promise.all([fetchScene(figureFile), fetchScene(extFile)]).then(([figure, ext]) => {
    figureSource = figure;
    extinguisherSource = ext;
    pool.forEach((member) => {
      member.built = false;
    });
  });

  // Shared materials and geometries (RNF-02).
  const suit = new THREE.MeshStandardMaterial({ color: MARSHALS.suit, roughness: 0.75 });
  const helmet = new THREE.MeshStandardMaterial({ color: MARSHALS.helmet, roughness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: PIT_CREW.tint.boots, roughness: 0.6 });
  const pole = new THREE.MeshStandardMaterial({ color: "#d8d6cf", roughness: 0.5 });
  const flagMaterials = Object.fromEntries(Object.entries(MARSHALS.flagColours).map(([name, colour]) => [name, new THREE.MeshStandardMaterial({ color: colour, roughness: 0.8, side: THREE.DoubleSide })]));
  const capsule = new THREE.CapsuleGeometry(0.22, 1.0, 4, 8);
  const head = new THREE.SphereGeometry(0.15, 10, 8);
  const poleGeometry = new THREE.CylinderGeometry(0.012, 0.012, 1.25, 6);
  const [flagW, flagH] = MARSHALS.flagSizeM;
  const cloth = new THREE.PlaneGeometry(flagW, flagH, 8, 3);
  cloth.translate(flagW / 2, 0.45, 0);
  const clothRest = Float32Array.from(cloth.attributes.position.array);

  const tint = (root) => {
    wearHead(root, { head: "helmet" });
    root.traverse((node) => {
      if (!node.isMesh) return;
      const swap = (material) => {
        const name = material.name || "";
        if (name === "suit_primary") return suit;
        if (name === "crew_helmet") return helmet;
        if (name === "gloves" || name === "boots" || name === "visor") return dark;
        return material;
      };
      node.material = Array.isArray(node.material) ? node.material.map(swap) : swap(node.material);
      node.frustumCulled = false;
    });
  };

  const pool = [];
  const makeMember = () => {
    const root = new THREE.Group();
    root.visible = false;
    group.add(root);
    const member = { root, bones: null, built: false, flag: null, ext: null, role: null };
    pool.push(member);
    return member;
  };
  const build = (member) => {
    member.root.clear();
    member.bones = null;
    if (figureSource) {
      const figure = cloneSkinned(figureSource);
      tint(figure);
      const bones = BONES.map((bone) => figure.getObjectByName(boneNodeName(bone)) || null);
      member.bones = bones.every(Boolean) ? bones : null;
      member.root.add(figure);
    } else {
      const body = new THREE.Mesh(capsule, suit);
      body.position.y = 0.72;
      const top = new THREE.Mesh(head, helmet);
      top.position.y = 1.5;
      member.root.add(body, top);
    }
    // The flag on its pole, in the right hand (or at the shoulder of a capsule).
    const flag = new THREE.Group();
    const stick = new THREE.Mesh(poleGeometry, pole);
    stick.position.y = 0.45;
    const sheet = new THREE.Mesh(cloth, flagMaterials.yellow);
    flag.add(stick, sheet);
    flag.userData.sheet = sheet;
    const rig = manifest?.figure?.hands ? manifest.figure : null;
    if (member.bones) {
      member.bones[BONES.indexOf("hand.R")].add(flag);
      holdIn(flag, "R", POSES.flag, FLAG_TURN, new THREE.Vector3(0, -0.1, 0), rig);
    }
    else {
      flag.position.set(0.3, 1.35, 0);
      member.root.add(flag);
    }
    member.flag = flag;
    member.ext = extinguisherSource ? extinguisherSource.clone(true) : new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.45, 8), new THREE.MeshStandardMaterial({ color: "#c81e1e", roughness: 0.5 }));
    if (member.bones) {
      member.bones[BONES.indexOf("hand.L")].add(member.ext);
      holdIn(member.ext, "L", POSES.extinguisher, UPRIGHT, new THREE.Vector3().fromArray(PIT_CREW.toolPoints.extinguisher.grips.L.at), rig);
    }
    else {
      member.ext.position.set(0.3, 0.9, 0.2);
      member.root.add(member.ext);
    }
    member.built = true;
  };

  const camPos = new THREE.Vector3();
  const swing = new THREE.Quaternion();
  const axis = new THREE.Vector3(0, 0, 1);

  const ripple = (tau) => {
    const p = cloth.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      const x = clothRest[i];
      const u = x / flagW;
      p[i + 2] = clothRest[i + 2] + Math.sin(tau * 9 + x * 7) * 0.06 * u;
      p[i + 1] = clothRest[i + 1] - u * u * 0.05;
    }
    cloth.attributes.position.needsUpdate = true;
  };

  const update = ({ tau, events = [], circuit = null, poseAt = null, roomAt = null, groundAt = null, carAt = null, camera = null, blue = [] } = {}) => {
    if (!Number.isFinite(tau) || !circuit || !poseAt) {
      pool.forEach((m) => {
        m.root.visible = false;
      });
      return;
    }
    // The incidents' posts first: with the figures pool full, a yellow is never lost to a blue.
    const posts = [...postsAt(events, tau).values(), ...bluePostsAt(blue, circuit.length)];
    stats.posts = posts.length;
    if (camera) camPos.setFromMatrixPosition(camera.matrixWorld);
    let used = 0;
    let rippled = false;
    posts.forEach((post) => {
      const share = shareOf(post.s, circuit.length);
      if (share === null) return;
      const place = poseAt(share);
      const room = roomAt ? roomAt(share) : null;
      const side = post.side < 0 ? -1 : 1;
      const edge = room ? (side > 0 ? room.hi : room.lo) : side * MARSHALS.roomM;
      const carInfo = post.carId !== undefined && post.carId !== null && carAt ? carAt(post.carId) : null;
      const stoppedCar = carInfo && (STOPPED_MOTIONS.has(carInfo.motion) || carInfo.retired) ? carInfo : null;
      const layout = postLayout(post, place, edge, stoppedCar);
      layout.forEach((slot, k) => {
        if (used >= capacity) return;
        const y = groundAt ? groundAt(share, edge, slot.x, slot.z) : place.y || 0;
        if (camera && camPos.distanceToSquared({ x: slot.x, y, z: slot.z }) > MARSHALS.lodM * MARSHALS.lodM) return;
        const member = pool[used] || makeMember();
        if (!member.built) build(member);
        used += 1;
        member.root.visible = true;
        member.root.position.set(slot.x, Number.isFinite(y) ? y : 0, slot.z);
        member.root.rotation.y = -Math.PI / 2 - slot.face;
        member.flag.visible = slot.role === "flag";
        member.ext.visible = slot.role === "extinguisher";
        if (slot.role === "flag") {
          member.flag.userData.sheet.material = flagMaterials[post.flag] || flagMaterials.yellow;
          if (!rippled) {
            ripple(tau);
            rippled = true;
          }
        }
        if (member.bones) {
          const q = slot.role === "flag" ? POSES.flag : slot.role === "push" ? POSES.push : slot.role === "extinguisher" ? POSES.extinguisher : POSES.stand;
          for (let b = 0; b < BONES.length; b += 1) member.bones[b].quaternion.copy(q[b]);
          if (slot.role === "flag") {
            swing.setFromAxisAngle(axis, waveAngle(tau, k));
            member.bones[ARM_R].quaternion.multiply(swing);
          }
        } else if (slot.role === "flag") member.flag.rotation.z = waveAngle(tau, k);
      });
    });
    for (let k = used; k < pool.length; k += 1) pool[k].root.visible = false;
    stats.figures = used;
  };

  const dispose = () => {
    group.clear();
    suit.dispose();
    helmet.dispose();
    pole.dispose();
    dark.dispose();
    Object.values(flagMaterials).forEach((m) => m.dispose());
    capsule.dispose();
    head.dispose();
    poleGeometry.dispose();
    cloth.dispose();
  };

  return { object: group, update, ready, dispose, stats };
};
