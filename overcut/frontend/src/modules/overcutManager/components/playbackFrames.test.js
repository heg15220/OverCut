/** RF-CMD-04, RF-3D-04, RF-WKD-02/03, RNF-02/05, SRS §7.2. */
import { engineChunk, LIVE_VIEW } from "./playback";
import { createPlaybackFrames } from "./playbackFrames";

it.each([1, 2, 4, 8, 16])("refills before the interpolation limit with a delayed worker at ×%i", (speed) => {
  const step = 0.25;
  let clock = 0;
  let ready = engineChunk(0, 0, speed, LIVE_VIEW, step);
  let reply = null;
  const dt = 1 / 60;
  for (let frame = 0; frame < 360; frame += 1) {
    if (reply && frame === reply.at) {
      ready += reply.ask;
      reply = null;
    }
    clock = Math.min(clock + dt * speed, ready - step);
    expect(clock).toBeCloseTo((frame + 1) * dt * speed, 8);
    if (!reply) {
      const ask = engineChunk(ready, clock, speed, LIVE_VIEW, step);
      if (ask > 0) reply = { ask, at: frame + 3 };
    }
  }
});

function driver() {
  const queue = new Map();
  let next = 0;
  const clock = createPlaybackFrames((fn) => {
    queue.set(next, fn);
    return next++;
  }, (id) => queue.delete(id));
  return { clock, queue, paint(stamp) {
    expect(queue.size).toBe(1);
    const [id, callback] = queue.entries().next().value;
    queue.delete(id);
    callback(stamp);
  } };
}

it.each([30, 60, 120, 144])("samples after the clock exactly once at %i Hz, even when WebGL mounts first", (hz) => {
  const { clock, paint } = driver();
  let t = 0;
  const samples = [];
  clock.onDraw((stamp, dt) => samples.push([stamp, dt, t]));
  clock.onAdvance((stamp, dt) => { t += dt; });
  for (let i = 0; i <= hz; i += 1) paint(135 + i * 1000 / hz);
  expect(samples).toHaveLength(hz + 1);
  samples.forEach(([stamp, dt, tau], i) => {
    expect(tau).toBeCloseTo((stamp - 135) / 1000, 10);
    expect(dt).toBeCloseTo(i ? 1 / hz : 0, 10);
  });
});

it("uses the paint stamp through stalls and restarts, with independent map and canvas lifetimes", () => {
  const { clock, paint, queue } = driver();
  const ticks = [];
  const stop = clock.onAdvance((t, dt) => ticks.push(dt));
  const draw = jest.fn();
  const hide = clock.onDraw(draw);
  [50, 66, 66, 140, 12350].forEach(paint);
  expect(ticks).toEqual([0, 0.016, 0, 0.074, 0.1]);
  hide();
  paint(12360);
  expect(ticks).toHaveLength(6);
  expect(draw).toHaveBeenCalledTimes(5);
  clock.seek();
  expect(clock.epoch).toBe(1);
  const close = clock.onDraw(draw);
  paint(12370);
  expect(draw).toHaveBeenLastCalledWith(12370, 0.01);
  stop();
  close();
  expect(queue.size).toBe(0);
  const unmount = clock.onDraw(draw);
  paint(99999);
  expect(draw).toHaveBeenLastCalledWith(99999, 0);
  unmount();
  expect(queue.size).toBe(0);
});
