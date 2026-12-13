/**
 * INC-1 of docs/manager/INCIDENTS.md (§3, §4.1, §4.2; RF-SIM-09, RF-SIM-10, RF-SIM-15, RNF-05, RNF-07): the physics of
 * a car out of control in the step race (engine/sim/crash.js).
 *
 *   - data: race-physics.json crash passes its schema; every block has a status and a source (RNF-07);
 *   - pure: the damage packing of the trail (§3.1 dm) and the touch's victim by the pair's geometry (§4.2);
 *   - scenario (scenarioKit, Bahrain 2024): a spin planned at the next corner leaves the line to the outside, stops,
 *     waits for the car behind to go by and rejoins; with the run-off cut to a metre and a half it hits the barrier
 *     (impact with severity) and still goes on (an error never retires a car: the retirements are f1db's);
 *   - a whole race: the same seed gives the same race byte for byte, with and without the narration (RF-SIM-15,
 *     RNF-05); the retired cars move to a stop off the road (CRASHED / PARKED) instead of freezing on the line.
 */

import Ajv from "ajv";
import schema from "../packs/schema/race-physics.schema.json";
import physicsData from "../../data/balance/race-physics.json";
import { MOTION, SURFACE, contactVictim, crashOn, packDamage, unpackDamage } from "./crash";
import { runScenario, scenarioContext } from "./scenarioKit";
import { fromQuickRace, runStepToFinish, snapshot, stepOnce, toRaceState } from "./index";
import { weekend } from "./simTestKit";

const CRASH = physicsData.crash;
const frac = (value) => value - Math.floor(value);

describe("INC-1 data (RNF-07)", () => {
  it("race-physics.json crash passes its schema, every block with a status and a source", () => {
    const validate = new Ajv({ allErrors: true, strict: true }).compile(schema);
    expect(validate(physicsData) ? [] : validate.errors).toEqual([]);
    expect(crashOn()).toBe(true);
    Object.entries(CRASH)
      .filter(([, value]) => value && typeof value === "object" && !Array.isArray(value))
      .forEach(([key, block]) => {
        expect([key, block.status]).toEqual([key, expect.stringMatching(/^(pending|measured)$/)]);
        expect([key, typeof block.source]).toEqual([key, "string"]);
      });
  });
});

describe("INC-1 pure pieces (§3.1, §4.2)", () => {
  it("packs the damage of the trail in 18 bits and back", () => {
    const states = { frontWing: 3, rearWing: 1, floor: 2, susp: [0, 2, 1, 0], puncture: [false, true, false, true] };
    const bits = packDamage(states);
    expect(bits).toBeLessThan(1 << 18);
    expect(unpackDamage(bits)).toEqual(states);
    expect(packDamage(null)).toBe(0);
  });

  it("nose against tail: the car behind loses the wing, the car in front takes the puncture or the spin; side by side, the drawn car", () => {
    const sim = { P: Float64Array.from([10.5, 10.4999]), lat: Float64Array.from([0, 0.3]), side: { spec: { carWidth: 2 } }, crash: { data: CRASH } };
    // Car 0 is in front by a hair, car 1 nose to its tail (0.3 m across).
    expect(contactVictim(sim, 0, 1, 0, "wing")).toBe(1);
    expect(contactVictim(sim, 0, 1, 1, "puncture")).toBe(0);
    expect(contactVictim(sim, 1, 0, 1, "loss")).toBe(0);
    expect(contactVictim(sim, 0, 1, 0, "retire")).toBe(0);
    expect(contactVictim(sim, 0, 1, 1, "suspension")).toBe(1);
    sim.lat[1] = 1.9;
    expect(contactVictim(sim, 0, 1, 0, "wing")).toBe(0);
    expect(contactVictim(sim, 0, 1, 0, "loss")).toBe(0);
  });
});

/** Plan a spin of car `i` at the first corner apex at least `aheadShare` of a lap in front of it (no draw). */
const planSpin = (state, i, aheadShare = 0.03, loss = 4.5) => {
  const sim = state._sim;
  const tau = frac(sim.tau[i]);
  const apexes = sim.tables.apexes.filter((apex) => apex.tau > tau + aheadShare);
  const apex = apexes.length ? apexes[0] : sim.tables.apexes[0];
  const car = state.cars[i];
  car.pendingMistake = loss;
  car.mistakeKind = "spin";
  sim.mistakeCorner[i] = apex.corner;
  sim.mistakeTau[i] = apex.tau;
  sim.failTau[i] = -1;
  return apex;
};

describe("INC-1 scenario: a spin leaves the line, stops, waits for a gap and rejoins (scenarioKit, Bahrain 2024)", () => {
  let context;
  beforeAll(async () => {
    context = await scenarioContext();
  });

  const spinRun = (extra = {}) => {
    let apex = null;
    const result = runScenario(
      {
        year: 2024,
        circuit: "bahrain",
        seed: "inc1-spin",
        lap: 3,
        at: 0.05,
        laps: 2,
        snapshots: true,
        cars: [{}, { gapSec: 1.2 }],
        onStart: (state, cars) => {
          apex = planSpin(state, cars[0]);
          if (extra.onStart) extra.onStart(state, cars);
        },
      },
      context,
    );
    return { ...result, apex };
  };

  it("leaves the line to the outside by geometry, spins, stops, lets the car behind by and rejoins", () => {
    const { snapshots, state, cars } = spinRun();
    const [spinner, follower] = cars;
    const sim = state._sim;
    const mine = snapshots.map((shot) => ({ clock: shot.clock, me: shot.cars[0], other: shot.cars[1] }));
    const motions = mine.map((row) => row.me.motion);
    // The phases in order: SLIDE, STOPPED, OFF (back to the road), NORMAL.
    const first = (m) => motions.indexOf(m);
    const onset = first(MOTION.SLIDE);
    expect(onset).toBeGreaterThan(0);
    // RF-SIM-07/09: the normal step already reached the spin trigger.
    // The first crash integration must wait one tick. P and v are rounded
    // to four decimal places by scenarioKit (two positions and a speed).
    const triggered = mine[onset].me;
    const travelled = (triggered.P - mine[onset - 1].me.P) * sim.tables.length;
    expect(Math.abs(travelled - triggered.v * sim.dt)).toBeLessThanOrEqual((sim.tables.length + sim.dt / 2) / 1e4);
    expect(triggered.yaw).toBe(0);
    expect(first(MOTION.STOPPED)).toBeGreaterThan(first(MOTION.SLIDE));
    expect(first(MOTION.OFF)).toBeGreaterThan(first(MOTION.STOPPED));
    const back = motions.findIndex((m, k) => k > first(MOTION.OFF) && m === MOTION.NORMAL);
    expect(back).toBeGreaterThan(first(MOTION.OFF));
    // It turned a lot (a spin, not a wobble) and stood still for a while.
    const yawMax = Math.max(...mine.map((row) => Math.abs(row.me.yaw)));
    expect(yawMax).toBeGreaterThan(1.5);
    expect(mine.filter((row) => row.me.motion === MOTION.STOPPED && row.me.v === 0).length * sim.dt).toBeGreaterThanOrEqual(CRASH.spin.stopSec - 1e-9);
    // Off the road: beyond the room of the asphalt at its place.
    const room = (row) => {
      const k = Math.min(sim.side.m - 1, Math.floor(frac(row.me.P) * sim.side.m));
      return row.me.lat < sim.side.lo[k] - 1 || row.me.lat > sim.side.hi[k] + 1;
    };
    expect(mine.some(room)).toBe(true);
    // The car behind went by before it came back onto the road, and nobody drove through it.
    const rejoinAt = mine[back];
    expect(rejoinAt.other.P).toBeGreaterThan(rejoinAt.me.P);
    // Back in the ring and racing at the end of the window.
    expect(state.cars[spinner].status).toBe("running");
    expect(sim.crash.off[spinner]).toBe(0);
    expect(state.cars[follower].status).toBe("running");
  });

  it("with the run-off cut to 1.5 m it hits the barrier (impact, severity) and still goes on", () => {
    const { events, state, cars } = spinRun({
      onStart: (s) => {
        s._sim.crash.widthL.fill(1.5);
        s._sim.crash.widthR.fill(1.5);
      },
    });
    const hits = events.filter((event) => event.type === "impact" && event.kind === "wall" && event.carId === state.cars[cars[0]].id);
    expect(hits.length).toBeGreaterThan(0);
    expect(Math.max(...hits.map((hit) => hit.severity))).toBeGreaterThan(0);
    hits.forEach((hit) => {
      expect(hit.s).toBeGreaterThanOrEqual(0);
      expect(Math.abs(hit.nx)).toBeCloseTo(1, 5);
    });
    expect(state.cars[cars[0]].status).toBe("running");
  });
});

describe("INC-1 whole race (RF-SIM-15, RNF-05)", () => {
  const SEED = "inc1-race";
  const race = (tell = true) => {
    const w = weekend({ seed: SEED });
    const state = fromQuickRace(w.make(), { race: w.race });
    if (!tell) state._sim.duelLive = null;
    const poses = [];
    while (!state.finished) {
      stepOnce(state);
      if (state._sim.steps % 40 === 0) poses.push(snapshot(state).map((car) => `${car.progress.toFixed(5)}:${car.lateral.toFixed(3)}:${car.motion}:${car.yaw}`).join("|"));
    }
    return { state, poses };
  };
  const raceOnly = (state) =>
    JSON.stringify({
      ...toRaceState(state),
      events: state.events.filter((event) => event.type !== "duel"),
      radio: state.radio.filter((message) => !String(message.kind).startsWith("battle-")),
    });

  let told;
  beforeAll(() => {
    told = race(true);
  });

  it("the same seed gives the same race byte for byte, with or without the narration", () => {
    const again = race(true);
    expect(again.poses).toEqual(told.poses);
    expect(raceOnly(again.state)).toBe(raceOnly(told.state));
    const quiet = race(false);
    expect(quiet.poses).toEqual(told.poses);
    expect(raceOnly(quiet.state)).toBe(raceOnly(told.state));
  });

  it("a retired car ends CRASHED or PARKED off the road, not frozen on the line", () => {
    const { state } = told;
    const sim = state._sim;
    const shots = snapshot(state);
    const retired = state.cars.map((car, i) => [car, i]).filter(([car, i]) => car.status === "retired" && sim.crash.cos[i]);
    retired.forEach(([car, i]) => {
      const shot = shots[i];
      expect([car.id, shot.motion]).toEqual([car.id, car.retireReason === "mechanical" || car.retireReason === "fuel" ? MOTION.PARKED : expect.any(Number)]);
      expect([MOTION.CRASHED, MOTION.PARKED]).toContain(shot.motion);
      if (shot.motion !== MOTION.PARKED) return;
      expect(shot.surface).not.toBe(SURFACE.TRACK);
    });
  });
});

describe("INC-1 off: the step race of before (crash.enabled false)", () => {
  it("no crash state, no incident fields set", () => {
    const saved = CRASH.enabled;
    CRASH.enabled = false;
    try {
      const w = weekend({ seed: "inc1-off" });
      const state = fromQuickRace(w.make(), { race: w.race, circuit: undefined });
      expect(state._sim.crash).toBeUndefined();
      for (let k = 0; k < 200; k += 1) stepOnce(state);
      snapshot(state).forEach((car) => {
        expect(car.motion).toBe(0);
        expect(car.yaw).toBe(0);
      });
      runStepToFinish(state);
    } finally {
      CRASH.enabled = saved;
    }
  });
});

describe("INC-3 in the step race: a progressive failure shows before it stops (§4.4, §3.2 failure)", () => {
  // A cooling failure planned on car 5's lap 6 at 70 % of the lap, with 20 s of symptom (race-reliability.json
  // failures, the cooling row): it limps at 60 % with growing steam, stops on that lap, parks and the steam fades.
  const w = weekend({ seed: "inc3-symptom" });
  const state = fromQuickRace(w.make(), { race: w.race });
  const sim = state._sim;
  const i = 5;
  const car = state.cars[i];
  while (!(sim.laps[i] + 1 === 6 && sim.tau[i] > 0.02)) stepOnce(state);
  car.failure = { component: "cooling", group: "engine", mode: "progressive", smoke: 2, symptomSec: 20, limp: 0.6, lap: 6 };
  car.failedComponent = "engine";
  sim.failTau[i] = 0.7;
  sim.failReason[i] = "mechanical";
  sim.crash.symptomTau[i] = Math.max(0.001, 0.7 - 20 / sim.budget[i]);
  const shots = [];
  const from = state.events.length;
  for (let k = 0; k < 4 * 150; k += 1) {
    stepOnce(state);
    const shot = snapshot(state)[i];
    shots.push({ t: sim.clock, motion: shot.motion, smoke: shot.smoke, limp: shot.limp, v: shot.v, status: car.status });
  }
  const events = state.events.slice(from).filter((event) => event.type === "failure" && event.carId === car.id);

  it("emits the symptom, then the stop, on the same lap", () => {
    expect(events.map((event) => event.phase)).toEqual(["symptom", "stop"]);
    events.forEach((event) => expect(event).toMatchObject({ component: "cooling", mode: "progressive", smoke: 2 }));
    expect(events[0].lap).toBe(6);
    expect(events[1].lap).toBe(6);
    expect(car.status).toBe("retired");
    expect(car.retireReason).toBe("mechanical");
  });

  it("limps with steam that grows, then parks and the steam fades out", () => {
    const symptom = shots.filter((row) => row.status === "running" && row.motion === MOTION.LIMP);
    expect(symptom.length).toBeGreaterThan(20);
    symptom.forEach((row) => {
      expect(row.smoke.kind).toBe(2);
      expect(row.limp).toBe(0.6);
    });
    expect(symptom[symptom.length - 1].smoke.rate).toBeGreaterThan(symptom[0].smoke.rate);
    const retired = shots.filter((row) => row.status === "retired");
    expect(retired[0].smoke.rate).toBe(CRASH.smoke.failureRate);
    expect(retired[retired.length - 1].smoke.rate).toBe(0);
    expect(retired[retired.length - 1].motion).toBe(MOTION.PARKED);
  });

  it("is quiet before the symptom (no smoke from the start of the lap)", () => {
    expect(shots[0].smoke.kind).toBe(0);
    expect(shots[0].motion).toBe(MOTION.NORMAL);
  });
});
