/**
 * RF-SIM-11 / RF-HQ-02 / RNF-05. One simulation clock, independent of camera,
 * render quality, worker batch size and the team's forecast accuracy.
 * The chain drives regional conditions. The moving echo determines the actual
 * rain at each strip of asphalt. Residual water can outlast the echo.
 */
import { STATES, WEATHER_BALANCE as W, climateFor, wetnessOfDepth } from "./index";
import { advanceRadar, makeRadar, rainAt } from "./radar";
import { createSurface, stepSurface, surfaceStats } from "./surface";
import heights from "../../data/weather/elevations-cm.json";
import B from "../../data/balance/live-weather.json";

const cover = state => W.temperature.sun.cloudByState[STATES[state].id] ?? 1;
const approach = (value, target, dt, tau) => value + (target - value) * -Math.expm1(-dt / tau);
const mean = values => values.reduce((sum, h) => sum + h, 0) / values.length;

export const createLiveWeather = ({
  seed, circuit, race, accuracy = W.forecast.defaultAccuracy, state = 0,
  line = 0, off, sectors, offSectors, airC = W.temperature.fallbackAirC, trackC = W.water.refTrackC,
}) => {
  const humidity = B.humidity[state];
  const forcing = STATES[state].rainMmPerHour;
  const radar = makeRadar({
    seed, circuit, seconds: 0, accuracy, humidity, rainRate: forcing, cloud: cover(state), matrix: climateFor(race).matrix,
  });
  const surface = createSurface({
    line, off, sectors, offSectors, cuts: radar.cuts,
    // Drainage follows the venue across weekends, not the weather seed.
    seed: circuit?.splineId || circuit?.id || race?.circuitId || race?.circuit || "venue",
    elevations: (circuit?.atlasElevationCm ?? heights[circuit?.splineId])?.map(cm => cm / 100),
  });
  const stats = surfaceStats(surface);
  for (let j = 0; j < surface.n; j++) surface.rain[j] = rainAt(radar, j / surface.n);
  return {
    radar, surface, stats, airC, trackC, humidity, state, forcing,
    seconds: 0, rainRate: mean(surface.rain), wetness: wetnessOfDepth(stats.line),
    hasWater: surface.mm.some(Boolean),
  };
};

/** RF-HQ-02: the radar carries the scenarios issued now. A new object, a replay frame keeps its own. */
export const issueGuidance = (live, guidance) => {
  live.radar = { ...live.radar, guidance: guidance ? { ...guidance, at: live.seconds } : undefined };
};

export const stepLiveWeather = (live, { dt, passes = [], state = live.state, airC = live.airC, trackC = live.trackC }) => {
  if (!(dt > 0 && Number.isFinite(dt))) return live;
  live.seconds += dt;
  live.state = state;
  live.airC = airC;
  live.trackC = trackC;
  const target = STATES[state].rainMmPerHour;
  live.forcing = approach(live.forcing, target, dt, B.rainSeconds);
  if (!target && live.forcing < B.sensorFloor) live.forcing = 0;
  live.humidity = approach(live.humidity, B.humidity[state], dt, B.cloudSeconds);
  const cloud = approach(live.radar.cloud, cover(state), dt, B.cloudSeconds);
  const radar = advanceRadar(live.radar, {
    seconds: live.seconds, cloud, rainRate: live.forcing, humidity: live.humidity,
  });
  live.radar = radar;
  if (!live.hasWater && !live.forcing && !live.rainRate) return live;
  const { surface } = live;
  stepSurface(surface, {
    dt, passes, airC, trackC, humidity: live.humidity, wind: Math.hypot(radar.windX, radar.windY),
    rainAt: fraction => rainAt(radar, fraction),
  });
  live.rainRate = mean(surface.rain);
  live.stats = surfaceStats(surface);
  live.wetness = wetnessOfDepth(live.stats.line);
  live.hasWater = live.stats.line > 0 || live.stats.off > 0 || surface.mm.some(Boolean);
  return live;
};

// Three's visibility curve takes RH in percent. The solver and radar use 0..1.
// Exclude the immutable terrain from repeated frames and the worker transport.
export const liveView = live => {
  const { n, width, halfM, mm, rain, cuts } = live.surface;
  return {
    state: STATES[live.state].id, rainRate: live.rainRate, waterMm: live.stats,
    radar: live.radar, surface: { n, width, halfM, mm, rain, cuts },
    humidity: 100 * live.humidity, wetness: live.wetness,
  };
};
