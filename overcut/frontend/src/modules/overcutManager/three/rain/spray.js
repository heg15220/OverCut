/**
 * Instanced spray behind the cars (GS-10 / VIEW-07 modules, LOOK-C2; RF-SIM-11, RF-3D-04, RNF-02, RNF-05,
 * RNF-07). F1M24-CHINA §1.5 «Spray»: the engine publishes `snapshot.spray[i]` (0..1, the water under car
 * i) and the view only reads it; the same figure costs the follower time in the engine and is heard by
 * the sound (AUD-C5), so what is seen, heard and paid is one number.
 *
 * A coarse fan leaves each rear wheel and falls back under gravity. Finer droplets lift and curl in
 * the wake, settle and follow a crosswind with a shorter relaxation time. These are representative
 * parcels, not a CFD solver. Their phases are locked to the simulation clock, even as the level
 * changes: one slot has a fixed period and a variable extinction time. The same seed and clock are
 * sufficient to scrub replays in either direction. No spray at rest, in the dry or on low quality.
 *
 * Values in data/balance/{view-look,precipitation}.json. LOOK-C4 draws it in Race3D.js from each car's engine
 * spray (three/rain/hookup.js carSprayOf), with the trail following the track.
 */

import * as THREE from "three";
import LOOK from "../../data/balance/view-look.json";
import PRECIP from "../../data/balance/precipitation.json";
import NIGHT from "../../data/balance/floodlights.json";
import { waterAt } from "../../engine/weather/surface";
import { hash01, hash01x2, mix32, seedFor, valueNoise1 } from "./seeded";

const PLUME = PRECIP.plume;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const finite = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);
const lerp = (a, b, t) => a + (b - a) * t;

/** Visible spray intensity (0..1) of a car: the engine's level × a speed ramp (none when slow or stopped). */
export const sprayIntensityOf = (level, speedMps, cfg = LOOK.rain.spray) => {
  const l = clamp(finite(level), 0, 1);
  if (!(l > 0)) return 0;
  const speed = clamp((finite(speedMps) - cfg.speedMinMps) / (cfg.speedFullMps - cfg.speedMinMps), 0, 1);
  return l * speed;
};

/** Trail length (m) at racing speed and particle life (s) for an intensity. */
export const trailOf = (intensity, cfg = LOOK.rain.spray) => {
  const i = clamp(finite(intensity), 0, 1);
  const trailM = lerp(cfg.trailM[0], cfg.trailM[1], i);
  return { trailM, lifeSec: (cfg.lifeMaxSec * trailM) / cfg.trailM[1] };
};

/**
 * Particles per car for a list of intensities at a quality level: the level's total shared among the cars
 * that throw spray, capped per car, × each car's intensity. Zero intensity → zero particles.
 */
export const sprayBudget = (intensities, quality = "medium", cfg = LOOK.rain.spray) => {
  const total = cfg.maxParticles[quality] ?? cfg.maxParticles.medium;
  const cap = cfg.perCarMax[quality] ?? cfg.perCarMax.medium;
  const active = intensities.filter((v) => v > 0).length;
  if (!active || !total || !cap) return intensities.map(() => 0);
  const perCar = Math.min(cap, Math.floor(total / active));
  return intensities.map((v) => (v > 0 ? Math.max(1, Math.round(perCar * clamp(v, 0, 1))) : 0));
};

/** The engine sets total emission. Relative depths only redistribute it between the two rear wheels. */
export const wheelBiasOf = (surface, progress, lateral = 0, halfTrack = LOOK.rain.spray.halfTrackM) => {
  if (!surface?.mm || !(surface.halfM > 0) || !Number.isFinite(progress)) return 0;
  const left = waterAt(surface, progress, (finite(lateral) - halfTrack) / surface.halfM);
  const right = waterAt(surface, progress, (finite(lateral) + halfTrack) / surface.halfM);
  return left + right > 0 ? PLUME.wheelBias * (right - left) / (right + left) : 0;
};

/** Integrated response to horizontal wind starting from zero transverse speed: dv/dt = (wind - v)/tau. */
const entrainment = (age, tau) => age + tau * Math.expm1(-age / tau);

/**
 * Coordinates relative to the rear axle: back, side, up (metres). Apply wind in world X/Z after
 * sampling the track curve and road height. The renderer reuses pooled records, tests get fresh ones.
 */
export const sprayParticles = ({
  seed, t, intensity, speedMps, count, cfg = LOOK.rain.spray, halfTrack = cfg.halfTrackM,
  wheelBias = 0, radar = null, pool = null,
}) => {
  const out = pool ?? [];
  const i = clamp(finite(intensity), 0, 1);
  if (!(i > 0) || !(count > 0) || !(speedMps > 0)) return [];
  const { lifeSec } = trailOf(i, cfg);
  const v = Math.max(0, finite(speedMps));
  const clock = finite(t);
  const windX = finite(radar?.windX);
  const windZ = finite(radar?.windY);
  const energy = Math.sqrt(clamp(v / cfg.speedFullMps, 0, 1));
  for (let k = 0; k < count; k += 1) {
    const jet = k % 3 === 0;
    const period = jet ? PLUME.jetLifeSec : cfg.lifeMaxSec;
    const cycles = clock / period + hash01(seed, k);
    const cycle = Math.floor(cycles);
    const age = (cycles - cycle) * period;
    const share = Math.min(1, age / (jet ? period : lifeSec));
    const jitter = mix32(seed, k);
    const wheel = k % 2 ? 1 : -1;
    const lateral = hash01x2(jitter, cycle, 2);
    const lift = hash01x2(jitter, cycle, 3);
    const radius = hash01x2(jitter, cycle, 4);
    const drift = entrainment(age, jet ? PLUME.jetWindSec : PLUME.mistWindSec);
    const p = out[k] || (out[k] = {});
    p.jet = jet;
    p.age = age;
    p.back = age * v * (1 - (jet ? PLUME.jetCarry : cfg.carry));
    p.windX = windX * drift;
    p.windZ = windZ * drift;
    if (jet) {
      const vertical = energy * lerp(PLUME.jetLiftMps[0], PLUME.jetLiftMps[1], lift);
      p.up = Math.max(0, cfg.startHeightM + vertical * age - PLUME.gravityMps2 * age * age / 2);
      p.side = wheel * (halfTrack + age * PLUME.jetDispersionMps * lateral * energy);
      p.size = lerp(PLUME.jetSizeM[0], PLUME.jetSizeM[1], share);
    } else {
      // Opposite curls at the two wheels, correlated at a given wake age. The oscillation
      // radius grows from zero so the emission stays attached to the contact patches.
      const phase = 2 * Math.PI * (age * PLUME.curlHz + hash01(seed, 0));
      const curl = PLUME.curlM * energy * Math.min(1, age * PLUME.curlHz);
      const rise = cfg.riseMps * energy * (0.5 + lift) - PLUME.mistSettleMps;
      p.up = Math.max(0, cfg.startHeightM + rise * age + curl * Math.sin(phase));
      p.side = wheel * (halfTrack + curl * Math.cos(phase)) + (2 * lateral - 1) * cfg.spreadMps * age;
      p.size = lerp(cfg.sizeM[0], cfg.sizeM[1], Math.sqrt(share)) * PLUME.mistExpand;
    }
    p.size *= 0.8 + 0.4 * radius;
    const fade = (1 - share) * Math.min(1, p.up / cfg.startHeightM);
    p.alpha = clamp(cfg.opacity * i * fade * (1 + wheel * wheelBias), 0, 1);
  }
  return out;
};

/** Seeds of every car's spray for a race (`seedText`: the race seed or circuit; `carId`: the car's id). */
export const spraySeedOf = (seedText, carId) => seedFor("spray", seedText, carId);

// ------------------------------------------------------------------ three.js layer

// Bilinear value noise for the once-per-layer, mipmapped mist texture.
const wisps = (u, v) => {
  const y = Math.floor(v);
  const t = v - y;
  return lerp(valueNoise1(mix32(43, y), u), valueNoise1(mix32(43, y + 1), u), t * t * (3 - 2 * t));
};

const puffTexture = (size = 64) => {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const r = Math.min(1, Math.hypot(dx, dy) * 2);
      const turbulence = 0.6 * wisps(dx * 5, dy * 5) + 0.3 * wisps(dx * 13, dy * 13) + 0.1 * wisps(dx * 31, dy * 31);
      const a = Math.min(1, (1 - r * r) ** 2 * (0.32 + 1.36 * turbulence));
      const o = (y * size + x) * 4;
      data[o] = 255;
      data[o + 1] = 255;
      data[o + 2] = 255;
      data[o + 3] = Math.round(a * 255);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.generateMipmaps = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
};

/**
 * The spray layer: one InstancedMesh of camera-facing puffs sized for the quality level's budget. Its
 * per-instance alpha is an attribute (aOcAlpha) multiplied in the fragment shader. Returns
 * `{mesh, capacity, update(cars, {t, camera, quality, radar, surface}), dispose()}`; `cars` is
 * `[{seed, x, z, y?, heading, speedMps, spray, behind?(d) → {x, z, heading}}]` (world metres, heading in
 * the circuit plane as in trackScene.js; `behind` follows the track for long trails).
 */
export const createSprayLayer = ({ quality = "medium", cfg = LOOK.rain.spray } = {}) => {
  const capacity = cfg.maxParticles[quality] ?? cfg.maxParticles.medium;
  const geometry = new THREE.PlaneGeometry(1, 1);
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity)), 1);
  alpha.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("aOcAlpha", alpha);
  const scatter = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity) * 2), 2);
  scatter.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("aOcMist", scatter);
  const material = new THREE.MeshBasicMaterial({ color: cfg.colour, map: puffTexture(), transparent: true, depthWrite: false, fog: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aOcAlpha; attribute vec2 aOcMist; varying vec3 vOcMist;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        // Altitude above the sampled road. A billboard can extend
        // below it, leaving a hard horizontal cut through the plume.
        float rise = (instanceMatrix * vec4(position, 0.0)).y;
        vOcMist = vec3(aOcAlpha, aOcMist.x + rise, aOcMist.y);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vOcMist;")
      .replace("#include <alphamap_fragment>", `#include <alphamap_fragment>
        diffuseColor.a *= vOcMist.x * smoothstep(0.0, ${NIGHT.contact.mistFadeM}, vOcMist.y);
        diffuseColor.rgb += vec3(1.0,0.015,0.005) * vOcMist.z;`);
  };
  material.customProgramCacheKey = () => "ocSpray";
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, capacity));
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const facing = new THREE.Quaternion();
  const inverse = new THREE.Quaternion();
  const localZ = new THREE.Vector3(0, 0, 1);
  const axis = new THREE.Vector3();
  const orientation = new THREE.Quaternion();
  const pool = [];
  const update = (cars, { t, camera = null, quality: level = quality, radar = null, surface = null } = {}) => {
    if (!capacity || !cars.length) {
      mesh.count = 0;
      return 0;
    }
    const intensities = cars.map((car) => sprayIntensityOf(car.spray, car.speedMps, cfg));
    const counts = sprayBudget(intensities, level, cfg);
    if (camera) facing.copy(camera.quaternion);
    else facing.identity();
    inverse.copy(facing).invert();
    let n = 0;
    cars.forEach((car, c) => {
      if (!counts[c]) return;
      const halfTrack = finite(car.geom?.rearHalf, cfg.halfTrackM);
      const rear = Math.abs(finite(car.geom?.rear, PLUME.rearOffsetM));
      const wheelBias = wheelBiasOf(surface, car.progress, car.lateral, halfTrack);
      const particles = sprayParticles({
        seed: car.seed, t, intensity: intensities[c], speedMps: car.speedMps, count: counts[c],
        cfg, halfTrack, wheelBias, radar, pool,
      });
      for (let k = 0; k < counts[c] && n < capacity; k += 1) {
        const p = particles[k];
        if (!(p.alpha > 0)) continue;
        const back = p.back + rear;
        const at = car.behind ? car.behind(back) : null;
        const h = finite(at?.heading, car.heading);
        const dx = Math.cos(h);
        const dz = Math.sin(h);
        // Wind is a world vector, including around bends. Back is an arc length along the track.
        position.set((at?.x ?? car.x - dx * back) - dz * p.side + p.windX,
          finite(at?.y, finite(car.y)) + p.up, (at?.z ?? car.z - dz * back) + dx * p.side + p.windZ);
        // Project the wake tangent onto the billboard: elongated filaments side-on, almost
        // circular from behind. Limit overdraw at an onboard camera passing through the plume.
        axis.set(-dx, 0, -dz).applyQuaternion(inverse);
        const stretch = (p.jet ? 2 : 1) * (axis.x ** 2 + axis.y ** 2);
        orientation.setFromAxisAngle(localZ, Math.atan2(axis.y, axis.x)).premultiply(facing);
        scale.set(p.size * (1 + stretch), p.size, p.size);
        matrix.compose(position, orientation, scale);
        mesh.setMatrixAt(n, matrix);
        const fade = camera ? Math.min(1, position.distanceToSquared(camera.position) / (PLUME.nearFadeM ** 2)) : 1;
        alpha.array[n] = p.alpha * fade / Math.sqrt(1 + stretch);
        scatter.array[2 * n] = p.up;
        scatter.array[2 * n + 1] = car.tailLight > 0 ? car.tailLight * NIGHT.contact.redSpillGain *
          Math.exp(-(p.back ** 2 + p.side ** 2 + p.up ** 2) / NIGHT.contact.redSpillM ** 2) : 0;
        n += 1;
      }
    });
    mesh.count = n;
    if (n) {
      mesh.instanceMatrix.needsUpdate = true;
      alpha.needsUpdate = true;
      scatter.needsUpdate = true;
    }
    return n;
  };
  return {
    mesh,
    capacity,
    update,
    dispose: () => {
      mesh.dispose();
      geometry.dispose();
      material.map.dispose();
      material.dispose();
    },
  };
};
