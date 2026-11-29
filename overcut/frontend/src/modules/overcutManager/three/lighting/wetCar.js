/**
 * Wet cars (VIEW-19 proposed; RF-3D-04, RF-SIM-11, RNF-07, SRS 3.3).
 *
 * Under rain a car's paint and carbon turn glossier: lower roughness, a sharper clearcoat and a stronger
 * reflection of the sky (view-look.json lighting.wetCar, pending of FOM frames). Only those three change,
 * never the colour or the map, so a CC BY-ND model (allowRecolor false, SRS 3.3) is never recoloured. The
 * wetness is the engine's (engine/weather wetnessOfDepth of the line's water, or snapshot.weather.wetness).
 *
 * The materials can be shared (a livery's materials are cached per team in carModel.js; a GLB's are the
 * loader's): every change is made from the dry values kept on the material, so it is idempotent and
 * `restoreDry` puts them back when the race view closes (the showroom then sees them dry).
 */

import LOOK from "../../data/balance/view-look.json";

const W = LOOK.lighting.wetCar;
const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** 0 below fromWetness, 1 at full wetness, quantised to wetCar.quantum. */
export const wetShareOf = (wetness, cfg = W) => {
  const w = Number.isFinite(wetness) ? wetness : 0;
  const t = clamp01((w - cfg.fromWetness) / (1 - cfg.fromWetness));
  return Math.round(t / cfg.quantum) * cfg.quantum;
};

/** Paint changes for a wetness: {share, roughnessMul, clearcoatRoughness (target), envBoost}. Monotone. */
export const wetPaintFor = (wetness, cfg = W) => {
  const t = wetShareOf(wetness, cfg);
  return { share: t, roughnessMul: 1 + (cfg.roughnessMul - 1) * t, clearcoatRoughness: cfg.clearcoatRoughness, envBoost: 1 + (cfg.envBoost - 1) * t };
};

const keep = (material) => {
  if (!material.userData.ocDry) {
    material.userData.ocDry = { roughness: material.roughness, clearcoatRoughness: material.clearcoatRoughness, envMapIntensity: material.envMapIntensity ?? 1 };
  }
  return material.userData.ocDry;
};

/** Apply a wetPaintFor result to one material (MeshStandard or MeshPhysical), from its dry values. */
export const applyWetPaint = (material, paint) => {
  if (!material || !Number.isFinite(material.roughness)) return;
  const dry = keep(material);
  material.roughness = dry.roughness * paint.roughnessMul;
  if (Number.isFinite(dry.clearcoatRoughness)) material.clearcoatRoughness = dry.clearcoatRoughness + (Math.min(dry.clearcoatRoughness, paint.clearcoatRoughness) - dry.clearcoatRoughness) * paint.share;
  material.envMapIntensity = dry.envMapIntensity * paint.envBoost;
};

/** The paintable materials of a car object: painted and carbon bodywork (not tyres, glass or lamps). */
export const paintMaterialsOf = (object) => {
  const out = new Set();
  object.traverse((node) => {
    if (!node.isMesh || node.name === "rain-light" || node.name === "rain-light-own") return;
    const list = Array.isArray(node.material) ? node.material : [node.material];
    list.forEach((material) => {
      if (!material || material.transparent || material.transmission > 0) return;
      // Tyres stay matt rubber (roughness ≥ 0.85 in carModel.js and the GLBs' tyre materials).
      const rough = material.userData?.ocDry?.roughness ?? material.roughness;
      if (!Number.isFinite(rough) || rough >= 0.85) return;
      out.add(material);
    });
  });
  return [...out];
};

/** Put a set of materials back to their dry values. */
export const restoreDry = (materials) => {
  materials.forEach((material) => {
    const dry = material.userData.ocDry;
    if (!dry) return;
    material.roughness = dry.roughness;
    if (Number.isFinite(dry.clearcoatRoughness)) material.clearcoatRoughness = dry.clearcoatRoughness;
    material.envMapIntensity = dry.envMapIntensity;
  });
};
