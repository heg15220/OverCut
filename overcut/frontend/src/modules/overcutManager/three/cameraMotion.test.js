/** RF-3D-04/05, RF-WKD-02/03, RF-SIM-15, RF-CMD-04, RNF-02/05/07, SRS §7.2. */
import * as THREE from "three";
import { followTv, frame, onboardFor, onboardWobble, onboardsFor, shakeOffset } from "./cameras";
import { beginCameraFrame, presentShot, scriptTower } from "./cameraMotion";
import { followRamp, overheadTurn } from "./damping";
import data from "../data/balance/cameras.json";
import broadcast from "../data/balance/broadcast.json";

it("does not ping-pong between nearby towers in the middle of a scripted shot", () => {
  const state = {};
  const rig = [{ type: "highWide", x: 6, z: 0 }, { type: "highWide", x: 12, z: 0 }];
  const select = x => scriptTower(state, rig, "rig:highWide", { x, z: 0, heading: 0 });
  expect(select(0)).toBe(rig[0]);
  expect(select(8)).toBe(rig[0]);
  state.scriptTower = null;
  expect(select(8)).toBe(rig[1]);
});

const circuit = { length: 5100 };
const lens = () => ({ pos: new THREE.Vector3(), look: new THREE.Vector3() });
const driver = (x, heading = 0) => ({ x, y: 0, z: 8, heading, speed: 82, share: x / circuit.length, item: { car: { id: "car" } } });

it("keeps a visible substitute on both sides of brief cover in a locked shot (Singapore T1)", () => {
  const view = [180, 160, 140, 120];
  const anchor = { type: "highWide", x: 90, y: 12, z: 15, id: "anchor", view };
  const sub = { type: "braking", x: 68, y: 6, z: -16, id: "sub", view };
  const state = { lockCam: anchor, tvCam: sub, lockSub: { for: anchor, cam: sub } };
  const hold = broadcast.zonesPolicy.coverMinSec;
  const frameAt = (x, roof) => frame("tv", driver(x), circuit, [anchor, sub], state, 1 / 30, {
    heightAt: () => 0, field: { topNear: () => roof, sight: () => true },
  });
  for (const [i, roof] of [null, 8, null].entries()) {
    if (roof) state.coverSec = hold;
    const shot = frameAt(i * 2, roof);
    expect(shot.cameraId).toBe(sub.id);
    expect(shot.snap).toBe(false);
  }
});

it.each([0.25, 0.5, 1, 2, 4, 8, 16])("carries the chase camera through an uneven straight at ×%s", (scale) => {
  const view = lens();
  const state = {};
  let x = -440;
  for (const dt of [0, 0.008, 1 / 60, 0.052, 0.01, 0.1, 0.025, 0, 0.01]) {
    const h = dt * scale;
    x += 82 * h;
    const car = driver(x);
    state.simDt = h;
    const shot = frame("chase", car, circuit, [], state, dt);
    const fov = presentShot(view, shot, car, "chase", h);
    expect(fov).toBe(data.follow.chase.fovDeg);
    expect(x - view.pos.x).toBeCloseTo(data.follow.chase.back, 8);
    expect(view.look.x - x).toBeCloseTo(data.follow.chase.lookAhead, 8);
  }
});

it("integrates an angular ramp at 24–144 Hz, crossing the heading seam by the small arc", () => {
  const orbit = (hz) => {
    const cam = lens();
    const state = {};
    for (let i = 0; i <= hz; i += 1) {
      const t = i / hz;
      const car = driver(8 * t, Math.atan2(Math.sin(2.9 + t), Math.cos(2.9 + t)));
      const shot = frame("chase", car, circuit, [], state, 1 / hz);
      presentShot(cam, shot, car, "chase", 1 / hz);
      expect(Math.hypot(car.x - cam.pos.x, car.z - cam.pos.z)).toBeCloseTo(data.follow.chase.back, 8);
    }
    return cam.pos;
  };
  const expected = orbit(60);
  for (const hz of [24, 30, 90, 120, 144]) expect(orbit(hz).distanceTo(expected)).toBeLessThan(1e-8);
  expect(followRamp(2, 8, 0, 6, 0)).toBe(2);
});

it("tracks the SVG overhead at the same rate on all screens and resets on seek or change of car", () => {
  const turn = (hz) => {
    let pose;
    for (let i = 0; i <= hz; i++) {
      const t = i / hz;
      const yaw = 3 + t;
      pose = overheadTurn(pose, "a", 0, t, Math.atan2(Math.sin(yaw), Math.cos(yaw)));
    }
    return pose;
  };
  const last = turn(24);
  expect(last.yaw).toBeCloseTo(turn(144).yaw, 10);
  expect(last.yaw).toBeGreaterThan(Math.PI);
  expect(overheadTurn(last, "a", 0, 1, 0.1)).toBe(last);
  expect(overheadTurn(last, "b", 0, 1, -1).yaw).toBe(-1);
  expect(overheadTurn(last, "a", 1, 1.05, 0.3).yaw).toBe(0.3);
});

it("keeps the drone swing independent of frame rate and holds it during a pause", () => {
  const swing = (hz) => {
    const state = { simDt: 1 / hz };
    const car = { ...driver(0), turn: 0.6 };
    for (let i = 0; i < hz; i += 1) frame("drone", car, circuit, [], state, 1 / hz);
    const old = state.droneSide;
    state.simDt = 0;
    for (let i = 0; i < 10; i += 1) frame("drone", car, circuit, [], state, 1 / hz);
    expect(state.droneSide).toBe(old);
    return old;
  };
  expect(swing(30)).toBeCloseTo(swing(120), 9);
});

it("keeps a helicopter above an isolated gantry and follows under a long canopy", () => {
  let roof = null;
  const world = { heightAt: () => 0, field: { topNear: () => roof } };
  const state = {};
  const step = () => frame("heli", driver(37), circuit, [], state, 1 / 60, world);
  expect(step().held).toBe(true);
  roof = 5;
  expect(step().snap).toBe(false);
  roof = null;
  expect(step().snap).toBe(false);
  roof = 5;
  for (let i = 0; i < 120; i += 1) step();
  expect(step().boom).toBe(true);
});

it("damps TV pan and lens around the same point through braking without zoom pulses", () => {
  const cam = lens();
  const car = driver(0);
  const tower = { id: "left", type: "longLens", x: 65, z: 0, y: 5, width: 35 };
  const state = { lockCam: tower };
  const take = (speed) => {
    const shot = frame("tv", { ...car, speed }, circuit, [tower], state, 1 / 60);
    return followTv(cam, shot, car, 1 / 60);
  };
  const fov = take(90);
  for (const v of [10, 20, 35, 40, 0]) expect(take(v)).toBeCloseTo(fov, 8);
});

it("carries a pit pan but leaves the box fixed, with a clean cut to another car even while paused", () => {
  const cam = lens();
  const pit = (x, pan = true) => ({ pos: new THREE.Vector3(2, 3, 5), look: new THREE.Vector3(x, 1, 8), panWithCar: pan, fov: 34 });
  presentShot(cam, pit(0), driver(0), "pit", 0.01);
  presentShot(cam, pit(3), driver(3), "pit", 0.03);
  expect(cam.look.x).toBeCloseTo(3);
  expect(cam.pos.x).toBe(2);
  presentShot(cam, pit(25, false), driver(3), "box", 0.01);
  presentShot(cam, pit(25, false), driver(6), "box", 0.03);
  expect(cam.look.x).toBe(25);
  presentShot(cam, { ...pit(90), fov: 58 }, driver(90), "other", 0);
  expect(cam.motion.fov).toBe(58);
  expect(cam.look.x).toBe(90);
});

it("resets old inertia only on a real discontinuity, not every replay frame or a normal ×16 frame", () => {
  const clip = {};
  const state = { cam: lens(), safetyPass: { reset: jest.fn() } };
  const tick = (t, plan = null, epoch = 0) => beginCameraFrame(state, t, 0.05, plan, epoch);
  expect(tick(25)).toEqual({ cut: true, elapsed: 0 });
  expect(tick(25.8).cut).toBe(false);
  expect(tick(25.8).elapsed).toBe(0);
  expect(tick(12, clip).cut).toBe(true);
  expect(tick(12.05, clip).cut).toBe(false);
  expect(tick(12.08, clip, 1).cut).toBe(true);
  expect(tick(11, clip, 1).cut).toBe(true);
  expect(tick(25.8, null, 1).cut).toBe(true);
  state.resumed = true;
  expect(tick(26, null, 1).cut).toBe(true);
  expect(state.safetyPass.reset).toHaveBeenCalledTimes(6);
});

it("keeps all rigid mounts locked through a pause, including historic and replay-only views", () => {
  const car = driver(0, 0.7);
  const cam = lens();
  const ids = new Set();
  for (let year = 1976; year <= 2026; year += 1) {
    for (const mode of onboardsFor(year, { replay: true })) {
      const state = { simDt: 0, year };
      const shot = frame(mode.id, car, circuit, [], state, 0);
      presentShot(cam, shot, car, mode.id, 0);
      expect(cam.pos.equals(shot.pos)).toBe(true);
      expect(cam.look.equals(shot.look)).toBe(true);
      ids.add(mode.id);
    }
  }
  expect(ids.size).toBe(data.onboard.length);
});

it("removes angular and linear vibration that would alias in accelerated footage", () => {
  const { shake } = onboardFor("tcam");
  const high = { ...shake, bob: null, head: null };
  const opts = { speed: 82, seed: 33, tSec: 8.53 };
  expect(onboardWobble(high, opts)).not.toEqual({ pitch: 0, yaw: 0, roll: 0 });
  expect(onboardWobble(high, { ...opts, step: 0.4 })).toEqual({ pitch: 0, yaw: 0, roll: 0 });
  expect(Math.abs(shakeOffset(onboardFor("nose").shake, 70, 21, 4, 0.1))).toBe(0);
});
