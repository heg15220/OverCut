/**
 * The steering wheel of each GLB car (RF-3D-05; CAM-C4 VIEW-15) and where its screen goes.
 *
 * data/car-steering.json is written by the asset pipeline (tools/assets/build_assets.py steering,
 * blender/find_steering.py): per car (`<season>-<teamRef>`), the wheel measured in the normalised GLB frame
 * (metres, Y up, nose to -Z, origin on the rear axle at ground level) - centre, normal towards the driver,
 * in-plane up, rim size - and `screen`, the spot on the wheel's own surface, top-centre (or the model's own
 * screen), where the display belongs. A car whose model names only its screen and has no rim around it
 * (`method: "lcd"`, the 1994 Ferrari) carries the screen's size in `lcdM` and no `rimM`. Cars the pipeline could
 * not measure carry `status: "fallback"` and a reason; three/assets/assetCar.js then keeps the single global
 * wheelDisplay.assetOffset.
 *
 * The driver's eye (RF-3D-04; cameras.json driverEye): on a car with a measured rim, `driverEyeOf` puts it
 * behind and above the wheel's centre, and the driver-eye onboards (onboard[].eyeMount: Visor, high cockpit)
 * ride there instead of at the procedural era head.
 *
 * The car object three/assets/assetCar.js builds faces +X with its origin mid-wheelbase (levelFrom turns the
 * GLB by -90 deg about Y and shifts it back half the wheelbase), so a GLB point (x, y, z) is the car point
 * (-z - wheelbase/2, y, x), and a direction (x, y, z) is (-z, y, x).
 */

import steeringData from "../../data/car-steering.json";
import cameraData from "../../data/balance/cameras.json";

export const STEERING = steeringData;
const ON_RIM = cameraData.wheelDisplay.onRim;
const EYE_FROM_WHEEL = cameraData.driverEye.fromWheel;

/** The id the pipeline gives a car: `<season>-<teamRef>` (the stem of its GLB files). */
export const steeringIdOf = (asset) => (asset ? `${asset.season}-${asset.teamRef}` : null);

/** The measured wheel of a manifest car, or null (no entry, or a fallback entry). */
export const steeringOf = (asset, data = steeringData) => {
  const row = asset?.formulaId ? asset.steering : data?.cars?.[steeringIdOf(asset)];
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
 * but never wider than `onRim.widthShare` of the rim (same aspect as the era's screen). On the model's own
 * screen (`lcdM`) it fills that screen instead, with the era's aspect: the model's LCD is the screen.
 * Returns { position, normal, up, size } or null without a measurement.
 */
export const wheelScreenPose = (steering, wheelbaseM, layoutSize, onRim = ON_RIM) => {
  if (!steering || !Array.isArray(steering.screen) || !Array.isArray(layoutSize)) return null;
  const normal = unit(glbDirToCar(steering.normal));
  const up = unit(glbDirToCar(steering.up));
  const at = glbPointToCar(steering.screen, wheelbaseM);
  const position = at.map((value, k) => value + normal[k] * onRim.liftM);
  const aspect = layoutSize[0] / layoutSize[1];
  const lcd = Array.isArray(steering.lcdM) ? steering.lcdM : null;
  const width = lcd ? Math.min(lcd[0], lcd[1] * aspect) : Math.min(layoutSize[0], steering.rimM[0] * onRim.widthShare);
  return { position, normal, up, size: [width, width / aspect] };
};

/**
 * The driver's eye of a GLB car with a measured rim, in the car object's frame as [ahead, up, side] (metres;
 * the procedural spec.head's [ahead, up] plus the side): `fromWheel.behindM` behind and `fromWheel.aboveM`
 * above the wheel's centre, on the wheel's side line (a wheel modelled off the centreline keeps the driver
 * behind it). A cockpit shorter than that (the eye in the seat back) carries its own `eyeBehindM`, measured by
 * the pipeline. Null without a measured rim (no entry, a fallback, or only the model's screen: method "lcd").
 * tools/assets/blender/find_steering.py eye_of does the same in the GLB frame for the review renders.
 */
export const driverEyeOf = (steering, wheelbaseM, fromWheel = EYE_FROM_WHEEL) => {
  if (!steering || !Array.isArray(steering.centre) || !Array.isArray(steering.rimM)) return null;
  // RF-3D-04/05. A fitted halo cockpit supplies the actual visor in the GLB
  // frame. Raising the wheel must never drag this camera through the bow.
  const eye = steering.eyeM;
  if (Array.isArray(eye) && eye.length === 3 && eye.every(Number.isFinite)) return glbPointToCar(eye, wheelbaseM);
  const [x, y, z] = steering.centre;
  const behind = typeof steering.eyeBehindM === "number" ? steering.eyeBehindM : fromWheel.behindM;
  const at = glbPointToCar([x, y + fromWheel.aboveM, z + behind], wheelbaseM);
  return [at[0], at[1], at[2]];
};
