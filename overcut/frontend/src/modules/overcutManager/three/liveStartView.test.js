/**
 * The first minute of a race as the live view draws it (docs/manager/validation/circuits/start-procedure.md §1;
 * RF-3D-03, RF-3D-04, RF-SIM-01, RF-SIM-07, RNF-05, criterio 7.2): the worker protocol, raceClock.liveCarAt at 60
 * frames per race second, the continuity guard, the racing line, the drawn yaw and the safety pass
 * (three/liveViewWatch.js). After the pass no two cars are drawn inside one another and no car is drawn on the grass.
 *
 * START_VIEW_SEEDS (default 3) seeds per circuit; START_VIEW_TABLE=1 prints the table of the report; START_VIEW_LEGACY=1
 * measures the old view.
 */

import { packContext } from "../engine/sim/simTestKit";
import { totalStarts, watchLiveStart } from "./liveViewWatch";

const SEEDS = Number(process.env.START_VIEW_SEEDS || 3);
const SECONDS = Number(process.env.START_VIEW_SECONDS || 60);
// START_VIEW_LEGACY=1: the view as it drew before start-procedure.md §1, for the report's before column (the test then
// only prints: the old view fails it).
const LEGACY = Boolean(process.env.START_VIEW_LEGACY);
const CASES = [
  // The first round of a season needs no circuit (Melbourne 2013, Bahrain 2024: the user's captures).
  { name: "melbourne 2013", year: 2013, circuit: null, teamId: "ferrari" },
  { name: "bahrain 2024", year: 2024, circuit: null, teamId: "ferrari" },
  { name: "monaco 2013", year: 2013, circuit: "monaco", teamId: "ferrari" },
  { name: "monza 2013", year: 2013, circuit: "monza", teamId: "ferrari" },
];

describe("the start as the live view draws it", () => {
  let packs = null;
  const totals = {};
  beforeAll(async () => {
    packs = await packContext();
    CASES.forEach((entry) => {
      const runs = Array.from({ length: SEEDS }, (_, k) => watchLiveStart({ ...entry, seed: `st${k + 1}`, context: packs, seconds: SECONDS, legacy: LEGACY }));
      totals[entry.name] = totalStarts(runs);
    });
    if (process.env.START_VIEW_TABLE) {
      const rows = Object.entries(totals).map(([name, t]) => `| ${name} | ${t.circuit} | ${t.frames} | ${t.pairs} | ${t.sunk} | ${t.worst.toFixed(2)} | ${t.sunkYaw} | ${t.worstYaw.toFixed(2)} | ${t.sunkAfter} | ${t.worstAfter.toFixed(2)} | ${t.sunkAfterYaw} | ${t.worstAfterYaw.toFixed(2)} | ${t.yawDevDeg.toFixed(1)} | ${t.catchUps} | ${t.abreast} | ${t.offCentre} | ${t.offBodyRaw} | ${t.offBody} | ${t.worstOff.toFixed(2)} | ${t.example || "-"} |`);
      // eslint-disable-next-line no-console
      console.log(["| Carrera | Spline | Fotogramas | Parejas | Solapes antes | Máx | Solapes (yaw) | Máx | Solapes tras pase | Máx | Tras pase (yaw) | Máx | Yaw − rumbo máx (°) | Continuidad | Lado a lado | Centro fuera | Coche fuera antes del pase | Coche fuera | Máx fuera (m) | Ejemplo |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |", ...rows].join("\n"));
    }
  }, 1200000);

  test.each(CASES.map((entry) => entry.name))("%s: no two cars drawn inside one another after the pass, none on the grass", (name) => {
    const t = totals[name];
    expect(t.frames).toBeGreaterThan(SEEDS * SECONDS * 60 * 0.9);
    if (LEGACY) return;
    // On screen: where the pass leaves them, turned by the drawn yaw (Race3D).
    // INC-5 (INCIDENTS §5): a car the engine has out of control (§3.1 motion 1-4, 6) is drawn off the road and at its
    // own yaw on purpose; it is counted apart (`*Incident`). Every other car stays on the road and apart.
    expect([t.sunkAfterYaw - t.sunkAfterYawIncident, t.exampleAfter]).toEqual([0, null]);
    expect(t.offBody - t.offBodyIncident).toBe(0);
    expect(t.yawDevDeg).toBeLessThan(30);
  });
});
