/**
 * OVERTAKE-AI §5.4.2 (petición del usuario del 06/12/2026; RF-SIM-07, RF-3D-03, RNF-07): to overtake, defend or keep a
 * car alongside, a car may use the kerb beyond the painted edge - always with at least one wheel on the track (the
 * track-side rear wheel whole inside the line). Only where a kerb was measured (data/circuits/<splineId>/kerbs.json),
 * only for a car in a fight (lateral.js inFight), and never past the track limit (wheelLo/wheelHi), whatever rule 3 of
 * the solver holds.
 */

import physicsData from "../../data/balance/race-physics.json";
import { kerbReachOf, kerbSidesFor, maxKerbReach, KERB_FILES } from "../trackKerbs";
import { lineAt, lineStation, trackDataFor } from "../trackData";
import { fromQuickRace, stepOnce } from "./index";
import { MOTION } from "./crash";
import { weekend, packContext } from "./simTestKit";

const LAT = physicsData.lateral;
const tyreOf = (year) => LAT.trackLimits.eras.find((row) => year >= row.from && year <= row.to).rearTyreM;
const widthOf = (year) => LAT.eras.find((row) => year >= row.from && year <= row.to).carWidth;

describe("OVERTAKE-AI §5.4.2: kerbs in a fight, one wheel on the track (RF-SIM-07, RF-3D-03, RNF-07)", () => {
  let context;
  beforeAll(async () => {
    context = await packContext();
  }, 120000);

  it("reaches carWidth/2 − rearTyreM beyond the painted edge, era by era, and nothing with the flag off", () => {
    [1988, 2005, 2012, 2019, 2024, 2026].forEach((year) => {
      expect(kerbReachOf(year)).toBeCloseTo(widthOf(year) / 2 - tyreOf(year), 9);
    });
    expect(maxKerbReach()).toBeGreaterThanOrEqual(kerbReachOf(2024));
    // The flag duel.tactics.features.kerbsInFight off: everybody's room.
    expect(kerbReachOf(2024, LAT, false)).toBeNull();
    expect(maxKerbReach(LAT, false)).toBeNull();
  });

  it("marks a sample's side only where a measured kerb runs, across the line too", () => {
    const files = { x: { splineId: "x", lengthM: 1000, kerbs: [{ fromM: 100, toM: 140, side: "right", edgeM: 6 }, { fromM: 980, toM: 20, side: "left", edgeM: 5 }] } };
    const { left, right } = kerbSidesFor({ splineId: "x" }, 100, files);
    expect(Array.from(right.slice(10, 14))).toEqual([1, 1, 1, 1]);
    expect(right[9] + right[14] + right.slice(20).reduce((s, v) => s + v, 0)).toBe(0);
    expect([left[98], left[99], left[0], left[1]]).toEqual([1, 1, 1, 1]);
    expect(left.slice(3, 97).reduce((s, v) => s + v, 0)).toBe(0);
    const none = kerbSidesFor({ id: "procedural" }, 50);
    expect(none.left.reduce((s, v) => s + v, 0) + none.right.reduce((s, v) => s + v, 0)).toBe(0);
    expect(Object.keys(KERB_FILES).length).toBeGreaterThan(10);
  });

  it("widens a fight's room only on a kerb's side, to the track-side wheel at the line; everybody's room is as before", () => {
    const w = weekend({ year: 2024, circuit: "bahrain", seed: "tl-room", context });
    const sim = fromQuickRace(w.make(), { race: w.race })._sim;
    const G = sim.side;
    const td = trackDataFor(G.track);
    const kerbs = kerbSidesFor(G.track, G.m);
    const half = G.spec.carWidth / 2;
    const tyre = tyreOf(2024);
    let kerbCells = 0;
    const bad = [];
    for (let k = 0; k < G.m; k += 1) {
      const wheelOnLine = Math.max(td.wr[k], td.line[k] + G.hi[k] - half + tyre);
      if (G.hiK[k] < G.hi[k] || G.loK[k] > G.lo[k]) bad.push([k, "narrower than everybody's room"]);
      // On a kerb (that runs on trackLimits.lookaheadMetres): at most the track-side wheel's outer face on the painted
      // edge - the track limit, wheelHi. Off a kerb, everybody's room.
      if (kerbs.right[k] && G.hiK[k] > G.hi[k] + 0.1) kerbCells += 1;
      if (kerbs.right[k] && G.hiK[k] > G.wheelHi[k] + 1e-9) bad.push([k, "past the track limit"]);
      if (!kerbs.right[k] && G.hiK[k] !== G.hi[k]) bad.push([k, "wider off a kerb (right)"]);
      if (!kerbs.left[k] && G.loK[k] !== G.lo[k]) bad.push([k, "wider off a kerb (left)"]);
      // The track limit, everywhere: the wheel's outer face on the painted edge (or everybody's room where wider).
      if (Math.abs(td.line[k] + G.wheelHi[k] - half + tyre - wheelOnLine) > 1e-6) bad.push([k, "track limit not at the wheel on the line"]);
    }
    expect(bad).toEqual([]);
    expect(kerbCells).toBeGreaterThan(20);
  });

  it("over whole races of Bahrain 2024: cars in a fight use the kerbs, and no car under steering control has its track-side wheel off the track", () => {
    let beyond = 0;
    let wheelOut = 0;
    const offMotions = new Set();
    const half = widthOf(2024) / 2;
    const tyre = tyreOf(2024);
    for (let s = 1; s <= 2; s += 1) {
      const w = weekend({ year: 2024, circuit: "bahrain", seed: `tl${s}`, context });
      const state = fromQuickRace(w.make(), { race: w.race });
      const sim = state._sim;
      const G = sim.side;
      const td = trackDataFor(G.track);
      while (!state.finished) {
        stepOnce(state);
        for (let i = 0; i < sim.n; i += 1) {
          if (!sim.active[i] || sim.inPit[i] !== 0) continue;
          // INC-1 owns the trajectory of a car that has left the road
          // after a crash. Never exclude racing or limping cars.
          if (sim.crash?.off[i]) {
            offMotions.add(sim.crash.motion[i]);
            continue;
          }
          // The track at the car itself: its station by distance (the samples are not evenly spaced), between two samples.
          const x = lineStation(G.track, sim.P[i], G.m);
          const k = Math.floor(x) % G.m;
          const at = (values) => values[k] + (values[(k + 1) % G.m] - values[k]) * (x - Math.floor(x));
          const l = sim.lat[i];
          const [hi, lo] = [at(G.hi), at(G.lo)];
          if (l > hi + 1e-6 || l < lo - 1e-6) beyond += 1;
          const right = at(td.line) + l - half + tyre - at(td.wr);
          const left = -(at(td.line) + l) - half + tyre - at(td.wl);
          // Off the track only past both the painted edge and the old room (a cell where the old margin was already wider).
          if ((right > 1e-6 && l > hi + 1e-6) || (left > 1e-6 && l < lo - 1e-6)) wheelOut += 1;
        }
      }
    }
    const episodes = [MOTION.SLIDE, MOTION.OFF, MOTION.STOPPED, MOTION.CRASHED, MOTION.PARKED];
    expect([...offMotions].filter(motion => !episodes.includes(motion))).toEqual([]);
    expect(beyond).toBeGreaterThan(0);
    expect(wheelOut).toBe(0);
  }, 300000);

  it("draws a car on a kerb where the engine has it: the view's bound reaches the kerb", () => {
    const w = weekend({ year: 2024, circuit: "bahrain", seed: "tl-view", context });
    const sim = fromQuickRace(w.make(), { race: w.race })._sim;
    const G = sim.side;
    const kerbs = kerbSidesFor(G.track, G.m);
    let checked = 0;
    for (let k = 1; k < G.m - 1 && checked < 40; k += 1) {
      if (!(kerbs.right[k] && kerbs.right[k + 1] && G.hiK[k] > G.hi[k] + 0.5)) continue;
      const P = (k + 0.5) / G.m;
      const lat = Math.min(G.hiK[k], G.hiK[k + 1]);
      const free = lineAt(G.track, P, 0).offset;
      // lineAt moves the line only if line + lateral would be off the drawn road: on the kerb it does not.
      expect(lineAt(G.track, P, lat).offset).toBeCloseTo(free, 6);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(0);
  });
});
