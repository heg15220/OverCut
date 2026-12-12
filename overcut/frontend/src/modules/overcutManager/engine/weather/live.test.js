/** RF-SIM-11 / RF-HQ-02 / RF-WKD-02 / RF-3D-04. End-to-end test of the worker and live view contract. */
import Ajv from "ajv";
import { weekendRaceArgs } from "../career";
import { weekend } from "../sim/simTestKit";
import { createStepRace, stepFor, snapshot, weatherNow } from "../sim";
import { createRaceSession } from "../worker/raceSession";
import { mirrorOf, applyTick } from "../worker/raceClient";
import { frameWeatherOf } from "../../components/hudConditions";
import { frameWeatherFor, localRainOf } from "../../three/rain/hookup";
import { wetLookFor } from "../../three/rain/wetSurface";
import { filmSampleAt } from "../../three/rain/surfaceFilm";
import { createLiveWeather, stepLiveWeather } from "./live";
import { waterAt } from "./surface";
import { sprayLevelOf } from "./index";
import { rainAt, radarForecast } from "./radar";
import B from "../../data/balance/live-weather.json";
import optics from "../../data/balance/wet-optics.json";
import schema from "../packs/schema/live-weather.schema.json";
import opticalSchema from "../packs/schema/wet-optics.schema.json";
import heights from "../../data/weather/elevations-cm.json";
import { roadProfileIds } from "../../data/circuits/roadProfiles";

const sunday = () => ({
  ...weekendRaceArgs(weekend({ seed: "on-air", circuit: "silverstone" }).career), weatherStart: 5,
});

test("RNF-07: profiles and physical units are valid", () => {
  const ajv = new Ajv();
  expect(ajv.validate(schema, B)).toBe(true);
  expect(ajv.validate(opticalSchema, optics)).toBe(true);
  expect(ajv.validate(opticalSchema, { ...optics, rippleDurationSec: 0 })).toBe(false);
  expect(Object.keys(heights).sort()).toEqual([...roadProfileIds].sort());
  const { n } = createLiveWeather({}).surface;
  expect(Object.values(heights).every(row => row.length === n && row.every(Number.isFinite))).toBe(true);
});

test("The worker sends a scan on creation and keeps the HUD, local rain and film texture in sync", () => {
  const worker = createRaceSession();
  const mirror = mirrorOf(worker.handle({ type: "create", args: sunday() }));
  const first = mirror.weatherNow;
  expect(first.radar.seconds).toBe(0);
  const old = first.surface.mm.slice();
  const tick = worker.handle({ type: "step", seconds: 12 });
  applyTick(mirror, tick);
  const frame = frameWeatherFor({ weather: frameWeatherOf(mirror.weatherNow) });
  expect(frame.radar.seconds).toBe(12);
  expect(first.surface.mm).toEqual(old);
  expect(frame.surface.mm).not.toEqual(old);
  const look = wetLookFor(frame);
  const sim = worker.peek()._sim;
  expect(sim.field.surface.elevations).toHaveLength(frame.surface.n);
  for (const j of [0, 12, 72, 143]) {
    const f = j / frame.surface.n;
    expect(localRainOf(frame, f)).toBeCloseTo(rainAt(frame.radar, f), 8);
    expect(filmSampleAt(look.surface, f, 1.5).mm).toBeCloseTo(waterAt(sim.field.surface, f, 1.5 / frame.surface.halfM), 8);
  }
  expect(localRainOf(frame, 0)).toEqual(localRainOf(frame, 1));
  expect(mirror.spray.some(v => v > 0)).toBe(true);
  expect(tick.trail.every(s => !s.surface && !s.radar)).toBe(true);
});

test("RNF-05: frame batching and reading forecasts cannot change tyre contacts", () => {
  const args = sunday();
  const a = createStepRace(args);
  const b = createStepRace(args);
  for (let k = 0; k < 10; k++) {
    stepFor(a, 2);
    radarForecast(weatherNow(a).radar, 15);
  }
  stepFor(b, 20);
  expect(weatherNow(a)).toEqual(weatherNow(b));
  expect(snapshot(a)).toEqual(snapshot(b));
});

test("Wet patches change spray by contact position. Parked and pit-lane cars do not spray", () => {
  const state = createStepRace(sunday());
  stepFor(state, 15);
  const sim = state._sim;
  const surface = sim.field.surface;
  surface.mm.fill(0);
  for (let j = 0; j < surface.n; j++) surface.mm[(j + 1) * surface.width - 1] = 0.6;
  sim.lat[0] = 0;
  expect(snapshot(state).spray[0]).toBe(0);
  sim.lat[0] = surface.halfM;
  expect(snapshot(state).spray[0]).toBeCloseTo(sprayLevelOf(0.6, state.year));
  sim.inPit[0] = 1;
  expect(snapshot(state).spray[0]).toBe(0);
  sim.inPit[0] = 0;
  sim.v[0] = 0;
  expect(snapshot(state).spray[0]).toBe(0);
});

test("RF-SIM-11: a moving race field dries the line faster than identical weather without traffic", () => {
  const race = createStepRace(sunday());
  const { field, dt } = race._sim;
  const empty = JSON.parse(JSON.stringify(field));
  for (let k = 0; k < 120; k++) {
    stepFor(race, dt);
    const { state, airC, trackC } = field;
    stepLiveWeather(empty, { dt, state, airC, trackC });
  }
  expect(empty.seconds).toBe(30);
  expect(field.surface.rain).toEqual(empty.surface.rain);
  expect(field.stats.line).toBeLessThan(empty.stats.line);
  expect(empty.stats.line - field.stats.line).toBeGreaterThan(empty.stats.off - field.stats.off);
});

test("Cloud breaks stop rain without erasing water. Restored terrain reproduces the next step", () => {
  const live = createLiveWeather({ seed: "break", state: 5, line: 0.5, off: 0.7 });
  for (let i = 0; i < 440; i++) stepLiveWeather(live, { dt: 0.5, state: 1 });
  expect(live.rainRate).toBe(0);
  expect(live.stats.line).toBeGreaterThan(0);
  expect(live.radar.cloud).toBeLessThan(1);
  const copy = JSON.parse(JSON.stringify(live));
  const options = { dt: 0.25, state: 5 };
  expect(stepLiveWeather(live, options)).toEqual(stepLiveWeather(copy, options));
});
