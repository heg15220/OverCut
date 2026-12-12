/**
 * Shadows of passing clouds (VIEW-19 proposed; RF-3D-04, RF-SIM-11, RNF-02, RNF-05, RNF-07).
 *
 * With a broken sky (lighting.cloudShadow fromCloud..toCloud of the engine's cloud fraction) the sun on
 * the car on air comes and goes as clouds drift over: a 2D value noise of cellM cells, seeded by the
 * circuit and the day (seedOf), moves with a seeded wind (speed within windMps, direction from the seed)
 * on the race clock, and where the noise is below the cloud cover the point is under a cloud, with a soft
 * edge. Pure: the same circuit, day and race clock give the same light (RNF-05), no Math.random.
 *
 * No double counting (review 7): the sun's intensity already carries the mean cloud attenuation of
 * Kasten–Czeplak, k(N) = 1 − a·N^b (sky.js lightingFor, view-look.json sky.sun.cloudGlobal). So the mask is
 * normalised: in a gap the sun is the clear-sky sun (mask 1/k), under a cloud it drops to c/k with
 * c = 1 − (1 − k)/E[covered], E[covered] the covered share of the field measured on a fixed meanGrid of
 * samples (deterministic, cached per field and cover). The mean of the mask over the field is 1: on
 * average the scene keeps the K–C light. Its amplitude fades in and out over fadeCloud at both ends of the
 * range (no jump when the cover crosses fromCloud or toCloud), and the view follows it through
 * `smoothCloudLight` (first order, smoothSec) so a director's cut to a car under another cloud glides.
 *
 * This is the global variant - the whole scene follows the point under the car on air (cheap on every
 * quality level that allows it, byQuality). A per-fragment cloud cookie in the lights shader chunk is left
 * pending (it needs a patch on every material of the scene). Seeds are cached per text (no per-frame
 * string hashing).
 */

import LOOK from "../../data/balance/view-look.json";
import A from "../../data/balance/atmosphere.json";
import { attachVolume, cloudLattice, createVolume, seedVolume, setVolume } from "./atmosphere";
import { hash01, seedFor } from "../rain/seeded";
import { smoothstep } from "./rig";

const S = LOOK.lighting.cloudShadow;
const KC = LOOK.sky.sun.cloudGlobal;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Seeds of a text (circuit|date), cached: the same text always hashes to the same seeds.
const seedCache = new Map();
const seedsOf = (seedText) => {
  const text = seedText ?? "";
  let seeds = seedCache.get(text);
  if (!seeds) {
    if (seedCache.size > 64) seedCache.clear();
    seeds = { wind: seedFor("cloudWind", text), field: seedFor("cloudField", text) };
    seedCache.set(text, seeds);
  }
  return seeds;
};

/** Kasten–Czeplak's mean cloud factor k(N) = 1 − a·N^b of the sun (sky.js lightingFor, sky.sun.cloudGlobal). */
export const kastenCzeplakOf = (cloud, cfg = KC) => 1 - cfg.a * clamp(Number.isFinite(cloud) ? cloud : 0, 0, 1) ** cfg.b;

/** The wind of a day at a circuit: {x, z} in m/s, seeded. */
export const cloudWindOf = (seedText, cfg = S) => {
  const seed = seedsOf(seedText).wind;
  const speed = cfg.windMps[0] + hash01(seed, 0) * (cfg.windMps[1] - cfg.windMps[0]);
  const angle = hash01(seed, 1) * Math.PI * 2;
  return { x: Math.cos(angle) * speed, z: Math.sin(angle) * speed };
};

/** Offset of the cloud field after `tau` seconds of race clock (metres): the wind times the clock. */
export const cloudCookieOffset = ({ seedText, tau = 0, radar } = {}, cfg = S) => {
  const wind = Number.isFinite(radar?.windX) && Number.isFinite(radar?.windY)
    ? { x: radar.windX, z: radar.windY } : cloudWindOf(seedText, cfg);
  const t = Number.isFinite(tau) ? tau : 0;
  return { x: wind.x * t, z: wind.z * t };
};

/** Smooth 2D value noise in [0, 1) at (u, v) in cells, seeded lattice. */
export const valueNoise2 = (seed, u, v) => {
  const i = Math.floor(u);
  const j = Math.floor(v);
  const fu = u - i;
  const fv = v - j;
  const su = fu * fu * (3 - 2 * fu);
  const sv = fv * fv * (3 - 2 * fv);
  const at = (a, b) => cloudLattice(seed, a, b) / 255;
  const top = at(i, j) * (1 - su) + at(i + 1, j) * su;
  const bottom = at(i, j + 1) * (1 - su) + at(i + 1, j + 1) * su;
  return top + (bottom - top) * sv;
};

/** Whether a cloud fraction gets moving cloud shadows at a quality level. */
export const cloudShadowsFor = (cloud, quality = "medium", cfg = S) => Boolean(cfg.byQuality[quality]) && cloud >= cfg.fromCloud && cloud <= cfg.toCloud;

/** How much of the mask's swing a cover gets: 0 at fromCloud and toCloud, 1 inside by fadeCloud. Continuous. */
export const cloudAmplitudeOf = (cloud, cfg = S) => {
  if (!(cloud >= cfg.fromCloud && cloud <= cfg.toCloud)) return 0;
  if (!(cfg.fadeCloud > 0)) return 1;
  return Math.min(smoothstep(cfg.fromCloud, cfg.fromCloud + cfg.fadeCloud, cloud), 1 - smoothstep(cfg.toCloud - cfg.fadeCloud, cfg.toCloud, cloud));
};

/** 0..1 how covered the field is at a noise value n for a cover fraction (soft edge ±edge). */
const coveredOf = (n, cloud, cfg) => 1 - smoothstep(cloud - cfg.edge, cloud + cfg.edge, n);

// E[covered] of a field and cover, measured on meanGrid² lattice-offset samples (cached).
const meanCache = new Map();
/** The mean covered share of the seeded field for a cover fraction (deterministic, the field is stationary). */
export const coveredMeanOf = (seedText, cloud, cfg = S) => {
  const key = `${seedText ?? ""}|${cloud}|${cfg.meanGrid}|${cfg.edge}`;
  const hit = meanCache.get(key);
  if (hit !== undefined) return hit;
  const seed = seedsOf(seedText).field;
  const n = cfg.meanGrid;
  let sum = 0;
  // Samples at irrational-ish offsets inside an n×n block of cells: every phase of the lattice is seen.
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) sum += coveredOf(valueNoise2(seed, i + ((j * 0.618034) % 1), j + ((i * 0.381966) % 1)), cloud, cfg);
  const mean = sum / (n * n);
  if (meanCache.size > 256) meanCache.clear();
  meanCache.set(key, mean);
  return mean;
};

/**
 * The factor on the sun's (Kasten–Czeplak) intensity at a point (x, z) of the scene: 1/k in a gap, c/k under
 * a cloud, with mean 1 over the field (see the header). 1 when the cover is out of range or the quality has
 * no cloud shadows.
 */
export const cloudLightAt = ({ seedText, tau = 0, x = 0, z = 0, cloud = 0, quality = "medium", drift } = {}, cfg = S) => {
  if (!cloudShadowsFor(cloud, quality, cfg)) return 1;
  const amplitude = cloudAmplitudeOf(cloud, cfg);
  if (!(amplitude > 0)) return 1;
  const off = drift ?? cloudCookieOffset({ seedText, tau }, cfg);
  const n = valueNoise2(seedsOf(seedText).field, (x - off.x) / cfg.cellM, (z - off.z) / cfg.cellM);
  const covered = coveredOf(n, cloud, cfg);
  const k = kastenCzeplakOf(cloud);
  const mean = coveredMeanOf(seedText, cloud, cfg);
  // Under a cloud the direct light is c (of the clear sky): the field's mean is then exactly k.
  const c = mean > 0 ? clamp(1 - (1 - k) / mean, 0, 1) : 1;
  const mask = (1 - covered * (1 - c)) / k;
  return 1 + (mask - 1) * amplitude;
};

/**
 * One race-clock update for both domes and the normalised light on the subject.
 * The global key samples the same coverage lattice along the ray to the sun,
 * at mid-layer height. Cloud edges on the sky also carry fine 3D erosion.
 * Below the horizon only atmospheric fill and floodlighting remain.
 */
export const updateCloudSky = (state, focus, tau, weather) => {
  const { lightRig: rig, nightDome, dome, quality, cloudSeed: seedText, camera } = state;
  // After a qualifying break the local lap clock resets, but the air mass has travelled on.
  const t = Number.isFinite(weather?.radar?.seconds) ? weather.radar.seconds : Number.isFinite(tau) ? tau : 0;
  const drift = cloudCookieOffset({ seedText, tau: t, radar: weather?.radar });
  if (!nightDome.volume) {
    nightDome.volume = createVolume();
    const volume = nightDome.volume;
    nightDome.material.addEventListener("dispose", () => volume.dispose());
    attachVolume(nightDome.material, volume, quality);
  }
  const field = nightDome.volume;
  seedVolume(field, seedsOf(seedText).field, weather?.radar?.key);
  setVolume(field, rig, camera, drift, t);
  if (dome && !dome.material.uniforms.ocCoverage) {
    attachVolume(dome.material, field, quality, true);
    // Let opaque circuit geometry reject occluded sky fragments before the march.
    dome.renderOrder = Number.MAX_SAFE_INTEGER;
  }
  const dir = rig.sun.dir;
  if (dir.y <= 0) return 1;
  const layer = field.uniforms.ocLayer.value;
  const path = Math.max(0, layer.x + layer.y / 2 - (focus.y || 0)) / dir.y;
  const mask = cloudLightAt({ seedText, drift, x: focus.x + dir.x * path, z: focus.z + dir.z * path, cloud: rig.cloud, quality });
  return 1 + (mask - 1) * (1 - smoothstep(A.maxRangeM / 2, A.maxRangeM, path));
};

/**
 * One step of the light following the mask (first order on the clock, time constant smoothSec): the
 * previous value towards `target` after `dtSec`. A first value (prev not finite) starts at the target.
 */
export const smoothCloudLight = (prev, target, dtSec, cfg = S) => {
  if (!Number.isFinite(prev)) return target;
  if (!(cfg.smoothSec > 0)) return target;
  const dt = Number.isFinite(dtSec) ? Math.max(0, dtSec) : 0;
  return target + (prev - target) * Math.exp(-dt / cfg.smoothSec);
};
