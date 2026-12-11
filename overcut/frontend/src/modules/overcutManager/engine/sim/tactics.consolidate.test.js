/**
 * PISTA-FLUIDA PF-4 (petición del usuario del 11/12/2026: con el atacante a la par o algo por delante en el vértice era
 * imposible completar el adelantamiento; RF-SIM-07, RF-SIM-15, RNF-05, RNF-07): an attacker that reaches the apex alongside
 * or slightly ahead (0,6-1,25 lengths of overlap) keeps the corner in a meaningful share of the cases - not always: the
 * draw, and the defender with the inside of the next corner, keep it side by side or in front - and every existing
 * tactic stays. Before (wp/overtake-ai 58c6fbdc), Bahrain 2024 6 races: 15 of 44 such claims became a pass (the inside
 * ones the FIA rule already gave), 21 a fight side by side and 8 a defence; the held attempts that reached the apex in
 * front ended with the attacker dropping back (scripts/overtake/apex.js; docs/manager/validation/pista-fluida/
 * pf4-carrera.md).
 */
import physicsData from "../../data/balance/race-physics.json";
import { fromQuickRace, runStepToFinish } from "./index";
import { weekend } from "./simTestKit";

const C = physicsData.duel.tactics.claim.consolidate;

jest.setTimeout(400000);

describe("PF-4: a pass alongside at the apex can be completed (claim.consolidate)", () => {
  it("keeps its settings in race-physics.json (RNF-07)", () => {
    expect(C.apexOverlap).toBeGreaterThan(0);
    expect(C.chance).toBeGreaterThan(0);
    expect(C.chance).toBeLessThan(1);
    expect(C.outsideNextFactor).toBeLessThanOrEqual(1);
  });

  it("alongside or slightly ahead at the apex, the attacker completes the pass in a meaningful share of the cases, not all (Bahrain 2024)", () => {
    const band = { pass: 0, other: 0, consolidated: 0 };
    ["pc-1", "pc-2", "pc-3"].forEach((seed) => {
      const w = weekend({ year: 2024, circuit: "bahrain", seed });
      const state = fromQuickRace(w.make(), { race: w.race });
      runStepToFinish(state);
      (state.duels || []).forEach((d) => {
        if (!Number.isFinite(d.ovApex) || d.ovApex < C.apexOverlap || d.ovApex >= 1.25) return;
        if (d.outcome === "pass") band.pass += 1;
        else band.other += 1;
        if (d.consolidated) band.consolidated += 1;
      });
    });
    const total = band.pass + band.other;
    // eslint-disable-next-line no-console
    console.log(`alongside at the apex: ${total}, passes ${band.pass} (consolidated ${band.consolidated}), side by side or defended ${band.other}`);
    expect(total).toBeGreaterThanOrEqual(15);
    expect(band.consolidated).toBeGreaterThan(0);
    expect(band.pass / total).toBeGreaterThan(0.35);
    expect(band.pass / total).toBeLessThan(0.95);
  });
});
