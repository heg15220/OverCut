/**
 * Short scenarios of the step race (docs/manager/OVERTAKE-AI.md §7.1, OVT-0; RF-SIM-07, RF-SIM-15, RNF-05, RNF-11).
 *
 * simTestKit.js only gives a whole weekend; a scenario runs one to three laps of a real weekend of a season pack with
 * two or three chosen cars set up where a tactic is wanted, so OVT-1..3 can test a manoeuvre without a 70-lap race:
 *
 *   scenario({ year, circuit, seed, lap, at, cars: [{ teamId | id, gapSec, expectedDelta, compound, tyreAge, tyreWear,
 *              tyreC, soc, risk, defence, lat }], wetness, laps, features, snapshots, field })
 *
 * How it is built: the weekend of `year` at `circuit` (simTestKit.weekend on the cached pack context), its quick race
 * wrapped as a step race (fromQuickRace) and run step by step, exactly as the game, until the first car of `cars` (the
 * one ahead, "lead"; by default the race leader) starts lap `lap` and reaches distance share `at` of it. There:
 *   - with `cars` given (field "withdraw", the default), every other car leaves the race quietly (status "retired",
 *     reason "scenario", `sim.active = 0`, no event, no race control: a scenario needs no safety car for them);
 *   - each following car is put `gapSec` behind the car before it in the list (time at its own lap budget), by moving
 *     it along its current lap - never across the line, so no lap is counted twice or skipped (an error otherwise:
 *     pick other cars or another `at`). Its lap of placement is not a timing lap;
 *   - the overrides are applied: `expectedDelta` (s/lap against the lead's expected pace, kept on every later lap
 *     through the car's pace rating: race.js lapBudget spends `pace · baseLap · 0.0012`), tyre (`compound`, `tyreAge`,
 *     `tyreWear`, defaulting to the age), `tyreC` (surface °C of the step tyre model), `soc` (battery %, eras with a
 *     store only), `risk` and `defence` (the RF-CMD-01 orders), and `wetness` (0-1 for the window's laps, its water
 *     depth on the line and off it, re-applied after every step so the water model does not wash it out).
 * Then the window runs `laps` laps of the lead (1-3) with stepOnce. `field: "keep"` leaves the field and the cars as
 * they are (no withdrawal, no placement, no override): the S0 check that the kit itself changes nothing.
 *
 * Flags: `features` overrides race-physics.json duel.tactics.features in memory for the scenario only (restored after
 * it, also on an error). Determinism: nothing here draws; the race's own streams do (RNF-05).
 *
 * Returns { state, lead, cars (indices), window: { fromStep, toStep, fromClock, toClock }, events, duels, radio (all
 * from the window), passes, signature (SHA-256 of every car's place and lateral offset at every window step), counts
 * { steps, attempts, passes, contacts, passWithoutRight }, snapshots (per step, if asked) }.
 */

import crypto from "crypto";
import physicsData from "../../data/balance/race-physics.json";
import { depthOfWetness } from "../weather";
import { endDuel } from "./duel";
import { fromQuickRace, setDefence, setOvertakeRisk, stepOnce } from "./stepRace";
import { DEF_STATE_NAMES, TACTIC_NAMES } from "./tactics";
import { dAt } from "./trackTables";
import { packContext, weekend } from "./simTestKit";

const frac = (value) => value - Math.floor(value);

let contextPromise = null;
/** The pack context, built once for every scenario of a test run (all season packs loaded). */
export const scenarioContext = () => {
  if (!contextPromise) contextPromise = packContext();
  return contextPromise;
};

/** The cars of the scenario list, as indices into state.cars (lead first). */
const pickCars = (state, specs) => {
  const sim = state._sim;
  const taken = new Set();
  const out = [];
  specs.forEach((spec, k) => {
    let i = -1;
    if (spec.id) i = state.cars.findIndex((car) => car.id === spec.id);
    else if (spec.teamId) i = state.cars.findIndex((car, j) => !taken.has(j) && sim.active[j] && car.status === "running" && (car.teamId === spec.teamId || car.team === spec.teamId));
    else {
      // By default: the race order from the lead down (the race leader for the lead).
      const from = k === 0 ? 0 : sim.order.indexOf(out[k - 1]) + 1;
      for (let o = from; o < sim.n && i < 0; o += 1) {
        const j = sim.order[o];
        if (!taken.has(j) && sim.active[j] && sim.inPit[j] === 0 && state.cars[j].status === "running") i = j;
      }
    }
    if (i < 0) throw new Error(`scenario: no running car for ${JSON.stringify(spec)}`);
    taken.add(i);
    out.push(i);
  });
  return out;
};

/** Withdraw car i without an event or race control (a scenario's empty track). */
const withdraw = (state, i) => {
  const sim = state._sim;
  const car = state.cars[i];
  if (sim.duelOther && sim.duelOther[i] >= 0) endDuel(sim, i);
  car.status = "retired";
  car.retiredLap = sim.laps[i] + 1;
  car.retireReason = "scenario";
  sim.active[i] = 0;
  sim.inPit[i] = 0;
};

/** Put follower f `gapSec` behind car `ahead` (time at f's lap budget), along f's current lap. */
const place = (state, f, ahead, gapSec) => {
  const sim = state._sim;
  if (sim.inPit[f] !== 0) throw new Error(`scenario: ${state.cars[f].id} is in the pit lane`);
  const tauAbs = sim.laps[ahead] + frac(sim.tau[ahead]) - gapSec / Math.max(1, sim.budget[f]);
  const laps = Math.floor(tauAbs);
  if (laps !== sim.laps[f]) {
    throw new Error(`scenario: placing ${state.cars[f].id} ${gapSec} s behind would cross the line (lap ${sim.laps[f]} -> ${laps}); pick other cars or another 'at'`);
  }
  const tau = tauAbs - laps;
  sim.tau[f] = tau;
  sim.tau0[f] = tau;
  sim.P[f] = laps + dAt(sim.tables, tau);
  sim.P0[f] = sim.P[f];
};

/** The overrides of one car of the list (see the header). */
const override = (state, i, lead, spec) => {
  const sim = state._sim;
  const car = state.cars[i];
  if (Number.isFinite(spec.expectedDelta) && i !== lead) {
    const spp = state.race.baseLap * 0.0012;
    const shift = spec.expectedDelta - ((car.expected ?? 0) - (state.cars[lead].expected ?? 0));
    Object.keys(car.pace).forEach((key) => {
      car.pace[key] -= shift / spp;
    });
    car.expected = (car.expected ?? 0) + shift;
    sim.budget[i] = Math.max(1, sim.budget[i] + shift);
  }
  if (spec.compound) car.compound = spec.compound;
  if (Number.isFinite(spec.tyreAge)) {
    car.tyreAge = spec.tyreAge;
    car.tyreWear = Number.isFinite(spec.tyreWear) ? spec.tyreWear : spec.tyreAge;
  } else if (Number.isFinite(spec.tyreWear)) car.tyreWear = spec.tyreWear;
  if (Number.isFinite(spec.tyreC) && sim.heat) sim.heat.s[i] = spec.tyreC;
  if (Number.isFinite(spec.soc) && car.battery !== null && car.battery !== undefined) {
    car.battery = spec.soc;
    if (sim.ers && sim.en && sim.en.soc) sim.en.soc[i] = (spec.soc / 100) * sim.ers.spec.storeMJ;
  }
  if (spec.risk) setOvertakeRisk(state, car.id, spec.risk);
  if (spec.defence) setDefence(state, car.id, spec.defence);
  // `lat` (08/12/2026): metres from the racing line (+ right), at rest sideways - e.g. a follower already beside.
  if (Number.isFinite(spec.lat)) {
    sim.lat[i] = spec.lat;
    sim.side.prev[i] = spec.lat;
    sim.side.nV[i] = 0;
  }
};

/** The window's laps hold `wetness` (index 0-1) with its water depth on and off the line (engine/weather). */
const holdWetness = (state, fromLap, toLap, wetness) => {
  const weather = state.weather;
  const depth = depthOfWetness(wetness);
  for (let lap = Math.max(0, fromLap - 1); lap <= Math.min(state.laps, toLap); lap += 1) {
    weather.wetness[lap] = wetness;
    if (weather.water) weather.water[lap] = depth;
    if (weather.offLine) weather.offLine[lap] = depth;
    if (weather.sectors && weather.sectors[lap]) weather.sectors[lap] = weather.sectors[lap].map(() => depth);
    if (weather.offSectors && weather.offSectors[lap]) weather.offSectors[lap] = weather.offSectors[lap].map(() => depth);
  }
};

const r4 = (value) => Math.round(value * 1e4) / 1e4;

/** Run a scenario on a given context (synchronous; `scenario` builds the context first). */
export const runScenario = (spec, context) => {
  const { year = 2024, circuit = null, seed = "scenario", lap = 2, at = 0, cars = [], wetness = null, laps = 1, features = null, snapshots = false } = spec;
  const field = spec.field || (cars.length ? "withdraw" : "keep");
  if (!(laps >= 1 && laps <= 3)) throw new Error("scenario: laps must be 1 to 3");
  const flags = physicsData.duel.tactics.features;
  const saved = { ...flags };
  if (features) Object.assign(flags, features);
  try {
    const w = weekend({ year, circuit, seed, context });
    const state = fromQuickRace(w.make(), { race: w.race });
    const sim = state._sim;
    const guard = Math.ceil(((lap + laps + 2) * state.race.baseLap * 3) / sim.dt);
    // Up to the start: the lead (fixed by id/team, else the race leader) on lap `lap` at share `at`.
    const leadSpec = cars[0] || {};
    const leadFixed = leadSpec.id || leadSpec.teamId ? pickCars(state, [leadSpec])[0] : -1;
    const leadNow = () => (leadFixed >= 0 ? leadFixed : sim.order[0]);
    while (!state.finished && sim.steps < guard) {
      const i = leadNow();
      if (sim.started && (sim.laps[i] > lap - 1 || (sim.laps[i] === lap - 1 && frac(sim.P[i]) >= at))) break;
      stepOnce(state);
    }
    if (state.finished) throw new Error("scenario: the race ended before the window");
    const chosen = field === "keep" ? [] : pickCars(state, cars.length ? cars : [{}]);
    const lead = chosen.length ? chosen[0] : leadNow();
    if (field !== "keep") {
      for (let i = 0; i < sim.n; i += 1) if (!chosen.includes(i) && sim.active[i]) withdraw(state, i);
      for (let k = 1; k < chosen.length; k += 1) if (Number.isFinite(cars[k].gapSec)) place(state, chosen[k], chosen[k - 1], cars[k].gapSec);
      chosen.forEach((i, k) => override(state, i, lead, cars[k] || {}));
    }
    const lapFrom = sim.laps[lead] + 1;
    if (wetness !== null) holdWetness(state, lapFrom, lapFrom + laps, wetness);
    // INC-1 (INCIDENTS §4.1): `onStart(state, cars)` sets up what the window is about (an error planned at a corner, a
    // narrower run-off) on the state as it is at the window's start. It must not draw from a race stream (RNF-05).
    if (typeof spec.onStart === "function") spec.onStart(state, chosen);
    const from = { events: state.events.length, duels: state.duels.length, radio: state.radio.length };
    const window = { fromStep: sim.steps, fromClock: sim.clock, toStep: 0, toClock: 0 };
    const startP = sim.P[lead];
    const hash = crypto.createHash("sha256");
    const shots = [];
    const watched = chosen.length ? chosen : Array.from({ length: sim.n }, (_, i) => i);
    const stop = window.fromStep + Math.ceil((laps * state.race.baseLap * 3) / sim.dt);
    while (!state.finished && sim.steps < stop && sim.active[lead] && sim.P[lead] < startP + laps) {
      stepOnce(state);
      if (wetness !== null) holdWetness(state, lapFrom, lapFrom + laps, wetness);
      let row = `${sim.steps}`;
      for (let i = 0; i < sim.n; i += 1) row += `|${sim.active[i]}:${sim.P[i]}:${sim.lat[i]}`;
      hash.update(row);
      if (snapshots) {
        shots.push({
          step: sim.steps,
          clock: r4(sim.clock),
          neutral: Boolean(state.safetyCar) || Boolean(sim.red),
          cars: watched.map((i) => ({
            id: state.cars[i].id,
            P: r4(sim.P[i]),
            lat: r4(sim.lat[i]),
            v: r4(sim.v[i]),
            tactic: TACTIC_NAMES[sim.tac.tactic[i * sim.n + Math.max(0, sim.ahead[i])]] || "NONE",
            defState: DEF_STATE_NAMES[sim.tac.defState[i]],
            tacSide: sim.tac.tacSide[i],
            towSide: sim.tac.towSide ? sim.tac.towSide[i] : 0,
            // INC-1 (INCIDENTS §3.1): the incident's motion and yaw (crash.js), 0 without the crash physics.
            motion: sim.crash ? sim.crash.motion[i] : 0,
            yaw: sim.crash ? r4(sim.crash.yaw[i]) : 0,
          })),
        });
      }
    }
    window.toStep = sim.steps;
    window.toClock = sim.clock;
    const events = state.events.slice(from.events);
    const duels = state.duels.slice(from.duels);
    const ids = new Set(watched.map((i) => state.cars[i].id));
    const attempts = duels.filter((entry) => entry.chance !== undefined && ids.has(entry.attacker));
    return {
      state,
      lead,
      cars: chosen,
      window,
      events,
      duels,
      radio: state.radio.slice(from.radio),
      passes: events.filter((event) => event.type === "pass"),
      signature: hash.digest("hex"),
      counts: {
        steps: window.toStep - window.fromStep,
        attempts: attempts.length,
        passes: events.filter((event) => event.type === "pass").length,
        contacts: events.filter((event) => event.type === "contact").length,
        // OVERTAKE-AI §5.5.4 / §7.3: attempts won with the attacker not alongside at the turn-in (no geometric right).
        // OVT-1 (§5.5): with the two stages the road judges the claim at the apex (`owner`); before them, `alongside`.
        // A pass driven on a DRS straight (SIM-C2, `decided: "straight"`) is made ahead before the braking point, with its own
        // phases (OVERTAKE-AI §10.2), and a claim voided before its apex (a stop, a neutralisation, a retirement) was never
        // judged: neither is a corner won without the right.
        passWithoutRight: attempts.filter((entry) => entry.outcome === "pass" && entry.decided !== "straight" && !entry.void && (entry.owner !== undefined ? entry.owner !== 1 : entry.alongside === false)).length,
      },
      snapshots: snapshots ? shots : null,
    };
  } finally {
    Object.keys(flags).forEach((key) => {
      if (!(key in saved)) delete flags[key];
    });
    Object.assign(flags, saved);
  }
};

/** A scenario on the cached pack context (OVERTAKE-AI §7.1). */
export const scenario = async (spec) => runScenario(spec, await scenarioContext());

/** A scenario of engine/sim/__scenarios__/*.json: its `setup` with an optional seed and flag override. */
export const runScenarioFile = async (file, { seed, features } = {}) =>
  scenario({ ...file.setup, ...(seed !== undefined ? { seed } : {}), ...(features ? { features: { ...(file.setup.features || {}), ...features } } : {}) });

