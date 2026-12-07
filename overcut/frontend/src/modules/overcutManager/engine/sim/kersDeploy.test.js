/**
 * RF-SIM-05, RF-CMD-01 (HUD-PIT §10.2 answer 2): the KERS order the pit wall gives is what the car spends.
 *
 *   - On "deploy" the car spends its lap's 400 kJ even in traffic: the energy a planned cell could not deploy
 *     (crossed off full throttle behind another car or on a traction-limited exit) goes to the next full-throttle
 *     cells of the same lap instead of being lost (stepRace.js energyStepOf, en.missed).
 *   - The KERS store is the lap's allowance: it only drains inside a lap (the braking's recovery is counted, not put
 *     back) and comes back whole at the line - what the onboard band and the driver card draw.
 *   - "harvest" spends nothing unless the battle assist takes over in a fight (its own order).
 */

import { weekendRaceArgs } from "../career";
import { weekend, packContext } from "./simTestKit";
import { createStepRace, setErs, setTactics, stepFor } from "./stepRace";

let ctx = null;
beforeAll(async () => {
  ctx = await packContext();
});

const race = (mode, seed, circuit) => {
  const w = weekend({ year: 2012, seed, context: ctx, circuit });
  const args = weekendRaceArgs(w.career);
  const id = args.entrants.find((entrant) => entrant.isUser).id;
  const state = createStepRace(args);
  const i = state.cars.findIndex((car) => car.id === id);
  stepFor(state, 150);
  setErs(state, id, mode);
  const car = state.cars[i];
  if (car.tactics && car.tactics.battleAssist) setTactics(state, id, { ...car.tactics, battleAssist: false });
  const soc = state._sim.en.soc;
  let rises = 0;
  let laps = car.history.length;
  let before = soc[i];
  for (let k = 0; k < 7200 && car.status === "running"; k += 1) {
    stepFor(state, 0.25);
    if (car.history.length === laps && soc[i] > before + 1e-9) rises += 1;
    laps = car.history.length;
    before = soc[i];
  }
  const green = new Set();
  const neutral = (state.safetyCarSpells || []).map((spell) => [spell.from ?? spell.start, spell.to ?? spell.end ?? Infinity]);
  car.history.forEach((entry) => {
    if (entry.lap >= 3 && entry.ers && !entry.pit && !neutral.some(([a, b]) => entry.end >= a && entry.start <= b)) green.add(entry);
  });
  const deploys = [...green].map((entry) => entry.ers.deploy);
  return { deploys, mean: deploys.reduce((s, v) => s + v, 0) / Math.max(1, deploys.length), rises };
};

describe("KERS: the deploy order is spent, the store is the lap's allowance (RF-SIM-05, RF-CMD-01)", () => {
  it.each([["a", null], ["c", "catalunya"]])("2012 %s %s: 'deploy' spends ≥ 85 %% of the 400 kJ on green laps, also in traffic", (seed, circuit) => {
    const { deploys, mean, rises } = race("deploy", seed, circuit);
    expect(deploys.length).toBeGreaterThanOrEqual(5);
    expect(mean).toBeGreaterThanOrEqual(0.85 * 0.4);
    expect(rises).toBe(0);
  });

  it("2012: 'harvest' spends nothing with the battle assist off, and the allowance never refills inside a lap", () => {
    const { deploys, rises } = race("harvest", "a", null);
    expect(deploys.length).toBeGreaterThanOrEqual(5);
    expect(Math.max(...deploys)).toBe(0);
    expect(rises).toBe(0);
  });
});
