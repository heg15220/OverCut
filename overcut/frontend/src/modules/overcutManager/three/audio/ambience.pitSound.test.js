/**
 * wp/pit-sound-fix (07/12/2026; RF-SIM-12, RF-3D-04, RNF-02, RNF-05, RNF-07): the box's sound on the engine's stop
 * plan. Each wheel's two gun hits on its own window of `stopPlan.events` (the view's instants), the retry of the wheel
 * that erred, the jacks and the car dropping, the refuel hose only in the eras with refuelling (rules.refuelling: the
 * plan has no refuel stage otherwise), no guns on a fuel-only stop (plan.tyres false), each gun on its own corner and
 * noise, the revs for the release, and the race clock at any speed: no pile-up at ×16, nothing from a stop the clock
 * skipped past, nothing lost or doubled across a pause.
 */

import Ajv from "ajv";
import audioData from "../../data/balance/audio.json";
import schema from "../../engine/packs/schema/audio.schema.json";
import { planStop, stopEvents } from "../../engine/sim/pitStop";
import { rulesFor } from "../../engine/rules";
import { createStream } from "../../../overcutTrayectoria/engine/rng";
import {
  STOP_EVENT_KINDS, createAmbience, createPitSoundState, idleGainOf, pitEventTime, pitShotPlace, pitSoundStep, pitUnhear, releaseRevsOf, stopSoundEvents,
} from "./ambience";
import { distanceGain } from "./mixer";
import { createRaceAudio } from "./index";
import { engineSpecFor } from "./engineSynth";

const AMB = audioData.ambience;
const SHOTS = AMB.pit.events.shots;
const FRAME = 1 / 60;
const WHEELS = ["fl", "fr", "rl", "rr"];

/** What raceSession hands the view (engine/sim/stepRace.js stopPlanOf), from a planStop draw. */
const stopPlanFrom = (plan, { tyres = true } = {}) => {
  const wheelStage = plan.stages.find((s) => s.stage === "wheels");
  let mistake = null;
  if (plan.mistake) {
    const longest = wheelStage ? wheelStage.wheels.reduce((best, c) => (!best || c.duration > best.duration ? c : best), null) : null;
    mistake = { ...plan.mistake, wheel: plan.mistake.stage === "wheels" && longest ? longest.wheel : null };
  }
  return { stages: plan.stages, wheels: wheelStage ? wheelStage.wheels : [], mistake, tyres, stationary: plan.stationary, events: stopEvents(plan) };
};
const drawPlan = (year, seed, opts = {}) => planStop({ rules: rulesFor(year), crew: 60, tyres: true, stream: createStream(seed), ...opts });

/** The first seed whose stop errs on the wheels (a weak crew errs more often). */
const wheelMistakePlan = (year = 2024) => {
  for (let k = 0; k < 20000; k += 1) {
    const plan = drawPlan(year, `retry-${k}`, { crew: 0 });
    if (plan.mistake && plan.mistake.stage === "wheels") return plan;
  }
  throw new Error("no wheel mistake drawn");
};

// ------------------------------------------------------------------ mocked Web Audio (as audioC3.test.js)
const param = (value = 0) => ({ value, setTargetAtTime: jest.fn(), setValueAtTime: jest.fn(), linearRampToValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn(), cancelScheduledValues: jest.fn() });
const node = (extra = {}) => ({ connect: jest.fn((target) => target), disconnect: jest.fn(), start: jest.fn(), stop: jest.fn(), ...extra });
class FakeContext {
  constructor() {
    this.currentTime = 0;
    this.sampleRate = 8000;
    this.state = "running";
    this.destination = node();
    this.listener = { positionX: param(), positionY: param(), positionZ: param(), forwardX: param(), forwardY: param(), forwardZ: param(), upX: param(), upY: param(), upZ: param() };
    this.oscillators = [];
    this.sources = [];
    this.panners = [];
    FakeContext.last = this;
  }
  createGain() {
    return node({ gain: param(1) });
  }
  createBiquadFilter() {
    return node({ frequency: param(), Q: param(), gain: param() });
  }
  createWaveShaper() {
    return node({ curve: null, oversample: "none" });
  }
  createOscillator() {
    const osc = node({ frequency: param(), setPeriodicWave: jest.fn() });
    this.oscillators.push(osc);
    return osc;
  }
  createBufferSource() {
    const src = node({ buffer: null, loop: false, playbackRate: param(1) });
    this.sources.push(src);
    return src;
  }
  createBuffer(channels, length) {
    const data = new Float32Array(length);
    return { getChannelData: () => data, duration: length / this.sampleRate };
  }
  createPeriodicWave() {
    return {};
  }
  createPanner() {
    return node({ positionX: param(), positionY: param(), positionZ: param() });
  }
  createStereoPanner() {
    const panner = node({ pan: param(0) });
    this.panners.push(panner);
    return panner;
  }
  createDelay() {
    return node({ delayTime: param() });
  }
  createDynamicsCompressor() {
    return node({ threshold: param(), knee: param(), ratio: param() });
  }
  createChannelMerger() {
    return node();
  }
  createChannelSplitter() {
    return node();
  }
  resume() {
    return Promise.resolve();
  }
  suspend() {
    return Promise.resolve();
  }
  close() {
    this.state = "closed";
    return Promise.resolve();
  }
}

afterEach(() => {
  delete window.AudioContext;
});

/** Oscillators one shot of `kind` starts (createAmbience pitShot): a gun's hammer and whine, a thump's sine. */
const oscillatorsOf = (kind) => {
  const shot = SHOTS[kind];
  if (shot.type === "gun") return 1 + (shot.whineHz && shot.whineGain > 0 ? 1 : 0);
  return shot.type === "thump" ? 1 : 0;
};

describe("data (RNF-07)", () => {
  test("audio.json passes its schema with the new shots, the corners and the release revs", () => {
    const validate = new Ajv({ allErrors: true, strict: true }).compile(schema);
    expect(validate(audioData) ? null : validate.errors).toBeNull();
    WHEELS.forEach((wheel) => expect(AMB.pit.events.wheels.corners[wheel]).toBeDefined());
    // The four corners do not share one timbre.
    expect(new Set(WHEELS.map((w) => AMB.pit.events.wheels.corners[w].detune)).size).toBe(4);
    expect(AMB.pit.events.mutedViews).toContain("fastForward");
  });
});

describe("stopSoundEvents: one source of truth with the engine's plan (RF-SIM-12)", () => {
  test("every wheel sounds in its own window: gunOff at its start, gunOn at its end, at stopEvents' instants", () => {
    [2005, 2012, 2024].forEach((year) => {
      const plan = stopPlanFrom(drawPlan(year, `own-${year}`));
      const events = stopSoundEvents(plan);
      // The engine's events are all there, unchanged.
      expect(events.filter((e) => STOP_EVENT_KINDS.includes(e.kind))).toEqual(plan.events);
      plan.wheels.forEach((corner) => {
        expect(events.find((e) => e.kind === "gunOff" && e.wheel === corner.wheel).t).toBe(corner.start);
        expect(events.find((e) => e.kind === "gunOn" && e.wheel === corner.wheel).t).toBeCloseTo(corner.start + corner.duration, 12);
      });
      // Near-simultaneous but not identical: the four tighten at four different instants.
      expect(new Set(plan.wheels.map((c) => c.start + c.duration)).size).toBe(4);
      // The car drops at the end of jackDown, before the release.
      const jackDown = plan.stages.find((s) => s.stage === "jackDown");
      const drop = events.find((e) => e.kind === "carDrop");
      expect(drop.t).toBeCloseTo(jackDown.start + jackDown.duration, 12);
      expect(drop.t).toBeLessThanOrEqual(events.find((e) => e.kind === "release").t + 1e-12);
      // Sorted by time.
      events.forEach((e, k) => k && expect(e.t).toBeGreaterThanOrEqual(events[k - 1].t));
    });
  });

  test("a wheel that errs sounds its failed tighten at gunOn − delay and the real one at the end; the others do not retry", () => {
    const plan = stopPlanFrom(wheelMistakePlan());
    const events = stopSoundEvents(plan);
    const retries = events.filter((e) => e.kind === "gunRetry");
    expect(retries).toHaveLength(1);
    const wheel = plan.mistake.wheel;
    expect(retries[0].wheel).toBe(wheel);
    const on = events.find((e) => e.kind === "gunOn" && e.wheel === wheel);
    expect(retries[0].t).toBeCloseTo(on.t - plan.mistake.delay, 12);
    expect(retries[0].t).toBeGreaterThan(events.find((e) => e.kind === "gunOff" && e.wheel === wheel).t);
    // Without the wheel named (an older trail), the slowest corner is the one that erred.
    const unnamed = stopSoundEvents({ ...plan, mistake: { ...plan.mistake, wheel: null } });
    expect(unnamed.find((e) => e.kind === "gunRetry").wheel).toBe(wheel);
  });

  test("the refuel hose only in the eras with refuelling (rules.refuelling); none outside them", () => {
    const refuelYears = [1994, 2005, 2009];
    const dryYears = [1990, 2010, 2012, 2024];
    refuelYears.forEach((year) => {
      expect(rulesFor(year).refuelling).toBe(true);
      const plan = stopPlanFrom(drawPlan(year, `fuel-${year}`, { refuelLaps: 20 }));
      const refuel = plan.stages.find((s) => s.stage === "refuel");
      const events = stopSoundEvents(plan);
      const on = events.find((e) => e.kind === "refuelOn");
      expect(on.t).toBe(refuel.start);
      expect(on.duration).toBe(refuel.duration);
      expect(events.find((e) => e.kind === "refuelOff").t).toBeCloseTo(refuel.start + refuel.duration, 12);
    });
    dryYears.forEach((year) => {
      expect(Boolean(rulesFor(year).refuelling)).toBe(false);
      const events = stopSoundEvents(stopPlanFrom(drawPlan(year, `dry-${year}`, { refuelLaps: 20 })));
      expect(events.some((e) => e.kind.startsWith("refuel"))).toBe(false);
    });
  });

  test("a stop without tyres (plan.tyres false, fuel only: 2005) has no guns, no jacks and no drop", () => {
    const plan = stopPlanFrom(drawPlan(2005, "fuel-only", { tyres: false, refuelLaps: 15 }), { tyres: false });
    const kinds = stopSoundEvents(plan).map((e) => e.kind);
    ["gunOff", "gunOn", "gunRetry", "jackUp", "jackDown", "carDrop"].forEach((kind) => expect(kinds).not.toContain(kind));
    expect(kinds).toEqual(["refuelOn", "refuelOff", "release"]);
  });
});

describe("where each gun sits for the ear (RF-3D-04)", () => {
  test("on board the left wheels pan left and the right wheels right; far away the box is quiet", () => {
    const car = { x: 100, y: 50, heading: 0.7 };
    const onboard = { x: car.x, y: car.y, z: 1 };
    const pan = (wheel) => pitShotPlace(car, wheel, onboard, car.heading).pan;
    expect(pan("fl")).toBeLessThan(0);
    expect(pan("rl")).toBeLessThan(0);
    expect(pan("fr")).toBeGreaterThan(0);
    expect(pan("rr")).toBeGreaterThan(0);
    WHEELS.forEach((wheel) => expect(Math.abs(pan(wheel))).toBeLessThanOrEqual(AMB.pit.events.wheels.panWidth));
    // The helicopter (140 m up) hears the same stop much quieter than the box camera a few metres away.
    const heli = pitShotPlace(car, "fl", { x: car.x + 30, y: car.y, z: 140 }, 0);
    const boxCam = pitShotPlace(car, "fl", { x: car.x + 4, y: car.y + 3, z: 1.5 }, 0);
    expect(distanceGain(heli.metres)).toBeLessThan(distanceGain(boxCam.metres) / 4);
    expect(pitShotPlace(car, null, onboard, car.heading).pan).toBe(0);
  });

  test("the four guns read the noise at four places and start four detuned voices (no doubled gun in phase)", () => {
    const ctx = new FakeContext();
    const amb = createAmbience(ctx, node(), ctx.createBuffer(1, 16000));
    const before = ctx.sources.length;
    WHEELS.forEach((wheel) => amb.pitShot("gunOff", 1, 1, { wheel, pan: 0.3 }));
    const reads = ctx.sources.slice(before).map((src) => src.start.mock.calls[0][1]);
    expect(new Set(reads).size).toBe(4);
    expect(ctx.panners).toHaveLength(4);
  });
});

describe("the revs for the release (RF-SIM-12)", () => {
  const spec = engineSpecFor(2024, { formula: "1.6 V6 turbo hybrid" });
  test("idle in the box until the car drops off the jacks, then up to launchShare of the launch revs", () => {
    const plan = stopPlanFrom(drawPlan(2024, "revs"));
    const drop = stopSoundEvents(plan).find((e) => e.kind === "carDrop").t;
    const R = AMB.pit.releaseRevs;
    expect(releaseRevsOf(spec, { pitPhase: "STATIONARY", stopT: drop - 0.05, stopPlan: plan })).toBeNull();
    const full = releaseRevsOf(spec, { pitPhase: "STATIONARY", stopT: drop + R.riseSec, stopPlan: plan });
    expect(full.rpm).toBeCloseTo(Math.min(spec.revLimit, spec.launchRpm * R.launchShare), 6);
    expect(full.share).toBe(1);
    expect(idleGainOf({ pitPhase: "STATIONARY" }, AMB.pit, full.share)).toBe(1);
    expect(releaseRevsOf(spec, { pitPhase: "LIMITER", stopT: drop + 1, stopPlan: plan })).toBeNull();
    // Without jacks (fuel only) the revs rise riseSec before the release.
    const fuel = stopPlanFrom(drawPlan(2005, "revs-fuel", { tyres: false, refuelLaps: 15 }), { tyres: false });
    const spec05 = engineSpecFor(2005, null);
    expect(releaseRevsOf(spec05, { pitPhase: "STATIONARY", stopT: fuel.stationary - R.riseSec - 0.01, stopPlan: fuel })).toBeNull();
    expect(releaseRevsOf(spec05, { pitPhase: "STATIONARY", stopT: fuel.stationary - 0.001, stopPlan: fuel }).share).toBeGreaterThan(0.9);
  });
});

describe("the race clock at any speed (RF-CMD-04, RNF-05)", () => {
  const T0 = 500.0137;
  const plan = stopPlanFrom(drawPlan(2024, "clock"));
  const sound = stopSoundEvents(plan);
  const expectedOscillators = sound.reduce((sum, e) => sum + oscillatorsOf(e.kind), 0);
  const poseAt = (tau) => {
    const t = tau - T0;
    const inStop = t >= 0 && t < plan.stationary;
    return { x: 0, y: 0, heading: 0, v: inStop ? 0 : 20, inPit: true, pitPhase: inStop ? "STATIONARY" : t < 0 ? "BOX_APPROACH" : "RELEASE", pitStage: inStop ? "wheels" : null, stopT: inStop ? t : null, stopPlan: plan };
  };
  /** The same car on the track, no stop: what the controller sounds besides the box (a pause or skip cue on the ui bus). */
  const trackPose = (tau) => ({ x: (tau - T0) * 20, y: 0, heading: 0, v: 20, pitPhase: null, pitStage: null, stopT: null, stopPlan: null });
  /**
   * Runs the controller from `from` s before the stop to 2 s after it; `script(k, tau)` may return { playing, tau }.
   * `pose` is the car's pose at a race time (the stop by default).
   */
  const runController = (speed, script = () => ({}), { from = 1, pose = poseAt } = {}) => {
    window.AudioContext = FakeContext;
    const audio = createRaceAudio({ seed: "pit-clock", year: 2024 });
    audio.start();
    const ctx = FakeContext.last;
    const before = ctx.oscillators.length;
    let tau = T0 - from;
    let k = 0;
    while (tau < T0 + plan.stationary + 2 && k < 20000) {
      const step = script(k, tau) || {};
      if (Number.isFinite(step.tau)) tau = step.tau;
      const playing = step.playing !== false;
      ctx.currentTime = k * FRAME;
      audio.frame({ tau, playing, mode: "tcam", focusId: "c0", cars: [{ id: "c0", teamId: "t", pose: pose(tau) }], speed });
      if (playing) tau += FRAME * speed;
      k += 1;
    }
    const shots = ctx.oscillators.slice(before);
    audio.dispose();
    return { shots, ctx };
  };

  test("pure: every event once, each on the audio clock at its race time over the speed (×1, ×2, ×16)", () => {
    [1, 2, 16].forEach((speed) => {
      const memo = createPitSoundState();
      const heard = [];
      const rate = Math.max(1, speed);
      for (let tau = T0 - 1, now = 0; tau < T0 + plan.stationary + 2; tau += FRAME * speed, now += FRAME) {
        pitSoundStep(memo, "c0", poseAt(tau), tau, { lookahead: AMB.pit.events.lookaheadSec * rate, stale: AMB.pit.events.staleSec * rate }).forEach((e) => heard.push({ ...e, audio: pitEventTime(now, tau, e.at, speed) }));
      }
      expect(heard.map((e) => `${e.kind}:${e.wheel || ""}`).sort()).toEqual(sound.map((e) => `${e.kind}:${e.wheel || ""}`).sort());
      // The audio time of each event is (its race time − the start) / speed: the stop lasts stationary / speed.
      heard.forEach((e) => expect(Math.abs(e.audio - (e.at - (T0 - 1)) / speed)).toBeLessThanOrEqual(FRAME + 1e-9));
    });
  });

  test("×1 and ×2: the controller starts every shot once, each at its race time on the audio clock", () => {
    [1, 2].forEach((speed) => {
      const { shots } = runController(speed);
      expect(shots).toHaveLength(expectedOscillators);
      const starts = shots.map((osc) => osc.start.mock.calls[0][0]);
      sound.filter((e) => oscillatorsOf(e.kind) > 0).forEach((e) => {
        const audio = (T0 + e.t - (T0 - 1)) / speed;
        expect(starts.some((s) => Math.abs(s - audio) <= FRAME + 1e-6)).toBe(true);
      });
    });
  });

  test("×16: nothing piles up - the fast-forward uses the stop up silently", () => {
    const { shots } = runController(16);
    expect(shots).toHaveLength(0);
  });

  test("a pause neither loses nor doubles a shot, and cuts what was scheduled ahead", () => {
    const pauseAt = T0 + plan.wheels[0].start - 0.1;
    const pauseScript = () => {
      let pausedFrames = 0;
      return (k, tau) => {
        if (tau >= pauseAt && pausedFrames < 90) {
          pausedFrames += 1;
          return { playing: false };
        }
        return {};
      };
    };
    const { shots } = runController(1, pauseScript());
    const baseline = runController(1, pauseScript(), { pose: trackPose }).shots.length;
    // The guns scheduled just before the pause were cut (stop called before they could start) and sound again on resume.
    const cut = shots.filter((osc) => osc.stop.mock.calls.length > 1);
    expect(cut.length).toBeGreaterThan(0);
    expect(shots.length - cut.length - baseline).toBe(expectedOscillators);
  });

  test("a skip into the stop sounds only what lies ahead of the new time, never what it jumped past", () => {
    const into = T0 + plan.wheels[0].start + 0.05;
    // A skip is a jump of more than 3 race seconds (index.js `skipped`): from 4 s before the stop into its wheels.
    const skipScript = () => {
      let jumped = false;
      return (k, tau) => {
        if (!jumped && tau >= T0 - 3.9) {
          jumped = true;
          return { tau: into };
        }
        return {};
      };
    };
    const { shots } = runController(1, skipScript(), { from: 4 });
    const baseline = runController(1, skipScript(), { from: 4, pose: trackPose }).shots.length;
    const ahead = sound.filter((e) => T0 + e.t >= into).reduce((sum, e) => sum + oscillatorsOf(e.kind), 0);
    expect(ahead).toBeLessThan(expectedOscillators);
    expect(shots.length - baseline).toBe(ahead);
  });

  test("pitUnhear hands a cut shot out again", () => {
    const memo = createPitSoundState();
    const tau = T0 + plan.wheels[0].start - 0.1;
    const first = pitSoundStep(memo, "c0", poseAt(tau), tau);
    expect(first.some((e) => e.kind === "gunOff")).toBe(true);
    expect(pitSoundStep(memo, "c0", poseAt(tau), tau)).toEqual([]);
    first.forEach((e) => pitUnhear(memo, { carId: "c0", kind: e.kind, wheel: e.wheel }));
    expect(pitSoundStep(memo, "c0", poseAt(tau), tau)).toHaveLength(first.length);
  });

  test("the frame that sees the car gone still sounds the release it had not reached", () => {
    const memo = createPitSoundState();
    const before = T0 + plan.stationary - 0.6;
    pitSoundStep(memo, "c0", poseAt(before), before, { lookahead: 0.25 });
    const after = T0 + plan.stationary + 0.05;
    const late = pitSoundStep(memo, "c0", poseAt(after), after, { lookahead: 0.25 });
    expect(late.map((e) => e.kind)).toContain("release");
  });
});
