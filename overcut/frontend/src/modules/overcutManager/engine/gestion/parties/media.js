/**
 * Talking with a journalist (GESTION-VIVA §7.5, §8.2 `media`; RF-INB-05, RF-INB-06). When there is an appointment he asks and
 * you take a position; any other day you ask. He tells a rumour only when his own source has it: with nothing in his
 * notebook, he says so.
 */

import { reaction, requiredOf, legal } from "../acts";
import { chatFacts, fact, teamRowOf, driverRowOf } from "../dialogue/chatFacts";
import { appointmentOf, bestOwn, outletOf, positionsFor, skipPress, takePosition, targetPosition, wentBadly } from "../press";
import { rumourFacts, rumourOf, storyOf, tellNow } from "../rumours";

const DELEGATE = "press:delegate";

const say = (act, reason, conv, list = [], extra = {}) => reaction(act, reason, conv.actor, { facts: list, required: requiredOf(list), answers: list.map((entry) => entry.id), ...extra });
const dueFor = (career, conv) => {
  const due = appointmentOf(career);
  return due?.actor === conv.actor ? due : null;
};

const resultFact = (career) => {
  const race = career.season.results[career.season.results.length - 1];
  const best = bestOwn(career);
  return best ? fact("last_result", { position: best.position, race: race.name }, wentBadly(career) ? -1 : 1) : null;
};
const teamFact = (career) => {
  const row = teamRowOf(career);
  return row ? fact("team_form", { position: row.position }, row.position <= (career.board.expected ?? row.position) ? 1 : -1) : null;
};
const nextFact = (career) => {
  const next = career.world.races[career.round];
  return next ? fact("next_race", { race: next.name }) : null;
};

/** The question in turn, with the fact it is born from. */
const questionOf = (career, conv) => {
  const due = dueFor(career, conv);
  const [kind, ...rest] = (due?.q[due.step] || "").split(":");
  const ask = (reason, list) => say("ask_back", reason, conv, list.filter(Boolean));
  switch (kind) {
    case "rumour": {
      const rumour = rumourOf(career, rest.join(":"));
      return rumour ? ask("news", rumourFacts(career, rumour, outletOf(conv.actor)?.source).slice(0, 1)) : ask("years", []);
    }
    case "driver": {
      const row = driverRowOf(career, rest.join(":"));
      return row ? ask("seat", [fact("standings", { driver: { ref: `driver:${row.driverId}`, name: row.name }, position: row.position })]) : ask("years", []);
    }
    case "result": {
      const result = resultFact(career);
      return result ? ask("performance", [result]) : ask("car", []);
    }
    case "plans": return teamFact(career) ? ask("target", [teamFact(career)]) : ask("years", []);
    case "next": return ask("timing", [nextFact(career)]);
    default: return null;
  }
};

const facts = (career, conv) => {
  const due = dueFor(career, conv);
  const question = due ? questionOf(career, conv) : null;
  return question?.facts.length ? question.facts : chatFacts(career, conv.actor);
};

/** What he has to tell, if he has anything. */
const tellRumour = (career, conv) => {
  const source = outletOf(conv.actor)?.source;
  const rumour = source ? storyOf(career, source) : null;
  if (!rumour) return [say("evade", "news", conv)];
  tellNow(career, rumour, source);
  return [say("inform", "news", conv, rumourFacts(career, rumour, source))];
};

const ACK = { "press:back_driver": "trust", "press:demand": "performance", "press:take_blame": "seat", "rumour:deny": "news", "rumour:confirm": "satisfied" };

const answer = (career, conv, option) => {
  if (option === DELEGATE) {
    skipPress(career);
    return [say("wait", "timing", conv, [], { outcome: "agreed" })];
  }
  const goal = option === "press:target" ? fact("mandate_target", { position: targetPosition(career) }) : null;
  const result = takePosition(career, option);
  if (result.error) return [say("clarify", "unclear", conv)];
  const heard = goal ? say("thank", "target", conv, [goal]) : ACK[option] ? say("thank", ACK[option], conv) : say("wait", "patience", conv);
  if (result.over) return [heard, say("leave", "satisfied", conv, [], { outcome: "agreed", stance: 1 })];
  return [heard, questionOf(career, conv)];
};

export const media = {
  type: "media",
  family: "media",
  issues: {},
  closed: (career, { actor }) => (outletOf(actor) ? null : "closed"),
  legal: (career, conv, { askActs }) => {
    const due = dueFor(career, conv);
    if (!due) return [...askActs({ topics: ["rumour"] }), ...askActs({ free: true, topics: ["result", "plans"] })];
    return [
      ...positionsFor(career, due).map((option) => legal("choose", { option, ...(option === "press:target" ? { label: { key: "say.target", slots: { position: targetPosition(career) } } } : {}) })),
      ...(due.step === 0 ? [legal("choose", { option: DELEGATE })] : []),
    ];
  },
  facts,
  opening: (career, conv) => questionOf(career, conv) || say("open", "greeting", conv),
  react: (career, conv, act) => {
    if (act.act === "choose") return answer(career, conv, act.option);
    if (act.act !== "ask") return [];
    if (act.topic === "rumour") return tellRumour(career, conv);
    if (act.topic === "result") return [teamFact(career) ? say("inform", "performance", conv, [teamFact(career)]) : say("evade", "performance", conv)];
    return [nextFact(career) ? say("inform", "target", conv, [nextFact(career)]) : say("evade", "target", conv)];
  },
};
