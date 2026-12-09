/**
 * Debris of the live view (INCIDENTS INC-5 §5; RF-3D-04, RF-SIM-09, RF-SIM-10, RF-DEV-08, RNF-02, RNF-05, RNF-07).
 *
 *  - `impact` events (§3.2: carId, kind, speedKmh, s, lat, nx, nz, severity): a burst of carbon-fibre fragments, some
 *    in the car's colour, thrown out along the impact's normal and the car's travel, spinning and bouncing on the
 *    ground until they lie still (the fragments and dust of the reference's wheel-to-wheel touch and multi-car crash);
 *    they lie there for burst.lingerSec;
 *  - `debris` events (id, s, lat, pieces, part, until): pieces lying on the track from the event until `until` (race
 *    control clears them; no `until`: they stay);
 *  - `partLost` events (carId, part, s, lat, vx, vz): the lost part itself (a copy of the car's front wing node, or of
 *    the procedural wing) falls, tumbles and stays on the track like the debris.
 *
 * Every piece's path is a closed form of its age on the race clock (ballistic flight, bounces with restitution and
 * friction, then a slide to rest), seeded by the event (three/rain/seeded): the same race clock draws the same pieces
 * at any frame rate, in a replay and after a seek (the events are read again from the list, RNF-05). One InstancedMesh
 * of shards with a fixed pool per quality (view-look.json fx.debris.maxPieces, RNF-02); lost parts are clones that
 * share their geometry and materials with the car.
 */

import * as THREE from "three";
import LOOK from "../../data/balance/view-look.json";
import { hash01, mix32, seedFor } from "../rain/seeded";

export const DEBRIS = LOOK.fx.debris;

const levelOf = (quality, table) => table[quality] ?? table.medium;

/** The race-clock time of an event (`t` from the engine, else the tick's `at`). */
export const eventTimeOf = (event) => (Number.isFinite(event?.t) ? event.t : Number.isFinite(event?.at) ? event.at : null);

/** A lap position of an event: `s` as a lap share (≤ 1) or metres along the lap (> 1). */
export const shareOf = (s, length) => (Number.isFinite(s) ? (Math.abs(s) <= 1.0001 ? s : s / Math.max(1, length)) : null);

/**
 * Where a piece is `age` s after it left (pure): `p` = { vx, vy, vz (m/s), y0 (m above the ground), restitution,
 * friction (share of the horizontal speed kept per bounce), gravity, slideDecel (m/s² once it rolls on the ground),
 * maxBounces }. Returns { x, y, z } relative to the start on the ground's level and `resting`, `restAt`.
 */
export const pieceAt = (p, age, out = {}) => {
  let t = Math.max(0, age);
  let x = 0;
  let z = 0;
  let y = Math.max(0, p.y0);
  let ux = p.vx;
  let uz = p.vz;
  let uy = p.vy;
  const g = Math.max(1e-3, p.gravity);
  let elapsed = 0;
  for (let b = 0; b <= p.maxBounces; b += 1) {
    const hit = (uy + Math.sqrt(uy * uy + 2 * g * y)) / g;
    if (t < hit) {
      out.x = x + ux * t;
      out.z = z + uz * t;
      out.y = y + uy * t - 0.5 * g * t * t;
      out.resting = false;
      out.restAt = null;
      return out;
    }
    x += ux * hit;
    z += uz * hit;
    t -= hit;
    elapsed += hit;
    const vyHit = uy - g * hit;
    y = 0;
    uy = -vyHit * p.restitution;
    ux *= p.friction;
    uz *= p.friction;
    if (uy < 0.4) break;
  }
  // On the ground: a slide that decelerates to rest.
  const speed = Math.hypot(ux, uz);
  const stopT = speed / Math.max(1e-3, p.slideDecel);
  const s = Math.min(t, stopT);
  const travelled = speed * s - 0.5 * p.slideDecel * s * s;
  if (speed > 1e-6) {
    x += (ux / speed) * travelled;
    z += (uz / speed) * travelled;
  }
  out.x = x;
  out.z = z;
  out.y = 0;
  out.resting = t >= stopT;
  out.restAt = elapsed + stopT;
  return out;
};

/** The number of fragments of an impact of `severity` (0..1) at `quality`'s share. */
export const fragmentsOf = (severity, scale = 1, cfg = DEBRIS.burst) => Math.round((cfg.piecesMin + (cfg.piecesMax - cfg.piecesMin) * Math.max(0, Math.min(1, severity ?? 0.5))) * scale);

/** A small irregular shard of carbon (shared, built once). */
let shardGeometry = null;
const shard = () => {
  if (shardGeometry) return shardGeometry;
  const outline = [
    [0.5, 0.05],
    [0.18, 0.42],
    [-0.36, 0.3],
    [-0.5, -0.12],
    [-0.08, -0.45],
    [0.38, -0.3],
  ];
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false });
  geometry.translate(0, 0, -0.04);
  geometry.rotateX(-Math.PI / 2); // lying flat: thickness along y
  geometry.computeVertexNormals();
  shardGeometry = geometry;
  return geometry;
};

/**
 * The debris system: `{object, update(input), reset(), dispose(), stats}`.
 *   update({ tau, seed, events, circuit, groundAt(share, lateral) → y, carAt(carId) → { x, y, z, yaw, colour } | null,
 *            partOf(carId, part) → Object3D clone or null, onImpact(event, at) })
 * `onImpact` is called once per impact when it first happens on the live clock (the view's sparks and dust).
 */
export const createDebrisSystem = ({ quality = "medium" } = {}) => {
  const capacity = Math.max(1, levelOf(quality, DEBRIS.maxPieces));
  const scale = levelOf(quality, DEBRIS.scale);
  const group = new THREE.Group();
  group.name = "fx-debris";
  group.userData.owner = "fx";
  const material = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: DEBRIS.material.roughness, metalness: DEBRIS.material.metalness });
  const mesh = new THREE.InstancedMesh(shard(), material, capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  const carbon = new THREE.Color(DEBRIS.material.carbon);
  mesh.setColorAt(0, carbon);
  group.add(mesh);
  const parts = new THREE.Group();
  parts.name = "fx-debris-parts";
  group.add(parts);

  // Pieces: plain objects per source event (bounded by capacity when drawn).
  let sources = new Map(); // event key → { kind, t0, until, origin, pieces: [...], part?: Object3D }
  let lastTau = null;
  const stats = { pieces: 0, parts: 0, impacts: 0 };
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const s3 = new THREE.Vector3();
  const tmpColor = new THREE.Color();
  const at = {};

  const clearParts = () => {
    sources.forEach((source) => {
      if (source.part) parts.remove(source.part);
    });
  };
  const reset = () => {
    clearParts();
    sources = new Map();
    lastTau = null;
  };

  // By the event's own fields, never its place in the list: the list grows (and the view's merges shift it), and a
  // source re-keyed would be thrown away and rebuilt somewhere else.
  const keyOf = (event) => `${event.type}|${event.id ?? ""}|${event.carId ?? ""}|${eventTimeOf(event)}|${event.part ?? ""}|${event.other ?? ""}|${event.s ?? ""}`;

  /** The world origin of an event: its s / lat on the circuit, else the car where it is drawn. */
  const originOf = (event, ctx) => {
    const share = ctx.circuit ? shareOf(event.s, ctx.circuit.length) : null;
    if (share !== null && ctx.poseAt) {
      const pose = ctx.poseAt(share);
      const lat = Number.isFinite(event.lat) ? event.lat : 0;
      const x = pose.x - Math.sin(pose.heading) * lat;
      const z = pose.y + Math.cos(pose.heading) * lat;
      const y = ctx.groundAt ? ctx.groundAt(share, lat, x, z) : 0;
      return { x, y: Number.isFinite(y) ? y : 0, z, heading: pose.heading };
    }
    const car = event.carId !== undefined && ctx.carAt ? ctx.carAt(event.carId) : null;
    return car ? { x: car.x, y: car.y, z: car.z, heading: car.yaw } : null;
  };

  const burstPieces = (event, origin, ctx) => {
    const cfg = DEBRIS.burst;
    const n = fragmentsOf(event.severity, scale, cfg);
    const seed = seedFor("debris", ctx.seed ?? 0, event.carId ?? "", eventTimeOf(event));
    const speed = (Number.isFinite(event.speedKmh) ? event.speedKmh : cfg.defaultKmh) / 3.6;
    const fx = Math.cos(origin.heading);
    const fz = Math.sin(origin.heading);
    const nx = Number.isFinite(event.nx) ? event.nx : 0;
    const nz = Number.isFinite(event.nz) ? event.nz : 0;
    const colour = ctx.carAt && event.carId !== undefined ? ctx.carAt(event.carId)?.colour : null;
    const pieces = [];
    for (let i = 0; i < n; i += 1) {
      const h = mix32(seed, i);
      const a = hash01(h, 1) * Math.PI * 2;
      const kick = cfg.speedMps[0] + (cfg.speedMps[1] - cfg.speedMps[0]) * hash01(h, 2);
      const along = speed * cfg.carry * (0.4 + 0.6 * hash01(h, 3));
      pieces.push({
        vx: fx * along + nx * kick * 0.8 + Math.cos(a) * kick * 0.5,
        vz: fz * along + nz * kick * 0.8 + Math.sin(a) * kick * 0.5,
        vy: cfg.upMps[0] + (cfg.upMps[1] - cfg.upMps[0]) * hash01(h, 4),
        y0: 0.25 + 0.3 * hash01(h, 5),
        size: cfg.sizeM[0] + (cfg.sizeM[1] - cfg.sizeM[0]) * hash01(h, 6) ** 2,
        spin: [(hash01(h, 7) - 0.5) * 2 * cfg.spinRadS, (hash01(h, 8) - 0.5) * 2 * cfg.spinRadS, (hash01(h, 9) - 0.5) * 2 * cfg.spinRadS],
        yaw: hash01(h, 10) * Math.PI * 2,
        team: colour && hash01(h, 11) < cfg.teamShare ? colour : null,
      });
    }
    return pieces;
  };

  const lyingPieces = (event, ctx) => {
    const cfg = DEBRIS.lying;
    const n = Math.max(1, Math.round((Number.isFinite(event.pieces) ? event.pieces : cfg.defaultPieces) * scale));
    const seed = seedFor("debris-lying", ctx.seed ?? 0, event.id ?? "", eventTimeOf(event));
    const pieces = [];
    for (let i = 0; i < n; i += 1) {
      const h = mix32(seed, i);
      pieces.push({
        dx: (hash01(h, 1) - 0.5) * 2 * cfg.scatterM[0],
        dz: (hash01(h, 2) - 0.5) * 2 * cfg.scatterM[1],
        size: cfg.sizeM[0] + (cfg.sizeM[1] - cfg.sizeM[0]) * hash01(h, 3) ** 2,
        yaw: hash01(h, 4) * Math.PI * 2,
        team: null,
      });
    }
    return pieces;
  };

  /** Read the event list: sources for the events up to `tau` still on the track (new ones fire onImpact). */
  const ingest = (events, tau, from, ctx) => {
    const seen = new Set();
    events.forEach((event) => {
      if (!event || (event.type !== "impact" && event.type !== "debris" && event.type !== "partLost")) return;
      const t0 = eventTimeOf(event);
      if (t0 === null || t0 > tau) return;
      const key = keyOf(event);
      seen.add(key);
      if (sources.has(key)) return;
      const linger = event.type === "impact" ? DEBRIS.burst.lingerSec : event.type === "partLost" ? DEBRIS.part.lingerSec : Infinity;
      const until = event.type === "debris" && Number.isFinite(event.until) ? event.until : t0 + linger;
      if (until <= tau) return;
      const origin = originOf(event, ctx);
      if (!origin) return;
      const source = { kind: event.type, t0, until, origin, pieces: [] };
      if (event.type === "impact") {
        source.pieces = burstPieces(event, origin, ctx);
        stats.impacts += 1;
        // Sparks and dust only for an impact the live clock reaches now (not one read again after a seek).
        if (ctx.onImpact && from !== null && t0 > from) ctx.onImpact(event, origin);
      } else if (event.type === "debris") {
        source.pieces = lyingPieces(event, ctx);
      } else if (event.type === "partLost" && ctx.partOf) {
        const part = ctx.partOf(event.carId, event.part);
        if (part) {
          part.userData.owner = "fx";
          parts.add(part);
          source.part = part;
          const h = seedFor("part", ctx.seed ?? 0, event.carId ?? "", t0);
          source.flight = {
            vx: (Number.isFinite(event.vx) ? event.vx : 0) * DEBRIS.part.carry,
            vz: (Number.isFinite(event.vz) ? event.vz : 0) * DEBRIS.part.carry,
            vy: DEBRIS.part.upMps,
            y0: part.position.y - origin.y,
            spin: [(hash01(h, 1) - 0.5) * DEBRIS.part.spinRadS, (hash01(h, 2) - 0.5) * DEBRIS.part.spinRadS, (hash01(h, 3) - 0.5) * DEBRIS.part.spinRadS],
            start: { x: part.position.x, z: part.position.z, q: part.quaternion.clone() },
          };
        }
      }
      sources.set(key, source);
    });
    // An event no longer in the list (a new race, a seek before it): gone.
    sources.forEach((source, key) => {
      if (!seen.has(key) || tau >= source.until) {
        if (source.part) parts.remove(source.part);
        sources.delete(key);
      }
    });
  };

  const physics = () => ({
    restitution: DEBRIS.burst.restitution,
    friction: DEBRIS.burst.friction,
    gravity: DEBRIS.burst.gravityMps2,
    slideDecel: DEBRIS.burst.slideDecelMps2,
    maxBounces: DEBRIS.burst.maxBounces,
  });
  const PHYS = physics();

  const update = ({ tau, seed = 0, events = [], circuit = null, poseAt = null, groundAt = null, carAt = null, partOf = null, onImpact = null } = {}) => {
    if (!Number.isFinite(tau)) return;
    if (lastTau !== null && tau < lastTau) reset();
    const from = lastTau;
    lastTau = tau;
    ingest(events, tau, from, { seed, circuit, poseAt, groundAt, carAt, partOf, onImpact });
    let n = 0;
    let colourDirty = false;
    sources.forEach((source) => {
      const age = tau - source.t0;
      const fade = source.kind === "debris" ? 1 : Math.min(1, Math.max(0, (source.until - tau) / DEBRIS.burst.fadeSec));
      if (source.part && source.flight) {
        const f = source.flight;
        pieceAt({ ...PHYS, vx: f.vx, vy: f.vy, vz: f.vz, y0: f.y0 }, age, at);
        source.part.position.set(f.start.x + at.x, source.origin.y + at.y + DEBRIS.part.restLiftM, f.start.z + at.z);
        const tSpin = at.resting ? at.restAt : age;
        e.set(f.spin[0] * tSpin, f.spin[1] * tSpin, f.spin[2] * tSpin);
        q.setFromEuler(e);
        source.part.quaternion.copy(f.start.q).premultiply(q);
        if (at.resting) {
          // Lying on the track: flat, keeping its heading.
          e.setFromQuaternion(source.part.quaternion, "YXZ");
          source.part.quaternion.setFromEuler(e.set(0, e.y, 0, "YXZ"));
        }
        source.part.visible = true;
      }
      for (let i = 0; i < source.pieces.length && n < capacity; i += 1) {
        const piece = source.pieces[i];
        let x;
        let y;
        let z;
        if (source.kind === "impact") {
          pieceAt({ ...PHYS, vx: piece.vx, vy: piece.vy, vz: piece.vz, y0: piece.y0 }, age, at);
          x = source.origin.x + at.x;
          y = source.origin.y + at.y + piece.size * 0.04;
          z = source.origin.z + at.z;
          if (at.resting) e.set(0, piece.yaw, 0);
          else e.set(piece.spin[0] * age, piece.yaw + piece.spin[1] * age, piece.spin[2] * age);
        } else {
          const c = Math.cos(source.origin.heading);
          const s = Math.sin(source.origin.heading);
          x = source.origin.x + c * piece.dz - s * piece.dx;
          z = source.origin.z + s * piece.dz + c * piece.dx;
          y = source.origin.y + piece.size * 0.04;
          e.set(0, piece.yaw, 0);
        }
        q.setFromEuler(e);
        const size = piece.size * fade;
        s3.set(size, size, size);
        v.set(x, y, z);
        m.compose(v, q, s3);
        mesh.setMatrixAt(n, m);
        tmpColor.set(piece.team || DEBRIS.material.carbon);
        mesh.setColorAt(n, tmpColor);
        colourDirty = true;
        n += 1;
      }
    });
    mesh.count = n;
    mesh.visible = n > 0;
    if (n > 0) mesh.instanceMatrix.needsUpdate = true;
    if (colourDirty && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    stats.pieces = n;
    stats.parts = parts.children.length;
  };

  const dispose = () => {
    clearParts();
    mesh.dispose();
    material.dispose();
  };

  return { object: group, update, reset, dispose, stats, capacity };
};
