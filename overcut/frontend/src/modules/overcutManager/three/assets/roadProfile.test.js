/**
 * RF-3D-03 / RF-3D-05 (docs/manager/validation/circuits/grid-height.md): every calibrated circuit carries the cross
 * profile of its road measured on its GLB (tools/assets/road_profile.mjs), valid against its schema and indexed
 * like the engine's circuit, so the view stands the cars on the camber and crown where they are drawn.
 */

import Ajv from "ajv";
import schema from "../../engine/packs/schema/road-profile.schema.json";
import calibrated from "../../data/splines.json";
import { roadProfileIds, roadProfileLoader } from "../../data/circuits/roadProfiles";
import { circuitFor } from "../../engine/venue";
import { roadSurfaceSampler } from "./roadHeight";

const validate = new Ajv({ allErrors: true }).compile(schema);
const splines = calibrated.splines;
// eslint-disable-next-line global-require, import/no-dynamic-require
const profileOf = (id) => require(`../../data/circuits/${id}/road-profile.json`);

describe("road profiles of the calibrated circuits", () => {
  it("cover every spline of the engine", () => {
    expect([...roadProfileIds].sort()).toEqual(Object.keys(splines).sort());
    expect(typeof roadProfileLoader("monaco-6")).toBe("function");
    expect(roadProfileLoader("no-such-circuit")).toBeNull();
  });

  it.each(Object.keys(splines))("%s: valid, one row per engine point, and readable by the view", (id) => {
    const profile = profileOf(id);
    expect(validate(profile)).toBe(true);
    expect(profile.splineId).toBe(id);
    const circuit = circuitFor({ name: "Grand Prix", layoutId: splines[id].layoutId }, splines[id].validFrom);
    expect(circuit.splineId).toBe(id);
    expect(profile.points).toBe(circuit.points.length);
    expect(profile.baseCm).toHaveLength(profile.points);
    expect(profile.deltaCm).toHaveLength(profile.points * profile.acrossM.length);
    const at = roadSurfaceSampler(profile, circuit);
    expect(at).not.toBeNull();
    // On the centreline it is the measured base; the road is never more than a few metres off it across.
    expect(at(0, 0)).toBeCloseTo(profile.baseCm[0] / 100, 6);
    expect(profile.coverage).toBeGreaterThan(0.85);
  });
});
