/**
 * HUD-PIT HP-0 (docs/manager/HUD-PIT.md §7): the engine → view contract adds output only.
 * RF-SIM-01, RF-SIM-05, RF-SIM-12, RF-SIM-15, RNF-02, RNF-05, RNF-07.
 *
 *   §7 test 2  the engine's state after a step race driven through the worker (with orders) hashes the same
 *              before and after HP-0: the new trail and snapshot fields are read, never written.
 *   §7 test 3  setBoost through the worker: same seed and orders → same race byte for byte; rejected where
 *              commandsFor(rules, car) offers no boost (an atmospheric car of 1988 - there is no 1985 season pack,
 *              SRS §3.1 plays 1976, 1986 and 1988 of the 80s; 1990).
 *   §7 test 4  the new fields exist where they apply and are null elsewhere.
 *   §7 test 6  the message per step grows ≤ 10 % with the new fields.
 */

import { createHash } from "crypto";
import { weekendRaceArgs } from "../career";
import { classificationOf } from "../race";
import { commandsFor, rulesFor } from "../rules";
import { toRaceState } from "../sim";
import { aeroFlagsOf } from "../sim/stepRace";
import { stopEvents } from "../sim/pitStop";
import { ersSpecOf } from "../energy";
import { contractAt } from "../../components/raceClock";
import { packContext, weekend } from "../sim/simTestKit";
import { HP0_TRAIL_KEYS, createRaceSession } from "./raceSession";

jest.setTimeout(240000);

let packs = null;
const sunday = (year, seed, teamId = undefined, context = null) => {
  const w = weekend({ year, seed, ...(teamId ? { teamId } : {}), ...(context ? { context } : {}) });
  return { ...w, args: weekendRaceArgs(w.career) };
};

/** A stable walk of plain data and typed arrays (functions and the RNG closures left out; repeats marked). */
const stable = (value, seen = new WeakSet()) => {
  if (value === null || value === undefined) return value === null ? null : "~u";
  if (typeof value === "function") return "~f";
  if (typeof value === "number") return Number.isFinite(value) ? value : String(value);
  if (typeof value !== "object") return value;
  if (ArrayBuffer.isView(value)) return Array.from(value, (x) => (Number.isFinite(x) ? x : String(x)));
  if (seen.has(value)) return "~ref";
  seen.add(value);
  if (value instanceof Map) return ["~map", ...[...value.entries()].map(([k, v]) => [stable(k, seen), stable(v, seen)])];
  if (value instanceof Set) return ["~set", ...[...value].map((v) => stable(v, seen))];
  if (Array.isArray(value)) {
    const out = value.map((v) => stable(v, seen));
    const extra = Object.keys(value).filter((key) => !/^\d+$/.test(key)).sort();
    return extra.length ? { "~arr": out, ...Object.fromEntries(extra.map((key) => [key, stable(value[key], seen)])) } : out;
  }
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key], seen)]));
};

/**
 * The engine's whole state (sim arrays and tables, cars, events): HP-0 adds one engine-internal array, the store's
 * own deploy power (`en.storeKw`, read only by the snapshot), left out here as a "new field of the trail" (§7 test 2).
 */
const engineHash = (state) => {
  const { _sim: sim, ...rest } = state;
  const { en, ...simRest } = sim;
  const { storeKw, ...enRest } = en || {};
  const text = JSON.stringify(stable({ rest, sim: { ...simRest, en: enRest }, race: toRaceState(state) }));
  return createHash("sha256").update(text).digest("hex");
};

/** The same scripted race through the worker: steps of every size, orders, a stop, "next", finish. */
const drive = (args, { boost = null } = {}) => {
  const userId = args.entrants.find((entrant) => entrant.isUser).id;
  const session = createRaceSession();
  session.handle({ type: "create", args });
  session.handle({ type: "step", seconds: 0.6 });
  for (let k = 0; k < 200; k += 1) session.handle({ type: "step", seconds: (1 / 60) * 8 });
  session.handle({ type: "command", name: "setMode", args: [userId, "push"] });
  if (boost) session.handle({ type: "command", name: "setBoost", args: [userId, boost] });
  session.handle({ type: "step", seconds: 240 });
  session.handle({ type: "command", name: "requestPit", args: [userId, "hard"] });
  session.handle({ type: "next" });
  for (let k = 0; k < 60; k += 1) session.handle({ type: "step", seconds: 2 });
  return session;
};

describe("HUD-PIT HP-0 §7 test 2: the engine's state hashes the same before and after the contract (RNF-05)", () => {
  // Recorded on 07/12/2026 on wp/overtake-ai at a51686be, BEFORE any HP-0 change (the trail had no soc/dk/hk,
  // drsEligible, aeroAvailable, laneS, stopT, stopPlan). Never regenerate them for HP-0: a change means the
  // contract wrote into the engine.
  // Re-recorded on 07/12/2026 after 2beedc43 (the KERS/energy deployment fix: deployment carried within the lap,
  // the KERS store as the lap's allowance), and again after 71ef6f01 (the player's automatic engineer), and again after HUD-PIT HP-4 capa 2 (07/12/2026, wp/pit-lane-real: the call at the pit approach and the car on the pit side, the reviewed lanes, every team's box in front of its garage, the rejoin on the traction limit), deliberate engine changes; HP-0 itself still writes nothing into the engine.
  // Re-recorded again on 07/12/2026 after merging wp/pit-lane-real (pit lane in the engine) with wp/circuits-real (downforce per circuit).
  // 2012 re-recorded on 07/12/2026 (wp/pit-working-lane): Albert Park's reviewed pit lane follows the mesh's access road
  // from the inside of T16 and keeps off the exit wall (data/splines.json melbourne-1.pit, a deliberate engine change).
  // All three re-recorded on 08/12/2026 after OVERTAKE-AI OVT-3 (wp/ovt3-fights: the dive on the road, the smooth lateral
  // movement and their recalibration of classes.cellFactor), deliberate engine changes; and again on 08/12/2026 after
  // wp/strategy (RF-SIM-13: the strategist's stops at their cheapest laps within the tyre's life).
  // All three re-recorded on 09/12/2026 on wp/inc-physics after INCIDENTS INC-1 and INC-2 (the crash physics and the
  // parts damaged in the race: new engine state, deliberate). With race-physics.json crash.enabled false the engine
  // hashes as the tree before INC-1 (checked against a976a085 with the same walk in Node: 6c782475…, 9bd69824…,
  // 7d09cd89… - not the three recorded before this comment either: those were already stale on a976a085).
  // All three re-recorded on 10/12/2026 after merging INC-1/INC-2 with INC-3/INC-4 (afd5bc78) and the step mode's
  // failure symptom (INCIDENTS §4.4: a progressive failure limps with smoke before it stops; deliberate).
  // 2012 and 2026 re-recorded on 10/12/2026 on wp/drv-ml (DRV-ML): on the real packs the drivers rate by the trained
  // model's media and its extraction enters the pace (drivers/model.js; deliberate). 2024 (kit context, no model) is unchanged.
  // All three re-recorded on 11/12/2026 on wp/pf-race (PISTA-FLUIDA PF-4, deliberate): the pace filter, manoeuvre costs
  // paid off the throttle, flat-out bends weighted as straights for the step pace, the racing line decoded without its
  // decimetre steps, the road's heading through Catmull-Rom and the claim's edge gained at claim.edgeAccel.
  // Again on 11/12/2026 (PF-4 second round, deliberate): a pass alongside at the apex consolidates (claim.consolidate).
  // All three re-recorded on 12/12/2026 on wp/pf-boxes (PISTA-FLUIDA PF-1, deliberate): a car called into the pits
  // follows the racing line through the last corners and drifts to the pit side after the last apex (lateral.js
  // pitDriftOf, race-pit.json entryApproach.drift), the target interpolated between cells.
  // 2012 and 2026 re-recorded on 12/12/2026 on wp/pf-race (PF-4 third round, deliberate): a look waits for its apex
  // (claim.lookUntilApexSec), a held attempt alongside at the apex may complete the pass (consolidate.heldShare) and a
  // wide moment stopped off the road drives back (crash.js). 2024 unchanged.
  // 13/12/2026, PF-4 / HP-4 (RF-3D-03, RF-SIM-12): both climate modes re-recorded after
  // bounding line smoothing by the stored precision, fixing pit entry steering speed,
  // and updating separation, yielding and the crash handover (RF-SIM-07/09).
  // 2026-12-24 · RF-SIM-07/09. Replayed both climate modes on the base engine before the strategy changes.
  // RF-SIM-03/11. Only 2026 starts on intermediates and now uses effective thermal wear in both modes.
  // 26/12/2026: all six re-recorded after 553b01b67 (RF-SIM-03/04/09/10: race control by incident, worn tyres, empty
  // tank; deliberate). The own-team mode (RF-CAR-06) gives the same six as that commit's engine.
  // 27/12/2026: all six re-recorded after the held blue flag (RF-SIM-01/10; stepRace.js blueFlagStep: new state arrays).
  // 31/12/2026: all six re-recorded after the celebration at the flag (RF-3D-04; stepRace.js approachStep, celebrateStep:
  // new state arrays and race-sim.json cooldown.follow*). Compared field by field with 19475498b: nothing else changes.
  const RECORDED = {
    2024: "3f450407937dcccf46c0840448d77a12b7a673006ee8bfd933df5b06f71bc75f",
    2012: "2cc1c505ab4374d67616b8b7f322764394d926d6eeb6e264e6173bf786176581",
    2026: "81a41a5246bf289ff7ac87a2a3be6d431381f8f8ac218ed4dd066e29d73caec0",
  };
  // RF-SIM-11 (12/12/2026). The new _sim.field and per-car fieldGrip
  // are part of the engine state, even in a dry race. Keep the legacy hashes
  // above and test both modes with the exact same sequence of commands.
  const LIVE = {
    2024: "86f1d7308f9e238db79f33086f471b2d9e57553d37b9ebe9a502de0b18fd80cf",
    2012: "9ad5cc299709fc16d27020edcf70f047c7d627e4fe3869879bc0c5af62354aa4",
    2026: "ae9800ac4a056552a69562a23fcedb7b9c8e9042dea8418275e91f2e2b9dbe3a",
  };
  // 2024 on the kit's own context; 2012 and 2026 on the real packs (their grids).
  [[2024, null], [2012, "mclaren"], [2026, "ferrari"]].forEach(([year, teamId]) => {
    it(`${year}: the state after the scripted race is the recorded one`, async () => {
      if (teamId && !packs) packs = await packContext();
      const { args } = sunday(year, `hp0-${year}`, teamId, teamId ? packs : null);
      const legacy = engineHash(drive({ ...args, liveClimate: false }).peek());
      const live = engineHash(drive(args).peek());
      expect({ legacy, live }).toEqual({ legacy: RECORDED[year], live: LIVE[year] });
    });
  });
});

const fingerprint = (state) => JSON.stringify({ rows: classificationOf(state), events: state.events, duels: state.duels, radio: state.radio, fastest: state.fastestLap, history: state.cars.map((car) => car.history) });

describe("HUD-PIT HP-0 §7 test 3: setBoost through the worker (RF-CMD-01, RF-SIM-15, RNF-05)", () => {
  it("1988: same seed and the same orders with setBoost give the same race byte for byte; refused for an atmospheric car", async () => {
    if (!packs) packs = await packContext();
    const { args } = sunday(1988, "hp0-boost", "mclaren", packs);
    const probe = createRaceSession();
    const created = probe.handle({ type: "create", args });
    const turbo = created.state.cars.find((car) => car.turbo);
    const atmo = created.state.cars.find((car) => !car.turbo);
    expect(turbo).toBeTruthy();
    expect(atmo).toBeTruthy();
    const levels = commandsFor(rulesFor(1988), turbo).boost;
    expect(levels.length).toBeGreaterThan(1);
    expect(commandsFor(rulesFor(1988), atmo).boost).toEqual([]);
    const level = levels.find((name) => name !== "race");

    const run = () => {
      const session = createRaceSession();
      session.handle({ type: "create", args });
      session.handle({ type: "step", seconds: 30 });
      const ok = session.handle({ type: "command", name: "setBoost", args: [turbo.id, level] });
      expect(ok.type).toBe("tick");
      const refused = session.handle({ type: "command", name: "setBoost", args: [atmo.id, level] });
      expect(refused.type).toBe("error");
      expect(refused.message).toMatch(/refused race command setBoost/);
      const wrong = session.handle({ type: "command", name: "setBoost", args: [turbo.id, "nonsense"] });
      expect(wrong.type).toBe("error");
      session.handle({ type: "step", seconds: 200 });
      return session.handle({ type: "finish" });
    };
    const one = run();
    const two = run();
    expect(one.type).toBe("finished");
    expect(fingerprint(one.state)).toBe(fingerprint(two.state));
    // Only the accepted order is in the log (a refused one never reached the race).
    expect(one.commands.map((entry) => entry.name)).toEqual(["setBoost"]);
    expect(one.state.cars.find((car) => car.id === turbo.id).boost).toBe(level);
    expect(one.state.cars.find((car) => car.id === atmo.id).boost || "race").toBe("race");
  });

  it("1990: no boost for anyone, refused", async () => {
    if (!packs) packs = await packContext();
    const { args } = sunday(1990, "hp0-boost-90", "ferrari", packs);
    const session = createRaceSession();
    const created = session.handle({ type: "create", args });
    created.state.cars.forEach((car) => expect(commandsFor(rulesFor(1990), car).boost).toEqual([]));
    const reply = session.handle({ type: "command", name: "setBoost", args: [created.state.cars[0].id, "race"] });
    expect(reply.type).toBe("error");
  });
});

/** Steps a race through the worker, one step per tick, and gives every reply to `each`. */
const stepThrough = (session, steps, each, commands = {}) => {
  for (let k = 0; k < steps; k += 1) {
    if (commands[k]) commands[k].forEach((message) => session.handle(message));
    each(session.handle({ type: "step", seconds: 0.25 }), k);
  }
};

describe("HUD-PIT HP-0 §7 test 4: the new fields where they apply, null elsewhere", () => {
  it("2016: soc/dk/hk on the trail without jumps; storeDeployKw 0 flat out with nothing out of the store; limits", async () => {
    if (!packs) packs = await packContext();
    const { args } = sunday(2016, "hp0-ers", "ferrari", packs);
    const session = createRaceSession();
    session.handle({ type: "create", args });
    const spec = ersSpecOf(rulesFor(2016));
    let prev = null;
    let flatOutNoStore = 0;
    let deploying = 0;
    let checked = 0;
    // Two real steps of the model are left out (the gauge shows them as steps; noted for HP-1's test 9 in §10):
    //  - the engine sets the ERS store to the lap ledger's charge at every line ("ERS: the store holds what the
    //    ledger says"): lap 1's start and every line crossing;
    //  - OVT-2's defence deployment (stepRace.js energyDefendOf) takes the straight's energy in one go: a step whose
    //    lap deployment grew by more than its own store power.
    const laps = args.entrants.map(() => 0);
    let prevSnap = null;
    let lumps = 0;
    let worstExcess = -Infinity;
    let flatOutWithStore = 0;
    stepThrough(session, 1200, (reply) => {
      const shot = reply.trail[reply.trail.length - 1];
      expect(shot.soc).toHaveLength(args.entrants.length);
      const crossed = reply.cars.map((car, i) => {
        const was = laps[i];
        laps[i] += car.newHistory.length;
        return car.newHistory.length > 0 || was === 0;
      });
      if (prev && shot.clock > prev.clock) {
        const dt = shot.clock - prev.clock;
        shot.soc.forEach((soc, i) => {
          if (!Number.isFinite(soc) || !Number.isFinite(prev.soc[i]) || shot.pit[i] || prev.pit[i] || crossed[i]) return;
          const now = reply.snapshot[i].energy;
          const was = prevSnap[i].energy;
          if (now && was && now.lapDeploy - was.lapDeploy > (now.storeDeployKw * dt) / 1000 + 1e-6) {
            lumps += 1;
            return;
          }
          checked += 1;
          const most = ((shot.dk[i] + shot.hk[i] + 1) * dt) / 1000 / spec.storeMJ;
          worstExcess = Math.max(worstExcess, Math.abs(soc - prev.soc[i]) / 1000 - (most + 0.0015));
        });
      }
      prev = shot;
      prevSnap = reply.snapshot;
      reply.snapshot.forEach((car) => {
        if (!car.energy) return;
        expect(car.energy.storeMJ).toBe(spec.storeMJ);
        expect(car.energy.deployLimitMJ).toBe(spec.deployPerLapMJ);
        expect(car.energy.storeDeployKw).toBeLessThanOrEqual(car.energy.deployKw + 1e-9);
        if (car.throttle >= 0.999 && Math.abs(car.energy.deployKw - spec.mguhDirectKw) < 1e-9) {
          if (!Object.is(car.energy.storeDeployKw, 0)) flatOutWithStore += 1;
          flatOutNoStore += 1;
        }
        if (car.energy.storeDeployKw > 0) deploying += 1;
      });
    });
    expect(checked).toBeGreaterThan(1000);
    expect(worstExcess).toBeLessThanOrEqual(0);
    expect(flatOutWithStore).toBe(0);
    expect(lumps).toBeLessThan(checked / 20);
    expect(flatOutNoStore).toBeGreaterThan(0);
    expect(deploying).toBeGreaterThan(0);
  });

  it("2024: a stop - laneS in the lane, stopT/stopTotal only standing, stopPlan once per stop with stopEvents", () => {
    const { args } = sunday(2024, "hp0-pit");
    const userId = args.entrants.find((entrant) => entrant.isUser).id;
    const session = createRaceSession();
    const created = session.handle({ type: "create", args });
    // Patches and trail arrays use grid order, not the season entry list.
    const userIndex = created.state.cars.findIndex((car) => car.id === userId);
    expect(userIndex).toBeGreaterThanOrEqual(0);
    const plans = [];
    let cleared = 0;
    const userStopTimes = [];
    stepThrough(session, 2400, (reply) => {
      const patch = reply.cars[userIndex];
      if (Object.prototype.hasOwnProperty.call(patch, "stopPlan")) {
        if (patch.stopPlan) plans.push(patch.stopPlan);
        else cleared += 1;
      }
      reply.trail.forEach((shot) => {
        shot.pit.forEach((inPit, i) => {
          if (!inPit && !shot.laneS && !shot.stopT) return;
          const stationary = inPit && shot.ph[i] === "STATIONARY";
          const laneS = shot.laneS ? shot.laneS[i] : null;
          const stopT = shot.stopT ? shot.stopT[i] : null;
          expect(inPit ? Number.isFinite(laneS) : laneS === null).toBe(true);
          expect(stationary ? Number.isFinite(stopT) : stopT === null).toBe(true);
          if (!inPit) return;
          expect(shot.stopT).toBeTruthy();
          if (!stationary) return;
          expect(shot.stopTotal[i]).toBeGreaterThan(0);
          if (i === userIndex) userStopTimes.push(shot.stopT[i]);
        });
      });
    }, { 240: [{ type: "command", name: "requestPit", args: [userId, "hard"] }] });
    expect(plans.length).toBeGreaterThanOrEqual(1);
    plans.forEach((plan) => {
      expect(plan.events).toEqual(stopEvents(plan));
      expect(plan.stages.map((s) => s.stage)).toEqual(expect.arrayContaining(["marks", "release"]));
      expect(typeof plan.tyres).toBe("boolean");
      expect(plan.compound).toBe("hard");
    });
    expect(cleared).toBeGreaterThanOrEqual(1);
    expect(userStopTimes.length).toBeGreaterThan(0);
    userStopTimes.forEach((t, i) => expect(t).toBeGreaterThanOrEqual(i ? userStopTimes[i - 1] : -1));
    // stopTotal covers the plan's stationary time (penalties served and holds only add to it).
    expect(userStopTimes[userStopTimes.length - 1] / 1000).toBeLessThanOrEqual(plans[plans.length - 1].stationary + 1);
  });

  it("2024: drsEligible 0 before DRS opens; 1 for some car once racing; 0 on a wet track and after a restart", () => {
    const { args } = sunday(2024, "hp0-drs-3"); // a race with no safety car in its first laps
    const rules = rulesFor(2024);
    const session = createRaceSession();
    session.handle({ type: "create", args });
    let eligible = 0;
    let early = 0;
    let probed = 0;
    stepThrough(session, 1600, (reply) => {
      const shot = reply.trail[reply.trail.length - 1];
      expect(shot.drsEligible).toHaveLength(args.entrants.length);
      expect(shot.aeroAvailable).toBeUndefined();
      const state = session.peek();
      reply.snapshot.forEach((car, i) => {
        expect(car.drsEligible).toBe(shot.drsEligible[i]);
        if (car.lap < rules.drs.fromLap && shot.drsEligible[i] === 1) early += 1;
        if (shot.drsEligible[i] !== 1) return;
        eligible += 1;
        // Not yet armed for a zone: what the next detection would give. The same rule as the engine (drsAllowed):
        // a wet lap, or a lap inside the restart's laps, says no. (Pure probe: the state is put back at once.)
        if (state._sim.drsOpen[i] !== 0) return;
        probed += 1;
        const lap = state._sim.laps[i] + 1;
        // RF-SIM-11: probe the instantaneous surface, including for lapped cars.
        const field = state._sim.field;
        const wet = field.wetness;
        field.wetness = 1;
        expect(aeroFlagsOf(state, i).drsEligible).toBe(0);
        field.wetness = wet;
        const restart = state.restartLap;
        state.restartLap = lap;
        expect(aeroFlagsOf(state, i).drsEligible).toBe(0);
        state.restartLap = restart;
        expect(aeroFlagsOf(state, i).drsEligible).toBe(1);
      });
    });
    expect(early).toBe(0);
    expect(eligible).toBeGreaterThan(0);
    expect(probed).toBeGreaterThan(0);
  });

  it("2026: aeroAvailable on the trail, 0 under the safety car and in the pit lane; deployLimitMJ null", async () => {
    if (!packs) packs = await packContext();
    const { args } = sunday(2026, "hp0-aero", "ferrari", packs);
    const session = createRaceSession();
    session.handle({ type: "create", args });
    let available = 0;
    stepThrough(session, 400, (reply) => {
      const shot = reply.trail[reply.trail.length - 1];
      expect(shot.drsEligible).toBeUndefined();
      expect(shot.aeroAvailable).toHaveLength(args.entrants.length);
      shot.aeroAvailable.forEach((value, i) => {
        if (value === 1) available += 1;
        if (!shot.pit[i]) return;
        expect(value).toBe(0);
      });
      reply.snapshot.filter((car) => car.energy).forEach((car) => {
        expect(car.energy.deployLimitMJ).toBeNull();
      });
    });
    expect(available).toBeGreaterThan(0);
    const state = session.peek();
    const before = state.safetyCar;
    state.safetyCar = { virtual: false, fake: true };
    state.cars.forEach((car, i) => expect(aeroFlagsOf(state, i).aeroAvailable).toBe(0));
    state.safetyCar = before;
  });

  it("raceClock: the pose eases soc and the stop clock between snapshots and nulls them when absent", () => {
    const a = { clock: 1, soc: [500], dk: [100], hk: [0], laneS: [100], stopT: [1000], stopTotal: [2400], drsEligible: [1] };
    const b = { clock: 1.25, soc: [480], dk: [80], hk: [0], laneS: [110], stopT: [1250], stopTotal: [2400], drsEligible: [0] };
    const mid = contractAt(a, b, 0.5, 0, b);
    expect(mid.soc).toBeCloseTo(0.49, 9);
    expect(mid.storeDeployKw).toBeCloseTo(90, 9);
    expect(mid.laneS).toBeCloseTo(10.5, 9);
    expect(mid.stopT).toBeCloseTo(1.125, 9);
    expect(mid.stopTotal).toBeCloseTo(2.4, 9);
    expect(mid.drsEligible).toBe(0);
    const none = contractAt({ clock: 0 }, { clock: 0.25 }, 0.5, 0, { clock: 0.25 });
    Object.values(none).forEach((value) => expect(value).toBeNull());
  });
});

describe("HUD-PIT HP-0 §7 test 6: the message per step grows ≤ 10 %", () => {
  /** The same reply without what HP-0 added (the size before the contract). */
  const strip = (reply) => {
    const copy = JSON.parse(JSON.stringify(reply));
    (copy.trail || []).forEach((shot) => HP0_TRAIL_KEYS.forEach((key) => delete shot[key]));
    const energyKeys = ["storeDeployKw", "overtakeArmed", "overtakeActive", "storeMJ", "deployLimitMJ", "harvestLimitMJ"];
    (copy.snapshot || []).forEach((car) => {
      delete car.drsEligible;
      delete car.aeroAvailable;
      if (car.energy) energyKeys.forEach((key) => delete car.energy[key]);
    });
    (copy.cars || []).forEach((car) => {
      delete car.stopPlan;
      if (car.energyLive) energyKeys.forEach((key) => delete car.energyLive[key]);
    });
    return copy;
  };
  [[2024, null], [2012, "mclaren"], [2026, "ferrari"]].forEach(([year, teamId]) => {
    it(`${year}: bytes per step after / before ≤ 1.10 (with a stop)`, async () => {
      if (teamId && !packs) packs = await packContext();
      const { args } = sunday(year, `hp0-size-${year}`, teamId, teamId ? packs : null);
      const userId = args.entrants.find((entrant) => entrant.isUser).id;
      const session = createRaceSession();
      session.handle({ type: "create", args });
      let after = 0;
      let before = 0;
      stepThrough(session, 1500, (reply) => {
        after += JSON.stringify(reply).length;
        before += JSON.stringify(strip(reply)).length;
      }, { 300: [{ type: "command", name: "requestPit", args: [userId, "hard"] }] });
      // eslint-disable-next-line no-console
      console.log(`HP0-SIZE ${year} before ${(before / 1500).toFixed(0)} B/step, after ${(after / 1500).toFixed(0)} B/step, ratio ${(after / before).toFixed(4)}`);
      expect(after / before).toBeLessThanOrEqual(1.1);
    });
  });
});
