/**
 * Where a point of the own team's car falls on its livery sheets (RF-CAR-06, RF-3D-02; docs/manager/MI-EQUIPO.md). Pure.
 *
 * Car space here: metres, `s` ahead of the rear axle, `y` above the ground, `t` to the car's right. Two textures:
 *
 *   decals  a square of L x L metres: the left side, the right side, the car from above (nose to the right) and the
 *           car from behind, one under the other. The left side is a separate drawing with the nose to the left, so
 *           lettering reads the same way on both flanks.
 *   mask    the pattern, L x L/2 metres: one flank (the two are alike) and half the car from above.
 *
 * Rows go down, as on a canvas; the textures are uploaded unflipped.
 */
import { catalog } from "../../engine/ownTeam/brand";

export const S0 = -1.3;
export const LENGTH = 6.4;
export const S1 = S0 + LENGTH;
export const HEIGHT = 1.3;
export const HALF = 1.1;
/** First row of each sheet, in metres of the decal texture and of the mask. */
export const ROW = { left: 0, right: HEIGHT, top: 2 * HEIGHT, rear: 2 * HEIGHT + 2 * HALF };
export const MASK_TOP = HEIGHT + 0.05;
export const MASK_HEIGHT = LENGTH / 2;

export const ZONES = catalog.zones;
export const zoneIndex = (zone) => ZONES.indexOf(zone);

/** Metres from the decal texture's top left corner of a point seen in `view`. */
export const decalAt = (view, { s = 0, y = 0, t = 0 }) => {
  if (view === "left") return [S1 - s, ROW.left + HEIGHT - y];
  if (view === "right") return [s - S0, ROW.right + HEIGHT - y];
  if (view === "top") return [s - S0, ROW.top + HALF + t];
  return [t + HALF, ROW.rear + HEIGHT - y];
};

/**
 * A decal's frame on the canvas: centre, the direction its text runs in and the direction down the letters, all in
 * metres. A top decal reads from in front of the car, as the numbers on a nose do. Never a mirror: right x down > 0.
 */
export const frameOf = (view, rect) => {
  const at = decalAt(view, view === "rear" ? { t: rect.a, y: rect.b } : view === "top" ? { s: rect.a, t: rect.b } : { s: rect.a, y: rect.b });
  return view === "top" ? { at, right: [0, -1], down: [1, 0] } : { at, right: [1, 0], down: [0, 1] };
};
