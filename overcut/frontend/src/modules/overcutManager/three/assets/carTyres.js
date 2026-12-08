/**
 * The tyres of each GLB car as the asset pipeline split and measured them (RF-SIM-03, RF-3D-02, RF-3D-05, RF-3D-06;
 * RNF-07).
 *
 * data/car-tyres.json is written by tools/assets/build_assets.py tyres (blender/split_tyres.py), never by hand: per car
 * `<season>-<teamRef>` a status `split` (the GLB carries each tyre as its own plain-rubber mesh `tyre_fl|fr|rl|rr`,
 * child of its wheel node, and `wheels.<wheel_xx>` its measured sidewall profile) or `fallback` with its reason (the
 * GLB is as it was; the view measures the sidewall on the wheel node itself, three/tyreSidewall.js measureProfile).
 * Pure: no three.js.
 *
 *   carTyresOf(asset)          → the car's row when it is `split`, else null
 *   tyreProfileOf(asset, name) → { centre, rows, radius, rim } of wheel node `name` from a split row, else null
 */

import tyresData from "../../data/car-tyres.json";

export const CAR_TYRES = tyresData;

/** The key of a manifest car in car-tyres.json. */
export const carTyresIdOf = (asset) => (asset && Number.isFinite(asset.season) && asset.teamRef ? `${asset.season}-${asset.teamRef}` : null);

/** The car's split row, or null (fallback, pending or no row). */
export const carTyresOf = (asset, data = tyresData) => {
  const id = carTyresIdOf(asset);
  const row = id ? data?.cars?.[id] : null;
  return row && row.status === "split" && row.wheels ? row : null;
};

/** The measured sidewall of one wheel node of a split car (rows [[r, minus, plus], ...] in the node's frame). */
export const tyreProfileOf = (asset, name, data = tyresData) => {
  const wheel = carTyresOf(asset, data)?.wheels?.[name];
  if (!wheel || !Array.isArray(wheel.profile) || wheel.profile.length < 2) return null;
  return { centre: wheel.centreM, rows: wheel.profile, radius: wheel.radiusM, rim: wheel.rimM };
};
