/**
 * What the "mundo" lane adds to the management layer (GESTION-VIVA §4, §7.5; RF-INB-05, RF-INB-06). index.js calls `register`
 * once; use registry.js: registerParty, registerMeasure, registerFact, registerEffect, registerHook, registerMatterSource,
 * registerLines.
 */

import mediaLines from "../../../data/dialogue/media.json";
import { ORDER } from "../dialogue/contract";
import { planOf, refreshIntents } from "../intents";
import { media } from "../parties/media";
import { pressMatters, pressNewSeason, pressStep, pressSwitchTeam } from "../press";
import { registerHook, registerLines, registerMatterSource, registerParty } from "../registry";
import { rumourMatters, rumoursNewSeason, rumoursStep } from "../rumours";

/** The paddock, one step on: what the rivals mean to do, what is said of it and what the press wants to know. */
const talkAbout = (career, context) => {
  if (career.spectator || career.customSeason || !career.paddock) return;
  const plan = planOf(career, context);
  refreshIntents(career, plan);
  rumoursStep(career, plan);
  pressStep(career);
};

const openYear = (career, context) => {
  rumoursNewSeason(career);
  if (career.spectator || career.customSeason || !career.paddock) return;
  const plan = planOf(career, context);
  refreshIntents(career, plan);
  rumoursStep(career, plan);
  pressNewSeason(career);
};

const leaveTeam = (career) => {
  career.gestion.rumours = [];
  pressSwitchTeam(career);
};

export const register = () => {
  registerParty(media);
  registerLines("media", mediaLines);
  registerHook("afterMarket", ORDER.afterMarket.rumours, talkAbout);
  registerHook("newSeason", ORDER.newSeason.intents, openYear);
  registerHook("switchTeam", ORDER.switchTeam.core + 1, leaveTeam);
  registerMatterSource("rumours", rumourMatters);
  registerMatterSource("press", pressMatters);
};
