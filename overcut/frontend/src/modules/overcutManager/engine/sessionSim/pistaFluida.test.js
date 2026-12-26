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
import { onRacingLine } from "../../three/racingLine";
import { createContinuity } from "../../components/raceClock";
import liveView from "../../data/balance/live-view.json";

const YEARS = [2008, 2012, 2013, 2024];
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

describe("PF-2 round 3: what the session view draws, as the race draws it (PISTA-FLUIDA §3 PF-2)", () => {
  it("2012 albert_park: on the track a session pose carries the step race's speed, gear, rpm, pedals, body and steering, smooth from frame to frame (RF-SIM-01, RF-3D-04)", () => {
    const session = sessionAt(2012, "albert_park", "pf2-drive");
    const { state, id } = session;
    command(state, "sendOut", id, {});
    const fps = 60;
    let prev = null;
    let frames = 0;
    let worst = { pitch: 0, roll: 0, steer: 0, v: 0 };
    let rollMax = 0;
    for (let f = 0; f <= 230 * fps; f += 1) {
      const t = f / fps;
      advanceTo(state, t);
      if (carStatus(state, id, t).runPhase !== "PUSH") continue;
      const p = sessionCarAt(state, { id, boxSlot: 0, garageBay: 0 }, t, state.circuit);
      ["v", "gear", "rpm", "throttle", "brake", "pitch", "roll", "steerRoad", "steerWheel"].forEach((key) => expect(Number.isFinite(p[key])).toBe(true));
      frames += 1;
      rollMax = Math.max(rollMax, Math.abs(p.roll));
      if (prev) {
        worst = { pitch: Math.max(worst.pitch, Math.abs(p.pitch - prev.pitch)), roll: Math.max(worst.roll, Math.abs(p.roll - prev.roll)), steer: Math.max(worst.steer, Math.abs(p.steerRoad - prev.steerRoad)), v: Math.max(worst.v, Math.abs(p.v - prev.v)) };
      }
      prev = p;
    }
    expect(frames).toBeGreaterThan(60 * 40);
    // Degrees per frame at 60 fps (the view guessed them before: the body hit its 4,3° roll clamp on every curve).
    expect(worst.pitch).toBeLessThan(0.3);
    expect(worst.roll).toBeLessThan(0.3);
    expect(worst.steer).toBeLessThan(0.02);
    expect(worst.v).toBeLessThan(2);
    expect(rollMax).toBeLessThan(4);
  });

  it("2012 albert_park: no jump where the pit lane ends and where the out-lap leaves the white exit line (drawn on the racing line)", () => {
    const session = sessionAt(2012, "albert_park", "pf2-join");
    const { state, id } = session;
    command(state, "sendOut", id, {});
    advanceTo(state, 60);
    const fps = 60;
    let prev = null;
    let worst = 0;
    for (let f = 1 * fps; f <= 45 * fps; f += 1) {
      const t = f / fps;
      const place = sessionPlaceAt(state, id, t);
      if (place.where !== "lane" && place.where !== "track") {
        prev = null;
        continue;
      }
      const raw = sessionCarAt(state, { id, boxSlot: 0, garageBay: 0 }, t, state.circuit);
      const p = onRacingLine(state.circuit, raw);
      if (prev) worst = Math.max(worst, Math.hypot(p.x - prev.x, p.y - prev.y) * fps);
      prev = p;
    }
    // Before round 3: 5,6 m in one frame at the end of the lane (≈ 340 m/s) and a drop of 9 m/s at the join.
    // The Atlas lane has a long exit road: the car itself does 60.1 m/s there before it joins.
    expect(worst).toBeLessThan(62);
  });

  it("2012 albert_park: the whole field sent out at once - no car runs backwards or jumps along its lap (lifts never stack below yield.minPaceShare, none before the car is on track; RF-SIM-01, RNF-05)", () => {
    const session = sessionAt(2012, "albert_park", "drive");
    const { state, options } = session;
    options.entrants.forEach((entrant) => command(state, "sendOut", entrant.id, {}));
    const L = state.circuit.length;
    const fps = 10;
    const last = {};
    let back = 0;
    let jump = 0;
    for (let f = 0; f <= 90 * fps; f += 1) {
      const t = f / fps;
      advanceTo(state, t);
      options.entrants.forEach(({ id }) => {
        const place = sessionPlaceAt(state, id, t);
        const progress = place && place.where === "track" && !place.exitLine ? place.laps + place.d : null;
        const prev = last[id];
        if (progress !== null && prev !== null && prev !== undefined) {
          const metres = (progress - prev) * L;
          back = Math.min(back, metres);
          jump = Math.max(jump, metres * fps);
        }
        last[id] = progress;
      });
    }
    // Before round 3: out-lap cars ran backwards at up to 125 m/s and jumped up to 520 m in a frame.
    expect(back).toBeGreaterThan(-0.01);
    expect(jump).toBeLessThan(110);
  });

  it("2012 albert_park: through the view's continuity guard, the lane → exit line hand-over draws no jump (raceClock.movedMetres where each pose is drawn; RF-3D-04)", () => {
    const session = sessionAt(2012, "albert_park", "drive");
    const { state, options } = session;
    options.entrants.forEach((entrant) => command(state, "sendOut", entrant.id, {}));
    advanceTo(state, 50);
    const guard = createContinuity({ circuit: state.circuit, lapRef: 90, config: liveView.continuity });
    const fps = 30;
    const prev = {};
    let worst = 0;
    for (let f = 5 * fps; f <= 45 * fps; f += 1) {
      const t = f / fps;
      guard.frame(t, "live");
      options.entrants.forEach(({ id }) => {
        const place = sessionPlaceAt(state, id, t);
        if (!place || (place.where !== "lane" && place.where !== "track")) {
          prev[id] = null;
          return;
        }
        const p = onRacingLine(state.circuit, guard.pose({ id }, t, sessionCarAt(state, { id, boxSlot: 0, garageBay: 0 }, t, state.circuit)));
        if (prev[id]) worst = Math.max(worst, Math.hypot(p.x - prev[id].x, p.y - prev[id].y) * fps);
        prev[id] = p;
      });
    }
    // Before round 3: held back one frame (the road pose compared off its racing line, 5,4 m away) and let go the
    // next, 150-166 m/s for two frames on every out-lap.
    expect(guard.stats.corrected).toBe(0);
    expect(worst).toBeLessThan(110);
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
