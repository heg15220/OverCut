/**
 * HUD-PIT HP-4/HP-5, fast lane and working lane (07/12/2026; the user's complaint at Albert Park 2012: the car drove
 * along the same line as the crews' boxes and went through the other teams' mechanics waiting in them). RF-SIM-12,
 * RF-3D-03, RF-3D-04, RF-STF-07, RNF-05, RNF-07.
 *
 * View only (three/pitLanePose.js workingLaneOf / pitLaneSideOffset / pitBoxPoseOf, components/raceClock.js laneAt
 * with `working`, three/pitCrewRig.js): the engine's lane and its metres do not move.
 */

import * as THREE from "three";
import CREW from "../data/balance/pit-crew.json";
import pitBalance from "../data/balance/race-pit.json";
import { circuitFor } from "../engine/venue";
import { rulesFor } from "../engine/rules";
import { planStop, stopEvents } from "../engine/sim/pitStop";
import { laneGeometry } from "../engine/sim/pitLane";
import { pitLaneAlong } from "../engine/trackGeometry";
import { createStream } from "../../overcutTrayectoria/engine/rng";
import { laneAt } from "../components/raceClock";
import { crewLayoutFor, crewPoseInto, crewStateFor } from "./pitCrew";
import { retreatInto } from "./pitCrewRig";
import { pitBoxMetresOf, pitBoxPoseOf, pitLaneSideOffset, pitViewPoseAt, stopsThisPass, workingLaneOf } from "./pitLanePose";
import { boxSpecFor } from "./viewOverlap";
import { buildCar } from "./carModel";

const WORKING = pitBalance.pitLane.entryApproach.view.workingLane;
const QUEUE = WORKING.queueReachM;
const melbourne = () => circuitFor({ name: "Australian Grand Prix", layoutId: "melbourne-1" }, 2012);

const planFor = (year) => {
  const rules = rulesFor(year);
  const plan = planStop({ rules, crew: 60, tyres: true, refuelLaps: rules.refuelling ? 10 : 0, wing: year >= 2010 ? "change" : null, stream: createStream(`lane-${year}`) });
  const wheelStage = plan.stages.find((s) => s.stage === "wheels");
  return { ...plan, wheels: wheelStage && wheelStage.wheels ? wheelStage.wheels : [], mistake: null, tyres: true, compound: "medium", events: stopEvents(plan) };
};

describe("fast lane and working lane (pitLaneSideOffset)", () => {
  it("drives the fast lane towards the track, moves a stopping car over to the working lane at its box and back", () => {
    const circuit = melbourne();
    const lanes = workingLaneOf(circuit);
    expect(lanes.width).toBeCloseTo(WORKING.byCircuit["melbourne-1"].widthM, 6);
    const total = pitLaneAlong(circuit)[pitLaneAlong(circuit).length - 1];
    const box = pitBoxMetresOf(circuit, { boxSlot: 0.5 });
    const at = (m, stopping) => pitLaneSideOffset({ circuit, metres: m, total, boxM: box, stopping });
    // Both ends of the lane on its own line (the car leaves and rejoins the road where the lane does).
    expect(at(0, true)).toBeCloseTo(0, 9);
    expect(at(total, true)).toBeCloseTo(0, 9);
    // The fast lane, towards the track (away from the garages).
    expect(at(box - 60, true)).toBeCloseTo(-lanes.side * lanes.fast, 6);
    expect(at(box - 60, false)).toBeCloseTo(-lanes.side * lanes.fast, 6);
    // The working lane from where a team's second car waits to the box itself; a car that does not stop stays out.
    [box - QUEUE, box - QUEUE / 2, box].forEach((m) => expect(at(m, true)).toBeCloseTo(lanes.side * lanes.work, 6));
    expect(at(box, false)).toBeCloseTo(-lanes.side * lanes.fast, 6);
    // Back on the fast lane shiftOutM after the box; the move is a car's, never a jump: the sideways change per metre
    // stays within the smoothstep's slope (1.5 × the lanes' distance / shiftInM).
    expect(at(box + WORKING.shiftOutM + 0.01, true)).toBeCloseTo(-lanes.side * lanes.fast, 6);
    let worst = 0;
    for (let m = 0; m < total; m += 0.25) worst = Math.max(worst, Math.abs(at(m + 0.25, true) - at(m, true)) / 0.25);
    expect(worst).toBeLessThanOrEqual((1.5 * (lanes.fast + lanes.work)) / Math.min(WORKING.shiftInM, WORKING.shiftOutM) + 1e-6);
  });

  it("stops the car where its crew waits: the box pose is the stopped car's pose, along the lane (straight)", () => {
    const circuit = melbourne();
    [0, 0.3, 0.7, 1].forEach((boxSlot) => {
      const car = { id: "x", boxSlot };
      const box = pitBoxPoseOf(circuit, car);
      const stopped = laneAt(circuit, null, box.metres, { car, stopping: true });
      expect(Math.hypot(stopped.x - box.x, stopped.y - box.y)).toBeLessThan(1e-6);
      expect(Math.abs(stopped.heading - pitViewPoseAt(circuit, box.metres).heading)).toBeLessThan(1e-9);
      // On the garage side of the lane's line, by the working lane's offset.
      const line = laneAt(circuit, null, box.metres);
      const lat = (box.x - line.x) * -Math.sin(line.heading) + (box.y - line.y) * Math.cos(line.heading);
      expect(lat).toBeCloseTo(workingLaneOf(circuit).side * workingLaneOf(circuit).work, 6);
    });
    expect(stopsThisPass({ pitPhase: "LIMITER" })).toBe(false);
    expect(stopsThisPass({ pitPhase: "LIMITER", stopPlan: {} })).toBe(true);
    ["BOX_APPROACH", "QUEUE", "STATIONARY", "RELEASE"].forEach((pitPhase) => expect(stopsThisPass({ pitPhase })).toBe(true));
  });
});

/**
 * A mass stop (every team in its box at once, SC): no car moving along the lane - passing on the fast lane, or
 * turning into or out of another team's box - comes within clearance.laneMarginM of any mechanic of any stop, at any
 * instant of the stop (waiting, working, walking back to the garage). Cars are the era's box (viewOverlap boxSpecFor,
 * race-physics.json lateral.eras), mechanics circles of clearance.figureRadiusM. Albert Park (11 m lane) and the
 * narrowest measured lanes (Interlagos 9 m, Monaco 9,5 m), three eras.
 */
describe("a mass pit stop: no moving car goes through a mechanic (07/12/2026)", () => {
  let getContext;
  beforeEach(() => {
    getContext = jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() =>
      new Proxy({}, { get: (target, key) => (key in target ? target[key] : () => ({ addColorStop: () => {} })), set: (target, key, value) => { target[key] = value; return true; } }),
    );
  });
  afterEach(() => getContext.mockRestore());

  const C = CREW.clearance;
  const cases = [["melbourne-1", 2012], ["melbourne-1", 1995], ["melbourne-1", 2024], ["interlagos-2", 2005], ["interlagos-2", 2024], ["monaco-6", 2012], ["spa-francorchamps-2", 2012], ["hungaroring-3", 2024], ["montreal-6", 2008], ["bahrain-1", 2024]];
  it.each(cases)("%s %i", (id, year) => {
    const circuit = circuitFor({ layoutId: id }, year);
    const total = pitLaneAlong(circuit)[pitLaneAlong(circuit).length - 1];
    const object = buildCar({ year, shadows: false });
    const ws = object.userData.wheels.map((w) => w.pivot.position);
    const geometry = { frontX: Math.max(...ws.map((p) => p.x)), rearX: Math.min(...ws.map((p) => p.x)), trackHalf: Math.max(...ws.map((p) => Math.abs(p.z))), wheelRadius: Math.max(...object.userData.wheels.map((w) => w.radius)) };
    const spec = boxSpecFor(year);
    const halfL = spec.length / 2;
    const halfW = spec.width / 2;
    const plan = planFor(year);
    const garageSide = circuit.pit.side < 0 ? -1 : 1;
    const layout = crewLayoutFor(plan, { year, geometry, garageSide });
    const state = crewStateFor(layout);
    // Every spot a mechanic takes during a stop, in the car frame (x forward, z right): waiting, working, walking back.
    const spots = new Map();
    const note = () => state.members.forEach((m) => spots.set(`${m.x.toFixed(2)},${m.z.toFixed(2)}`, [m.x, m.z]));
    [null, ...Array.from({ length: Math.ceil(plan.stationary / 0.1) + 1 }, (_x, k) => k * 0.1)].forEach((t) => {
      crewPoseInto(state, layout, t);
      note();
    });
    for (let k = 0; k <= 1.0001; k += 0.1) {
      crewPoseInto(state, layout, Infinity);
      retreatInto(state, k, garageSide);
      note();
    }
    const local = [...spots.values()];
    // The garages of a full grid (12 teams), the engine's box metres for each.
    const slots = Array.from({ length: 12 }, (_x, k) => k / 11);
    const crews = slots.map((boxSlot) => {
      const box = pitBoxPoseOf(circuit, { boxSlot });
      const c = Math.cos(box.heading);
      const s = Math.sin(box.heading);
      return { boxSlot, metres: box.metres, points: local.map(([x, z]) => [box.x + x * c - z * s, box.y + x * s + z * c]) };
    });
    // A car at `m` metres along the lane (stopping at `boxSlot`'s box, or passing): its drawn centre and heading.
    const carAt = (m, boxSlot) => {
      const stopping = boxSlot !== null;
      const pose = laneAt(circuit, null, m, stopping ? { car: { boxSlot }, stopping: true } : { car: {}, stopping: false });
      const ahead = laneAt(circuit, null, Math.min(total, m + 0.5), stopping ? { car: { boxSlot }, stopping: true } : { car: {}, stopping: false });
      const heading = Math.hypot(ahead.x - pose.x, ahead.y - pose.y) > 1e-3 ? Math.atan2(ahead.y - pose.y, ahead.x - pose.x) : pose.heading;
      return { x: pose.x, y: pose.y, heading };
    };
    let worst = { gap: Infinity };
    const movers = [null, ...slots];
    crews.forEach((crew) => {
      movers.forEach((mover) => {
        if (mover === crew.boxSlot) return; // its own car: it stops in the middle of its crew
        for (let m = Math.max(0, crew.metres - 15); m <= Math.min(total, crew.metres + 15); m += 0.25) {
          const car = carAt(m, mover);
          const c = Math.cos(car.heading);
          const s = Math.sin(car.heading);
          crew.points.forEach(([px, py], pi) => {
            const dx = px - car.x;
            const dy = py - car.y;
            const along = Math.abs(dx * c + dy * s) - halfL;
            const across = Math.abs(-dx * s + dy * c) - halfW;
            const gap = (along > 0 || across > 0 ? Math.hypot(Math.max(along, 0), Math.max(across, 0)) : Math.max(along, across)) - C.figureRadiusM;
            if (gap < worst.gap) worst = { gap, crew: crew.boxSlot, mover, m: Math.round(m * 10) / 10, spot: local[pi], box: Math.round(crew.metres * 10) / 10, total: Math.round(total) };
          });
        }
      });
    });
    // eslint-disable-next-line no-console
    console.log(`${id} ${year}: lanes ${JSON.stringify(workingLaneOf(circuit))}, closest moving car to a mechanic ${worst.gap.toFixed(2)} m`, JSON.stringify(worst));
    expect(worst.gap).toBeGreaterThan(C.laneMarginM);
    // The engine's lane is untouched: its box metres are laneGeometry's.
    const geo = laneGeometry(circuit);
    expect(pitBoxMetresOf(circuit, { boxSlot: 0 })).toBeCloseTo(geo.slotFrom, 9);
    expect(pitBoxMetresOf(circuit, { boxSlot: 1 })).toBeCloseTo(geo.slotTo, 9);
    expect(new THREE.Vector2(1, 0).length()).toBe(1);
  });
});
