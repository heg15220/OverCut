/**
 * INCIDENTS INC-5 §5 (RF-DEV-08, RF-3D-05, RF-3D-06, SRS 3.3): data/car-frontwing.json, written by
 * tools/assets/build_assets.py frontwing - every GLB car split (node front_wing, modified) or fallback with its reason;
 * never split on a no-derivatives licence; the schema holds.
 */

import Ajv from "ajv";
import data from "../../data/car-frontwing.json";
import schema from "../../engine/packs/schema/car-frontwing.schema.json";
import manifest from "../../data/manager-assets.json";
import { noDerivatives } from "./carFlaps";

describe("alerón delantero separado (INC-5)", () => {
  it("cumple su esquema", () => {
    const validate = new Ajv({ allErrors: true }).compile(schema);
    expect(validate(data)).toBe(true);
  });

  it("cada coche split lleva el nodo y modified; cada fallback su motivo", () => {
    Object.entries(data.cars).forEach(([id, row]) => {
      if (row.status === "split") {
        expect(row.modified).toBe(true);
        expect(row.nodes.wing).toBe("front_wing");
        expect(row.reason).toBeNull();
      } else {
        expect(row.modified).toBe(false);
        expect(typeof row.reason).toBe("string");
      }
      expect(id).toMatch(/^\d{4}-/);
    });
    expect(data.summary.cars).toBe(Object.keys(data.cars).length);
  });

  it("ningún coche con licencia ND (o sin recolorear) está separado (SRS 3.3)", () => {
    manifest.cars.filter((car) => noDerivatives(car)).forEach((car) => {
      const row = data.cars[`${car.season}-${car.teamRef}`];
      if (row) expect(row.status).not.toBe("split");
    });
  });
});
