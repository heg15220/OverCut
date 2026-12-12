/**
 * Rain fog and rain streaks (VIEW-07 modules, LOOK-C2; RF-SIM-11, RF-3D-04, RNF-05, RNF-07).
 *
 * Fog: extinction coefficients add (Koschmieder: β = 3,912 / visibility), so the rain's β from
 * rain.fog.visibilityKmByRainMmH (interpolated in β, 0 without rain, proportional past the last row) is
 * summed to the haze of sky.js fogDensityFor(humidity) and clamped like it (view-look.json fog). The rain
 * rate is the engine's snapshot.weather.rainRate (mm/h); the view computes no weather.
 *
 * Streaks: two nested, world-locked periodic volumes. The camera moves through the drops. Direction
 * and apparent length use wind relative to the camera during the shutter interval. The rate grows
 * the same prefix of the seeded population and raises its opacity once we reach the particle budget.
 */

import LOOK from "../../data/balance/view-look.json";
import PRECIP from "../../data/balance/precipitation.json";
import { fogDensityFor } from "../sky";
import { hash01x2, mix32 } from "./seeded";

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const finite = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);

/** Extinction coefficient (1/m) of the rain alone at `mmH`. */
export const rainExtinctionOf = (mmH, cfg = LOOK.rain.fog, k = LOOK.fog.koschmieder) => {
  const rate = Math.max(0, finite(mmH));
  if (!(rate > 0)) return 0;
  const rows = cfg.visibilityKmByRainMmH;
  const beta = (row) => k / (row.km * 1000);
  if (rate <= rows[0].mmH) return beta(rows[0]) * (rate / rows[0].mmH);
  for (let i = 1; i < rows.length; i += 1) {
    if (rate <= rows[i].mmH) {
      const t = (rate - rows[i - 1].mmH) / (rows[i].mmH - rows[i - 1].mmH);
      return beta(rows[i - 1]) + (beta(rows[i]) - beta(rows[i - 1])) * t;
    }
  }
  const last = rows[rows.length - 1];
  return beta(last) * (rate / last.mmH);
};

/** Fog density of haze plus rain (same convention and limits as sky.js fogDensityFor). */
export const rainFogDensity = ({ humidity = 50, rainMmH = 0 } = {}) => {
  const { minDensity, maxDensity } = LOOK.fog;
  return clamp(fogDensityFor(humidity) + rainExtinctionOf(rainMmH), minDensity, maxDensity);
};

/** Contrast left at `metres` with a FogExp2 of `density`, as three.js draws it: exp(−(ρ·d)²). */
export const renderedContrastAt = (density, metres) => Math.exp(-((density * metres) ** 2));

/** How many streaks are drawn at a rain rate and quality level. */
export const streakCountFor = (rainMmH, quality = "medium", cfg = LOOK.rain.streaks) => {
  const total = cfg.count[quality] ?? cfg.count.medium;
  const rate = Math.max(0, finite(rainMmH));
  if (!(rate > 0)) return 0;
  return Math.max(1, Math.round(total * clamp(rate / cfg.countAtMmH, 0, 1)));
};

const RAIN = PRECIP.rain;
/** Atlas et al. approximation at sea level, bounded to its published diameter interval. */
export const terminalSpeed = (mm) =>
  RAIN.terminalMps - RAIN.deltaMps * Math.exp(-RAIN.decayPerMm * clamp(finite(mm), 0.6, 5.8));

// Nearest periodic copy of a world point. Re-centering the camera does not translate the rain.
const nearest = (v, centre, box) => v - box * Math.floor((v - centre) / box + 0.5);

/** Reuses both position and optional RGBA buffers. Without live inputs, retain the old 2 mm calibration. */
export const streakPositions = ({
  seed, t, count, centre = { x: 0, y: 0, z: 0 }, cfg = LOOK.rain.streaks, out = null,
  colors = null, rainRate = null, radar = null, speedMps = 0, heading = 0,
}) => {
  const array = out && out.length >= count * 6 ? out : new Float32Array(Math.max(0, count) * 6);
  const live = Number.isFinite(rainRate) || radar != null || speedMps > 0;
  const windX = finite(radar?.windX);
  const windZ = finite(radar?.windY);
  const speed = Math.max(0, finite(speedMps));
  const relativeX = windX - speed * Math.cos(finite(heading));
  const relativeZ = windZ - speed * Math.sin(finite(heading));
  const shutter = live ? RAIN.shutterSec + (RAIN.onboardShutterSec - RAIN.shutterSec) * clamp(speed / RAIN.onboardMps, 0, 1) : cfg.lengthM / cfg.fallMps;
  const strength = clamp(finite(rainRate) / RAIN.heavyMmH, 0, 1);
  const clock = finite(t);
  for (let k = 0; k < count; k += 1) {
    const s = mix32(seed, k);
    const box = cfg.boxM * (live && k % 2 ? RAIN.nearBoxScale : 1);
    // Keep diameters stable across rate changes. Changing fall speed times an absolute clock
    // would teleport every particle after the first laps. Bias the resolved samples to small drops.
    const size = hash01x2(s, 0, 4);
    const diameter = RAIN.diameterMm[0] + (RAIN.diameterMm[1] - RAIN.diameterMm[0]) * size * size;
    const fall = live ? terminalSpeed(diameter) : cfg.fallMps;
    const y = nearest(hash01x2(s, 0, 3) * box - fall * clock, centre.y, box);
    // Parametrise each slanted world line by altitude. The wind lever arm is bounded in time
    // even late in a session, so small corrections to wind do not produce a wholesale phase jump.
    const drift = -y / fall;
    const x = nearest(hash01x2(s, 0, 1) * box + windX * drift, centre.x, box);
    const z = nearest(hash01x2(s, 0, 2) * box + windZ * drift, centre.z, box);
    const o = k * 6;
    array[o] = x;
    array[o + 1] = y;
    array[o + 2] = z;
    array[o + 3] = x + relativeX * shutter;
    array[o + 4] = y - fall * shutter;
    array[o + 5] = z + relativeZ * shutter;
    if (colors) {
      const d2 = (x - centre.x) ** 2 + (y - centre.y) ** 2 + (z - centre.z) ** 2;
      const fade = Math.min(1, d2 / (RAIN.softNearM ** 2)) * clamp(2 - 8 * d2 / (box * box), 0, 1);
      const opacity = RAIN.opacity[0] + (RAIN.opacity[1] - RAIN.opacity[0]) * size;
      const a = fade * opacity * (1 + strength);
      const c = k * 8;
      colors[c] = colors[c + 1] = colors[c + 2] = colors[c + 4] = colors[c + 5] = colors[c + 6] = 1;
      colors[c + 3] = a * RAIN.tailAlpha;
      colors[c + 7] = a;
    }
  }
  return array;
};
