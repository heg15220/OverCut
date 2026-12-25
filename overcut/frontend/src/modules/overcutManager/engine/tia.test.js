/** RF-SIM-09/10/14/15, RNF-05/06/07, SRS 7.2. Test the shipped model and the complete ruling. */
import Ajv from "ajv";
import model from "../data/tia.model.json";
import policy from "../data/balance/tia.json";
import schema from "./packs/schema/tia.schema.json";
import { approachTrail, reviewCase, contactEvidence, trailPush } from "./tia";
import { rulesFor, raceBalance } from "./rules";
import { finishRace, investigate, collisionInvestigation, decideInvestigations, applyGridPenalties } from "./race";
import { atlasRelease } from "./sim/pitLane";
import { transferPenalties, raceGridPenalties } from "./career";
import { judgeYellowPasses } from "./sim/stepRace";

const rule = (cause, year = 2026, offence = "collision") =>
  reviewCase({ offence, cause }, rulesFor(year), raceBalance.penalties.offences[offence]);
const rear = { contact: true, gap: .95, closure: 7, inwardA: 0, inwardB: 0, corner: 4 };
const defence = { ...rear, gap: .1, closure: 0, inwardB: 2, block: true, overlap: .98, line: "inside" };
const race = () => ({
  year: 2026, lap: 3, laps: 3, sprint: true, events: [], race: { baseLap: 90 },
  cars: ["a", "b"].map((id, i) => ({ id, status: "running", time: 270+i, penalties: [] })),
});

test("RNF-07 · the policy validates and all three synthetic reports are complete", () => {
  expect(new Ajv().validate(schema, policy)).toBe(true);
  expect(model.trainingExamples).toBeGreaterThanOrEqual(3200000);
  expect(Object.keys(model.synthetic).sort()).toEqual(["approach", "holdout", "stress"]);
  expect(model.layers[0].w).toHaveLength(model.features.length);
  for (const split of Object.values(model.synthetic)) {
    expect(split.n).toBeGreaterThanOrEqual(100000);
    expect(split.precision).toBeGreaterThan(.98);
    expect(split.recall).toBeGreaterThan(.9);
  }
});

test("RF-SIM-10 · historical severity, mitigation and no retroactive sanctions across 51 seasons", () => {
  expect(rule(rear, 2023).type).toBe("time5");
  expect(rule(rear, 2024).type).toBe("time10");
  expect(rule({ ...rear, opening: true }).type).toBe("time5");
  for (let year = 1976; year <= 2026; year++) {
    const { type } = rule(rear, year);
    const legal = year < 1989 ? [null] : rulesFor(year).raceControl.penaltyTypes;
    expect(legal).toContain(type);
  }
});

test.each([
  [rear, "rear", false], [defence, "braking", true],
  [{ ...defence, block: false }, "squeeze", true],
  [{ ...rear, gap: .34, closure: 11, late: true, locked: true, inwardA: 1.5 }, "dive", false],
])("RF-SIM-09/10 · both sides of the manoeuvre %j", (input, reason, defender) => {
  expect(rule(input)).toMatchObject({ type: "time10", reason, defender });
});

test.each([null, {}, { ...rear, contact: false }, { ...rear, closure: NaN },
  { ...rear, consequence: "loss", lost: .15 }, { ...rear, closure: -4 },
  { ...rear, gap: 0, closure: 0, locked: true }, { ...defence, inwardA: 2.1, crowd: true },
  { ...defence, line: "outside", overlap: .4, block: false },
])("RF-SIM-10 · insufficient or conflicting evidence %j", input => {
  expect(rule(input).type).toBeNull();
});

// The lunge from far behind on the inside that ends on the rear wheel: by the touch the attacker is no longer the faster car.
const lunged = { contact: true, corner: 3, gap: .97, atContact: 1.07, closure: -2.3, inwardA: 1, inwardB: -2, overlap: 0,
  line: "inside", late: false, locked: false, block: false, consequence: "suspension",
  approach: { behind: "a", from: 2.5, peak: 7.5, overlap: .1, leadMove: 0 } };
const approach = change => ({ ...lunged, approach: { ...lunged.approach, ...change } });

test("RF-SIM-10 · a lunge from behind onto the rear wheel is penalised whatever the speeds are at the touch", () => {
  expect(rule(lunged)).toMatchObject({ type: "time10", reason: "lunge", defender: false });
  expect(rule({ ...lunged, atContact: .6 }).reason).toBe("lunge");
  expect(rule(lunged, 2012).type).toBe("driveThrough");
  expect(rule({ ...lunged, crowd: true })).toMatchObject({ type: "time5", mitigated: true });
  expect(rule(approach({ overlap: 1 })).reason).toBe("rear");
  expect(rule({ ...approach({ behind: "b" }), line: null, atContact: -1 })).toMatchObject({ reason: "rear", defender: true });
});

test.each([
  ["it never closed on the car", approach({ peak: 1 })],
  ["it was alongside all along", approach({ from: .5 })],
  ["the defender moved under braking", { ...lunged, block: true }],
  ["it had earned its room and still has part of it", { ...approach({ overlap: .9 }), atContact: .5 }],
  ["the car in front came across it", approach({ overlap: .9, leadMove: 2 })],
  ["there is no approach", { ...lunged, approach: null }],
])("RF-SIM-10 · no lunge when %s", (_, input) => {
  expect(rule(input).type).toBeNull();
});

test("RF-SIM-10 · the trail keeps the closing speed that braking hides, over the timing line", () => {
  const trail = approachTrail(2, .25);
  const sim = { trail, leaderLap: 2, tables: { length: 5000 }, side: { spec: { carLength: 5 }, nV: [0, 0] }, lat: [-2, 0] };
  for (let k = 0; k < 14; k += 1) {
    const gap = Math.max(1, 4 - k * .25);
    trailPush(Object.assign(sim, { P: [1.0005 - gap / 1000, 1.0005], v: gap > 1 ? [55, 50] : [40, 42] }));
  }
  const cause = contactEvidence({ _sim: sim }, 0, 1, 3, { line: "inside" });
  expect(cause.closure).toBe(-2);
  expect(cause.approach).toMatchObject({ behind: "a", peak: 5, overlap: 0, leadMove: 0 });
  expect(cause.approach.from).toBeCloseTo(3, 1);
  expect(rule(cause)).toMatchObject({ reason: "lunge", defender: false });
});

test("RF-SIM-09 · wrap at the timing line and lateral signs from both cars before retirement", () => {
  const state = { _sim: { leaderLap: 2, P: [.9995,.0005], lat: [1,-1], v: [72,65], tables: {length: 4500},
    side: { spec: { carLength: 5 }, nV: [-1, .2] } } };
  expect(contactEvidence(state, 0, 1, 1, { crowd: 2 })).toMatchObject({ gap: .9, closure: 7, inwardA: 1, inwardB: .2, crowd: false });
  expect(contactEvidence(state, 0, 1, 1, { crowd: 3 }).crowd).toBe(true);
  Object.assign(state._sim, { P0: [.9994, .0005], approachV: [52, 45], approachLatV: [-2, 0], v: [46, 46] });
  const cause = contactEvidence(state, 0, 1, 1, { line: "inside", ovAch: 8 });
  expect(cause).toMatchObject({ gap: .99, atContact: .9, closure: 7, inwardA: 2, overlap: .01 });
  expect(rule(cause).reason).toBe("rear");
  expect(rule({ ...cause, atContact: 1.15 }).type).toBeNull();
});

test.each([[80, null], [80.1, "time5"], [85.9, "time5"], [86, "driveThrough"], [95, "driveThrough"], [95.1, "stopGo"]])(
  "2026 · measured pit-lane speed %s km/h", (kmh, expected) => {
    const evidence = { kmh, limit: 80 };
    expect(rule(evidence, 2026, "pitSpeeding").type).toBe(expected);
    expect(rule(evidence, 1993, "pitSpeeding").type).toBeNull();
  });

test("release requires traffic in the conflict zone, pending rules never apply", () => {
  const check = distance => rule({ metres: 10, distance, traffic: true }, 2025, "unsafeRelease").type;
  expect(check(3)).toBe("time5");
  expect(check(11)).toBeNull();
  expect(rule({ metres: 10 }, 2025, "unsafeRelease").type).toBeNull();
  expect(rule({ metres: 10, traffic: true }, 2025, "unsafeRelease").type).toBeNull();
  expect(rule({}, 2025, "pitExitLine").type).toBeNull();
});

test("an Atlas release records the nearest moving car which actually passes the box", () => {
  const witness = {};
  const sim = { n: 4, active: [1,1,1,1], inPit: [1,1,1,1], lane: {
    traffic: { gap: 2, twoLanes: true, before: 10, after: 10 },
    cars: { prof: [1,1,1,1], boxS: [50,100,100,50], s: [50,44,46,47], v: [0,20,20,10] },
  } };
  expect(atlasRelease(sim, 0, witness)).toBe("yield");
  expect(witness).toEqual({ index: 2, distance: 4 });
});

test.each([[false, "time10"], [true, "stopGo"]])("yellow-zone crossing over the line, double %s", (double, type) => {
  const state = race();
  state.events.push({ type: "pass", carId: "a", otherId: "b" });
  state._sim = { rules: rulesFor(2026), clock: 10, leaderLap: 3, n: 2,
    yellows: [{ from: .98, to: .02, until: 11, corner: 1, double }],
    active: [1,1], inPit: [0,0], v: [40,35], P0: [.998,.999], P: [1.01,1.005] };
  judgeYellowPasses(state, 0);
  expect(state.investigations).toHaveLength(1);
  decideInvestigations(state, state._sim.rules);
  expect(state.events[2]).toMatchObject({ type: "penalty", penalty: type, offence: "yellowPass", corner: 1 });
  for (const change of [{ P0: [.996,.95] }, { P0: [.999,.995] }, { inPit: [0,1] },
    { rules: rulesFor(2006) }, { clock: 12 }, { crash: { limp: [0,1] } }]) {
    judgeYellowPasses({ ...state, _sim: { ...state._sim, ...change } }, 0);
  }
  expect(state.events).toHaveLength(3);
  const pass = { type: "pass", carId: "a", otherId: "b" };
  state._sim.passPending = [{ event: pass, b: 1 }];
  judgeYellowPasses(state);
  expect(state.investigations).toHaveLength(0);
  state._sim.yellows = [];
  state._sim.P0 = state._sim.P;
  state.events.push({ ...pass });
  judgeYellowPasses(state, 3);
  expect(state.investigations).toHaveLength(1);
  expect(state.investigations[0].cause).toMatchObject({ corner: 1, double });
});

test("RF-SIM-10 · no invented contact, no draw and no loss of cases at the flag", () => {
  const state = race();
  collisionInvestigation(state, state.cars[0], "b");
  expect(state.events).toHaveLength(0);
  collisionInvestigation(state, state.cars[0], "b", 3, defence);
  investigate(state, state.cars[0], "pitSpeeding", null, 3, { limit: 80, kmh: 80 });
  const resumed = JSON.parse(JSON.stringify(state));
  finishRace(state);
  finishRace(resumed);
  expect(JSON.stringify(state)).toEqual(JSON.stringify(resumed));
  expect(state.investigations).toHaveLength(0);
  expect(state.events[2]).toMatchObject({ caseId: 1, type: "penalty", carId: "b", otherId: "a" });
  expect(state.events[3]).toMatchObject({ caseId: 2, type: "no-action", finding: "withinLimit" });
  expect(state.cars[1].time).toBe(281);
  decideInvestigations(state, rulesFor(2026), 4);
  expect(state.cars[1].penalties).toHaveLength(1);
  expect(state._control).toBeUndefined();
});

test("retirement carries to the next grid, adds to power-unit drops and is consumed only once", () => {
  const state = race();
  collisionInvestigation(state, state.cars[0], "b", 3, rear);
  state.cars[0].status = "retired";
  finishRace(state);
  expect(state.carriedGridPenalties.a).toBe(5);
  const career = { round: 1, units: { penalties: { round: 1, byDriver: { a: { places: 3 } } } } };
  transferPenalties(career, state, true);
  transferPenalties(career, { events: [] }, false);
  expect(raceGridPenalties(career, [{ id: "a" }])).toEqual({ a: 8 });
  const events = [];
  expect(applyGridPenalties(["a","b"], raceGridPenalties(career, [{ id: "a" }]), rulesFor(2026), events)).toEqual(["b","a"]);
  transferPenalties(career, { events }, false);
  expect(raceGridPenalties(career, [{ id: "a" }])).toEqual({ a: 3 });
});
