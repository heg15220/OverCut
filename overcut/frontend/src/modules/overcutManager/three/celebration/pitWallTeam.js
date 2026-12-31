/**
 * The pit wall at the chequered flag (RF-3D-04, RF-HIS-00, RNF-02, RNF-05, RNF-07; data/balance/celebration.json wall): the
 * teams of the first three climbed on the fence and folded over it as their car goes by below, photographers at the line and
 * the marshal who leans out with the chequered flag. Where the circuit's mesh has no wall within maxWallM nobody is drawn:
 * nobody ever stands on the track or beside an open road.
 */
import * as THREE from "three";
import { CELEBRATION } from "../../engine/celebration";
import LOOK from "../../data/balance/view-look.json";
import { steady } from "../crewLook";
import { createPerson, loadPeople } from "./person";
import { lookTo, poleAt, wallPlan } from "./wallMoves";

const CFG = CELEBRATION.wall;
const { barrier: BARRIER } = LOOK.fx.marshals;
const { flag: FLAG } = CFG;

/**
 * The pit wall beside the road's edge (pure): `profile(d)` = the height over the road `d` metres out. Returns { atM (its
 * middle), topM (its top over the road, the fence included) }, or null without one in reach or with a building there.
 */
export const pitWallOf = (profile, cfg = CFG, barrier = BARRIER) => {
  const step = barrier.stepM / 2;
  let ground = 0;
  for (let d = step; d <= cfg.maxWallM; d += step) {
    const h = profile(d);
    if (!Number.isFinite(h) || h === null) continue;
    if (h - ground < barrier.heightM) {
      ground = h;
      continue;
    }
    let top = h;
    for (let far = d + step; far <= d + 2.5; far += step) {
      const y = profile(far);
      if (!Number.isFinite(y) || y === null) continue;
      if (y - ground < barrier.heightM) return top <= cfg.maxTopM ? { atM: (d + far - step) / 2, topM: top } : null;
      top = Math.max(top, y);
    }
    return null;
  }
  return null;
};

/** The chequered flag: a pole and a cloth that follows it with a lag, whipped at each end of the swing. */
export const createChequeredFlag = () => {
  const object = new THREE.Group();
  object.name = "chequered-flag";
  const [w, h] = FLAG.sizeM;
  const [nu, nv] = [16, 8];
  const cloth = new THREE.PlaneGeometry(w, h, nu, nv);
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 192;
  const g = canvas.getContext("2d");
  if (g) {
    const [cx, cy] = FLAG.checks;
    for (let y = 0; y < cy; y += 1) for (let x = 0; x < cx; x += 1) {
      g.fillStyle = (x + y) % 2 ? "#f4f3ee" : "#111214";
      g.fillRect((x * 256) / cx, (y * 192) / cy, 256 / cx + 1, 192 / cy + 1);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide });
  const sheet = new THREE.Mesh(cloth, material);
  sheet.frustumCulled = false;
  const wood = new THREE.MeshStandardMaterial({ color: "#d8d2c2", roughness: 0.6 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, FLAG.poleM, 8), wood);
  object.add(sheet, pole);
  const up = new THREE.Vector3(0, 1, 0);
  const out = new THREE.Vector3();
  const across = new THREE.Vector3();
  const place = cloth.attributes.position;
  return {
    object,
    /** Pose it at `t` with the hand at `at` (the person's own frame). */
    update(t, at) {
      const { dir } = poleAt(t);
      pole.quaternion.setFromUnitVectors(up, dir);
      pole.position.fromArray(at).addScaledVector(dir, FLAG.poleM / 2 - 0.16);
      for (let u = 0; u <= nu; u += 1) {
        const share = u / nu;
        // Each strip of the cloth is where the pole was a moment ago.
        const then = poleAt(t - FLAG.lagSec * (0.35 + share) * share * 1.6);
        across.set(-then.dir.y, then.dir.x, 0).multiplyScalar(Math.tanh(then.speed * 2.4));
        across.z += 0.55;
        across.y -= 0.22 * share;
        across.normalize();
        const flutter = Math.sin(t * 13 - share * 7) * 0.075 * share;
        for (let v = 0; v <= nv; v += 1) {
          const along = FLAG.poleM - 0.18 - (v / nv) * h;
          out.fromArray(at).addScaledVector(share ? then.dir : dir, along).addScaledVector(across, share * w * 0.96);
          out.z += flutter;
          out.y += Math.sin(t * 9 - share * 5 + v * 0.5) * 0.03 * share;
          place.setXYZ(v * (nu + 1) + u, out.x, out.y, out.z);
        }
      }
      place.needsUpdate = true;
      cloth.computeVertexNormals();
    },
    dispose() {
      [cloth, material, map, pole.geometry, wood].forEach((item) => item.dispose());
    },
  };
};

/** A camera with its long lens, or a phone, in the hands of `kind`. */
const createCamera = (kind, materials) => {
  const object = new THREE.Group();
  if (kind === "photo") {
    const box = new THREE.Mesh(materials.box, materials.black);
    const lens = new THREE.Mesh(materials.lens, materials.pale);
    lens.rotation.x = Math.PI / 2;
    lens.position.z = -0.24;
    object.add(box, lens);
  } else object.add(new THREE.Mesh(materials.phone, materials.black));
  return object;
};

export const createPitWallTeams = ({ quality = "medium", renderer = null, year }) => {
  const group = new THREE.Group();
  group.name = "pit-wall-teams";
  group.userData.owner = "pit-wall-teams";
  const level = (table) => table[quality] ?? table.medium;
  const perTeam = level(CFG.perTeam);
  const capEra = year >= CFG.capFrom;
  const stats = { people: 0, wall: null, marshal: false };
  let people = null;
  let asked = false;
  let teams = null;
  let builtOn = null;
  let crowd = [];
  const steel = new THREE.MeshStandardMaterial({ color: "#6f757c", roughness: 0.6, metalness: 0.5 });
  const stepBox = new THREE.BoxGeometry(1, 1, 1);
  const materials = {
    black: new THREE.MeshStandardMaterial({ color: "#17181a", roughness: 0.5 }), pale: new THREE.MeshStandardMaterial({ color: "#d9d8d2", roughness: 0.5 }),
    box: new THREE.BoxGeometry(0.15, 0.11, 0.09), lens: new THREE.CylinderGeometry(0.055, 0.045, 0.36, 12), phone: new THREE.BoxGeometry(0.155, 0.076, 0.009),
  };
  const clear = () => {
    crowd.forEach(({ person, flag }) => {
      person.dispose();
      flag?.dispose();
    });
    crowd = [];
    group.clear();
  };
  /** One person at `along` metres past the line; `rise` metres more than the rail at the hips. Null without a wall there. */
  const stand = ({ circuit, line, poseAt, edgeAt, heightAt, floorAt }, along, key, { entry = null, role, order = 0, rise = 0 }) => {
    const side = circuit.pit?.side || 1;
    const share = (((line + along / circuit.length) % 1) + 1) % 1;
    const at = poseAt(share);
    const nx = -Math.sin(at.heading) * side;
    const nz = Math.cos(at.heading) * side;
    const edge = edgeAt(share, side);
    const wall = pitWallOf((d) => heightAt(share, at.x + nx * (edge + d), at.y + nz * (edge + d)));
    stats.wall = wall || stats.wall;
    if (!wall) return false;
    const out = edge + wall.atM + CFG.railAheadM;
    const x = at.x + nx * out;
    const z = at.y + nz * out;
    const road = floorAt.road(share);
    const floor = floorAt(share, at.x + nx * (out + 0.9), at.y + nz * (out + 0.9));
    // On the fence's foot or a step, high enough for the top of the wall to be at the hips.
    const feet = Math.max(floor, road + wall.topM - CFG.railY + rise);
    const person = createPerson({ key, entry, people, year, near: quality === "high", cap: capEra });
    person.root.position.set(x, feet, z);
    // Their front is -Z: turned to the track.
    person.root.rotation.y = Math.atan2(nx, nz);
    const climb = feet - floor;
    if (climb > 0.12) {
      const step = new THREE.Mesh(stepBox, steel);
      step.scale.set(CFG.spacingM * (role === "flag" ? 2.2 : 1.04), 0.06, 0.45);
      step.position.set(0, -0.03, 0.06);
      person.root.add(step);
      if (order % 4 === 0) [-1, 1].forEach((end) => {
        const leg = new THREE.Mesh(stepBox, steel);
        leg.scale.set(0.05, climb, 0.05);
        leg.position.set(0, -climb / 2, 0.06 + end * 0.19);
        person.root.add(leg);
      });
    }
    group.add(person.root);
    const flag = role === "flag" ? createChequeredFlag() : null;
    if (flag) person.root.add(flag.object);
    crowd.push({ person, role, order, along, share, carId: entry?.id ?? null, flag, camera: null, late: steady(`${key}|late`) * 0.5 });
    return true;
  };
  const build = (place, cars) => {
    clear();
    // At the line, or at the first piece of wall beside it.
    for (let k = 0, placed = !level(CFG.marshal); !placed && k < 2 * CFG.flagReachM; k += 1) placed = stand(place, (k % 2 ? 1 : -1) * Math.ceil(k / 2), "marshal", { role: "flag", rise: CFG.flagRiseM });
    for (let k = 0; k < level(CFG.photographers); k += 1) stand(place, CFG.photoFromM - k * CFG.photoSpacingM, `photo-${k}`, { role: "photo", order: k });
    let along = CFG.teamFromM;
    cars.forEach((car, t) => {
      let last = null;
      for (let k = 0; k < (perTeam[t] || 0) && along < CFG.teamToM; along += CFG.spacingM) {
        // Shoulder to shoulder, not in a row of posts; where the wall breaks the group ends, nobody alone after the gap.
        if (last !== null && along - last > 2 * CFG.spacingM + CFG.teamGapM) break;
        if (stand(place, along + 0.12 * (steady(`${car.id}|${k}|gap`) - 0.5), `${car.id}|${k}`, { entry: car, role: "team", order: k })) {
          k += 1;
          last = along;
        }
      }
      along += CFG.teamGapM;
    });
    stats.people = crowd.length;
    stats.marshal = crowd.some((one) => one.role === "flag");
  };
  const local = new THREE.Vector3();
  let last = null;
  return {
    object: group,
    stats,
    /**
     * `cars` = the first three now, `lapsLeft` of the leader, `finished` = { [carId]: seconds past the line }, `shares` =
     * { [carId]: lap share } and `at` = { [carId]: Vector3 } of the cars on the road, `next` = the car the marshal waits for.
     */
    update({ tau, cars, lapsLeft, finished, shares = {}, at = {}, next = null, sober, camera, place, dt = 1 / 60 }) {
      const since = Math.min(...cars.map((car) => finished[car.id] ?? -1));
      const on = !sober && cars.length > 0 && lapsLeft <= CFG.arriveLaps && since < CFG.untilSec && Boolean(place?.heightAt);
      group.visible = on;
      if (!on) return;
      if (!asked) {
        asked = true;
        loadPeople(renderer).then((loaded) => {
          people = loaded;
        });
      }
      if (!people) return;
      // The three teams there when the leader comes up to the line; they stay whatever the last corner brings.
      if (!teams || builtOn !== place.heightAt) {
        teams = teams || cars.slice();
        builtOn = place.heightAt;
        build(place, teams);
      }
      const step = last === null ? dt : Math.min(0.1, Math.abs(tau - last));
      last = tau;
      const { length } = place.circuit;
      crowd.forEach((one) => {
        const { person, role, order, carId, share, late } = one;
        const near = person.root.position.distanceTo(camera.position) < CFG.drawM;
        person.root.visible = near;
        if (!near) return;
        const car = role === "team" ? carId : next;
        const gap = shares[car] === undefined ? Infinity : (share - shares[car] - Math.round(share - shares[car])) * length;
        const kind = wallPlan({ role, ahead: finished[car] === undefined && lapsLeft > 0.5 ? Infinity : gap + late * 30, order, seed: person.seed });
        let gaze = { body: 0, head: 0 };
        if (at[car] && Math.abs(gap) < CFG.drawM) {
          local.copy(at[car]);
          person.root.worldToLocal(local);
          gaze = lookTo(local.x, local.z);
          if (role === "photo") gaze = { body: Math.max(-52, Math.min(52, gaze.body + gaze.head)), head: 0 };
          if (role === "flag") gaze = { body: gaze.body * 0.4, head: gaze.head };
        }
        const move = person.update(kind, tau + late, step, gaze);
        if (one.flag) one.flag.update(tau + late, move.pole.at);
        const holds = move.camera?.kind ?? null;
        if (one.camera && one.camera.kind !== holds) {
          person.root.children[0].remove(one.camera.object);
          one.camera = null;
        }
        if (holds) {
          if (!one.camera) {
            one.camera = { kind: holds, object: createCamera(holds, materials) };
            person.root.children[0].add(one.camera.object);
          }
          one.camera.object.position.fromArray(move.camera.at);
        }
      });
    },
    dispose() {
      clear();
      [steel, stepBox, ...Object.values(materials)].forEach((item) => item.dispose());
    },
  };
};
