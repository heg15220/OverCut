/**
 * HUD-PIT HP-0 (docs/manager/HUD-PIT.md §7 pre-commit 2): the hook three/Race3D.js calls once per car and frame for
 * the car's sideways offset from the pose (`entry.lateral`, metres, + right of travel) - the one place the view
 * eases a car into and out of the pit lane. RF-SIM-12, RF-3D-03, RNF-02.
 *
 * HP-0 keeps the behaviour Race3D had inline (F1M24-GAMEPLAY, before HUD-PIT): towards the racing target on the
 * road, towards 0 parked or in the lane, by `blend` this frame (1 − e^(−rate·dt), computed by Race3D). HP-4 fills
 * this module (the approach to the lane on the engine's metres `laneS`, §5.2 layer 3) without touching Race3D.js.
 *
 * Pure apart from writing `entry.lateral`; no allocation per frame (RNF-02).
 *
 * @param {object} entry  Race3D's per-car record (reads and writes `lateral`)
 * @param {object} pose   the car's pose this frame (raceClock.liveCarAt / carAt: `inPit`, `parked`, `laneS`, ...)
 * @param {{target?: number, blend?: number}} opts  the racing target (m) and this frame's blend (0..1)
 * @returns {number} the new `entry.lateral`
 */
export const pitLanePose = (entry, pose, { target = 0, blend = 1 } = {}) => {
  const want = pose.parked || pose.inPit ? 0 : target;
  entry.lateral += (want - entry.lateral) * blend;
  return entry.lateral;
};

export default pitLanePose;
