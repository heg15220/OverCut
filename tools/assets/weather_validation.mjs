// RF-HQ-02, RF-SIM-11, RNF-05/07, SRS §7.2. Internal forecast reliability,
// stratified equally across starting conditions. No claims of observed rainfall.
import "./engine_loader.mjs";
const root = "../../overcut/frontend/src/modules/overcutManager/engine/";
const { weatherTimeline, climateFor, WEATHER_BALANCE: W } = await import(root + "weather/index.js");
const { makeRadar, advanceRadar, radarEnsemble, rainAtXY } = await import(root + "weather/radar.js");
const { circuitFor } = await import(root + "venue.js");
const { default: B } = await import(root + "../data/balance/live-weather.json");
const { default: R } = await import(root + "../data/balance/radar.json");

const split = process.argv[2] || "validation";
const trials = 24;
const statistics = new Map();
const venues = [["silverstone", "07"], ["spa", "08"], ["montreal", "06"], ["interlagos", "11"]];
const thresholds = [0.1, 1.5, 5];
const peak = (member, xy) => {
  if (member.rainRate === 0) return 0;
  let max = 0;
  for (let i = 0; i < xy.length && max < thresholds.at(-1); i += 2)
    max = Math.max(max, rainAtXY(member, xy[i], xy[i + 1]));
  return max;
};
const record = (key, p, y, persistence) => {
  if (!statistics.has(key)) statistics.set(key, { n: 0, predicted: 0, observed: 0, brier: 0, persistence: 0 });
  const row = statistics.get(key);
  row.n++;
  row.predicted += p;
  row.observed += y;
  row.brier += (p - y) ** 2;
  row.persistence += (persistence - y) ** 2;
};

for (const [venue, month] of venues) {
  const race = { circuit: venue, date: `2024-${month}-12`, baseLap: 60, year: 2024 };
  const circuit = circuitFor(race, 2024);
  const climate = climateFor(race);
  if (!circuit?.points?.length || climate.key === "global") throw Error(venue);
  race.lengthKm = circuit.length / 1000;
  for (let startState = 0; startState < W.states.list.length; startState++) {
    for (let i = 0; i < trials; i++) {
      const seed = [split, venue, startState, i].join("/");
      const t = weatherTimeline({ race, seed, startState, laps: Math.max(...R.horizons) + 1 });
      const now = makeRadar({
        seed, circuit, matrix: climate.matrix, rainRate: t.rain[0],
        cloud: W.temperature.sun.cloudByState[W.states.list[t.states[0]].id],
      });
      const present = peak(now, now.xy);
      // Forecasts depend solely on the initial scan. Score against the future
      // of the session clock, including lap slowdown and changes in rain rate.
      let k = 0, at = 0, rate = now.rainRate;
      for (let minute = 1; minute <= R.horizons.at(-1); minute++) {
        const prev = t.rain[k];
        const span = 1 + W.chain.lapSlowdown * t.wetness[k];
        if (minute >= at + span) { at += span; k++; }
        // advanceClimate moves to the next minute on its final half-second.
        for (const [target, seconds] of [[prev, 59.5], [t.rain[k], 0.5]]) {
          rate += (target - rate) * -Math.expm1(-seconds / B.rainSeconds);
          if (!target && rate < B.sensorFloor) rate = 0;
        }
        if (!R.horizons.includes(minute)) continue;
        const truth = peak(advanceRadar(now, { seconds: minute * 60, rainRate: rate }), now.xy);
        const peaks = radarEnsemble(now, minute).map(m => peak(m, now.xy));
        for (const h of thresholds) {
          const p = peaks.filter(v => v >= h).length / peaks.length;
          for (const key of ["all", "min " + minute, "mm/h " + h, venue]) {
            record(key, p, Number(truth >= h), Number(present >= h));
          }
        }
      }
    }
  }
}
const rows = {};
for (const [key, { n, ...acc }] of statistics)
  rows[key] = { n, ...Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, Number((v / n).toFixed(6))])) };
// Equivalent depths inferred from pace, not direct water measurements.
// Use actual terrain, a 0.25 s step and a uniform stream of reference cars.
const { createSurface, stepSurface, surfaceStats } = await import(root + "weather/surface.js");
const { default: H } = await import(root + "../data/balance/hydrology.json");
const { default: profiles } = await import(root + "../data/weather/elevations-cm.json");
const drying = [];
const lap = W.grip.fallbackBaseLap;
for (const [seed, line, minutes, compound, target] of [
  ["montreal-6", 0.475, 17, "inter", 0.21],
  ["montreal-6", 0.105, 9.5, "slick", 0.044],
  ["silverstone-8", 0.63, 35, "inter", 0.105],
]) {
  const surface = createSurface({ line, seed, elevations: profiles[seed].map(cm => cm / 100) });
  const passes = Array.from({ length: W.water.refCars }, (_, i) => ({
    from: 0, to: i / W.water.refCars, speed: H.traffic.refSpeed, compound,
  }));
  const dt = 0.25;
  for (let t = 0; t < 60 * minutes; t += dt) {
    for (const car of passes) {
      car.from = car.to;
      car.to = (car.from + dt / lap) % 1;
    }
    stepSurface(surface, { dt, passes });
  }
  const result = surfaceStats(surface);
  const error = result.line / target - 1;
  drying.push({ seed, line, minutes, compound, target, actual: result.line, off: result.off, error });
  if (!(result.line < result.off && Math.abs(error) < 0.15)) process.exitCode = 1;
}
console.log(JSON.stringify({ split, trials, venues, rows, drying }, null, 2));
