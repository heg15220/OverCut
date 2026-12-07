/**
 * wp/sim-traction (RF-SIM-01, RF-SIM-03, RF-SIM-05, RF-SIM-08, RF-SIM-11, SRS 4.2, SRS 6.2, RNF-05, RNF-07):
 * the tyre, the asphalt, the energy store and the DRS act where real F1 says they act.
 *
 *   TYR-1  a worn set loses grip: slower minimum speeds and less acceleration out of the slow corners
 *          (race-physics.json budget.tyre, trackTables tyreSens from the trace on less grip);
 *   TYR-2  ... and almost no top speed (the end of a long straight converges on the drag-limited speed);
 *   WX-2   a green or washed track wears more, a rubbered one less; an abrasive and hot asphalt more; a green,
 *          cold track grains a new set (race-tyres.json track) - so a new set gains more at the exits there;
 *   ERS    deploy is faster down the straight than harvest and empties the store; harvest fills it;
 *   DRS    only in its era (2011-2025) and only where its zones are (SRS 6.2: none in 2008 or 2026);
 *   ERS-4  2026's overtake mode deploys only where the car is on the power (sim.fullBin), with the era's time a lap.
 *
 * Every run is a lone car (the others removed) on the same seed, so traffic and duels cannot blur the numbers.
 */

import { fromQuickRace, stepOnce } from "./index";
import { packContext, weekend } from "./simTestKit";
import { carFor, traceOf, tyreGripCar } from "./physics";
import { grainingOf, trackWearOf } from "../race";
import physicsData from "../../data/balance/race-physics.json";
import tyreData from "../../data/balance/race-tyres.json";
import erasData from "../../data/balance/race-eras.json";

let context = null;
beforeAll(async () => {
  context = await packContext();
});

const KMH = 3.6;
const G = 9.81;

/**
 * A quick race of `year` at `circuit` (null: the season's first round) with only its pole sitter left, driven as
 * the player's car with no planned stop (no rival pit wall changing its modes, no stop on the measured laps),
 * `mut` applied before the step sim takes it.
 */
const loneRace = (year, circuit, mut = () => {}, seed = "traction") => {
  const w = weekend({ year, circuit, context, seed });
  const q = w.make();
  const car = q.cars.find((entry) => entry.position === 1) || q.cars[0];
  q.cars = [car];
  car.isUser = true;
  car.auto = null; // the test sets the modes (no automatic engineer, race.js engineerOn)
  car.plan = { ...car.plan, stops: [] };
  mut(q, car);
  return fromQuickRace(q, { race: w.race });
};

/** Run a step race until car 0 has done `untilLap` laps; rows `{ t, d (m from the line), v (km/h) }` per lap in `laps`. */
const traceLaps = (state, laps, untilLap = Math.max(...laps) + 1) => {
  const sim = state._sim;
  const L = sim.tables.length;
  const out = Object.fromEntries(laps.map((lap) => [lap, []]));
  while (!state.finished && sim.laps[0] < untilLap) {
    stepOnce(state);
    const lap = sim.laps[0] + 1;
    if (out[lap] && !state.safetyCar) out[lap].push({ t: sim.clock, d: (sim.P[0] - Math.floor(sim.P[0])) * L, v: sim.v[0] * KMH });
  }
  return out;
};

/** The slow corners of a lap trace: local minima under 200 km/h that the car brakes for (5 km/h in 0.75 s). */
const slowMinima = (rows) => {
  const out = [];
  for (let k = 3; k < rows.length - 7; k += 1) {
    const v = rows[k].v;
    if (v < 200 && v <= rows[k - 1].v && v <= rows[k + 1].v && v < rows[k - 3].v - 5) out.push(rows[k].d);
  }
  return out;
};

/** The traction-limited first part of a slow exit, in metres after the apex: from EXIT_FROM to EXIT_TO. */
const EXIT_FROM = 10;
const EXIT_TO = 70;

/** Speed (km/h) at distance `d` (m) of a lap trace, interpolated (the step's 0.25 s samples, by distance). */
const vAtD = (rows, d) => {
  for (let k = 1; k < rows.length; k += 1) {
    if (rows[k].d >= d && rows[k - 1].d <= d) return rows[k - 1].v + ((rows[k].v - rows[k - 1].v) * (d - rows[k - 1].d)) / Math.max(1e-9, rows[k].d - rows[k - 1].d);
  }
  return rows[rows.length - 1].v;
};

/**
 * At the corner whose minimum is near `d` (±40 m, `d` the apex of the reference run): the minimum speed and the
 * mean longitudinal acceleration (g) from EXIT_FROM to EXIT_TO metres after the apex, (v2² − v1²) / 2Δs - the
 * traction-limited part of a slow exit, where grip and not power decides (further on, power-limited, a car that
 * came out slower accelerates as hard or harder: P / (m·v)). By distance, so the 0.25 s sampling does not blur it.
 */
const exitOf = (rows, d) => {
  let k = -1;
  rows.forEach((row, j) => {
    if (Math.abs(row.d - d) < 40 && (k < 0 || row.v < rows[k].v)) k = j;
  });
  const v1 = vAtD(rows, d + EXIT_FROM) / KMH;
  const v2 = vAtD(rows, d + EXIT_TO) / KMH;
  return { vmin: rows[k].v, acc: (v2 * v2 - v1 * v1) / (2 * (EXIT_TO - EXIT_FROM)) / G };
};

/** TRACTION_PRINT=1 prints the measured numbers (as speeds.test.js PT3_PRINT). */
const report = (...args) => {
  // eslint-disable-next-line no-console
  if (process.env.TRACTION_PRINT) console.log("TRACTION", ...args);
};

const mean = (values) => values.reduce((sum, x) => sum + x, 0) / values.length;
const topOf = (rows) => Math.max(...rows.map((row) => row.v));

/** The exits of `rows` at the slow corners of `ref` (same circuit), averaged. */
const exitsAt = (ref, rows) => {
  const at = slowMinima(ref);
  const list = at.map((d) => exitOf(rows, d));
  return { n: at.length, vmin: mean(list.map((e) => e.vmin)), acc: mean(list.map((e) => e.acc)), list };
};

// ------------------------------------------------------------------ TYR-1 / TYR-2: the physical shape

describe("TYR-1/TYR-2 · a tyre with less grip on the physical trace (physics.tyreGripCar)", () => {
  // A 1.2 km straight between two 25 m hairpins (kappa 0.04), 2 m samples.
  const straight = 600;
  const kappa = new Float64Array(straight + 80);
  for (let i = 0; i < 40; i += 1) {
    kappa[i] = 0.04;
    kappa[straight + 40 + i] = 0.04;
  }
  const ds = new Float64Array(kappa.length).fill(2);

  it.each([2005, 2012, 2024])("%i: 4 %% less grip costs minimum speed and exit acceleration, and under 0.5 km/h of top speed", (year) => {
    const car = carFor({ year });
    const ref = traceOf(car, kappa, ds);
    const worn = traceOf(tyreGripCar(car, physicsData.budget.tyre.probeGrip), kappa, ds);
    // Minimum in the hairpin: v = sqrt(mu g / (kappa - mu q)), lower with less mu.
    expect(worn.min).toBeLessThan(ref.min);
    // 150 m after the hairpin the worn car is slower (traction-limited exit)...
    const at = 40 + 75;
    expect(worn.v[at]).toBeLessThan(ref.v[at] - 0.3 / KMH);
    // ...and at the end of the straight it has converged on the same drag-limited speed.
    expect(Math.abs(worn.top - ref.top) * KMH).toBeLessThan(0.5);
  });
});

describe("TYR-1 · tyreSens: where the tyre's time goes on a real circuit (trackTables)", () => {
  it.each([[2024, "bahrain"], [2012, "monza"], [2024, "hungaroring"]])("%i %s: mean 1, more in slow corners than on straights, next to nothing down a long straight", (year, circuit) => {
    const t = loneRace(year, circuit)._sim.tables;
    let sum = 0;
    const band = { slow: [], straight: [] };
    for (let j = 0; j < t.M; j += 1) {
      sum += t.tyreSens[j];
      const bin = Math.min(t.M - 1, Math.floor(((t.dOfTau[j] + t.dOfTau[j + 1]) / 2) * t.M));
      if (!t.corner[bin]) band.straight.push(t.tyreSens[j]);
      else if (t.vRef[j] * KMH < physicsData.bands.slowMaxKmh) band.slow.push(t.tyreSens[j]);
    }
    expect(sum / t.M).toBeCloseTo(1, 9);
    expect(mean(band.slow)).toBeGreaterThan(1);
    expect(mean(band.straight)).toBeLessThan(1);
    // Somewhere down the straights the car on less grip has caught the reference up: under a tenth of the mean
    // weight. (At the braking point it weighs again: less grip brakes earlier.)
    expect(Math.min(...band.straight)).toBeLessThan(0.1);
  });
});

describe("TYR-1/TYR-2 · step race, Bahrain 2024: a new set against a worn one (lone car, lap 2)", () => {
  let fresh;
  let worn;
  let wearAfter;
  const AGE = 12;
  beforeAll(() => {
    // The wear a set really takes in AGE laps of this race (a lone car from the start), before its cliff.
    const pre = loneRace(2024, "bahrain");
    traceLaps(pre, [], AGE + 1);
    wearAfter = pre.cars[0].tyreWear;
    const a = loneRace(2024, "bahrain");
    const b = loneRace(2024, "bahrain", (q, car) => {
      car.tyreWear = wearAfter;
      car.tyreAge = AGE;
    });
    fresh = { state: a, rows: traceLaps(a, [2])[2] };
    worn = { state: b, rows: traceLaps(b, [2])[2] };
  });

  it("the worn set's lap is slower by about its tyre time (the budget is the quick mode's: SRS 4.2)", () => {
    const lap = (s) => s.cars[0].history[1].end - s.cars[0].history[1].start;
    const lost = lap(worn.state) - lap(fresh.state);
    report("lap fresh/worn", lap(fresh.state).toFixed(3), lap(worn.state).toFixed(3), "wear", wearAfter);
    expect(lost).toBeGreaterThan(0.3);
    expect(lost).toBeLessThan(4);
  });

  it("slower minimum speeds and less acceleration out of the slow corners (TYR-1)", () => {
    const a = exitsAt(fresh.rows, fresh.rows);
    const b = exitsAt(fresh.rows, worn.rows);
    report("exits", a.n, "vmin", a.vmin.toFixed(2), b.vmin.toFixed(2), "acc g", a.acc.toFixed(4), b.acc.toFixed(4), "per exit", JSON.stringify(a.list.map((e, k) => [e.vmin.toFixed(1), b.list[k].vmin.toFixed(1), e.acc.toFixed(3), b.list[k].acc.toFixed(3)])));
    expect(a.n).toBeGreaterThanOrEqual(5);
    expect(b.vmin).toBeLessThan(a.vmin - 0.5);
    // Mean acceleration over the traction-limited first 60 m out of the apex: lower on the worn set, and at most exits.
    expect(b.acc).toBeLessThan(a.acc);
    expect(a.list.filter((e, k) => b.list[k].acc < e.acc).length / a.n).toBeGreaterThanOrEqual(0.7);
    // Most exits lose minimum speed.
    const lower = a.list.filter((e, k) => b.list[k].vmin < e.vmin).length;
    expect(lower / a.n).toBeGreaterThanOrEqual(0.75);
  });

  it("top speed moves by under 1.5 km/h (TYR-2: was -2.6 km/h after 20 laps, -7.2 after 30)", () => {
    report("top fresh/worn", topOf(fresh.rows).toFixed(2), topOf(worn.rows).toFixed(2));
    expect(Math.abs(topOf(fresh.rows) - topOf(worn.rows))).toBeLessThan(1.5);
  });

  it("the tyre's share of the budget is what the lap model gives (q > 0 worn, q <= 0 fresh, within budget.tyre.share)", () => {
    const [lo, hi] = physicsData.budget.tyre.share;
    expect(worn.state._sim.tyreQ[0]).toBeGreaterThan(0);
    expect(fresh.state._sim.tyreQ[0]).toBeLessThanOrEqual(0.001);
    [worn, fresh].forEach((run) => {
      expect(run.state._sim.tyreQ[0]).toBeGreaterThanOrEqual(lo);
      expect(run.state._sim.tyreQ[0]).toBeLessThanOrEqual(hi);
    });
  });

  it("is deterministic (RNF-05): the same worn run twice gives the same trace", () => {
    const again = loneRace(2024, "bahrain", (q, car) => {
      car.tyreWear = wearAfter;
      car.tyreAge = AGE;
    });
    const rows = traceLaps(again, [2])[2];
    expect(rows.length).toBe(worn.rows.length);
    expect(rows[rows.length - 1].v).toBe(worn.rows[worn.rows.length - 1].v);
  });
});

// ------------------------------------------------------------------ WX-2: the asphalt

describe("WX-2 · asphalt, rubber and graining in the wear (race-tyres.json track)", () => {
  const ref = tyreData.track.rubber.refEvolution;
  const refC = erasData.tyres.thermal.trackRefC;

  it("a green track wears more than the mean race, a rubbered one less, a washed one most", () => {
    const at = (evolution) => trackWearOf({ evolution, trackTemp: refC }).factor;
    expect(at(ref)).toBeCloseTo(1, 12);
    expect(at(0)).toBeGreaterThan(1.1);
    expect(at(1)).toBeLessThan(1);
    expect(at(-0.3)).toBeGreaterThan(at(0));
  });

  it("over a dry race that starts green the rubber's factor averages 1 (the calibration on the real stops holds)", () => {
    [44, 57, 70, 78].forEach((laps) => {
      let evolution = 0;
      let sum = 0;
      for (let lap = 1; lap <= laps; lap += 1) {
        evolution = Math.min(1, evolution + 1 / Math.max(10, laps * 0.55));
        sum += trackWearOf({ evolution, trackTemp: refC }).rubber;
      }
      expect(Math.abs(sum / laps - 1)).toBeLessThan(0.02);
    });
  });

  it("an abrasive asphalt wears more than a smooth one when hot, and the same at the reference temperature", () => {
    const wear = (circuitId, trackTemp) => trackWearOf({ evolution: ref, trackTemp, circuitId }).factor;
    expect(wear("bahrain", 45)).toBeGreaterThan(wear("monaco", 45) * 1.1);
    expect(wear("bahrain", 45)).toBeGreaterThan(wear("bahrain", 25) * 1.15);
    expect(wear("bahrain", refC)).toBeCloseTo(wear("monaco", refC), 12);
  });

  it("a green, cold track grains a new soft set; not a hot one, not after lastsLaps, not a wet tyre; a medium less", () => {
    const g = tyreData.track.graining;
    const cold = { evolution: 0, trackTemp: g.fullColdC, tyreAge: 0 };
    expect(grainingOf({ ...cold, compound: "soft" }).time).toBeCloseTo(g.timeSec, 9);
    expect(grainingOf({ ...cold, compound: "medium" }).time).toBeLessThan(grainingOf({ ...cold, compound: "soft" }).time);
    expect(grainingOf({ ...cold, compound: "soft", trackTemp: g.coldBelowC + 1 }).time).toBe(0);
    expect(grainingOf({ ...cold, compound: "soft", tyreAge: g.lastsLaps }).time).toBe(0);
    expect(grainingOf({ ...cold, compound: "soft", evolution: g.greenBelow }).time).toBe(0);
    expect(grainingOf({ ...cold, compound: "inter", wetTyre: true }).time).toBe(0);
  });

  it("step race, Bahrain 2024: on a hot track the set wears more and a new one gains more at the slow exits than on a cool one", () => {
    const run = (trackC) => {
      const state = loneRace(2024, "bahrain", (q) => {
        q.trackTemp = trackC;
        q.trackTempBase = trackC;
      });
      const laps = traceLaps(state, [2, 14]);
      const early = exitsAt(laps[2], laps[2]);
      const late = exitsAt(laps[2], laps[14]);
      return { wear: state.cars[0].tyreWear, accLoss: early.acc - late.acc, vminLoss: early.vmin - late.vmin, q: state._sim.tyreQ[0] };
    };
    const hot = run(45);
    const cool = run(25);
    report("hot", JSON.stringify(hot), "cool", JSON.stringify(cool));
    expect(hot.wear).toBeGreaterThan(cool.wear * 1.15);
    expect(hot.q).toBeGreaterThan(cool.q);
    expect(hot.vminLoss).toBeGreaterThan(cool.vminLoss);
    expect(hot.accLoss).toBeGreaterThan(cool.accLoss);
  });
});

// ------------------------------------------------------------------ energy and DRS

describe("RF-SIM-05 · deploy against harvest on the power (Bahrain 2024, lone car, laps 2-3)", () => {
  const run = (mode) => {
    const state = loneRace(2024, "bahrain", (q, car) => {
      car.ersMode = mode;
    });
    const sim = state._sim;
    const { M } = sim.tables;
    const time = { full: 0, off: 0 };
    while (!state.finished && sim.laps[0] < 3) {
      const lap = sim.laps[0];
      const from = sim.tau[0] - Math.floor(sim.tau[0]);
      stepOnce(state);
      if (lap < 1 || sim.laps[0] !== lap) continue;
      // The step's 0.25 s shared over the time bins it crossed, by the share of its advance in each (a step crosses
      // ~5 bins; sampling only the bin it ends in puts ±0.25 s on every switch between power and corner).
      const to = sim.tau[0] - Math.floor(sim.tau[0]);
      if (!(to > from)) continue;
      for (let j = (from * M) | 0; j <= Math.min(M - 1, (to * M) | 0); j += 1) {
        const share = (Math.min(to, (j + 1) / M) - Math.max(from, j / M)) / (to - from);
        if (share <= 0) continue;
        if (sim.fullBin[j] === 1) time.full += sim.dt * share;
        else time.off += sim.dt * share;
      }
    }
    return { ...time, battery: state.cars[0].battery, soc: sim.en.soc[0] };
  };
  it("deploy spends less time on the power than harvest; harvest ends with more charge in the store", () => {
    const deploy = run("deploy");
    const harvest = run("harvest");
    report("deploy", JSON.stringify(deploy), "harvest", JSON.stringify(harvest));
    // race-eras.json energy.ers: deploy -0.34 s a lap, harvest +0.30 s (on a charged store), spent where the store deploys.
    expect(harvest.full - deploy.full).toBeGreaterThan(0.5);
    expect(harvest.battery).toBeGreaterThan(deploy.battery);
    expect(harvest.soc).toBeGreaterThan(deploy.soc);
  });
});

describe("RF-SIM-08 / SRS 6.2 · DRS only in its era", () => {
  it.each([[2008, "monza"], [2026, null]])("%i %s: no DRS table (none before 2011; active aero instead in 2026)", (year, circuit) => {
    const sim = loneRace(year, circuit)._sim;
    expect((sim.aero && sim.aero.drs) || null).toBeNull();
  });

  it.each([[2012, "monza"], [2024, "bahrain"]])("%i %s: a DRS gain only in the zones (the end-of-zone 8-14 km/h is speeds.test.js WP5)", (year, circuit) => {
    const sim = loneRace(year, circuit)._sim;
    const drs = sim.aero && sim.aero.drs;
    expect(drs).toBeTruthy();
    let gainBins = 0;
    for (let j = 0; j < drs.gain.length; j += 1) if (drs.gain[j] > 0) gainBins += 1;
    // Only in the zones: a minority of the lap.
    expect(gainBins).toBeGreaterThan(0);
    expect(gainBins / drs.gain.length).toBeLessThan(0.35);
  });
});

describe("ERS-4 · 2026 overtake mode only on the power (the 2026 season's first round)", () => {
  it("its extra deployment is scaled by the share of the lap on the power, so a lap in the mode gains the era's time", () => {
    const sim = loneRace(2026, null)._sim;
    const ot = sim.overtake;
    expect(ot).toBeTruthy();
    let full = 0;
    for (let j = 0; j < sim.tables.M; j += 1) full += sim.fullBin[j];
    expect(ot.fullShare).toBeCloseTo(full / sim.tables.M, 12);
    expect(ot.fullShare).toBeGreaterThan(0.3);
    expect(ot.fullShare).toBeLessThan(0.95);
    const modes = erasData.energy.ers2026.modes;
    // Speed gained per unit time share on the power × the share on the power = the era's gain over deploy per lap.
    expect((ot.gain / ot.fullShare) * ot.fullShare).toBeCloseTo(modes.deploy.time - modes.overtake.time, 12);
  });

  it("two cars, the second in overtake mode within 1 s: the mode drains the store only on the power (none in the corners)", () => {
    const w = weekend({ year: 2026, context, seed: "traction" });
    const q = w.make();
    q.cars = [...q.cars].sort((a, b) => a.position - b.position).slice(0, 2);
    q.cars.forEach((car) => {
      car.isUser = true;
      // The modes are the test's own: no automatic engineer (race.js engineerOn, RF-CMD-01) on these two cars.
      car.auto = null;
      car.plan = { ...car.plan, stops: [] };
    });
    q.cars[1].ersMode = "overtake";
    q.cars[1].battery = 100;
    const state = fromQuickRace(q, { race: w.race });
    const sim = state._sim;
    const car = state.cars[1];
    const drain = { full: 0, off: 0, fullSteps: 0, offSteps: 0 };
    let lap = sim.laps[1];
    let before = car.battery;
    while (!state.finished && sim.laps[1] < 2) {
      const cell = Math.min(sim.tables.M - 1, ((sim.tau[1] - Math.floor(sim.tau[1])) * sim.tables.M) | 0);
      stepOnce(state);
      // Only the steps the mode was live on, inside a lap (the line moves the ledger by the lap model's own amount):
      // overtakeArmed is the mode live (within the gap, charged, on the lead lap); overtakeActive only its deployment.
      if (sim.laps[1] === lap && car.overtakeArmed && !state.safetyCar) {
        const used = before - car.battery;
        if (sim.fullBin[cell] === 1) {
          drain.full += used;
          drain.fullSteps += 1;
        } else {
          drain.off += used;
          drain.offSteps += 1;
        }
      }
      lap = sim.laps[1];
      before = car.battery;
    }
    report("2026 overtake drain", JSON.stringify(drain), "fullShare", sim.overtake.fullShare.toFixed(3));
    expect(drain.fullSteps).toBeGreaterThan(20);
    expect(drain.offSteps).toBeGreaterThan(5);
    expect(drain.full).toBeGreaterThan(0);
    expect(drain.off).toBe(0);
  });
});
