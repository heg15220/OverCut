/**
 * Car setup, the F1 Manager way.
 *
 * Five things the engineers can change - front wing, rear wing, anti-roll
 * distribution, camber and toe - and five things the driver can feel: the
 * balance (oversteer), braking stability, cornering, traction and straight-line
 * speed. Each feeling is a mix of several settings, so no single slider fixes
 * anything: more rear wing calms the rear and helps traction but costs speed on
 * the straights, and so on.
 *
 * Somewhere there is the setup this driver wants at this circuit: the wings
 * follow the circuit (Monza almost none, Monaco everything), the mechanical
 * settings follow the driver's taste and the day. Nobody knows it at first.
 * Every run in practice the driver reports how each feeling compares with what
 * they want, and the window the engineers believe the ideal sits in narrows -
 * faster with a technical driver and good engineers. What is left at the end is
 * a satisfaction score: lap time on Sunday and, through confidence, fewer
 * mistakes.
 */

import tuning from "../data/balance/setup.json";
import { clamp, createStream } from "../../overcutTrayectoria/engine/rng";

export const SLIDERS = ["frontWing", "rearWing", "antiRoll", "camber", "toe"];
export const FEELINGS = ["oversteer", "braking", "cornering", "traction", "straights"];

/** How each feeling responds to each setting (columns follow SLIDERS). */
const MIX = tuning.mix;

export const setupModeOf = career => career?.setupMode === "fixed" ? "fixed" : "open";
export const cleanSetup = setup => Object.fromEntries(SLIDERS.map(key =>
  [key, Number.isFinite(setup?.[key]) ? clamp(Math.round(setup[key]), 0, 100) : 50]));

// The same normalised front load axis is controlled by ride height on early cars.
export const scaleOf = (slider, year, value) => {
  const key = year < 1990 && slider === "frontWing" ? "height" : slider;
  const [min, max] = tuning.scales[key];
  const n = min + (max - min) * value / 100;
  if (key === "height") return n.toFixed(1) + " mm";
  if (key === "antiRoll") return n.toFixed(2);
  return n.toFixed(2) + "°";
};

/** Range of each feeling over all possible setups, for normalising to 0..1. */
const RANGE = Object.fromEntries(
  FEELINGS.map((feeling) => {
    const weights = MIX[feeling];
    const lo = weights.reduce((sum, w) => sum + Math.min(0, w), 0);
    const hi = weights.reduce((sum, w) => sum + Math.max(0, w), 0);
    return [feeling, { lo, hi }];
  }),
);

/** The five feelings, 0..1, a set of sliders (each 0..100) produces. */
export const feelingsOf = (setup) =>
  Object.fromEntries(
    FEELINGS.map((feeling) => {
      const raw = MIX[feeling].reduce((sum, w, index) => sum + w * ((setup[SLIDERS[index]] ?? 50) / 100), 0);
      const { lo, hi } = RANGE[feeling];
      return [feeling, (raw - lo) / (hi - lo)];
    }),
  );

export const neutralSetup = () => Object.fromEntries(SLIDERS.map((slider) => [slider, 50]));

/**
 * The setup a driver wants at a circuit. Wings from the circuit's demand for
 * downforce against straight-line speed; the mechanical settings from the
 * driver's own taste (stable across a career) and the weekend.
 */
export const idealSetup = ({ driverId, profile = {}, seed }) => {
  const taste = createStream(`taste::${driverId}`);
  const day = createStream(`setup::${seed}::${driverId}`);
  const aero = clamp((profile.aero ?? 0.6) - (profile.power ?? 0.6) * 0.45 + 0.3, 0, 1);
  return {
    frontWing: Math.round(clamp(18 + aero * 70 + taste.normal(0, 6) + day.normal(0, 5), 4, 96)),
    rearWing: Math.round(clamp(14 + aero * 74 + taste.normal(0, 5) + day.normal(0, 5), 4, 96)),
    antiRoll: Math.round(clamp(50 + taste.normal(0, 14) + day.normal(0, 8), 6, 94)),
    camber: Math.round(clamp(45 + (profile.aero ?? 0.6) * 20 + taste.normal(0, 10) + day.normal(0, 8), 6, 94)),
    toe: Math.round(clamp(50 + taste.normal(0, 14) + day.normal(0, 10), 6, 94)),
  };
};

/** 0..1 for each feeling: how close it is to what the driver wants. */
export const feelingScores = (setup, ideal) => {
  const now = feelingsOf(setup);
  const want = feelingsOf(ideal);
  return Object.fromEntries(FEELINGS.map((feeling) => [feeling, clamp(1 - Math.abs(now[feeling] - want[feeling]) / tuning.tolerance, 0, 1)]));
};

/** Straight-line losses matter most at power tracks, lateral grip at aero tracks. */
export const satisfactionOf = (setup, ideal, profile = {}) => {
  const scores = feelingScores(setup, ideal);
  const bias = ((profile.aero ?? 0.6) - (profile.power ?? 0.6)) * tuning.circuitWeight;
  const weights = { cornering: 1 + Math.max(0, bias), straights: 1 + Math.max(0, -bias) };
  return FEELINGS.reduce((sum, key) => sum + scores[key] * (weights[key] ?? 1), 0) / (FEELINGS.length + Math.abs(bias));
};

export const setupLapTime = satisfaction => (tuning.par - satisfaction) * tuning.seconds;

export const preparationOf = (setup, ideal, profile, program = "setup") => {
  if (!ideal) return { program: "setup", score: tuning.neutralConfidence, confidence: tuning.neutralConfidence,
    setup: 0, wear: 1, quali: 0, wing: 0, traction: 0 };
  const score = satisfactionOf(setup, ideal, profile);
  return {
    program, score, confidence: score, setup: setupLapTime(score),
    wear: program === "longrun" ? tuning.longRunWear : 1,
    quali: program === "quali" ? tuning.qualifyingSeconds : 0,
    wing: (setup.frontWing + setup.rearWing - ideal.frontWing - ideal.rearWing) / 200,
    traction: Math.abs(feelingsOf(setup).traction - feelingsOf(ideal).traction),
  };
};

/**
 * A run in practice. Returns the driver's report: for each feeling where it is
 * now, and the window the engineers now place the ideal in. The window starts
 * wide and shrinks with every run; its centre carries an error that shrinks
 * too, so early reports can mislead a little - as real ones do.
 */
export const practiceRun = ({ setup, ideal, knowledge = 0, technical = 50, engineering = 60, bonus = 0, stream, laps = tuning.standardLaps, program = "setup", profile, previous }) => {
  const now = feelingsOf(setup);
  const want = feelingsOf(ideal);
  const volume = Math.min(1, Math.sqrt(Math.max(0, laps) / tuning.standardLaps));
  const gain = Math.max(0, tuning.knowledgeGain + (technical - 50) / 400 + (engineering - 60) / 500 + bonus / 100);
  const next = clamp(knowledge + gain * volume * (program === "setup" ? 1 : tuning.otherProgrammeFactor), 0, 1);
  const width = tuning.window * (1 - next) + tuning.precision;
  const report = Object.fromEntries(
    FEELINGS.map((feeling) => {
      // Intersect successive measurements. Even near a stop the true optimum stays inside.
      const target = want[feeling];
      const prior = previous?.[feeling];
      const valid = prior && prior.lo <= target && target <= prior.hi;
      const lo = valid ? prior.lo : 0;
      const hi = valid ? prior.hi : 1;
      const span = Math.min(width, hi - lo);
      const start = clamp(target - span * stream.range(0.25, 0.75), lo, hi - span);
      return [feeling, { now: now[feeling], lo: start, hi: start + span }];
    }),
  );
  return { knowledge: next, report, satisfaction: satisfactionOf(setup, ideal, profile) };
};

/**
 * trabajo-garaje (F1M24-GAMEPLAY §2.12.3; RF-WKD-03): how much a setup change moves, in slider
 * points (each slider 0..100), summed over the five settings - what the garage work of a
 * session charges for it (data/balance/sessions.json garage.work.setup). 0 when either side is
 * missing (no change asked).
 */
export const setupDistance = (from, to) => {
  if (!from || !to) return 0;
  return SLIDERS.reduce((sum, slider) => sum + Math.abs((to[slider] ?? from[slider] ?? 50) - (from[slider] ?? 50)), 0);
};
