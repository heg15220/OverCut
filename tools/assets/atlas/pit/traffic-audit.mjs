/** RF-SIM-10/12/15, RF-3D-03/05, RNF-05/06/07, SRS §7.2.
 * Observe actual raceSession trails before assessing contacts with the
 * 2014 LOD0 footprints. A candidate is not a collision verdict.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { get, flags, out, sha } from "./project-audit.mjs";
const { liveCarAt } = await get("components/raceClock");
const { applyTick } = await get("engine/worker/raceClient");
const { pitBoxPoseOf, pitLanePose } = await get("three/pitLanePose");
const { angleBetween, drawnYawTarget, engineYawOf } = await get("three/drawnYaw");
const { onRacingLine } = await get("three/racingLine");
const { PHASE, PHASE_NAMES } = await get("engine/sim/pitLane");
const fps = 60,
  dt = 1 / fps;
const double = flags.includes("--double"),
  natural = flags.includes("--natural");
assert.ok(!(double && natural), "choose zero or one traffic scenario");
const scenario = double ? "double" : natural ? "natural" : "alternate";
const fields = ["car", "s", "x", "z", "yaw", "laneOffset", "phase", "speed", "queued", "box"];
function draw(entry, raw, c) {
  const pose = onRacingLine(c, raw);
  pitLanePose(entry, pose, { target: 0, blend: 1 - Math.exp(-1.6 * dt), atlas: c.pit?.atlas });
  const x = pose.x - Math.sin(pose.heading) * entry.lateral;
  const z = pose.y + Math.cos(pose.heading) * entry.lateral;
  if (!entry.last) entry.yaw = pose.heading;
  else {
    const dx = x - entry.last.x,
      dz = z - entry.last.z;
    const engineYaw = engineYawOf(pose);
    const align = !engineYaw && c.pit?.atlas && pose.inPit && pose.pitPhase === "STATIONARY";
    if (align || Math.hypot(dx, dz) > 0.05 || engineYaw) {
      const target = align ? pose.heading : drawnYawTarget(pose, Math.atan2(dz, dx));
      entry.yaw += angleBetween(entry.yaw, target) * (1 - Math.exp(-(engineYaw ? 40 : 14) * dt));
    }
  }
  entry.last = { x, z };
  entry.speed = pose.v;
  return { x, z, yaw: entry.yaw };
}

export function observeTraffic(session, mirror, state) {
  const sim = state._sim,
    circuit = sim.lane.circuit;
  const id = state.race.atlasId;
  const vehicles = state.cars.map((car, i) => ({
    i,
    driver: car.id,
    team: car.teamId,
    teamRef: car.teamRef || car.teamId,
    slot: car.boxSlot,
    garage: pitBoxPoseOf(circuit, car),
  }));
  const newEntry = () => ({ lateral: 0, pitLaneMode: null, last: null, speed: 0 });
  const entries = vehicles.map(newEntry);
  const samples = [],
    stops = [],
    seen = new Set(),
    waiting = new Map(),
    critical = [];
  const middle = PHASE.STATIONARY;
  const lastS = Array(vehicles.length).fill(null);
  const counters = {
    frames: 0,
    poses: 0,
    close: 0,
    observedStops: 0,
    servedAway: 0,
    observedQueue: 0,
    reverse: 0,
    simultaneousService: 0,
    blockedStation: 0,
    queueSamples: 0,
    queueBefore: 0,
    pulledForward: 0,
    bypassSamples: 0,
    unsafeGap: 0,
  };
  let cursor = -1;
  const columns = ["frame", ...fields.map((k) => "a_" + k), ...fields.map((k) => "b_" + k)];
  const advance = () => {
    const reply = session.handle({ type: "step", seconds: sim.dt });
    assert.equal(reply.type, "tick", reply.message);
    applyTick(mirror, reply);
    const shots = mirror.snapshots;
    if (shots.length < 2 || !reply.trail.length) return;
    const a = shots.at(-2),
      b = shots.at(-1);
    const motors = sim.lane.cars;
    const active = [];
    for (const v of vehicles) {
      const i = v.i;
      if (a.pit[i] || b.pit[i]) active.push(i);
      if (!b.pit[i]) continue;
      const key = i + ":" + motors.enteredAt[i];
      if (motors.phase[i] === PHASE.QUEUE) {
        counters.queueSamples++;
        if (!waiting.has(key)) waiting.set(key, { s: motors.s[i], clock: b.clock });
        if (motors.s[i] < v.garage.metres - 6) counters.queueBefore++;
      }
      if (motors.phase[i] === middle) {
        if (!seen.has(key)) {
          seen.add(key);
          const deviation = motors.s[i] - v.garage.metres;
          const queued = motors.queue[i] > 0;
          stops.push({
            i,
            clock: b.clock,
            entered: motors.enteredAt[i],
            s: motors.s[i],
            deviation,
            queue: motors.queue[i],
            stopFor: motors.stopFor[i],
            x: v.garage.x,
            z: v.garage.y,
          });
          counters.observedStops++;
          if (queued) {
            counters.observedQueue++;
            if (waiting.has(key) && waiting.get(key).s < motors.s[i] - 6) counters.pulledForward++;
          }
          if (Math.abs(deviation) > 0.1) counters.servedAway++;
        }
      }
    }
    if (!active.length) return;
    for (const i of active) {
      if (!b.pit[i]) continue;
      for (const j of active) {
        if (i >= j || !b.pit[j]) continue;
        const ds = Math.abs(motors.s[i] - motors.s[j]);
        const same = vehicles[i].team === vehicles[j].team;
        const aParked = motors.phase[i] === middle,
          bParked = motors.phase[j] === middle;
        if (same && aParked && bParked) counters.simultaneousService++;
        if (ds >= 6.5) continue;
        if (aParked !== bParked && !same) {
          counters.bypassSamples++;
          continue;
        }
        if (aParked || bParked) counters.blockedStation++;
        counters.unsafeGap++;
        if (critical.length < 30)
          critical.push({
            clock: b.clock,
            i,
            j,
            s: [motors.s[i], motors.s[j]],
            phase: [motors.phase[i], motors.phase[j]],
          });
      }
    }
    const start = Math.max(cursor + 1, Math.floor(a.clock * fps) + 1);
    // Warm up the same heading and side carry as Race3D before each
    // entry. A previous pit exit can be a whole lap behind this one.
    for (const i of active) {
      if (a.pit[i] || !b.pit[i]) continue;
      entries[i] = newEntry();
      for (let frame = Math.max(1, start - fps); frame < start; frame++) {
        const pose = liveCarAt(mirror, mirror.cars[i], frame * dt, circuit, state.race.baseLap);
        if (!pose.gone) draw(entries[i], pose, circuit);
      }
    }
    for (let frame = start; frame <= Math.round(b.clock * fps); frame++) {
      const poses = [];
      counters.frames++;
      cursor = frame;
      for (const i of active) {
        const pose = liveCarAt(mirror, mirror.cars[i], frame * dt, circuit, state.race.baseLap);
        if (!pose.inPit || !Number.isFinite(pose.laneS)) {
          lastS[i] = null;
          if (!pose.gone) draw(entries[i], pose, circuit);
          continue;
        }
        const { x, z, yaw } = draw(entries[i], pose, circuit);
        if (lastS[i] !== null && pose.laneS < lastS[i] - 0.001) counters.reverse++;
        lastS[i] = pose.laneS;
        const row = [
          i,
          pose.laneS,
          x,
          z,
          yaw,
          pose.laneOffset || 0,
          PHASE[pose.pitPhase] ?? 0,
          pose.v || 0,
          motors.queue[i] > 0 ? 1 : 0,
          vehicles[i].garage.metres,
        ];
        for (const other of poses) {
          // Even at an arbitrary relative heading a pair of LOD0
          // envelopes cannot meet outside this conservative bound.
          const dx = other[2] - x,
            dz = other[3] - z;
          if (dx * dx + dz * dz > 49) continue;
          samples.push(frame, ...other, ...row);
          counters.close++;
        }
        poses.push(row);
        counters.poses++;
      }
    }
  };
  const close = () => {
    const binary = new Float64Array(samples);
    const report = {
      id,
      name: state.race.name,
      scenario,
      year: 2014,
      fps,
      columns,
      phases: PHASE_NAMES,
      vehicles,
      stops,
      counters,
      critical,
      width: circuit.pit.kind,
      sha: sha(binary),
      pitHash: state.race.atlasPit?.hash ?? null,
    };
    assert.equal(counters.close * columns.length, samples.length);
    writeFileSync(join(out, "traffic-" + id + ".f64"), binary);
    writeFileSync(join(out, "traffic-" + id + ".json"), JSON.stringify(report));
    return counters;
  };
  return { advance, close, scenario };
}
