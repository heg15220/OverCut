/**
 * Between what is said and what is done (GESTION-VIVA §8.1; RF-INB-04). Pure and asynchronous: it reads the career and
 * never writes it. `interpret` turns a message into acts the player still has to confirm; `phrase` turns the engine's
 * decision into lines. Without a model, or when it fails, the templates answer.
 */

import balance from "../../../data/balance/gestion.json";
import { conversationOf, legalActs, normalizeAct } from "../acts";
import { personOf } from "../relations";
import { CLICK_ACTS, refId } from "./contract";
import { marksOfReaction } from "./marks";
import { guard } from "./guard";
import { buildPacket } from "./packet";
import { roundsRun } from "../clock";
import { localizeRaceName } from "../../../../overcutTrayectoria/engine/circuits";
import { leftoversOf, maskNames, questionsOf, readDeadline, readFragment } from "./parse";
import { messageFits, speakGrammar, speakPrompt, toIntent, understandGrammar, understandPrompt } from "./prompt";
import { rawText, spokenReaction, templateAdapter, templateLine } from "./templates";
import { transcriptOf } from "./transcript";

const surname = (name) => String(name).split(" ").slice(1).join(" ");
const namesOf = (name) => [name, surname(name), String(name).split(" ").pop()].filter((part, index, all) => part && all.indexOf(part) === index);

const firstsOf = (name) => (String(name).includes(" ") ? [String(name).split(" ")[0]] : []);

/** Everybody the player may name, this conversation's people first. */
const peopleOf = (career, conv) => {
  const { drivers, teams } = career.world;
  const own = [conv.actor, ...conv.cast].map((ref) => ({ ref, mark: "driver", names: namesOf(personOf(career, ref)?.name || ""), firsts: firstsOf(personOf(career, ref)?.name || "") }));
  // "Max" is the one on the grid before anybody else of that name.
  const rest = Object.values(drivers).filter((driver) => driver.name && !own.some((entry) => refId(entry.ref) === driver.id)).sort((a, b) => Number(b.status === "grid") - Number(a.status === "grid"))
    .map((driver) => ({ ref: `driver:${driver.id}`, mark: "driver", names: namesOf(driver.name), firsts: firstsOf(driver.name) }));
  return [...own, ...rest, ...Object.values(teams).map((team) => ({ ref: `team:${team.id}`, mark: "team", names: [team.name, team.shortName].filter(Boolean) }))];
};

/** The races of the season as a player may name them, in both languages. */
const racesOf = (career) => career.world.races.map((race, index) => ({
  round: race.round ?? index + 1,
  names: [...new Set(["es", "en"].map((lang) => localizeRaceName(race.name, lang)).flatMap((name) => [name, name.replace(/^GP (?:de |del )?(?:la |los |las )?| (?:GP|Grand Prix)$/g, "")]).concat(race.location || []))],
}));

const unclear = (reason, extra = {}) => ({ status: "unclear", reason, ...extra });

/** One act of the intent in the engine's terms: { act, spans, assumed, read } or null when a piece of it is not in the message. */
const readAct = (career, conv, message, refs, item, whole) => {
  const at = message.indexOf(item.quote);
  if (at < 0) return null;
  const act = { act: item.act, ...(item.topic ? { topic: item.topic } : {}), ...(item.option ? { option: item.option } : {}) };
  const figures = [];
  const flags = [];
  const terms = {};
  let total = null;
  for (const [term, piece] of Object.entries(item.fragments || {})) {
    const start = message.indexOf(piece);
    if (start < 0) return null;
    // "En total" is often just outside the copied piece.
    const read = readFragment(term, piece);
    if (!read) return null;
    figures.push({ start, end: start + piece.length });
    if (read.total || (["salary"].includes(term) && whole.some((found) => found.total && found.start < start + piece.length && start < found.end))) total = term;
    if (read.assumed) flags.push({ kind: "assumed", term });
    if (read.currency && read.currency !== "USD") flags.push({ kind: "currency", term, currency: read.currency });
    terms[term] = read.value;
  }
  // "Nine million in total for three years" is three a year.
  if (total === "salary" && terms.years > 1) terms.salary = Math.round(terms.salary / terms.years);
  if (item.role) terms.role = item.role;
  // The date of an upgrade is often just outside the copied piece, and it is what will be demanded.
  const deadline = item.clauses?.includes("upgrade_by") ? readDeadline(message.slice(at), { races: racesOf(career), run: roundsRun(career) }) : null;
  const dates = deadline && deadline.round === null ? [{ start: at + deadline.start, end: at + deadline.end }] : [];
  if (item.clauses?.length) terms.clauses = item.clauses.map((id) => ({ id, params: id === "upgrade_by" && deadline?.round ? { round: deadline.round } : {} }));
  if (Object.keys(terms).length) act.terms = terms;
  if (item.act === "cite_rival") {
    const named = Object.entries(refs).map(([mark, ref]) => ({ ref, at: message.indexOf(`{${mark}}`) })).filter((entry) => entry.at >= 0);
    act.target = (named.find((entry) => entry.at >= at && entry.at < at + item.quote.length) || named[0])?.ref;
  }
  return { act, figures, dates, flags, span: { start: at, end: at + item.quote.length }, clauses: item.clauses || [] };
};

/** One line of the model for one reaction, checked twice; null when neither try is good. */
const written = async (adapter, career, convId, reaction, { lang, message, signal, onToken, seed }) => {
  const packet = buildPacket(career, convId, { lang, speaker: reaction.speaker });
  const count = (text) => adapter.countTokens?.(text);
  const prompt = await speakPrompt(packet, reaction, { message, countTokens: count });
  const recent = transcriptOf(career, convId).slice(-balance.turn.avoidLines).map((line) => rawText(line));
  const names = Object.values(career.world.drivers).filter((driver) => driver.name).map((driver) => driver.name);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (signal?.aborted) return null;
    const answer = await adapter.speak(prompt, speakGrammar(reaction), { signal, onToken, seed: seed + attempt });
    if (!answer) return null;
    if (guard(answer.text, { reactions: [reaction], packet, recent, finished: answer.finished, names }).ok) return answer.text.trim();
  }
  return null;
};

export const createTalker = ({ adapter = templateAdapter, lang = "es" } = {}) => ({
  adapter,
  lang,

  /**
   * What did the player say? `ready`: nothing that needs a click. `confirm`: show the card with `acts`. `choose`: two
   * readings, in `alternatives`. `unclear`, with a `reason`. `unavailable`: no model. `leftovers` is what nobody understood.
   */
  async interpret(career, convId, text, { signal } = {}) {
    const conv = conversationOf(career, convId);
    const typed = String(text || "").trim();
    if (!conv || conv.closed !== null) return unclear("closed");
    if (!typed) return unclear("empty");
    if (typed.length > balance.turn.messageChars) return unclear("too_long");
    const people = peopleOf(career, conv);
    const { text: message, refs } = maskNames(typed, people);
    let raw = null;
    let packet = null;
    try {
      const count = (value) => adapter.countTokens?.(value);
      if (adapter !== templateAdapter && !(await messageFits(typed, count))) return unclear("too_long");
      packet = buildPacket(career, convId, { lang, mask: (value) => maskNames(value, people).text });
      raw = await adapter.understand(await understandPrompt(packet, message, { countTokens: count }), understandGrammar(packet), { signal });
    } catch (error) {
      raw = null;
    }
    if (raw === null || raw === undefined || signal?.aborted) return { status: "unavailable" };
    const intent = toIntent(raw, packet);
    if (!intent) return unclear("format");
    const whole = questionsOf(message);
    const readings = intent.acts.map((item) => readAct(career, conv, message, refs, item, whole)).filter(Boolean);
    const seen = [];
    const refused = [];
    readings.forEach((reading) => {
      const act = normalizeAct(career, convId, reading.act);
      if (act.error) refused.push({ act: reading.act.act, error: act.error });
      else if (!seen.some((other) => JSON.stringify(other.act) === JSON.stringify(act))) seen.push({ ...reading, act });
    });
    const leftovers = leftoversOf(message, {
      figures: [...readings.flatMap((entry) => entry.figures), ...seen.filter((entry) => !entry.act.terms).map((entry) => entry.span)],
      asked: seen.filter((entry) => ["ask", "small_talk", "off_topic"].includes(entry.act.act)).map((entry) => entry.span), clauses: seen.flatMap((entry) => entry.clauses), allowed: packet.legal.clauses,
      dates: readings.flatMap((entry) => entry.dates),
    });
    const extra = { leftovers, ...(refused.length ? { refused } : {}), ...(seen.some((entry) => entry.flags.length) ? { flags: seen.flatMap((entry) => entry.flags) } : {}) };
    if (!seen.length) return unclear(refused.length ? refused[0].error : "quote", extra);
    const kinds = seen.map((entry) => entry.act.act);
    const clash = new Set(seen.map((entry) => `${entry.span.start}-${entry.span.end}`)).size !== seen.length || (kinds.includes("propose") && kinds.includes("accept"));
    if (clash) return { status: "choose", alternatives: seen.map((entry) => [entry.act]), ...extra };
    const acts = seen.map((entry) => entry.act);
    if (kinds.length === 1 && kinds[0] === "unclear") return unclear("unclear", { acts, ...extra });
    const legal = legalActs(career, convId);
    const click = acts.some((act) => CLICK_ACTS.includes(act.act) || legal.some((entry) => entry.act === act.act && (entry.topic || null) === (act.topic || null) && entry.needsClick));
    // What was not understood has to be seen before anything is done with the rest.
    return { status: click || leftovers.length ? "confirm" : "ready", acts, ...extra };
  },

  /** The lines of these reactions, one per person, in order. `onToken(index, piece, textSoFar)` while the model writes. */
  async phrase(career, convId, reactions, { signal, onToken, message = "" } = {}) {
    const conv = conversationOf(career, convId);
    const lines = [];
    if (!conv) return lines;
    const masked = message ? maskNames(message, peopleOf(career, conv)).text : "";
    const turn = transcriptOf(career, convId).length;
    for (let index = 0; index < reactions.length; index += 1) {
      const reaction = spokenReaction(career, convId, reactions[index]);
      const line = templateLine(career, convId, reaction, { lang, turn: turn + index });
      let text = null;
      if (adapter !== templateAdapter && !signal?.aborted) {
        try {
          text = await written(adapter, career, convId, reaction, { lang, message: masked, signal, seed: (turn + index) * 2 + 1, ...(onToken ? { onToken: (piece, sofar) => onToken(index, piece, sofar) } : {}) });
        } catch (error) {
          text = null;
        }
      }
      if (text && !signal?.aborted) {
        const { key, ...rest } = line;
        lines.push({ ...rest, by: "model", text, slots: Object.fromEntries(marksOfReaction(reaction).map(({ mark, value }) => [mark, value])), ...(adapter.version ? { model: String(adapter.version) } : {}) });
      } else lines.push(line);
    }
    return lines;
  },
});
