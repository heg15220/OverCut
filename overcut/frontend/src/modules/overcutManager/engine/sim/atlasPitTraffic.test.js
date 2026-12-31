/** RF-SIM-03/10/12/15, RF-3D-03/05, RF-WKD-02, RNF-05/06/07, SRS §7.2. */
import { createCareer, seasonWorld, weekendRaceArgs } from "../career";
import { baseGrid, basePoints, prepareCustomSeason } from "../customSeason";
import { createRaceSession } from "../worker/raceSession";
import { packContext } from "./simTestKit";
import { PHASE } from "./pitLane";
import { createStepRace, requestPit, pitClockOf, stepOnce, stopPlanOf } from "./stepRace";

let context;
beforeAll(async () => { context = await packContext(); });

async function argsFor(id, count = 10) {
  const year = 2014, seed = "atlas-pit-weekend-7.2";
  const world = seasonWorld(context, year, seed);
  const grid = baseGrid(world).slice(0, count);
  const teamId = grid[0].id;
  const personalized = await prepareCustomSeason(context, {
    world, grid, seed, teamId, name: "Pit traffic", points: basePoints(world),
    calendar: [{ id: "atlas-" + id, laps: 4 }],
  });
  const career = createCareer(context, { year, seed, teamId, personalized });
  return { ...weekendRaceArgs(career), preStart: { formation: "skip" } };
}

async function start(id, count) {
  const state = createStepRace(await argsFor(id, count));
  const sim = state._sim;
  expect(sim.lane.circuit.pit.atlas).toBe(true);
  for (let step = 0; !sim.started && step < 500; step++) stepOnce(state);
  expect(sim.started).toBe(true);
  return state;
}

test.each([42, 87, 91])("Atlas %i keeps one service per garage and pulls the next car forward", async id => {
  const state = await start(id);
  const sim = state._sim;
  const { cars, boxOf, traffic } = sim.lane;
  const queued = new Map(), served = new Set();
  const waits = [], arrivals = [], movements = [];
  for (const car of state.cars) requestPit(state, car.id, null);
  let bypasses = 0;
  let minGap = Infinity;
  for (let step = 0; !state.finished && step < 4000; step++) {
    stepOnce(state);
    const stalls = new Set(), active = [];
    for (let i = 0; i < sim.n; i++) {
      if (!sim.inPit[i]) continue;
      const car = state.cars[i], s = cars.s[i];
      const key = i + ":" + cars.enteredAt[i];
      if (cars.phase[i] === PHASE.QUEUE && !queued.has(key)) {
        const clock = pitClockOf(state, i);
        waits.push({ time: clock.stopT, stage: cars.stage[i], speed: cars.v[i], gap: cars.boxS[i] - s });
        queued.set(key, s);
      }
      if (cars.phase[i] === PHASE.STATIONARY) {
        if (stalls.has(car.teamId)) throw Error("two cars at " + car.teamId + " at " + sim.clock);
        stalls.add(car.teamId);
        if (!served.has(key)) {
          served.add(key);
          arrivals.push({ speed: cars.v[i], offset: s - boxOf[car.teamId], time: pitClockOf(state, i).stopT });
          if (queued.has(key)) movements.push(s - queued.get(key));
        }
      }
      for (const j of active) {
        const gap = Math.abs(cars.s[j] - s);
        if (gap >= traffic.gap - 1e-6) continue;
        const stopped = [i, j].filter(k => cars.phase[k] === PHASE.STATIONARY);
        if (stopped.length !== 1) minGap = Math.min(minGap, gap);
        else {
          const moving = i === stopped[0] ? j : i;
          const target = cars.boxS[moving];
          const at = cars.s[stopped[0]];
          if (target >= 0 && target > at - traffic.after && target < at + traffic.before) {
            throw Error("lane change beside a crew");
          }
          bypasses++;
        }
      }
      active.push(i);
    }
  }
  expect(state.finished).toBe(true);
  expect(minGap).toBe(Infinity);
  expect(bypasses).toBeGreaterThan(0);
  expect(queued.size).toBeGreaterThan(0);
  expect(movements.length).toBeGreaterThan(0);
  expect(Math.min(...movements)).toBeGreaterThanOrEqual(traffic.gap - 1e-6);
  for (const observation of waits) {
    expect(observation).toMatchObject({ time: null, stage: null, speed: 0 });
    expect(observation.gap).toBeGreaterThanOrEqual(traffic.gap - 1e-6);
  }
  for (const arrival of arrivals) {
    expect(arrival.speed).toBe(0);
    expect(arrival.offset).toBeCloseTo(0, 7);
    expect(arrival.time).toBeLessThan(sim.dt + 1e-7);
  }
  const reports = state.events.filter(e => e.type === "pit");
  expect(reports.filter(e => e.stacked)).toHaveLength([...queued.keys()].filter(k => served.has(k)).length);
  expect(reports).toHaveLength(state.cars.reduce((sum, car) => sum + car.stops, 0));
});

async function pending() {
  const state = await start(87, 2);
  const sim = state._sim, { cars } = sim.lane;
  const i = state.cars.findIndex(car => car.boxSlot === 1);
  const car = state.cars[i];
  const before = { compound: car.compound, tyreSet: car.tyreSet, stops: car.stops };
  const compound = car.compound === "wet" ? "intermediate" : "wet";
  car.pendingTime = 5;
  car.penalties = [{ kind: "time", seconds: 5, served: false }];
  requestPit(state, car.id, compound);
  for (let k = 0; !sim.inPit[i] && k < 1000; k++) stepOnce(state);
  const flow = cars.prof[i].flow;
  expect(cars.boxS[i]).toBeGreaterThan(sim.lane.geo.lineS + 10);
  expect(stopPlanOf(state, i).compound).toBe(compound);
  // RF-3D-04: the plan says where the car stops, for the TV and the crew.
  expect(stopPlanOf(state, i).boxS).toBe(cars.boxS[i]);
  expect(stopPlanOf(state, i).wheels.every(w => w.start >= 5)).toBe(true);
  for (let k = 0; !flow.booking?.setup && k < 500; k++) stepOnce(state);
  expect(flow.booking.setup).toBeDefined();
  expect(car).toMatchObject(before);
  expect(car.pendingTime).toBe(5);
  return { state, sim, cars, flow, car, i, before, compound };
}

test("a retirement before the actual garage leaves the old tyres and the unserved penalty", async () => {
  const { state, sim, car, i, before } = await pending();
  sim.failReason[i] = "mechanical";
  sim.failTau[i] = sim.tau[i] + 1e-6;
  for (let k = 0; sim.active[i] && k < 20; k++) stepOnce(state);
  expect(car.status).toBe("retired");
  expect(car).toMatchObject(before);
  expect(car.pendingTime).toBe(5);
  expect(car.penalties[0].served).toBe(false);
  expect(state.events.filter(e => e.carId === car.id && ["pit", "penalty-served"].includes(e.type))).toEqual([]);
});

test("tyres and the reserved time penalty take effect after the work, without serving a later penalty", async () => {
  const { state, cars, car, i, before, flow, compound } = await pending();
  car.pendingTime += 10;
  car.penalties.push({ kind: "time", seconds: 10, served: false });
  const readyAfter = flow.booking.readyAfter;
  for (let k = 0; flow.booking && k < 500; k++) {
    expect(car).toMatchObject(before);
    stepOnce(state);
  }
  expect(flow.booking).toBeNull();
  expect(cars.phase[i]).toBe(PHASE.STATIONARY);
  expect(pitClockOf(state, i).stopT).toBeGreaterThanOrEqual(readyAfter);
  expect(car.tyreSet).toBe((before.tyreSet || 0) + 1);
  expect(car.compound).toBe(compound);
  expect(car.stops).toBe(before.stops + 1);
  expect(car.pendingTime).toBe(10);
  expect(car.penalties.map(p => p.served)).toEqual([true, false]);
  expect(state.events.filter(e => e.carId === car.id && e.type === "pit")).toHaveLength(1);
});

test.each([["stopGo", 10], ["driveThrough", 0]])("%s is served in the lane, never at the gate", async (type, seconds) => {
  const state = await start(87, 2);
  const sim = state._sim, { cars } = sim.lane;
  const i = 0, car = state.cars[i];
  const penalty = { type, kind: "pit", seconds, lap: 0, served: false };
  car.penalties = [penalty];
  for (let k = 0; !sim.inPit[i] && k < 1000; k++) stepOnce(state);
  expect(sim.inPit[i]).toBe(1);
  expect(penalty.served).toBe(false);
  const stationary = [];
  for (let k = 0; sim.inPit[i] && k < 500; k++) {
    if (cars.phase[i] === PHASE.STATIONARY) stationary.push(cars.s[i] - cars.boxS[i]);
    stepOnce(state);
  }
  expect(sim.inPit[i]).toBe(0);
  expect(penalty.served).toBe(true);
  expect(stationary.length * sim.dt).toBeGreaterThanOrEqual(seconds);
  expect(stationary.length > 0).toBe(seconds > 0);
  expect(stationary.every(d => d === 0)).toBe(true);
  expect(car.stops).toBe(0);
  expect(state.events.filter(e => e.carId === car.id && e.type === "penalty-served")).toHaveLength(1);
});

test("worker x16 and one-tick playback have identical pit trails, services and lap times", async () => {
  const args = await argsFor(42, 2);
  const run = batch => {
    const session = createRaceSession();
    const create = session.handle({ type: "create", args: JSON.parse(JSON.stringify(args)) });
    expect(create.type).toBe("created");
    const state = session.peek();
    for (let k = 0; !state._sim.started && k < 500; k++) session.handle({ type: "step", seconds: create.dt });
    state.cars.forEach(car => session.handle({ type: "command", name: "requestPit", args: [car.id, null] }));
    const trail = [];
    for (let k = 0; !state.finished && k < 3000; k++) {
      const tick = session.handle({ type: "step", seconds: batch * create.dt });
      for (const shot of tick.trail) {
        if (shot.laneS) trail.push([shot.clock, shot.laneS, shot.ph, shot.stopT, shot.stopTotal]);
      }
    }
    expect(state.finished).toBe(true);
    expect(trail.length).toBeGreaterThan(10);
    const done = session.handle({ type: "finish" }).state;
    session.handle({ type: "dispose" });
    return { trail, events: done.events, cars: done.cars.map(c => [c.id, c.stops, c.history]) };
  };
  expect(run(16)).toEqual(run(1));
});
