/**
 * PISTA-FLUIDA PF-2 (docs/manager/PISTA-FLUIDA.md §2-3; RF-WKD-02, RF-WKD-03, RF-SIM-01, RF-SIM-07, RF-SIM-15, RNF-05,
 * RNF-07): the flying lap and the traffic of a session as the view draws them.
 *
 *   (a) the push starts at the last corner before the line (lapShape.js pushFromOf): from there the prep lap is on the
 *       timed lap's trace, it crosses the line without a step in the speed (the next timed lap's draws are taken at the
 *       start of the lap before), and a slow lap that starts at the line after a fast one lifts from that speed;
 *   (b) the traffic GPS (trafficGps.js, session.js applyGps): slow cars move off the line before a faster car reaches
 *       them, never starting a move inside a braking zone or a corner entry, lift while it goes by and come back; the
 *       timed car loses time only when held up (impeding, with its cause); far fewer cars drawn through each other;
 *   determinism: the same seed gives the same laps and the same sideways moves, however the view slices time.
 */

import Ajv from "ajv";
import { fallbackBootstrap } from "../../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../../data/reference";
import balance from "../../data/balance/sessions.json";
import sessionsSchema from "../packs/schema/sessions.schema.json";
import { createCareer, createContext, runPractice, sessionOptions } from "../career";
import { loadSeasonPack } from "../packs/seasonPacks";
import { sessionCarAt } from "../../components/sessionClock";
import { positionAt } from "../trackData";
import { advanceTo, carStatus, command, createSession, runSegmentToEnd, sessionPlaceAt } from ".";
import { endScaleOf, pushFromOf, steadyShapeOf } from "./lapShape";
import { lateralAt, mayMoveAt, moveZonesOf, warnSecOf, YIELD } from "./trafficGps";
import { lateralSpecFor } from "../sim/lateral";

const YEARS = [2008, 2013, 2024];
let context = null;
beforeAll(async () => {
  const loaded = await Promise.all(YEARS.map((year) => loadSeasonPack(year)));
  context = createContext(fallbackBootstrap, reference, Object.fromEntries(loaded.map(({ pack }) => [pack.year, pack])));
});

const frac = (x) => x - Math.floor(x);

const sessionAt = (year, circuitId, seed = "pf2") => {
  const career = createCareer(context, { year, teamId: "ferrari", seed });
  career.round = career.world.races.findIndex((race) => race.circuitId === circuitId || race.circuit === circuitId);
  runPractice(career, {});
  const options = { ...sessionOptions(career, "qualifying"), wetness: 0 };
  const state = createSession(options);
  const me = options.entrants.find((e) => e.isUser);
  return { state, id: me.id, options };
};

/** The player's car sent out at t = 0, drawn at 60 fps: speed from the engine's lap distance (no drawing geometry). */
const flying = ({ state, id }, seconds) => {
  command(state, "sendOut", id, {});
  const fps = 60;
  const rows = [];
  const L = state.circuit.length;
  for (let f = 0; f <= seconds * fps; f += 1) {
    const t = f / fps;
    advanceTo(state, t);
    const place = sessionPlaceAt(state, id, t);
    const prev = rows[rows.length - 1];
    const progress = place.where === "track" ? place.laps + place.d : null;
    const v = prev && prev.progress !== null && progress !== null ? (progress - prev.progress) * L * fps : null;
    rows.push({ t, progress, d: place.where === "track" ? place.d : null, v, phase: carStatus(state, id, t).runPhase });
  }
  return rows;
};

const traceAt = (circuit, d) => circuit.speed[Math.min(circuit.speed.length - 1, Math.round(d * circuit.speed.length) % circuit.speed.length)];

describe("PF-2 (a): the flying lap from the last corner (PISTA-FLUIDA §2 PF-2)", () => {
  it("sessions.json laps.shape and traffic.yield match the schema; the yield values are pending (RNF-07)", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    expect(ajv.validate(sessionsSchema, balance) || ajv.errors).toBe(true);
    expect(YIELD.status).toBe("pending");
    expect(warnSecOf(1990)).toBeLessThan(warnSecOf(2024));
    expect(warnSecOf(2013, "monaco")).toBe(YIELD.byCircuit.monaco.warnSec);
  });

  it("a prep shape ends on the timed lap's trace from the last corner and takes exactly its time", () => {
    const { state } = sessionAt(2024, "bahrain");
    const c = state.circuit;
    const from = pushFromOf(c);
    expect(from).toBeGreaterThan(0.7);
    [1.2, 1.3].forEach((ratio) => {
      const e = endScaleOf(ratio * state.baseLap, ratio, state.baseLap);
      const shape = steadyShapeOf(c, ratio, true, e);
      expect(shape.timeShare[shape.timeShare.length - 1]).toBeCloseTo(1, 9);
      for (let k = 1; k < shape.timeShare.length; k += 1) expect(shape.timeShare[k]).toBeGreaterThan(shape.timeShare[k - 1]);
      expect(shape.open).toBe(true);
      expect(shape.pushFrom).toBe(from);
    });
  });

  it.each([
    [2024, "bahrain"],
    [2013, "monaco"],
    [2008, "monza"],
  ])("%i %s: from the last corner the prep lap runs at the flying lap's speed and crosses the line without a step (RF-WKD-03, RF-SIM-01)", (year, circuitId) => {
    const session = sessionAt(year, circuitId);
    const rows = flying(session, 240);
    const c = session.state.circuit;
    const from = pushFromOf(c);
    const ratio = (phase) => {
      const r = rows.filter((row) => row.phase === phase && row.d !== null && row.d >= from && row.v !== null);
      return r.reduce((s, row) => s + row.v / traceAt(c, row.d), 0) / r.length;
    };
    const prep = ratio("PUSH_PREP");
    const push = ratio("PUSH");
    // Before PF-2 the prep stretch ran at 0,74-0,84 of the trace (0,82 against 1,01 in Bahrain).
    expect(prep).toBeGreaterThan(push - 0.03);
    // The line: no step in the engine's speed in the frames around the start of the timed lap (before: 7-35 m/s).
    const at = rows.findIndex((row, k) => k > 0 && row.phase === "PUSH" && rows[k - 1].phase !== "PUSH");
    expect(at).toBeGreaterThan(0);
    for (let k = at - 5; k <= at + 5; k += 1) expect(Math.abs(rows[k].v - rows[k - 1].v)).toBeLessThan(1);
  });

  it("2024 bahrain: the lap after the timed one leaves the line at the timed lap's speed and lifts (no drop in one frame)", () => {
    const session = sessionAt(2024, "bahrain");
    const rows = flying(session, 260);
    const end = rows.findIndex((row, k) => k > 0 && rows[k - 1].phase === "PUSH" && row.phase !== "PUSH" && row.v !== null);
    expect(end).toBeGreaterThan(0);
    // Before PF-2: 82 → 64 m/s in one frame in Shanghai, 89 → 70 in Bahrain. Left: one frame of up to 3 m/s (≈ 5 cm)
    // where the view runs on past the line before the step that starts the next lap (open in PISTA-FLUIDA §3).
    for (let k = end - 3; k <= end + 30; k += 1) if (rows[k].v !== null && rows[k - 1].v !== null) expect(Math.abs(rows[k].v - rows[k - 1].v)).toBeLessThan(4);
  });
});

describe("PF-2 round 2: an aborted flying lap eases off (PISTA-FLUIDA §3 PF-2)", () => {
  it("2024 bahrain: the order 'Abortar vuelta' slows the car down over impeded.rampSec, never in one frame", () => {
    const session = sessionAt(2024, "bahrain", "pf2-abort");
    const { state, id } = session;
    command(state, "sendOut", id, {});
    const fps = 60;
    const L = state.circuit.length;
    let aborted = null;
    let prev = null;
    let prevV = null;
    let worst = 0;
    for (let f = 0; f <= 230 * fps; f += 1) {
      const t = f / fps;
      advanceTo(state, t);
      const st = carStatus(state, id, t);
      if (aborted === null && st.runPhase === "PUSH" && st.elapsed > 20) {
        command(state, "abortLap", id);
        aborted = t;
      }
      const place = sessionPlaceAt(state, id, t);
      const progress = place.where === "track" ? place.laps + place.d : null;
      const v = prev !== null && progress !== null ? (progress - prev) * L * fps : null;
      if (aborted !== null && t > aborted && t < aborted + 8 && v !== null && prevV !== null) worst = Math.max(worst, Math.abs(v - prevV));
      prev = progress;
      prevV = v;
    }
    expect(aborted).not.toBeNull();
    expect(state.events.some((event) => event.type === "abort" && event.carId === id)).toBe(true);
    // Before round 2: the speed fell to 1 / abortRest (0,8) of the flying pace in one frame (≈ 15 m/s).
    expect(worst).toBeLessThan(2);
  });
});

describe("PF-2 (b): the traffic GPS (PISTA-FLUIDA §2 PF-2)", () => {
  let run = null;
  beforeAll(() => {
    // A whole Q1 in Bahrain 2024, every car on autopilot, drawn at 5 fps the way Race3D places the cars.
    const { state } = sessionAt(2024, "bahrain", "pf2-traffic");
    state.cars.forEach((car) => car.isUser && command(state, "autopilot", car.id));
    const fps = 5;
    const L = state.circuit.length;
    const width = lateralSpecFor(2024).carWidth;
    let passes = 0;
    let through = 0;
    const order = new Map();
    for (let f = 1; !state.over && state.segment === 0 && f < 20000; f += 1) {
      const t = f / fps;
      advanceTo(state, t);
      if (state.segment !== 0 || state.over) break;
      const drawn = state.cars
        .map((car) => ({ car, pose: sessionCarAt(state, { id: car.id, boxSlot: 0, garageBay: 0 }, t, state.circuit) }))
        .filter(({ pose }) => !pose.inPit && !pose.garage && !pose.stopped)
        .map(({ car, pose }) => ({ id: car.id, along: frac(pose.progress) * L, axis: positionAt(state.circuit, frac(pose.progress), pose.lateral ?? 0).axisOffset }));
      for (let i = 0; i < drawn.length; i += 1) {
        for (let j = i + 1; j < drawn.length; j += 1) {
          let gap = drawn[i].along - drawn[j].along;
          if (gap > L / 2) gap -= L;
          if (gap < -L / 2) gap += L;
          const key = `${drawn[i].id}|${drawn[j].id}`;
          const sign = Math.sign(gap);
          if (Math.abs(gap) < 30 && order.has(key) && order.get(key) !== sign && sign !== 0) {
            passes += 1;
            if (Math.abs(drawn[i].axis - drawn[j].axis) < width) through += 1;
          }
          order.set(key, sign);
        }
      }
    }
    run = { state, passes, through };
  });

  it("slow cars move off the racing line and back, never starting a move in a braking zone or a corner entry (RF-SIM-07)", () => {
    const { state } = run;
    const zones = moveZonesOf(state.circuit);
    let moves = 0;
    let bad = 0;
    state.cars.forEach((car) => {
      (car.lat || []).forEach((move) => {
        if (Math.abs(move.to - move.from) <= 0.05) return;
        moves += 1;
        const place = sessionPlaceAt(state, car.id, move.at + 1e-6);
        if (place?.where === "track" && !mayMoveAt(zones, frac(place.d))) bad += 1;
      });
    });
    expect(moves).toBeGreaterThan(20);
    // Sampled at the step's end; the zone check is on 5 points of the move (a sample may land on a zone's edge).
    expect(bad / moves).toBeLessThan(0.03);
  });

  it("the cars that are passed are mostly off the line: far fewer drawn through each other than before (≈ 95 % of passes then)", () => {
    const { passes, through } = run;
    expect(passes).toBeGreaterThan(20);
    // Round 2 (planned passes, held cars kept behind): Bahrain 2024 Q1 0 of 85 (round 1: 6 of 78).
    expect(through / passes).toBeLessThan(0.08);
  });

  it("an impeding names its cause and costs the timed car a lift (its loss in the lap, never a step in its speed)", () => {
    const { state } = run;
    const events = state.events.filter((event) => event.type === "impeding" && event.segment === 0);
    events.forEach((event) => {
      expect(["misjudged", "noRoom"]).toContain(event.cause);
      if (event.outcome === "lift") expect(event.lossSec).toBeGreaterThanOrEqual(balance.traffic.impeding.lossSec.p25 - 1e-9);
    });
    const lifted = state.cars.flatMap((car) => car.history).filter((record) => record.lifts?.length);
    expect(lifted.length).toBeGreaterThan(0);
    lifted.forEach((record) => record.lifts.forEach((lift) => expect(lift.dur).toBeGreaterThanOrEqual(2 * lift.loss)));
  });

  it("the drawn lateral is continuous: no sideways jump between two frames on the track", () => {
    const { state } = run;
    state.cars.forEach((car) => {
      (car.lat || []).forEach((move, index) => {
        // Every move on the track starts where the car was (a reset to the line is made in the pit lane or garage).
        if (move.from === 0 && move.to === 0) return;
        const before = lateralAt({ lat: car.lat.slice(0, index) }, move.at);
        expect(Math.abs(before - move.from)).toBeLessThan(0.01);
      });
    });
  });

  it("determinism: the same seed gives the same laps and sideways moves however the view slices time (RF-SIM-15, RNF-05)", () => {
    const a = sessionAt(2024, "bahrain", "pf2-det");
    const b = sessionAt(2024, "bahrain", "pf2-det");
    [a, b].forEach(({ state }) => state.cars.forEach((car) => car.isUser && command(state, "autopilot", car.id)));
    advanceTo(a.state, 400);
    for (let t = 0; t <= 400; t += 1 / 7) advanceTo(b.state, t);
    advanceTo(b.state, 400);
    expect(JSON.stringify(b.state.cars.map((c) => [c.history, c.lat]))).toEqual(JSON.stringify(a.state.cars.map((c) => [c.history, c.lat])));
    expect(JSON.stringify(b.state.events)).toEqual(JSON.stringify(a.state.events));
    runSegmentToEnd(a.state);
    expect(a.state.events.some((event) => event.type === "flag")).toBe(true);
  });
});
