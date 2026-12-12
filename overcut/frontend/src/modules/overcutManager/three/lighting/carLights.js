/**
 * Rain lights of the cars (VIEW-19 proposed; RF-3D-04, RF-3D-05, RF-SIM-05, RF-SIM-12, RNF-05, RNF-07, SRS §6).
 *
 * The rear light by era (view-look.json lighting.carLights.eras, NV until read in the FIA regulations):
 * whether the car carries one, LEDs on the rear-wing endplates, and a flash while harvesting. It is lit
 * when the engine has the car on intermediates or wets (the pose's compound, else engine/weather
 * tyreForDepth of the line's water - the engine's own rule, not the view's), or, with neither, under rain
 * from onWhen.fallbackRainMmH.
 *
 * It flashes at flashHz:
 *   - with the pit limiter (SRS §6, review 3): only from carLights.pitLimiterFlash.fromYear (NV), only in
 *     a season and circuit with a pit lane speed limit (engine/rules.js pitLaneSpeedFor, era-defaults.json
 *     pitLaneSpeed: none before Monaco 1994) and only in the engine's limited-zone phases of the lane
 *     (pitLimiterFlash.phases of engine/sim/pitLane.js PHASE, from pose.pitPhase - the worker's trail - or
 *     pose.pit.phase - stepRace's snapshot): never on the pit entry road while the car brakes for the line;
 *   - in an era that has it, while the engine says the car is harvesting (pose.harvesting from the trail,
 *     or pose.energy.harvestKw > 0 from stepRace's snapshot; absent → no flash).
 * The phase is the race clock plus a seeded offset per car: the same race draws the same lights (RNF-05).
 * No car ever has headlights (lighting.headlights false).
 *
 * The THREE part gives each car its own light material (the procedural car's is shared per livery in
 * carModel.js liveryMaterials) and, on a GLB car that has no lamp, an emissive box at its tail.
 */

import * as THREE from "three";
import LOOK from "../../data/balance/view-look.json";
import { tyreForDepth } from "../../engine/weather";
import { pitLaneSpeedFor } from "../../engine/rules";
import { hash01, seedFor } from "../rain/seeded";

const C = LOOK.lighting.carLights;

// The era's rule per season and table (no per-frame search).
const ruleCache = new WeakMap();
/** The era's rule: {rainLight, endplates, harvestFlash, limiterFlash, headlights: false}. Outside the table: no light. */
export const rainLightRuleFor = (year, cfg = C) => {
  let byYear = ruleCache.get(cfg);
  if (!byYear) {
    byYear = new Map();
    ruleCache.set(cfg, byYear);
  }
  const key = Number.isFinite(year) ? year : null;
  const hit = byYear.get(key);
  if (hit) return hit;
  const row = key !== null ? cfg.eras.find((era) => key >= era.from && key <= era.to) : null;
  const rule = Object.freeze({
    rainLight: Boolean(row?.rainLight),
    endplates: Boolean(row?.rainLight && row?.endplates),
    harvestFlash: Boolean(row?.rainLight && row?.harvestFlash),
    limiterFlash: Boolean(row?.rainLight && cfg.pitLimiterFlash.value && key >= cfg.pitLimiterFlash.fromYear),
    headlights: LOOK.lighting.headlights === true,
  });
  byYear.set(key, rule);
  return rule;
};

/** The pit lane speed limit (km/h) of a season at a circuit and date, null without one (engine/rules.js, SRS §6). */
export const pitLimitKmhFor = (year, { circuitId = null, date = null } = {}) => (Number.isFinite(year) ? pitLaneSpeedFor(year, { circuitId, date }) : null);

/** The engine's pit-lane phase of a pose (the worker trail's pitPhase, or stepRace's pit.phase), or null. */
export const pitPhaseOf = (pose) => (pose ? pose.pitPhase ?? pose.pit?.phase ?? null : null);

/**
 * Whether the engine says the car is harvesting right now: pose.harvesting (the worker trail's `hv`) or
 * the snapshot's energy.harvestKw > 0. Absent → false (no flash).
 */
export const harvestingOf = (pose) => {
  if (!pose) return false;
  if (typeof pose.harvesting === "boolean") return pose.harvesting;
  const kw = pose.energy?.harvestKw;
  return Number.isFinite(kw) && kw > 0;
};

/** The seeded phase offset (0..1 of a flash) of a car's light. */
export const flashPhaseOf = (seed, carId) => hash01(seedFor("rainLight", seed ?? 0, carId ?? ""), 0);

/** Square wave at flashHz on the race clock: 1 on the first half of each period. */
const flashOn = (tau, phase, cfg = C) => {
  const t = (Number.isFinite(tau) ? tau : 0) * cfg.flashHz + (Number.isFinite(phase) ? phase : 0);
  return t - Math.floor(t) < 0.5;
};

/** Whether the limiter flash applies: the era's rule, a speed limit that season, a limited-zone phase of the engine. */
export const limiterFlashOf = ({ year, pitPhase = null, pitLimitKmh } = {}, cfg = C) => {
  if (!pitPhase || !rainLightRuleFor(year, cfg).limiterFlash) return false;
  const limit = pitLimitKmh === undefined ? pitLimitKmhFor(year) : pitLimitKmh;
  return Number.isFinite(limit) && limit > 0 && cfg.pitLimiterFlash.phases.includes(pitPhase);
};

/**
 * The light's level 0..1 for a car this frame.
 *   year         the season
 *   compound     the engine's tyre on the car (pose.compound / car.tyre / car.compound), if any
 *   waterMm      the line's water (snapshot.weather.waterMm.line), used through tyreForDepth without a compound
 *   rainMmH      the engine's rain rate (fallback without compound and water)
 *   pitPhase     pitPhaseOf(pose): the engine's phase in the pit lane (null on the track)
 *   pitLimitKmh  pitLimitKmhFor(year, {circuitId, date}) (undefined → the season's default)
 *   harvesting   harvestingOf(pose)
 *   tau, phase   race clock and flashPhaseOf
 */
export const rainLightLevel = ({ year, compound = null, waterMm = null, rainMmH = 0, pitPhase = null, pitLimitKmh, harvesting = false, tau = 0, phase = 0 } = {}, cfg = C) => {
  const rule = rainLightRuleFor(year, cfg);
  if (!rule.rainLight) return 0;
  const tyre = compound || (Number.isFinite(waterMm) && waterMm > 0 ? tyreForDepth(waterMm, year) : null);
  const wetTyre = tyre ? cfg.onWhen.compounds.includes(tyre) : !Number.isFinite(waterMm) && rainMmH >= cfg.onWhen.fallbackRainMmH;
  if (limiterFlashOf({ year, pitPhase, pitLimitKmh }, cfg)) return flashOn(tau, phase, cfg) ? 1 : 0;
  if (harvesting && rule.harvestFlash) return flashOn(tau, phase, cfg) ? 1 : 0;
  return wetTyre ? 1 : 0;
};

/** Emissive intensity for a level (lighting.carLights emissiveOn / emissiveOff, HDR for the bloom). */
export const emissiveFor = (level, cfg = C) => cfg.emissiveOff + (cfg.emissiveOn - cfg.emissiveOff) * Math.max(0, Math.min(1, level));

/**
 * The rain lights of one car object (procedural, or a GLB car with its procedural placeholder): clones the
 * shared light material of the procedural car (mesh "rain-light") so it can flash alone, adds an emissive
 * box at a GLB car's tail (no lamp in the GLB; lighting.carLights.asset, pending per car) and, in an era
 * with them, two on the rear-wing endplates. Colours: lighting.carLights.colours. Returns {set(level),
 * dispose()}; level 0 at first.
 */
export const attachRainLights = (object, { year, asset = null } = {}, cfg = C) => {
  const materials = [];
  const meshes = [];
  const rule = rainLightRuleFor(year, cfg);
  const colours = cfg.colours;
  object.traverse((node) => {
    if (node.isMesh && node.name === "rain-light" && !node.userData.ocLightOwn) {
      node.material = node.material.clone();
      node.userData.ocLightOwn = true;
      materials.push(node.material);
    }
  });
  if (rule.rainLight && (asset || rule.endplates)) {
    const own = new THREE.MeshStandardMaterial({ color: colours.lens, emissive: colours.glow, emissiveIntensity: 0 });
    materials.push(own);
    const spec = object.userData.spec || {};
    const a = cfg.asset;
    const rear = Number.isFinite(spec.rear) ? spec.rear : a.defaultRearM;
    const tail = Number.isFinite(asset?.metrics?.tailZ) ? asset.metrics.tailZ : a.defaultTailZM;
    const x = rear - tail + a.insetM;
    const box = new THREE.BoxGeometry(a.sizeM[0], a.sizeM[1], a.sizeM[2]);
    const add = (px, py, pz, geometry = box) => {
      const mesh = new THREE.Mesh(geometry, own);
      mesh.name = "rain-light-own";
      mesh.position.set(px, py, pz);
      object.add(mesh);
      meshes.push(mesh);
    };
    if (asset) add(x, a.heightM, 0);
    if (rule.endplates) {
      const strip = new THREE.BoxGeometry(a.sizeM[0], a.sizeM[1] * 2, a.endplateStripM);
      add(x, a.endplateHeightM, a.endplateHalfSpanM, strip);
      add(x, a.endplateHeightM, -a.endplateHalfSpanM, strip);
    }
  }
  let last = null;
  const set = (level) => {
    const value = emissiveFor(level, cfg);
    if (value === last) return;
    last = value;
    materials.forEach((material) => {
      material.emissiveIntensity = value;
      // Off, the lens is a dark red; on, it glows (HDR above 1 for the bloom).
      material.color.set(value > 0 ? colours.lens : colours.off);
    });
  };
  set(0);
  return {
    set,
    get lit() { return last > cfg.emissiveOff; },
    dispose: () => {
      meshes.forEach((mesh) => {
        object.remove(mesh);
        mesh.geometry.dispose();
      });
      materials.forEach((material) => material.dispose());
    },
  };
};
