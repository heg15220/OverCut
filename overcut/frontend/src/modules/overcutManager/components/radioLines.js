/**
 * One message of the team radio in words (RF-CMD-03, RNF-08; INC-6 of docs/manager/INCIDENTS.md closes the HUD-R2 open
 * item «la placa de radio con el texto vacío»): the pit wall's calls (texts.js radioText, which also words the view's
 * own incident messages, incidentRadioText) and the engineer's battle radio of the step race (battleTexts.js
 * battleRadioText, kinds "battle-*"), which radioText does not know. "" only for a kind nobody words - the radio plate
 * and the feed skip those (`worded`) instead of showing an empty plate.
 */

import { battleRadioText } from "./battleTexts";
import { radioText } from "./texts";

export const radioLine = (career, message, names = {}) => {
  if (!message) return "";
  return radioText(career, message, names) || battleRadioText(message, names) || "";
};

/** The messages that have words (the plate and the feed never show an empty one). */
export const worded = (messages = [], career, names = {}) => (messages || []).filter((message) => radioLine(career, message, names) !== "");

export default radioLine;
