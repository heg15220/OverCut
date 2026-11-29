/**
 * Wet cars (VIEW-19 proposed; RF-3D-04, RF-SIM-11, RNF-02, RNF-07, SRS 3.3).
 *
 * Under rain a car's paint and carbon turn glossier: lower roughness, a sharper clearcoat and a stronger
 * reflection of the sky (view-look.json lighting.wetCar, pending of FOM frames). Only those three change,
 * never the colour or the map, so a CC BY-ND model (allowRecolor false, SRS 3.3) is never recoloured. The
 * wetness is the engine's (engine/weather wetnessOfDepth of the line's water, or snapshot.weather.wetness).
 *
 * The reflection has to reach the shader (review 2). In three r170 a MeshStandardMaterial with envMap null
 * under a scene.environment gets its envMapIntensity uniform overwritten with scene.environmentIntensity on
 * every draw (WebGLRenderer.js setProgram, "material.envMap === null && scene.environment !== null"), so
 * setting material.envMapIntensity alone does nothing. Here each paint material gets the scene's own
 * environment texture as its explicit envMap (the same texture: three's program cache key and cube-UV
 * texture are the same, so no recompile) and envMapIntensity = scene.environmentIntensity × envBoost, which
 * WebGLMaterials.refreshUniformsStandard then uploads. The clearcoat's amount never crosses 0 (that would
 * add or drop the CLEARCOAT define and recompile); only clearcoatRoughness moves.
 *
 * The materials can be shared (a livery's materials are cached per team in carModel.js; a GLB's are the
 * loader's, and a car's LOD swap brings new ones): every change is made from the dry values kept on the
 * material, so it is idempotent, and `createWetPaint` keeps every material it ever touched in the view so
 * `restore` puts them all back - the old LOD's too - when the race view closes (the showroom then sees
 * them dry).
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
    material.userData.ocDry = { roughness: material.roughness, clearcoatRoughness: material.clearcoatRoughness, envMap: material.envMap ?? null, envMapIntensity: material.envMapIntensity ?? 1 };
  }
  return material.userData.ocDry;
};

/**
 * The environment intensity a material's shader receives in three r170 under `scene` (pure mirror of
 * WebGLRenderer.js setProgram and WebGLMaterials.refreshUniformsStandard): scene.environmentIntensity when
 * it is a MeshStandardMaterial with envMap null and the scene has an environment, else its own
 * envMapIntensity when it has an envMap, else 0 (no reflection at all).
 */
export const envIntensitySeenBy = (material, scene) => {
  if (!material) return 0;
  if (material.isMeshStandardMaterial && !material.envMap && scene?.environment) return scene.environmentIntensity ?? 1;
  return material.envMap ? material.envMapIntensity : 0;
};

/**
 * Apply a wetPaintFor result to one material (MeshStandard or MeshPhysical), from its dry values. `env`:
 * the scene's {map: scene.environment, intensity: scene.environmentIntensity}; with a map, a material that
 * reflected the scene's environment gets it explicitly with the boosted intensity (see the header); a
 * material with its own envMap keeps it and boosts its own intensity.
 */
export const applyWetPaint = (material, paint, env = null) => {
  if (!material || !Number.isFinite(material.roughness)) return;
  const dry = keep(material);
  material.roughness = dry.roughness * paint.roughnessMul;
  if (Number.isFinite(dry.clearcoatRoughness)) material.clearcoatRoughness = dry.clearcoatRoughness + (Math.min(dry.clearcoatRoughness, paint.clearcoatRoughness) - dry.clearcoatRoughness) * paint.share;
  if (dry.envMap) material.envMapIntensity = dry.envMapIntensity * paint.envBoost;
  else if (env?.map) {
    material.envMap = env.map;
    material.envMapIntensity = (Number.isFinite(env.intensity) ? env.intensity : 1) * paint.envBoost;
  } else material.envMapIntensity = dry.envMapIntensity * paint.envBoost;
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

/** Put a set of materials back to their dry values (envMap included). */
export const restoreDry = (materials) => {
  materials.forEach((material) => {
    const dry = material.userData.ocDry;
    if (!dry) return;
    material.roughness = dry.roughness;
    if (Number.isFinite(dry.clearcoatRoughness)) material.clearcoatRoughness = dry.clearcoatRoughness;
    material.envMap = dry.envMap;
    material.envMapIntensity = dry.envMapIntensity;
    delete material.userData.ocDry;
  });
};

/**
 * The wet paint of a whole view: `{track(materials), update(paint, env), restore(), size()}`. `track` adds
 * the materials of a car (and, after a LOD swap, its new ones); `update` applies a wetPaintFor result and the
 * scene's environment to every tracked material when either changed or new materials came; `restore` puts
 * every material ever tracked back to dry (the old LODs' too) and forgets them.
 */
export const createWetPaint = () => {
  const all = new Set();
  let last = null;
  let dirty = false;
  return {
    track: (materials) => {
      materials.forEach((material) => {
        if (!all.has(material)) {
          all.add(material);
          dirty = true;
        }
      });
    },
    update: (paint, env = null) => {
      const map = env?.map ?? null;
      const intensity = env?.intensity ?? null;
      if (!dirty && last && last.share === paint.share && last.map === map && last.intensity === intensity) return false;
      all.forEach((material) => applyWetPaint(material, paint, env));
      last = { share: paint.share, map, intensity };
      dirty = false;
      return true;
    },
    restore: () => {
      restoreDry([...all]);
      all.clear();
      last = null;
    },
    size: () => all.size,
  };
};
