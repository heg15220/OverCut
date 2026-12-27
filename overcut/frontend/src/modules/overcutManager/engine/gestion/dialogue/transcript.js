/**
 * What was said in a conversation (GESTION-VIVA §8.7; RF-INB-04). It lives in `gestion.talk`, which no rule of the game
 * reads. A template keeps its key and is translated when it is painted; a line of the model keeps its text.
 */

import balance from "../../../data/balance/gestion.json";
import { cleanLine, trimTalk } from "../state";

export const transcriptOf = (career, convId) => career.gestion?.talk[convId] || [];

/** Save a line, whoever wrote it. Plain text, cut at the limit. Returns the line as kept, or null. */
export const appendLine = (career, convId, line) => {
  const g = career.gestion;
  if (!g?.convs[convId]) return null;
  const lines = transcriptOf(career, convId);
  const clean = cleanLine({ ...line, n: (lines[lines.length - 1]?.n ?? 0) + 1 });
  if (!clean) return null;
  g.talk[convId] = [...lines, clean];
  trimTalk(g);
  return clean;
};

/** The parts of the templates used lately, so none is repeated: "chat:fact.last_result#2". */
export const usedKeys = (career, convId) => transcriptOf(career, convId).filter((line) => line.key).slice(-balance.turn.avoidLines).flatMap((line) => line.key.split("+").map((part) => part.split("~")[0]));

/** Facts already told in this conversation, so the small talk moves on: "last_result". */
export const toldFacts = (career, convId) => new Set(usedKeys(career, convId).map((part) => /:fact\.([a-z_]+)#/.exec(part)?.[1]).filter(Boolean));
