/**
 * What the "negocio" lane adds to the management layer (GESTION-VIVA §4). index.js calls `register` once; use registry.js:
 * registerParty, registerMeasure, registerFact, registerEffect, registerHook, registerMatterSource, registerLines.
 */

import boardLines from "../../../data/dialogue/board.json";
import { ORDER } from "../dialogue/contract";
import { mandateMatters, mandateNewSeason, mandateReview, mandateSeasonEnd } from "../mandate";
import { boardMandate } from "../parties/board";
import { registerHook, registerLines, registerMatterSource, registerParty } from "../registry";

export const register = () => {
  registerParty(boardMandate);
  registerLines("board", boardLines);
  registerHook("afterRace", ORDER.afterRace.obligations + 1, mandateReview);
  registerHook("seasonEnd", ORDER.seasonEnd.mandate, mandateSeasonEnd);
  registerHook("newSeason", ORDER.newSeason.mandate, mandateNewSeason);
  registerMatterSource("mandate", mandateMatters);
};
