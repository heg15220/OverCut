/**
 * INCIDENTS INC-5 §5 (RF-3D-04, RF-SIM-09, RF-DEV-08, RNF-02, RNF-05): three/fx/debris.js - fragments of an impact,
 * debris lying on the track until race control clears it, the lost part falling; all on the race clock.
 */

import * as THREE from "three";
import LOOK from "../../data/balance/view-look.json";
import { createDebrisSystem, eventTimeOf, fragmentsOf, pieceAt, shareOf } from "./debris";

const circuit = { length: 5000 };
const poseAt = (share) => ({ x: share * 5000, y: 0, heading: 0 });
const PHYS = { restitution: 0.3, friction: 0.55, gravity: 9.81, slideDecel: 7, maxBounces: 4 };

describe("restos (INC-5)", () => {
  it("una pieza vuela, rebota, desliza y se para en el suelo (forma cerrada de su edad)", () => {
    const p = { ...PHYS, vx: 6, vy: 4, vz: 1, y0: 0.4 };
    const early = pieceAt(p, 0.2, {});
    expect(early.y).toBeGreaterThan(0);
    expect(early.resting).toBe(false);
    const late = pieceAt(p, 10, {});
    expect(late.resting).toBe(true);
    expect(late.y).toBe(0);
    // Never below the ground, monotone forward.
    let prev = 0;
    for (let t = 0; t < 4; t += 0.05) {
      const at = pieceAt(p, t, {});
      expect(at.y).toBeGreaterThanOrEqual(-1e-9);
      expect(at.x).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = at.x;
    }
    expect(pieceAt(p, 10, {}).x).toBeCloseTo(pieceAt(p, 20, {}).x, 9);
  });

  it("fragmentos por gravedad del golpe y por calidad; tiempo y posición de un evento", () => {
    expect(fragmentsOf(1)).toBe(LOOK.fx.debris.burst.piecesMax);
    expect(fragmentsOf(0)).toBe(LOOK.fx.debris.burst.piecesMin);
    expect(fragmentsOf(1, 0.5)).toBeLessThan(fragmentsOf(1));
    expect(eventTimeOf({ t: 3, at: 4 })).toBe(3);
    expect(eventTimeOf({ at: 4 })).toBe(4);
    expect(shareOf(0.5, 5000)).toBe(0.5);
    expect(shareOf(2500, 5000)).toBe(0.5);
  });

  it("impacto: ráfaga una vez en vivo (chispas y polvo), restos que se quedan; leído de nuevo tras un salto atrás (RNF-05)", () => {
    const system = createDebrisSystem({ quality: "medium" });
    const hits = [];
    const events = [{ type: "impact", carId: "a", kind: "wall", speedKmh: 180, s: 0.2, lat: 6, nx: 0, nz: 1, severity: 0.8, t: 10 }];
    const ctx = { circuit, poseAt, events, onImpact: (event) => hits.push(event) };
    system.update({ ...ctx, tau: 9.9 });
    expect(system.stats.pieces).toBe(0);
    system.update({ ...ctx, tau: 10.05 });
    expect(hits).toHaveLength(1);
    expect(system.stats.pieces).toBeGreaterThan(5);
    system.update({ ...ctx, tau: 20 });
    expect(hits).toHaveLength(1);
    const count = system.stats.pieces;
    // A seek back before the impact and forward again: the same pieces, no second shower.
    system.update({ ...ctx, tau: 5 });
    expect(system.stats.pieces).toBe(0);
    system.update({ ...ctx, tau: 20 });
    expect(system.stats.pieces).toBe(count);
    // Gone after the linger.
    system.update({ ...ctx, tau: 10 + LOOK.fx.debris.burst.lingerSec + 1 });
    expect(system.stats.pieces).toBe(0);
  });

  it("restos persistentes de un evento debris hasta su until; la pieza perdida cae y se queda", () => {
    const system = createDebrisSystem({ quality: "high" });
    const wing = new THREE.Group();
    wing.add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.5)));
    wing.position.set(1000, 0.2, 0);
    const events = [
      { type: "debris", id: "d1", s: 0.3, lat: 1, pieces: 12, until: 60, t: 30 },
      { type: "partLost", carId: "a", part: "frontWing", s: 0.2, lat: 0, vx: 40, vz: 0, t: 30 },
    ];
    const ctx = { circuit, poseAt, events, partOf: () => wing };
    system.update({ ...ctx, tau: 31 });
    expect(system.stats.pieces).toBeGreaterThanOrEqual(12);
    expect(system.stats.parts).toBe(1);
    // The list grows in front of them (new engine events): the same sources stay where they are.
    let copies = 0;
    const grown = { ...ctx, events: [{ type: "contact", t: 31 }, ...events], partOf: () => (copies += 1, wing) };
    system.update({ ...grown, tau: 40 });
    expect(copies).toBe(0);
    system.update({ ...ctx, tau: 50 });
    expect(wing.position.y).toBeGreaterThanOrEqual(0);
    expect(wing.position.x).toBeGreaterThan(1000);
    system.update({ ...ctx, tau: 61 });
    expect(system.stats.pieces).toBe(0);
    expect(system.stats.parts).toBe(1);
  });
});
