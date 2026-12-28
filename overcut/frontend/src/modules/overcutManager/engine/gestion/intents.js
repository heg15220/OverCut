/**
 * What the rivals really mean to do (GESTION-VIVA §7.5; RF-INB-05, RF-CAR-05, DF-12): in strict mode next year's real grid,
 * in free mode the plan their own market would draw up today. Nothing here decides anything: `draftAiMarket` reads the career
 * and the stories of the paddock (paddock.js, rumours.js) are told from it, right or wrong.
 *
 * `gestion.intents` = { teamId: [{ id, kind: "signs", driverId, year }] }, an empty list for a team that signs nobody.
 */

import { draftAiMarket } from "../marketAI";
import { updateLeads } from "../paddock";
import { realWorldFor } from "../seasonMarket";
import { castable } from "./relations";
import { LIMITS } from "./state";

/** Next year's real grid is read, never written: one for each context, year and seed. */
const worlds = new WeakMap();
const nextRealOf = (context, year, seed) => {
  if (!worlds.has(context)) worlds.set(context, new Map());
  const known = worlds.get(context);
  const key = `${year}|${seed}`;
  if (!known.has(key)) {
    known.clear();
    known.set(key, realWorldFor(context, year, seed));
  }
  return known.get(key);
};

/** { precontracts, renewals, real } as it would be drawn up today, or null when it cannot be known. */
export const planOf = (career, context) => {
  if (!context || career.spectator || career.customSeason || career.ended || career.market.ai) return null;
  const real = nextRealOf(context, career.year + 1, career.seed);
  return { ...draftAiMarket(career, { nextReal: real, profiles: context.bootstrap.driverProfiles || {} }), real };
};

/** Write the intentions down and let the paddock talk about them. RF-HIS-00: only about who may be spoken of. */
export const refreshIntents = (career, plan) => {
  const g = career.gestion;
  if (!plan) {
    if (career.market.ai) g.intents = {};
    return;
  }
  const rating = (id) => career.world.drivers[id]?.rating ?? 0;
  g.intents = Object.fromEntries(Object.keys(career.world.teams).filter((id) => id !== career.teamId).map((teamId) => [teamId, Object.entries(plan.precontracts)
    .filter(([id, deal]) => deal.teamId === teamId && castable(career, `driver:${id}`))
    .map(([id]) => id).sort((a, b) => rating(b) - rating(a) || (a < b ? -1 : 1)).slice(0, LIMITS.intentsPerTeam)
    .map((driverId) => ({ id: `${career.year}-${teamId}-${driverId}`, kind: "signs", driverId, year: career.year }))]));
  updateLeads(career);
};
