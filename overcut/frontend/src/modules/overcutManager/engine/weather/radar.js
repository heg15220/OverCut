/**
 * RF-SIM-11 / RF-HQ-02, RNF-02/05/07. Local rain in the circuit's X, Z plane.
 * No Date, DOM, lap timeline or shared RNG. The live field feeds both the car/road
 * physics and the radar. Predictions get the current observation, never future laps.
 * Units: metres, seconds, m/s towards +X / +Z, rain mm/h, RH and cloud cover 0..1.
 */
import { clamp, createStream, hashSeed } from "../../../overcutTrayectoria/engine/rng";
import R from "../../data/balance/radar.json";
import W from "../../data/balance/race-weather.json";
import C from "../../data/weather/climate.json";
import LIVE from "../../data/balance/live-weather.json";

const unit = (value) => clamp(value, 0, 1);
const TAU = 2 * Math.PI;
const paths = new WeakMap();

// Only a distance-resampled loop crosses the worker boundary. Layout and timing
// tables are many orders larger and never belong in animation snapshots.
const sampleRoute = (circuit) => {
  if (circuit && paths.has(circuit)) return paths.get(circuit);
  const { points, dist, length, sectors } = circuit || {};
  const xy = [];
  let i = 0;
  for (let j = 0; j < R.samples; j += 1) {
    const fraction = j / R.samples;
    if (points?.length && dist?.length > 1 && length > 0) {
      const d = length * fraction;
      while (i + 1 < points.length && dist[i + 1] <= d) i += 1;
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const weight = (d - dist[i]) / (((dist[i + 1] ?? length) - dist[i]) || 1);
      xy.push(Math.round(a.x + weight * (b.x - a.x)), Math.round(a.y + weight * (b.y - a.y)));
    } else {
      xy.push(Math.round(R.fallbackRadiusM * Math.cos(TAU * fraction)), Math.round(R.fallbackRadiusM * Math.sin(TAU * fraction)));
    }
  }
  const cuts = sectors?.length >= 3 && sectors[1] > 0 && sectors[1] < sectors[2] && sectors[2] < 1
    ? [sectors[1], sectors[2]] : [1 / 3, 2 / 3];
  // JSON postMessage fallbacks canonicalise -0, so make both paths identical.
  const route = { xy: xy.map(metres => metres === 0 ? 0 : metres), cuts };
  if (circuit && typeof circuit === "object") paths.set(circuit, route);
  return route;
};

export const makeRadar = ({
  seed = "weather", seconds = 0, rainRate = 0, cloud = 0, accuracy = W.forecast.defaultAccuracy,
  humidity = 0.5, circuit = null, matrix = C.global.matrix,
} = {}) => {
  const key = hashSeed(seed + "::radar");
  const stream = createStream(key);
  const angle = TAU * stream.next();
  const speed = R.speedMin + R.speedRange * stream.next();
  return {
    key, seconds, rainRate: Math.max(0, rainRate), cloud: unit(cloud), accuracy: unit(accuracy),
    humidity: unit(humidity), windX: speed * Math.cos(angle), windY: speed * Math.sin(angle),
    ...sampleRoute(circuit), matrix: matrix || C.global.matrix,
  };
};

// Never mutate the descriptor a replay frame still holds.
export const advanceRadar = (radar, {
  seconds = radar.seconds, rainRate = radar.rainRate, cloud = radar.cloud, humidity = radar.humidity,
} = {}) => ({ ...radar, seconds, rainRate: Math.max(0, rainRate), cloud: unit(cloud), humidity: unit(humidity) });

// Integer avalanche hash on the corners of a metre-space lattice.
export const corner = (x, y, seed) => {
  let h = seed ^ Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const ease = (u) => u * u * (3 - 2 * u);
const noise = (x, y, seed) => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const u = ease(x - ix);
  const v = ease(y - iy);
  const a = corner(ix, iy, seed);
  const b = corner(ix, iy + 1, seed);
  const lo = a + u * (corner(ix + 1, iy, seed) - a);
  const hi = b + u * (corner(ix + 1, iy + 1, seed) - b);
  return lo + v * (hi - lo);
};

// Three independently drifting scales let cells deform in transit. The dry
// cutoff keeps holes inside showers. The scale preserves the *ensemble* mean,
// never renormalise one lap (that would force rain on every part of a circuit).
export const rainAtXY = (radar, x, y) => {
  if (!radar || !(radar.rainRate > 0)) return 0;
  let value = 0;
  for (let k = 0; k < R.cellSpacingM.length; k += 1) {
    const dt = radar.seconds * R.cellDrift[k];
    const spacing = R.cellSpacingM[k];
    value += R.cellWeights[k] * noise(
      (x - radar.windX * dt) / spacing, (y - radar.windY * dt) / spacing, radar.key + k,
    );
  }
  return radar.rainRate * R.rateScale * Math.max(0, value - R.dryEdge);
};

export const rainAt = (radar, fraction) => {
  if (!radar || !(radar.rainRate > 0)) return 0;
  const { xy } = radar;
  const pos = (fraction - Math.floor(fraction)) * (xy.length / 2);
  const i = Math.floor(pos) * 2;
  const j = (i + 2) % xy.length;
  const u = pos - Math.floor(pos);
  return rainAtXY(radar, xy[i] + u * (xy[j] - xy[i]), xy[i + 1] + u * (xy[j + 1] - xy[i + 1]));
};

// Classify the observed forcing, including gradual blends between the seven
// weather states. Do not select a state from the race's precomputed future.
const observedState = (radar) => {
  const wet = radar.rainRate >= R.threshold;
  const metric = wet ? radar.rainRate : radar.cloud;
  let nearest = Infinity;
  let index = 0;
  W.states.list.forEach(({ id, rainMmPerHour }, i) => {
    if ((i >= W.states.rainFrom) !== wet) return;
    const distance = Math.abs(metric - (wet ? rainMmPerHour : W.temperature.sun.cloudByState[id]));
    if (distance < nearest) {
      nearest = distance;
      index = i;
    }
  });
  return index;
};

// Propagate the observed distribution one simulated minute at a time.
// A cloud deck can clear or produce a shower after a change of state.
// Projecting a single hourly row over 30 minutes misses these paths.
export const projectedClimate = (matrix, state, minutes) => {
  let mass = matrix.map((_, j) => Number(j === state));
  let next = new Array(matrix.length);
  for (let t = 0; t < minutes; t++) {
    const f = Math.min(1, minutes - t) / 60;
    for (let j = 0; j < matrix.length; j++) {
      let hourly = 0;
      for (let k = 0; k < matrix.length; k++) hourly += mass[k] * matrix[k][j];
      next[j] = mass[j] + f * (hourly - mass[j]);
    }
    const previous = mass;
    mass = next;
    next = previous;
  }
  return mass;
};

/** Seconds since the last update of the guidance. A lap that drags on (red flag) stays the same step of the weather. */
export const guidanceAge = (radar) => clamp(radar.seconds - radar.guidance.at, 0, radar.guidance.stepSec * 0.999);
const guidedState = (radar, member, minutes) => {
  const { paths, steps, members, stepSec } = radar.guidance;
  const n = Math.min(steps, Math.floor((guidanceAge(radar) + minutes * 60) / stepSec));
  return paths.charCodeAt((member % members) * (steps + 1) + n) - 48;
};

/**
 * Advection ensemble inspired by Pulkkinen et al. (2019), not the full
 * STEPS algorithm. First-order climate transition P(t)=I+t(P_hour-I) as in
 * engine/weather. Stratification avoids rounding rare showers to zero too
 * often. Common random numbers across horizons and updates limit HUD flicker.
 * Weather centre investment reduces the model's drift and intensity errors,
 * never changes the weather. Physical uncertainty remains even at accuracy 1.
 * With guidance (guidance.js, RF-HQ-02) each member follows one of its scenarios, the same one at every horizon.
 * Without it (old saves, isolated radars) the climate chain alone projects the present.
 */
export const radarEnsemble = (radar, minutes) => {
  const hours = clamp(minutes / 60, 0, 1);
  if (!hours) return [radar];
  const guided = radar.guidance;
  const lead = hours * 3600;
  const state = observedState(radar);
  const row = projectedClimate(radar.matrix, state, hours * 60);
  const stream = createStream(radar.key + "::nowcast");
  const shift = stream.next();
  const uncertainty = 1 - radar.accuracy;
  const velocity = R.velocityFloor + uncertainty * R.velocityError;
  const sigma = Math.sqrt(hours) * (R.intensityFloor + uncertainty * R.intensityError);
  const members = [];
  for (let i = 0; i < R.members; i += 1) {
    let residual = (i + shift) / R.members;
    let rate = radar.rainRate;
    if (guided) {
      // The forcing still relaxing towards the state it is in (live.js) has done so by then.
      const next = guidedState(radar, i, minutes);
      const target = W.states.list[next].rainMmPerHour;
      rate = next === guided.now ? target + (rate - target) * Math.exp(-lead / LIVE.rainSeconds) : target;
    } else for (let j = 0; j < row.length; j += 1) {
      if (j === state) continue;
      residual -= row[j];
      if (residual < 0) {
        rate = W.states.list[j].rainMmPerHour;
        break;
      }
    }
    const gain = Math.exp(sigma * stream.normal() - sigma * sigma / 2);
    // Perturb only the lead interval, never the history before this scan.
    const delta = velocity * lead / (radar.seconds + lead || 1);
    members.push({
      key: radar.key, seconds: radar.seconds + lead, rainRate: rate * gain,
      windX: radar.windX + stream.normal() * delta, windY: radar.windY + stream.normal() * delta,
    });
  }
  return members;
};

export const chanceAtXY = (members, x, y, threshold = R.threshold) => {
  let count = 0;
  for (let i = 0; i < members.length; i += 1) {
    if (rainAtXY(members[i], x, y) >= threshold) count += 1;
  }
  return Math.round(100 * count / members.length);
};

// The event is >= threshold at any sampled point in the sector / whole
// circuit at the selected instant. Count each member once, even in a deluge.
export const radarForecast = (radar, minutes = R.horizons[1], threshold = R.threshold) => {
  const { xy, cuts } = radar;
  const members = radarEnsemble(radar, minutes);
  const sectors = [0, 0, 0];
  let count = 0;
  for (const member of members) {
    if (!(member.rainRate > 0)) continue;
    let hits = 0;
    for (let i = 0; i < xy.length && hits !== 7; i += 2) {
      const fraction = i / xy.length;
      const sector = fraction < cuts[0] ? 0 : fraction < cuts[1] ? 1 : 2;
      if (!(hits & (1 << sector)) && rainAtXY(member, xy[i], xy[i + 1]) >= threshold) {
        sectors[sector] += 1;
        hits |= 1 << sector;
      }
    }
    if (hits) count += 1;
  }
  const percent = (n) => Math.round(100 * n / members.length);
  return { chance: percent(count), sectors: sectors.map(percent), members, threshold };
};
