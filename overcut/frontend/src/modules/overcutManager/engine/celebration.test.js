/** The celebration of the first three past the flag (RF-3D-04, RF-WKD-07, RF-HIS-00, RNF-05, RNF-07). */
import Ajv from "ajv";
import schema from "./packs/schema/celebration.schema.json";
import { CELEBRATION, gestureAt, isSober, routineOf, soberRace } from "./celebration";

describe("la celebración en la meta", () => {
  it("celebration.json cumple su esquema", () => {
    const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
    validate(CELEBRATION);
    expect(validate.errors).toBeNull();
  });

  it("celebran los tres primeros, siempre igual el mismo coche, y nadie más", () => {
    [1, 2, 3].forEach((pos) => {
      expect(routineOf({ pos, carId: "a" })).toBe(routineOf({ pos, carId: "a" }));
      expect(CELEBRATION.routines[pos]).toContain(routineOf({ pos, carId: "a" }));
      const seen = new Set(Array.from({ length: 60 }, (_, k) => routineOf({ pos, carId: `car-${k}` }).id));
      expect(seen.size).toBe(CELEBRATION.routines[pos].length);
    });
    expect(routineOf({ pos: 4, carId: "a" })).toBeNull();
  });

  it("RF-HIS-00: nadie celebra si hubo una muerte real en esos días", () => {
    expect(routineOf({ pos: 1, carId: "a", sober: true })).toBeNull();
    expect(isSober("1994-05-01", [{ sensitive: true, date: "1994-04-30" }])).toBe(true);
    expect(soberRace({ date: "1994-05-01" }, 1994)).toBe(true);
    expect(soberRace({ date: "2024-09-01" }, 2024)).toBe(false);
  });

  it("los gestos van en orden y sin solaparse, y el ganador levanta el brazo antes de cruzar la línea", () => {
    Object.values(CELEBRATION.routines).flat().forEach((routine) => {
      routine.gestures.forEach(([id, from, to], k) => {
        expect(CELEBRATION.cockpit.gestures[id]).toBeDefined();
        expect(to).toBeGreaterThan(from);
        if (k) expect(from).toBeGreaterThanOrEqual(routine.gestures[k - 1][2]);
      });
    });
    CELEBRATION.routines[1].forEach((routine) => {
      expect(routine.hug).toBe(true);
      expect(routine.gestures[0][1]).toBeLessThan(0);
      expect(gestureAt(routine, 0)?.k).toBe(1);
    });
  });

  it("las manos salen del volante y vuelven sin saltos", () => {
    Object.values(CELEBRATION.routines).flat().forEach((routine) => {
      let k = 0;
      for (let sec = -2; sec < 120; sec += 0.05) {
        const next = gestureAt(routine, sec)?.k ?? 0;
        expect(Math.abs(next - k)).toBeLessThan(0.25);
        k = next;
      }
    });
    expect(gestureAt(null, 3)).toBeNull();
  });
});
