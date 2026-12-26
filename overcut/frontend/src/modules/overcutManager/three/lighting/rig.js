/**
 * The light rig of the live view (VIEW-19 proposed; RF-3D-04, RF-SIM-11, RNF-02, RNF-05, RNF-07, SRS §6).
 *
 * One pure, deterministic function, `lightRigFor`, turns the moment of a session - the real sun and the
 * engine's clouds (three/sky.js lookAt), whether the circuit has floodlights that year, the engine's rain
 * rate and the quality level - into every light the scene needs: sun, floodlight key, sky (hemisphere),
 * reflections, haze, night sky, exposure key, grading, bloom, the lamps of the floodlights and the
 * brightness of spray and rain streaks. The view only applies it (lighting/applyLights.js, Race3D.js).
 *
 *   day/twilight/night   by the sun's elevation: dayWeight 0 at the end of civil twilight (−6°) and 1 at
 *                        +6°; nightWeight 1 below the end of nautical twilight (−12°). Definitions of the
 *                        twilights: US Naval Observatory, "Rise, Set, and Twilight Definitions".
 *   floodlights          only on the circuits and years of view-look.json lighting.floodlit (SRS §6): a
 *                        dusk race on a circuit without them (Sepang 2009) just gets dark. Their light is
 *                        constant in lux; relative to what the camera exposes for it is trackLux/dayLux by
 *                        day and all of it at night: max(trackLux/dayLux, 1 − dayWeight).
 *   key and fill         two directional lights, blended by the sun's and the floodlights' shares of the
 *                        light (keyFillOf): continuous when the floodlights overtake the sun (RNF-02).
 *   rain                 the engine's mm/h dims direct and sky light (lighting.rain.transmittanceByMmH);
 *                        the haze and the sky follow its share of a full rain (rainShareOf), never a
 *                        boolean, so the first drop does not jump the picture.
 *
 * Colours mix in linear light (mixHex). No clock and no Math.random: the same inputs give the same rig
 * (RNF-05). Every tunable number is in data/balance/view-look.json lighting (RNF-07); the colour of a black
 * body (Kang et al. 2002) and the sRGB transfer function (IEC 61966-2-1) are physics and stay here, as the
 * NOAA series do in sky.js.
 */

import LOOK from "../../data/balance/view-look.json";
import ATMOSPHERE from "../../data/balance/atmosphere.json";
import NIGHT from "../../data/balance/floodlights.json";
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
// sRGB transfer function (IEC 61966-2-1): code value 0..255 to linear light 0..1 and back.
const toLin = (c) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const toSrgb = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/**
 * Mix two sRGB hex colours in linear light (VIEW-19 review: lights add in linear, so half of each is the
 * mean of their linear values, not of their code values). Exactly `a` at t ≤ 0 and `b` at t ≥ 1.
 */
export const mixHex = (a, b, t) => {
  const k = clamp(finite(t) ? t : 0, 0, 1);
  if (k <= 0) return rgbToHex(hexToRgb(a));
  if (k >= 1) return rgbToHex(hexToRgb(b));
  const cb = hexToRgb(b);
  return rgbToHex(hexToRgb(a).map((c, i) => toSrgb(lerp(toLin(c), toLin(cb[i]), k))));
};

/** Scale an sRGB hex colour by a factor in linear light (so 0.5 is half the light, not half the code value). */
export const scaleHex = (hex, factor) => rgbToHex(hexToRgb(hex).map((c) => toSrgb(clamp(toLin(c) * Math.max(0, factor), 0, 1))));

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

// RF-3D-04. A custom grid from an earlier era can visit a modern venue.
// The lighting equipment belongs to the selected layout, not the cars.
export function raceLightingSite(circuitId, year, atlasId) {
  const installation = {
    155: ["marina-bay", 2023], 185: ["marina-bay", 2008], 186: ["marina-bay", 2013], 187: ["marina-bay", 2015], 157: ["lusail", 2021],
    159: ["jeddah", 2025], 160: ["las-vegas", 2025],
    221: ["yas-marina", 2021], 255: ["yas-marina", 2009], 223: ["bahrain", 2014], 257: ["bahrain", 2020],
  }[atlasId];
  const [id, layoutYear] = installation || [circuitId, year];
  return { circuitId:id, floodlit:floodlitFor(id, layoutYear) };
}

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

/** How much of a full rain look (exposure, grade, bloom, haze, sky) a rain rate is: 0 dry, 1 from lighting.rain.fullMmH. Continuous. */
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
 * has it (so a dusk race does not flip its shadows), else from lighting.flood.keyFallbackDir. Unit vector.
 */
const floodDirOf = (sun, cfg = L.flood) => {
  const el = (cfg.keyElevationDeg * Math.PI) / 180;
  const h = Math.hypot(sun?.x || 0, sun?.z || 0);
  const [fx, fz] = cfg.keyFallbackDir;
  const fh = Math.hypot(fx, fz) || 1;
  const ax = h > 1e-6 ? sun.x / h : fx / fh;
  const az = h > 1e-6 ? sun.z / h : fz / fh;
  return { x: ax * Math.cos(el), y: Math.sin(el), z: az * Math.cos(el) };
};

/** Normalised weighted sum of two unit directions; `a` when the sum vanishes. */
const blendDir = (a, b, wa, wb) => {
  const x = a.x * wa + b.x * wb;
  const y = a.y * wa + b.y * wb;
  const z = a.z * wa + b.z * wb;
  const n = Math.hypot(x, y, z);
  return n > 1e-9 ? { x: x / n, y: y / n, z: z / n } : { x: a.x, y: a.y, z: a.z };
};

/**
 * The two directional lights of the view from the sun (intensity S towards sunDir) and the floodlights
 * (F towards floodDir), continuous through the moment the floodlights overtake the sun (VIEW-19 review 4,
 * RNF-02). With the shares wS = S/(S+F), wF = 1 − wS: the key (the light that casts the shadow) has the
 * stronger's intensity max(S, F), the direction normalize(wS·sunDir + wF·floodDir) and the colour mixed
 * by wF; the fill has min(S, F), normalize(wF·sunDir + wS·floodDir) and the colour mixed by wS. At a share
 * of 1 that is exactly the sun or the floodlights; at the crossover key and fill coincide, so nothing
 * jumps. The shadow's opacity and radius mix the sun's and the floodlights' by the same shares (opacity 0
 * for a light that casts none). `from` names the stronger ("sun" on a tie); `sunShare`: the sun's share of
 * the weight of the light's direction.
 */
export const keyFillOf = ({ sun, sunDir, flood, floodDir, sunColour, floodColour, sunShadow, floodShadow }) => {
  const S = Math.max(0, finite(sun) ? sun : 0);
  const F = Math.max(0, finite(flood) ? flood : 0);
  const total = S + F;
  const wS = total > 0 ? S / total : 1;
  const wF = 1 - wS;
  const sunKeys = S >= F;
  const shadowOpacity = total > 0 ? wS * sunShadow.opacity + wF * floodShadow.opacity : 0;
  return {
    key: {
      from: sunKeys ? "sun" : "flood",
      sunShare: wS,
      dir: blendDir(sunDir, floodDir, wS, wF),
      colour: mixHex(sunColour, floodColour, wF),
      intensity: Math.max(S, F),
      // Applied as DirectionalLight.shadow.intensity: the light always casts (castShadow fixed, RNF-02).
      shadowOpacity,
      shadowRadius: wS * sunShadow.radius + wF * floodShadow.radius,
    },
    fill: {
      from: sunKeys ? "flood" : "sun",
      sunShare: wF,
      dir: blendDir(sunDir, floodDir, wF, wS),
      colour: mixHex(sunColour, floodColour, wS),
      intensity: Math.min(S, F),
    },
  };
};

/**
 * The key's and the fill's intensities with only the sun's light scaled by `sunLit` (a passing cloud,
 * cloudShadow.js): the sun is the key while it is the stronger, else the fill. Continuous at the crossover,
 * where key and fill share direction and colour.
 */
export const keyFillIntensitiesOf = (rig, sunLit = 1) => {
  const lit = finite(sunLit) ? Math.max(0, sunLit) : 1;
  if (rig.key.from === "sun") return { key: rig.key.intensity * lit, fill: rig.fill.intensity };
  return { key: rig.key.intensity, fill: rig.fill.intensity * lit };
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
  const dayWeight = dayWeightOf(elevation);
  const nightWeight = nightWeightOf(elevation);
  // transition.js rainAheadDim: the sky darkens ahead of rain the next lap brings.
  const dim = rainDimOf(rain) * (1 - clamp(finite(aheadDim) ? aheadDim : 0, 0, 1));
  const hemiDim = dim ** L.rain.hemiExponent;
  const rainShare = rainShareOf(rain);
  const floodOn = floodOnOf({ floodlit, elevationDeg: elevation });
  const floodWeight = floodWeightOf({ floodlit, elevationDeg: elevation, circuitId });
  const floodShare = clamp(floodWeight, 0, 1);
  const luxScale = trackLuxFor(circuitId) / L.flood.trackLux.default;
  const floodColour = floodColourFor(circuitId);
  const night = nightSkyFor(circuitId);
  const mix = L.mix;

  // The sun: sky.js (Meinel × Kasten–Czeplak) under the rain's transmittance.
  const light = look.light;
  const sunIntensity = Math.max(0, light.sunIntensity * dim);
  const sunDir = { x: look.sun.x, y: look.sun.y, z: look.sun.z };
  // The floodlights' key light, overhead.
  const floodIntensity = L.flood.keyIntensity * floodWeight * luxScale;
  const sh = L.shadow;
  const sunCasts = Boolean(light.castShadow) && sunIntensity > 0;
  const { key, fill } = keyFillOf({
    sun: sunIntensity,
    sunDir,
    flood: floodIntensity,
    floodDir: floodDirOf(look.sun),
    sunColour: light.sunColour,
    floodColour,
    sunShadow: { opacity: sunCasts ? light.shadowOpacity : 0, radius: light.shadowRadius },
    floodShadow: { opacity: floodIntensity > 0 ? sh.floodShadowOpacity : 0, radius: sh.floodShadowRadius },
  });

  // The sky's light: the day's from sky.js, fading through the twilights to a night sky, plus the floodlights' bounce.
  const skyShare = lerp(L.twilight.nightHemiShare.value, 1, dayWeight);
  const hemiIntensity = light.hemiIntensity * hemiDim * skyShare + L.flood.hemiGain * floodWeight * luxScale;
  // The floodlights tint the night sky's light by their weight (no step when they come on).
  const nightHemi = mixHex(night.hemiSky, floodColour, mix.nightHemiFlood * floodShare);
  const hemiSky = mixHex(nightHemi, light.hemiSkyColour, dayWeight);
  // The only ground colour of the sky light: the view applies it as it is (review 10).
  // A film of water reduces diffuse bounce even after rainfall stops. The road material
  // carries the directional reflection. Only the ground hemisphere is attenuated here.
  const ground = mixHex(night.hemiGround, sand ? mix.sandGround : light.hemiGroundColour, dayWeight);
  const hemiGround = look.film > 0 ? scaleHex(ground, 1 - ATMOSPHERE.wetGroundLoss * clamp(look.film, 0, 1)) : ground;

  // The air: the day's haze, the night's (lit by the floodlights by their weight) and the rain's by its share
  // of a full rain (review 9: no jump at the first 0.05 mm/h).
  const dayHaze = mixHex(hazeColourFor(haze, cloud), rainHaze.day, rainShare);
  const air = NIGHT.air;
  const spill = mixHex(air.mist, night.glow, air.cloudTint);
  const localHaze = mixHex(night.floodHaze, spill, air.fogShare * (night.spillGain ?? 1) * (1 + cloud));
  const rainTint = mixHex(rainHaze.night, night.wetAir ?? air.wetAir, air.mistInRain * floodShare);
  const nightHaze = mixHex(mixHex(night.haze, localHaze, floodShare), rainTint, rainShare);
  const fogColour = mixHex(nightHaze, dayHaze, dayWeight);

  // The sky above: Preetham dome by day; a night dome over it as the day goes (top/horizon of the twilight → the night).
  // The warm belt disappears below the civil horizon even if the sun
  // has yet to reach nautical twilight. An overcast sky hides it sooner.
  // Broadcast exposure favours the track. Over the desert the twilight
  // belt fades earlier than the astronomical end of nautical twilight.
  const twilightEnd = smoothstep(0, -(night.duskEndDeg ?? L.twilight.nightBelowDeg), -elevation);
  const afterglow = (1 - twilightEnd) * (1 - air.overcastSunsetLoss * cloud * cloud);
  const skyTop = mixHex(night.top, night.twilightTop, afterglow);
  const skyHorizon = mixHex(night.horizon, night.twilightHorizon, afterglow * afterglow);
  const sky = {
    domeVisible: dayWeight > 0,
    nightAlpha: 1 - dayWeight,
    afterglow,
    top: mixHex(skyTop, rainHaze.night, rainShare * mix.skyRainShare),
    horizon: mixHex(skyHorizon, rainHaze.night, rainShare * mix.skyRainShare),
    glow: mixHex(night.glow, floodColour, mix.skyGlowFlood * floodShare * (1 - nightWeight)),
    glowStrength: (night.spillGain ?? 1) * Math.max(floodWeight, nightWeight * mix.nightGlowShare),
    glowHeightDeg: night.glowHeightDeg,
    // Urban light caught locally by a low cloud deck is independent
    // of the distant haze. The open desert uses the same gain for both.
    cloudGain: night.cloudGain ?? night.spillGain ?? 1,
    duskMist: night.duskMist ?? air.duskMist,
    starVisibility: night.starVisibility ?? 1,
  };

  // The looks' weights drive the exposure key, the grade and the bloom.
  const weights = conditionWeightsOf({ dayWeight, nightWeight, rainShare });
  const nightShare = Math.max(1 - dayWeight, floodWeight);
  const bloomOn = bloomActiveFor(quality, nightShare);
  const bs = L.bloom.strength;
  const bloomStrength = lerp(lerp(bs.day, bs.rain, rainShare), bs.night, nightShare);

  // Reflections: the sky's environment, dimmer at night, stronger on a wet day.
  const env = L.env;
  const wetNight = Math.max(look.film || 0, rainShare) * floodShare;
  const envIntensity = lerp(env.intensityNight * (1 + air.wetReflectionGain * wetNight),
    lerp(env.intensityDay, env.intensityRain, rainShare), dayWeight);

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
    film: clamp(look.film || 0, 0, 1),
    rainMmH: rain,
    rainShare,
    dayWeight,
    nightWeight,
    floodWeight,
    floodOn,
    mode: dayWeight >= 1 ? "day" : nightWeight >= 1 ? "night" : "twilight",
    sun: { intensity: sunIntensity, colour: light.sunColour, dir: sunDir },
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
export const shadowSetupFor = (quality = "medium", cfg = L.shadow) => ({
  mapSize: cfg.mapSize[quality] ?? cfg.mapSize.medium,
  boxM: cfg.boxM[quality] ?? cfg.boxM.medium,
  assetCasters: Boolean(cfg.assetCasters[quality]),
  assetCasterMinSizeM: cfg.assetCasterMinSizeM,
  assetCasterMinHeightM: cfg.assetCasterMinHeightM,
  assetCasterMinAspect: cfg.assetCasterMinAspect,
  assetCasterMaxSpanM: cfg.assetCasterMaxSpanM,
  assetCasterReceivers: cfg.assetCasterReceivers,
  assetCasterStanding: cfg.assetCasterStanding,
});

const nameHas = (name, words) => words.some((word) => name.includes(word));

/** A material name without its numbered copies ("monitorstation_cats_013_45" → "monitorstation_cats"). */
export const materialStemOf = (name) => String(name || "").toLowerCase().replace(/([._-]\d+)+$/, "");

/**
 * The stems that name an atlas, not a thing: a GLB merged by texture atlas calls dozens of whole-circuit
 * batches after its first object ("building5_1" … "building5_90"), so a stem shared by more than
 * lighting.shadow.assetCasterNameMaxRepeat materials says nothing of what they are (the box decides).
 */
export const atlasStemsOf = (names, cfg = L.shadow) => {
  const counts = new Map();
  names.forEach((name) => {
    const stem = materialStemOf(name);
    counts.set(stem, (counts.get(stem) || 0) + 1);
  });
  return new Set([...counts].filter(([, n]) => n > cfg.assetCasterNameMaxRepeat).map(([stem]) => stem));
};

/**
 * Whether a GLB circuit mesh of world size {x, y, z} (its bounding box, metres) and material name casts a
 * shadow in a quality that allows asset casters (VIEW-19 review 6, RNF-02/RNF-03). The GLBs batch their
 * meshes by material across the whole circuit, so the box alone cannot tell a grandstand from the asphalt:
 *   1. a receiver by its material's name (lighting.shadow.assetCasterReceivers: asphalt, grass, kerbs,
 *      lines, walls, barriers…) never casts;
 *   2. a standing structure by name (assetCasterStanding: stands, bridges, buildings, garages…) casts when
 *      it is big enough (a side ≥ assetCasterMinSizeM) and at least assetCasterMinHeightM tall;
 *   3. with no telling name, the box: big enough, tall enough, not flatter than assetCasterMinAspect (height
 *      over the longest horizontal side) and not wider than assetCasterMaxSpanM (a terrain or a
 *      whole-circuit batch of everything).
 */
export const assetCastsShadow = (size, setup = shadowSetupFor("high"), materialName = "") => {
  if (!size || !setup.assetCasters) return false;
  const name = String(materialName || "").toLowerCase();
  if (name && nameHas(name, setup.assetCasterReceivers || [])) return false;
  const span = Math.max(size.x, size.z);
  if (Math.max(span, size.y) < setup.assetCasterMinSizeM) return false;
  if (size.y < setup.assetCasterMinHeightM) return false;
  if (name && nameHas(name, setup.assetCasterStanding || [])) return true;
  if (span > setup.assetCasterMaxSpanM) return false;
  return span <= 0 || size.y / span >= setup.assetCasterMinAspect;
};
