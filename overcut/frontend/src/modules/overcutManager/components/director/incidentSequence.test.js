/**
 * INC-6 (docs/manager/INCIDENTS.md §1 «Presentación», §5 «Realización», §6; docs/manager/TV-DIRECTOR.md): the director's
 * incident sequence. RF-3D-04 (cameras: live cut, replay angles, garage), RF-SIM-10 (the safety car follows the incident),
 * RF-WKD-07 (the replay of the moment), RNF-05 (deterministic: the same race and seed film the same), RNF-07 (all of it in
 * broadcast.json sequences.incident with its schema).
 *
 *   - which incidents count: a hard impact, a spin or off of a front-runner or of your car, a failure, a lost part, a
 *     car that comes to rest crashed, your retirement; none without a race time or too old
 *   - live: cut to the camera covering the place, the incident car the subject, at least the cut rhythm's minimum in
 *     real seconds and while the car slides or stops; then the replay it asks for; then the team's garage; then back
 *   - no ping-pong: a gap after each sequence and a cooldown per car
 *   - priorities: under the start script and the followed car's pit stop; the safety car's deployment waits for it
 */

import fs from "fs";
import path from "path";
import Ajv from "ajv";
import schema from "../../engine/packs/schema/broadcast.schema.json";
import broadcast from "../../data/balance/broadcast.json";
import { directorState, shotClassOf } from "./directorState";
import { INCIDENT_SEQ, garageShotLength, incidentCamera, incidentCandidates, incidentReplayConfig, stepIncident } from "./incidentSequence";
import { createReplayBuffer, planReplay, recordReplay, tracksideFor } from "../replay/replayBuffer";
import { isTopCut } from "../../three/cutPacing";

const SEQ = broadcast.sequences.incident;
const RIG = [
  { id: "braking-0", type: "braking", from: 0.0, to: 0.2, priority: 3 },
  { id: "corner-1", type: "corner", from: 0.15, to: 0.45, priority: 2 },
  { id: "highWide-1", type: "highWide", from: 0.2, to: 0.5, priority: 1 },
  { id: "straight-2", type: "straight", from: 0.4, to: 0.8, priority: 1 },
  { id: "grandstand-3", type: "grandstand", from: 0.75, to: 1.0, priority: 2 },
];

/** Ten cars on lap 5, c3 the player's; `motion` per car id (§3.1). */
const rowsOf = (motion = {}) =>
  Array.from({ length: 10 }, (_, i) => ({
    car: { id: `c${i}`, isUser: i === 3 },
    position: i + 1,
    interval: i ? 2.5 : undefined,
    lapsDown: 0,
    out: motion[`c${i}`] === 4,
    pose: { progress: 5.3 - 0.01 * i, inPit: false, motion: motion[`c${i}`] ?? 0 },
  }));

/**
 * Runs the sequence at 10 Hz of race time with the wall clock at `x` × race time (the playback speed), from t0 to t1.
 * `world(t)` → { events, motion, replay, sc }. Returns every state and the phase changes.
 */
const run = ({ from = 0, to = 40, x = 1, seed = 7, world, userIds = ["c3"], rig = RIG, year = 2024 }) => {
  let state = null;
  const phases = [];
  const states = [];
  for (let k = Math.round(from * 10); k < to * 10; k += 1) {
    const tau = k / 10;
    const w = world(tau, state);
    state = stepIncident(state, { events: w.events || [], rows: rowsOf(w.motion || {}), tau, now: tau / x, seed, userIds, replay: w.replay || null, sc: w.sc || null, year, blocked: Boolean(w.blocked), rig });
    states.push(state);
    const last = phases[phases.length - 1];
    const phase = state.active ? state.phase : null;
    if (!last || last.phase !== phase) phases.push({ phase, tau, carId: state.carId });
  }
  return { phases, states, last: state };
};

describe("broadcast.json sequences.incident (RNF-07)", () => {
  test("the whole file passes its schema with the incident sequence, its class and its top cut", () => {
    const validate = new Ajv({ allErrors: true, strict: true }).compile(schema);
    expect(validate(broadcast)).toBe(true);
    expect(SEQ.status).toBe("pending");
    expect(INCIDENT_SEQ).toBe(SEQ);
    expect(shotClassOf({ shotKind: "incident" })).toBe("pitSeq");
    expect(broadcast.directorPriorities.ownIncidentTriggers).toContain("incident");
    expect(isTopCut("incident")).toBe(true);
  });

  test("its timings keep the cut rhythm of TV-DIRECTOR.md and fit the replay buffer", () => {
    expect(SEQ.live.minRealSec).toBeGreaterThanOrEqual(broadcast.zonesPolicy.pacing.minShotSec);
    expect(SEQ.live.maxRealSec).toBeLessThanOrEqual(broadcast.zonesPolicy.pacing.maxShotSec);
    // The replay window (preSec before the event) must still be in the buffer when the live shot ends.
    expect(SEQ.live.maxSimSec + SEQ.replay.preSec).toBeLessThanOrEqual(broadcast.replay.bufferSec);
    expect(SEQ.replay.angles.min).toBeGreaterThanOrEqual(2);
    expect(SEQ.replay.angles.max).toBeLessThanOrEqual(3);
    expect(SEQ.replay.angles.minSec).toBeGreaterThanOrEqual(3);
    expect(SEQ.garage.maxRealSec).toBeGreaterThanOrEqual(SEQ.garage.minRealSec);
    expect(broadcast.pitRig.cams.some((cam) => cam.id === SEQ.garage.cam)).toBe(true);
    SEQ.replay.angleTypes.forEach((type) => expect(broadcast.rigTemplate.types.some((entry) => entry.type === type)).toBe(true));
  });
});

describe("which incidents count (incidentCandidates)", () => {
  const at = 10;
  const tau = 11;
  test("a hard impact counts, a brush does not; the score ranks it over a rival's spin", () => {
    const events = [
      { type: "impact", carId: "c7", kind: "wall", severity: SEQ.relevance.impactMinSeverity + 0.2, at },
      { type: "impact", carId: "c8", kind: "wall", severity: SEQ.relevance.impactMinSeverity / 2, at },
      { type: "mistake", kind: "spin", carId: "c1", at },
    ];
    const found = incidentCandidates({ events, rows: rowsOf(), tau, userIds: ["c3"] });
    expect(found.map((c) => c.carId)).toEqual(["c7", "c1"]);
    expect(found[0].type).toBe("impact");
  });

  test("a spin or an off only at the front or for your car; a lock-up never", () => {
    const events = [
      { type: "mistake", kind: "spin", carId: "c9", at },
      { type: "mistake", kind: "wide", carId: "c3", at },
      { type: "mistake", kind: "lockup", carId: "c0", at },
    ];
    expect(incidentCandidates({ events, rows: rowsOf(), tau, userIds: ["c3"] }).map((c) => c.carId)).toEqual(["c3"]);
  });

  test("failures of the front-runners and yours, lost parts of anyone, your retirement", () => {
    const events = [
      { type: "failure", carId: "c2", component: "cooling", smoke: 2, phase: "symptom", at },
      { type: "failure", carId: "c9", component: "cooling", smoke: 2, phase: "symptom", at },
      { type: "partLost", carId: "c9", part: "frontWing", at },
      { type: "dnf", carId: "c3", reason: "accident", at },
      { type: "dnf", carId: "c8", reason: "accident", at },
    ];
    const found = incidentCandidates({ events, rows: rowsOf(), tau, userIds: ["c3"] });
    expect(found.map((c) => `${c.type}:${c.carId}`).sort()).toEqual(["dnf:c3", "failure:c2", "partLost:c9"]);
    expect(found[0]).toMatchObject({ type: "dnf", carId: "c3", user: true });
  });

  test("the trail's motion: a car that starts to slide (front or yours) or comes to rest crashed", () => {
    const found = incidentCandidates({ events: [], rows: rowsOf({ c2: 1, c8: 1, c9: 4 }), tau, userIds: ["c3"], motions: { c2: 0, c8: 0, c9: 1 } });
    expect(found.map((c) => `${c.type}:${c.carId}`)).toEqual(["crashed:c9", "spin:c2"]);
    // Still sliding (seen the step before): no new incident.
    expect(incidentCandidates({ events: [], rows: rowsOf({ c2: 1 }), tau, motions: { c2: 1 } })).toEqual([]);
  });

  test("nothing without a race time (the quick mode), from the future, or older than maxLagSec", () => {
    const hard = { type: "impact", carId: "c1", kind: "wall", severity: 0.9 };
    expect(incidentCandidates({ events: [{ ...hard }], rows: rowsOf(), tau })).toEqual([]);
    expect(incidentCandidates({ events: [{ ...hard, at: tau + 1 }], rows: rowsOf(), tau })).toEqual([]);
    expect(incidentCandidates({ events: [{ ...hard, at: tau - SEQ.relevance.maxLagSec - 0.1 }], rows: rowsOf(), tau })).toEqual([]);
  });
});

describe("the sequence (stepIncident): live → replay → garage → back", () => {
  // c1 spins at 10 s, slides until 14 s, is stopped until 15 s, then drives on; your replay runs from 20 to 32 s.
  const spin = ({ replayFrom = null, replayTo = null } = {}) => (tau, state) => ({
    events: tau >= 10 ? [{ type: "mistake", kind: "spin", carId: "c1", at: 10 }] : [],
    motion: tau >= 10 && tau < 14 ? { c1: 1 } : tau >= 14 && tau < 15 ? { c1: 3 } : {},
    replay: state?.phase === "replay" && replayFrom !== null && tau >= replayFrom && tau < replayTo ? { trigger: "incident", at: 10 } : null,
  });

  test("cuts live to the camera covering the place, holds while the car slides and stops, then asks for its replay", () => {
    const { phases, states } = run({ world: spin(), to: 18 });
    expect(phases[1]).toMatchObject({ phase: "live", tau: 10, carId: "c1" });
    const live = states.find((s) => s.phase === "live");
    expect(live.cam).toBe(incidentCamera(RIG, 5.3 - 0.01, 7).id);
    // At ×1 the car is back on the road at 15 s, past the 4.5 s minimum: the replay is asked for then.
    const replay = phases.find((p) => p.phase === "replay");
    expect(replay.tau).toBeCloseTo(15, 5);
    expect(states.find((s) => s.phase === "replay").request).toEqual({ key: live.key, trigger: "incident", type: "spin", carId: "c1", otherId: null, at: 10 });
  });

  test("never shorter than the cut rhythm's minimum in real seconds: at ×4 the live shot outlasts the slide", () => {
    const { phases } = run({ world: spin(), x: 4, to: 40 });
    const live = phases.find((p) => p.phase === "live");
    const next = phases[phases.indexOf(live) + 1];
    expect((next.tau - live.tau) / 4).toBeGreaterThanOrEqual(SEQ.live.minRealSec - 1e-9);
  });

  test("a car still sliding is held, but never past maxSimSec of race (the replay must fit the buffer)", () => {
    const stuck = (tau) => ({ events: tau >= 10 ? [{ type: "impact", carId: "c1", kind: "wall", severity: 0.8, at: 10 }] : [], motion: tau >= 10 ? { c1: 2 } : {} });
    const { phases } = run({ world: stuck, to: 40 });
    const live = phases.find((p) => p.phase === "live");
    const next = phases[phases.indexOf(live) + 1];
    expect(next.tau - live.tau).toBeCloseTo(Math.min(SEQ.live.maxSimSec, SEQ.live.maxRealSec), 5);
  });

  test("waits for its replay while it runs, then the team's garage for a front-runner, then back to the TV", () => {
    const { phases, states } = run({ world: spin({ replayFrom: 15.2, replayTo: 27 }), to: 60 });
    expect(phases.map((p) => p.phase)).toEqual([null, "live", "replay", "garage", null]);
    const garage = phases.find((p) => p.phase === "garage");
    expect(garage.tau).toBeCloseTo(27, 5);
    const dur = states.find((s) => s.phase === "garage").dur;
    expect(dur).toBeGreaterThanOrEqual(SEQ.garage.minRealSec);
    expect(dur).toBeLessThanOrEqual(SEQ.garage.maxRealSec);
    expect(phases[4].tau - garage.tau).toBeCloseTo(Math.ceil(dur * 10) / 10, 5);
    expect(states.find((s) => s.phase === "garage").cam).toBe(SEQ.garage.cam);
  });

  test("a replay that never comes (2D, a full buffer gap) is waited for waitRealSec only", () => {
    const { phases } = run({ world: spin(), to: 40 });
    const replay = phases.find((p) => p.phase === "replay");
    const next = phases[phases.indexOf(replay) + 1];
    expect(next.phase).toBe("garage");
    expect(next.tau - replay.tau).toBeCloseTo(SEQ.replay.waitRealSec, 5);
  });

  test("no garage for a car outside the scope, nor when the safety car is out (it follows at once)", () => {
    const back = (tau) => ({ events: tau >= 10 ? [{ type: "impact", carId: "c8", kind: "wall", severity: 0.9, at: 10 }] : [], motion: tau >= 10 && tau < 12 ? { c8: 1 } : {} });
    expect(run({ world: back, to: 40 }).phases.map((p) => p.phase)).toEqual([null, "live", "replay", null]);
    const withSc = (tau, state) => ({ ...spin()(tau, state), sc: tau >= 12 ? { phase: "DEPLOYED", s: 0.3, v: 40, lap: 5, lightsOn: true } : null });
    expect(run({ world: withSc, to: 40 }).phases.map((p) => p.phase)).toEqual([null, "live", "replay", null]);
  });

  test("no ping-pong: a gap of real seconds after a sequence and a cooldown per car", () => {
    // c1 spins at 10 s and again at 21 s (inside its cooldown); c2 hits the wall at 25 s, about when the first sequence ends.
    const world = (tau) => ({
      events: [
        ...(tau >= 10 ? [{ type: "mistake", kind: "spin", carId: "c1", at: 10 }] : []),
        ...(tau >= 21 ? [{ type: "mistake", kind: "spin", carId: "c1", at: 21 }] : []),
        ...(tau >= 25 ? [{ type: "impact", carId: "c2", kind: "wall", severity: 0.7, at: 25 }] : []),
      ],
      motion: tau >= 10 && tau < 12 ? { c1: 1 } : {},
    });
    const { phases } = run({ world, to: 60 });
    const starts = phases.filter((p) => p.phase === "live");
    expect(starts.map((p) => p.carId)).toEqual(["c1", "c2"]);
    const firstEnd = phases.find((p, i) => i > 0 && p.phase === null && p.tau > 10);
    expect(starts[1].tau - firstEnd.tau).toBeGreaterThanOrEqual(SEQ.relevance.gapRealSec - 1e-9);
  });

  test("blocked by another sequence: nothing starts; an incident still recent when it ends is taken", () => {
    const world = (tau) => ({ events: tau >= 10 ? [{ type: "impact", carId: "c1", kind: "wall", severity: 0.9, at: 10 }] : [], blocked: tau < 12 });
    const { phases } = run({ world, to: 20 });
    expect(phases[1]).toMatchObject({ phase: "live", carId: "c1" });
    expect(phases[1].tau).toBeCloseTo(12, 5);
    const late = (tau) => ({ events: tau >= 10 ? [{ type: "impact", carId: "c1", kind: "wall", severity: 0.9, at: 10 }] : [], blocked: tau < 10 + SEQ.relevance.maxLagSec + 1 });
    expect(run({ world: late, to: 30 }).phases.map((p) => p.phase)).toEqual([null]);
  });

  test("deterministic (RNF-05): the same race and seed give the same states; the garage length is the seed's", () => {
    const a = run({ world: spin({ replayFrom: 15.2, replayTo: 27 }), to: 60, seed: 3 });
    const b = run({ world: spin({ replayFrom: 15.2, replayTo: 27 }), to: 60, seed: 3 });
    expect(JSON.stringify(a.states)).toBe(JSON.stringify(b.states));
    const lengths = new Set([1, 2, 3, 4, 5, 6].map((seed) => garageShotLength(SEQ, { seed, count: 1 })));
    expect(lengths.size).toBeGreaterThan(1);
    expect(garageShotLength(SEQ, { seed: 3, count: 1 })).toBe(garageShotLength(SEQ, { seed: 3, count: 1 }));
  });

  test("pure: the inputs are not touched", () => {
    const rows = rowsOf({ c1: 1 });
    const events = [{ type: "mistake", kind: "spin", carId: "c1", at: 1 }];
    const before = JSON.stringify({ rows, events });
    stepIncident(null, { events, rows, tau: 1.5, now: 1.5, seed: 1, rig: RIG });
    expect(JSON.stringify({ rows, events })).toBe(before);
  });

  test("no Math.random in the sequence (RNF-05)", () => {
    const text = fs.readFileSync(path.join(__dirname, "incidentSequence.js"), "utf8");
    expect(text).not.toMatch(/Math\.random/);
  });
});

describe("the replay of an incident (sequences.incident.replay on CAM-3's planReplay)", () => {
  const buffer = createReplayBuffer();
  for (let k = 0; k <= 240; k += 1) recordReplay(buffer, k / 10, ["c1"], (id, t) => ({ progress: 5.2 + t * 0.001, x: t, y: 0, heading: 0 }));
  const config = incidentReplayConfig();

  test("two or three angles of at least minSec, no onboard, the high trackside types, the one sting", () => {
    const plan = planReplay({ trigger: "incident", event: { type: "impact", carId: "c1" }, at: 12 }, buffer, { year: 2024, seed: 4, config });
    expect(plan.trigger).toBe("incident");
    expect(plan.angles.length).toBeGreaterThanOrEqual(SEQ.replay.angles.min);
    expect(plan.angles.length).toBeLessThanOrEqual(SEQ.replay.angles.max);
    plan.angles.forEach((angle) => {
      expect(angle.kind).toBe("trackside");
      expect(angle.to - angle.from).toBeGreaterThanOrEqual(SEQ.replay.angles.minSec - 1e-9);
      expect(angle.types).toEqual(SEQ.replay.angleTypes);
    });
    expect(plan.from).toBeCloseTo(12 - SEQ.replay.preSec, 5);
    expect(plan.to).toBeCloseTo(12 + SEQ.replay.postSec, 5);
    expect(plan.stingSec).toBe(broadcast.replay.stingSec);
  });

  test("tracksideFor keeps the preferred types where one covers the place, else any camera", () => {
    for (let slot = 0; slot < 6; slot += 1) expect(["highWide", "corner"]).toContain(tracksideFor(RIG, 0.3, slot, 1, SEQ.replay.angleTypes).type);
    expect(tracksideFor(RIG, 0.05, 0, 1, SEQ.replay.angleTypes).type).toBe("braking");
    // Without types, as before.
    expect(tracksideFor(RIG, 0.3, 0, 1)).toEqual(tracksideFor(RIG, 0.3, 0, 1, null));
  });
});

describe("directorState with the incident sequence (priorities)", () => {
  const rows = (motion = {}) => rowsOf(motion);
  const step = (prev, tau, extra = {}) => directorState("c3", rows(extra.motion), extra.events || [], RIG, { prev, now: tau, tau, seed: 2, year: 2024, userIds: ["c3"], ...(extra.sc !== undefined ? { sc: extra.sc } : {}), ...(extra.start ? { start: extra.start } : {}) });

  test("films the incident car on the camera covering it, then hands the focus back", () => {
    let shot = step(null, 5);
    expect(shot.shotKind).toBe("zone");
    expect(shot.subjectIds).toEqual(["c3"]);
    const crash = [{ type: "impact", carId: "c6", kind: "wall", severity: 0.9, at: 6 }];
    shot = step(shot, 6, { events: crash, motion: { c6: 1 } });
    expect(shot.shotKind).toBe("incident");
    expect(shot.subjectIds).toEqual(["c6"]);
    expect(shot.incidentShot).toMatchObject({ phase: "live", carId: "c6" });
    expect(shot.cameraId).toBe(incidentCamera(RIG, 5.3 - 0.06, 2).id);
    for (let tau = 6.1; tau < 30; tau += 0.1) shot = step(shot, tau, { events: crash });
    expect(shot.shotKind).not.toBe("incident");
    expect(shot.subjectIds[0]).toBe("c3");
  });

  test("the safety car sent out for the incident waits for it, then its deployment sequence runs", () => {
    const crash = [{ type: "impact", carId: "c1", kind: "wall", severity: 0.95, at: 6 }];
    const sc = (tau) => (tau >= 6.5 ? { phase: "DEPLOYED", s: 0.4, v: 40, lap: 5, lightsOn: true } : null);
    let shot = null;
    const kinds = [];
    for (let k = 50; k < 400; k += 1) {
      const tau = k / 10;
      shot = step(shot, tau, { events: tau >= 6 ? crash : [], motion: tau >= 6 && tau < 9 ? { c1: 1 } : {}, sc: sc(tau) });
      if (kinds[kinds.length - 1] !== shot.shotKind) kinds.push(shot.shotKind);
    }
    expect(kinds.slice(0, 3)).toEqual(["zone", "incident", "sc"]);
  });

  test("the start script keeps the air (the incident is not taken under it)", () => {
    const crash = [{ type: "impact", carId: "c1", kind: "wall", severity: 0.95, at: 0.5 }];
    const shot = step(null, 0.6, { events: crash, start: { phase: "out", lights: 0, lamps: 5 } });
    expect(shot.shotKind).not.toBe("incident");
  });
});

describe("the view draws it (source checks)", () => {
  const read = (rel) => fs.readFileSync(path.join(__dirname, rel), "utf8");
  test("Race3D films shotKind incident: the named trackside camera, the team's garage, paced as a top cut", () => {
    const text = read("../../three/Race3D.js");
    expect(text).toMatch(/director\?\.shotKind === "incident"/);
    expect(text).toMatch(/teamBoxOf\(circuit, focus\.item\?\.car\)/);
    expect(text).toMatch(/kind: "incident", draw: incidentDraw/);
  });
  test("LiveRace plays the sequence's replay with its own cut and holds the queued replays meanwhile", () => {
    const text = read("../LiveRace.js");
    expect(text).toMatch(/trigger: "incident"/);
    expect(text).toMatch(/config: INCIDENT_REPLAY/);
    expect(text).toMatch(/Boolean\(incidentNow\?\.active\)/);
  });
});
