/**
 * Track marshals of the live view (INCIDENTS INC-5 §5; RF-3D-04, RF-SIM-10, RNF-02, RNF-05, RNF-07).
 *
 * From the engine's `marshals` events (§3.2: post, s, side, flag yellow | double | blue | none, carId?): at the post -
 * behind the edge of the road on its side (engine/trackData.js roadRoomAt, fx.marshals.postBehindEdgeM) - marshals in
 * orange overalls wave their flag; with a car stopped there (carId, the engine's motion STOPPED / CRASHED / PARKED or a
 * retired car) others push it from the track side towards the barrier, and when it burns (smoke kind fire) one holds
 * the extinguisher at its rear.
 *
 * Nobody is on the circuit under green (RF-SIM-10): a post works only while its corner is under a yellow (the `yellow`
 * events' `until`) or the race is neutralised (SC, VSC, red), and its people walk off behind the barrier leaveSec
 * before the yellow clears, or from the moment the safety car is called in. The blue flags, shown under green, are
 * always waved from behind the barrier.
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
 * RF-SIM-10: until when the post at `corner` may have people out at `tau` (pure): the end of the yellow there, or of the
 * neutralisation (`windows` [{ from, to }], the race clock's; over leaveSec after the safety car is called in, or at the
 * VSC's announced green) - the later one. null under green. A log without yellow times (the quick mode's) has only the windows.
 */
export const dutyEndOf = (corner, events, tau, windows = [], cfg = MARSHALS) => {
  let end = null;
  const until = (t) => {
    if (t > tau && (end === null || t > end)) end = t;
  };
  let red = -Infinity;
  let calledIn = -Infinity;
  (events || []).forEach((event) => {
    const t = event ? eventTimeOf(event) : null;
    if (t === null || t > tau) return;
    if (event.type === "red") red = t;
    if (event.type === "vsc-ending") calledIn = Math.max(t, (Number.isFinite(event.greenAt) ? event.greenAt : t) - cfg.leaveSec);
    if (event.type === "sc-phase" && cfg.calledInPhases.includes(event.phase)) calledIn = t;
  });
  (events || []).forEach((event) => {
    if (!event || event.type !== "yellow" || String(event.corner) !== String(corner) || !Number.isFinite(event.until)) return;
    const t = eventTimeOf(event);
    // The red flag clears the local yellows: from there on the stoppage's window counts.
    if (t !== null && t <= tau && t >= red) until(event.until);
  });
  (windows || []).forEach((w) => {
    if (tau < w.from || tau >= w.to) return;
    until(calledIn >= w.from ? Math.min(w.to, calledIn + cfg.leaveSec) : w.to);
  });
  return end;
};

/**
 * The posts on duty at `tau` from the event list (pure): Map post → { post, s, side, flag, carId, t }, the latest
 * event of each post at or before `tau`; a post whose latest flag is "none", or whose corner is green again
 * (dutyEndOf), is off. `leave` 0..1: how far its people have walked off to be behind the barrier by then.
 */
export const postsAt = (events, tau, windows = [], cfg = MARSHALS) => {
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
    const end = post.flag === "none" ? null : dutyEndOf(post.post, events, tau, windows, cfg);
    if (end === null) latest.delete(key);
    else post.leave = Math.min(1, Math.max(0, 1 - (end - tau) / cfg.leaveSec));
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
 * RF-SIM-10: metres from the road's edge to the far side of the barrier, seen on the circuit's own mesh (pure): going out
 * from the edge, the first thing that stands barrierM above the ground there, and past it. `profile(d)` = the height (m)
 * of what is `d` metres out over the road, or null off the mesh. Without a barrier in searchM, openGroundM.
 */
export const behindBarrierM = (profile, cfg = MARSHALS) => {
  const { stepM, searchM, heightM, clearM, openGroundM } = cfg.barrier;
  let ground = 0;
  for (let d = stepM; d <= searchM; d += stepM) {
    const h = profile(d);
    if (h === null || !Number.isFinite(h)) continue;
    if (h - ground < heightM) {
      ground = h;
      continue;
    }
    // Past it: where the ground is down again, or right behind its face when something tall goes on (a stand).
    for (let far = d + stepM; far <= d + cfg.barrier.depthM; far += stepM) {
      const y = profile(far);
      if (y !== null && Number.isFinite(y) && y - ground < heightM) return far + clearM;
    }
    return null;
  }
  return openGroundM;
};

/**
 * Where the figures of a post stand (pure): [{ role: "flag" | "push" | "extinguisher", x, z, face }] in the world
 * (`face` = the angle in the xz plane they look along). `place` = { x, z, heading } of the post's lap point on the
 * centreline, `edge` the road's edge on the post's side (m from the centreline, signed), `car` the stopped car
 * ({ x, z, yaw, fire }) or null, `safeM` the metres from the edge to behind the barrier (behindBarrierM): where a blue
 * flag is shown and where everybody is once `post.leave` is 1.
 */
export const postLayout = (post, place, edge, car, cfg = MARSHALS, safeM = cfg.barrier.openGroundM) => {
  const side = post.side < 0 ? -1 : 1;
  const nx = -Math.sin(place.heading);
  const nz = Math.cos(place.heading);
  const out = [];
  const leave = post.leave || 0;
  const out0 = post.flag === "blue" ? safeM : cfg.postBehindEdgeM + (Math.max(safeM, cfg.postBehindEdgeM) - cfg.postBehindEdgeM) * leave;
  const lat = edge + side * out0;
  const towardTrack = Math.atan2(-nz * side, -nx * side);
  for (let k = 0; k < cfg.perPost; k += 1) {
    const along = (k - (cfg.perPost - 1) / 2) * 1.4;
    out.push({ role: "flag", x: place.x + nx * lat + Math.cos(place.heading) * along, z: place.y + nz * lat + Math.sin(place.heading) * along, face: towardTrack });
  }
  // The car is left behind when they walk off: nobody pushes it with the green about to come.
  if (car && leave === 0) {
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
 *            heightAt(share, x, z) → m over the road | null, windows [{ from, to }] (the neutralisations),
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

  // Behind the barrier at each place, read once on the circuit's mesh (again when the mesh arrives).
  const safe = new Map();
  let safeOf = null;
  const safeAt = (circuit, heightAt, share, side, edge, place) => {
    if (safeOf !== heightAt) {
      safe.clear();
      safeOf = heightAt;
    }
    if (!heightAt) return MARSHALS.barrier.openGroundM;
    const key = `${Math.round(share * circuit.length)}|${side}`;
    if (!safe.has(key)) {
      const nx = -Math.sin(place.heading) * side;
      const nz = Math.cos(place.heading) * side;
      const x0 = place.x - Math.sin(place.heading) * edge;
      const z0 = place.y + Math.cos(place.heading) * edge;
      safe.set(key, behindBarrierM((d) => heightAt(share, x0 + nx * d, z0 + nz * d)));
    }
    return safe.get(key);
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

  const update = ({ tau, events = [], circuit = null, poseAt = null, roomAt = null, groundAt = null, carAt = null, camera = null, blue = [], windows = [], heightAt = null } = {}) => {
    if (!Number.isFinite(tau) || !circuit || !poseAt) {
      pool.forEach((m) => {
        m.root.visible = false;
      });
      return;
    }
    // The incidents' posts first: with the figures pool full, a yellow is never lost to a blue.
    const posts = [...postsAt(events, tau, windows).values(), ...bluePostsAt(blue, circuit.length)];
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
      const safeM = safeAt(circuit, heightAt, share, side, edge, place);
      // No room behind it (a stand or a building against the barrier): no blue flag from there.
      if (safeM === null && post.flag === "blue") return;
      const layout = postLayout(post, place, edge, stoppedCar, MARSHALS, safeM ?? MARSHALS.postBehindEdgeM);
      if (safeM === null && post.leave >= 1) return;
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
