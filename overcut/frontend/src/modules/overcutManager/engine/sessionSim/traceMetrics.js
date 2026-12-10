/**
 * Q-SIM (docs/manager/QUALI-DRIVERS.md §2 Q-SIM c; RF-SIM-01): how smooth a speed trace is, the measure of "the car
 * accelerates and brakes all the time". Used by tools/assets/session_trace.mjs (sessions as the view draws them and the
 * race's step mode on the same circuit) and engine/sessionSim/qsim.test.js.
 *
 * `speeds`: speeds (m/s) sampled every `dt` seconds. The acceleration is the central difference over `smoothSec`
 * either side. With a dead band of `deadBand` m/s² (a car holding its speed is neither accelerating nor braking):
 *   swingsPerKm   changes between accelerating and braking per km (a corner is one: brake, then accelerate: two)
 *   brakesPerKm   brakings (entries into a deceleration over `brakeMps2`) per km
 *   steadyShare   share of the distance covered holding the speed (|a| <= deadBand)
 *   meanAbsAccel  mean |a| (m/s²) over the distance: how hard the car keeps changing its speed
 *   jumps         samples whose speed changes by more than `jumpMps` from the last one (a pose that jumps)
 * Pure.
 */
export const speedMetrics = (speeds, { dt, smoothSec = 0.25, deadBand = 1, brakeMps2 = 3, jumpMps = 8 } = {}) => {
  const n = speeds.length;
  const w = Math.max(1, Math.round(smoothSec / dt));
  let metres = 0;
  let swings = 0;
  let brakes = 0;
  let jumps = 0;
  let sign = 0;
  let braking = false;
  let steady = 0;
  let measured = 0;
  let absAccel = 0;
  for (let i = 0; i < n; i += 1) {
    metres += speeds[i] * dt;
    if (i > 0 && Math.abs(speeds[i] - speeds[i - 1]) > jumpMps) jumps += 1;
    if (i < w || i >= n - w) continue;
    const a = (speeds[i + w] - speeds[i - w]) / (2 * w * dt);
    const s = a > deadBand ? 1 : a < -deadBand ? -1 : 0;
    measured += speeds[i] * dt;
    absAccel += Math.abs(a) * speeds[i] * dt;
    if (s === 0) steady += speeds[i] * dt;
    if (s !== 0) {
      if (sign !== 0 && s !== sign) swings += 1;
      sign = s;
    }
    const now = a < -brakeMps2;
    if (now && !braking) brakes += 1;
    braking = now;
  }
  const km = Math.max(1e-6, metres / 1000);
  const share = (x) => (measured > 0 ? x / measured : 0);
  return { metres, swings, brakes, jumps, swingsPerKm: swings / km, brakesPerKm: brakes / km, steadyShare: share(steady), meanAbsAccel: share(absAccel) };
};
