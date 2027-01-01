/**
 * Exact critically damped step (RF-3D-04). For the tracking lens and the
 * visible body underneath it, including low frame rates and fast-forward.
 */
export const critDampStep = (x, v, target, omega, h) => {
  const d = x - target;
  const e = Math.exp(-omega * h);
  const j = v + omega * d;
  return { x: target + (d + j * h) * e, v: (v - omega * j * h) * e };
};

// Exact exponential follower with a linearly changing target over this step.
// Also stable for a long frame or a slow-motion replay.
export function followRamp(value, from, to, gain, dt) {
  const x = gain * dt;
  if (!(x > 0)) return value;
  const alpha = -Math.expm1(-x);
  return value + (from - value) * alpha + (to - from) * (1 - alpha / x);
}

// RNF-09. Same gain as the original 18% per frame at 60 Hz. Keep this
// module independent of Three.js for the SVG-only fallback.
const turnGain = -60 * Math.log1p(-0.18);
export function overheadTurn(previous, id, epoch, time, heading) {
  if (!previous || previous.id !== id || previous.epoch !== epoch || !Number.isFinite(time) || time < previous.time) {
    return { id, epoch, time, target: heading, yaw: heading };
  }
  if (previous.time === time) return previous;
  const delta = heading - previous.target;
  const target = previous.target + Math.atan2(Math.sin(delta), Math.cos(delta));
  const yaw = followRamp(previous.yaw, previous.target, target, turnGain, time - previous.time);
  return { id, epoch, time, target, yaw };
}
