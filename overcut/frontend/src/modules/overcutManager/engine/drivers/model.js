/**
 * DRV-ML (docs/manager/QUALI-DRIVERS.md; RF-STF-02, RF-STF-03, RF-SIM-02, RNF-05, RNF-07): the trained driver
 * model in the engine.
 *
 * The season pack carries, per real driver, what overcut/src/main/resources/scripts/driver_model.py learnt from
 * f1db (`ratings.drivers[].model`): the overall rating ("media") on the game's scale, the driving level, and the
 * extraction - how much more (+) or less (−) than the car he gets against the season's average driver, as a share
 * of the lap - with the components of F1Hub's Performance Breakdown.
 *
 * Here:
 *   - `ratingFromModel`: the media is the driver's rating in pack seasons (packWorld.js);
 *   - `extractionMomentsOf` / `driverPaceShiftOf`: race.js's pace (quick mode, the step simulator through
 *     createRace's `car.pace`, qualifying and the playable sessions through qualifyingPaceOf) keeps `ratingShare`
 *     of the driver part Trayectoria's paceOf gives from the rating (its z in the field) and adds `extractionShare`
 *     of the measured extraction, in pace points. Both are centred on this field, so the field's mean pace does
 *     not move (as INC-4 normalised the form). A field without any extraction (seasons without a pack, generated
 *     drivers only) is left exactly as before.
 * Every coefficient is in data/balance/driver-model.json (RNF-07). Pure and deterministic (RNF-05).
 */

import balance from "../../data/balance/driver-model.json";
import { clamp } from "../../../overcutTrayectoria/engine/rng";
import { gripFactorFor } from "../../../overcutTrayectoria/engine/weather";

export const DRIVER_MODEL = balance;

/** The rating a pack driver takes from the model (null: no model record, keep the old derivation). */
export const ratingFromModel = (model) => (model && Number.isFinite(model.media) ? clamp(model.media, balance.media.min, balance.media.max) : null);

/** The extraction an entrant races with (share of the lap, %), bounded; null when the model does not know him. */
export const extractionOf = (entrant) => {
  const value = entrant?.extraction;
  if (!Number.isFinite(value)) return null;
  const cap = balance.engine.maxExtractionPct;
  return clamp(value, -cap, cap);
};

/** The field's mean extraction (over the entrants that have one), or null when none has. */
export const extractionMomentsOf = (entrants = []) => {
  const values = entrants.map(extractionOf).filter((value) => value !== null);
  if (!values.length) return null;
  return { mean: values.reduce((sum, value) => sum + value, 0) / values.length, count: values.length };
};

/**
 * Pace points to add to Trayectoria's paceOf for this entrant: the rating's share of the driver term given back
 * (ratingShare − 1) and the measured extraction added (extractionShare), both centred on the field. In the dry it is
 * 0 when the field has no extraction. In the wet paceOf compresses car and driver alike; `engine.wetDriver` is the
 * share of his dry advantage the driver keeps instead (RF-SIM-11: over 1, a great driver stands out more in the rain).
 */
export const driverPaceShiftOf = ({ entrant, era, weather, moments }) => {
  const field = moments?.extraction;
  if (!moments?.driver) return 0;
  const { ratingShare, extractionShare, pctPerPacePoint } = balance.engine;
  const driverZ = ((entrant.driverRating ?? moments.driver.mean) - moments.driver.mean) / moments.driver.sd;
  const ratingTerm = era.driverWeight * driverZ * era.fieldSigma;
  const grip = gripFactorFor(weather);
  // Water levels the cars, not the drivers: what paceOf's grip takes from the driver's own part comes back, and more.
  const keep = (balance.engine.wetDriver[weather] ?? grip) - grip;
  if (!field) return keep ? keep * ratingTerm : 0;
  const own = extractionOf(entrant);
  const extractionTerm = ((own ?? field.mean) - field.mean) / pctPerPacePoint;
  return ((ratingShare - 1) * ratingTerm + extractionShare * extractionTerm) * grip + keep * (ratingShare * ratingTerm + extractionShare * extractionTerm);
};

/** The tier of a media (elite, top, solid, average, weak), as driver-model.json `tiers` sets them. */
export const tierOf = (media) => {
  if (!Number.isFinite(media)) return null;
  const tier = balance.tiers.find((entry) => media >= entry.from);
  return tier ? tier.id : balance.tiers[balance.tiers.length - 1].id;
};
