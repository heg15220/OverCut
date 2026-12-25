/**
 * RF-SIM-11, RF-HQ-02, RF-SIM-13, RNF-05/07. What the pit walls know of the weather to come.
 *
 * The afternoon is a Markov chain (engine/weather). The forecast is the exact Bayesian posterior of that chain given the
 * present, which everybody sees, and the numerical guidance: one noisy signal per future step. A signal
 * shows the true state with probability `skill` and a draw of the reference climate otherwise, and nobody is told which.
 * So a 70 % is right seven times in ten by construction, it sharpens as the weather gets near and as the
 * weather centre improves, it can be wrong, and it follows any number of dry and wet spells.
 *
 * The draws are fixed per step of the afternoon (a hash of the seed, no stream), so each update refines the last one
 * instead of flickering, and reading a forecast never moves the race.
 */
import W from "../../data/balance/race-weather.json";
import { corner } from "./radar";

const F = W.forecast.guidance;
const COUNT = W.states.list.length;

/** Share of true signals per minute of weather, `lead` minutes ahead. */
export const skillAt = (lead, accuracy) => {
  const acc = Math.min(1, Math.max(0, accuracy));
  return (F.skill.base + F.skill.gain * acc) * Math.exp(-Math.max(0, lead) / (F.reachMin.base + F.reachMin.gain * acc));
};

const pick = (weights, u) => {
  let rest = u * weights.reduce((sum, value) => sum + value, 0);
  for (let j = 0; j < weights.length; j += 1) {
    rest -= weights[j];
    if (rest <= 0) return j;
  }
  return weights.length - 1;
};

const perStep = (matrix, minutes) => {
  const f = Math.min(1, minutes / 60);
  return matrix.map((row, i) => row.map((p, j) => (i === j ? 1 + (p - 1) * f : p * f)));
};

/**
 * Scenarios of the weather from step `index` of `states` on (each `stepMinutes` long): `paths` holds
 * `members` strings one after another, a digit (state index) per step, the first one the present. Plain data,
 * safe for the worker and for JSON.
 */
export const guidanceOf = ({ states, index, stepMinutes, climate, accuracy, key, steps, members = F.members }) => {
  const now = states[index];
  const move = perStep(climate.matrix, stepMinutes);
  const reference = climate.start.map((p) => p * (1 - F.referenceFloor) + F.referenceFloor / COUNT);
  // Forward pass: the present is certain, every later step weighs the chain by its signal.
  const filtered = [climate.start.map((_, j) => Number(j === now))];
  for (let n = 1; n <= steps; n += 1) {
    const k = index + n;
    const prev = filtered[n - 1];
    const seen = k < states.length ? 1 - (1 - skillAt((n - 1) * stepMinutes, accuracy)) ** stepMinutes : 0;
    const signal = corner(k, 1, key) < seen ? states[k] : pick(reference, corner(k, 2, key));
    const row = new Array(COUNT);
    let total = 0;
    for (let j = 0; j < COUNT; j += 1) {
      let p = 0;
      for (let i = 0; i < COUNT; i += 1) p += prev[i] * move[i][j];
      row[j] = p * (seen ? (j === signal ? seen : 0) + (1 - seen) * reference[signal] : 1);
      total += row[j];
    }
    for (let j = 0; j < COUNT; j += 1) row[j] /= total;
    filtered.push(row);
  }
  // Backward sampling: whole afternoons, so onset, end and return of the rain are consistent with each other.
  let paths = "";
  const digits = new Array(steps + 1);
  const weights = new Array(COUNT);
  for (let m = 0; m < members; m += 1) {
    let next = -1;
    for (let n = steps; n >= 0; n -= 1) {
      for (let i = 0; i < COUNT; i += 1) weights[i] = filtered[n][i] * (next < 0 ? 1 : move[i][next]);
      next = pick(weights, corner(index + n, 3 + m, key));
      digits[n] = next;
    }
    paths += digits.join("");
  }
  return { now, stepSec: stepMinutes * 60, steps, members, paths };
};

/** State of scenario `m` at step `n` (the last step holds beyond the horizon). */
export const stateOf = (guidance, m, n) => guidance.paths.charCodeAt(m * (guidance.steps + 1) + Math.min(guidance.steps, n)) - 48;

/**
 * Chance (%) of rain within `minutes`: in the dry, that a shower arrives at any time until then; in the rain, that it still
 * rains by then. The regional answer: a gap between two cells over the track is not the end of the shower.
 */
export const rainWithin = (guidance, minutes, elapsedSec = 0) => {
  const last = Math.floor((elapsedSec + minutes * 60) / guidance.stepSec);
  const first = guidance.now >= W.states.rainFrom ? last : 0;
  let count = 0;
  for (let m = 0; m < guidance.members; m += 1) {
    for (let n = first; n <= last; n += 1) if (stateOf(guidance, m, n) >= W.states.rainFrom) { count += 1; break; }
  }
  return Math.round((100 * count) / guidance.members);
};

/**
 * The changes to come, in order: rain starting, stopping, coming back. `p` is the share of scenarios in which it
 * happens within `minutes`; `from`-`to` the minutes within which it does in the central ones; `peak` the typical heaviest
 * state of the spell that starts. A break shorter than `minSpellMin` is not a change anybody can act on.
 */
export const changesOf = (guidance, minutes = F.horizonMin, elapsedSec = 0) => {
  const stepMin = guidance.stepSec / 60;
  const spell = Math.max(1, Math.round(F.minSpellMin / stepMin));
  const last = Math.min(guidance.steps, Math.floor((minutes + elapsedSec / 60) / stepMin));
  const wetAt = (m, n) => stateOf(guidance, m, n) >= W.states.rainFrom;
  const found = Array.from({ length: F.changes }, () => []);
  for (let m = 0; m < guidance.members; m += 1) {
    let wet = wetAt(m, 0);
    let count = 0;
    for (let n = 1; n <= last && count < found.length; n += 1) {
      if (wetAt(m, n) === wet) continue;
      let holds = true;
      for (let k = 1; k < spell && n + k <= guidance.steps; k += 1) if (wetAt(m, n + k) === wet) holds = false;
      if (!holds) continue;
      wet = !wet;
      let peak = 0;
      for (let k = n; wet && k <= guidance.steps && wetAt(m, k); k += 1) peak = Math.max(peak, stateOf(guidance, m, k));
      found[count].push({ at: Math.max(0, n * stepMin - elapsedSec / 60), peak });
      count += 1;
    }
  }
  const quantile = (rows, q) => rows[Math.min(rows.length - 1, Math.floor(q * rows.length))];
  const firstWet = guidance.now < W.states.rainFrom;
  return found.filter((rows) => rows.length).map((rows, n) => {
    const at = rows.map((row) => row.at).sort((a, b) => a - b);
    const peaks = rows.map((row) => row.peak).sort((a, b) => a - b);
    const rain = n % 2 === 0 ? firstWet : !firstWet;
    return { rain, p: rows.length / guidance.members, from: quantile(at, F.window[0]), to: quantile(at, F.window[1]), ...(rain ? { peak: quantile(peaks, 0.5) } : {}) };
  });
};
