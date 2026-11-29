/**
 * Rain lights of the cars (VIEW-19 proposed; RF-3D-04, RF-3D-05, RF-SIM-05, RNF-05, RNF-07, SRS §6).
 *
 * The rear light by era (view-look.json lighting.carLights.eras, NV until read in the FIA regulations):
 * whether the car carries one, LEDs on the rear-wing endplates, and a flash while harvesting. It is lit
 * when the engine has the car on intermediates or wets (the pose's compound, else engine/weather
 * tyreForDepth of the line's water - the engine's own rule, not the view's), or, with neither, under rain
 * from onWhen.fallbackRainMmH. It flashes at flashHz in the pit lane with the limiter and, in an era that
 * has it, while the pose says the car is harvesting (absent → no flash). The phase is the race clock plus a
 * seeded offset per car: the same race draws the same lights (RNF-05). No car ever has headlights
 * (lighting.headlights false).
 *
 * The THREE part gives each car its own light material (the procedural car's is shared per livery in
 * carModel.js liveryMaterials) and, on a GLB car that has no lamp, an emissive box at its tail.
 */

import * as THREE from "three";
import LOOK from "../../data/balance/view-look.json";
import { tyreForDepth } from "../../engine/weather";
import { hash01, seedFor } from "../rain/seeded";

const C = LOOK.lighting.carLights;

/** The era's rule: {rainLight, endplates, harvestFlash, headlights: false}. Outside the table: no light. */
export const rainLightRuleFor = (year, cfg = C) => {
  const row = Number.isFinite(year) ? cfg.eras.find((era) => year >= era.from && year <= era.to) : null;
  return { rainLight: Boolean(row?.rainLight), endplates: Boolean(row?.rainLight && row?.endplates), harvestFlash: Boolean(row?.rainLight && row?.harvestFlash), headlights: LOOK.lighting.headlights === true };
};

/** Whether the pose says the car is harvesting (pose.harvesting, or an ERS/KERS mode of recharge). */
export const harvestingOf = (pose) => {
  if (!pose) return false;
  if (typeof pose.harvesting === "boolean") return pose.harvesting;
  const mode = pose.ersMode ?? pose.energyMode ?? null;
  return mode === "recharge" || mode === "harvest" || mode === "charge";
};

/** The seeded phase offset (0..1 of a flash) of a car's light. */
export const flashPhaseOf = (seed, carId) => hash01(seedFor("rainLight", seed ?? 0, carId ?? ""), 0);

/** Square wave at flashHz on the race clock: 1 on the first half of each period. */
const flashOn = (tau, phase, cfg = C) => {
  const t = (Number.isFinite(tau) ? tau : 0) * cfg.flashHz + (Number.isFinite(phase) ? phase : 0);
  return t - Math.floor(t) < 0.5;
};

/**
 * The light's level 0..1 for a car this frame.
 *   year         the season
 *   compound     the engine's tyre on the car (pose.compound / car.tyre / car.compound), if any
 *   waterMm      the line's water (snapshot.weather.waterMm.line), used through tyreForDepth without a compound
 *   rainMmH      the engine's rain rate (fallback without compound and water)
 *   inPitLimiter in the pit lane with the limiter on (pose.inPit, not in the garage)
 *   harvesting   harvestingOf(pose)
 *   tau, phase   race clock and flashPhaseOf
 */
export const rainLightLevel = ({ year, compound = null, waterMm = null, rainMmH = 0, inPitLimiter = false, harvesting = false, tau = 0, phase = 0 } = {}, cfg = C) => {
  const rule = rainLightRuleFor(year, cfg);
  if (!rule.rainLight) return 0;
  const tyre = compound || (Number.isFinite(waterMm) && waterMm > 0 ? tyreForDepth(waterMm, year) : null);
  const wetTyre = tyre ? cfg.onWhen.compounds.includes(tyre) : !Number.isFinite(waterMm) && rainMmH >= cfg.onWhen.fallbackRainMmH;
  if (inPitLimiter && cfg.pitLimiterFlash.value) return flashOn(tau, phase, cfg) ? 1 : 0;
  if (harvesting && rule.harvestFlash) return flashOn(tau, phase, cfg) ? 1 : 0;
  return wetTyre ? 1 : 0;
};

/** Emissive intensity for a level (lighting.carLights emissiveOn / emissiveOff, HDR for the bloom). */
export const emissiveFor = (level, cfg = C) => cfg.emissiveOff + (cfg.emissiveOn - cfg.emissiveOff) * Math.max(0, Math.min(1, level));

const LIGHT_COLOUR = "#ff2a1a";
const LIGHT_EMISSIVE = "#ff1a0a";

/**
 * The rain lights of one car object (procedural, or a GLB car with its procedural placeholder): clones the
 * shared light material of the procedural car (mesh "rain-light") so it can flash alone, adds an emissive
 * box at a GLB car's tail (no lamp in the GLB; lighting.carLights.asset, pending per car) and, in an era
 * with them, two on the rear-wing endplates. Returns {set(level), dispose()}; level 0 at first.
 */
export const attachRainLights = (object, { year, asset = null } = {}, cfg = C) => {
  const materials = [];
  const meshes = [];
  const rule = rainLightRuleFor(year, cfg);
  object.traverse((node) => {
    if (node.isMesh && node.name === "rain-light" && !node.userData.ocLightOwn) {
      node.material = node.material.clone();
      node.userData.ocLightOwn = true;
      materials.push(node.material);
    }
  });
  if (rule.rainLight && (asset || rule.endplates)) {
    const own = new THREE.MeshStandardMaterial({ color: LIGHT_COLOUR, emissive: LIGHT_EMISSIVE, emissiveIntensity: 0 });
    materials.push(own);
    const spec = object.userData.spec || {};
    const rear = Number.isFinite(spec.rear) ? spec.rear : -1.6;
    const tail = Number.isFinite(asset?.metrics?.tailZ) ? asset.metrics.tailZ : 0.55;
    const a = cfg.asset;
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
      const strip = new THREE.BoxGeometry(a.sizeM[0], a.sizeM[1] * 2, 0.02);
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
      material.color.set(value > 0 ? LIGHT_COLOUR : "#3a0a06");
    });
  };
  set(0);
  return {
    set,
    dispose: () => {
      meshes.forEach((mesh) => {
        object.remove(mesh);
        mesh.geometry.dispose();
      });
      materials.forEach((material) => material.dispose());
    },
  };
};
