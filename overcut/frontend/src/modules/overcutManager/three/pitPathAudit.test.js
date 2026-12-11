/**
 * PF-1 (docs/manager/PISTA-FLUIDA.md §2 PF-1; the user's report of 11/12/2026: "on several circuits the drivers do not
 * leave the pits along the pit lane onto the track: they go through the wall", and the garage scene with cars inside
 * the geometry). RF-SIM-12, RF-3D-03, RF-3D-05, RF-WKD-02, RNF-05, RNF-07.
 *
 *   (a) exits and entries: on every circuit the game can load (the 35 calibrated splines and every version of every
 *       procedural layout), the path the view draws frame by frame (three/pitPathAudit.js: session exit, race exit,
 *       race entry, session entry at the first, middle and last box) stays where a car can be - on the track within its
 *       measured width or kerb reach, or in the pit lane within its measured width: 0 crossings;
 *   (b) the same paths against the GLB meshes: tools/assets/blender/audit_pit_paths.py (rays between consecutive points
 *       at 0.35 and 0.8 m above the mesh's floor, centre and ±0.85 m) found no wall, barrier or post on them
 *       (__fixtures__/pit-path-mesh-audit.json, written by tools/assets/pit_exit_audit.mjs --fixture); the fixture's
 *       print says the paths measured are the ones drawn now - a change to the lane or the view needs a new mesh audit;
 *   (c) sessions: on the white exit line and in the run to the pit entry the car is drawn on the pit side of the road,
 *       and back on the racing line within exitMergeM of the end of the line;
 *   (d) garages: in every session layout (10, 11, 12 and 20 teams of 2 cars) no two cars overlap, a car in a measured
 *       open garage stands inside it, and a car on the apron stands clear of the facade and of the working lane.
 */

import calibrated from "../data/splines.json";
import LIVE_VIEW from "../data/balance/live-view.json";
import PIT_GARAGES from "../data/pit-garages.json";
import meshAudit from "./__fixtures__/pit-path-mesh-audit.json";
import { circuitFor } from "../engine/venue";
import { buildCircuit } from "../engine/trackGeometry";
import { LAYOUTS } from "../engine/layouts";
import { pitLinesFor } from "../engine/sim/pitLane";
import { auditPathsOf, corridorCheck, meshPrintOf } from "./pitPathAudit";
import { garageLayoutOf, garageMeasureOf, garagePoseOf } from "./pitGarages";
import { pitSideLateralAt, pitViewPoseAt, workingLaneOf } from "./pitLanePose";
import { sessionPoseOfPlace } from "../components/sessionClock";

const G = LIVE_VIEW.garage;
const DRAWN_KINDS = ["session-exit", "race-exit", "race-entry", "session-entry"];
const frac = (x) => x - Math.floor(x);

const ALL = [];
Object.entries(calibrated.splines).forEach(([id, spline]) => ALL.push({ id, year: spline.validFrom, glb: true, build: () => circuitFor({ layoutId: spline.layoutId }, spline.validFrom) }));
Object.entries(LAYOUTS).forEach(([ref, versions]) =>
  versions.forEach((layout) => {
    const year = layout.from ?? layout.to ?? 2020;
    ALL.push({ id: `${ref}${versions.length > 1 ? `@${layout.from ?? "…"}-${layout.to ?? "…"}` : ""}`, year, glb: false, build: () => buildCircuit({ ...layout, id: ref }, year) });
  }),
);
const circuits = new Map();
const circuitOf = (item) => {
  if (!circuits.has(item.id)) circuits.set(item.id, item.build());
  return circuits.get(item.id);
};
const paths = new Map();
const pathsOf = (item) => {
  if (!paths.has(item.id)) paths.set(item.id, auditPathsOf(circuitOf(item), item.year));
  return paths.get(item.id);
};

describe("PF-1 a: pit exits and entries as drawn", () => {
  it("stay on the track or in the pit lane on every circuit (0 crossings of the corridor)", () => {
    const bad = [];
    ALL.forEach((item) => {
      pathsOf(item).forEach(({ name, points }) => {
        const check = corridorCheck(circuitOf(item), points);
        if (check.crossings) bad.push(`${item.id} ${name}: ${check.crossings} (${check.worstM.toFixed(2)} m at ${check.at[0].phase})`);
      });
    });
    expect(bad).toEqual([]);
  });

  it("every GLB circuit's drawn paths were checked against its mesh, and the view adds no wall of its own", () => {
    const glb = ALL.filter((item) => item.glb && circuitOf(item).pit && circuitOf(item).pit.path);
    const missing = glb.filter((item) => !meshAudit.circuits[item.id]).map((item) => item.id);
    expect(missing).toEqual([]);
    const stale = [];
    const added = [];
    glb.forEach((item) => {
      const rec = meshAudit.circuits[item.id];
      const print = meshPrintOf(pathsOf(item));
      // The paths measured are the ones drawn now (a changed lane or view needs `pit_exit_audit.mjs --fixture` again).
      if (Math.abs(print - rec.print) > Math.max(2, Math.abs(rec.print) * 1e-7)) stale.push(`${item.id}: ${print.toFixed(1)} vs ${rec.print}`);
      // Where the lane itself (circuit.pit.path, lane-raw) meets no wall, neither does the view's drawing of it (the
      // fast and working lanes, the blends onto the track): every remaining crossing in the lane is a lane to review by
      // hand (review.pit) or a procedural lane on a GLB circuit. (The track stretches - approach, exit line, merge -
      // run on the engine's measured widths; the garage roll-out is reported in the audit table.)
      const inLane = DRAWN_KINDS.reduce((sum, kind) => sum + ((rec[kind] && rec[kind].byPhase.lane) || 0), 0);
      if (circuitOf(item).pit.source === "mesh" && rec["lane-raw"].crossings === 0 && inLane) added.push(`${item.id}: ${inLane}`);
    });
    expect(stale).toEqual([]);
    expect(added).toEqual([]);
  });

  it("draws a session car on the pit side along the white exit line and before the pit entry, back on the line after", () => {
    const item = ALL.find((c) => c.id === "bahrain-1");
    const circuit = circuitOf(item);
    const lines = pitLinesFor(circuit);
    const car = { id: "x", boxSlot: 0.5, garageBay: 0, teamCount: 11, garageBays: 2 };
    const latOf = (place) => sessionPoseOfPlace({ laps: 0, ...place }, car, circuit).lateral;
    const onLine = frac(lines.exit.laneEndShare + 10 / circuit.length);
    expect(latOf({ where: "track", d: onLine, exitLine: true })).toBeCloseTo(pitSideLateralAt(circuit, onLine), 6);
    const after = frac(lines.exit.toShare + (LIVE_VIEW.session.exitMergeM + 5) / circuit.length);
    expect(latOf({ where: "track", d: after, outLap: true })).toBe(0);
    const before = frac(circuit.pit.entry - 5 / circuit.length);
    expect(Math.abs(latOf({ where: "track", d: before, inLap: true }) - pitSideLateralAt(circuit, before))).toBeLessThan(0.05);
    // A flying lap passing the pit exit or entry stays on its line.
    expect(latOf({ where: "track", d: onLine })).toBe(0);
    expect(latOf({ where: "track", d: before })).toBe(0);
  });
});

/** The corners of a car's footprint (length along its heading) grown by `pad`. */
const footprint = (pose, pad = 0) => {
  const hl = G.carLengthM / 2 + pad;
  const hw = G.carWidthM / 2 + pad;
  const c = Math.cos(pose.heading);
  const s = Math.sin(pose.heading);
  return [
    [hl, hw],
    [hl, -hw],
    [-hl, -hw],
    [-hl, hw],
  ].map(([a, b]) => ({ x: pose.x + c * a - s * b, y: pose.y + s * a + c * b }));
};
/** Separating-axis test of two convex quads. */
const overlap = (A, B) => {
  const axes = [A, B].flatMap((poly) => poly.map((p, k) => {
    const q = poly[(k + 1) % poly.length];
    return { x: -(q.y - p.y), y: q.x - p.x };
  }));
  return axes.every((ax) => {
    const pa = A.map((p) => p.x * ax.x + p.y * ax.y);
    const pb = B.map((p) => p.x * ax.x + p.y * ax.y);
    return Math.max(...pa) > Math.min(...pb) && Math.max(...pb) > Math.min(...pa);
  });
};

describe("PF-1 b: cars in their garages", () => {
  const withLane = ALL.filter((item) => circuitOf(item).pit && circuitOf(item).pit.path && circuitOf(item).pit.path.length > 1);

  it("never overlap one another in any session layout, on any circuit", () => {
    const bad = [];
    withLane.forEach((item) => {
      const circuit = circuitOf(item);
      [10, 11, 12, 20].forEach((teams) => {
        const poses = [];
        for (let k = 0; k < teams; k += 1) for (let bay = 0; bay < 2; bay += 1) poses.push(garagePoseOf(circuit, { boxSlot: teams > 1 ? k / (teams - 1) : 0.5, garageBay: bay, teamCount: teams, garageBays: 2 }, 0));
        for (let i = 0; i < poses.length; i += 1) for (let j = i + 1; j < poses.length; j += 1) {
          if (overlap(footprint(poses[i], G.gapM / 2 - 0.05), footprint(poses[j], G.gapM / 2 - 0.05))) bad.push(`${item.id} (${teams} teams): cars ${i} and ${j} (${poses[i].kind}/${poses[j].kind})`);
        }
      });
    });
    expect(bad.slice(0, 20)).toEqual([]);
  });

  it("stand inside a measured open garage, or along the facade clear of it and of the working lane", () => {
    const bad = [];
    let inside = 0;
    let apron = 0;
    withLane.forEach((item) => {
      const circuit = circuitOf(item);
      const measured = garageMeasureOf(circuit);
      if (!measured) return;
      const layout = garageLayoutOf(circuit, 11, 2);
      const lanes = workingLaneOf(circuit);
      layout.forEach((place, i) => {
        const pose = garagePoseOf(circuit, { boxSlot: Math.floor(i / 2) / 10, garageBay: i % 2, teamCount: 11, garageBays: 2 }, 0);
        if (pose.kind === "inside") {
          inside += 1;
          const o = measured.openings.find((op) => place.s - G.carWidthM / 2 >= op.fromS - 0.5 - 1e-6 && place.s + G.carWidthM / 2 <= op.toS + 0.5 + 1e-6);
          if (!o) bad.push(`${item.id} car ${i}: not within an opening (s ${place.s.toFixed(1)})`);
          else if (pose.offset - G.carLengthM / 2 < measured.facadeM || pose.offset + G.carLengthM / 2 > measured.facadeM + o.depthM) bad.push(`${item.id} car ${i}: deeper than its garage`);
        } else if (pose.kind === "apron") {
          apron += 1;
          if (pose.offset + G.carWidthM / 2 > measured.facadeM - G.apronGapM + 1e-6) bad.push(`${item.id} car ${i}: into the facade`);
          if (pose.offset - G.carWidthM / 2 < lanes.work + G.carWidthM / 2) bad.push(`${item.id} car ${i}: on the working lane (${pose.offset.toFixed(2)} m)`);
        }
        // Along the lane the view draws there (its heading at the slot), on the garage side.
        const lane = pitViewPoseAt(circuit, place.s);
        expect(Number.isFinite(lane.x)).toBe(true);
      });
    });
    expect(bad).toEqual([]);
    expect(inside + apron).toBeGreaterThan(0);
    expect(Object.keys(PIT_GARAGES.circuits).length).toBeGreaterThan(0);
  });
});
