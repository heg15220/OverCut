/**
 * INCIDENTS INC-5 §5 (RF-3D-04, RF-SIM-10, RNF-02, RNF-05): three/marshals/marshals.js - posts from the engine's
 * `marshals` events, behind the road's edge, waving on the race clock, pushing a stopped car, the extinguisher on fire.
 */

import LOOK from "../../data/balance/view-look.json";
import { createMarshals, postLayout, postsAt, bluePostsAt, waveAngle } from "./marshals";

const M = LOOK.fx.marshals;
const circuit = { length: 5000 };
const poseAt = () => ({ x: 0, y: 0, heading: 0 });

describe("comisarios (INC-5)", () => {
  it("puestos de servicio: el último evento de cada puesto manda; flag none o lingerSec los retira", () => {
    const events = [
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
    expect(postsAt(events, 12 + M.lingerSec + 1).size).toBe(0);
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
    rig.update({ tau: 2, events, circuit, poseAt });
    expect(rig.stats.posts).toBe(6);
    expect(rig.stats.figures).toBe(M.maxFigures.low);
    rig.update({ tau: 2, events: [], circuit, poseAt });
    expect(rig.stats.figures).toBe(0);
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
