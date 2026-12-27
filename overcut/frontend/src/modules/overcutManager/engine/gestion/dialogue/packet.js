/**
 * What the model may know of a conversation (GESTION-VIVA §8.4; RF-INB-04). Marks and words only: no real name, no figure of
 * the table, nothing the engine keeps to itself. The same packet feeds the game and the training.
 */

import balance from "../../../data/balance/gestion.json";
import { rulesFor } from "../../rules";
import { conversationOf, factsFor, legalActs } from "../acts";
import { viewDeal } from "../deals";
import { relationReasons, relationWord } from "../relations";
import { refId, refKind } from "./contract";
import { rawText, textOf } from "./templates";
import { transcriptOf } from "./transcript";

/** Things the year does not have, from its own rules. */
export const absentIn = (year) => {
  let rules = {};
  try {
    rules = rulesFor(year);
  } catch (error) {
    rules = {};
  }
  const system = rules.energy?.system || "none";
  return [
    ["safety_car", !rules.raceControl?.safetyCar], ["kers", system !== "kers"], ["drs", !rules.drs?.enabled], ["ers", !rules.energy?.ers], ["vsc", !rules.raceControl?.vsc],
    ["cost_cap", !rules.budgetCap], ...Object.entries(balance.eraFrom).map(([id, from]) => [id, year < from]),
  ].filter(([, missing]) => missing).map(([id]) => id);
};

const REAL = new Set(["driver", "staff", "team"]);
/** Only what anybody in the paddock can see. What he keeps to himself is `known` once he has told it. */
const traitsOf = (career, ref, deal) => {
  const driver = refKind(ref) === "driver" ? career.world.drivers[refId(ref)] : null;
  const age = driver?.age;
  return [
    ...(age ? [age <= balance.talk.young ? "young" : age >= balance.talk.veteran ? "veteran" : null] : []), driver && (driver.morale ?? 70) < balance.talk.moodBad ? "unhappy" : null,
    ...(deal?.known.w || []).slice(0, 2).map((issue) => `values_${issue}`),
  ].filter(Boolean);
};

const tableOf = (view) => (view?.issues || []).map((issue) => {
  const shown = (value, side) => (value === null || value === undefined ? null : issue.kind === "word" ? String(value) : `{${issue.id}_${side}}`);
  return { issue: issue.id, mine: shown(issue.mine, "mine"), theirs: shown(issue.theirs, "theirs"), gap: issue.gap };
});

/** The last things said, with their marks in place. What the player typed goes with the names already masked. */
export const recentOf = (career, convId, lang, max = balance.turn.recentLines, mask = (text) => text) => transcriptOf(career, convId).slice(-max).map((line) => ({ who: line.who === "me" ? "me" : "them", text: (line.by === "text" ? mask(line.text) : rawText(line, line.key ? lang : line.lang)).slice(0, 160) }));

/** `facts` replaces the ones of the conversation by those of a reaction, with the marks its line may use. */
export const buildPacket = (career, convId, { lang = "es", speaker = null, facts = null, mask } = {}) => {
  const conv = conversationOf(career, convId);
  if (!conv) return null;
  const who = speaker || conv.actor;
  const deal = conv.dealId ? career.gestion.deals[conv.dealId] : null;
  const legal = legalActs(career, convId);
  const reasons = relationReasons(career, who);
  const unique = (values) => [...new Set(values.filter(Boolean))];
  return {
    v: 1, type: conv.type, lang,
    era: { year: career.year, phase: career.phase, round: career.round, races: career.world.races.length, absent: absentIn(career.year) },
    me: { role: "principal", own: Boolean(career.ownTeam) },
    other: { slot: refKind(who), kind: refKind(who), real: REAL.has(refKind(who)), traits: traitsOf(career, who, deal), address: "tu" },
    relation: { word: relationWord(career, who), reason: reasons[0]?.kind || null },
    table: deal ? tableOf(viewDeal(career, conv.dealId)) : [],
    legal: {
      acts: unique(legal.map((entry) => entry.act)), topics: unique(legal.filter((entry) => entry.act === "ask").map((entry) => entry.topic)), options: unique(legal.map((entry) => entry.option)),
      clauses: unique(legal.flatMap((entry) => entry.terms?.clauses || [])).filter((id) => typeof id === "string"),
      terms: unique(legal.filter((entry) => ["propose", "ultimatum", "promise"].includes(entry.act)).flatMap((entry) => Object.keys(entry.terms || {}))).filter((id) => id !== "clauses"),
      roles: unique(legal.flatMap((entry) => entry.terms?.role?.options || [])),
      optionText: Object.fromEntries(legal.filter((entry) => entry.option).map((entry) => [entry.option, textOf(entry.label.key, entry.label.slots, { lang }) || null]).filter(([, text]) => text)),
    },
    facts: (facts || factsFor(career, convId).slice(0, balance.turn.chatFacts).map((fact) => ({ kind: fact.kind, polarity: fact.polarity, slots: Object.keys(fact.slots) }))).map((fact, index) => ({ id: `f${index + 1}`, ...fact })),
    memory: reasons.slice(0, 2).map((reason) => ({ kind: reason.kind, slots: ["year_past"] })),
    recent: recentOf(career, convId, lang, balance.turn.recentLines, mask),
  };
};
