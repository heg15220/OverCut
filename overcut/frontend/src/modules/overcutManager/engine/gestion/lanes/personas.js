/**
 * What the "personas" lane adds to the management layer (GESTION-VIVA §4). index.js calls `register` once; use registry.js:
 * registerParty, registerMeasure, registerFact, registerEffect, registerHook, registerMatterSource, registerLines.
 */

import driverLines from "../../../data/dialogue/driver.json";
import { rivalBids } from "../bids";
import { clausesAfterRace, renewClauses } from "../clauses";
import { ORDER } from "../dialogue/contract";
import { driverDeal } from "../parties/driver";
import { registerHook, registerLines, registerParty } from "../registry";

export const register = () => {
  registerParty(driverDeal);
  registerLines("driver", driverLines);
  registerHook("afterRace", ORDER.afterRace.clauses, clausesAfterRace);
  registerHook("afterMarket", ORDER.afterMarket.intents, rivalBids);
  registerHook("newSeason", ORDER.newSeason.windows, renewClauses);
};
