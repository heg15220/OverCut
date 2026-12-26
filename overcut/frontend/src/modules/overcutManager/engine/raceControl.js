/**
 * RF-SIM-10 / RF-SIM-09: what race control answers to an incident, and how lively a race is. Pure, shared by both modes.
 *
 *   incidentCallOf   the answer to a stopped car - "red", "sc", "vsc" or "yellow" - from what happened: a crash or a
 *                    failure, where the car lies (`road`: on the asphalt or right at its edge; `off`: in the run-off), how
 *                    hard it hit, how many cars are involved, the era's procedures and the circuit's measured rate.
 *   placeOf          where it lies, in the quick mode (no physics there): the shares measured in the step mode.
 *   temperOf         the race's own temper: a factor of mean 1 drawn once, because real races differ from one another
 *                    more than chance alone explains (race-eras.json raceControl.temper, f1db).
 *   raceRiskOf       temper x what is going on now: a track getting wetter or drying, the laps after a restart.
 *
 * Its draws are on `seed::call` and `seed::temper` (RF-SIM-15): they never move another stream. Every number is in
 * data/balance/race-eras.json raceControl (RNF-07). RF-HIS-00: no accident is ever fatal.
 */

import { clamp, createStream } from "../../overcutTrayectoria/engine/rng";
import BALANCE from "../data/balance/race-eras.json";

const RESPONSE = BALANCE.raceControl.response;
const TEMPER = BALANCE.raceControl.temper;

/** The race's own stream for these answers. */
export const callStream = (state) => {
  if (!state._calls) state._calls = createStream(`${state.seed}::call`);
  return state._calls;
};

/** Is it a crash (an accident, a touch) or a car that stopped by itself? */
export const isCrash = (reason) => reason !== "mechanical" && reason !== "fuel";

/** Where a car lies, from the metres between it and the edge of the road (negative: on it). */
export const placeFrom = (outsideM) => (outsideM < RESPONSE.roadEdgeM ? "road" : "off");

export const placeOf = (reason, stream) => (stream.chance(RESPONSE.quickOnRoad[isCrash(reason) ? reason : "mechanical"] ?? RESPONSE.quickOnRoad.accident) ? "road" : "off");

/** How readily the race was neutralised or stopped in each period (response.eras). */
const periodOf = (year) => RESPONSE.eras.rows.find((row) => year >= row.from && year <= row.to) || { sc: 1, red: 1 };

/** The chances of each answer, before the draw. */
export const callChancesOf = ({ reason, place, severity = 0, cars = 1, rules, circuitFactor = 1 }) => {
  const crash = isCrash(reason);
  const row = RESPONSE.chance[crash ? "crash" : "stopped"][place];
  const heavy = crash && severity >= RESPONSE.heavySeverity;
  const extra = Math.max(0, cars - 1);
  const period = periodOf(rules.year);
  const red = crash ? clamp((BALANCE.raceControl.redFlag.crashChance * (heavy ? RESPONSE.red.heavyFactor : 1) + extra * RESPONSE.red.perCar) * period.red, 0, RESPONSE.red.max) : 0;
  if (!rules.raceControl.safetyCar) return { red, sc: 0, vsc: 0 };
  const era = rules.raceControl.scDeployChance / RESPONSE.eraReference;
  const vsc = row.vsc * era;
  // Before the VSC, part of what it covers today brought the safety car and the rest stayed under yellows.
  const sc = clamp((row.sc + extra * RESPONSE.scPerCar + (rules.raceControl.vsc ? 0 : row.vsc * RESPONSE.vscToScBefore)) * era * period.sc * circuitFactor, 0, RESPONSE.scMax);
  return { red, sc, vsc: rules.raceControl.vsc ? Math.min(vsc, 1 - sc) : 0 };
};

/** RF-SIM-10: the answer. One draw for the red flag and one for the rest, whatever comes out. */
export const incidentCallOf = (incident, stream) => {
  const { red, sc, vsc } = callChancesOf(incident);
  const stop = stream.next();
  const roll = stream.next();
  if (stop < red) return "red";
  return roll < sc ? "sc" : roll < sc + vsc ? "vsc" : "yellow";
};

/** The race's temper: a log-normal of mean 1 and coefficient of variation `cv`. */
export const temperOf = (seed) => {
  const s2 = Math.log(1 + TEMPER.cv * TEMPER.cv);
  const value = Math.exp(createStream(`${seed}::temper`).normal(0, Math.sqrt(s2)) - s2 / 2);
  return Math.round(clamp(value, TEMPER.range[0], TEMPER.range[1]) * 1000) / 1000;
};

/** How much the water on the track has changed over the last laps (0-1). */
const swingOf = (state, lap) => {
  const wet = state.weather && state.weather.wetness;
  if (!wet || !wet.length) return 0;
  const at = (k) => wet[clamp(k, 0, wet.length - 1)] ?? 0;
  return Math.abs(at(lap) - at(lap - TEMPER.swingLaps));
};

/** RF-SIM-09: the factors on mistakes, solo accidents and touches this lap. */
export const raceRiskOf = (state, lap = state.lap) => {
  const temper = state.temper ?? 1;
  const swing = 1 + TEMPER.swingGain * swingOf(state, lap);
  const restart = state.restartLap > 0 && lap - state.restartLap <= TEMPER.restartLaps && lap > state.restartLap ? TEMPER.restartGain : 1;
  return { mistake: Math.sqrt(temper), accident: temper * swing, contact: temper * swing * restart };
};
