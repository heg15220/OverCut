/**
 * Q-SIM b (docs/manager/QUALI-DRIVERS.md §2-3; RF-3D-03, RF-SIM-10, RF-WKD-02, criterio 7.2): the finish line - share 0
 * of every circuit the game can load, the line the timing, the laps, the grid, the gantry and the sessions all start
 * from - is on the pit straight, alongside the pit lane.
 *
 * Walks the 35 calibrated splines (data/splines.json) and every version of every procedural layout (engine/layouts.js):
 *   - the pit lane the engine uses spans the line (entry before it, exit after it) and runs alongside it;
 *   - a lane measured on the mesh runs within ALONGSIDE_M of the line (Sepang's was 53 m away, under the grandstand
 *     between the two straights, while the line sat on the back straight);
 *   - the line of every GLB circuit is where the audit put it (__fixtures__/finish-lines.json, written by
 *     tools/assets/finish_line_audit.mjs --fixture after the review with top views; Sepang, Silverstone 1997-2009 and
 *     Spa 1983-2002 moved there): a regenerated spline whose line moves has to be audited again;
 *   - the painted grid and the start line the gantry hangs over are on the same straight;
 *   - race and sessions run on the same built circuit, and a session's out-lap joins the track just after the line.
 */

import calibrated from "../../data/splines.json";
import audited from "./__fixtures__/finish-lines.json";
import { circuitFor } from "../venue";
import { buildCircuit } from "../trackGeometry";
import { LAYOUTS } from "../layouts";
import { gridOf } from "../trackData";
import { fallbackBootstrap } from "../../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../../data/reference";
import { createCareer, createContext, currentRace, runPractice, sessionOptions } from "../career";
import { loadSeasonPack } from "../packs/seasonPacks";
import { createSession } from ".";

const ALONGSIDE_M = 30;
const AUDIT_TOLERANCE_M = 25;
const GRID_REACH_M = 260;

const frac = (x) => x - Math.floor(x);
const signed = (x) => (frac(x) > 0.5 ? frac(x) - 1 : frac(x));

/** Metres from the line (share 0) to the nearest point of the pit lane's path. */
const alongside = (circuit) => {
  const p = circuit.points[0];
  const path = circuit.pit.path;
  let best = Infinity;
  for (let k = 1; k < path.length; k += 1) {
    const a = path[k - 1];
    const b = path[k];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)));
  }
  return best;
};

const splineCircuits = Object.entries(calibrated.splines).map(([id, spline]) => [id, spline, circuitFor({ layoutId: spline.layoutId }, spline.validFrom)]);
const layoutCircuits = Object.entries(LAYOUTS).flatMap(([ref, versions]) => versions.map((layout) => [`${ref}@${layout.from ?? ""}-${layout.to ?? ""}`, layout, buildCircuit({ ...layout, id: ref }, layout.from ?? layout.to ?? 2020)]));

describe("Q-SIM b: the finish line is on the pit straight on every circuit (QUALI-DRIVERS.md §2 Q-SIM b)", () => {
  it("walks the 35 GLB circuits and every procedural layout", () => {
    expect(splineCircuits.length).toBe(35);
    expect(layoutCircuits.length).toBeGreaterThan(60);
  });

  it.each([...splineCircuits, ...layoutCircuits].map(([id, , circuit]) => [id, circuit]))("%s: the pit lane spans the line and runs alongside it", (id, circuit) => {
    const pit = circuit.pit;
    expect(signed(pit.entry)).toBeLessThan(0);
    expect(signed(pit.exit)).toBeGreaterThan(0);
    expect(pit.lineAt).toBeGreaterThan(0);
    expect(pit.lineAt).toBeLessThan(1);
    expect(alongside(circuit)).toBeLessThanOrEqual(ALONGSIDE_M);
  });

  it.each(splineCircuits)("%s: the line is where the audit put it, and the grid and the gantry are on its straight", (id, spline, circuit) => {
    const line = audited.lines[id];
    expect(line).toBeDefined();
    expect(Math.hypot(spline.points[0] / 10 - line.x, spline.points[1] / 10 - line.z)).toBeLessThanOrEqual(AUDIT_TOLERANCE_M);
    const grid = gridOf(circuit);
    expect(Math.abs(grid.poleM)).toBeLessThanOrEqual(GRID_REACH_M);
    if (Number.isFinite(grid.startLineM)) expect(Math.abs(grid.startLineM)).toBeLessThanOrEqual(GRID_REACH_M);
  });

  it("the three lines the audit moved: Sepang on the main straight, Silverstone 1997-2009 between Woodcote and Copse, Spa 1983-2002 between the Bus Stop and La Source", () => {
    const moved = Object.entries(audited.lines).filter(([, line]) => /movida/.test(line.verdict)).map(([id]) => id).sort();
    expect(moved).toEqual(["sepang-1", "silverstone-7", "spa-francorchamps-2"]);
    // Sepang: the garages' lane, measured on the mesh, now crosses the line (before: none did, the engine used a lane under the grandstand).
    const sepang = splineCircuits.find(([id]) => id === "sepang-1")[2];
    expect(sepang.pit.source).toBe("mesh");
    expect(alongside(sepang)).toBeLessThan(25);
  });

  it("race and sessions run on the same circuit, and the out-lap joins the track just after the line (RF-WKD-02)", async () => {
    const { pack } = await loadSeasonPack(2024);
    const context = createContext(fallbackBootstrap, reference, { 2024: pack });
    const career = createCareer(context, { year: 2024, teamId: "ferrari", seed: "finish" });
    career.round = career.world.races.findIndex((race) => race.circuitId === "bahrain" || race.circuit === "bahrain");
    runPractice(career, {});
    const options = sessionOptions(career, "qualifying");
    const state = createSession(options);
    expect(state.circuit).toBe(circuitFor(currentRace(career), 2024));
    expect(state.lane.exitDistance).toBeGreaterThan(0);
    expect(state.lane.exitDistance).toBeLessThan(0.25);
    expect(state.lane.entryDistance).toBeGreaterThan(0.75);
  });
});
