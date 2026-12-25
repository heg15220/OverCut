/**
 * RF-SIM-11, RF-WKD-02/03/05, RF-HQ-02, RNF-05/07.
 * Playable sessions have no leader lap. Reuse the circuit/month Markov chain
 * on a simulation clock. Only the initial water is taken from its pre-run.
 * The weather centre observes the present and noisy guidance of the coming minutes (weather/guidance.js),
 * never the list of future states itself. Nobody in the session sim reads it: it is the player's.
 */
import { WEATHER_BALANCE as W, climateFor, hourlyConditions, relaxTrackTemp, tyreForDepth, weatherTimeline } from "../weather";
import { guidanceOf } from "../weather/guidance";
import { createLiveWeather, issueGuidance, stepLiveWeather } from "../weather/live";
import { SESSION_BALANCE as B } from "./formats";

const dayRace = (state, day) => {
  const race = state.climateRace;
  const time = Date.parse(race.date);
  if (!Number.isFinite(time)) return race;
  return { ...race, date: new Date(time + 86400000 * day).toISOString().slice(0, 10) };
};

// Sample the thermodynamic target once per simulated minute. Relaxation of
// the asphalt and displacement of the weather field still run at every tick.
const targetAt = (clock, elapsed) => {
  const index = Math.min(clock.states.length - 1, Math.floor(elapsed / 60));
  if (index !== clock.index) {
    clock.index = index;
    clock.conditions = hourlyConditions({
      race: clock.race, hour: (clock.startSec + index * 60) / 3600,
      state: clock.states[index], diurnal: B.clock.diurnal,
    });
    // Preserve the weather chain's air anomaly including cooling in rain.
    const anomaly = clock.air[index] - clock.reference;
    clock.conditions.airC += anomaly;
    clock.conditions.trackC += anomaly;
  }
  return clock.conditions;
};

const forecastNow = (state) => {
  const { clock } = state.climate;
  const G = W.forecast.guidance;
  issueGuidance(state.liveWeather, guidanceOf({
    states: clock.states, index: clock.index, stepMinutes: 1, climate: climateFor(clock.race),
    accuracy: state.climate.accuracy ?? W.forecast.defaultAccuracy, key: clock.guidanceKey, steps: G.horizonMin + G.minSpellMin,
  }));
};

const startDay = (state, day) => {
  const race = dayRace(state, (state.schedule?.day ?? 0) + day);
  const seed = `${state.seed}::sessionWeather::${day}`;
  const duration = state.segments.reduce((sum, s) => sum + s.duration + (s.breakAfter || 0), 0);
  const allowance = state.baseLap * (B.laps.inLap + 1);
  // A nominal minute is an integration step. Debit the rain-related lap
  // slowdown of the shared chain when mapping those steps to elapsed minutes.
  const laps = Math.ceil((duration + allowance) / 60);
  const timeline = weatherTimeline({
    race: { ...race, year: state.year, lengthKm: state.circuit.length / 1000, baseLap: 60 },
    laps, seed, cars: W.sessions.cars, startState: state.climate.startState,
  });
  const climate = climateFor(race);
  const clock = {
    elapsed: 0, index: -1, race, guidanceKey: timeline.guidanceKey, startSec: state.schedule?.startSec ?? B.clock.fallbackRaceStartHour * 3600,
    states: [], air: [], reference: climate.airC?.dry ?? W.temperature.fallbackAirC,
  };
  let at = 0;
  let k = 0;
  for (let minute = 0; minute <= laps; minute += 1) {
    const span = 1 + W.chain.lapSlowdown * timeline.wetness[k];
    if (minute >= at + span) {
      at += span;
      k += 1;
    }
    clock.states.push(timeline.states[k]);
    clock.air.push(timeline.air[k]);
  }
  state.climate.clock = clock;
  const { airC, trackC } = targetAt(clock, 0);
  state.liveWeather = createLiveWeather({
    seed, circuit: state.circuit, race, accuracy: state.climate.accuracy,
    line: timeline.water[0], off: timeline.offLine[0],
    sectors: timeline.sectors[0], offSectors: timeline.offSectors[0],
    state: clock.states[0], airC, trackC,
  });
  state.wetness = state.liveWeather.wetness;
  forecastNow(state);
};

/** Same day: continue drying in the unplayed remainder of the break, with no passing cars.
 * A later day's qualifying starts with its own pre-run at that day's scheduled time. */
export const startClimateSegment = (state, start) => {
  if (!state.climate.clock || state.segments[state.segment].nextDay) startDay(state, start.day);
  const clock = state.climate.clock;
  while (clock.elapsed < start.offset) advanceClimate(state, [], Math.min(state.dt, start.offset - clock.elapsed), false);
  state.cars.forEach((car) => { car.spray = 0; });
};

export const advanceClimate = (state, passes, dt = state.dt, running = true) => {
  const { clock } = state.climate;
  clock.elapsed += dt;
  const minute = clock.index;
  const target = targetAt(clock, clock.elapsed);
  const live = state.liveWeather;
  const trackC = relaxTrackTemp(live.trackC, target.trackC, dt / 60);
  stepLiveWeather(live, { dt, passes, state: clock.states[clock.index], airC: target.airC, trackC });
  state.wetness = live.wetness;
  if (clock.index !== minute) forecastNow(state);
  if (running) {
    state.climate.wetSeconds += dt * state.wetness;
    state.climate.seconds += dt;
  }
};

/** Dry-compound restrictions in sprint qualifying should not strand cars on slicks in rain. */
export const sessionWetCompound = (state) => state.liveWeather
  ? tyreForDepth(state.liveWeather.stats.line, state.year)
  : state.wetness >= W.wetness.atInterWet ? "wet" : state.wetness >= W.wetness.atSlickInter ? "inter" : null;

export const mandatoryDryTyre = (state) =>
  state.liveWeather && sessionWetCompound(state) ? null : state.segments[state.segment]?.tyre;
