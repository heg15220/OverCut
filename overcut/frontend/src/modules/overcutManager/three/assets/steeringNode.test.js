/**
 * RF-3D-05, RF-3D-04, RF-SIM-01, RNF-07: the steering wheel of every GLB car is its own node, so the view can turn
 * it with the engine's steering angle (the engine owns the motion, SRS §4; the view only reads the pose).
 *   - data/car-steering.json `node` passes its schema (engine/packs/schema/car-steering.schema.json, version 2);
 *   - every car has a node block: split (name steering_wheel, pivot = centre, axis = normal) or a fallback whose
 *     reason says why (none: no wheel measured; lcd: only the model's screen; review: rejected by hand; pending:
 *     the split LODs are not up to date), and the runtime puts its own procedural rim there;
 *   - the split node is the wheel and only the wheel: about the size of the measured rim, thin along the column,
 *     centred on the pivot, with triangles in every LOD of the manifest (tools/assets/blender/split_steering.py).
 */

import Ajv from "ajv";
import schema from "../../engine/packs/schema/car-steering.schema.json";
import manifest from "../../data/manager-assets.json";
import { STEERING, steeringIdOf } from "./steering";

const rows = () => Object.entries(STEERING.cars);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe("RF-3D-05 · steering wheel as its own node: data/car-steering.json node", () => {
  it("passes the schema (RNF-07) with a node block on every car", () => {
    const validate = new Ajv({ allErrors: true, strict: true }).compile(schema);
    expect(validate(STEERING) ? [] : validate.errors).toEqual([]);
    expect(STEERING.version).toBe(2);
    rows().forEach(([id, row]) => expect([id, Boolean(row.node)]).toEqual([id, true]));
  });

  it("splits every car with a measured rim; the fallbacks are the cars without a wheel or with only a screen", () => {
    const fallbacks = rows().filter(([, row]) => row.node.status !== "split");
    fallbacks.forEach(([id, row]) => {
      if (row.status === "fallback") expect([id, row.node.reason.startsWith("none:")]).toEqual([id, true]);
      else if (row.method === "lcd") expect([id, row.node.reason.startsWith("lcd:")]).toEqual([id, true]);
      // Nothing left pending in the committed data: every measured rim has its split LODs.
      expect([id, row.node.reason.startsWith("pending:")]).toEqual([id, false]);
    });
    const unexplained = rows()
      .filter(([, row]) => row.status === "measured" && row.method !== "lcd" && row.node.status !== "split")
      .filter(([, row]) => !row.node.reason.startsWith("review:"))
      .map(([id]) => id);
    expect(unexplained).toEqual([]);
    expect(rows().filter(([, r]) => r.node.status === "split").length).toBeGreaterThanOrEqual(150);
  });

  it("puts the node on the measured wheel: its local Z on the column, Y up, origin on the rim's middle", () => {
    rows()
      .filter(([, row]) => row.node.status === "split")
      .forEach(([id, row]) => {
        const { node } = row;
        expect(node.name).toBe("steering_wheel");
        // A wheel picked by its materials in review (measuredApart: the 1994 Ferrari, whose measurement is its
        // dashboard LCD) has its own frame; every other node sits exactly on the measurement.
        if (node.measuredApart) return;
        node.axis.forEach((v, k) => expect([id, k, Math.abs(v - row.normal[k]) < 1e-6]).toEqual([id, k, true]));
        node.up.forEach((v, k) => expect([id, k, Math.abs(v - row.up[k]) < 1e-6]).toEqual([id, k, true]));
        // The origin: the measured centre moved sideways (along up × axis) to the rim's own middle, a few cm at most.
        const side = [
          node.up[1] * node.axis[2] - node.up[2] * node.axis[1],
          node.up[2] * node.axis[0] - node.up[0] * node.axis[2],
          node.up[0] * node.axis[1] - node.up[1] * node.axis[0],
        ];
        expect([id, Math.abs(node.pivotShiftM) <= 0.05]).toEqual([id, true]);
        node.pivot.forEach((v, k) =>
          expect([id, k, Math.abs(v - (row.centre[k] + side[k] * node.pivotShiftM)) < 2e-4]).toEqual([id, k, true]),
        );
      });
  });

  it("gives every split node a unit column axis towards the driver, square to the car, with up orthogonal", () => {
    rows()
      .filter(([, row]) => row.node.status === "split")
      .forEach(([id, { node }]) => {
        expect([id, Math.abs(Math.hypot(...node.axis) - 1) < 1e-3]).toEqual([id, true]);
        expect([id, node.axis[2] > 0.7 && Math.abs(node.axis[0]) < 1e-6]).toEqual([id, true]);
        expect([id, Math.abs(dot(node.axis, node.up)) < 1e-3]).toEqual([id, true]);
      });
    // The 1994 Ferrari: its leather rim by material (review), 19 cm nearer the driver than the LCD measured.
    const ferrari = STEERING.cars["1994-ferrari"];
    expect(ferrari.method).toBe("lcd");
    expect(ferrari.node).toMatchObject({ status: "split", measuredApart: true });
    expect(ferrari.node.pivot[2] - ferrari.centre[2]).toBeGreaterThan(0.1);
  });

  it("moves the wheel and only the wheel: the node is about the rim's size, thin along the column, centred", () => {
    rows()
      .filter(([, row]) => row.node.status === "split")
      .forEach(([id, row]) => {
        const { side, up, normal } = row.node.extentM;
        const [width, height] = row.node.rimM;
        const w = side[1] - side[0];
        const h = up[1] - up[0];
        // Nothing of the dashboard or the cockpit edge: within the rim's outline plus the cut's margin, or (a rim
        // around a named plate, taken as rim-like: 2005 Williams) within the largest wheel the pipeline accepts,
        // 0.39 x 0.34 m (find_steering.py RIM_WIDTH / RIM_HEIGHT).
        expect([id, w <= Math.max(width + 0.08, 0.39) && h <= Math.max(height + 0.08, 0.34)]).toEqual([id, true]);
        // The rim itself is in it (not a fragment).
        expect([id, w >= 0.6 * width]).toEqual([id, true]);
        // Thin along the column: no steering column or dashboard behind it.
        expect([id, normal[1] - normal[0] <= 0.2]).toEqual([id, true]);
        // Centred on the pivot sideways (the turn does not swing it about).
        expect([id, Math.abs((side[0] + side[1]) / 2) <= 0.03]).toEqual([id, true]);
      });
  });

  it("has the node in every LOD the manifest ships (one triangle count per LOD, decreasing)", () => {
    manifest.cars.forEach((car) => {
      const row = STEERING.cars[steeringIdOf(car)];
      if (!row || row.node.status !== "split") return;
      const id = steeringIdOf(car);
      expect([id, row.node.triangles.length]).toEqual([id, car.lods.length]);
      row.node.triangles.forEach((t, k) => {
        expect([id, t > 0 && t < car.lods[k].triangles]).toEqual([id, true]);
        if (k) expect([id, t <= row.node.triangles[k - 1]]).toEqual([id, true]);
      });
    });
  });
});
