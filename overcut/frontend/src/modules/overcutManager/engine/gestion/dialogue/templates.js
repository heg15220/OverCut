/**
 * The game without a model (GESTION-VIVA §8.6; RF-INB-04, RNF-08): every decision of the engine has a written line in
 * Spanish and English, made of an opening, what moved and what was asked. The choice is drawn with its own seed and changes
 * nothing in the simulation.
 */

import balance from "../../../data/balance/gestion.json";
import { substream } from "../../../../overcutTrayectoria/engine/rng";
import { localizeRaceName } from "../../../../overcutTrayectoria/engine/circuits";
import { formatMoney } from "../../economy";
import { lineFamilies, linesOf } from "../registry";
import { CONVERSATIONS, TERM_KEYS, marksOf } from "./contract";
import { fillMarks, marksOfReaction, placedMarks } from "./marks";
import { toldFacts, usedKeys } from "./transcript";

const familyOf = (type) => CONVERSATIONS[type]?.family || "chat";

/** The variants of a key, in the family of the conversation or in the common one: { family, key, list } or null. */
export const variantsOf = (family, keys) => {
  for (const key of keys) {
    for (const name of [family, "chat"]) {
      const list = linesOf(name)?.lines[key];
      if (list?.length) return { family: name, key, list };
    }
  }
  return null;
};

const MOOD = { "-2": ["broken", "tense"], "-1": ["tense"], 0: ["neutral"], 1: ["cordial"], 2: ["trusted", "cordial"] };
const POLARITY = { "-1": "bad", 0: "flat", 1: "good" };

const choose = (career, seedOf, found, tags, used) => {
  const open = found.list.map((variant, index) => ({ variant, index, id: `${found.family}:${found.key}#${index}` }));
  const fitting = open.filter(({ variant }) => !variant.when || variant.when.some((tag) => tags.includes(tag)));
  const order = substream(career.seed, "dialogue-line", ...seedOf, found.key).shuffle(fitting.length ? fitting : open);
  return order.find((entry) => !used.includes(entry.id)) || order[0];
};

/** A part of the key with the marks it has to be read with: `~count:count_2`. */
const partOf = (id, renames) => [id, ...Object.entries(renames).filter(([from, to]) => from !== to).map(([from, to]) => `${from}:${to}`)].join("~");

/** Small talk brings up to six facts; a line tells two, new ones if there are any. The rest of a reaction is untouched. */
export const spokenReaction = (career, convId, reaction) => {
  if (reaction.reason !== "chat" || !reaction.facts.length || reaction.answers?.length) return reaction;
  const told = toldFacts(career, convId);
  const facts = [...reaction.facts.filter((fact) => !told.has(fact.kind)), ...reaction.facts.filter((fact) => told.has(fact.kind))].slice(0, balance.turn.chatPerTurn);
  return { ...reaction, facts, required: marksOfReaction({ facts }).map(({ mark }) => mark), answers: facts.map((fact) => fact.id) };
};

/** The line of one reaction, by template: { who, by, key, slots, act, reason, lang }. */
export const templateLine = (career, convId, given, { lang = "es", turn = null } = {}) => {
  const conv = career.gestion.convs[convId];
  const reaction = spokenReaction(career, convId, given);
  const family = familyOf(conv.type);
  const marks = marksOfReaction(reaction);
  const used = usedKeys(career, convId);
  const seedOf = [convId, turn ?? (career.gestion.talk[convId]?.length || 0), reaction.speaker];
  const mood = MOOD[reaction.stance] || MOOD[0];
  const parts = [];
  const add = (keys, tags, renames = {}) => {
    const found = variantsOf(family, keys);
    if (!found) return false;
    const { id } = choose(career, seedOf, found, tags, [...used, ...parts.map((part) => part.split("~")[0])]);
    parts.push(partOf(id, renames));
    return true;
  };
  add([`${reaction.act}.${reaction.reason}`, reaction.act], mood);
  // A question that already names what it is about does not tell it again.
  const named = placedMarks(rawText({ key: parts.join("+") }, "es"));
  // What moved on the table: the marks the engine wants shown.
  (reaction.moved || []).filter((entry) => reaction.required.includes(entry.issue)).forEach((entry) => add([`moved.${entry.issue}`], mood));
  // A question is answered with its facts, and so is a complaint.
  const wanted = (reaction.facts || []).filter((fact) => (reaction.answers || []).includes(fact.id) || marks.some((entry) => entry.fact === fact.id && reaction.required.includes(entry.mark)));
  wanted.forEach((fact) => {
    const own = marks.filter((entry) => entry.fact === fact.id).map((entry) => entry.mark);
    if (own.length && own.every((mark) => named.includes(mark))) return;
    const renames = Object.fromEntries(marksOf(fact.kind).map((mark) => [mark, own.find((name) => name.replace(/_\d+$/, "") === mark)]).filter(([, name]) => name));
    add([`fact.${fact.kind}`], [...mood, POLARITY[fact.polarity]], renames);
  });
  const slots = Object.fromEntries(marks.map(({ mark, value }) => [mark, value]));
  return { who: reaction.speaker, by: "template", key: parts.join("+"), slots, act: reaction.act, reason: reaction.reason, lang };
};

// ------------------------------------------------------------ what the player did, in words

/** The line of an act chosen with a button. */
export const actLine = (act, { lang = "es" } = {}) => {
  const slots = {};
  // The exact words of the button, wherever they are written; a decision of a party brings its own.
  const exact = act.topic || act.option ? `me.${act.act}.${act.topic || act.option}` : null;
  const family = exact && ["chat", ...lineFamilies()].find((id) => linesOf(id)?.lines[exact]);
  const parts = [family ? `${family}:${exact}#0` : `chat:me.${act.act}#0`];
  TERM_KEYS.filter((term) => term !== "clauses" && act.terms?.[term] !== undefined).forEach((term) => {
    slots[term] = act.terms[term];
    parts.push(`chat:term.${term}#0`);
  });
  (act.terms?.clauses || []).forEach((clause, index) => {
    const mark = index ? `clause_${index + 1}` : "clause";
    slots[mark] = clause.id;
    parts.push(partOf("chat:term.clause#0", { clause: mark }));
  });
  return { who: "me", by: "button", key: parts.join("+"), slots, act: act.act, ...(act.topic ? { reason: act.topic } : {}), lang };
};

/** The line of what he typed. */
export const textLine = (text, acts = [], { lang = "es" } = {}) => ({ who: "me", by: "text", text, slots: {}, act: acts[0]?.act || "unclear", ...(acts[0]?.topic ? { reason: acts[0].topic } : {}), lang });

// ------------------------------------------------------------ painting

/** The text of a key in a language, with its marks still in place. */
export const rawText = (line, lang = line.lang) => {
  if (!line.key) return line.text || "";
  return line.key.split("+").map((part) => {
    const [id, ...renames] = part.split("~");
    const match = /^([a-z-]+):(.+)#(\d+)$/.exec(id);
    const list = match && linesOf(match[1])?.lines[match[2]];
    if (!list?.length) return "";
    const text = (list[Number(match[3])] || list[0])[lang] || "";
    const names = Object.fromEntries(renames.map((rename) => rename.split(":")));
    return fillMarks(text, (mark) => (names[mark] ? `{${names[mark]}}` : null));
  }).filter(Boolean).join(" ");
};

const WORD_OF = { role: "role", seat: "seat", start: "start", space: "space", part: "part", promise: "promise", clause: "clause", kind: "kind", topic: "topic", goal: "goal", project: "project", source: "source", word: "word" };
const word = (group, value, lang) => {
  for (const family of lineFamilies()) {
    const entry = linesOf(family)?.words?.[group]?.[value];
    if (entry) return entry[lang];
  }
  return null;
};
const plural = (value, lang, es, en) => `${value} ${(lang === "es" ? es : en)[value === 1 ? 0 : 1]}`;
const ORDINAL_EN = (value) => `${value}${value % 100 > 10 && value % 100 < 14 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[value % 10] || "th"}`;

/** One value as it is read. `nameOf(ref, name)` lets the interface hide real names. */
export const slotText = (mark, value, lang = "es", { nameOf = null, career = null } = {}) => {
  const base = mark.replace(/_\d+$/, "").replace(/_old$/, "");
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if (value.ref) return nameOf ? nameOf(value.ref, value.name) : value.name;
    return value[lang] || value.es || "";
  }
  if (typeof value === "string") {
    if (base === "race") return localizeRaceName(value, lang);
    if (["team", "driver", "replace", "subject"].includes(base) && career) {
      const id = value.includes(":") ? value.slice(value.indexOf(":") + 1) : value;
      const known = career.world.drivers[id]?.name || career.world.teams[id]?.name || Object.values(career.staff || {}).find((person) => person?.id === id)?.name;
      if (known) return nameOf ? nameOf(value.includes(":") ? value : `${career.world.teams[id] ? "team" : "driver"}:${id}`, known) : known;
    }
    return word(WORD_OF[base], value, lang) || value;
  }
  switch (base) {
    case "salary": case "bonus": case "amount": return formatMoney(value, lang);
    case "years": return plural(value, lang, ["año", "años"], ["year", "years"]);
    case "weeks": case "notice": return plural(value, lang, ["semana", "semanas"], ["week", "weeks"]);
    case "days": return plural(value, lang, ["día", "días"], ["day", "days"]);
    case "races_left": return plural(value, lang, ["carrera", "carreras"], ["race", "races"]);
    case "points": return plural(value, lang, ["punto", "puntos"], ["point", "points"]);
    case "position": return lang === "es" ? `${value}.º` : ORDINAL_EN(value);
    case "share": return lang === "es" ? `${value} %` : `${value}%`;
    case "count": return value === 0 ? (lang === "es" ? "ninguno" : "none") : String(value);
    default: return String(value);
  }
};

/** One race is left, not "are left". */
const agree = (text, lang) => (lang === "es"
  ? text.replace(/\b([Qq]ueda|[Ff]alta)n (?=1 )/g, "$1 ").replace(/\b([Ss])on (?=1 punto\b)/g, (whole, first) => (first === "S" ? "Es " : "es "))
  : text.replace(/\bare (?=1 )/g, "is "));

/** A line ready to paint, as plain text. A template follows the player's language; written text keeps its own. */
export const renderLine = (line, { lang = "es", career = null, nameOf = null } = {}) => {
  const shown = line.key ? lang : line.lang;
  const text = line.by === "text" ? line.text : agree(fillMarks(rawText(line, shown), (mark) => (line.slots[mark] === undefined ? null : slotText(mark, line.slots[mark], shown, { career, nameOf }))), shown);
  return { text, lang: shown };
};

/** The words of a key outside a conversation (matters, labels): "matter.talk" with its slots. */
export const textOf = (key, slots = {}, { lang = "es", career = null, nameOf = null } = {}) => {
  for (const family of ["chat", ...lineFamilies()]) {
    const list = linesOf(family)?.lines[key];
    if (list?.length) return agree(fillMarks(list[0][lang], (mark) => (slots[mark] === undefined ? null : slotText(mark, slots[mark], lang, { career, nameOf }))), lang);
  }
  return null;
};

export const marksInTemplate = (variant) => [placedMarks(variant.es).sort(), placedMarks(variant.en).sort()];

/** The adapter that is always there. It understands no free text and writes nothing: the talker uses the templates. */
export const templateAdapter = Object.freeze({
  id: "template", version: null, status: () => ({ phase: "none", tier: "none" }), load: async () => null, understand: async () => null, speak: async () => null, countTokens: () => null, unload: async () => {}, remove: async () => {},
});
