/**
 * PISTA-FLUIDA PF-4 (a) (petición del usuario del 11/12/2026: los coches van a «saltitos» en recta y en curva; RF-SIM-01,
 * RF-3D-04, RNF-02, RNF-05): the live view's drawn motion at 60 fps (three/drawnFlow.js, the chain of Race3D) is smooth -
 * few frames with a jerk beyond a real car's (stutters) on straights, in corners and in fights, and the jerk's p95 on the
 * straights well under the stutter threshold. Before PF-4 (fc02eaab), Bahrain 2024 (2 races, 60 s at 60 fps): stutters
 * per 1000 frames 77,6 straight / 83,2 corner / 119,8 fight and jerk p95 on the straights 1718 m/s³ (docs/manager/
 * validation/pista-fluida/pf4-carrera.md).
 */

import { flowSummary, watchDrawnFlow } from "./drawnFlow";

jest.setTimeout(240000);

describe("PF-4 (a): smooth drawn motion at 60 fps (Bahrain 2024)", () => {
  const runs = [];
  beforeAll(() => {
    runs.push(watchDrawnFlow({ year: 2024, seed: "flow-1", from: 150, seconds: 30 }));
  });
  const of = (key) => flowSummary(runs.map((run) => run.contexts[key]));

  it("has few stutters on the straights and a jerk p95 below a real car's hardest", () => {
    const straight = of("straight");
    expect(straight.frames).toBeGreaterThan(5000);
    expect(straight.stuttersPer1000).toBeLessThan(20);
    expect(straight.jerkP95).toBeLessThan(1000);
  });

  it("has few stutters in the corners and in the fights", () => {
    expect(of("corner").stuttersPer1000).toBeLessThan(30);
    expect(of("fight").stuttersPer1000).toBeLessThan(80);
  });

  it("never moves a car sideways in one frame by the racing line's decimetre steps or a kerb's room (yaw jumps)", () => {
    expect(of("straight").yawJumpsPer1000).toBeLessThan(1);
    expect(of("corner").yawJumpsPer1000).toBeLessThan(1);
  });
});
