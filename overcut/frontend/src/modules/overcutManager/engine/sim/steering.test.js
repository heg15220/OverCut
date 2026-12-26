/**
 * Steering from the engine (RF-SIM-01, RF-SIM-02, RF-SIM-15 / RNF-05, RNF-07, RF-3D-04, RF-3D-05; SRS §4: the
 * engine owns the motion, the view only reads; SRS §6: the era's steering) - engine/sim/steering.js and
 * data/balance/race-steering.json.
 *
 *   - the data passes its JSON schema (RNF-07), the eras cover every season without gaps, Monaco's own lock is
 *     wider than the era's (formula1.com, ~21-22°), and every row says where its numbers come from;
 *   - CONTRACT: snapshot cars[i].steerRoad / steerWheel (rad, + = right of travel), wheel = road × the era's ratio
 *     inside its lock; null in the pit lane; the worker trail carries them (sr / sw, mrad) and raceClock.js eases
 *     them; the replay buffer eases them; the view's yaw-rate fallback reads its gain and lock from the data;
 *   - determinism (RF-SIM-15, RNF-05): the same seed gives the same angles, step by step;
 *   - sign: at every listed corner of Monaco 2024, Monza 2024 and Silverstone 2008 (calibrated meshes) the wheel
 *     turns to the corner's side (+ right-hander), and in a running race the cars in a corner steer to its side;
 *   - magnitude per corner type against the researched values: Monaco's Fairmont/Loews hairpin near full lock,
 *     Monza's Rettifilo chicane right then left with a lot of lock, Curva Grande and Silverstone's fastest corner
 *     a few degrees of road wheel; zero on straights;
 *   - errors the engine models: a "wide" error adds lock, a "spin" counter-steers.
 */

import Ajv from "ajv";
import data from "../../data/balance/race-steering.json";
import schema from "../packs/schema/race-steering.schema.json";
import { poseAt } from "../trackGeometry";
import { steerAt } from "../../components/raceClock";
import { createReplayBuffer, recordReplay, replayPoseAt } from "../../components/replay/replayBuffer";
import { createRaceSession } from "../worker/raceSession";
import { fromQuickRace, snapshot, stepOnce } from "./index";
import { laneCurvature, roadLockDegOf, steerFor, steerSnapshotAt, steeringEraOf, steeringSetup, viewSteerFallback } from "./steering";
import { LANE } from "./lateral";
import { weekend } from "./simTestKit";
import { weekendRaceArgs } from "../career";

const DEG = 180 / Math.PI;

const stepRaceOf = (options) => {
  const w = weekend(options);
  return fromQuickRace(w.make(), { race: w.race });
};

const circuits = {};
/** The step race of a circuit (cached: building it is the slow part) and its track. */
const venue = (year, circuit) => {
  const key = `${year}-${circuit}`;
  if (!circuits[key]) {
    const state = stepRaceOf({ seed: "steer", year, teamId: "ferrari", circuit });
    circuits[key] = { state, track: state._sim.side.track, setup: state._sim.steer };
  }
  return circuits[key];
};

/** Steering every metre of the lap on the racing line at the reference speed (deg). */
const lapProfile = ({ track, setup }) => {
  const N = Math.round(track.length);
  const road = new Float64Array(N);
  const wheel = new Float64Array(N);
  for (let i = 0; i < N; i += 1) {
    const P = i / N;
    const out = steerSnapshotAt(setup, track, P, 0, poseAt(track, P).speed);
    road[i] = out.steerRoad * DEG;
    wheel[i] = out.steerWheel * DEG;
  }
  return { N, road, wheel };
};

const peakIn = (profile, from, to) => {
  let road = 0;
  let wheel = 0;
  for (let i = Math.round(from * profile.N); i <= Math.round(to * profile.N); i += 1) {
    const k = ((i % profile.N) + profile.N) % profile.N;
    if (Math.abs(profile.road[k]) > Math.abs(road)) {
      road = profile.road[k];
      wheel = profile.wheel[k];
    }
  }
  return { road, wheel };
};

describe("race-steering.json (RNF-07, SRS §6)", () => {
  it("passes its JSON schema", () => {
    const validate = new Ajv({ allErrors: true, strict: true }).compile(schema);
    expect(validate(data) || validate.errors).toBe(true);
  });

  it("covers every season from 1950 to 2030 without gaps or overlaps, each row with its status and source", () => {
    const eras = [...data.eras].sort((a, b) => a.from - b.from);
    expect(eras[0].from).toBe(1950);
    expect(eras[eras.length - 1].to).toBe(2030);
    eras.forEach((era) => {
      expect(era.to).toBeGreaterThanOrEqual(era.from);
      expect(era.source.length).toBeGreaterThan(20);
    });
    for (let k = 1; k < eras.length; k += 1) expect(eras[k].from).toBe(eras[k - 1].to + 1);
    data.circuitLock.forEach((row) => expect(row.source).toMatch(/https?:\/\//));
  });

  it("SRS §6: no power steering before 1988, slower ratios before it; Monaco's high-lock rack beats the era's lock", () => {
    expect(steeringEraOf(1976).powerSteering).toBe(false);
    expect(steeringEraOf(1986).powerSteering).toBe(false);
    expect(steeringEraOf(2024).powerSteering).toBe(true);
    expect(steeringEraOf(1986).ratio).toBeGreaterThan(steeringEraOf(2024).ratio);
    // formula1.com 2015: "around 21-22 degrees of steer" for the hairpin, the norm "around 14".
    expect(roadLockDegOf(2015, "monaco")).toBeGreaterThanOrEqual(20);
    expect(roadLockDegOf(2015, "monaco")).toBeLessThanOrEqual(22);
    expect(roadLockDegOf(2015, "monza")).toBe(14);
    for (let year = 1994; year <= 2026; year += 1) expect(roadLockDegOf(year, "monaco")).toBeGreaterThan(roadLockDegOf(year, "monza"));
  });
});

describe("the steering model (RF-SIM-02)", () => {
  const setup = steeringSetup(2024, "monza", 3.6);

  it("RF-SIM-07 / RF-3D-05: steers into the move and unwinds as lateral speed comes down", () => {
    const dt = 0.25;
    expect(laneCurvature(setup, 60, 6, dt)).toBeCloseTo(6 / 3600, 10);
    expect(laneCurvature(setup, 60, -6, dt)).toBeCloseTo(-6 / 3600, 10);
    expect(laneCurvature(setup, 60, 0, dt)).toBe(0);
    expect(laneCurvature(setup, 0, 6, dt)).toBe(0);
    const floor = setup.wheelbase / dt;
    expect(laneCurvature(setup, floor / 2, 6, dt)).toBeCloseTo(laneCurvature(setup, floor, 6, dt) / 2, 10);
  });

  it("is zero on a straight, Ackermann at walking pace, the era's ratio on the wheel, inside the lock", () => {
    expect(steerFor(setup, 0, 80)).toEqual({ steerRoad: 0, steerWheel: 0 });
    const slow = steerFor(setup, 1 / 50, 1);
    expect(slow.steerRoad).toBeCloseTo(Math.atan(3.6 / 50), 3);
    expect(slow.steerWheel).toBeCloseTo(slow.steerRoad * steeringEraOf(2024).ratio, 9);
    const tight = steerFor(setup, -1 / 4, 5);
    expect(tight.steerRoad).toBeCloseTo(-setup.roadLock, 9);
    expect(tight.steerWheel).toBeCloseTo(-setup.wheelLock, 9);
  });

  it("asks more lock with lateral g (understeer gradient) and the sign follows the corner", () => {
    const slow = steerFor(setup, 1 / 200, 10);
    const fast = steerFor(setup, 1 / 200, 70);
    expect(fast.steerRoad).toBeGreaterThan(slow.steerRoad);
    expect(steerFor(setup, -1 / 200, 70).steerRoad).toBeCloseTo(-fast.steerRoad, 12);
  });

  it("errors the engine models: 'wide' adds lock, 'spin' counter-steers against the corner, 'lockup' changes nothing", () => {
    const clean = steerFor(setup, 1 / 80, 40);
    expect(steerFor(setup, 1 / 80, 40, "wide").steerRoad).toBeGreaterThan(clean.steerRoad);
    const spin = steerFor(setup, 1 / 80, 40, "spin");
    expect(spin.steerWheel).toBeLessThan(0);
    expect(Math.abs(spin.steerWheel)).toBeCloseTo(data.incident.spin.counterLockShare * setup.wheelLock, 9);
    expect(steerFor(setup, 1 / 80, 40, "lockup")).toEqual(clean);
  });

  it("view fallback (RNF-07): the old gain from the data, never past the era's road-wheel lock", () => {
    expect(viewSteerFallback(3.6, 1 / 100, 2024)).toBeCloseTo(Math.atan(3.6 / 100) * data.view.yawFallback.gain, 12);
    expect(viewSteerFallback(3.6, 1, 2024)).toBeCloseTo((steeringEraOf(2024).roadLockDeg * Math.PI) / 180, 12);
    expect(viewSteerFallback(3.6, -1, undefined)).toBeCloseTo((-data.view.yawFallback.maxRoadDeg * Math.PI) / 180, 12);
  });
});

describe("steering on real circuits (RF-SIM-01, RF-SIM-02, RF-3D-05)", () => {
  it.each([
    [2024, "monaco"],
    [2024, "monza"],
    [2008, "silverstone"],
  ])("%i %s: at every listed corner the wheel turns to the corner's side (+ right-hander)", (year, circuit) => {
    const v = venue(year, circuit);
    expect(v.track.splineId || v.track.atlasId).toBeTruthy();
    const profile = lapProfile(v);
    v.track.corners.forEach((corner) => {
      let sum = 0;
      for (let i = Math.round(corner.from * profile.N); i <= Math.round(corner.to * profile.N); i += 1) sum += profile.road[((i % profile.N) + profile.N) % profile.N];
      expect([corner.number, Math.sign(sum)]).toEqual([corner.number, corner.sign]);
    });
  });

  it("Monaco 2024: the Fairmont (Loews) hairpin is near full lock, to the left, never past Monaco's lock", () => {
    const v = venue(2024, "monaco");
    const profile = lapProfile(v);
    // The hairpin: the slow left-handers between Mirabeau Haute and Mirabeau Bas (the sketch's corner 6, "Fairmont").
    const hairpin = v.track.corners.filter((c) => c.sign < 0 && c.kmh < 100 && c.apex > 0.35 && c.apex < 0.45);
    expect(hairpin.length).toBeGreaterThan(0);
    const peak = peakIn(profile, Math.min(...hairpin.map((c) => c.from)), Math.max(...hairpin.map((c) => c.to)));
    const lock = roadLockDegOf(2024, "monaco");
    expect(peak.road).toBeLessThan(-0.6 * lock);
    expect(peak.road).toBeGreaterThanOrEqual(-lock);
    expect(peak.wheel).toBeLessThan(-100);
  });

  it("Monza 2024: the Rettifilo chicane right then left with a lot of lock; Curva Grande a few degrees", () => {
    const v = venue(2024, "monza");
    const profile = lapProfile(v);
    const [first, second] = v.track.corners;
    expect([first.sign, second.sign]).toEqual([1, -1]);
    const right = peakIn(profile, first.from, first.to);
    const left = peakIn(profile, second.from, second.to);
    expect(right.road).toBeGreaterThan(8);
    expect(left.road).toBeLessThan(-8);
    // Curva Grande: the fastest right-hander (~290 km/h in the engine), a long radius - 1 to 4° of road wheel.
    const grande = v.track.corners.filter((c) => c.sign > 0).sort((a, b) => b.kmh - a.kmh)[0];
    expect(grande.kmh).toBeGreaterThan(250);
    const g = peakIn(profile, grande.from, grande.to);
    expect(g.road).toBeGreaterThan(1);
    expect(g.road).toBeLessThan(4);
    expect(g.wheel).toBeGreaterThan(8);
    expect(g.wheel).toBeLessThan(40);
  });

  it("Silverstone 2008: the fastest corners take 1.5-6° of road wheel (Copse-type, ~300 km/h)", () => {
    const v = venue(2008, "silverstone");
    const profile = lapProfile(v);
    const fast = v.track.corners.filter((c) => c.kmh > 300);
    expect(fast.length).toBeGreaterThan(1);
    fast.forEach((corner) => {
      const peak = peakIn(profile, corner.from, corner.to);
      expect(Math.sign(peak.road)).toBe(corner.sign);
      expect(Math.abs(peak.road)).toBeGreaterThan(1.5);
      expect(Math.abs(peak.road)).toBeLessThan(6);
    });
  });

  it("zero on straights: Monza's back straight (Ascari to Parabolica) keeps the wheel within 2°", () => {
    const v = venue(2024, "monza");
    const profile = lapProfile(v);
    const ascari = v.track.corners[9];
    const parabolica = v.track.corners[10];
    let worst = 0;
    for (let i = Math.round((ascari.to + 0.02) * profile.N); i < Math.round((parabolica.from - 0.02) * profile.N); i += 1) worst = Math.max(worst, Math.abs(profile.wheel[i]));
    expect(worst).toBeLessThan(2);
  });
});

describe("the snapshot contract and determinism (RF-SIM-15, RNF-05)", () => {
  it("RF-SIM-07 / RF-3D-04/05: attack, defence and recovery follow actual acceleration even on a straight", () => {
    const state = stepRaceOf({ seed: "lane-steer", year: 2024, teamId: "ferrari", circuit: "monza" });
    const sim = state._sim;
    const track = sim.side.track;
    sim.started = true;
    sim.active[0] = 1;
    sim.P[0] = (track.corners[9].to + track.corners[10].from) / 2;
    sim.v[0] = 70;
    sim.lat[0] = 1;
    const angle = (lane, acc) => {
      sim.latState[0] = lane;
      sim.side.smooth.aL[0] = acc;
      return snapshot(state)[0];
    };
    const rest = angle(LANE.RACING, 0);
    for (const lane of [LANE.ATTACK_IN, LANE.ATTACK_OUT, LANE.COVER, LANE.DEFEND, LANE.SIDE_BY_SIDE, LANE.RACING]) {
      for (const sign of [-1, 1]) {
        const car = angle(lane, sign * 6);
        expect(sign * (car.steerRoad - rest.steerRoad)).toBeGreaterThan(0);
        expect(sign * (car.steerWheel - rest.steerWheel)).toBeGreaterThan(0);
        expect(car.steerWheel).toBeCloseTo(car.steerRoad * sim.steer.ratio, 3);
      }
    }
    expect(angle(LANE.PIT, 6).steerWheel).toBe(rest.steerWheel);
    expect(angle(LANE.PIT_EXIT, 6).steerWheel).toBe(rest.steerWheel);
    sim.incident[0] = "spin";
    expect(angle(LANE.DEFEND, 6).steerWheel).toBe(angle(LANE.DEFEND, 0).steerWheel);
  });

  it("same seed, same steering, step by step; the cars in a corner steer to its side", () => {
    const a = stepRaceOf({ seed: "steer-det", year: 2024, teamId: "ferrari", circuit: "monza" });
    const b = stepRaceOf({ seed: "steer-det", year: 2024, teamId: "ferrari", circuit: "monza" });
    const track = a._sim.side.track;
    let checked = 0;
    let agree = 0;
    let moved = 0;
    const pitSteer = [];
    for (let k = 0; k < 400; k += 1) {
      stepOnce(a);
      stepOnce(b);
      const sa = snapshot(a);
      const sb = snapshot(b);
      expect(sa.map((car) => [car.steerRoad, car.steerWheel])).toEqual(sb.map((car) => [car.steerRoad, car.steerWheel]));
      for (const car of sa) {
        if (car.inPit) pitSteer.push(car.steerRoad);
        if (car.inPit || !Number.isFinite(car.steerRoad)) continue;
        if (car.steerWheel !== 0) moved += 1;
        const share = car.share;
        const corner = track.corners.find((c) => share >= c.from && share <= c.to);
        if (!corner || Math.abs(car.steerRoad) < 0.01 || car.incident === "spin") continue;
        checked += 1;
        if (Math.sign(car.steerRoad) === corner.sign) agree += 1;
      }
    }
    expect(moved).toBeGreaterThan(0);
    expect(checked).toBeGreaterThan(200);
    expect(agree / checked).toBeGreaterThan(0.9);
    pitSteer.forEach((value) => expect(value).toBeNull());
  });

  it("null in the pit lane: the view keeps its fallback there", () => {
    const state = stepRaceOf({ seed: "steer-pit", year: 2024, teamId: "ferrari", circuit: "monza" });
    for (let k = 0; k < 40; k += 1) stepOnce(state);
    state._sim.inPit[0] = 1;
    const car = snapshot(state)[0];
    expect(car.steerRoad).toBeNull();
    expect(car.steerWheel).toBeNull();
  });

  it("the worker trail carries them (sr / sw, mrad) and raceClock.js eases them; replays ease them too", () => {
    const w = weekend({ seed: "steer-worker", year: 2024, teamId: "ferrari", circuit: "monza" });
    const session = createRaceSession();
    session.handle({ type: "create", args: weekendRaceArgs(w.career) });
    let turned = 0;
    const entries = [];
    for (let k = 0; k < 40; k += 1) entries.push(...(session.handle({ type: "step", seconds: 1 }).trail || []));
    const ratio = steeringEraOf(2024).ratio;
    entries.forEach((entry) => {
      expect(entry.sr).toHaveLength(entry.p.length);
      expect(entry.sw).toHaveLength(entry.p.length);
    });
    const pairs = entries.flatMap((entry) => entry.sw.map((value, i) => [value, entry.sr[i]])).filter(([value]) => value !== null);
    pairs.forEach(([wheel, road]) => {
      expect(Number.isInteger(wheel)).toBe(true);
      // wheel = road × the era's ratio (to the trail's mrad rounding).
      expect(Math.abs(wheel - road * ratio)).toBeLessThanOrEqual(ratio);
    });
    turned = pairs.filter(([wheel]) => wheel !== 0).length;
    expect(turned).toBeGreaterThan(0);
    const a = { sr: [100, null], sw: [900, null] };
    const b = { sr: [200, 50], sw: [1800, 450] };
    expect(steerAt(a, b, 0.5, 0)).toEqual({ steerRoad: 0.15, steerWheel: 1.35 });
    expect(steerAt(a, b, 0.5, 1)).toEqual({});
    expect(steerAt({}, b, 0.5, 0)).toEqual({});
    const buffer = createReplayBuffer({ bufferSec: 2, sampleHz: 10 });
    recordReplay(buffer, 0, ["x"], () => ({ x: 0, y: 0, progress: 1.1, steerRoad: 0, steerWheel: 0 }));
    recordReplay(buffer, 0.1, ["x"], (id, t) => ({ x: 1, y: 0, progress: 1.1001, steerRoad: t * 2, steerWheel: t * 18 }));
    const mid = replayPoseAt(buffer, "x", buffer.frames[0].tau + (buffer.frames[buffer.frames.length - 1].tau - buffer.frames[0].tau) / 2);
    expect(mid.steerRoad).toBeGreaterThan(0);
    expect(mid.steerRoad).toBeLessThan(0.2);
  });
});
