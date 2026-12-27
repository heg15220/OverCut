/**
 * What each lane adds to the management layer (GESTION-VIVA §4, §6). Importing this file does nothing: the files in
 * `lanes/` register, and a test registers its own. Whatever nobody has registered answers `null` or is not legal; it never
 * throws, so the game runs the same while a lane is still empty.
 */

import { CONVERSATIONS, EFFECTS, HOOKS, MEASURES, OBLIGATION_KINDS, isRef } from "./dialogue/contract";

const books = { parties: new Map(), measures: new Map(), facts: new Map(), effects: new Map(), hooks: new Map(), matters: new Map(), stories: new Map(), lines: new Map() };

export const registerParty = (party) => {
  if (!CONVERSATIONS[party?.type]) throw new Error(`gestion: unknown conversation type "${party?.type}"`);
  books.parties.set(party.type, party);
};
export const partyOf = (type) => books.parties.get(type) || null;

/** `fn(career, args)` → number | boolean | string | null. Null: it cannot be known yet. */
export const registerMeasure = (id, fn) => {
  if (!MEASURES.includes(id)) throw new Error(`gestion: unknown measure "${id}"`);
  books.measures.set(id, fn);
};
export const readMeasure = (career, id, args = {}) => {
  const value = books.measures.get(id)?.(career, args);
  return value === undefined || Number.isNaN(value) ? null : value;
};

/** `fn(career, cast)` → value | null. Null: whatever asked for it is not a candidate. */
export const registerFact = (id, fn) => books.facts.set(id, fn);
export const hasFact = (id) => books.facts.has(id);
export const readFact = (career, id, cast = {}) => books.facts.get(id)?.(career, cast) ?? null;

export const registerEffect = (id, fn) => {
  if (!EFFECTS[id]) throw new Error(`gestion: unknown effect "${id}"`);
  books.effects.set(id, fn);
};
export const hasEffect = (id) => books.effects.has(id);

const okParam = (rule, value) => {
  if (Array.isArray(rule)) return typeof rule[0] === "number" ? Number.isFinite(value) && value >= rule[0] && value <= rule[1] : rule.includes(value);
  if (rule === "ref") return isRef(value);
  if (rule === "text") return typeof value === "string" && value.length > 0 && value.length <= 96;
  if (rule === "boolean") return typeof value === "boolean";
  if (rule === "object" || rule === "condition") return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  return value !== undefined && typeof value !== "function";
};

/** Is it one of the closed effects, with its parameters inside their limits? A `$name` stands for someone of the cast. */
export const validEffect = (effect, cast = null) => {
  const rules = EFFECTS[effect?.type];
  if (!rules) return false;
  const known = Object.keys(rules).map((key) => key.replace("?", ""));
  if (Object.keys(effect).some((key) => key !== "type" && !known.includes(key))) return false;
  return Object.entries(rules).every(([name, rule]) => {
    const key = name.replace("?", "");
    let value = effect[key];
    if (value === undefined || value === null) return name.endsWith("?");
    if (typeof value === "string" && value.startsWith("$")) {
      if (!cast) return true;
      value = cast[value.slice(1)];
    }
    return okParam(rule, value);
  });
};

/** Put the people of the cast where the effect names them with `$role`. */
const resolved = (effect, cast) => Object.fromEntries(Object.entries(effect).map(([key, value]) => [key, typeof value === "string" && value.startsWith("$") ? cast?.[value.slice(1)] : value]));

/**
 * The only way an option, a clause or a story changes something. `{ dry: true }` asks whether it could be done, so an option
 * nobody can pay for is never offered (DF-4).
 */
export const applyEffect = (career, effect, cast = {}, { dry = false } = {}) => {
  const fn = books.effects.get(effect?.type);
  if (!fn) return { error: "unknown" };
  if (!validEffect(effect, cast)) return { error: "invalid" };
  return fn(career, resolved(effect, cast), { cast, dry }) || { ok: true };
};

/** Can every effect of an option be applied right now, one after another? Cash is added up. */
export const canApply = (career, effects = [], cast = {}) => {
  let spent = 0;
  for (const effect of effects) {
    const answer = applyEffect(career, effect, cast, { dry: true });
    if (answer.error) return false;
    spent += Math.min(0, answer.amount || 0);
  }
  return spent === 0 || career.finances.balance + spent >= 0;
};

/** `fn(career, context)`; `order` places it against the core's own work (contract.js ORDER). One hook per name and fn id. */
export const registerHook = (name, order, fn) => {
  if (!HOOKS.includes(name)) throw new Error(`gestion: unknown hook "${name}"`);
  const list = books.hooks.get(name) || [];
  if (list.some((entry) => entry.fn === fn)) return;
  list.push({ order, fn });
  list.sort((a, b) => a.order - b.order);
  books.hooks.set(name, list);
};
export const hooksOf = (name) => books.hooks.get(name) || [];

/** `fn(career)` → matter[]: something that waits on the desk, worked out each time and never saved. */
export const registerMatterSource = (id, fn) => books.matters.set(id, fn);
export const matterSources = () => [...books.matters.entries()];

/**
 * The stories (stories/index.js). `desk.options(career, ref)` → [{ option: "story:<choice>", cost?, label? }] for the open
 * milestone of that person; `desk.choose(career, ref, option)` → Reaction[] | { error }. A story is answered with `choose`.
 */
export const registerStoryDesk = (desk) => books.stories.set("desk", desk);
export const storyDesk = () => books.stories.get("desk") || null;

/** The written lines of a family (data/dialogue/<family>.json). */
export const registerLines = (family, json) => books.lines.set(family, json);
export const linesOf = (family) => books.lines.get(family) || null;
export const lineFamilies = () => [...books.lines.keys()];

/** Tests: work on a copy of the registry and put the real one back with the function this returns. */
export const isolateRegistry = ({ empty = false } = {}) => {
  const kept = Object.fromEntries(Object.entries(books).map(([name, map]) => [name, new Map([...map].map(([key, value]) => [key, Array.isArray(value) ? [...value] : value]))]));
  if (empty) Object.values(books).forEach((map) => map.clear());
  return () => Object.entries(kept).forEach(([name, map]) => {
    books[name].clear();
    map.forEach((value, key) => books[name].set(key, value));
  });
};

export const isObligationKind = (kind) => OBLIGATION_KINDS.includes(kind);
