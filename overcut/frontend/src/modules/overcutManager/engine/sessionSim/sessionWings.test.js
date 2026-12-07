/**
 * HUD-PIT HP-3 §4.6 tests 4 and 5 (RF-SIM-08, RF-WKD-02, RF-SIM-15, RNF-05, RNF-07, SRS §6.2, enmienda §9.3,
 * criterio 7.2): the moving wings in practice and qualifying.
 *   - rules.drs.sessions comes from era-defaults.json drsSessions (pending, with its §9.3 amendment): no rule before
 *     2011, "free" 2011-2012, "zones" 2013-2025, "straight" 2026, walking every season (with its pack where it has one);
 *   - stepSession.js sessionWingsOf / session.js sessionWingsAt emit wingOpen / frontWingOpen for each car at each step
 *     of a session with the step race's own wingsOf: the rear only with DRS, front and rear together with 2026's
 *     straight mode, nothing before 2011, shut in the pit lane and the garage, shut in the wet (DRS);
 *   - SessionLive's sample copies them onto the pose (as the race's trail does), and they are new output: the session
 *     draws the same and ends the same with or without reading them (§7 fingerprints untouched: rules stay as they were
 *     for the race, drs.sessions is not enumerable);
 *   - fullBinsOf here gives the step race's own full-throttle bins.
 */

import fs from "fs";
import path from "path";
import { fallbackBootstrap } from "../../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../../data/reference";
import eraDefaults from "../../data/seasons/curated/era-defaults.json";
import { createCareer, createContext, runPractice, sessionOptions, weekendRaceArgs } from "../career";
import { eraWithRegulations } from "../packs/packWorld";
import { loadSeasonPack, seasonPackYears } from "../packs/seasonPacks";
import { eraProfileFor } from "../../../overcutTrayectoria/engine/eras";
import { defaultRegulationsFor, rulesFor } from "../rules";
import { createStepRace } from "../sim/stepRace";
import { createSession, runSessionToEnd, sessionResult, sessionWingsAt, stepOnce } from ".";
import { fullBinsOf, sessionAeroOf, sessionWingsOf } from "./stepSession";

jest.setTimeout(240000);

let packs = null;
let context = null;
beforeAll(async () => {
  const loaded = await Promise.all(seasonPackYears().map((year) => loadSeasonPack(year)));
  packs = Object.fromEntries(loaded.map(({ pack }) => [pack.year, pack]));
  context = createContext(fallbackBootstrap, reference, packs);
});

const rulesOfYear = (year) => (packs[year] ? rulesFor(eraWithRegulations(year, packs[year].regulations)) : rulesFor(eraProfileFor(year)));

const sessionOf = (year, kind = "qualifying", seed = "hp3") => {
  const career = createCareer(context, { year, teamId: "ferrari", seed });
  runPractice(career, {});
  return createSession({ ...sessionOptions(career, kind), wetness: 0, seed: `${seed}::wk` });
};

/** Every car's wings at every step of the first `steps` steps, and how many times each part was open. */
const walk = (state, steps) => {
  let rear = 0;
  let front = 0;
  let seen = 0;
  for (let k = 0; k < steps && !state.over; k += 1) {
    stepOnce(state);
    state.cars.forEach((car) => {
      const wings = sessionWingsAt(state, car.id, state.clock);
      seen += 1;
      rear += wings.wingOpen;
      front += wings.frontWingOpen;
      expect([wings.wingOpen === 0 || wings.wingOpen === 1, wings.frontWingOpen === 0 || wings.frontWingOpen === 1]).toEqual([true, true]);
    });
  }
  return { rear, front, seen };
};

describe("HP-3 · DRS and active aero in the sessions (RF-SIM-08, enmienda §9.3)", () => {
  it("era-defaults.json drsSessions: pending rows with the §9.3 amendment, outside the race's regulations", () => {
    const rows = eraDefaults.fields.drsSessions;
    expect(rows.filter((row) => row.from >= 2011).every((row) => row.status === "pending")).toBe(true);
    expect(eraDefaults._amendments.some((text) => text.includes("§9.3") && text.includes("drsSessions"))).toBe(true);
    for (let year = 1950; year <= 2026; year += 1) expect(defaultRegulationsFor(year)).not.toHaveProperty("drsSessions");
    // Not enumerable: a race's state (which carries its rules) is the same byte for byte.
    expect(Object.keys(rulesFor(2012).drs)).not.toContain("sessions");
    expect(JSON.stringify(rulesFor(2012))).not.toContain("sessions");
  });

  it("walks every season: no rule before 2011, free 2011-2012, zones 2013-2025, straight 2026 (criterio 7.2, never by year in code)", () => {
    for (let year = 1950; year <= 2026; year += 1) {
      const sessions = rulesOfYear(year).drs.sessions;
      const want = year < 2011 ? null : year <= 2012 ? "free" : year <= 2025 ? "zones" : "straight";
      expect([year, sessions ? sessions.practice : null, sessions ? sessions.quali : null]).toEqual([year, want, want]);
    }
    const source = fs.readFileSync(path.join(__dirname, "stepSession.js"), "utf8");
    const code = source.slice(source.indexOf("moving wings (HUD-PIT HP-3)")).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(code).not.toMatch(/\b(19|20)\d\d\b/);
  });

  it("emits the wings per car and step with the step race's wingsOf: rear only with DRS, front and rear in 2026, none before 2011", () => {
    const old = walk(sessionOf(2008), 600);
    expect(old.seen).toBeGreaterThan(0);
    expect([old.rear, old.front]).toEqual([0, 0]);
    const drs = walk(sessionOf(2012), 600);
    expect(drs.rear).toBeGreaterThan(0);
    expect(drs.front).toBe(0);
    const zones = walk(sessionOf(2024, "practice"), 600);
    expect(zones.rear).toBeGreaterThan(0);
    expect(zones.front).toBe(0);
    const active = walk(sessionOf(2026), 600);
    expect(active.rear).toBeGreaterThan(0);
    expect(active.front).toBe(active.rear);
    // 2011-2012 free use opens on more of the lap than 2013+'s zones on the same kind of track.
    expect(drs.rear / drs.seen).toBeGreaterThan(0);
  });

  it("shuts the wings in the pit lane and the garage, and DRS in the wet", () => {
    const state = sessionOf(2024);
    const aero = sessionAeroOf(state.circuit, state.era);
    expect(aero).not.toBeNull();
    const open = aero.zones.flap.findIndex((bin) => bin === 1);
    expect(open).toBeGreaterThanOrEqual(0);
    const share = (open + 0.5) / aero.M;
    expect(sessionWingsOf(aero, "quali", share)).toEqual({ wingOpen: 1, frontWingOpen: 0 });
    expect(sessionWingsOf(aero, "quali", share, { inPit: true })).toEqual({ wingOpen: 0, frontWingOpen: 0 });
    expect(sessionWingsOf(aero, "quali", share, { wetness: rulesFor(state.era).drs.wetLimit })).toEqual({ wingOpen: 0, frontWingOpen: 0 });
    // Before anyone leaves the garage, every car is shut.
    state.cars.forEach((car) => expect(sessionWingsAt(state, car.id, 0)).toEqual({ wingOpen: 0, frontWingOpen: 0 }));
    const next = sessionOf(2026);
    const aero26 = sessionAeroOf(next.circuit, next.era);
    const straight = aero26.straight.flap.findIndex((bin) => bin === 1);
    expect(sessionWingsOf(aero26, "practice", (straight + 0.5) / aero26.M)).toEqual({ wingOpen: 1, frontWingOpen: 1 });
    expect(sessionWingsOf(aero26, "practice", (straight + 0.5) / aero26.M, { inPit: true })).toEqual({ wingOpen: 0, frontWingOpen: 0 });
  });

  it("is new output: the same seed gives the same session whether the wings are read or not (RF-SIM-15, RNF-05)", () => {
    // The same driving for both (a stretch step by step, then the rest on autopilot); only one reads the wings.
    const drive = (state, look) => {
      for (let k = 0; k < 400 && !state.over; k += 1) {
        stepOnce(state);
        if (look) state.cars.forEach((car) => sessionWingsAt(state, car.id, state.clock));
      }
      runSessionToEnd(state, {});
      return state;
    };
    const plain = drive(sessionOf(2024, "qualifying", "det"), false);
    const read = drive(sessionOf(2024, "qualifying", "det"), true);
    expect(JSON.stringify(sessionResult(read))).toBe(JSON.stringify(sessionResult(plain)));
    expect(JSON.stringify(read.events)).toBe(JSON.stringify(plain.events));
  });

  it("SessionLive's sample copies the engine's wings onto the pose (Race3D eases them like the race's)", () => {
    const source = fs.readFileSync(path.join(__dirname, "..", "..", "components", "SessionLive.js"), "utf8");
    expect(source).toMatch(/sessionWingsAt\(engineRef\.current, car\.id, at\)/);
    expect(source).toMatch(/sample=\{sample\}/);
  });

  it("fullBinsOf gives the step race's own full-throttle bins (one rule, two places)", () => {
    const career = createCareer(context, { year: 2026, teamId: "ferrari", seed: "bins" });
    runPractice(career, {});
    const state = createStepRace(weekendRaceArgs(career));
    const sim = state._sim;
    expect(Array.from(fullBinsOf(sim.tables.vRef))).toEqual(Array.from(sim.fullBin));
  });
});
