/** RF-SIM-11, RF-WKD-02/03/05, RF-HQ-02, RNF-05/07: the playable sessions use the shared weather field. */
import { fallbackBootstrap } from "../../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../../data/reference";
import { createCareer, createContext, sessionOptions } from "../career";
import { loadSeasonPack } from "../packs/seasonPacks";
import { advanceTo, command, createSession, defaultCompound, nextSegment, replaySession, runSegmentToEnd, sessionResult } from ".";
import { mandatoryDryTyre } from "./sessionClimate";
import { sessionConditions } from "./session";

let career;
beforeAll(async () => {
  const { pack } = await loadSeasonPack(2024);
  const ctx = createContext(fallbackBootstrap, reference, { 2024: pack });
  career = createCareer(ctx, { year: 2024, teamId: "ferrari", seed: "weather-test" });
});

// The two user cars stay parked unless released. No AI or traffic confounders.
const options = (kind = "qualifying") => {
  const opts = sessionOptions(career, kind);
  return { ...opts, entrants: opts.entrants.filter(e => e.isUser), weatherStart: 5, traffic: false };
};

it.each(["practice", "qualifying", "shootout"])("%s has moving rain, separate residual water and the team's radar", kind => {
  const opts = options(kind);
  const s = createSession(opts);
  const { radar, surface } = s.liveWeather;
  const before = surface.rain.slice();
  const depth = surface.mm.slice();
  expect(radar.accuracy).toBe(opts.forecastAccuracy);
  expect(defaultCompound(s)).toBe("inter");
  expect(mandatoryDryTyre(s)).toBeFalsy();
  advanceTo(s, 45);
  expect(s.liveWeather.radar.seconds).toBe(45);
  expect(surface.rain).not.toEqual(before);
  expect(surface.mm).not.toEqual(depth);
  expect(s.cars.every(c => c.spray === 0)).toBe(true);
  expect(sessionConditions(s).trackC).toBeCloseTo(s.liveWeather.trackC, 1);
  // A fixed numeric wetness remains the controlled scenario API.
  expect(createSession({ ...opts, wetness: 0 }).liveWeather).toBeUndefined();
});

it("RF-WKD-05: a dry shootout requires the segment's specified tyre", () => {
  const session = createSession({ ...options("shootout"), weatherStart: 0 });
  expect(session.segments[0].tyre).toBeTruthy();
  expect(mandatoryDryTyre(session)).toBe(session.segments[0].tyre);
});

it("only actual passes remove water, and tyre choice affects the timing on that film", () => {
  const opts = options();
  const run = compound => {
    const s = createSession(opts);
    const driver = s.cars[0];
    const sentOut = compound ? command(s, "sendOut", driver.id, { compound }) : false;
    expect(sentOut).toBe(Boolean(compound));
    advanceTo(s, 120);
    const spray = driver.spray;
    advanceTo(s, 510);
    return { best: driver.best, spray, depth: s.liveWeather.stats.line };
  };
  const stationary = run(null);
  const inter = run("inter");
  const slick = run("soft");
  expect(stationary.spray).toBe(0);
  expect(inter.spray).toBeGreaterThan(0);
  expect(inter.depth).toBeLessThan(stationary.depth);
  expect(inter.best).toBeGreaterThan(0);
  expect(slick.best).toBeGreaterThan(inter.best);
});

it("the same orders reproduce wet timing and water independently of UI cadence and forecast accuracy", () => {
  const opts = options("practice");
  const a = createSession(opts);
  command(a, "sendOut", a.cars[0].id, { compound: "inter", laps: 2 });
  for (const t of [5.1, 21.3, 45, 98.2, 201]) advanceTo(a, t);
  const b = replaySession({ ...opts, forecastAccuracy: 0 }, a.log);
  advanceTo(b, 201);
  expect(b.liveWeather.surface.mm).toEqual(a.liveWeather.surface.mm);
  expect(b.cars[0].history).toEqual(a.cars[0].history);
  expect(sessionResult(b).wetness).toBeGreaterThan(0);
});

it("Q2 advances the same surface through the scheduled break without fictitious laps", () => {
  const s = createSession(options());
  s.segments[0].duration = 10;
  runSegmentToEnd(s, { autopilot: false });
  const { surface } = s.liveWeather;
  const depth = surface.mm.slice();
  nextSegment(s);
  expect(s.liveWeather.seconds).toBe(10 + s.segments[0].breakAfter);
  expect(s.liveWeather.surface).toBe(surface);
  expect(surface.mm).not.toEqual(depth);
  expect(s.fieldLaps).toBe(0);
});
