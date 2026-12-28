/**
 * The names and words a conversation is painted with (GESTION-VIVA §8.6, §9.2; RNF-08). The sentences of the people come
 * from the engine's templates; here are the names, which the player may ask to hide, and the words of the relation.
 */

import { substream } from "../../../overcutTrayectoria/engine/rng";
import { inventPerson } from "../../engine/names";
import { castPerson, personOf } from "../../engine/gestion/relations";
import { refId, refKind } from "../../engine/gestion/dialogue/contract";
import { renderLine, slotText, textOf } from "../../engine/gestion/dialogue/templates";
import { activeObligations } from "../../engine/gestion/obligations";
import { locale } from "../locale";
import { raceNames, t } from "../texts";

const REAL = ["driver", "staff"];

/** Is this somebody who exists outside the game? Only then the invented name matters. */
export const isReal = (career, ref) => {
  const kind = refKind(ref);
  if (kind === "driver") return career.world.drivers[refId(ref)]?.real !== false;
  if (kind === "staff") return Object.values(career.staff || {}).some((person) => person?.id === refId(ref) && person.real === true);
  return false;
};

/** The name shown for a reference. With real names off, a real person gets one invented name, the same all career. */
export const nameOf = (career) => (ref, name) => {
  if (ref === "board") return t("La directiva", "The board");
  if (ref === "investors") return t("Los inversores", "The investors");
  if (career.gestion?.prefs?.realNames !== false || !REAL.includes(refKind(ref)) || !isReal(career, ref)) return name;
  return inventPerson(substream(career.seed, "alias", ref)).name;
};

export const personName = (career, ref) => {
  const person = personOf(career, ref);
  return nameOf(career)(ref, person?.name || castPerson(career, ref)?.name || "");
};

/** Race names as the rest of the game writes them: a pack may carry a name the engine's list does not know. */
const shownSlots = (slots = {}) => Object.fromEntries(Object.entries(slots).map(([mark, value]) => [mark, /^race(_|$)/.test(mark) && typeof value === "string" ? raceNames(value) : value]));

/** "An upgrade by the agreed date" says which date: the race that was promised to this person. */
export const datedSlots = (career, person, slots = {}) => {
  const round = Object.values(slots).some((value) => value === "upgradeBy" || value === "upgrade_by") && activeObligations(career, person).find((entry) => entry.kind === "upgradeBy")?.cond.window.round;
  const race = round && career.world.races[round - 1];
  if (!race) return slots;
  const { es, en } = raceNames(race.name);
  const text = { es: `una mejora antes del ${es}`, en: `an upgrade before the ${en}` };
  return Object.fromEntries(Object.entries(slots).map(([mark, value]) => [mark, value === "upgradeBy" || value === "upgrade_by" ? text : value]));
};

/** A promise in words, with its race when it has one. */
export const promiseText = (career, entry) => {
  const { promise } = datedSlots(career, entry.to, { promise: entry.kind });
  return typeof promise === "string" ? slotText("promise", promise, locale, { career }) : promise[locale === "es" ? "es" : "en"];
};

/** The words of a key ("me.ask.car", "matter.talk") in the player's language. */
export const words = (career, key, slots = {}) => textOf(key, shownSlots(slots), { lang: locale, career, nameOf: nameOf(career) }) || "";
export const lineText = (career, line) => renderLine({ ...line, slots: shownSlots(line.slots) }, { lang: locale, career, nameOf: nameOf(career) });

/** What was written and will not be said: the engine's leftovers and every whole sentence no act comes from. */
export const unread = (text, quotes, leftovers = []) => {
  const loose = leftovers.map((entry) => entry.text.replace(/\{[a-z_0-9]+\}/g, "…"));
  const parts = (String(text || "").match(/[^.!?\n]+[.!?]*/g) || []).map((part) => part.trim()).filter((part) => part.split(/\s+/).length > 2);
  // Names reach the model as marks: compare the words around them.
  const used = [...(quotes || []), ...leftovers.map((left) => left.text)].flatMap((part) => part.split(/\{[a-z_0-9]+\}/)).map((part) => part.trim().toLowerCase()).filter((part) => part.length > 2);
  if (!used.length) return parts.length > 1 ? parts : loose;
  return [...loose, ...parts.filter((part) => !used.some((quote) => part.toLowerCase().includes(quote) || quote.includes(part.toLowerCase())))];
};

/** Did he give his word in the text? Then he is told if nothing was promised (GESTION-VIVA §8.1). */
export const pledges = (text) => /\b(promet\w*|promesa|prom[eé]to|me comprometo|te garantizo|te aseguro|(te )?doy mi palabra|tienes mi palabra|promise\w*|guarantee|you have my word|my word|i give you my word)/i.test(text || "");
