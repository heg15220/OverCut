import { worldForSeason } from "./packs/packWorld";
import { buildManagerWorld } from "./world";
import { marketOpen, openAiMarket } from "./marketAI";
import { marketDecisions } from "./paddock";

export const realWorldFor = (context, year, seed) => {
  const { bootstrap } = context;
  // A season with a pack is built from it, whatever the bootstrap holds (RF-CAR-02, RF-CAR-03).
  if (context.packs?.[year]) return worldForSeason({ bootstrap, reference: context.reference, year, seed, packs: context.packs });
  if (year > bootstrap.lastDataYear || !(bootstrap.lineupsByYear[String(year)] || []).length) return null;
  return buildManagerWorld({ bootstrap, reference: context.reference, year, seed });
};

/**
 * RF-STF-04, SRS 6.5: once the market is open (market.json openShare of the season),
 * the rivals draw up next year's line-ups and announce renewals and pre-contracts
 * (marketAI.js openAiMarket). Strict mode follows next year's real world when the
 * game has it (its pack is loaded with the current one). Idempotent; returns the
 * plan, or null before the market opens or for a spectator.
 */
export const openSeasonMarket = (context, career, { force = false } = {}) => {
  if (career.spectator || career.customSeason || (!force && !marketOpen(career))) return null;
  if (career.market.ai?.year === career.year + 1) return career.market.ai;
  const nextReal = realWorldFor(context, career.year + 1, career.seed);
  const plan = openAiMarket(career, { nextReal, profiles: context.bootstrap.driverProfiles || {} });
  marketDecisions(career);
  return plan;
};
