/**
 * INCIDENTS INC-5 §5 (RF-3D-04, RF-SIM-09, RNF-02, RNF-05, RNF-07): three/fx/smoke.js - billboard smoke, steam, flame
 * and dust from the engine's §3.1 state, deterministic on the race clock, in fixed pools per quality.
 */

import Ajv from "ajv";
import LOOK from "../../data/balance/view-look.json";
import schema from "../../engine/packs/schema/view-look.schema.json";
import { createSmokeSystem, emitterPoints, emittersOf, MOTION, puffAt, puffsAtTick, PUFF_KINDS, puffTexture, smokeLightOf, SMOKE_KIND, SURFACE, windOf } from "./smoke";

const GEOM = { front: 1.7, rear: -1.7, frontHalf: 0.8, rearHalf: 0.78 };
const car = (over = {}) => ({ key: "c1", x: 0, y: 0, z: 0, yaw: 0, speedMps: 20, vx: 20, vz: 0, geom: GEOM, emitters: [], ...over });

describe("humo de incidentes (INC-5)", () => {
  it("view-look.json fx.smoke / debris / damage / marshals / retired cumplen su esquema (RNF-07)", () => {
    const validate = new Ajv({ allErrors: true }).compile(schema);
    expect(validate(LOOK)).toBe(true);
    PUFF_KINDS.forEach((kind) => expect(LOOK.fx.smoke.kinds[kind]).toBeDefined());
  });

  it("emisores del contrato §3.1: neumático, vapor, aceite, fuego (llama + humo negro), polvo, frenos", () => {
    expect(emittersOf({ smoke: { kind: SMOKE_KIND.TYRE, rate: 80 }, motion: MOTION.SLIDE })).toEqual([{ kind: "tyre", rate: 80, at: "rear" }]);
    expect(emittersOf({ smoke: { kind: SMOKE_KIND.STEAM, rate: 50 } })).toEqual([{ kind: "steam", rate: 50, at: "engine" }]);
    expect(emittersOf({ smoke: { kind: SMOKE_KIND.OIL, rate: null } })[0]).toEqual({ kind: "oil", rate: LOOK.fx.smoke.wheels.defaultRate, at: "engine" });
    expect(emittersOf({ smoke: { kind: SMOKE_KIND.FIRE, rate: 100 } }).map((e) => e.kind)).toEqual(["flame", "fireSmoke"]);
    expect(emittersOf({ smoke: { kind: SMOKE_KIND.BRAKES, rate: 30 } })[0].at).toBe("wheels");
    // The engine's lock-up without smoke: the front tyres.
    expect(emittersOf({ incident: "lockup" })).toEqual([{ kind: "tyre", rate: LOOK.fx.smoke.wheels.lockupRate, at: "front" }]);
    // A spin on the asphalt without smoke from the engine: the rear tyres.
    expect(emittersOf({ motion: MOTION.SLIDE, surface: SURFACE.TRACK })[0].at).toBe("rear");
    // Grass raises dust, gravel dust and pebbles, only when moving.
    expect(emittersOf({ motion: MOTION.OFF, surface: SURFACE.GRASS }, 20).map((e) => e.kind)).toEqual(["dust"]);
    expect(emittersOf({ motion: MOTION.OFF, surface: SURFACE.GRAVEL }, 20).map((e) => e.kind)).toEqual(["dust", "pebble"]);
    expect(emittersOf({ motion: MOTION.STOPPED, surface: SURFACE.GRAVEL }, 0)).toEqual([]);
    // Nothing invented on a clean car.
    expect(emittersOf({ motion: MOTION.NORMAL, surface: SURFACE.TRACK }, 80)).toEqual([]);
    expect(emittersOf(null)).toEqual([]);
  });

  it("puntos de emisión en el coche: ruedas por eje, capó y escape detrás del eje trasero", () => {
    expect(emitterPoints("rear", GEOM)).toHaveLength(2);
    expect(emitterPoints("wheels", GEOM)).toHaveLength(4);
    const [cover] = emitterPoints("engine", GEOM);
    expect(cover[1]).toBeGreaterThan(0.5);
    const [exhaust] = emitterPoints("exhaust", GEOM);
    expect(exhaust[0]).toBeLessThan(GEOM.rear);
  });

  it("una bocanada crece, se desvanece y deriva con el viento; las piedras caen", () => {
    const p = { vx: 2, vy: 0.5, vz: 0, size0: 0.6, size1: 3, life: 2, alpha: 0.5, fadeIn: 0.1, rise: 0.3, gravity: 0 };
    const a = puffAt(p, 0.2, { x: 0, z: 2 }, 1.6, {});
    const b = puffAt(p, 1.8, { x: 0, z: 2 }, 1.6, {});
    expect(b.size).toBeGreaterThan(a.size);
    expect(b.alpha).toBeLessThan(a.alpha);
    expect(b.dz).toBeGreaterThan(a.dz);
    const pebble = puffAt({ ...p, gravity: 9.81, rise: 0 }, 0.6, { x: 0, z: 0 }, 0.3, {});
    expect(pebble.dy).toBeLessThan(0);
  });

  it("emisión sembrada por tick: mismo resultado a cualquier ritmo de fotogramas (RNF-05)", () => {
    expect(puffsAtTick(7, 3, 100, 100, 1, 0.04)).toBe(puffsAtTick(7, 3, 100, 100, 1, 0.04));
    const run = (fps) => {
      const system = createSmokeSystem({ quality: "high" });
      const emitters = [{ kind: "tyre", rate: 100, at: "rear" }];
      for (let t = 0; t <= 1.5 + 1e-9; t += 1 / fps) system.update({ tau: t, seed: 1, cars: [car({ emitters })] });
      system.update({ tau: 1.5, seed: 1, cars: [car({ emitters })] });
      return system.stats.puffs;
    };
    expect(run(30)).toBe(run(60));
    expect(run(60)).toBeGreaterThan(0);
  });

  it("pool fijo por calidad (RNF-02) y un salto atrás empieza de cero", () => {
    const low = createSmokeSystem({ quality: "low" });
    const high = createSmokeSystem({ quality: "high" });
    expect(low.capacity).toBe(LOOK.fx.smoke.maxPuffs.low);
    expect(high.capacity).toBe(LOOK.fx.smoke.maxPuffs.high);
    const emitters = [{ kind: "dust", rate: 100, at: "wheels" }, { kind: "flame", rate: 100, at: "exhaust" }, { kind: "fireSmoke", rate: 100, at: "engine" }];
    for (let t = 0; t < 6; t += 1 / 30) low.update({ tau: t, seed: 2, cars: [car({ emitters }), car({ key: "c2", emitters })] });
    expect(low.active.puffs).toBeLessThanOrEqual(low.capacity);
    expect(low.active.flames).toBeGreaterThan(0);
    low.update({ tau: 0.5, seed: 2, cars: [] });
    expect(low.active.puffs).toBe(0);
  });

  it("ráfaga de un impacto, luz de la escena con mínimo de noche, viento sembrado o del clima, textura sembrada", () => {
    const system = createSmokeSystem({ quality: "medium" });
    system.update({ tau: 3, seed: 1, cars: [] });
    system.burst({ tau: 3, seed: 1, key: "imp", x: 0, y: 0, z: 0, kind: "dust", count: 10 });
    system.update({ tau: 3.1, seed: 1, cars: [] });
    expect(system.active.puffs).toBeGreaterThan(0);
    const night = smokeLightOf({ hemi: { color: { r: 1, g: 1, b: 1 }, intensity: 0.01 } });
    expect(night.r).toBeCloseTo(LOOK.fx.smoke.light.min, 5);
    const day = smokeLightOf({ hemi: { color: { r: 1, g: 1, b: 1 }, intensity: 1.1 }, key: { color: { r: 1, g: 1, b: 1 }, intensity: 2.6 } });
    expect(day.r).toBeGreaterThan(night.r);
    expect(windOf(null, 5)).toEqual(windOf(null, 5));
    const w = windOf({ windMps: 4, windFromDeg: 0 }, 5);
    expect(Math.hypot(w.x, w.z)).toBeCloseTo(4, 6);
    const tex = puffTexture();
    expect(tex.image.width).toBe(LOOK.fx.smoke.texture.size * 2);
    expect(Array.from(tex.image.data.slice(0, 64))).toEqual(Array.from(puffTexture().image.data.slice(0, 64)));
  });
});
