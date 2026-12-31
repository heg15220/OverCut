/**
 * Refuelling (RF-CAR-01/02/06, RF-SIM-04/12/13, RF-WKD-01; data/balance/refuelling.json), chosen with the career: "real"
 * follows each season's rules; "fullTank" takes refuelling out of the seasons that had it, so every car starts with the
 * fuel for the whole race and qualifies light.
 *
 * It changes the season's regulations and nothing else: the engine, the strategists and the screens read
 * `rules.refuelling` as in any season without it. A season that never had refuelling is left as it is.
 */
import balance from "../data/balance/refuelling.json";
import { rulesFor } from "./rules";

export const REFUELLING = balance.options;
export const REAL_REFUELLING = balance.default;
export const FULL_TANK = "fullTank";

export const refuellingOf = (career) => (REFUELLING.includes(career?.refuelling) ? career.refuelling : REAL_REFUELLING);

/** The regulations of a season without its refuelling, or the same ones if it had none. */
export const withoutRefuelling = (regulations) =>
  (regulations?.refuelling ? { ...regulations, refuelling: false, qualifyingRaceFuel: false, fullTank: true } : regulations);

/** Apply the career's choice to a season. The pack's own regulations are never touched. */
export const applyRefuelling = (world, option) => {
  if (option === FULL_TANK && world?.regulations?.refuelling) world.regulations = withoutRefuelling(world.regulations);
  return world;
};

/** Does the choice matter to a career that starts in `year`? `single`: it only runs that season. */
export const refuellingAhead = (year, years, { single = false } = {}) =>
  (single ? [year] : years.filter((entry) => entry >= year)).some((entry) => rulesFor(entry).refuelling);
