/**
 * How a conversation starts (GESTION-VIVA §8.1, RF-INB-04): the engine opens it and the other person's first line goes into
 * the transcript, so a reload paints it again without writing anything new. Pure: the shell runs it inside `act`.
 */

import { endConversation, openConversations, openingOf, startConversation } from "../../engine/gestion/acts";
import { CONVERSATIONS, refKind } from "../../engine/gestion/dialogue/contract";
import { templateLine } from "../../engine/gestion/dialogue/templates";
import { appendLine, transcriptOf } from "../../engine/gestion/dialogue/transcript";
import { partyOf } from "../../engine/gestion/registry";
import { castable } from "../../engine/gestion/relations";

/** What kind of conversation somebody has when nothing says it: the first one of his that exists in this game. */
export const typeFor = (career, actor) => {
  const kind = refKind(actor);
  const own = kind === "driver" && career.world.teams[career.teamId]?.drivers.concat(career.world.teams[career.teamId].reserve || []).includes(actor.slice(7));
  const order = own ? ["driver_talk", "driver_deal"] : Object.keys(CONVERSATIONS).filter((type) => type !== "driver_talk");
  return order.find((type) => CONVERSATIONS[type]?.actors.includes(kind) && partyOf(type)) || null;
};

/** The race engineer sits in when a driver talks about his car: then the car has two voices. */
const castFor = (career, type) => {
  const engineer = career.staff?.engineering?.id && `staff:${career.staff.engineering.id}`;
  return type === "driver_talk" && engineer && castable(career, engineer) ? [engineer] : [];
};

export const beginTalk = (career, { type: given = null, actor, cast = null, subject = null }, lang) => {
  const type = given || typeFor(career, actor);
  if (!type) return { error: "closed" };
  const ask = { type, actor, cast: cast || castFor(career, type), subject };
  let answer = startConversation(career, ask);
  if (answer.error === "limit") {
    // Too many left open: the oldest one without a table on it is let go.
    const idle = openConversations(career).filter((conv) => !conv.dealId).sort((a, b) => a.opened - b.opened)[0];
    if (idle) {
      endConversation(career, idle.id);
      answer = startConversation(career, ask);
    }
  }
  if (answer.error) return answer;
  if (!transcriptOf(career, answer.convId).length) {
    const first = openingOf(career, answer.convId);
    if (first) appendLine(career, answer.convId, templateLine(career, answer.convId, first, { lang }));
  }
  return answer;
};
