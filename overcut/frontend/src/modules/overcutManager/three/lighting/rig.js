/**
 * The light rig of the live view (VIEW-19 proposed; RF-3D-04, RF-SIM-11, RNF-02, RNF-05, RNF-07, SRS §6).
 *
 * One pure, deterministic function, `lightRigFor`, turns the moment of a session - the real sun and the
 * engine's clouds (three/sky.js lookAt), whether the circuit has floodlights that year, the engine's rain
 * rate and the quality level - into every light the scene needs: sun, floodlight key, sky (hemisphere),
 * reflections, haze, night sky, exposure key, grading, bloom, the lamps of the floodlights and the
 * brightness of spray and rain streaks. The view only applies it (trackScene.js applyRig, Race3D.js).
 *
 *   day/twilight/night   by the sun's elevation: dayWeight 0 at the end of civil twilight (−6°) and 1 at
 *                        +6°; nightWeight 1 below the end of nautical twilight (−12°). Definitions of the
 *                        twilights: US Naval Observatory, "Rise, Set, and Twilight Definitions".
 *   floodlights          only on the circuits and years of view-look.json lighting.floodlit (SRS §6): a
 *                        dusk race on a circuit without them (Sepang 2009) just gets dark. Their light is
 *                        constant in lux; relative to what the camera exposes for it is trackLux/dayLux by
 *                        day and all of it at night: max(trackLux/dayLux, 1 − dayWeight).
 *   rain                 the engine's mm/h dims direct and sky light (lighting.rain.transmittanceByMmH):
 *                        drizzle and a storm no longer share the light of "overcast".
 *
 * No clock and no Math.random: the same inputs give the same rig (RNF-05). Every tunable number is in
 * data/balance/view-look.json lighting (RNF-07); the colour of a black body (Kang et al. 2002) is physics
 * and stays here, as the NOAA series do in sky.js.
 */

import LOOK from "../../data/balance/view-look.json";
import { hazeColourFor } from "../sky";

export const LIGHTING = LOOK.lighting;
const L = LIGHTING;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const finite = (v) => Number.isFinite(v);

/** Hermite smoothstep of x between a and b (0 below a, 1 above b). */
export const smoothstep = (a, b, x) => {
  if (b === a) return x < a ? 0 : 1;
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// ------------------------------------------------------------------ colour helpers (sRGB hex)

const hexToRgb = (hex) => {
  const n = parseInt(String(hex).slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = (rgb) => `#${rgb.map((c) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, "0")).join("")}`;
/** Mix two sRGB hex colours (in sRGB, as the rest of the view's tables). */
export const mixHex = (a, b, t) => {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbToHex(ca.map((c, k) => lerp(c, cb[k], clamp(t, 0, 1))));
};
/** Scale an sRGB hex colour by a factor in linear light (so 0.5 is half the light, not half the code value). */
export const scaleHex = (hex, factor) => {
  const toLin = (c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const toSrgb = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  return rgbToHex(hexToRgb(hex).map((c) => toSrgb(clamp(toLin(c) * Math.max(0, factor), 0, 1))));
};

/**
 * The colour of a black body at `kelvin` as an sRGB hex, brightest channel at 1. Planckian locus in CIE
 * 1931 xy by the cubic fit of Kang, Moon, Hong, Lee, Cho and Kim, "Design of advanced color temperature
 * control system for HDTV applications", J. Korean Physical Society 41 (2002), valid 1667–25000 K;
 * xy → XYZ (Y = 1) → linear sRGB (IEC 61966-2-1 matrix) → normalised and encoded.
 */
export const kelvinToRgb = (kelvin) => {
  const T = clamp(Number.isFinite(kelvin) ? kelvin : 6500, 1667, 25000);
  const x =
    T <= 4000
      ? -0.2661239e9 / T ** 3 - 0.2343589e6 / T ** 2 + 0.8776956e3 / T + 0.17991
      : -3.0258469e9 / T ** 3 + 2.1070379e6 / T ** 2 + 0.2226347e3 / T + 0.24039;
  const y =
    T <= 2222
      ? -1.1063814 * x ** 3 - 1.3481102 * x ** 2 + 2.18555832 * x - 0.20219683
      : T <= 4000
        ? -0.9549476 * x ** 3 - 1.37418593 * x ** 2 + 2.09137015 * x - 0.16748867
        : 3.081758 * x ** 3 - 5.8733867 * x ** 2 + 3.75112997 * x - 0.37001483;
  const X = x / y;
  const Y = 1;
  const Z = (1 - x - y) / y;
  const lin = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z].map((c) => Math.max(0, c));
  const top = Math.max(...lin) || 1;
  const enc = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  return rgbToHex(lin.map((c) => 255 * enc(c / top)));
};

// ------------------------------------------------------------------ day, night, floodlights, rain

/** 0 at the end of civil twilight (lighting.twilight.dayFromDeg) or below, 1 from dayFullDeg up. Monotone. */
export const dayWeightOf = (elevationDeg, cfg = L.twilight) => (finite(elevationDeg) ? smoothstep(cfg.dayFromDeg, cfg.dayFullDeg, elevationDeg) : 1);

/** 1 below the end of nautical twilight (nightBelowDeg), 0 from the end of civil twilight up. Monotone. */
export const nightWeightOf = (elevationDeg, cfg = L.twilight) => (finite(elevationDeg) ? 1 - smoothstep(cfg.nightBelowDeg, cfg.dayFromDeg, elevationDeg) : 0);

/** The lighting.floodlit entry of a circuit (f1db id) in a season, or null: no floodlights there that year (SRS §6). */
export const floodlitEntryFor = (circuitId, year, cfg = L.floodlit) => {
  if (!circuitId || !finite(year)) return null;
  return cfg.circuits.find((entry) => entry.circuitId === circuitId && year >= entry.from && (entry.to === null || year <= entry.to)) || null;
};

/** Whether a circuit had floodlights in a season. */
export const floodlitFor = (circuitId, year, cfg = L.floodlit) => Boolean(floodlitEntryFor(circuitId, year, cfg));

/** Whether the lamps are lit: a floodlit circuit, in every session (alwaysOnSessions) or once the sun is below onBelowDeg. */
export const floodOnOf = ({ floodlit = false, elevationDeg } = {}, cfg = L) => {
  if (!floodlit) return false;
  if (cfg.floodlit.alwaysOnSessions) return true;
  return !finite(elevationDeg) || elevationDeg <= cfg.flood.onBelowDeg;
};

/**
 * The share of the floodlights' light in the picture, 0..1: 0 without floodlights or with the lamps off;
 * otherwise max(trackLux/dayLux, 1 − dayWeight) (the lamps' lux are constant, the camera exposes for the sky).
 * Never decreasing as the sun sets.
 */
export const floodWeightOf = ({ floodlit = false, elevationDeg, circuitId = null } = {}, cfg = L) => {
  if (!floodOnOf({ floodlit, elevationDeg }, cfg)) return 0;
  const ratio = clamp(trackLuxFor(circuitId, cfg) / cfg.flood.dayLux, 0, 1);
  return Math.max(ratio, 1 - dayWeightOf(elevationDeg, cfg.twilight));
};

/** The lux on track of a circuit's floodlights (lighting.flood.trackLux, NV). */
export const trackLuxFor = (circuitId, cfg = L) => cfg.flood.trackLux.byCircuit[circuitId] ?? cfg.flood.trackLux.default;

/** The floodlights' colour (lighting.flood.colourK, NV) as sRGB hex. */
export const floodColourFor = (circuitId, cfg = L) => kelvinToRgb(cfg.flood.colourK.byCircuit[circuitId] ?? cfg.flood.colourK.default);

/** Transmittance of light under the rain of `rainMmH` (lighting.rain.transmittanceByMmH, pending). Monotone, 1 when dry. */
export const rainDimOf = (rainMmH, table = L.rain.transmittanceByMmH) => {
  const r = finite(rainMmH) ? Math.max(0, rainMmH) : 0;
  if (r <= table[0].mmH) return table[0].t;
  for (let k = 1; k < table.length; k += 1) {
    if (r <= table[k].mmH) {
      const a = table[k - 1];
      const b = table[k];
      return lerp(a.t, b.t, (r - a.mmH) / (b.mmH - a.mmH));
    }
  }
  return table[table.length - 1].t;
};

/** How much of a full rain look (exposure, grade, bloom) a rain rate is: 0 dry, 1 from lighting.rain.fullMmH. */
export const rainShareOf = (rainMmH, cfg = L.rain) => clamp((finite(rainMmH) ? rainMmH : 0) / cfg.fullMmH, 0, 1);

/** The weights of the four looks (day, twilight, night, rain) for a moment; they sum to 1. */
export const conditionWeightsOf = ({ dayWeight = 1, nightWeight = 0, rainShare = 0 } = {}) => {
  const night = clamp(nightWeight, 0, 1);
  const day = (1 - night) * clamp(dayWeight, 0, 1);
  const twilight = Math.max(0, 1 - night - day);
  // The rain takes its share of the daylight look (a wet night is still a night).
  const rain = day * clamp(rainShare, 0, 1);
  return { day: day - rain, twilight, night, rain };
};

/**
 * The exposure key (mean grey the auto exposure aims at) for the condition weights. Under floodlights
 * (floodWeight) the camera exposes the dusk and the night for the lit track: their keys move to `floodlit`.
 */
export const exposureKeyOf = (weights, cfg = L.exposureKey, floodWeight = 0) => {
  const f = Math.min(1, Math.max(0, Number.isFinite(floodWeight) ? floodWeight : 0));
  return weights.day * cfg.day + weights.twilight * lerp(cfg.twilight, cfg.floodlit, f) + weights.night * lerp(cfg.night, cfg.floodlit, f) + weights.rain * cfg.rain;
};

/** The grading of the condition weights: lighting.grade.profiles mixed. */
export const gradeProfileOf = (weights, cfg = L.grade.profiles) => {
  const keys = ["lift", "gamma", "saturation", "temperature", "tint"];
  const out = {};
  keys.forEach((key) => {
    out[key] = weights.day * cfg.day[key] + weights.twilight * cfg.twilight[key] + weights.night * cfg.night[key] + weights.rain * cfg.rain[key];
  });
  return out;
};

/** Whether the bloom pass runs at a quality level for this night share (lighting.bloom.byQuality). */
export const bloomActiveFor = (quality = "medium", nightShare = 0, cfg = L.bloom) => {
  const mode = cfg.byQuality[quality] ?? cfg.byQuality.medium;
  if (mode === "always") return true;
  if (mode === "night") return nightShare >= cfg.nightFrom;
  return false;
};

/** The night sky of a circuit (lighting.nightSky with its byCircuit overrides). */
export const nightSkyFor = (circuitId, cfg = L.nightSky) => ({ ...cfg, ...(cfg.byCircuit[circuitId] || {}) });

/**
 * Direction towards the floodlights' key light: high above, from the side of the sun's azimuth as the scene
 * has it (so a dusk race does not flip its shadows), else from the scene's south. Unit vector.
 */
const floodDirOf = (sun, cfg = L.flood) => {
  const el = (cfg.keyElevationDeg * Math.PI) / 180;
  const h = Math.hypot(sun?.x || 0, sun?.z || 0);
  const ax = h > 1e-6 ? sun.x / h : 0.6;
  const az = h > 1e-6 ? sun.z / h : 0.8;
  return { x: ax * Math.cos(el), y: Math.sin(el), z: az * Math.cos(el) };
};

/**
 * Every light of a moment. `look` is three/sky.js lookAt (null → null: the view keeps its fixed light).
 *   floodlit   floodlitFor(circuitId, year)
 *   rainMmH    the engine's rain rate (snapshot.weather.rainRate), 0 when dry
 *   quality    "low" | "medium" | "high"
 *   circuitId  f1db id (lamp colour, lux, night sky)
 *   haze       the place's haze colour (biome.haze) for the day's air
 *   rainHaze   the rain's haze colours {day, night} (view-look.json rain.hookup.haze)
 *   sand       a sandy place (the sky light's ground colour)
 *   aheadDim   transition.js rainAheadDim (0 without a transition)
 * Returns a plain object of numbers and hex colours (see lighting.test.js for the invariants).
 */
export const lightRigFor = ({ look, floodlit = false, rainMmH = 0, quality = "medium", circuitId = null, haze = LOOK.sky.hemi.overcastSky.value, rainHaze = LOOK.rain.hookup.haze, sand = false, aheadDim = 0 } = {}) => {
  if (!look || !look.sun || !look.light) return null;
  const elevation = look.sun.elevationDeg;
  const cloud = clamp(finite(look.cloud) ? look.cloud : 0, 0, 1);
  const rain = finite(rainMmH) ? Math.max(0, rainMmH) : 0;
  const raining = rain > 0;
  const dayWeight = dayWeightOf(elevation);
  const nightWeight = nightWeightOf(elevation);
  // transition.js rainAheadDim: the sky darkens ahead of rain the next lap brings.
  const dim = rainDimOf(rain) * (1 - clamp(finite(aheadDim) ? aheadDim : 0, 0, 1));
  const hemiDim = dim ** L.rain.hemiExponent;
  const rainShare = rainShareOf(rain);
  const floodOn = floodOnOf({ floodlit, elevationDeg: elevation });
  const floodWeight = floodWeightOf({ floodlit, elevationDeg: elevation, circuitId });
  const luxScale = trackLuxFor(circuitId) / L.flood.trackLux.default;
  const floodColour = floodColourFor(circuitId);
  const night = nightSkyFor(circuitId);

  // The sun: sky.js (Meinel × Kasten–Czeplak) under the rain's transmittance.
  const light = look.light;
  const sunIntensity = Math.max(0, light.sunIntensity * dim);
  // The floodlights' key light, overhead.
  const floodIntensity = L.flood.keyIntensity * floodWeight * luxScale;
  const sunKeys = sunIntensity >= floodIntensity;
  const sh = L.shadow;
  const key = sunKeys
    ? { from: "sun", dir: { x: look.sun.x, y: look.sun.y, z: look.sun.z }, colour: light.sunColour, intensity: sunIntensity, castShadow: Boolean(light.castShadow) && sunIntensity > 0, shadowOpacity: light.shadowOpacity, shadowRadius: light.shadowRadius }
    : { from: "flood", dir: floodDirOf(look.sun), colour: floodColour, intensity: floodIntensity, castShadow: floodIntensity > 0, shadowOpacity: sh.floodShadowOpacity, shadowRadius: sh.floodShadowRadius };
  const fill = sunKeys
    ? { from: "flood", dir: floodDirOf(look.sun), colour: floodColour, intensity: floodIntensity }
    : { from: "sun", dir: { x: look.sun.x, y: look.sun.y, z: look.sun.z }, colour: light.sunColour, intensity: sunIntensity };

  // The sky's light: the day's from sky.js, fading through the twilights to a night sky, plus the floodlights' bounce.
  const skyShare = lerp(L.twilight.nightHemiShare.value, 1, dayWeight);
  const hemiIntensity = light.hemiIntensity * hemiDim * skyShare + L.flood.hemiGain * floodWeight * luxScale;
  const nightHemi = floodWeight > 0 ? mixHex(night.hemiSky, floodColour, 0.5) : night.hemiSky;
  const hemiSky = mixHex(nightHemi, light.hemiSkyColour, dayWeight);
  const hemiGround = mixHex(night.hemiGround, sand ? "#8a7550" : light.hemiGroundColour, dayWeight);

  // The air: the day's haze, the night's (lit by the floodlights when there are any), the rain's.
  const dayHaze = raining ? rainHaze.day : hazeColourFor(haze, cloud);
  const nightHaze = raining ? rainHaze.night : floodWeight > 0 ? night.floodHaze : night.haze;
  const fogColour = mixHex(nightHaze, dayHaze, dayWeight);

  // The sky above: Preetham dome by day; a night dome over it as the day goes (top/horizon of the twilight → the night).
  const skyTop = mixHex(night.twilightTop, night.top, nightWeight);
  const skyHorizon = mixHex(night.twilightHorizon, night.horizon, nightWeight);
  const skyRain = raining ? rainShare : 0;
  const sky = {
    domeVisible: dayWeight > 0,
    nightAlpha: 1 - dayWeight,
    top: mixHex(skyTop, rainHaze.night, skyRain * 0.5),
    horizon: mixHex(skyHorizon, rainHaze.night, skyRain * 0.5),
    glow: floodWeight > 0 ? mixHex(night.glow, floodColour, 0.25) : night.glow,
    glowStrength: Math.max(floodWeight, nightWeight * 0.4),
    glowHeightDeg: night.glowHeightDeg,
  };

  // The looks' weights drive the exposure key, the grade and the bloom.
  const weights = conditionWeightsOf({ dayWeight, nightWeight, rainShare });
  const nightShare = Math.max(1 - dayWeight, floodWeight);
  const bloomOn = bloomActiveFor(quality, nightShare);
  const bs = L.bloom.strength;
  const bloomStrength = lerp(lerp(bs.day, bs.rain, rainShare), bs.night, nightShare);

  // Reflections: the sky's environment, dimmer at night, stronger on a wet day.
  const env = L.env;
  const envIntensity = lerp(env.intensityNight, lerp(env.intensityDay, env.intensityRain, rainShare), dayWeight);

  // Spray and streaks lit by the scene: sun on them, the sky and the floodlights over a full sunny day.
  const ref = LOOK.sky.sun.intensityMax + LOOK.sky.hemi.intensity;
  const pl = L.particles;
  const lit = sunIntensity * Math.max(0, look.sun.y) + hemiIntensity + floodIntensity;
  const lum = clamp(lit / ref, pl.minLum, pl.maxLum);
  const tint = mixHex(pl.nightTint, "#ffffff", dayWeight);

  // The floodlights' lamps and the point lights by the car on air.
  const fl = L.flood;
  const pointCount = floodlit ? fl.pointLights[quality] ?? fl.pointLights.medium : 0;

  return {
    elevationDeg: elevation,
    cloud,
    rainMmH: rain,
    dayWeight,
    nightWeight,
    floodWeight,
    floodOn,
    mode: dayWeight >= 1 ? "day" : nightWeight >= 1 ? "night" : "twilight",
    sun: { intensity: sunIntensity, colour: light.sunColour },
    key,
    fill,
    hemi: { sky: hemiSky, ground: hemiGround, intensity: hemiIntensity },
    flood: { on: floodOn, weight: floodWeight, colour: floodColour, keyIntensity: floodIntensity, headEmissive: floodOn ? fl.headEmissive : 0, pointCount, pointIntensity: fl.pointIntensity * floodWeight * luxScale, pointDistanceM: fl.pointDistanceM, pointDecay: fl.pointDecay },
    env: { intensity: envIntensity, mode: floodOn && dayWeight < 1 ? "night" : "day" },
    fog: { colour: fogColour },
    sky,
    exposureKey: exposureKeyOf(weights, L.exposureKey, floodWeight),
    grade: gradeProfileOf(weights),
    weights,
    bloom: { enabled: bloomOn, strength: bloomOn ? bloomStrength : 0, threshold: L.bloom.threshold, radius: L.bloom.radius },
    particles: { lum, spray: scaleHex(mixHex(tint, LOOK.rain.spray.colour, 0.5), lum), streak: scaleHex(mixHex(tint, pl.streakColour, 0.5), lum) },
    shadow: { mapSize: sh.mapSize[quality] ?? sh.mapSize.medium, boxM: sh.boxM[quality] ?? sh.boxM.medium },
    cityLights: 1 - dayWeight,
  };
};

/** Shadow map size and box for a quality level (lighting.shadow), for the renderer set-up. */
export const shadowSetupFor = (quality = "medium", cfg = L.shadow) => ({ mapSize: cfg.mapSize[quality] ?? cfg.mapSize.medium, boxM: cfg.boxM[quality] ?? cfg.boxM.medium, assetCasters: Boolean(cfg.assetCasters[quality]), assetCasterMinSizeM: cfg.assetCasterMinSizeM });
