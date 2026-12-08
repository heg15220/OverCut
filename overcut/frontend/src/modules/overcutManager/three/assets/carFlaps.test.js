/**
 * HUD-PIT HP-3 §4.6 test 2 (RF-3D-01, RF-3D-05, RF-3D-06, RF-SIM-08, SRS §6.2; RNF-03, RNF-07; criterio 7.2): the moving
 * flaps the asset pipeline split out of every GLB car of a season with moving flaps (tools/assets/blender/
 * split_flaps.py, build_assets.py flaps):
 *   - data/car-flaps.json passes car-flaps.schema.json;
 *   - every car 2011-2026 of the manifest is split or fallback with a reason, and none before 2011 has a row;
 *   - a split rear flap has a measured chord inside the pipeline's thresholds, turns less than 25° fully open, hinges
 *     behind the rear axle and above the wheels; 2026 (active aero) also has both front flaps, 2011-2025 none;
 *   - a no-derivatives licence (ND, allowRecolor=false) is never split nor moved (synthetic case); every split is
 *     `modified`, and the showroom says so next to author and licence;
 *   - the acceptance of §4.6: at least 80 % of the cars split, LODs within 8 MB.
 */

import fs from "fs";
import CAR_TYRES from "../../data/car-tyres.json";
import path from "path";
import Ajv from "ajv";
import schema from "../../engine/packs/schema/car-flaps.schema.json";
import manifest from "../../data/manager-assets.json";
import { AERO_FLAPS, aeroFlapsFor, rearFlapAngle } from "../aeroFlaps";
import { CAR_FLAPS, carFlapsIdOf, carFlapsOf, flapNodesFrom, modifiedOf, noDerivatives } from "./carFlaps";

const rows = () => Object.entries(CAR_FLAPS.cars);
const moving = manifest.cars.filter((car) => aeroFlapsFor(car.season));
const DEG25 = (25 * Math.PI) / 180;

describe("HP-3 · data/car-flaps.json (RNF-07)", () => {
  it("passes its schema, with the pipeline's thresholds and a summary that adds up", () => {
    // strictRequired off: the if/then branches require properties declared beside them, not inside them.
    const validate = new Ajv({ allErrors: true, strict: true, strictRequired: false }).compile(schema);
    expect(validate(CAR_FLAPS) ? [] : validate.errors).toEqual([]);
    const { split, fallback, pending, cars } = CAR_FLAPS.summary;
    expect(split + fallback + pending).toBe(cars);
    expect(cars).toBe(rows().length);
    expect(CAR_FLAPS.thresholds.status).toBe("pending");
  });

  it("has a row, split or fallback with its reason, for every car of a season with moving flaps, and none before 2011 (criterio 7.2)", () => {
    moving.forEach((car) => {
      const row = CAR_FLAPS.cars[carFlapsIdOf(car)];
      expect([carFlapsIdOf(car), Boolean(row)]).toEqual([carFlapsIdOf(car), true]);
      expect(["split", "fallback"]).toContain(row.status);
      if (row.status === "fallback") expect([carFlapsIdOf(car), typeof row.reason]).toEqual([carFlapsIdOf(car), "string"]);
    });
    rows().forEach(([id]) => expect([id, Number(id.slice(0, 4)) >= 2011]).toEqual([id, true]));
    expect(manifest.cars.filter((car) => car.season < 2011).every((car) => carFlapsOf(car) === null && flapNodesFrom(CAR_FLAPS.cars[carFlapsIdOf(car)], car.season) === null)).toBe(true);
  });

  it("split rear flaps: chord in the thresholds, under 25° fully open, hinged behind the rear axle and above the wheels", () => {
    const { minChordM, maxChordM, rearMinHeightM } = CAR_FLAPS.thresholds;
    const split = rows().filter(([, row]) => row.status === "split");
    expect(split.length).toBeGreaterThan(0);
    split.forEach(([id, row]) => {
      const season = Number(id.slice(0, 4));
      const car = manifest.cars.find((entry) => carFlapsIdOf(entry) === id);
      const { chordM, hingeM, node, axis, sign } = row.rear;
      expect([id, node, axis, sign]).toEqual([id, "aero_flap_rear", "x", 1]);
      expect([id, chordM >= minChordM && chordM <= maxChordM]).toEqual([id, true]);
      expect([id, rearFlapAngle(aeroFlapsFor(season), chordM) < DEG25]).toEqual([id, true]);
      // Behind the rear axle (origin) and above the rear wheels' tops and the volume's floor.
      const wheelTop = Math.max(...Object.values(car.metrics.wheelRadiusM || { a: 0.35 })) * 2;
      expect([id, hingeM[2] > 0, hingeM[1] > Math.max(wheelTop, rearMinHeightM)]).toEqual([id, true, true]);
      expect([id, row.modified]).toEqual([id, true]);
      expect([id, row.triangles.length, row.triangles.every((n) => n > 0)]).toEqual([id, 3, true]);
    });
  });

  it("front flaps only with active aero: both sides in 2026, none in 2011-2025", () => {
    rows()
      .filter(([, row]) => row.status === "split")
      .forEach(([id, row]) => {
        const season = Number(id.slice(0, 4));
        const era = aeroFlapsFor(season);
        const nodes = flapNodesFrom(row, season);
        if (era.front) {
          expect([id, row.front.map((f) => f.node).sort()]).toEqual([id, ["aero_flap_front_l", "aero_flap_front_r"]]);
          expect([id, nodes.front.length]).toEqual([id, 2]);
          // Ahead of the front axle (the wheelbase in front of the rear one).
          const car = manifest.cars.find((entry) => carFlapsIdOf(entry) === id);
          row.front.forEach((f) => expect([id, f.hingeM[2] < -car.metrics.wheelbaseM]).toEqual([id, true]));
        } else {
          expect([id, nodes.front]).toEqual([id, []]);
        }
      });
  });

  it("never splits nor moves a no-derivatives GLB (licence ND or allowRecolor=false): synthetic case and the manifest", () => {
    const data = { cars: { "2012-x": { status: "split", modified: true, rear: { node: "aero_flap_rear", axis: "x", sign: 1, chordM: 0.2, hingeM: [0, 0.95, 0.4] }, front: [] } } };
    const base = { season: 2012, teamRef: "x", license: "CC-BY-4.0", allowRecolor: true };
    expect(carFlapsOf(base, data)).not.toBeNull();
    expect(carFlapsOf({ ...base, license: "CC-BY-ND-4.0" }, data)).toBeNull();
    expect(carFlapsOf({ ...base, allowRecolor: false }, data)).toBeNull();
    expect(noDerivatives({ license: "CC-BY-NC-ND-4.0" })).toBe(true);
    expect(noDerivatives({ license: "CC-BY-SA-4.0" })).toBe(false);
    moving.filter(noDerivatives).forEach((car) => {
      const row = CAR_FLAPS.cars[carFlapsIdOf(car)];
      expect([carFlapsIdOf(car), row.status, row.reason]).toEqual([carFlapsIdOf(car), "fallback", "licence-ND"]);
    });
  });

  it("marks every split car modified (RF-3D-06) and the showroom shows it next to author and licence", () => {
    rows().forEach(([id, row]) => {
      const car = manifest.cars.find((entry) => carFlapsIdOf(entry) === id) || { season: Number(id.slice(0, 4)), teamRef: id.slice(5) };
      // A GLB is also modified by the tyre split (data/car-tyres.json, stage `tyres`, 08/12/2026).
      const tyres = CAR_TYRES.cars[id];
      expect([id, modifiedOf(car)]).toEqual([id, row.status === "split" || Boolean(tyres && tyres.status === "split")]);
    });
    expect(modifiedOf({ season: 1988, teamRef: "mclaren" })).toBe(false);
    expect(modifiedOf({ season: 1988, teamRef: "mclaren", modified: true })).toBe(true);
    const source = fs.readFileSync(path.join(__dirname, "..", "Showroom.js"), "utf8");
    expect(source).toMatch(/modifiedOf\(asset\)/);
    expect(source).toMatch(/t\("modificado/);
  });

  it("meets the acceptance of §4.6: at least 80 % of the DRS and 2026 cars split; every published LOD within 8 MB (RNF-03)", () => {
    const split = moving.filter((car) => CAR_FLAPS.cars[carFlapsIdOf(car)]?.status === "split");
    expect(split.length / moving.length).toBeGreaterThanOrEqual(0.8);
    rows().forEach(([id, row]) => (row.lodBytes || []).forEach((bytes) => expect([id, bytes <= 8 * 1024 * 1024]).toEqual([id, true])));
    expect(AERO_FLAPS.maxRearAngleRad).toBeLessThan(DEG25);
  });
});
