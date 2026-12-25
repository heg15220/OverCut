/**
 * INC-2 of docs/manager/INCIDENTS.md (§4.3; RF-DEV-08, RF-SIM-09, RF-SIM-12, RF-SIM-15, RNF-05, RNF-07): the damage of
 * every car's parts in a step race (engine/sim/raceDamage.js and its calls in stepRace.js).
 *
 *   - data: race-damage.json passes its schema, every block with a status and a source;
 *   - pure: the part a barrier hit touches from its angle, the states by severity (a running car's suspension at most
 *     bent), the wheel of a touch, the step-only loss, the career's part names;
 *   - scenario (Bahrain 2024): a spin into a barrier a metre and a half away damages the part that hits, with its
 *     `partDamage` event, and the car races on;
 *   - races: the touches give parts on their wheels (the trail's `dm` packs them), a changed nose takes the front wing
 *     back to perfect, and development/damage.js reads the race's part damage for every team.
 */

import Ajv from "ajv";
import schema from "../packs/schema/race-damage.schema.json";
import DAMAGE from "../../data/balance/race-damage.json";
import { careerDamageOf, extraLossOf, freshParts, stateBy, touchWheelOf, wallDamage, wallHitOf, wheelOf, wingStateOf } from "./raceDamage";
import { packDamage, unpackDamage } from "./crash";
import { runScenario, scenarioContext } from "./scenarioKit";
import { fromQuickRace, snapshot, stepOnce } from "./index";
import { weekend } from "./simTestKit";
import { raceIncidents, rollDamage } from "../development/damage";

const frac = (value) => value - Math.floor(value);

describe("INC-2 data (RNF-07)", () => {
  it("race-damage.json passes its schema, every block with a status and a source", () => {
    const validate = new Ajv({ allErrors: true, strict: true }).compile(schema);
    expect(validate(DAMAGE) ? [] : validate.errors).toEqual([]);
    Object.entries(DAMAGE)
      .filter(([, value]) => value && typeof value === "object" && !Array.isArray(value))
      .forEach(([key, block]) => {
        expect([key, block.status]).toEqual([key, expect.stringMatching(/^(pending|measured)$/)]);
        expect([key, typeof block.source]).toEqual([key, "string"]);
      });
  });
});

describe("INC-2 pure pieces (§4.3)", () => {
  it("the part that hits a barrier comes from the angle of the hit in the car's frame", () => {
    // Barrier on the right (+1). Going straight: the right side. Nose to the right (90°): the nose. Tail to it: the gearbox.
    expect(wallHitOf(0, 1)).toEqual({ area: "side", right: true, front: true });
    expect(wallHitOf(Math.PI / 2, 1).area).toBe("front");
    expect(wallHitOf(-Math.PI / 2, 1).area).toBe("rear");
    expect(wallHitOf(0, -1)).toEqual({ area: "side", right: false, front: true });
  });

  it("states by severity; a running car keeps at most a bent suspension, a retired one may break it", () => {
    expect(stateBy(0.05, DAMAGE.wall.wingThresholds)).toBe(0);
    expect(stateBy(0.99, DAMAGE.wall.wingThresholds)).toBe(3);
    const parts = freshParts();
    const side = wallDamage(parts, { area: "side", right: true, front: false }, 0.99, true);
    expect(side).toContainEqual({ part: "susp", wheel: wheelOf(false, true), state: DAMAGE.wall.maxSuspRunning });
    expect(wallDamage(parts, { area: "side", right: true, front: false }, 0.99, false)).toContainEqual({ part: "susp", wheel: 3, state: 2 });
    expect(wallDamage(parts, { area: "front", right: false, front: true }, 0.99, true)).toContainEqual({ part: "frontWing", state: 3 });
    parts.frontWing = 3;
    expect(wallDamage(parts, { area: "front", right: false, front: true }, 0.99, true).some((c) => c.part === "frontWing")).toBe(false);
  });

  it("a touch hits the rear wheel of the car in front and the front wheel of the car behind, on the other car's side", () => {
    expect(touchWheelOf({ victimInFront: true, otherToRight: true })).toBe(3);
    expect(touchWheelOf({ victimInFront: false, otherToRight: false })).toBe(0);
  });

  it("the step-only loss, the wing's state and the career's names", () => {
    const parts = freshParts();
    expect(extraLossOf(parts)).toBe(0);
    parts.susp[1] = 1;
    parts.sidepod = 2;
    expect(extraLossOf(parts)).toBeCloseTo(DAMAGE.suspension.bentLossSec + DAMAGE.wall.sidepodLossSec[2], 9);
    expect(wingStateOf(0)).toBe(0);
    expect(wingStateOf(DAMAGE.wing.lightUpTo)).toBe(1);
    expect(wingStateOf(DAMAGE.wing.heavyUpTo + 0.01)).toBe(3);
    expect(careerDamageOf("susp", 2)).toEqual({ part: "suspension", severity: "destroyed" });
    expect(careerDamageOf("tyre", 3)).toBeNull();
  });

  it("development/damage.js takes the measured parts as hits and does not roll the touches again", () => {
    const incidents = [
      { driverId: "d", kind: "contact" },
      { driverId: "d", kind: "parts", part: "frontWing", severity: "heavy" },
    ];
    const hits = rollDamage({ incidents, seed: "s", year: 2024, round: 1, driverId: "d", parts: ["frontWing", "floor", "suspension"] });
    expect(hits).toEqual([{ part: "frontWing", severity: "heavy" }]);
    const state = { cars: [{ id: "c1", driverId: "d" }], events: [{ type: "partDamage", carId: "c1", part: "susp", wheel: 2, state: 1 }] };
    expect(raceIncidents(state)).toEqual([{ driverId: "d", kind: "parts", part: "suspension", severity: "heavy" }]);
  });
});

describe("INC-2 scenario: a spin into the barrier damages the part that hits (Bahrain 2024)", () => {
  it("a partDamage event for the part, the car still racing", async () => {
    const context = await scenarioContext();
    const result = runScenario(
      {
        year: 2024,
        circuit: "bahrain",
        seed: "inc2-wall",
        lap: 3,
        at: 0.05,
        laps: 2,
        cars: [{}, { gapSec: 1.2 }],
        onStart: (state, cars) => {
          const sim = state._sim;
          sim.crash.widthL.fill(0.5);
          sim.crash.widthR.fill(0.5);
          const i = cars[0];
          const tau = frac(sim.tau[i]);
          // The fastest corner still ahead on this lap (a hard hit), by the trace's speed at its apex.
          const ahead = sim.tables.apexes.filter((item) => item.tau > tau + 0.03);
          const speedAt = (item) => (sim.tables.vRef ? sim.tables.vRef[Math.min(sim.tables.M - 1, Math.floor(item.tau * sim.tables.M))] : 0);
          const apex = (ahead.length ? ahead : sim.tables.apexes).reduce((best, item) => (speedAt(item) > speedAt(best) ? item : best));
          state.cars[i].pendingMistake = 4.5;
          state.cars[i].mistakeKind = "spin";
          sim.mistakeCorner[i] = apex.corner;
          sim.mistakeTau[i] = apex.tau;
          sim.failTau[i] = -1;
        },
      },
      context,
    );
    const id = result.state.cars[result.cars[0]].id;
    const hits = result.events.filter((event) => event.type === "impact" && event.kind === "wall" && event.carId === id);
    expect(hits.length).toBeGreaterThan(0);
    const parts = result.events.filter((event) => event.type === "partDamage" && event.carId === id);
    // Whatever part touches (nose, gearbox or side), a hit past every part's first threshold damages it.
    const need = Math.max(DAMAGE.wall.wingThresholds[0], DAMAGE.wall.suspThresholds[0], DAMAGE.wall.sidepodThresholds[0]);
    const worst = Math.max(...hits.map((hit) => hit.severity));
    // eslint-disable-next-line no-console
    console.log(`INC-2 wall: ${hits.length} hits, worst severity ${worst}, ${parts.length} parts damaged (${parts.map((event) => `${event.part}${event.wheel ?? ""}=${event.state}`).join(" ")})`);
    if (worst >= need) expect(parts.length).toBeGreaterThan(0);
    parts.forEach((event) => expect(event.cause).toBe("wall"));
    const car = result.state.cars[result.cars[0]];
    expect(car.status).toBe("running");
    expect(car.parts.susp.every((s) => s <= DAMAGE.wall.maxSuspRunning)).toBe(true);
  });
});

describe("INC-2 races (RF-DEV-08, RF-SIM-12)", () => {
  const SEEDS = ["inc2-a", "inc2-b", "inc2-c", "inc2-d", "inc2-e", "inc2-f"];
  const runs = SEEDS.map((seed) => {
    const w = weekend({ seed });
    const state = fromQuickRace(w.make(), { race: w.race });
    const seen = { wingThenNew: 0, dmMatches: 0, dmChecks: 0 };
    const worst = new Map();
    while (!state.finished) {
      stepOnce(state);
      if (state._sim.steps % 20 !== 0) continue;
      snapshot(state).forEach((shot, i) => {
        const car = state.cars[i];
        if (!car.parts) return;
        const before = worst.get(car.id) || 0;
        if (car.parts.frontWing >= 2) worst.set(car.id, Math.max(before, car.parts.frontWing));
        if (before >= 2 && car.parts.frontWing === 0 && car.status === "running") {
          seen.wingThenNew += 1;
          worst.set(car.id, 0);
        }
        if (shot.damage && shot.damage.states) {
          seen.dmChecks += 1;
          const back = unpackDamage(packDamage(shot.damage.states));
          if (back.frontWing === car.parts.frontWing && back.susp.every((s, k) => s === Math.min(3, car.parts.susp[k]))) seen.dmMatches += 1;
        }
      });
    }
    return { state, seen };
  });

  it("the touches damage parts on their wheels, with events every team's development can read", () => {
    const events = runs.flatMap((run) => run.state.events.filter((event) => event.type === "partDamage"));
    expect(events.length).toBeGreaterThan(0);
    events.forEach((event) => {
      expect(["frontWing", "rearWing", "floor", "sidepod", "susp", "tyre"]).toContain(event.part);
      if (event.part === "susp" || event.part === "tyre") expect(event.wheel).toBeGreaterThanOrEqual(0);
    });
    const read = runs.flatMap((run) => raceIncidents(run.state)).filter((row) => row.kind === "parts");
    expect(read.length).toBeGreaterThan(0);
    // Every team, not only the player's.
    expect(new Set(read.map((row) => row.driverId)).size).toBeGreaterThan(1);
  });

  it("the snapshot's damage states are the parts, and pack into the trail unchanged", () => {
    const checks = runs.reduce((sum, run) => sum + run.seen.dmChecks, 0);
    expect(checks).toBeGreaterThan(0);
    expect(runs.reduce((sum, run) => sum + run.seen.dmMatches, 0)).toBe(checks);
  });

  it("a broken nose is changed at the stop (stage wing): the front wing is perfect again after the pit lane", () => {
    const w = weekend({ seed: "inc2-nose" });
    const state = fromQuickRace(w.make(), { race: w.race });
    const sim = state._sim;
    while (sim.leaderLap < 4) stepOnce(state);
    // A rival (the pit wall changes a wing that costs more than contact.repairAbove) with a heavy wing loss.
    const i = state.cars.findIndex((car, k) => !car.isUser && car.status === "running" && sim.inPit[k] === 0);
    const car = state.cars[i];
    // As a touch with a wing outcome leaves it (race.js applyContact, then the impact's sync of the parts).
    car.damage = 1.5;
    car.parts.frontWing = wingStateOf(car.damage);
    let damagedSeen = false;
    let repaired = false;
    let wasInPit = false;
    while (!state.finished && !repaired && car.status === "running") {
      stepOnce(state);
      if (car.parts.frontWing >= 2) damagedSeen = true;
      if (sim.inPit[i] !== 0) wasInPit = true;
      if (wasInPit && sim.inPit[i] === 0 && damagedSeen) repaired = true;
    }
    expect(damagedSeen).toBe(true);
    expect(repaired).toBe(true);
    expect(car.damage).toBe(0);
    expect(car.parts.frontWing).toBe(0);
    expect(state.events.some((event) => event.type === "pit" && event.carId === car.id)).toBe(true);
  });

  it("a lost wing leaves a partLost event on the road", () => {
    runs.forEach((run) => {
      run.state.events
        .filter((event) => event.type === "partLost")
        .forEach((event) => {
          expect(["frontWing", "rearWing"]).toContain(event.part);
          expect(event.s).toBeGreaterThanOrEqual(0);
          expect(event.s).toBeLessThan(1);
        });
    });
  });
});
