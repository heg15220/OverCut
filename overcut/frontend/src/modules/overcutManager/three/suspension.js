/**
 * The wheels stay on the road while the body pitches and rolls (RF-3D-05).
 *
 * Race3D.js turns the whole car object by the body's own motion (weight transfer: engine/sim/powertrain.js pose
 * pitch/roll, or the view's from its accelerations) about its origin, the middle of the wheelbase. The wheels went
 * with it: braking at 0.06 rad put the front tyres 11 cm into the asphalt and the rear ones 11 cm in the air, a
 * 0.09 rad roll 7 cm either side. Here each wheel is moved back along the car's up by what that turn moved it, as a
 * suspension would: the body leans, the tyres keep their contact patch. Only the body's motion is undone - the
 * road's own slope and camber (three/assets/roadHeight.js carOnRoad) still turn the wheels with the car.
 *
 * A wheel is { node (its Object3D), x, z (the hub in the car frame: +x forward, +z right of travel, metres),
 * up ({ x, y, z }: the car's up in the node's parent frame, per metre), applied (what was added last time) }.
 * Only the lift is added and taken away, so anything else that moves the node (the pit crew taking a wheel off,
 * three/pitCrewRig.js) keeps its own offset.
 */

/** How far (m, along the car's up) a turn of `pitch` (rad about +z, nose up) and `roll` (rad about +x, right side down) moved the hub at (x, z), negated: the lift that puts it back. */
export const suspensionLift = (x, z, pitch, roll) => -(x * Math.sin(pitch) - z * Math.sin(roll));

/** Move every wheel of `wheels` by its lift for the body's `pitch` and `roll` (rad, as the car object is turned). No allocation (RNF-02). */
export const applySuspension = (wheels, pitch, roll, offsets) => {
  if (!wheels) return;
  for (let k = 0; k < wheels.length; k += 1) {
    const wheel = wheels[k];
    // Account for hubs that were exported above the tyre radius, even
    // on flat ground. Keep pit-jack and damage offsets additive.
    const lift = suspensionLift(wheel.x, wheel.z, pitch || 0, roll || 0)
      + (wheel.rest || 0) + (offsets?.[wheel.corner ?? k] || 0);
    const delta = lift - (wheel.applied || 0);
    if (delta === 0) continue;
    const p = wheel.node.position;
    p.x += wheel.up.x * delta;
    p.y += wheel.up.y * delta;
    p.z += wheel.up.z * delta;
    wheel.applied = lift;
  }
};
