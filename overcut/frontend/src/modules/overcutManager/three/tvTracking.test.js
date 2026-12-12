/** RF-3D-04, RNF-02/05, SRS §7.2. Follow the subject at render cadence. */
import * as THREE from "three";
import { followTv, frame } from "./cameras";
import { circuitFor } from "../engine/venue";
import { positionAt } from "../engine/trackData";
import calibrated from "../data/splines.json";

const circuit = circuitFor({ name: "Bahrain Grand Prix", circuit: "bahrain", layoutId: "bahrain-1" }, 2014);
const tower = { id: "straight", type: "longLens", x: 0, y: 6, z: 90, width: 36 };
const focus = { x: 0, z: 0, heading: 0, speed: 80, share: 0.02, item: { car: { id: "a" } } };
const lens = () => ({ pos: new THREE.Vector3(), look: new THREE.Vector3() });

it.each([1, 2, 4])("holds horizontal framing on a straight with irregular frames at ×%i", (rate) => {
  const cam = lens();
  const state = { lockCam: tower, aspect: 16 / 9 };
  let x = -70;
  for (const dt of [0.016, 0.008, 0.052, 0.012, 0.032, 0.1, 0, 0.016]) {
    const h = dt * rate;
    x += focus.speed * h;
    const car = { ...focus, x };
    const shot = frame("tv", car, circuit, [tower], state, dt);
    const fov = followTv(cam, shot, car, h);
    expect(cam.look.x).toBeCloseTo(shot.look.x, 6);
    expect(fov).toBeCloseTo(shot.fov, 6);
  }
});

it.each(Object.entries(calibrated.splines))("%s: lateral TV tracks the displayed car across the lap seam", (id, spline) => {
  const track = circuitFor({ name: "Grand Prix", layoutId: spline.layoutId }, spline.validFrom);
  expect(track.splineId).toBe(id);
  const cam = lens();
  const moving = { ...tower, type: "lateralTrack", moving: true, side: 1, dist: 30, lagM: 2 };
  const state = { lockCam: moving, aspect: 16 / 9 };
  let s = -6;
  for (const dt of [0.016, 0.04, 0.008, 0.05, 0.025, 0.01]) {
    s += dt * focus.speed;
    const share = 1 + s / track.length;
    const p = positionAt(track, share, 0);
    const car = { ...focus, x: p.x, z: p.y, heading: p.heading, share };
    const shot = frame("tv", car, track, [moving], state, dt);
    expect(Number.isFinite(followTv(cam, shot, car, dt))).toBe(true);
    expect(cam.look.distanceTo(shot.look)).toBeLessThan(1);
  }
});

it("eases a rival into the picture, holds on pause and resets on a cut", () => {
  const cam = lens();
  const state = { lockCam: tower, aspect: 16 / 9 };
  const initial = frame("tv", focus, circuit, [tower], state, 0.016);
  followTv(cam, initial, focus, 0.016);
  const pair = frame("tv", { ...focus, rival: { x: 24, z: 0 } }, circuit, [tower], state, 0.016);
  followTv(cam, pair, focus, 0.016);
  expect(cam.look.x).toBeGreaterThan(initial.look.x);
  expect(cam.look.x).toBeLessThan(pair.look.x);
  const held = cam.look.clone();
  followTv(cam, pair, focus, 0);
  expect(cam.look.distanceTo(held)).toBeLessThan(1e-8);
  followTv(cam, { ...pair, snap: true }, focus, 0.016);
  expect(cam.look.equals(pair.look)).toBe(true);
});
