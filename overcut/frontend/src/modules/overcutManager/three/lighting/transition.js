/**
 * Weather transitions of the light (VIEW-19 proposed; RF-SIM-11, RF-3D-04, RNF-05, RNF-07).
 *
 * The engine's weather is one state per lap (engine/weather weatherTimeline: `states[k]`, `rain[k]`), so a
 * view that lit each lap's state would jump at the line. The light blends this lap's state into the next
 * lap's from lighting.transition.blendFromLapFrac of the leader's lap, and darkens the sky ahead of rain
 * that is coming (rainAheadDim). Both read the engine's fixed timeline - the truth, not the forecast - and
 * nothing else: pure functions, no clock, no randomness (RNF-05). three/sky.js cloudCoverOf already takes
 * a fractional state index.
 */

import LOOK from "../../data/balance/view-look.json";
import { cloudCoverOf } from "../sky";
import { smoothstep } from "./rig";

const T = LOOK.lighting.transition;
const STATE_IDS = Object.keys(LOOK.sky.cloudByState.values);
/** First state index with rain (race-weather.json states.list: drizzle). */
const FIRST_RAIN = STATE_IDS.indexOf("drizzle");

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** A state as its index 0..6 (an id, an index, or null → null). */
export const stateIndexOf = (state) => {
  if (typeof state === "string") {
    const k = STATE_IDS.indexOf(state);
    return k >= 0 ? k : null;
  }
  return Number.isFinite(state) ? clamp(state, 0, STATE_IDS.length - 1) : null;
};

/** How far into the blend a lap fraction is: 0 before blendFromLapFrac, 1 at the line. Monotone. */
export const blendOf = (lapFrac, cfg = T) => smoothstep(cfg.blendFromLapFrac, 1, clamp(Number.isFinite(lapFrac) ? lapFrac : 0, 0, 1));

/**
 * The blended state index of the light: this lap's state towards the next lap's, quantised to
 * lighting.transition.quantum (the view relights on a change). Without a next state, this lap's.
 */
export const stateAt = ({ stateNow, stateNext = null, lapFrac = 0 } = {}, cfg = T) => {
  const now = stateIndexOf(stateNow);
  if (now === null) return null;
  const next = stateIndexOf(stateNext);
  if (next === null) return now;
  const raw = now + blendOf(lapFrac, cfg) * (next - now);
  // Exactly the next state at the line; quantised in between.
  if (lapFrac >= 1) return next;
  const q = cfg.quantum;
  const stepped = Math.round(raw / q) * q;
  return Math.round(stepped * 1e6) / 1e6;
};

/** Cloud fraction of the blended state (sky.js cloudCoverOf). */
export const cloudAt = (input, cfg = T) => {
  const s = stateAt(input, cfg);
  return s === null ? cloudCoverOf(0) : cloudCoverOf(s);
};

/**
 * The extra darkening of the sky while the next lap brings rain this lap does not have: 0..rainAheadDim,
 * growing with the blend. 0 otherwise.
 */
export const rainAheadDim = ({ stateNow, stateNext = null, lapFrac = 0 } = {}, cfg = T) => {
  const now = stateIndexOf(stateNow);
  const next = stateIndexOf(stateNext);
  if (now === null || next === null || now >= FIRST_RAIN || next < FIRST_RAIN) return 0;
  return cfg.rainAheadDim * blendOf(lapFrac, cfg);
};

/** The rain rate the light sees (mm/h): this lap's towards the next lap's with the same blend. */
export const rainAt = ({ rainNow = 0, rainNext = null, lapFrac = 0 } = {}, cfg = T) => {
  const a = Number.isFinite(rainNow) ? Math.max(0, rainNow) : 0;
  if (!Number.isFinite(rainNext)) return a;
  return a + blendOf(lapFrac, cfg) * (Math.max(0, rainNext) - a);
};

/**
 * The transition the live view hands over, read only from the engine's fixed timeline (engine/weather
 * weatherTimeline: `states[k]`, `rain[k]`, indexed as the HUD's wetness: `lap` is the leader's lap, 1-based)
 * and the leader's progress through it (0..1). Null without a timeline.
 */
export const weatherAheadOf = (timeline, lap, lapFrac = 0) => {
  const states = timeline?.states;
  if (!Array.isArray(states) || !states.length || !Number.isFinite(lap)) return null;
  const last = states.length - 1;
  const k = clamp(Math.round(lap), 0, last);
  const j = Math.min(last, k + 1);
  const rain = Array.isArray(timeline.rain) ? timeline.rain : [];
  return {
    stateNow: states[k],
    stateNext: j === k ? null : states[j],
    rainNow: Number.isFinite(rain[k]) ? rain[k] : 0,
    rainNext: j === k || !Number.isFinite(rain[j]) ? null : rain[j],
    lapFrac: clamp(Number.isFinite(lapFrac) ? lapFrac : 0, 0, 1),
  };
};

/**
 * What the light reads from a transition handed by the live view (`{stateNow, stateNext, rainNow,
 * rainNext, lapFrac}` from the engine's timeline): the blended state, its extra dim ahead of rain and the
 * light's rain rate. Null without one (the view lights the frame's own state).
 */
export const lightWeatherOf = (transition, cfg = T) => {
  if (!transition || stateIndexOf(transition.stateNow) === null) return null;
  return { state: stateAt(transition, cfg), aheadDim: rainAheadDim(transition, cfg), rainMmH: rainAt(transition, cfg) };
};
