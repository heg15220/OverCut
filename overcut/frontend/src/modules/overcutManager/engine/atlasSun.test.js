/** RF-3D-03/04 RF-SIM-11 RNF-05/06/07 SRS §7.2. */
import { catalog, loadSite } from "../components/atlas/atlasData";
import { lookContextFor, lookAt, solarPosition, siteFor } from "../three/sky";
import { sessionLookOf } from "../three/lighting/session";
import { atlasSunSite } from "./atlasSun";
import { climateFor, hourlyConditions, raceRainChance, weatherTimeline } from "./weather";
import { createLiveWeather } from "./weather/live";
import { atlasRace } from "./customSeason";
import { elevationProfileCm } from "./atlasPath";
import { circuitFor } from "./venue";

test("the viewer, session and asphalt use the same local sun on every outdoor site", () => {
  const date = "2014-06-15";
  for (const { id, available, lat, lon } of catalog) {
    const ref = "atlas-" + id;
    const site = siteFor({ ref, date });
    if (!available) {
      expect(site).toBeNull();
      continue;
    }
    expect(site).toMatchObject({ lat, lon, tzHours: expect.any(Number), indoor: id === 74 });
    const ctx = lookContextFor({ circuit: { ref }, session: { date, startLocal:"13:00" }, tau: 3600 });
    if (site.indoor) {
      expect(ctx).toBeNull();
      continue;
    }
    const race = { atlasId:id, date };
    expect(ctx.hour).toEqual(14);
    const conditions = hourlyConditions({ race, hour:14 });
    expect(conditions.sunElevationDeg).toBeCloseTo(solarPosition(ctx).trueElevationDeg, 2);
    expect(lookAt(ctx).sun.elevationDeg).toBeCloseTo(solarPosition(ctx).elevationDeg, 6);
    expect(lookContextFor({ circuit: { ref }, session:{date} })).toEqual(ctx);
  }
  expect(atlasSunSite("87", date)).toBeNull();
  expect(lookContextFor({circuit:{ref:"atlas-87"}})).toBeNull();
});

test("civil offsets include half-hours, historical rules and the actual day of the session", () => {
  const at = (id, date) => atlasSunSite(id, date).tzHours;
  expect(at(6, "2024-01-03")).toBe(10.5);
  expect(at(6, "2024-07-14")).toBe(9.5);
  expect(at(9, "2019-08-01")).toBe(-5);
  expect(at(9, "2024-08-01")).toBe(-6);
  expect(at(87, "2024-03-31")).toBe(2);
  expect(at(87, "1950-07-16")).toBe(1);
  const friday = sessionLookOf({ circuitId:"atlas-87", year:2024, raceDate:"2024-03-31", clock:{day:-2,seconds:36000} });
  expect(friday).toMatchObject({ date:"2024-03-29", tzHours:1, startLocal:"10:00" });
  expect(at(87, "2040-01-01")).toBeNull();
});

test("local heat responds to the season and the start without swapping statistical rain models", () => {
  const race = { packCircuitId:"atlas-87", date:"2014-06-15" };
  const timeline = r => weatherTimeline({ race:r, laps:2, startState:0, seed:"local", liveClimate:true });
  const a = timeline(race);
  expect(a.climate).toBe("global");
  expect(a.solarTrack).toBe(true);
  expect(a.sunElevation[0]).toBeGreaterThan(60);
  expect(a).toEqual(timeline(race));
  const b = timeline({ ...race, sessions:[{ kind:"race", startLocal:"23:00" }] });
  expect(b.night).toBe(true);
  expect(b.sunElevation[0]).toBeLessThan(0);
  expect(b.track[0]).toBeLessThan(a.track[0]);
  expect(b.states).toEqual(a.states);
  expect(b.air).toEqual(a.air);
  expect(climateFor(race).matrix).toBe(climateFor({}).matrix);
  expect(timeline({ ...race,packCircuitId:"other" }).sunElevation[0]).toBeNull();
});

test("Chili Bowl cannot receive outdoor sunlight or precipitation, even with a forced wet start", () => {
  const race = { circuitId:"atlas-74", date:"2014-06-15" };
  const a = weatherTimeline({race, laps:100, startState:6, seed:"storm", liveClimate:true});
  expect(raceRainChance(race)).toBe(0);
  expect(a.forecast).toBe(0);
  expect(a.sunElevation.every(s=>s === null)).toBe(true);
  expect(a.rain.every(r=>r === 0)).toBe(true);
  expect(a.wetness.every(r=>r === 0)).toBe(true);
});

test("the wet surface follows the deck over the actual saved distance and legacy saves still load", async () => {
  const profile = elevationProfileCm([[0,0,0],[1,1,0],[10,10,0],[10,10,10],[0,0,10]]);
  expect(profile[profile.length/4]).toEqual(1000);
  expect(profile[profile.length/8]).toEqual(500);
  const race = atlasRace(await loadSite(87));
  const old = circuitFor({...race, atlasElevationCm: undefined});
  const circuit = circuitFor(race);
  expect(old).not.toBe(circuit);
  const { surface } = createLiveWeather({circuit, race, seed:"surface"});
  expect(surface.elevations).toEqual(race.atlasElevationCm.map(y => y / 100));
  expect(Math.max(...surface.elevations) - Math.min(...surface.elevations)).toBeGreaterThan(80);
  expect(createLiveWeather({circuit:old, race, seed:"surface"}).surface.elevations).toBeUndefined();
});
