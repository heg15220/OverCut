/**
 * VUELTA-ESTILO (12/12/2026; RF-WKD-03, RF-SIM-01, RF-SIM-09, RF-SIM-15, RNF-05, RNF-07): the laps of a session as the
 * app draws them, after a Playwright check of the prep, flying and in-laps in Bahrain 2024 (user request: "the three
 * ways of doing the flying lap must change how the driver drives, but in all of them the pace is the maximum or close
 * to it; on the limit he takes more risks").
 *
 *   - the three pace styles drive differently on the era's trace (lapShape.js drivenSpeedsOf): on the limit brakes later
 *     and carries more speed to the apex, safe brakes earlier, a lower apex and a gentler throttle; what that costs by
 *     itself stays near the style's own time (sessions.json pace.styles), so all three are at or near the maximum;
 *   - a timed lap's mistake is lost at one corner (a lock-up or a run wide), not spread over the whole lap;
 *   - a slow lap eases towards its cruise (laps.shape.cruiseKnee) instead of holding one exact speed on every straight;
 *   - a timed car held up in traffic regains its speed at a car's own acceleration (impeded.accelMps2), not in 1 s.
 */

import { fallbackBootstrap } from "../../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../../data/reference";
import balance from "../../data/balance/sessions.json";
import { createCareer, createContext, runPractice, sessionOptions } from "../career";
import { loadSeasonPack } from "../packs/seasonPacks";
import { sessionCarAt } from "../../components/sessionClock";
import telemetry from "../sim/__fixtures__/openf1-powertrain.json";
import { carFor, topSpeedOf } from "../sim/physics";
import { advanceTo, command, createSession, sessionPlaceAt } from ".";
import { mistakeCornerOf, steadyShapeOf, styleNaturalDeltaOf, styledSpeedsOf, timedShapeOf, traceLapOf } from "./lapShape";

const YEARS = [2008, 2013, 2024];
let context = null;
beforeAll(async () => {
  const loaded = await Promise.all(YEARS.map((year) => loadSeasonPack(year)));
  context = createContext(fallbackBootstrap, reference, Object.fromEntries(loaded.map(({ pack }) => [pack.year, pack])));
});

const sessionAt = (year, circuitId, seed = "estilo") => {
  const career = createCareer(context, { year, teamId: "ferrari", seed });
  career.round = career.world.races.findIndex((race) => race.circuitId === circuitId || race.circuit === circuitId || race.packCircuitId === circuitId);
  runPractice(career, {});
  const options = { ...sessionOptions(career, "qualifying"), wetness: 0 };
  return { state: createSession(options), options };
};

/** Seconds over a loop of speeds (one per trace sample) on the circuit's distances. */
const secondsOf = (circuit, u) => {
  let t = 0;
  for (let i = 1; i < circuit.dist.length; i += 1) t += (circuit.dist[i] - circuit.dist[i - 1]) / ((u[(i - 1) % u.length] + u[i % u.length]) / 2);
  return t;
};

/** Speeds (m/s) of a time -> distance table on a lap of `time` seconds, per trace sample. */
const speedsOfShape = (circuit, shape, time) => {
  const n = circuit.dist.length;
  const out = new Float64Array(n - 1);
  for (let i = 0; i < n - 1; i += 1) {
    const dt = (shape.timeShare[i + 1] - shape.timeShare[i]) * time;
    out[i] = dt > 0 ? (circuit.dist[i + 1] - circuit.dist[i]) / dt : 0;
  }
  return out;
};

/** Where braking for the corner at sample `apex` starts (going back, the first sample not faster than the one before). */
const brakeStartOf = (u, apex) => {
  let i = apex;
  while (i > 0 && u[i - 1] > u[i] + 1e-6) i -= 1;
  return i;
};
/** The trace's heaviest braking: the corner with the largest drop of speed from where braking for it starts. */
const hardestCornerOf = (v) => {
  let best = 0;
  let drop = -1;
  for (let i = 1; i + 1 < v.length; i += 1) {
    if (!(v[i] <= v[i - 1] && v[i] < v[i + 1])) continue;
    const d = v[brakeStartOf(v, i)] - v[i];
    if (d > drop) {
      drop = d;
      best = i;
    }
  }
  return best;
};

describe("Qualifying attacks (RF-WKD-02/05, RF-SIM-01/02/15, RNF-05/07, SRS §7.2)", () => {
  const solo = (id) => {
    const { state } = sessionAt(2024, id, "test");
    const car = state.cars.find((other) => !other.isUser);
    state.cars.forEach((other) => { if (other !== car) other.aiPlans = []; });
    advanceTo(state, 580);
    const lap = car.history.find((r) => r.kind === "push" && r.flying);
    const pose = (t) => sessionCarAt(state, car, lap.start + t, state.circuit);
    return { state, lap, pose };
  };

  it.each(["bahrain", "hungaroring", "monza"])("%s: sequential gears and shift count against the OpenF1 pole lap", (id) => {
    const { lap, pose } = solo(id);
    const { samples } = [...telemetry.sessions, ...telemetry.corners.sessions].find((s) => s.circuit === id).lap;
    const changes = samples.slice(1).reduce((sum, p, i) => sum + Math.abs(p[3] - samples[i][3]), 0);
    const seek = pose(lap.flying / 2);
    let previous = pose(0);
    let shifts = 0;
    let maxStep = 0;
    for (let frame = 1; frame < lap.flying * 60; frame += 1) {
      const p = pose(frame / 60);
      const step = Math.abs(p.gear - previous.gear);
      shifts += step;
      maxStep = Math.max(maxStep, step);
      previous = p;
    }
    expect(maxStep).toBe(1);
    expect(Math.abs(shifts - changes)).toBeLessThan(changes * 0.2);
    expect(pose(lap.flying / 2).gear).toBe(seek.gear);
  });

  it.each(["bahrain", "hungaroring"])("%s: first corner speed and gear against OpenF1", (id) => {
    const { pose } = solo(id);
    const { samples } = [...telemetry.sessions, ...telemetry.corners.sessions].find((s) => s.circuit === id).lap;
    const apex = samples.filter(([t]) => t < 10).reduce((a, b) => a[1] < b[1] ? a : b);
    let first = pose(0);
    for (let frame = 1; frame < 60 * 10; frame += 1) {
      const p = pose(frame / 60);
      if (p.v < first.v) first = p;
    }
    expect(Math.abs(first.v * 3.6 - apex[1])).toBeLessThan(apex[1] * 0.1);
    expect(first.gear).toBe(apex[3]);
  });

  it("keeps both Monza chicane apexes and the acceleration between them on a flying lap", () => {
    const { state, pose } = solo("monza");
    const [a, b] = state.circuit.corners;
    const approach = [];
    for (let frame = 0; frame < 60 * 15; frame += 1) {
      const { progress, v } = pose(frame / 60);
      const d = progress % 1;
      if (d >= a.from && d <= b.to) approach.push({ d, kmh: v * 3.6 });
    }
    const minimum = (corner) => Math.min(...approach.filter(({ d }) => d >= corner.from && d <= corner.to).map((p) => p.kmh));
    const first = minimum(a);
    const second = minimum(b);
    const link = Math.max(...approach.filter(({ d }) => d > a.apex && d < b.apex).map((p) => p.kmh));
    // OpenF1 2024, first chicane (11.499 s and 12.699 s). Lap timing starts at a different point.
    expect(Math.abs(first - 83)).toBeLessThan(8.3);
    expect(Math.abs(second - 73)).toBeLessThan(7.3);
    expect(link).toBeGreaterThan(first);
  });

  it.each(["las-vegas", "marina-bay"])("%s: the actual GPS lap respects terminal speed after pole scaling", (id) => {
    const { state, lap, pose } = solo(id);
    const car = carFor({ year: state.year, layoutRef: state.circuit.ref, stats: { power: 1, drag: 1 } });
    let top = 0;
    for (let t = 0; t < lap.flying; t += 0.05) top = Math.max(top, pose(t).v);
    expect(top).toBeGreaterThan(0);
    expect(top).toBeLessThanOrEqual(topSpeedOf(car));
    expect(traceLapOf(state.qualifyingTrace)).toBeCloseTo(traceLapOf(state.circuit), 5);
  });

  it("uses the same attack for the player's car and respects an explicit normal or safe plan", () => {
    const { options } = sessionAt(2024, "bahrain", "player-attack");
    const run = (style) => {
      const state = createSession(options);
      const me = state.cars.find((car) => car.isUser);
      state.cars.forEach((car) => { car.aiPlans = []; });
      command(state, "sendOut", me.id, { style, compound: "soft", fuel: 4, push: 1 });
      advanceTo(state, 360);
      return me.history.find((lap) => lap.kind === "push");
    };
    const safe = run("safe");
    const normal = run("normal");
    const push = run("push");
    expect(safe.drive.style).toBe("safe");
    expect(normal.drive).toBeUndefined();
    expect(push.drive.style).toBe("qualifyingPush");
    expect(push.flying).toBeLessThan(normal.flying);
    expect(normal.flying).toBeLessThan(safe.flying);
  });

  it.each([
    [2008, "monza"],
    [2013, "sepang"],
    [2024, "bahrain"],
    [2024, "silverstone"],
  ])("%i %s: an AI flying lap gains time on entry, at the apex and on exit without adding top speed", (year, id) => {
    const { state, options } = sessionAt(year, id, "test");
    const c = state.qualifyingTrace;
    const rivals = state.cars.filter((car) => !car.isUser);
    expect(rivals.every((car) => car.aiPlans.length && car.aiPlans.every(({ plan }) => plan.style === "push"))).toBe(true);
    // Same driver, set, fuel, departure and draws. Clear the track so a tow or a yellow cannot buy time.
    const run = (session, control) => {
      const car = session.cars.find((other) => other.id === rivals[0].id);
      session.cars.forEach((other) => {
        if (other !== car) other.aiPlans = [];
      });
      if (control) car.aiPlans[0].plan.style = "normal";
      advanceTo(session, 580);
      const lap = car.history.find((record) => record.kind === "push");
      expect(lap.flying).toBeGreaterThan(0);
      expect(lap.mistake || lap.aborted || lap.deleted).toBeFalsy();
      expect(lap.sectors.reduce((a, b) => a + b, 0)).toBeCloseTo(lap.flying, 6);
      const shape = lap.drive ? timedShapeOf(c, lap.drive.style, lap.drive) : c;
      return { v: speedsOfShape(c, shape, lap.flying), time: lap.flying, shape, prep: car.history[0] };
    };
    const attack = run(state, false);
    const normal = run(createSession(options), true);
    expect(attack.prep.shapeStyle).toBe(attack.shape.style);
    const gain = rivals[0].base * (1 - attack.shape.seconds / traceLapOf(c));
    expect(gain).toBeGreaterThan(0);
    expect(normal.time - attack.time).toBeCloseTo(gain, 5);
    const apex = hardestCornerOf(c.speed);
    const mid = Math.round((brakeStartOf(c.speed, apex) + apex) / 2);
    for (const i of [mid, apex, apex + 5]) expect(attack.v[i]).toBeGreaterThan(normal.v[i]);
    // Before fuel, wear and the driver's scatter, even the fastest straight respects the era's ceiling.
    const physical = speedsOfShape(c, attack.shape, attack.shape.seconds);
    expect(Math.max(...physical)).toBeLessThanOrEqual(Math.max(...c.speed) + 1e-6);
  });
});

describe("VUELTA-ESTILO: the three pace styles drive differently, all at or near the maximum (RF-WKD-03, RF-SIM-01)", () => {
  it.each([
    [2024, "bahrain"],
    [2013, "monaco"],
    [2008, "monza"],
  ])("%i %s: on the limit brakes later and carries more apex speed than normal, safe earlier and slower; the cost stays near each style's time", (year, circuitId) => {
    const { state } = sessionAt(year, circuitId);
    const c = state.circuit;
    const lap = traceLapOf(c);
    const normal = Float64Array.from(c.speed);
    const push = styledSpeedsOf(c, "push");
    const safe = styledSpeedsOf(c, "safe");
    expect(styledSpeedsOf(c, "normal")).toBeNull();
    // Scaled to the trace's lap time: the record's own time sets the pace.
    expect(secondsOf(c, push)).toBeCloseTo(lap, 6);
    expect(secondsOf(c, safe)).toBeCloseTo(lap, 6);
    const apex = hardestCornerOf(normal);
    // Halfway down the trace's braking for its slowest corner: on the limit still faster (it brakes later and harder),
    // safe already slower (it brakes earlier).
    const mid = Math.round((brakeStartOf(normal, apex) + apex) / 2);
    expect(push[mid]).toBeGreaterThan(normal[mid] * 1.003);
    expect(safe[mid]).toBeLessThan(normal[mid] * 0.997);
    // The apex on the road: each lap at its own time (the trace's lap plus the style's time, sessions.json).
    const onRoad = (u, style) => u[apex] * (lap / (lap + balance.pace.styles[style].time));
    expect(onRoad(push, "push")).toBeGreaterThan(onRoad(normal, "normal"));
    expect(onRoad(safe, "safe")).toBeLessThan(onRoad(normal, "normal"));
    // At or near the maximum: what each style costs by itself is within 0,1 s of its time (balance), and small.
    const S = balance.pace.styles;
    expect(Math.abs(styleNaturalDeltaOf(c, "push") - S.push.time)).toBeLessThan(0.1);
    expect(Math.abs(styleNaturalDeltaOf(c, "safe") - S.safe.time)).toBeLessThan(0.1);
    expect(styleNaturalDeltaOf(c, "safe") / lap).toBeLessThan(0.003);
    // The risk is in the mistakes: on the limit makes more than normal, normal more than safe.
    expect(S.push.mistake).toBeGreaterThan(S.normal.mistake);
    expect(S.normal.mistake).toBeGreaterThan(S.safe.mistake);
  });

  it("a mistake is lost at one corner: the rest of the lap keeps the clean pace (RF-SIM-09)", () => {
    const { state } = sessionAt(2024, "bahrain");
    const c = state.circuit;
    const clean = 90.5;
    const mistake = 1.2;
    const at = mistakeCornerOf(c, { where: 1, pick: 0.4 });
    expect(Number.isInteger(at)).toBe(true);
    // In sector 2 (circuit.sectors) and at a minimum of the trace.
    expect(c.distShare[at]).toBeGreaterThanOrEqual(c.sectors[1]);
    expect(c.distShare[at]).toBeLessThan(c.sectors[2]);
    const shape = timedShapeOf(c, "normal", { mistake, at, time: clean + mistake });
    expect(shape.depth).toBeGreaterThan(0.05);
    expect(shape.paceShare).toBeCloseTo(clean / (clean + mistake), 2);
    const u = speedsOfShape(c, shape, clean + mistake);
    const v = c.speed;
    // The trace's own speed over each sample (as speedsOfShape: distance over the time between two samples).
    const traceOver = (i) => (v[i] + v[(i + 1) % v.length]) / 2;
    // Far from the corner the car runs at the clean pace (trace × trace lap / clean lap) within 0,5 %.
    const scale = traceLapOf(c) / clean;
    const far = (i) => Math.abs(c.distShare[i] - c.distShare[at]) > 0.15 && Math.abs(c.distShare[i] - c.distShare[at]) < 0.85;
    let off = 0;
    for (let i = 0; i < v.length; i += 7) if (far(i)) off = Math.max(off, Math.abs(u[i] / (traceOver(i) * scale) - 1));
    expect(off).toBeLessThan(0.005);
    // At the corner it is clearly slower than the trace there.
    expect(u[at]).toBeLessThan(traceOver(at) * scale * (1 - shape.depth / 2));
  });

  it("the mistake's corner is the same with and without its yellow and draws nothing new (RNF-05)", () => {
    const { state } = sessionAt(2024, "bahrain");
    const c = state.circuit;
    expect(mistakeCornerOf(c, { where: 2, pick: 0.99 })).toBe(mistakeCornerOf(c, { where: 2, pick: 0.99 }));
    expect(mistakeCornerOf(c, { where: 0, pick: 0 })).not.toBe(mistakeCornerOf(c, { where: 2, pick: 0.99 }));
  });
});

describe("VUELTA-ESTILO: slow laps and traffic drawn as a car moves (RF-SIM-01, RF-WKD-02)", () => {
  it("an out-lap eases towards its cruise: the straights reach different speeds, none held flat for long", () => {
    const { state } = sessionAt(2024, "bahrain");
    const c = state.circuit;
    const ratio = 1.3;
    const shape = steadyShapeOf(c, ratio, false);
    const u = speedsOfShape(c, shape, traceLapOf(c) * ratio);
    // The local maxima of the speed (the end of each straight).
    const peaks = [];
    for (let i = 1; i + 1 < u.length; i += 1) if (u[i] >= u[i - 1] && u[i] > u[i + 1] && u[i] > 30) peaks.push(u[i]);
    expect(peaks.length).toBeGreaterThan(3);
    const spread = Math.max(...peaks) - Math.min(...peaks);
    // Before: every straight at the same cruise (178 km/h in Bahrain, spread 0).
    expect(spread).toBeGreaterThan(2);
    // No corner into the cruise: the car eases off the power before it (before: from full throttle to a constant speed
    // from one sample to the next on every straight).
    const accel = (i) => (u[i + 1] * u[i + 1] - u[i] * u[i]) / (2 * (c.dist[i + 1] - c.dist[i]));
    let kinks = 0;
    // (Near the cruise: a slow corner's own crest on the trace, far below it, is the trace's shape.)
    const { cruise } = shape;
    expect(cruise).toBeGreaterThan(0);
    for (let i = 0; i + 2 < u.length; i += 1) if (u[i] > 0.85 * cruise && accel(i) > 2 && Math.abs(accel(i + 1)) < 0.3) kinks += 1;
    expect(kinks).toBe(0);
  });

  it("2024 Bahrain qualifying: no car on the track gains speed faster than a car can (impeded.accelMps2 ramps)", () => {
    const { state, options } = sessionAt(2024, "bahrain", "estilo-traffic");
    options.entrants.forEach((entrant) => command(state, "sendOut", entrant.id, {}));
    const L = state.circuit.length;
    const step = 0.1;
    const last = new Map();
    const joined = new Map();
    let worst = 0;
    for (let t = 0; t <= 420; t += step) {
      advanceTo(state, t);
      options.entrants.forEach((entrant) => {
        const place = sessionPlaceAt(state, entrant.id, t);
        const m = place && place.where === "track" && !place.exitLine ? (place.laps + place.d) * L : null;
        // (The first second on the track after the pit exit is the lane's hand-over, PF-1: not this test's.)
        if (place && place.exitLine) joined.set(entrant.id, t);
        if (m !== null && t - (joined.get(entrant.id) ?? -Infinity) < 1) return;
        const prev = last.get(entrant.id) || [];
        const rows = m === null ? [] : [...prev, m].slice(-3);
        last.set(entrant.id, rows);
        if (rows.length === 3) {
          const a = (rows[2] - 2 * rows[1] + rows[0]) / (step * step);
          worst = Math.max(worst, a);
        }
      });
    }
    // The trace's own full throttle out of a slow corner is the most a car gains; before the fix a held car came back
    // up at 48 m/s² (Bahrain 2024 in the app).
    expect(worst).toBeLessThan(30);
  });
});
