/** RF-SIM-15, RF-3D-04/05, RNF-05/07, SRS §7.2. */
import { createReplayBuffer, recordReplay, replayPoseAt } from "./replayBuffer";

const trace = (at) => {
  const ring = createReplayBuffer();
  const sample = (_, t) => ({ x: 10 * t + 5 * t * t, y: 1 - t, progress: t / 90, ...at(t) });
  recordReplay(ring, 0, ["a"], sample);
  recordReplay(ring, 1, ["a"], sample);
  return ring;
};

it("keeps continuous velocity at a recorded knot with no overshoot or extra frames", () => {
  const ring = trace((t) => ({ lateral: t <= 0.4 ? t : 0.4 }));
  const original = JSON.stringify(ring);
  const x = t => replayPoseAt(ring, "a", t).x;
  const h = 1e-5;
  for (let i = 1; i < 10; i += 1) {
    const t = i / 10;
    expect(x(t)).toBe(ring.frames[i].poses.a.x);
    expect(Math.abs((x(t + h) - x(t)) / h - (x(t) - x(t - h)) / h)).toBeLessThan(0.001);
    for (let j = 1; j < 10; j += 1) {
      const pose = replayPoseAt(ring, "a", t + j / 100);
      expect(pose.x).toBeGreaterThan(x(t));
      expect(pose.x).toBeLessThan(x(t + 0.1));
      expect(pose.lateral).toBeLessThanOrEqual(0.4);
    }
  }
  expect(JSON.stringify(ring)).toBe(original);
});

it("keeps a corner identical in every orientation, even across a map-axis extremum", () => {
  const corner = (angle) => trace((t) => ({
    x: 20 * Math.cos(2 * (t - 0.46) + angle),
    y: 20 * Math.sin(2 * (t - 0.46) + angle),
  }));
  const rotation = 0.71;
  const a = corner(0);
  const b = corner(rotation);
  for (let i = 20; i < 80; i++) {
    const p = replayPoseAt(a, "a", i / 100);
    const q = replayPoseAt(b, "a", i / 100);
    expect(q.x).toBeCloseTo(p.x * Math.cos(rotation) - p.y * Math.sin(rotation), 9);
    expect(q.y).toBeCloseTo(p.y * Math.cos(rotation) + p.x * Math.sin(rotation), 9);
    expect(Math.abs(Math.hypot(p.x, p.y) - 20)).toBeLessThan(0.002);
  }
});

it("does not creep through a stationary period before reversing", () => {
  const ring = trace(t => ({ x: Math.min(t, 0.4, 1 - t), y: 5 }));
  expect(replayPoseAt(ring, "a", 0.45).x).toBeCloseTo(0.4, 12);
  expect(replayPoseAt(ring, "a", 0.57).x).toBeCloseTo(0.4, 12);
});

it("eases both heading seams, body, steering and throttle during a spin, preserving event flags", () => {
  const ring = trace((t) => {
    const a = Math.atan2(Math.sin(Math.PI + t - 0.45), Math.cos(Math.PI + t - 0.45));
    return { motion: 1, heading: a, yaw: a, roadHeading: a, roll: t * 5, pitch: t * 2, brake: t, steerWheel: -t, wingOpen: t, gear: t < 0.5 ? 2 : 3 };
  });
  const pose = replayPoseAt(ring, "a", 0.425);
  for (const key of ["yaw", "heading", "roadHeading"]) expect(pose[key]).toBeCloseTo(Math.PI - 0.025, 7);
  expect(pose.pitch).toBeCloseTo(0.85, 7);
  expect(pose.roll).toBeCloseTo(2.125, 7);
  expect(pose.steerWheel).toBeCloseTo(-0.425, 7);
  expect(pose.wingOpen).toBeCloseTo(0.425, 7);
  expect(pose.brake).toBeCloseTo(0.425, 7);
  expect(pose.gear).toBe(2);
  expect(replayPoseAt(ring, "a", 0.475).gear).toBe(3);
});

it.each([{ gone: true }, { inPit: true }, { garage: true }, { progress: 0.99 }])("never splines through a discontinuity %j", (change) => {
  const ring = trace((t) => t >= 0.5 ? { ...change, x: -2500 } : {});
  expect(replayPoseAt(ring, "a", 0.49).x).toBe(-2500);
  expect(replayPoseAt(ring, "a", 0.42).x).toBe(ring.frames[4].poses.a.x);
  expect(replayPoseAt(ring, "a", 0.39).x).toBeGreaterThan(4.5);
});
