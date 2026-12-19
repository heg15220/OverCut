import Ajv from "ajv";
import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../data/reference";
import tuning from "../data/balance/setup.json";
import schema from "./packs/schema/setup.schema.json";
import {
  createCareer, createContext, createWeekendRace, createWeekendSession, runPractice, runQualifyingSession,
  runSetupLap, sessionOptions, setSetup, setupStateOf, commitPracticeSession,
} from "./career";
import { validateCareer } from "./save";
import { advanceTo, command, createSession, replaySession, sessionResult } from "./sessionSim/session";
import { FEELINGS, feelingsOf, neutralSetup, scaleOf, setupLapTime } from "./setup";

const context = createContext(fallbackBootstrap, reference);
const start = (setupMode, gp = "Italian Grand Prix") => {
  const career = createCareer(context, { year: 2024, teamId: "ferrari", seed: "pit-wall", mode: "free", setupMode });
  career.round = career.world.races.findIndex(r => r.name === gp);
  expect(career.round).toBeGreaterThanOrEqual(0);
  return career;
};

const low = { ...neutralSetup(), frontWing: 20, rearWing: 20 };
const high = { ...neutralSetup(), frontWing: 80, rearWing: 80 };

// One car, dry surface and identical fuel and tyres isolate the actual clock from traffic and strategy.
const stint = (options, setup) => {
  const user = options.entrants.find(e => e.isUser);
  const state = createSession({ ...options, entrants: [user], wetness: 0, liveClimate: false, traffic: false });
  expect(command(state, "sendOut", user.id, { programme: "setup", laps: 2, setup })).toBe(true);
  advanceTo(state, 510);
  const car = state.cars[0];
  expect(car.runs[0].laps).toBe(2);
  return { car, state, time: car.runs[0].average };
};

test("tuning schema, early ride height and legacy saves", () => {
  const validate = new Ajv().compile(schema);
  validate(tuning);
  expect(validate.errors).toBeNull();
  expect(scaleOf("frontWing", 1989, 50)).toContain("mm");
  expect(scaleOf("frontWing", 1990, 50)).toContain("°");
  const old = start();
  delete old.setupMode;
  expect(validateCareer(old).setupMode).toBe("open");
});

test("Fixed seals the whole grid, including live commands, skipped practice and save/load", () => {
  const career = validateCareer(JSON.parse(JSON.stringify(start("fixed"))));
  const options = sessionOptions(career, "practice");
  const { car } = stint(options, high);
  expect(car.setup).toEqual(neutralSetup());
  expect(car.baseWithoutSetup).toBeUndefined();
  setSetup(career, car.id, high);
  expect(runSetupLap(career, car.id)).toBeNull();
  expect(setupStateOf(career, car.id).setup).toEqual(neutralSetup());
  runPractice(career, { [car.id]: "quali" });
  expect(career.weekend.feedback).toEqual({});
  for (const { id } of options.entrants) {
    expect(career.weekend.setups[id]).toEqual(neutralSetup());
    expect(career.weekend.practice[id]).toEqual(career.weekend.practice[car.id]);
    expect(career.weekend.practice[id]).toMatchObject({ setup: 0, wear: 1, quali: 0, wing: 0, traction: 0 });
  }
});

test.each([["Italian Grand Prix", low, high], ["Monaco Grand Prix", high, low]])(
  "%s rewards the appropriate wing level on the actual practice clock, grid and race car",
  (gp, faster, slower) => {
    const career = start("open", gp);
    const options = sessionOptions(career, "practice");
    const a = stint(options, faster);
    const b = stint(options, slower);
    expect(a.time).toBeLessThan(b.time);
    const id = a.car.id;
    const target = options.setupTargets[id];
    const base = a.car.baseWithoutSetup;
    expect(command(a.state, "sendOut", id, { programme: "setup", laps: 2, setup: target })).toBe(true);
    advanceTo(a.state, 1800);
    expect(a.car.base).toBeCloseTo(base + setupLapTime(1));
    expect(a.car.runs[0].setup).toEqual(faster);
    expect(a.car.runs[1].setup).toEqual(target);
    commitPracticeSession(career, sessionResult(a.state));
    expect(career.weekend.runs[id].count).toBe(2);
    expect(career.weekend.feedback[id].score).toBe(100);
    setSetup(career, id, slower);
    expect(career.weekend.setups[id]).toEqual(target);
    const other = start("open", gp);
    setSetup(other, id, slower);
    runPractice(other);
    const quali = c => createWeekendSession(c, "qualifying").cars.find(car => car.id === id).base;
    expect(quali(career)).toBeLessThan(quali(other));
    runQualifyingSession(career);
    expect(createWeekendRace(career).cars.find(car => car.id === id).setup).toBeCloseTo(setupLapTime(1));
    for (const entry of options.entrants.filter(e => !e.isUser)) {
      expect(options.setups[entry.id]).toEqual(other.weekend.setups[entry.id]);
      expect(career.weekend.practice[entry.id]).toEqual(other.weekend.practice[entry.id]);
    }
  });

test("autopilot and its replay use the slider values selected before skipping", () => {
  const options = sessionOptions(start("open"), "practice");
  const user = options.entrants.find(e => e.isUser);
  const solo = { ...options, entrants: [user], wetness: 0, liveClimate: false };
  const state = createSession(solo);
  command(state, "autopilot", user.id, high);
  const replay = replaySession(solo, state.log);
  for (const session of [state, replay]) {
    advanceTo(session, 1800);
    expect(session.cars[0].runs[0].setup).toEqual(high);
  }
});

test("driver-specific learning narrows the estimates and retains the best measured setup", () => {
  const career = start("open");
  const options = sessionOptions(career, "practice");
  const [pilot, mate] = options.entrants.filter(e => e.isUser);
  const id = pilot.id;
  const ideal = options.setupTargets[id];
  setSetup(career, id, ideal);
  const first = runSetupLap(career, id, "setup", { laps: 2 });
  setSetup(career, id, high);
  const next = runSetupLap(career, id, "setup", { laps: 6 });
  expect(next.best.setup).toEqual(ideal);
  expect(next.last.setup).toEqual(high);
  expect(next.knowledge).toBeGreaterThan(first.knowledge * 2);
  expect(setupStateOf(career, mate.id).runs.count).toBe(0);
  for (const key of FEELINGS) {
    const { lo, hi } = next.report[key];
    expect(lo).toBeGreaterThanOrEqual(first.report[key].lo);
    expect(hi).toBeLessThanOrEqual(first.report[key].hi + 1e-10);
    expect(feelingsOf(ideal)[key]).toBeGreaterThanOrEqual(lo);
    expect(feelingsOf(ideal)[key]).toBeLessThanOrEqual(hi);
  }
  expect(validateCareer(JSON.parse(JSON.stringify(career))).weekend.runs[id].best).toEqual(next.best);
});
