/**
 * INCIDENTS INC-5 §5 (RF-3D-04, RF-SIM-10, RNF-02, RNF-05): three/marshals/marshals.js - posts from the engine's
 * `marshals` events, behind the road's edge, waving on the race clock, pushing a stopped car, the extinguisher on fire.
 */

import LOOK from "../../data/balance/view-look.json";
import { behindBarrierM, bluePostsAt, createMarshals, dutyEndOf, postLayout, postsAt, waveAngle } from "./marshals";

const M = LOOK.fx.marshals;
const circuit = { length: 5000 };
const poseAt = () => ({ x: 0, y: 0, heading: 0 });

describe("comisarios (INC-5)", () => {
  it("puestos de servicio: el último evento de cada puesto manda; flag none o el fin de la amarilla los retira", () => {
    const events = [
      { type: "yellow", corner: 4, t: 10, until: 40 },
      { type: "yellow", corner: 7, t: 11, until: 60 },
      { type: "marshals", post: 4, s: 0.3, side: 1, flag: "yellow", t: 10 },
      { type: "marshals", post: 4, s: 0.3, side: 1, flag: "double", carId: "a", t: 12 },
      { type: "marshals", post: 7, s: 0.6, side: -1, flag: "yellow", t: 11 },
      { type: "marshals", post: 7, s: 0.6, side: -1, flag: "none", t: 20 },
      { type: "impact", t: 10 },
    ];
    expect(postsAt(events, 9).size).toBe(0);
    const at15 = postsAt(events, 15);
    expect(at15.size).toBe(2);
    expect(at15.get("4").flag).toBe("double");
    expect(postsAt(events, 21).size).toBe(1);
    expect(postsAt(events, 39.9).size).toBe(1);
    expect(postsAt(events, 40).size).toBe(0);
  });

  it("detrás del borde de la pista en su lado; empujan desde el lado de la pista; extintor con fuego", () => {
    const place = { x: 0, y: 0, heading: 0 };
    const right = postLayout({ side: 1 }, place, 6, null);
    expect(right.filter((s) => s.role === "flag")).toHaveLength(M.perPost);
    right.forEach((s) => expect(s.z).toBeCloseTo(6 + M.postBehindEdgeM, 6));
    const left = postLayout({ side: -1 }, place, -5, null);
    left.forEach((s) => expect(s.z).toBeCloseTo(-5 - M.postBehindEdgeM, 6));
    const car = { x: 10, z: 7, yaw: 0, fire: true };
    const busy = postLayout({ side: 1 }, place, 6, car);
    const pushers = busy.filter((s) => s.role === "push");
    expect(pushers).toHaveLength(M.pushers);
    pushers.forEach((s) => expect(s.z).toBeLessThan(car.z));
    expect(busy.filter((s) => s.role === "extinguisher")).toHaveLength(1);
    expect(postLayout({ side: 1 }, place, 6, { ...car, fire: false }).some((s) => s.role === "extinguisher")).toBe(false);
  });

  it("la bandera se agita con el reloj de carrera (RNF-05) y el número de figuras tiene tope por calidad (RNF-02)", () => {
    expect(waveAngle(3.2, 1)).toBe(waveAngle(3.2, 1));
    expect(Math.abs(waveAngle(0.2))).toBeLessThanOrEqual((M.waveDeg * Math.PI) / 180 + 1e-12);
    const rig = createMarshals({ quality: "low", manifest: {} });
    const events = Array.from({ length: 6 }, (_, k) => ({ type: "marshals", post: k, s: k / 10, side: 1, flag: "yellow", t: 1 }));
    rig.update({ tau: 2, events, circuit, poseAt, windows: [{ from: 0, to: 50 }] });
    expect(rig.stats.posts).toBe(6);
    expect(rig.stats.figures).toBe(M.maxFigures.low);
    rig.update({ tau: 2, events: [], circuit, poseAt });
    expect(rig.stats.figures).toBe(0);
  });
});

describe("RF-SIM-10: nobody on the circuit under green", () => {
  const post = { type: "marshals", post: 4, s: 0.3, side: 1, flag: "yellow", carId: "a", t: 10 };
  const place = { x: 0, y: 0, heading: 0 };

  it("a retired car keeps nobody out: green once the yellow and the neutralisation are over", () => {
    expect(postsAt([post], 11).size).toBe(0);
    expect(postsAt([post], 11, [{ from: 9, to: 50 }]).size).toBe(1);
    expect(postsAt([post], 50, [{ from: 9, to: 50 }]).size).toBe(0);
    // Another corner's yellow does not keep this post; a second one at its corner does, until the later end.
    expect(dutyEndOf(4, [{ type: "yellow", corner: 5, t: 10, until: 90 }], 11)).toBeNull();
    expect(dutyEndOf(4, [{ type: "yellow", corner: 4, t: 10, until: 40 }, { type: "yellow", corner: 4, t: 20, until: 55 }], 30)).toBe(55);
  });

  it("the red flag clears the yellows; the safety car called in or the VSC ending sends them off before the green", () => {
    const yellow = { type: "yellow", corner: 4, t: 10, until: 200 };
    expect(dutyEndOf(4, [yellow, { type: "red", t: 20 }], 21)).toBeNull();
    const open = [{ from: 9, to: Infinity }];
    expect(dutyEndOf(4, [], 100, open)).toBe(Infinity);
    const called = [{ type: "sc-phase", phase: "IN_THIS_LAP", t: 100 }];
    expect(dutyEndOf(4, called, 101, open)).toBe(100 + M.leaveSec);
    expect(postsAt([post, ...called], 100 + M.leaveSec, open).size).toBe(0);
    expect(dutyEndOf(4, [{ type: "vsc-ending", t: 100, greenAt: 112 }], 101, open)).toBe(112);
  });

  it("they walk off behind the barrier and nobody pushes the car any more", () => {
    const events = [post, { type: "yellow", corner: 4, t: 10, until: 40 }];
    expect(postsAt(events, 20).get("4").leave).toBe(0);
    const { leave } = postsAt(events, 40 - M.leaveSec / 2).get("4");
    expect(leave).toBeCloseTo(0.5, 6);
    const half = postLayout({ side: 1, flag: "yellow", leave }, place, 6, { x: 10, z: 7, yaw: 0 }, M, 12);
    expect(half.every((slot) => slot.role === "flag")).toBe(true);
    half.forEach((slot) => expect(slot.z).toBeCloseTo(6 + (M.postBehindEdgeM + 12) / 2, 6));
  });

  it("blue flags from behind the barrier the mesh has; on open ground, well off the road; against a stand, none", () => {
    const wall = (d) => (d >= 8 && d <= 8.5 ? 1.1 : 0.02 * d);
    const safe = behindBarrierM(wall);
    expect(safe).toBeGreaterThan(8.5);
    postLayout({ side: -1, flag: "blue" }, place, -6, null, M, safe).forEach((slot) => expect(slot.z).toBeCloseTo(-6 - safe, 6));
    // A bank rises slowly and is not a barrier.
    expect(behindBarrierM((d) => 0.1 * d)).toBe(M.barrier.openGroundM);
    expect(behindBarrierM((d) => (d > 9 ? 8 : 0))).toBeNull();
  });
});

describe("the blue flag's posts (RF-SIM-10)", () => {
  it("shows it at the first fixed place ahead of each lapped car, round the line, one post per place", () => {
    const cfg = { bluePostEveryM: 250 };
    expect(bluePostsAt([], 5000, cfg)).toEqual([]);
    expect(bluePostsAt([3.01, 0.02], 5000, cfg)).toMatchObject([{ s: 0.05, flag: "blue" }]);
    expect(bluePostsAt([0.97], 5000, cfg)).toMatchObject([{ s: 0 }]);
  });
});
