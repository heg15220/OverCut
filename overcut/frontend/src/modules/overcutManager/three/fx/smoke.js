/**
 * Smoke, steam, flame and dust of the live view (INCIDENTS INC-5 §5; RF-3D-04, RF-SIM-09, RF-SIM-14, RNF-02, RNF-05,
 * RNF-07).
 *
 * What the engine says a car is doing (the §3 contract: `motion`, `surface`, `smoke {kind, rate}`, and the lock-up the
 * engine pays: pose.incident = "lockup") becomes billboard puffs with a procedural noise texture that grow, lighten
 * and drift with the wind, lit by the scene's light (darker at night): tyre smoke from the sliding or locked wheels
 * (the spin of the reference: white puffs from the rear tyres for ~2 s), dense white steam that thins fast (a cooling
 * failure), bluish oil smoke denser and longer, a short additive flame with black smoke (fire), brown dust and pebbles
 * off the grass and gravel, a thin haze from glowing brakes. The view never invents one: no smoke without the engine's
 * state, except the dust a car raises where the engine puts it on grass or gravel.
 *
 * Deterministic (RNF-05, as three/fx/sparks.js): emission happens at ticks of the race clock (`tickSec`), each puff
 * from a seeded hash of the race seed, the car, the emitter and the tick (three/rain/seeded), placed between the
 * car's drawn positions at the previous and this frame by the tick's share of the frame; a puff's whole life is a
 * closed form of its age on the race clock (drag towards the wind, rise, growth, gravity for pebbles), so the same
 * race clock draws the same smoke at any frame rate; a seek back starts afresh. Fixed pools sized per quality
 * (view-look.json fx.smoke.maxPuffs, RNF-02), two instanced quads (normal and additive), nothing allocated per frame.
 *
 * Everything tunable is in data/balance/view-look.json fx.smoke (RNF-07), with its schema.
 */

import * as THREE from "three";
import LOOK from "../../data/balance/view-look.json";
import { hash01, hash01x2, mix32, seedFor } from "../rain/seeded";

export const SMOKE = LOOK.fx.smoke;

/** The engine's smoke kinds (INCIDENTS §3.1 `smoke.kind`). */
export const SMOKE_KIND = { NONE: 0, TYRE: 1, STEAM: 2, OIL: 3, FIRE: 4, DUST: 5, BRAKES: 6 };
/** The engine's motion states (§3.1 `motion`). */
export const MOTION = { NORMAL: 0, SLIDE: 1, OFF: 2, STOPPED: 3, CRASHED: 4, LIMP: 5, PARKED: 6 };
/** The engine's surfaces (§3.1 `surface`). */
export const SURFACE = { TRACK: 0, KERB: 1, GRASS: 2, GRAVEL: 3, RUNOFF: 4 };

/** The puff kinds the view draws (view-look.json fx.smoke.kinds), in a fixed order: the index goes in the pool. */
export const PUFF_KINDS = ["tyre", "steam", "oil", "fireSmoke", "flame", "dust", "brakes", "pebble"];
const KIND_INDEX = Object.fromEntries(PUFF_KINDS.map((name, index) => [name, index]));

const levelOf = (quality, table) => table[quality] ?? table.medium;

/**
 * The emitters of a car this frame from its pose (pure): [{ kind (PUFF_KINDS name), rate (0..100), at }] with `at`
 * one of "rear" (rear wheels), "front" (front wheels), "wheels" (all four), "engine" (engine cover), "exhaust".
 *   - pose.smoke {kind, rate}: the engine's own: tyre (from the rear wheels in a slide or spin, from the front ones in
 *     a lock-up), steam / oil from the engine cover, fire = flame at the exhaust + black smoke from the cover, dust
 *     from the wheels, brakes from all four;
 *   - the engine's lock-up (pose.incident "lockup" / lon "LOCKUP") without smoke: tyre smoke from the front wheels at
 *     wheels.lockupRate;
 *   - a slide or spin (motion SLIDE) on the track or a kerb without smoke: tyre smoke from the rear at slideRate;
 *   - moving on grass or gravel (surface 2/3) above dustMinKmh: dust (and pebbles on gravel) at dustRate.
 */
export const emittersOf = (pose, speedMps = 0, cfg = SMOKE) => {
  const out = [];
  if (!pose) return out;
  const w = cfg.wheels;
  const smoke = pose.smoke && pose.smoke.kind ? pose.smoke : null;
  const rate = smoke ? (Number.isFinite(smoke.rate) ? smoke.rate : w.defaultRate) : 0;
  const lockup = pose.incident === "lockup" || pose.lon === "LOCKUP";
  const motion = Number.isFinite(pose.motion) ? pose.motion : MOTION.NORMAL;
  if (smoke) {
    switch (smoke.kind) {
      case SMOKE_KIND.TYRE:
        out.push({ kind: "tyre", rate, at: lockup && motion !== MOTION.SLIDE ? "front" : "rear" });
        break;
      case SMOKE_KIND.STEAM:
        out.push({ kind: "steam", rate, at: "engine" });
        break;
      case SMOKE_KIND.OIL:
        out.push({ kind: "oil", rate, at: "engine" });
        break;
      case SMOKE_KIND.FIRE:
        out.push({ kind: "flame", rate, at: "exhaust" });
        out.push({ kind: "fireSmoke", rate, at: "engine" });
        break;
      case SMOKE_KIND.DUST:
        out.push({ kind: "dust", rate, at: "wheels" });
        break;
      case SMOKE_KIND.BRAKES:
        out.push({ kind: "brakes", rate, at: "wheels" });
        break;
      default:
        break;
    }
  }
  const hasTyre = out.some((e) => e.kind === "tyre");
  if (!hasTyre && lockup) out.push({ kind: "tyre", rate: w.lockupRate, at: "front" });
  else if (!hasTyre && motion === MOTION.SLIDE && (pose.surface === undefined || pose.surface === null || pose.surface <= SURFACE.KERB || pose.surface === SURFACE.RUNOFF)) {
    out.push({ kind: "tyre", rate: w.slideRate, at: "rear" });
  }
  const offRoad = pose.surface === SURFACE.GRASS || pose.surface === SURFACE.GRAVEL;
  if (offRoad && speedMps * 3.6 >= w.dustMinKmh && !out.some((e) => e.kind === "dust")) {
    const share = Math.min(1, (speedMps * 3.6) / w.dustFullKmh);
    out.push({ kind: "dust", rate: w.dustRate * share, at: "wheels" });
    if (pose.surface === SURFACE.GRAVEL) out.push({ kind: "pebble", rate: w.pebbleRate * share, at: "wheels" });
  }
  return out;
};

/**
 * Where an emitter is on the car (car frame: +x forward from the middle of the wheelbase, +z right, metres):
 * [[x, y, z], ...]. `geom` = { front, rear, frontHalf, rearHalf } (axles and half tracks).
 */
export const emitterPoints = (at, geom, cfg = SMOKE) => {
  const f = geom.front;
  const r = geom.rear;
  const fh = geom.frontHalf;
  const rh = geom.rearHalf;
  switch (at) {
    case "front":
      return [[f, 0.12, -fh], [f, 0.12, fh]];
    case "rear":
      return [[r, 0.12, -rh], [r, 0.12, rh]];
    case "wheels":
      return [[f, 0.1, -fh], [f, 0.1, fh], [r, 0.1, -rh], [r, 0.1, rh]];
    case "engine":
      return [[r + cfg.engine.coverM[0], cfg.engine.coverM[1], cfg.engine.coverM[2]]];
    case "exhaust":
      return [[r + cfg.engine.exhaustM[0], cfg.engine.exhaustM[1], cfg.engine.exhaustM[2]]];
    default:
      return [];
  }
};

/**
 * How many puffs an emitter of `perSec` puffs per second at `rate` (0..100) and `scale` (quality) leaves at tick
 * `k` of `tickSec`: the expected count with a seeded rounding (never Math.random).
 */
export const puffsAtTick = (seed, k, perSec, rate, scale, tickSec) => {
  const expected = Math.max(0, perSec * (rate / 100) * scale * tickSec);
  const whole = Math.floor(expected);
  return whole + (hash01(seed, k) < expected - whole ? 1 : 0);
};

/**
 * A puff's state at `age` seconds (pure, closed form): position offset from where it was born (drag `drag` /s from
 * its initial velocity towards the wind, `rise` up, gravity for pebbles, never below `floorDy`), size and alpha.
 * `p` = { vx, vy, vz, size0, size1, life, alpha, fadeIn, rise, gravity }; `wind` = { x, z } m/s.
 */
export const puffAt = (p, age, wind, drag, out = {}) => {
  const d = Math.max(1e-3, drag);
  const e = Math.exp(-d * age);
  const carried = (1 - e) / d; // ∫ e^{-d t}
  const drift = age - carried; // the wind's share: the puff takes on the wind's velocity
  out.dx = p.vx * carried + wind.x * drift;
  out.dz = p.vz * carried + wind.z * drift;
  out.dy = p.vy * carried + p.rise * age - 0.5 * p.gravity * age * age;
  const u = Math.max(0, Math.min(1, age / p.life));
  const grow = 1 - (1 - u) * (1 - u);
  out.size = p.size0 + (p.size1 - p.size0) * grow;
  const fadeIn = p.fadeIn > 0 ? Math.min(1, age / p.fadeIn) : 1;
  out.alpha = p.alpha * fadeIn * Math.pow(1 - u, 1.5);
  out.u = u;
  return out;
};

// ------------------------------------------------------------------ texture (procedural noise, seeded)

let sharedTexture = null;

/**
 * The puff texture: `variants` (4) soft fractal-noise blobs in a 2 × 2 atlas, alpha = density with a radial falloff,
 * red = a fake self-shadow (lighter where the density thins towards the light, upper left). Seeded value noise
 * (three/rain/seeded), the same image on every machine.
 */
export const puffTexture = (cfg = SMOKE.texture) => {
  if (sharedTexture) return sharedTexture;
  const cell = cfg.size;
  const side = cell * 2;
  const data = new Uint8Array(side * side * 4);
  const seed = seedFor("smoke-texture", cfg.seed);
  const lattice = (s, x, y) => hash01(mix32(s, x * 7919 + 13), y);
  const noise = (s, x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = lattice(s, ix, iy);
    const b = lattice(s, ix + 1, iy);
    const c = lattice(s, ix, iy + 1);
    const d = lattice(s, ix + 1, iy + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const fbm = (s, x, y) => {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    for (let o = 0; o < cfg.octaves; o += 1) {
      sum += amp * noise(mix32(s, o), x * freq, y * freq);
      amp *= 0.5;
      freq *= 2;
    }
    return sum;
  };
  const density = (v, u, w) => {
    const dx = u - 0.5;
    const dy = w - 0.5;
    const r = Math.sqrt(dx * dx + dy * dy) * 2;
    const falloff = Math.max(0, 1 - r * r);
    const n = fbm(mix32(seed, v), u * cfg.scale, w * cfg.scale);
    return Math.max(0, Math.min(1, (falloff * (0.55 + n) - 0.25) * 1.6));
  };
  for (let v = 0; v < 4; v += 1) {
    const ox = (v % 2) * cell;
    const oy = Math.floor(v / 2) * cell;
    for (let j = 0; j < cell; j += 1) {
      for (let i = 0; i < cell; i += 1) {
        const u = (i + 0.5) / cell;
        const w = (j + 0.5) / cell;
        const dens = density(v, u, w);
        const lit = density(v, u - 0.06, w + 0.06);
        const shade = Math.max(0, Math.min(1, 0.6 + (dens - lit) * 2.2));
        const o = ((oy + j) * side + ox + i) * 4;
        data[o] = Math.round(shade * 255);
        data[o + 1] = data[o];
        data[o + 2] = data[o];
        data[o + 3] = Math.round(dens * 255);
      }
    }
  }
  const texture = new THREE.DataTexture(data, side, side, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  sharedTexture = texture;
  return texture;
};

// ------------------------------------------------------------------ material (billboards in view space)

const VERTEX = `
attribute vec4 iPos;
attribute vec4 iCol;
attribute vec2 iRot;
varying vec2 vUv;
varying vec4 vCol;
#include <fog_pars_vertex>
void main() {
  float c = cos(iRot.x);
  float s = sin(iRot.x);
  vec2 q = vec2(c * position.x - s * position.y, s * position.x + c * position.y) * iPos.w;
  vec4 mvPosition = modelViewMatrix * vec4(iPos.xyz, 1.0);
  mvPosition.xy += q;
  gl_Position = projectionMatrix * mvPosition;
  vUv = (uv + vec2(mod(iRot.y, 2.0), floor(iRot.y / 2.0))) * 0.5;
  vCol = iCol;
  #include <fog_vertex>
}
`;

const FRAGMENT = `
uniform sampler2D map;
uniform vec3 uLight;
uniform float uLit;
varying vec2 vUv;
varying vec4 vCol;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(map, vUv);
  float a = t.a * vCol.a;
  if (a < 0.004) discard;
  vec3 lit = uLight * (0.7 + 0.45 * t.r);
  vec3 col = vCol.rgb * mix(vec3(1.0), lit, uLit);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

const makeMaterial = (additive) =>
  new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, uLight: { value: new THREE.Color(1, 1, 1) }, uLit: { value: additive ? 0 : 1 } }]),
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    fog: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });

/** One pool of instanced quads (fixed capacity). */
const createLayer = (capacity, additive) => {
  const plane = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute("position", plane.getAttribute("position"));
  geometry.setAttribute("uv", plane.getAttribute("uv"));
  const n = Math.max(1, capacity);
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  const col = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  const rot = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
  pos.setUsage(THREE.DynamicDrawUsage);
  col.setUsage(THREE.DynamicDrawUsage);
  rot.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("iPos", pos);
  geometry.setAttribute("iCol", col);
  geometry.setAttribute("iRot", rot);
  geometry.instanceCount = 0;
  const material = makeMaterial(additive);
  material.uniforms.map.value = puffTexture();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = additive ? 4 : 3;
  mesh.visible = false;
  return { mesh, geometry, material, pos, col, rot, capacity: n };
};

/** The light the puffs take from the scene this frame: hemisphere + key + fill, clamped (fx.smoke.light). */
export const smokeLightOf = ({ hemi, key, fill } = {}, cfg = SMOKE.light, out = new THREE.Color()) => {
  out.setRGB(0, 0, 0);
  const add = (light, k) => {
    if (!light || !(light.intensity > 0)) return;
    out.r += light.color.r * light.intensity * k;
    out.g += light.color.g * light.intensity * k;
    out.b += light.color.b * light.intensity * k;
  };
  add(hemi, cfg.hemi);
  add(key, cfg.key);
  add(fill, cfg.key * 0.5);
  out.r = Math.max(cfg.min, Math.min(cfg.max, out.r));
  out.g = Math.max(cfg.min, Math.min(cfg.max, out.g));
  out.b = Math.max(cfg.min, Math.min(cfg.max, out.b));
  return out;
};

/**
 * The wind the puffs drift with (m/s, world xz): the weather's when it carries one (`windMps` and `windFromDeg`, the
 * direction it blows from), else fx.smoke.wind.speedMps from a direction seeded by the race (no weather field today).
 */
export const windOf = (weather, seed, cfg = SMOKE.wind) => {
  const speed = weather && Number.isFinite(weather.windMps) ? weather.windMps : cfg.speedMps;
  const from = weather && Number.isFinite(weather.windFromDeg) ? (weather.windFromDeg * Math.PI) / 180 : hash01(seedFor("wind", seed), 0) * Math.PI * 2;
  return { x: -Math.cos(from) * speed, z: -Math.sin(from) * speed };
};

/**
 * The smoke system: `{object, update(input), burst(input), reset(), dispose(), stats, active}`.
 *   update({ tau, seed, cars, light, wind, camera })
 *     cars: [{ key, x, y, z, yaw, speedMps, vx, vz, geom: {front, rear, frontHalf, rearHalf}, emitters (emittersOf) }]
 *   burst({ tau, seed, key, x, y, z, vx, vz, kind, count, spreadMps }) an instant cloud (an impact's dust).
 */
export const createSmokeSystem = ({ quality = "medium" } = {}) => {
  const capacity = levelOf(quality, SMOKE.maxPuffs);
  const flameCapacity = Math.max(1, Math.round(capacity * SMOKE.flameShare));
  const scale = levelOf(quality, SMOKE.emitScale);
  const group = new THREE.Group();
  group.name = "fx-smoke";
  group.userData.owner = "fx";
  const smokeLayer = createLayer(capacity, false);
  const flameLayer = createLayer(flameCapacity, true);
  group.add(smokeLayer.mesh, flameLayer.mesh);
  const kinds = PUFF_KINDS.map((name) => {
    const k = SMOKE.kinds[name];
    const c = new THREE.Color(k.colour);
    const c2 = new THREE.Color(k.colour2 || k.colour);
    return { ...k, name, r: c.r, g: c.g, b: c.b, r2: c2.r, g2: c2.g, b2: c2.b, additive: Boolean(k.additive) };
  });
  // The pool, struct of arrays (RNF-02): born, origin, velocity, kind, size, spin, variant.
  const total = capacity + flameCapacity;
  const born = new Float64Array(total).fill(-Infinity);
  const ox = new Float32Array(total);
  const oy = new Float32Array(total);
  const oz = new Float32Array(total);
  const vx = new Float32Array(total);
  const vy = new Float32Array(total);
  const vz = new Float32Array(total);
  const kindOf = new Uint8Array(total);
  const sizeK = new Float32Array(total);
  const spin0 = new Float32Array(total);
  const spinRate = new Float32Array(total);
  const variant = new Uint8Array(total);
  const floorY = new Float32Array(total);
  let nextSmoke = 0;
  let nextFlame = 0;
  let lastTau = null;
  const last = new Map(); // car key → { x, y, z, yaw }
  const order = new Uint16Array(capacity);
  const depth = new Float32Array(capacity);
  const state = {};
  const stats = { puffs: 0, drawn: 0, flames: 0 };
  const camPos = new THREE.Vector3();

  const reset = () => {
    born.fill(-Infinity);
    nextSmoke = 0;
    nextFlame = 0;
    lastTau = null;
    last.clear();
  };

  /** Put one puff in the pool (the oldest is overwritten when full). */
  const spawn = (kindIndex, t, x, y, z, ux, uy, uz, h) => {
    const k = kinds[kindIndex];
    let i;
    if (k.additive) {
      i = capacity + nextFlame;
      nextFlame = (nextFlame + 1) % flameCapacity;
    } else {
      i = nextSmoke;
      nextSmoke = (nextSmoke + 1) % capacity;
    }
    born[i] = t;
    ox[i] = x;
    oy[i] = y;
    oz[i] = z;
    vx[i] = ux;
    vy[i] = uy;
    vz[i] = uz;
    kindOf[i] = kindIndex;
    sizeK[i] = 0.75 + 0.5 * hash01(h, 1);
    spin0[i] = hash01(h, 2) * Math.PI * 2;
    spinRate[i] = (hash01(h, 3) - 0.5) * 2 * k.spinRadS;
    variant[i] = Math.floor(hash01(h, 4) * 4) & 3;
    floorY[i] = y - 0.12;
    stats.puffs += 1;
  };

  /** One puff of `kindIndex` at world (x, y, z) with the car's velocity × carry and the kind's spread. */
  const emitOne = (kindIndex, t, x, y, z, carVx, carVz, h) => {
    const k = kinds[kindIndex];
    const a = hash01(h, 5) - 0.5;
    const b = hash01(h, 6);
    const c = hash01(h, 7) - 0.5;
    spawn(kindIndex, t, x + a * k.jitterM, y + b * k.jitterM * 0.5, z + c * k.jitterM, carVx * k.carry + a * 2 * k.spreadMps, k.upMps + b * k.spreadMps * 0.5, carVz * k.carry + c * 2 * k.spreadMps, h);
  };

  const tick = SMOKE.tickSec;
  const update = ({ tau, seed = 0, cars = [], light = null, wind = { x: 0, z: 0 }, camera = null } = {}) => {
    if (!Number.isFinite(tau)) return;
    if (lastTau !== null && tau < lastTau) reset();
    const from = lastTau ?? tau;
    lastTau = tau;
    // Emission: ticks of the race clock in (from, tau], at most maxTicksPerFrame (a skip forward is not replayed).
    if (tau > from) {
      const first = Math.max(Math.floor(from / tick) + 1, Math.floor(tau / tick) - SMOKE.maxTicksPerFrame + 1);
      const lastTick = Math.floor(tau / tick);
      for (let c = 0; c < cars.length; c += 1) {
        const car = cars[c];
        const prev = last.get(car.key) || car;
        if (car.emitters && car.emitters.length) {
          const cos0 = Math.cos(prev.yaw);
          const sin0 = Math.sin(prev.yaw);
          const cos1 = Math.cos(car.yaw);
          const sin1 = Math.sin(car.yaw);
          for (let e = 0; e < car.emitters.length; e += 1) {
            const em = car.emitters[e];
            const kindIndex = KIND_INDEX[em.kind];
            if (kindIndex === undefined) continue;
            const k = kinds[kindIndex];
            const points = emitterPoints(em.at, car.geom);
            const eSeed = seedFor("smoke", seed, car.key, em.kind, em.at);
            for (let kk = first; kk <= lastTick; kk += 1) {
              const tk = kk * tick;
              const share = tau > from ? Math.max(0, Math.min(1, (tk - from) / (tau - from))) : 1;
              for (let p = 0; p < points.length; p += 1) {
                const pSeed = mix32(eSeed, p);
                const n = puffsAtTick(pSeed, kk, k.perSec, em.rate, scale, tick);
                if (!n) continue;
                const [lx, ly, lz] = points[p];
                // The point on the car at the tick, between the two drawn poses.
                const x0 = prev.x + cos0 * lx - sin0 * lz;
                const z0 = prev.z + sin0 * lx + cos0 * lz;
                const x1 = car.x + cos1 * lx - sin1 * lz;
                const z1 = car.z + sin1 * lx + cos1 * lz;
                const y = prev.y + (car.y - prev.y) * share + ly;
                for (let q = 0; q < n; q += 1) {
                  const h = mix32(mix32(pSeed, kk), q);
                  emitOne(kindIndex, tk, x0 + (x1 - x0) * share, y, z0 + (z1 - z0) * share, car.vx || 0, car.vz || 0, h);
                }
              }
            }
          }
        }
        last.set(car.key, { x: car.x, y: car.y, z: car.z, yaw: car.yaw });
      }
    }
    draw(tau, light, wind, camera);
  };

  /** An instant cloud of `count` puffs (an impact's dust and tyre smoke), seeded by the event. */
  const burst = ({ tau, seed = 0, key = "burst", x, y, z, vx: bx = 0, vz: bz = 0, kind = "dust", count = 8, spreadMps = null }) => {
    const kindIndex = KIND_INDEX[kind];
    if (kindIndex === undefined || !Number.isFinite(x)) return;
    const k = kinds[kindIndex];
    const n = Math.max(0, Math.round(count * scale));
    const s = seedFor("smoke-burst", seed, key, kind);
    for (let q = 0; q < n; q += 1) {
      const h = mix32(s, q);
      const spread = spreadMps ?? k.spreadMps * 2;
      const a = hash01(h, 8) * Math.PI * 2;
      const r = hash01(h, 9);
      spawn(kindIndex, tau, x + Math.cos(a) * r * 0.8, y + 0.15, z + Math.sin(a) * r * 0.8, bx * k.carry + Math.cos(a) * spread * r, k.upMps + hash01(h, 10) * spread * 0.4, bz * k.carry + Math.sin(a) * spread * r, h);
    }
  };

  const drawLayer = (layer, lo, hi, tau, wind, camera, sort) => {
    let n = 0;
    const P = layer.pos.array;
    const C = layer.col.array;
    const R = layer.rot.array;
    if (camera) camPos.setFromMatrixPosition(camera.matrixWorld);
    for (let i = lo; i < hi; i += 1) {
      const age = tau - born[i];
      if (!(age >= 0)) continue;
      const k = kinds[kindOf[i]];
      if (age > k.lifeSec) continue;
      puffAt({ vx: vx[i], vy: vy[i], vz: vz[i], size0: k.sizeM[0] * sizeK[i], size1: k.sizeM[1] * sizeK[i], life: k.lifeSec, alpha: k.alpha, fadeIn: k.fadeInSec, rise: k.riseMps, gravity: k.gravity }, age, k.gravity > 0 ? ZERO : wind, k.drag ?? SMOKE.drag, state);
      const y = Math.max(floorY[i], oy[i] + state.dy);
      const o = n * 4;
      P[o] = ox[i] + state.dx;
      P[o + 1] = y;
      P[o + 2] = oz[i] + state.dz;
      P[o + 3] = state.size;
      C[o] = k.r + (k.r2 - k.r) * state.u;
      C[o + 1] = k.g + (k.g2 - k.g) * state.u;
      C[o + 2] = k.b + (k.b2 - k.b) * state.u;
      C[o + 3] = state.alpha;
      R[n * 2] = spin0[i] + spinRate[i] * age;
      R[n * 2 + 1] = variant[i];
      if (sort) {
        const dx = P[o] - camPos.x;
        const dy = y - camPos.y;
        const dz = P[o + 2] - camPos.z;
        depth[n] = dx * dx + dy * dy + dz * dz;
        order[n] = n;
      }
      n += 1;
    }
    if (sort && camera && n > 1) {
      // Back to front (normal blending): sort the drawn slots by distance, then permute the attributes in place.
      const idx = order.subarray(0, n).sort((a, b) => depth[b] - depth[a]);
      permute(P, idx, 4, n);
      permute(C, idx, 4, n);
      permute(R, idx, 2, n);
    }
    layer.geometry.instanceCount = n;
    layer.mesh.visible = n > 0;
    if (n > 0) {
      layer.pos.needsUpdate = true;
      layer.col.needsUpdate = true;
      layer.rot.needsUpdate = true;
    }
    return n;
  };

  const draw = (tau, light, wind, camera) => {
    if (light) smokeLayer.material.uniforms.uLight.value.copy(light);
    stats.drawn = drawLayer(smokeLayer, 0, capacity, tau, wind, camera, true);
    stats.flames = drawLayer(flameLayer, capacity, total, tau, wind, camera, false);
  };

  const dispose = () => {
    smokeLayer.geometry.dispose();
    smokeLayer.material.dispose();
    flameLayer.geometry.dispose();
    flameLayer.material.dispose();
  };

  return {
    object: group,
    update,
    burst,
    reset,
    dispose,
    stats,
    capacity,
    get active() {
      return { puffs: stats.drawn, flames: stats.flames };
    },
  };
};

const ZERO = { x: 0, z: 0 };

// Scratch for permute (grown once to the largest pool, RNF-02).
let scratch = new Float32Array(0);
/** Reorder the first `n` items (`width` floats each) of `array` by `idx`. */
const permute = (array, idx, width, n) => {
  if (scratch.length < n * width) scratch = new Float32Array(n * width);
  for (let j = 0; j < n; j += 1) {
    const src = idx[j] * width;
    for (let w = 0; w < width; w += 1) scratch[j * width + w] = array[src + w];
  }
  array.set(scratch.subarray(0, n * width));
};

export { hash01x2 };
