/**
 * INCIDENTS INC-5 §5 (§3 contract, RF-3D-04, RNF-05): the incident fields of the worker trail read by raceClock -
 * motion, yaw by the shortest arc, surface, smoke, packed damage, limp - and the retired car that rolls to the side
 * instead of jumping 10 m.
 */

import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../data/reference";
import { createContext, createCareer, currentRace } from "../engine/career";
import { circuitFor } from "../engine/venue";
import LOOK from "../data/balance/view-look.json";
import { carAt, hasIncidentContract, incidentAt, liveCarAt, MOTION, packDamage, retiredRollOf, unpackDamage } from "./raceClock";
import { drawnYawTarget, engineYawOf } from "../three/drawnYaw";
import { onRacingLine } from "../three/racingLine";
import { commentary, t } from "./texts";

const context = createContext(fallbackBootstrap, reference);
const circuit = circuitFor(currentRace(createCareer(context, { year: 2024, teamId: "ferrari", seed: "inc5" })), 2024);

const shot = (clock, extra = {}) => ({ clock, p: [10.2 + clock * 0.01], l: [0], pit: [0], duel: [null], v: [60], ...extra });

describe("contrato motor → vista en raceClock (INC-5)", () => {
  test("RF-SIM-09 distingue un toque con pérdida de tiempo de un alerón dañado", () => {
    const say = (outcome) => commentary({ type: "contact", carId: "a", otherId: "b", outcome }, { a: "Kobayashi", b: "Rosberg" });
    expect(say("loss")).toContain(t("pierde tiempo", "loses time"));
    expect(say("loss")).not.toContain(t("daña", "damage"));
    expect(say("wing")).toContain(t("alerón delantero", "front wing"));
  });

  test("RF-3D-04 el alerón se rompe y repara en la muestra correspondiente", () => {
    const clean = { mo: [0] };
    const broken = { mo: [1], dm: [packDamage({ frontWing: 3 })] };
    expect(incidentAt(clean, broken, 0.99, 0).damage).toBeNull();
    expect(incidentAt(clean, broken, 1, 0).damage.frontWing).toBe(3);
    expect(incidentAt(broken, clean, 0.99, 0).damage.frontWing).toBe(3);
    expect(incidentAt(broken, clean, 1, 0).damage).toBeNull();
  });

  test("daño empaquetado: ida y vuelta, objeto tal cual, nada = null", () => {
    const damage = { frontWing: 3, rearWing: 1, floor: 2, susp: [0, 2, 1, 0], puncture: [false, true, false, true] };
    expect(unpackDamage(packDamage(damage))).toEqual(damage);
    expect(unpackDamage(damage)).toBe(damage);
    expect(unpackDamage(0)).toBeNull();
    expect(unpackDamage(undefined)).toBeNull();
    expect(packDamage(damage)).toBeLessThan(2 ** 18);
  });

  test("yaw por el giro más corto entre instantáneas; motion, superficie, humo (tasa en skr) y limp", () => {
    const a = { mo: [1], yw: [300], sf: [4], sk: [1], skr: [90], dm: [packDamage({ frontWing: 2 })], lp: [60] };
    const b = { mo: [1], yw: [-300], sf: [4], sk: [1], skr: [90], dm: [0], lp: [60] };
    // 3.00 rad → -3.00 rad: the short way is across ±π (0.28 rad), not back through 0 (6 rad).
    const mid = incidentAt(a, b, 0.5, 0);
    expect(Math.abs(Math.cos(mid.yaw) - Math.cos(Math.PI))).toBeLessThan(0.01);
    expect(mid.motion).toBe(MOTION.SLIDE);
    expect(mid.surface).toBe(4);
    expect(mid.smoke).toEqual({ kind: 1, rate: 90 });
    expect(mid.damage.frontWing).toBe(2);
    expect(mid.limp).toBeCloseTo(0.6, 9);
    // Older trails: nothing.
    expect(incidentAt({}, {}, 0.5, 0)).toEqual({});
    expect(hasIncidentContract({}, {}, 0)).toBe(false);
    expect(hasIncidentContract({ mo: [0] }, {}, 0)).toBe(true);
  });

  test("liveCarAt pasa los campos y el rumbo de la carretera; la vista gira con el yaw del motor sin el tope de 6°", () => {
    const mirror = { snapshots: [shot(10, { mo: [1], yw: [200] }), shot(10.25, { mo: [1], yw: [250] })], indexOf: { a: 0 } };
    const car = { id: "a", grid: 1, history: [{ start: 0, end: 100 }] };
    const pose = liveCarAt(mirror, car, 10.125, circuit, 90);
    expect(pose.motion).toBe(MOTION.SLIDE);
    expect(pose.yaw).toBeCloseTo(2.25, 6);
    expect(Number.isFinite(pose.roadHeading)).toBe(true);
    expect(engineYawOf(pose)).toBe(true);
    const drawn = onRacingLine(circuit, pose);
    const target = drawnYawTarget(drawn, drawn.roadHeading);
    expect(target - pose.roadHeading).toBeCloseTo(2.25, 6);
    // NORMAL keeps the cap.
    expect(engineYawOf({ ...pose, motion: 0 })).toBe(false);
    expect(engineYawOf({ ...pose, motion: 5, yaw: 0 })).toBe(false);
  });

  test("fuera de pista el coche llega más allá del borde (la trazada sin recorte)", () => {
    const off = { x: 0, y: 0, heading: 0, progress: 0.3, lateral: 25, motion: MOTION.CRASHED };
    const onRoad = { ...off, motion: MOTION.NORMAL };
    const a = onRacingLine(circuit, off);
    const b = onRacingLine(circuit, onRoad);
    expect(Math.abs(a.lineOffset + 25)).toBeGreaterThan(Math.abs(b.lineOffset + 25));
  });

  test("retirado sin contrato: rueda hasta el lado en rollSec (sin salto) y se oculta después", () => {
    const R = LOOK.fx.retired;
    const start = retiredRollOf(0, 0);
    expect(start.lateral).toBe(0);
    expect(start.alongM).toBe(0);
    const half = retiredRollOf(R.rollSec / 2, 0);
    expect(half.lateral).toBeGreaterThan(0);
    expect(half.lateral).toBeLessThan(R.parkM);
    expect(retiredRollOf(R.rollSec * 2, -1).lateral).toBe(-R.parkM);
    expect(retiredRollOf(R.hideAfterSec + 1, 0).gone).toBe(true);
    // Live: the first frame after the retirement is where the car was.
    const mirror = { snapshots: [shot(50), shot(50.25)], indexOf: { a: 0 } };
    const car = { id: "a", grid: 1, history: [{ start: 0, end: 50, retired: true }] };
    const at = liveCarAt(mirror, car, 50.25, circuit, 90);
    const later = liveCarAt(mirror, car, 50.25 + R.rollSec, circuit, 90);
    expect(at.parked).toBe(true);
    const moved = Math.hypot(later.x - at.x, later.y - at.y);
    expect(moved).toBeGreaterThan(R.parkM * 0.8);
    // Quick replay: the same roll.
    const quick = { id: "q", grid: 3, history: [{ start: 0, end: 80, retired: true, share: 0.4 }] };
    const q0 = carAt(quick, 80.01, circuit, 90);
    const q1 = carAt(quick, 80 + R.rollSec, circuit, 90);
    expect(q0.parked).toBe(true);
    expect(Math.hypot(q1.x - q0.x, q1.y - q0.y)).toBeGreaterThan(R.parkM * 0.8);
    expect(Math.hypot(q1.x - q0.x, q1.y - q0.y)).toBeLessThan(R.rollM + R.parkM + 1);
  });

  test("retirado con contrato: lo coloca el motor (sin rodar de la vista)", () => {
    const mirror = { snapshots: [shot(50, { mo: [6], yw: [140], l: [11] }), shot(50.25, { mo: [6], yw: [140], l: [11] })], indexOf: { a: 0 } };
    const car = { id: "a", grid: 1, history: [{ start: 0, end: 50, retired: true }] };
    const pose = liveCarAt(mirror, car, 52, circuit, 90);
    expect(pose.motion).toBe(MOTION.PARKED);
    expect(pose.retired).toBe(true);
    expect(pose.lateral).toBe(11);
    expect(pose.parked).toBeUndefined();
  });
});
