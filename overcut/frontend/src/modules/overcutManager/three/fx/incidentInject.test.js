/**
 * INCIDENTS INC-5 (development QA hook): the synthetic §3 poses and events of three/fx/incidentInject.js follow the
 * contract (motion, yaw, surface, smoke, damage) and are functions of the race clock (RNF-05).
 */

import { clearInjected, injectIncident, scriptEvents, scriptStateAt } from "./incidentInject";

describe("inyección de incidentes en desarrollo (INC-5)", () => {
  afterEach(clearInjected);

  it("trompo: gira ~200 °/s, humo de neumático, se para fuera de la pista y vuelve", () => {
    const script = injectIncident({ kind: "spin", at: 0 });
    const s1 = scriptStateAt(script, 0.9, { edge: 6, v0: 40 });
    expect(s1.motion).toBe(1);
    expect(Math.abs(s1.yaw)).toBeGreaterThan(2.2);
    expect(s1.smoke).toEqual({ kind: 1, rate: 100 });
    const stop = scriptStateAt(script, 40 / 9 + 0.5, { edge: 6, v0: 40 });
    expect(stop.motion).toBe(3);
    expect(Math.abs(stop.lateral)).toBeGreaterThan(6);
    expect(stop.surface).toBe(4);
    expect(scriptStateAt(script, 12, { edge: 6, v0: 40 }).done).toBe(true);
    expect(scriptStateAt(script, 1.3, { edge: 6, v0: 40 })).toEqual(scriptStateAt(script, 1.3, { edge: 6, v0: 40 }));
  });

  it("choque: impacto, alerón perdido, restos y comisarios con doble amarilla; queda CRASHED con daños", () => {
    const script = injectIncident({ kind: "crash", at: 5 });
    script.carId = "a";
    script.base = { progress: 2.25, lateral: 0, v: 50 };
    const later = scriptStateAt(script, 4, { edge: 6, v0: 50 });
    expect(later.motion).toBe(4);
    expect(later.damage.frontWing).toBe(3);
    const types = scriptEvents(script, 5000).map((e) => e.type);
    expect(types).toEqual(expect.arrayContaining(["impact", "partLost", "debris", "marshals"]));
    scriptEvents(script, 5000).forEach((event) => expect(event.t).toBeGreaterThanOrEqual(5));
  });

  it("avería: humo del tipo pedido, cojea (LIMP) y aparca (PARKED)", () => {
    const script = injectIncident({ kind: "engine", smoke: "fire", at: 0 });
    expect(scriptStateAt(script, 2).smoke.kind).toBe(4);
    expect(scriptStateAt(script, 2).motion).toBe(5);
    expect(scriptStateAt(script, 10).motion).toBe(6);
  });
});
