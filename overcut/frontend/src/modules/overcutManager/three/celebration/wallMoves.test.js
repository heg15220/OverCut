/** The people on the pit wall at the flag (RF-3D-04, RNF-05, RNF-07; data/balance/celebration.json wall). */
import { CELEBRATION } from "../../engine/celebration";
import { lookTo, poleAt, punch, wallMove, wallPlan } from "./wallMoves";
import { pitWallOf } from "./pitWallTeam";

const { wall: CFG } = CELEBRATION;
const KINDS = ["wait", "hang", "reach", "punch", "up", "clap", "film", "photo", "flag"];

describe("la gente del muro en la bandera a cuadros", () => {
  it("cada gesto es continuo, con las manos en alto o por encima de la valla y sin atravesarla", () => {
    KINDS.forEach((kind) => {
      [0.1, 0.6, 0.9].forEach((seed) => {
        let last = null;
        for (let t = 0; t < 6; t += 1 / 60) {
          const move = wallMove(kind, t, { seed, beat: 1 });
          expect(move.bend).toBeGreaterThanOrEqual(0);
          expect(move.bend).toBeLessThanOrEqual(1.001);
          move.hands.forEach(({ at }, k) => {
            // Below the rail only on the track's side of it.
            if (at[1] < CFG.railY - 0.02) expect(at[2]).toBeLessThan(-CFG.railAheadM - 0.1);
            if (last) expect(Math.hypot(...at.map((v, a) => v - last[k].at[a]))).toBeLessThan(0.2);
          });
          last = move.hands;
        }
      });
    });
  });

  it("esperan mirando, se vuelcan sobre la valla al paso de su coche y después saltan", () => {
    const plan = (ahead, order = 0) => wallPlan({ role: "team", ahead, order, seed: 0.3 });
    expect(plan(Infinity)).toBe("wait");
    expect(CFG.acts).toContain(plan(40));
    expect(CFG.after).toContain(plan(-CFG.partyM - 1));
    expect(wallPlan({ role: "flag", ahead: 0 })).toBe("flag");
    // A side-to-side look never turns anybody's neck round.
    [-179, -90, 0, 90, 179].forEach((deg) => {
      const { body, head } = lookTo(Math.sin((deg * Math.PI) / 180), -Math.cos((deg * Math.PI) / 180));
      expect(Math.abs(body)).toBeLessThanOrEqual(CFG.turnDeg);
      expect(Math.abs(head)).toBeLessThanOrEqual(CFG.headTurnDeg);
    });
  });

  it("el puño sube más deprisa de lo que baja y la bandera barre a los dos lados", () => {
    expect(punch(0)).toBeCloseTo(0);
    expect(punch(0.3)).toBe(1);
    expect(punch(0.11)).toBeGreaterThan(punch(1 - 0.11));
    const xs = Array.from({ length: 60 }, (_, k) => poleAt(k / 30).dir.x);
    expect(Math.max(...xs)).toBeGreaterThan(0.6);
    expect(Math.min(...xs)).toBeLessThan(-0.6);
  });

  it("nadie sin un muro de verdad delante", () => {
    expect(pitWallOf(() => 0)).toBeNull();
    expect(pitWallOf((d) => (d > 3 && d < 3.4 ? 1.1 : 0)).topM).toBe(1.1);
    // A building is not a wall.
    expect(pitWallOf((d) => (d > 3 ? 8 : 0))).toBeNull();
  });
});
