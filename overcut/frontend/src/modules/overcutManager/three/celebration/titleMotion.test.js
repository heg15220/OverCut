/** SRS §7.2 · RF-WKD-07, RF-3D-02/05, RNF-05 */
import { contactAt, ease, PHOTO_SECONDS, SHOW_SECONDS, spinAt, SPIN_SECONDS } from "./titleMotion";

describe("victory lap", () => {
  it("clamps both ends, carries the rear contact patches along the same path and stays between the walls", () => {
    expect(SPIN_SECONDS + PHOTO_SECONDS).toBe(SHOW_SECONDS);
    expect(spinAt(-1)).toEqual(spinAt(0));
    expect(spinAt(SHOW_SECONDS)).toEqual(spinAt(SPIN_SECONDS));
    expect([ease(-1), ease(.5), ease(2)]).toEqual([0, .5, 1]);
    let prev = contactAt(0, -1.55, .82);
    for (let frame = 1; frame <= SPIN_SECONDS * 60; frame++) {
      const t = frame / 60;
      const left = contactAt(t, -1.55, .82);
      const right = contactAt(t, -1.55, -.82);
      expect(Math.hypot(left.x - right.x, left.z - right.z)).toBeCloseTo(1.64);
      expect(Math.abs(left.z)).toBeLessThan(6.6);
      expect(Math.hypot(left.x - prev.x, left.z - prev.z)).toBeLessThan(.21);
      prev = left;
    }
  });
  it("countersteers with the rear axle spinning faster and repeats the same shot without a simulation tick", () => {
    expect(spinAt(1).rearRoll).toBeGreaterThan(spinAt(1).frontRoll);
    expect(spinAt(1).steer).toBeGreaterThan(0);
    const sample = spinAt(2.7);
    spinAt(5);
    expect(spinAt(2.7)).toEqual(sample);
  });
});
