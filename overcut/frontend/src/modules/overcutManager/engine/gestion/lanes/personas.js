/**
 * What the "personas" lane adds to the management layer (GESTION-VIVA §4). index.js calls `register` once; use registry.js:
 * registerParty, registerMeasure, registerFact, registerEffect, registerHook, registerMatterSource, registerLines.
 */

import driverLines from "../../../data/dialogue/driver.json";
import rivalLines from "../../../data/dialogue/rival.json";
import staffLines from "../../../data/dialogue/staff.json";
import { rivalBids } from "../bids";
import { clausesAfterRace, renewClauses } from "../clauses";
import { ORDER } from "../dialogue/contract";
import { driverDeal } from "../parties/driver";
import { rivalDeal } from "../parties/rival";
import { staffDeal } from "../parties/staff";
import { staysAround } from "../../staffCatalog";
import { registerFact, registerHook, registerLines, registerMatterSource, registerParty } from "../registry";
import { staffAfterRace, staffArrivals, staffMatters, staffNewSeason, staffPerson } from "../staffMarket";

export const register = () => {
  registerParty(driverDeal);
  registerLines("driver", driverLines);
  registerParty(staffDeal);
  registerLines("staff", staffLines);
  registerParty(rivalDeal);
  registerLines("rival", rivalLines);
  registerFact("staff.castable", (career, { id }) => staysAround(id, career.year) && Boolean(staffPerson(career, id)));
  registerFact("staff.name", (career, { id }) => staffPerson(career, id)?.name || "");
  registerHook("afterRace", ORDER.afterRace.arrivals, staffAfterRace);
  registerHook("winterTick", ORDER.tick.arrivals, staffArrivals);
  registerHook("preseasonTick", ORDER.tick.arrivals, staffArrivals);
  registerMatterSource("staff", staffMatters);
  registerHook("afterRace", ORDER.afterRace.clauses, clausesAfterRace);
  registerHook("afterMarket", ORDER.afterMarket.intents, rivalBids);
  registerHook("newSeason", ORDER.newSeason.windows, renewClauses);
  registerHook("newSeason", ORDER.newSeason.windows, staffNewSeason);
};
