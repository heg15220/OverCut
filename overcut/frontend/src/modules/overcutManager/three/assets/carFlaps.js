/**
 * The moving flaps of each GLB car as the asset pipeline split them (HUD-PIT HP-3; RF-3D-01, RF-3D-05,
 * RF-3D-06, RF-SIM-08, SRS §6.2; RNF-07).
 *
 * data/car-flaps.json is written by tools/assets/build_assets.py flaps (blender/split_flaps.py), never by
 * hand: per car `<season>-<teamRef>` a status `split` (the GLB carries its rear flap as the node
 * `aero_flap_rear`, origin on the hinge, and with active aero the front flaps `aero_flap_front_l/_r`) or
 * `fallback` with its reason (the GLB keeps a fixed wing, as before). Pure: no three.js.
 *
 *   carFlapsOf(asset)      → the car's row when it is `split` and its season has moving flaps, else null
 *   flapNodesFrom(row)     → { rear: {node, axis, sign, chordM}, front: [{node, axis, sign}] } for
 *                            assetCar.js flapNodesOf (asset.flapNodes), null without a split row
 *   modifiedOf(asset)      → true when the GLB was modified by the pipeline (the manifest entry's
 *                            `modified`, or a split row of car-flaps.json): the showroom says so (RF-3D-06)
 *
 * Coherence (SRS §6.2): a row only counts in a season with an aeroFlaps era row (cameras.json): no GLB
 * before 2011 moves a flap even if a row existed, and front flaps only where the era has them.
 */

import flapsData from "../../data/car-flaps.json";
import { aeroFlapsFor, frontFlapAngle } from "../aeroFlaps";

export const CAR_FLAPS = flapsData;

/** The key of a manifest car in car-flaps.json. */
export const carFlapsIdOf = (asset) => (asset && Number.isFinite(asset.season) && asset.teamRef ? `${asset.season}-${asset.teamRef}` : null);

/**
 * A licence that forbids derivatives (CC BY-ND, any ND) or allowRecolor=false (SRS 3.3, RF-3D-06): the pipeline never
 * splits such a GLB (split_flaps.py, reason licence-ND) and the runtime never moves a node of one either.
 */
export const noDerivatives = (asset) => Boolean(asset && (asset.allowRecolor === false || /(^|[-_ ])ND([-_ ]|$)/i.test(asset.license || "")));

/** The car's split row, or null (fallback, pending, no row, a no-derivatives licence or a season without moving flaps). */
export const carFlapsOf = (asset, data = flapsData) => {
  if (asset?.formulaId) return null; // original articulated meshes, not a split of a legacy model
  const id = carFlapsIdOf(asset);
  const row = id ? data?.cars?.[id] : null;
  if (!row || row.status !== "split" || !row.rear || !aeroFlapsFor(asset.season) || noDerivatives(asset)) return null;
  return row;
};

/** asset.flapNodes from a split row (the shape assetCar.js flapNodesOf reads); front flaps only in an era that has them. */
export const flapNodesFrom = (row, season) => {
  if (!row || row.status !== "split" || !row.rear) return null;
  const era = aeroFlapsFor(season);
  if (!era) return null;
  const { node, axis, sign, chordM } = row.rear;
  const front = frontFlapAngle(era) > 0 ? (row.front || []).map((entry) => ({ node: entry.node, axis: entry.axis, sign: entry.sign })) : [];
  return { rear: { node, axis, sign, chordM }, front };
};

/** RF-3D-06: the GLB was modified by the pipeline (separated into flap nodes). */
export const modifiedOf = (asset, data = flapsData) => {
  if (!asset) return false;
  if (asset.formulaId) return false;
  if (asset.modified === true) return true;
  const id = carFlapsIdOf(asset);
  return Boolean(id && data?.cars?.[id]?.status === "split" && data.cars[id].modified);
};
