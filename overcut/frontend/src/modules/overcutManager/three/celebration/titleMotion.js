// The show is an exhibition after classification, never a worker replay.
// Metres, seconds, Y up, +X towards the nose, like Race3D.
export const SPIN_SECONDS = 6.6;
export const PHOTO_SECONDS = 8.4;
export const SHOW_SECONDS = SPIN_SECONDS + PHOTO_SECONDS;
export const TAU = Math.PI * 2;
export const clamp01 = n => Math.max(0, Math.min(1, n));
export const ease = n => { const u = clamp01(n); return u * u * (3 - 2 * u); };

// Rear contact patches describe different circles while the nose points
// inside the trajectory. The renderer samples this same path for the smoke,
// rubber and wheel spin, independent of how fast the GPU draws.
export function spinAt(seconds) {
  const t = Math.max(0, Math.min(seconds, SPIN_SECONDS));
  const phase = 1.65 + TAU * (2.12 * t / SPIN_SECONDS) + .05 * Math.sin(t * 2);
  const radius = 2.78 + .19 * Math.cos(phase * 2.1) - .22 * t / SPIN_SECONDS;
  const slip = .54 + .08 * Math.cos(phase * 1.9);
  return {
    x: radius * Math.cos(phase), z: radius * Math.sin(phase),
    yaw: -phase - Math.PI / 2 - slip,
    steer: .21 - .06 * Math.sin(phase * 2.4),
    frontRoll: t * 5.55, rearRoll: t * 25.7,
  };
}

export function contactAt(seconds, rear, side) {
  const { x, z, yaw } = spinAt(seconds);
  return {
    x: x + rear * Math.cos(yaw) + side * Math.sin(yaw),
    z: z - rear * Math.sin(yaw) + side * Math.cos(yaw),
  };
}
