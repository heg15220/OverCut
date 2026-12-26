/**
 * Q-SIM (docs/manager/QUALI-DRIVERS.md §2-3; RF-WKD-02, RF-SIM-01, RF-SIM-12, RF-3D-03, RNF-05, RNF-07): a session as the
 * view draws it (components/sessionClock.js sessionCarAt over engine/sessionSim sessionPlaceAt), at 60 frames a second.
 *
 *   (a) out of the garage: rolled out to the box, down the pit lane on the engine's profile (never above the era's limit
 *       in the limited zone, never at track speed in the lane as before), onto the track at the end of the exit line
 *       when the engine says so - not 20 s earlier;
 *   (c) the laps: no frame where the car jumps (the garage flash at every line crossing is gone), an out-lap that holds
 *       a steady speed much more than the flying lap scaled down did (lapShape.js, sessions.json laps.shape), and a
 *       flying lap on the era's trace with the race's own amount of braking and accelerating (traceMetrics.js against
 *       the trace: the step race measures the same within a few per cent, session_trace.mjs --race);
 *   determinism: the same seed gives the same places, however the view slices time (RNF-05).
 */

import Ajv from "ajv";
import { fallbackBootstrap } from "../../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../../data/reference";
import balance from "../../data/balance/sessions.json";
import liveView from "../../data/balance/live-view.json";
import sessionsSchema from "../packs/schema/sessions.schema.json";
import liveViewSchema from "../packs/schema/live-view.schema.json";
import { createCareer, createContext, runPractice, sessionOptions } from "../career";
import { loadSeasonPack } from "../packs/seasonPacks";
import { laneGeometry } from "../sim/pitLane";
import { carAt } from "../../components/raceClock";
import { sessionCarAt } from "../../components/sessionClock";
import { advanceTo, carStatus, command, createSession, sessionPlaceAt } from ".";
import { steadyShapeOf } from "./lapShape";
import { speedMetrics } from "./traceMetrics";

const YEARS = [2008, 2013, 2024];
let context = null;
beforeAll(async () => {
  const loaded = await Promise.all(YEARS.map((year) => loadSeasonPack(year)));
  context = createContext(fallbackBootstrap, reference, Object.fromEntries(loaded.map(({ pack }) => [pack.year, pack])));
});

/** A qualifying session of `year` at the round on `circuitId`, the player's first car sent out at t = 0. */
const sessionAt = (year, circuitId) => {
  const career = createCareer(context, { year, teamId: "ferrari", seed: "qsim" });
  career.round = career.world.races.findIndex((race) => race.circuitId === circuitId || race.circuit === circuitId);
  runPractice(career, {});
  const options = { ...sessionOptions(career, "qualifying"), wetness: 0 };
  const state = createSession(options);
  const entrants = options.entrants;
  const teams = [...new Set(entrants.map((e) => e.teamId))];
  const me = entrants.find((e) => e.isUser);
  command(state, "sendOut", me.id, {});
  const car = () => ({ id: me.id, boxSlot: teams.indexOf(me.teamId) / Math.max(1, teams.length - 1), garageBay: 0, history: state.cars.find((c) => c.id === me.id).history, garage: true });
  return { state, id: me.id, car };
};

/** The drawn trace of the car at 60 fps for `seconds`: [{t, x, y, v, phase, place, pose}]. */
const drawn = ({ state, id, car }, seconds, draw = sessionCarAt) => {
  const fps = 60;
  const rows = [];
  for (let f = 0; f <= seconds * fps; f += 1) {
    const t = f / fps;
    advanceTo(state, t);
    const pose = draw === carAt ? carAt(car(), t, state.circuit, state.baseLap) : draw(state, car(), t, state.circuit);
    const prev = rows[rows.length - 1];
    rows.push({ t, pose, v: prev ? Math.hypot(pose.x - prev.pose.x, pose.y - prev.pose.y) * fps : 0, phase: carStatus(state, id, t).runPhase, place: sessionPlaceAt(state, id, t) });
  }
  return rows;
};

const CASES = [
  [2024, "bahrain"],
  [2013, "monaco"],
  [2008, "monza"],
];

describe("Q-SIM: sessions as the view draws them (QUALI-DRIVERS.md §2 Q-SIM a, c)", () => {
  it("sessions.json laps.shape and live-view.json session match their schemas (RNF-07)", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    expect(ajv.validate(sessionsSchema, balance) || ajv.errors).toBe(true);
    expect(ajv.validate(liveViewSchema, liveView) || ajv.errors).toBe(true);
    expect(balance.laps.shape.kinds).toEqual(expect.arrayContaining(["out", "cool", "in"]));
  });

  it.each(CASES)("%i %s: out of the garage down the pit lane at the limit, onto the track where and when the engine joins it (RF-WKD-02, RF-SIM-12)", (year, circuitId) => {
    const session = sessionAt(year, circuitId);
    const rows = drawn(session, 60);
    const { state } = session;
    const geo = laneGeometry(state.circuit);
    const record = state.cars.find((c) => c.id === session.id).history[0];
    const exit = record.garageExit;
    // The places in order: garage, rolled out, the lane, the track - and the track only from the engine's join.
    const order = [];
    rows.forEach((row) => {
      if (order[order.length - 1] !== row.place.where) order.push(row.place.where);
    });
    expect(order.slice(order[0] === "garage" ? 1 : 0, (order[0] === "garage" ? 1 : 0) + 3)).toEqual(["rollout", "lane", "track"]);
    const onLane = rows.filter((row) => row.place.where === "lane");
    // Never above the era's limit where it applies; never at track speed anywhere in the lane (before: 385 km/h).
    onLane.filter((row) => row.place.s >= geo.limitFromS && row.place.s <= geo.limitToS).forEach((row) => expect(row.place.v).toBeLessThanOrEqual(state.lane.vLimit + 1e-6));
    // (drawn speed: the engine's plus the sideways moves between the fast and the working lane)
    onLane.filter((row) => row.place.s >= geo.limitFromS && row.place.s <= geo.limitToS).forEach((row) => expect(row.v).toBeLessThan(state.lane.vLimit * 2));
    // The lane metres only grow, from the box to the end of the lane.
    for (let k = 1; k < onLane.length; k += 1) expect(onLane[k].place.s).toBeGreaterThanOrEqual(onLane[k - 1].place.s - 1e-9);
    // The track from the engine's own join, at the end of the exit line.
    const firstTrack = rows.find((row) => row.place.where === "track" && row.phase !== "GARAGE_EXIT");
    expect(firstTrack.t).toBeGreaterThanOrEqual(exit.trackAt - 1e-9);
    const old = drawn(sessionAt(year, circuitId), 60, carAt);
    const oldTrack = old.find((row) => !row.pose.inPit && !row.pose.garage);
    // Before: on the track long before the engine let the car join.
    expect(oldTrack.t).toBeLessThan(exit.trackAt - 5);
  });

  it.each(CASES)("%i %s: no frame jumps on the out-lap, the flying lap or across the line; the out-lap holds its speed (RF-SIM-01)", (year, circuitId) => {
    const session = sessionAt(year, circuitId);
    const rows = drawn(session, 260);
    const onTrack = rows.filter((row, k) => k > 0 && row.place.where === "track" && rows[k - 1].place.where === "track");
    // No jump on the road: at most the frame's travel at 400 km/h (before: the garage flash at every line, km per frame).
    onTrack.forEach((row) => expect(row.v).toBeLessThan(115));
    const out = rows.filter((row) => row.phase === "OUT_LAP").map((row) => row.v);
    const push = rows.filter((row) => row.phase === "PUSH").map((row) => row.v);
    expect(push.length).toBeGreaterThan(60 * 40);
    const mOut = speedMetrics(out, { dt: 1 / 60 });
    const mPush = speedMetrics(push, { dt: 1 / 60 });
    // The out-lap: at a steady speed over much more of the lap than the flying lap, and far gentler.
    // 0.2, not 0.3: Monaco's surveyed path (atlasGrandPrixRoutes.json, 2026-12-26) has fewer steady stretches (0.249).
    expect(mOut.steadyShare).toBeGreaterThan(0.2);
    expect(mOut.steadyShare).toBeGreaterThan(2 * mPush.steadyShare);
    expect(mOut.meanAbsAccel).toBeLessThan(0.6 * mPush.meanAbsAccel);
    // Before (the flying lap's trace scaled down): far less of it at a steady speed.
    const legacy = drawn(sessionAt(year, circuitId), 200, carAt).filter((row) => row.phase === "OUT_LAP").map((row) => row.v);
    expect(mOut.steadyShare).toBeGreaterThan(speedMetrics(legacy, { dt: 1 / 60 }).steadyShare + 0.08);
  });

  it("the flying lap follows the era's trace: the drawn speed is the trace's within a few per cent (RF-SIM-01)", () => {
    const session = sessionAt(2024, "bahrain");
    const rows = drawn(session, 240).filter((row) => row.phase === "PUSH");
    const c = session.state.circuit;
    const ratios = rows.slice(30).map((row) => {
      const d = ((row.pose.progress % 1) + 1) % 1;
      const i = Math.min(c.speed.length - 1, Math.round(d * c.speed.length) % c.speed.length);
      return row.v / c.speed[i];
    });
    const mean = ratios.reduce((s, x) => s + x, 0) / ratios.length;
    expect(Math.abs(mean - 1)).toBeLessThan(0.05);
  });

  it("the steady shape takes exactly its lap time and never runs faster than the trace (RNF-07)", () => {
    const c = sessionAt(2024, "bahrain").state.circuit;
    [1.2, 1.24, 1.3, 1.6].forEach((ratio) => {
      [false, true].forEach((prep) => {
        const shape = steadyShapeOf(c, ratio, prep);
        expect(shape.timeShare[0]).toBe(0);
        expect(shape.timeShare[shape.timeShare.length - 1]).toBeCloseTo(1, 9);
        for (let k = 1; k < shape.timeShare.length; k += 1) expect(shape.timeShare[k]).toBeGreaterThan(shape.timeShare[k - 1]);
        if (shape.cruise !== null) expect(shape.cruise).toBeGreaterThan(0);
      });
    });
  });

  it("the same seed gives the same places however the view slices time (RNF-05)", () => {
    const a = sessionAt(2024, "bahrain");
    const b = sessionAt(2024, "bahrain");
    advanceTo(a.state, 300);
    for (let t = 0; t <= 300; t += 1 / 7) advanceTo(b.state, t);
    advanceTo(b.state, 300);
    expect(JSON.stringify(b.state.cars.map((c) => c.history))).toEqual(JSON.stringify(a.state.cars.map((c) => c.history)));
    const places = (s) => Array.from({ length: 600 }, (_, k) => JSON.stringify(sessionPlaceAt(s.state, s.id, k * 0.5)));
    expect(places(b)).toEqual(places(a));
  });
});
