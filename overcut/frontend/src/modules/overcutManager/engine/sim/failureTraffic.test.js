// RF-SIM-06/07/09/10. Use the actual race field and change only the failure schedule.
import { fromQuickRace, snapshot, stepOnce } from "./index";
import { packContext, weekend } from "./simTestKit";
import { deployNeutralisation } from "./safetyCar";
import { MOTION } from "./crash";

let packs;
beforeAll(async () => { packs = await packContext(); }, 30000);

const traffic = (circuit = "bahrain", year = 2024, seed = "inc3-symptom") => {
  const w = weekend({ seed, circuit, year, teamId: year === 1988 ? "mclaren" : "ferrari",
    context: year === 2002 ? packs : undefined });
  const state = fromQuickRace(w.make(), { race: w.race });
  const sim = state._sim;
  while (sim.clock < 32 && !state.finished) stepOnce(state);
  const order = Array.from(sim.P.keys()).filter((i) => sim.active[i] && !sim.inPit[i]).sort((a, b) => sim.P[b] - sim.P[a]);
  const i = order[3];
  return { state, sim, i, car: state.cars[i], pack: order.slice(4, 10) };
};

const breakdown = ({ sim, car, i }) => {
  car.failure = { component: "cooling", group: "engine", mode: "progressive", smoke: 2, symptomSec: 45,
    limp: 0.4, lap: sim.laps[i] + 1 };
  car.failedComponent = "engine";
  sim.failTau[i] = 0.94;
  sim.failReason[i] = "mechanical";
  sim.crash.symptomTau[i] = sim.tau[i] + 0.00001;
};

test.each([["bahrain", 2024, "inc3-symptom"], ["detroit", 1988, "inc3-symptom"], ["albert_park", 2002, "inc3-symptom"], ["monaco", 2024, "inc3-symptom"],
  // Baku: the usual seed brings out the safety car on lap 1, and nobody may pass behind it. Suzuka b3: two cars arrive
  // abreast, the one on the clear side boxing the other in (stepRace.js zipBehind).
  ["baku", 2024, "b2"], ["suzuka", 2024, "inc3-symptom"], ["suzuka", 2024, "b3"]])("%s %i (%s) clears the six following cars without overlaps or fictitious duels", (circuit, year, seed) => {
  const field = traffic(circuit, year, seed);
  if (circuit === "baku") expect(field.state.safetyCar).toBeFalsy();
  const { state, sim, i, car, pack } = field;
  const start = sim.clock;
  const from = state.events.length;
  breakdown(field);
  let passed = 0;
  const sides = new Set();
  while (sim.active[i] && sim.clock < start + 15) {
    stepOnce(state);
    const shot = snapshot(state)[i];
    if (sim.crash.pullSide[i]) sides.add(sim.crash.pullSide[i]);
    for (const j of pack) {
      const along = Math.abs(sim.P[j] - shot.progress) * sim.tables.length;
      const across = Math.abs(sim.lat[j] - shot.lateral);
      expect(along >= sim.side.spec.carLength - 0.001 || across >= sim.side.spec.carWidth - 0.001).toBe(true);
    }
    if (sim.active[i]) passed = pack.filter((j) => sim.P[j] > sim.P[i]).length;
  }
  expect(sides.size).toBe(1);
  expect(passed).toBe(6);
  expect(car.retireReason).toBe("mechanical");
  expect(sim.clock - start).toBeLessThanOrEqual(sim.crash.data.retired.limpMaxSec + sim.dt);
  const events = state.events.slice(from).filter((e) => e.carId === car.id || e.otherId === car.id);
  expect(events.filter((e) => e.type === "failure").map((e) => e.phase)).toEqual(["symptom", "stop"]);
  expect(events.filter((e) => e.type === "dnf")).toHaveLength(1);
  expect(events.some((e) => ["contact", "pass"].includes(e.type))).toBe(false);
  for (let k = 0; k < 60; k++) stepOnce(state);
  expect(snapshot(state)[i].motion).toBe(MOTION.PARKED);
});

test.each([true, false])("no free pass under neutralisation (virtual %s) before the retirement", (virtual) => {
  const field = traffic();
  const { state, sim, i, pack } = field;
  deployNeutralisation(state, { virtual, reason: "accident", share: 0.4, corner: 4, rules: sim.rules, lap: sim.leaderLap });
  breakdown(field);
  for (let k = 0; k < 60 && sim.active[i]; k++) {
    stepOnce(state);
    expect(!sim.active[i] || !state.safetyCar || pack.every((j) => sim.P[j] < sim.P[i])).toBe(true);
  }
  expect(sim.active[i]).toBe(0);
});

test("a puncture leaves room to pass without forcing a retirement", () => {
  const { state, sim, i, car, pack } = traffic();
  car.puncture = true;
  sim.delay[i] = 8;
  for (let k = 0; k < 60; k++) stepOnce(state);
  expect(car.status).toBe("running");
  expect(pack.every((j) => sim.P[j] > sim.P[i])).toBe(true);
});

test("broken suspension times out even with no progress along the lap", () => {
  const { state, car, i, sim } = traffic();
  car.retireAtLine = sim.laps[i] + 1;
  car.suspensionFailure = true;
  sim.delay[i] = sim.spinLeft[i] = 60;
  const start = sim.clock;
  while (sim.active[i] && sim.clock - start < 15) stepOnce(state);
  expect(car.retireReason).toBe("mechanical");
  expect(sim.clock - start).toBeLessThan(15);
});
