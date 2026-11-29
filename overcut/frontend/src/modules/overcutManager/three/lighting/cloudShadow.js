/**
 * Shadows of passing clouds (VIEW-19 proposed; RF-3D-04, RF-SIM-11, RNF-02, RNF-05, RNF-07).
 *
 * With a broken sky (lighting.cloudShadow fromCloud..toCloud of the engine's cloud fraction) the sun on
 * the car on air comes and goes as clouds drift over: a 2D value noise of cellM cells, seeded by the
 * circuit and the day (seedOf), moves with a seeded wind (speed within windMps, direction from the seed)
 * on the race clock, and where the noise is below the cloud cover the direct light drops to minLight with a
 * soft edge. Pure: the same circuit, day and race clock give the same light (RNF-05), no Math.random.
 *
 * This is the global variant - the whole scene follows the point under the car on air (cheap on every
 * quality level that allows it, byQuality). A per-fragment cloud cookie in the lights shader chunk is left
 * pending (it needs a patch on every material of the scene).
 */

import LOOK from "../../data/balance/view-look.json";
import { hash01, seedFor } from "../rain/seeded";
import { smoothstep } from "./rig";

const S = LOOK.lighting.cloudShadow;

/** The wind of a day at a circuit: {x, z} in m/s, seeded. */
export const cloudWindOf = (seedText, cfg = S) => {
  const seed = seedFor("cloudWind", seedText ?? "");
  const speed = cfg.windMps[0] + hash01(seed, 0) * (cfg.windMps[1] - cfg.windMps[0]);
  const angle = hash01(seed, 1) * Math.PI * 2;
  return { x: Math.cos(angle) * speed, z: Math.sin(angle) * speed };
};

/** Offset of the cloud field after `tau` seconds of race clock (metres): the wind times the clock. */
export const cloudCookieOffset = ({ seedText, tau = 0 } = {}, cfg = S) => {
  const wind = cloudWindOf(seedText, cfg);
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
  const at = (a, b) => hash01(seed, (a & 0xffff) * 65536 + (b & 0xffff));
  const top = at(i, j) + (at(i + 1, j) - at(i, j)) * su;
  const bottom = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * su;
  return top + (bottom - top) * sv;
};

/** Whether a cloud fraction gets moving cloud shadows at a quality level. */
export const cloudShadowsFor = (cloud, quality = "medium", cfg = S) => Boolean(cfg.byQuality[quality]) && cloud >= cfg.fromCloud && cloud <= cfg.toCloud;

/**
 * The share of direct sunlight at a point (x, z) of the scene: 1 in a gap, minLight under a cloud. 1 when
 * the cover is out of range or the quality has no cloud shadows.
 */
export const cloudLightAt = ({ seedText, tau = 0, x = 0, z = 0, cloud = 0, quality = "medium" } = {}, cfg = S) => {
  if (!cloudShadowsFor(cloud, quality, cfg)) return 1;
  const off = cloudCookieOffset({ seedText, tau }, cfg);
  const n = valueNoise2(seedFor("cloudField", seedText ?? ""), (x - off.x) / cfg.cellM, (z - off.z) / cfg.cellM);
  // Covered where the noise is below the cover fraction: a soft edge of ±edge.
  const covered = 1 - smoothstep(cloud - cfg.edge, cloud + cfg.edge, n);
  return 1 - covered * (1 - cfg.minLight);
};
