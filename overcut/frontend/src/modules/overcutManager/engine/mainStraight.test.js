/** RF-SIM-07/10, RF-3D-03/04, SRS §7.2. Distances measured in installed GLB space. */
import { circuitFor } from "./venue";
import { positionAt, gridSlotOf, lineStation } from "./trackData";

test("the road and its edges use physical station lengths across the lap seam", () => {
  const track = { distShare: [0, 0.1, 0.6, 0.9, 1] };
  expect(lineStation(track, 0.35, 4)).toBeCloseTo(1.5);
  expect(lineStation(track, -0.05, 4)).toBeCloseTo(3.5);
  expect(lineStation(track, 1.1, 4)).toBeCloseTo(1);
  expect(lineStation(track, 1, 4)).toBe(0);
});

test("Istanbul 2013 puts both columns and the full racing line on the main deck", () => {
  const c = circuitFor({ layoutId: "istanbul-1", circuit: "istanbul" }, 2013);
  // Transverse distance to the straight's centre seam, Object_169.
  // The pit lane is about 16 metres to the left on this GLB.
  const cross = p => (p.y + 0.23 * p.x - 352.38) / Math.hypot(1, 0.23);
  for (let i=0; i<22; i++) {
    const { P, lat } = gridSlotOf(c,i);
    expect(Math.abs(cross(positionAt(c,P,lat)))).toBeLessThan(6.5);
  }
  for (let m=-340; m<90; m+=2) {
    expect(Math.abs(cross(positionAt(c,m/c.length)))).toBeLessThan(7.1);
  }
  const apex = positionAt(c,135/c.length);
  expect(Math.hypot(apex.x-86,apex.y-319)).toBeLessThan(6);
});
