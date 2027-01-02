/** SRS §7.2 · RF-CMD-01, RF-SIM-15, RNF-05 */
import { weekendRaceArgs } from "../career";
import { createRaceSession } from "../worker/raceSession";
import { createStepRace, followPace, setAuto, setDefence, setErs, setMode, setOvertakeRisk, setTactics, setTeamOrder, stepOnce } from "./stepRace";
import { confirmTeamSwaps, teamOrderStep } from "./teamSwap";
import { weekend } from "./simTestKit";
import { scenarioContext } from "./scenarioKit";
import { refreshPace, tyreLifeUsed } from "../race";

let context;
beforeAll(async () => { context = await scenarioContext(); }, 120000);

const startingGrid = (far = false) => {
  const { career } = weekend({ year: 2013, seed: "ferrari-tactic", context });
  const args = weekendRaceArgs(career);
  const own = args.entrants.filter((car) => car.isUser).map((car) => car.id).sort().reverse();
  const rivals = args.grid.filter((id) => !own.includes(id));
  args.grid = far ? [own[0], ...rivals, own[1]] : [...own, ...rivals];
  args.seed = far ? "race-pair" : "det3";
  return args;
};

const race = (far = false) => {
  const state = createStepRace(startingGrid(far));
  const sim = state._sim;
  while (sim.clock < 10 && !state.finished) stepOnce(state);
  const [front, back] = state.cars.filter((car) => car.isUser);
  return { state, sim, front, back };
};

test("a single manual change survives every pace, and restoring one link never resets the rest", () => {
  const { state, sim, front, back } = race();
  const previous = JSON.stringify(back);
  const id = front.id;
  const before = sim.budget[0];
  setTactics(state, id, { avoidKerbs: false, unsupported: true });
  setDefence(state, id, "block");
  setOvertakeRisk(state, id, "high");
  setMode(state, id, "conserve");
  expect(front.auto.pace).toBe(false);
  expect(front.tacticPins).toEqual({ defence: "block", overtakeRisk: "high", avoidKerbs: false });
  expect(front.tactics.avoidKerbs).toBe(false);
  expect(front.defence).toBe("block");
  expect(sim.budget[0]).toBeGreaterThan(before);
  const beforeKerbs = sim.budget[0];
  followPace(state, id, "avoidKerbs");
  expect(front.tactics.avoidKerbs).toBe(true);
  expect(sim.budget[0] - beforeKerbs).toBeCloseTo(sim.balance.tactics.avoidKerbs.lapLossShare * state.race.baseLap, 7);
  setAuto(state, id, "pace", true);
  expect(front.tacticPins).toEqual({ defence: "block", overtakeRisk: "high" });
  followPace(state, id);
  expect(front.tacticPins).toEqual({});
  expect(front.defence).toBe("holdRacingLine");
  expect(JSON.stringify(back)).toEqual(previous);
  expect(front.auto.pace).toBe(true);
});

test("pace reads the live tyre set and charge, and never resets an energy ledger", () => {
  const { state, sim, front } = race();
  const i = state.cars.indexOf(front);
  const rear = sim.behind[i];
  expect(rear).toBeGreaterThanOrEqual(0);
  sim.lapDiff[rear] = 0;
  sim.gapS[rear] = 0.4;
  sim.en.soc[i] = sim.ers.spec.storeMJ * 0.8;
  front.auto.energy = true;
  front.ersMode = "balanced";
  front.battery = 0; // projected end-of-lap value is not the live store
  front.tyreC = { surface: 90, carcass: 90 };
  const old = [sim.en.soc[i], sim.en.lapDep[i], sim.en.lapHarv[i]];
  setMode(state, front.id, "push");
  expect(front.tactics.battleAssist).toBe(true);
  expect(front.ersLap).toBe("deploy");
  expect([sim.en.soc[i], sim.en.lapDep[i], sim.en.lapHarv[i]]).toEqual(old);
  setErs(state, front.id, "balanced");
  expect(front.tactics.battleAssist).toBe(false);
  expect(front.ersLap).toBeNull();
  expect(front.auto.energy).toBe(false);
  const life = tyreLifeUsed({ ...front, tyreWear: 1 }, sim.rules);
  front.tyreWear = 1 / life;
  sim.paceStart[i] = 0.75;
  sim.P[i] = sim.laps[i] + 0.1;
  refreshPace(state, front);
  expect(front.paceContext.reason).not.toBe("danger");
  sim.P[i] = sim.laps[i] + 0.95;
  refreshPace(state, front);
  expect(front.paceContext.reason).toBe("danger");
  expect(front.tactics.avoidKerbs).toBe(true);
});

test("2013 Melbourne: a requested swap outside normal attack range is told once and only after physical clearance", () => {
  const { state, sim, front, back } = race();
  const f = state.cars.indexOf(front);
  const b = state.cars.indexOf(back);
  const team = front.teamId;
  let requested = false;
  let lifting = false;
  let confirmed = null;
  const events = () => state.events.filter((row) => row.type === "swap" && row.carId === back.id);
  while (sim.clock < 220 && !state.finished) {
    stepOnce(state);
    if (!requested && sim.ahead[b] === f && sim.gapS[b] > 0.52 && sim.gapS[b] <= sim.balance.teamOrders.swapGapSec) {
      setTeamOrder(state, team, "swap");
      requested = true;
    }
    const progress = state.teamSwaps?.[team];
    if (progress?.stage === "closing") lifting = true;
    if (!events().length) continue;
    confirmed = { lead: (sim.P[b] - sim.P[f]) * sim.tables.length, stage: progress?.stage };
    break;
  }
  expect(requested).toBe(true);
  expect(lifting).toBe(true);
  expect(confirmed?.stage).toBe("done");
  expect(confirmed.lead).toBeGreaterThanOrEqual(sim.balance.teamOrders.clearMetres);
  expect(state.teamOrders[team]).toBe("free");
  for (let step = 0; step < 48; step++) stepOnce(state);
  expect(events()).toHaveLength(1);
}, 45000);

test("team orders wait during neutralisation, stops and traffic, and do not claim a retirement", () => {
  const { state, sim, front, back } = race(true);
  const team = front.teamId;
  setTeamOrder(state, team, "swap");
  const check = (stage) => {
    teamOrderStep(state);
    expect(state.teamSwaps[team].stage).toBe(stage);
  };
  check("traffic");
  state.safetyCar = { virtual: true };
  check("restricted");
  state.safetyCar = null;
  sim.inPit[0] = 1;
  check("boxes");
  sim.inPit[0] = 0;
  back.status = "retired";
  check("stopped");
  expect(state.teamOrders[team]).toBe("free");
  expect(state.events.some((event) => event.type === "swap")).toBe(false);
});

test("hold prevents the same team-mate pass that free racing allows, while the chasing car can still attack", () => {
  const run = (order) => {
    const state = createStepRace({ ...startingGrid(), seed: "no-duel-4" });
    const sim = state._sim;
    const [front, back] = state.cars;
    while (sim.clock < 30 && (sim.clock < 12 || sim.ahead[1] !== 0 || sim.gapS[1] <= 0.32 ||
      sim.gapS[1] > sim.balance.teamOrders.swapGapSec || state.safetyCar)) stepOnce(state);
    expect(sim.clock).toBeLessThan(30);
    setMode(state, front.id, "conserve");
    setMode(state, back.id, "attack");
    setTeamOrder(state, front.teamId, order);
    let lead = -Infinity;
    while (sim.clock < 180 && !state.finished) {
      stepOnce(state);
      lead = Math.max(lead, sim.P[1] - sim.P[0]);
    }
    expect(back.mode).toBe("attack");
    expect(state.events.some((e) => e.type === "swap" && e.carId === back.id)).toBe(false);
    return { lead, passed: state.events.some((e) => e.type === "pass" && e.carId === back.id && e.otherId === front.id) };
  };
  const racing = run("free");
  expect(racing.lead).toBeGreaterThan(0);
  expect(racing.passed).toBe(true);
  const holding = run("hold");
  expect(holding.lead).toBeLessThanOrEqual(0);
  expect(holding.passed).toBe(false);
}, 45000);

test("a local yellow or a failure on the clearance step cannot be announced as an intentional swap", () => {
  const { state, sim, front, back } = race();
  const team = front.teamId;
  const f = state.cars.indexOf(front);
  const b = state.cars.indexOf(back);
  setTeamOrder(state, team, "swap");
  const request = state.teamSwaps[team];
  sim.P[b] = sim.P[f] + (sim.balance.teamOrders.clearMetres + 1) / sim.tables.length;
  const announce = jest.fn();
  const forbid = () => {
    request.engaged = true;
    request.stage = "passing";
    confirmTeamSwaps(state, announce);
    expect(request.engaged).toBeFalsy();
    expect(announce).not.toHaveBeenCalled();
  };
  sim.yellows.push({ from: 0, to: 1 });
  forbid();
  expect(request.stage).toBe("restricted");
  sim.yellows.length = 0;
  sim.incident[f] = { type: "spin" };
  forbid();
  expect(request.stage).toBe("restricted");
  front.status = "retired";
  forbid();
  expect(request.stage).toBe("stopped");
  expect(state.teamOrders[team]).toBe("free");
});

test("worker echoes each team order, cancels cleanly and releases a pinned tactic", () => {
  const session = createRaceSession();
  const args = startingGrid(true);
  session.handle({ type: "create", args });
  session.handle({ type: "step", seconds: 8 });
  const send = (name, ...data) => session.handle({ type: "command", name, args: data });
  for (const order of ["hold", "swap", "free"]) {
    const reply = send("setTeamOrder", "ferrari", order);
    expect(reply.teamOrders.ferrari).toBe(order);
    expect(Boolean(reply.teamSwaps.ferrari)).toBe(order === "swap");
  }
  const owner = (reply) => reply.cars.find((car) => car.id === args.grid[0]);
  expect(owner(send("setTactics", args.grid[0], { cleanAir: true })).tacticPins).toEqual({ cleanAir: true });
  expect(owner(send("followPace", args.grid[0], "cleanAir")).tacticPins).toEqual({});
});
