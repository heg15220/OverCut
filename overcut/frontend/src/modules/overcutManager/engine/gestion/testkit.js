/**
 * Tools for the tests of every lane (GESTION-VIVA §5.5, §6, §13; RNF-05, RNF-11). It is not part of the game: only tests
 * and scripts import it. It takes the engine's functions as arguments, so it never imports career.js either.
 */

import { substream } from "../../../overcutTrayectoria/engine/rng";
import { dateOf } from "./clock";
import { ACTS, CONVERSATIONS, CONVERSATION_TYPES, FACTS, IDLE_ACTS, REACTION_ACTS, REACTION_REASONS, OUTCOMES, isRef, marksOf } from "./dialogue/contract";
import { guard } from "./dialogue/guard";
import { marksOfReaction } from "./dialogue/marks";
import { rawText, renderLine, templateLine } from "./dialogue/templates";
import { fact } from "./dialogue/chatFacts";
import { ensureGestion } from "./state";
import { hasEffect, isolateRegistry, registerEffect, registerHook, registerLines, registerMeasure, registerParty } from "./registry";

export const clone = (value) => JSON.parse(JSON.stringify(value));

/** Work on a private copy of the registry; call what it returns when the test ends. `empty` starts with nothing at all. */
export const isolate = (options) => isolateRegistry(options);

/** A career with the management layer. `engine`: { createCareer, context }. */
export const openTestCareer = ({ createCareer, context }, options = {}) => {
  const career = createCareer(context, { year: 2012, teamId: "sauber", managerName: "Test", seed: "kit", ...options });
  ensureGestion(career);
  return career;
};

// ------------------------------------------------------------ people to talk to

const ISSUES = {
  staff_deal: { salary: { kind: "money", min: 100000, max: 2000000 }, years: { kind: "years", min: 1, max: 3 }, notice: { kind: "count", min: 0, max: 12, better: "low" } },
  sponsor_deal: { amount: { kind: "money", min: 500000, max: 9000000, better: "low" }, years: { kind: "years", min: 1, max: 3 }, days: { kind: "count", min: 0, max: 8 }, space: { kind: "word", values: { sidepod: 1, nose: 0.5, helmet: 0.2 } } },
  supplier_deal: { amount: { kind: "money", min: 1000000, max: 20000000 }, years: { kind: "years", min: 1, max: 3 } },
  board_mandate: { position: { kind: "position", min: 1, max: 12, better: "low" }, amount: { kind: "money", min: 0, max: 20000000, better: "low" } },
  investor_deal: { share: { kind: "share", min: 5, max: 15 }, amount: { kind: "money", min: 1000000, max: 60000000, better: "low" } },
  rival_deal: { amount: { kind: "money", min: 100000, max: 15000000 }, years: { kind: "years", min: 1, max: 3 } },
};
const OPENING = {
  staff_deal: { salary: 400000, years: 1, notice: 8 }, sponsor_deal: { amount: 6000000, years: 1, days: 2, space: "nose" }, supplier_deal: { amount: 4000000, years: 1 }, board_mandate: { position: 8, amount: 9000000 },
  investor_deal: { share: 8, amount: 40000000 }, rival_deal: { amount: 1000000, years: 1 },
};

/**
 * An adapter that behaves, for a type whose real one is not there yet. `over` replaces any field. A table type trades on the
 * common table; the rest answer questions and take options.
 */
export const fakeParty = (type, over = {}) => {
  const spec = CONVERSATIONS[type];
  if (type === "driver_deal") {
    return { type, family: spec.family, issues: { salary: { kind: "money", min: 1, max: 5e7 }, years: { kind: "years", min: 1, max: 3 } }, open: () => ({}), legal: (career, conv, tools) => tools.askActs(), facts: () => [fact("rivals_interested", { count: 1 }, 1)], commit: () => ({ ok: true }), react: () => [], ...over };
  }
  if (!spec.deal) return { type, family: spec.family, issues: {}, legal: (career, conv, tools) => tools.askActs({ free: true }), facts: () => [fact("next_race", { race: "Monaco Grand Prix" })], react: () => [], ...over };
  return {
    type, family: spec.family, issues: ISSUES[type],
    open: () => ({ hidden: { alt: 0.5, need: 0 }, mine: { ...OPENING[type] } }),
    legal: (career, conv, tools) => tools.table(),
    facts: () => [fact("alternative", { kind: "stay" }), fact("private_limit", {}, 0, { private: true })],
    commit: () => ({ ok: true, txs: [], obligations: [] }),
    react: () => [], ...over,
  };
};

/** Somebody for every type; the real ones already registered stay unless `all`. Pass `parties` to use your own. */
export const registerFakes = ({ parties = {}, types = CONVERSATION_TYPES } = {}) => types.forEach((type) => registerParty(parties[type] || fakeParty(type)));
export { registerEffect, registerHook, registerLines, registerMeasure, hasEffect };

/** Who to call for each type, in this career. */
export const actorFor = (career, type) => ({
  driver: `driver:${career.world.teams[career.teamId].drivers[0]}`, agent: `agent:${career.world.teams[career.teamId].drivers[0]}`, staff: `staff:${Object.values(career.staff).find((person) => person && !person.real)?.id}`, sponsor: "sponsor:northline", supplier: "supplier:apex",
  board: "board:1", investor: "investor:1", investors: "investors", team: `team:${Object.keys(career.world.teams).find((id) => id !== career.teamId)}`, media: "media:gazette",
}[CONVERSATIONS[type].actors[0]]);

// ------------------------------------------------------------ models

const WORDS = "trato prometo hecho dinero contrato manana gracias nunca coche equipo {salary} {count} 4 Schumacher the deal signed".split(" ");
/** An adapter that answers anything: well-formed nonsense, broken JSON, empty lines, lies. Seeded, so a failure repeats. */
export const chaosAdapter = (seed = "chaos") => {
  const stream = substream(seed, "adapter");
  return {
    id: "chaos", version: "chaos-1", status: () => ({ phase: "ready", tier: "full" }), load: async () => null, unload: async () => {}, remove: async () => {}, countTokens: () => null,
    understand: async (prompt) => {
      const message = prompt.user.split(/MENSAJE |MESSAGE /).pop();
      if (stream.chance(0.2)) return stream.pick([null, {}, { acts: "x" }, { acts: [] }, { acts: [{ a: "sell_team", q: "x" }] }, 7]);
      return { acts: Array.from({ length: stream.int(1, 3) }, () => ({ a: stream.pick(ACTS), q: stream.chance(0.7) ? message.slice(0, stream.int(1, 50)) : "inventado", ...(stream.chance(0.4) ? { t: stream.pick(["mood", "terms", "promise", "zzz"]) } : {}), ...(stream.chance(0.4) ? { s: message.slice(0, 12) || "x", y: "dos" } : {}), ...(stream.chance(0.3) ? { c: ["equal_role"] } : {}) })) };
    },
    speak: async () => (stream.chance(0.1) ? null : { text: `${Array.from({ length: stream.int(1, 60) }, () => stream.pick(WORDS)).join(" ")}${stream.pick([".", "", "?"])}`, finished: stream.chance(0.8) }),
  };
};

/** An adapter that says exactly what it is told: `answers` maps a message to the compact JSON, `lines` are used in turn. */
export const scriptedAdapter = ({ answers = {}, lines = [] } = {}) => {
  const left = [...lines];
  const asked = [];
  return {
    id: "scripted", version: "scripted-1", asked, status: () => ({ phase: "ready", tier: "full" }), load: async () => null, unload: async () => {}, remove: async () => {}, countTokens: () => null,
    understand: async (prompt, grammar) => {
      asked.push({ kind: "understand", prompt, grammar });
      const message = prompt.user.split(/\n(?:MENSAJE|MESSAGE) /).pop();
      return answers[message] ?? null;
    },
    speak: async (prompt, grammar, { onToken } = {}) => {
      asked.push({ kind: "speak", prompt, grammar });
      const next = left.shift();
      if (next === undefined) return null;
      const answer = typeof next === "string" ? { text: next, finished: true } : next;
      onToken?.(answer.text, answer.text);
      return answer;
    },
  };
};

// ------------------------------------------------------------ checks

/** What is wrong with the reactions of an adapter: [] when they follow the contract. */
export const checkReactions = (reactions) => {
  const wrong = [];
  if (!Array.isArray(reactions) || !reactions.length || reactions.length > 2) return ["one or two reactions"];
  reactions.forEach((entry) => {
    if (!REACTION_ACTS.includes(entry.act)) wrong.push(`act ${entry.act}`);
    if (!REACTION_REASONS.includes(entry.reason)) wrong.push(`reason ${entry.reason}`);
    if (!isRef(entry.speaker)) wrong.push(`speaker ${entry.speaker}`);
    if (entry.outcome && !OUTCOMES.includes(entry.outcome)) wrong.push(`outcome ${entry.outcome}`);
    if (!(entry.stance >= -2 && entry.stance <= 2)) wrong.push(`stance ${entry.stance}`);
    const marks = marksOfReaction(entry).map((item) => item.mark);
    (entry.required || []).filter((mark) => !marks.includes(mark)).forEach((mark) => wrong.push(`required {${mark}} has no value`));
    (entry.answers || []).filter((id) => !entry.facts.some((item) => item.id === id)).forEach((id) => wrong.push(`answers unknown fact ${id}`));
    entry.facts.forEach((item) => {
      if (!FACTS[item.kind]) wrong.push(`fact ${item.kind}`);
      else Object.keys(item.slots).filter((mark) => !marksOf(item.kind).includes(mark)).forEach((mark) => wrong.push(`${item.kind} has no {${mark}}`));
      FACTS[item.kind]?.filter((mark) => !mark.endsWith("?") && item.slots[mark] === undefined).forEach((mark) => wrong.push(`${item.kind} lacks {${mark}}`));
      if (item.private) wrong.push(`private fact ${item.kind}`);
    });
  });
  return wrong;
};

/** Every reaction must have its template, in both languages, and pass the guard. Returns what is wrong. */
export const checkLines = (career, convId, reactions) => ["es", "en"].flatMap((lang) => reactions.flatMap((entry) => {
  const line = templateLine(career, convId, entry, { lang });
  const first = line.key.split("+")[0];
  if (!line.key) return [`${lang} ${entry.act}.${entry.reason}: no template`];
  const { text } = renderLine(line, { lang, career });
  const spoken = { ...entry, facts: entry.facts.filter((item) => line.key.includes(`fact.${item.kind}#`)), answers: (entry.answers || []) };
  const verdict = entry.reason === "chat" ? guard(rawText(line, lang), { reactions: [{ ...spoken, required: [], answers: [] }], packet: { lang, era: { absent: [] } } }) : guard(rawText(line, lang), { reactions: [entry], packet: { lang, era: { absent: [] } } });
  return [verdict.ok ? null : `${lang} ${first}: ${verdict.code} · ${rawText(line, lang)}`, /[{}]/.test(text) ? `${lang} ${first}: mark not filled · ${text}` : null].filter(Boolean);
}));

/** Run `play(act)` through every legal act that needs no parameters, on copies, and give back what each one answered. */
export const eachLegalAct = (career, convId, { legalActs, submitAct }) => legalActs(career, convId).filter((entry) => !(entry.target === "any")).map((entry) => {
  const copy = clone(career);
  const { act, topic, option, terms, target } = entry;
  const raw = { act, ...(topic ? { topic } : {}), ...(option ? { option } : {}), ...(target ? { target } : {}), ...(act === "promise" && terms ? { terms: { ...(terms.years ? { years: terms.years.min } : {}), ...(terms.clauses?.length ? { clauses: [{ id: terms.clauses[0], params: {} }] } : {}) } } : {}) };
  return { act: raw, idle: IDLE_ACTS.includes(act), career: copy, answer: submitAct(copy, convId, raw) };
});

// ------------------------------------------------------------ recording and repeating

/**
 * §5.5: write down, outside the career, every public call that changes it. `api` is { name: (career, ...args) => … }.
 * Returns { api, list }: use the new api to play, then `replay` the list from a copy of the first career.
 */
export const record = (api) => {
  const list = [];
  const wrapped = Object.fromEntries(Object.entries(api).map(([name, fn]) => [name, (career, ...args) => {
    list.push({ step: career.gestion?.clock.last || "", day: career.round < career.world.races.length ? dateOf(career) : "", name, args: clone(args) });
    return fn(career, ...args);
  }]));
  return { api: wrapped, list };
};
export const replay = (career, list, api) => {
  list.forEach(({ name, args }) => api[name](career, ...clone(args)));
  return career;
};
