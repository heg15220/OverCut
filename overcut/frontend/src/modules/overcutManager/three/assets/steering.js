/**
 * The steering wheel of each GLB car (RF-3D-05; CAM-C4 VIEW-15) and where its screen goes.
 *
 * data/car-steering.json is written by the asset pipeline (tools/assets/build_assets.py steering,
 * blender/find_steering.py): per car (`<season>-<teamRef>`), the wheel measured in the normalised GLB frame
 * (metres, Y up, nose to -Z, origin on the rear axle at ground level) - centre, normal towards the driver,
 * in-plane up, rim size - and `screen`, the spot on the wheel's own surface, top-centre (or the model's own
 * screen), where the display belongs. Cars the pipeline could not measure carry `status: "fallback"` and a
 * reason; three/assets/assetCar.js then keeps the single global wheelDisplay.assetOffset.
 *
 * The car object three/assets/assetCar.js builds faces +X with its origin mid-wheelbase (levelFrom turns the
 * GLB by -90 deg about Y and shifts it back half the wheelbase), so a GLB point (x, y, z) is the car point
 * (-z - wheelbase/2, y, x), and a direction (x, y, z) is (-z, y, x).
 */

import steeringData from "../../data/car-steering.json";
import cameraData from "../../data/balance/cameras.json";

export const STEERING = steeringData;
const ON_RIM = cameraData.wheelDisplay.onRim;

/** The id the pipeline gives a car: `<season>-<teamRef>` (the stem of its GLB files). */
export const steeringIdOf = (asset) => (asset ? `${asset.season}-${asset.teamRef}` : null);

/** The measured wheel of a manifest car, or null (no entry, or a fallback entry). */
export const steeringOf = (asset, data = steeringData) => {
  const row = data?.cars?.[steeringIdOf(asset)];
  return row && row.status === "measured" ? row : null;
};

/** A GLB-frame point in the frame of the car object assetCar.js builds. */
export const glbPointToCar = (p, wheelbaseM) => [-p[2] - wheelbaseM / 2, p[1], p[0]];

/** A GLB-frame direction in the frame of the car object assetCar.js builds. */
export const glbDirToCar = (v) => [-v[2], v[1], v[0]];

const unit = (v) => {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};

/**
 * Where the display sits on a measured wheel, in the car object's frame: centred on the wheel's screen spot,
 * `onRim.liftM` in front of the surface towards the driver (no z-fighting with the model's own screen),
 * facing the driver along the wheel's normal, upright in the wheel's plane, and as wide as the era's screen
 * but never wider than `onRim.widthShare` of the rim (same aspect as the era's screen).
 * Returns { position, normal, up, size } or null without a measurement.
 */
export const wheelScreenPose = (steering, wheelbaseM, layoutSize, onRim = ON_RIM) => {
  if (!steering || !Array.isArray(steering.screen) || !Array.isArray(layoutSize)) return null;
  const normal = unit(glbDirToCar(steering.normal));
  const up = unit(glbDirToCar(steering.up));
  const at = glbPointToCar(steering.screen, wheelbaseM);
  const position = at.map((value, k) => value + normal[k] * onRim.liftM);
  const width = Math.min(layoutSize[0], steering.rimM[0] * onRim.widthShare);
  return { position, normal, up, size: [width, (width * layoutSize[1]) / layoutSize[0]] };
};
