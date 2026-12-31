/**
 * What each person thinks of the player (GESTION-VIVA §5.1, §6, 05 §7.1; RF-STF-05, RF-HIS-00). `gestion.relations` is the
 * truth and `adjustRelation` the only way in. The paddock dialogue and the market still read `paddock.memory[id].trust`, a
 * -4..4 mirror that is kept level with it, never rounded: a kept promise has to be worth something in askingTerms.
 */

import { clamp, substream } from "../../../overcutTrayectoria/engine/rng";
import balance from "../../data/balance/gestion.json";
import { availableOn } from "../availability";
import { isAbsent } from "../history";
import { inventPerson } from "../names";
import { staysAround } from "../staffCatalog";
import { isRef, refId, refKind } from "./dialogue/contract";
import { nowTick } from "./clock";
import { hasFact, readFact } from "./registry";
import { LIMITS, trimGestion, round2 } from "./state";

const R = balance.relations;
const EPS = 1e-6;

const memoryOf = (career, ref) => (refKind(ref) === "driver" ? career.paddock?.memory?.[refId(ref)] || null : null);

/**
 * paddockLog.js still moves the mirror on its own (a signing, a broken-off talk). When it has, the mirror is newer than the
 * truth and the truth follows it.
 */
const read = (career, ref) => {
  const relation = career.gestion?.relations[ref];
  const memory = memoryOf(career, ref);
  const mirror = memory && Number.isFinite(memory.trust) ? clamp(memory.trust * R.projection, -100, 100) : null;
  if (mirror !== null && Math.abs(mirror - (relation?.t ?? 0)) > EPS) return { t: mirror, r: relation?.r ?? R.respectNeutral, m: relation?.m || [] };
  return relation || { t: 0, r: R.respectNeutral, m: [] };
};

export const relationOf = (career, ref) => {
  const { t, r, m } = read(career, ref);
  return { t, r, m: [...m] };
};

const project = (career, ref) => {
  const id = refId(ref);
  if (refKind(ref) !== "driver" || !career.paddock || !career.world.drivers[id]) return;
  const trust = career.gestion.relations[ref]?.t ?? 0;
  if (!career.paddock.memory) career.paddock.memory = {};
  const memory = career.paddock.memory[id];
  if (!memory && !trust) return;
  career.paddock.memory[id] = { count: 0, year: career.year, ...memory, trust: trust / R.projection };
};

/** After the paddock is built again for a new season or a new team: the people remember, whoever employs you. */
export const projectRelations = (career) => {
  Object.keys(career.gestion?.relations || {}).forEach((ref) => project(career, ref));
};

const teamRefOf = (career, ref) => {
  const id = refId(ref);
  const teamId = ["driver", "agent"].includes(refKind(ref)) ? career.world.drivers[id]?.contract?.teamId || career.world.drivers[id]?.teamId : null;
  return teamId && teamId !== career.teamId ? `team:${teamId}` : null;
};

const move = (career, ref, trust, respect) => {
  const g = career.gestion;
  const old = read(career, ref);
  const relation = (g.relations[ref] = { t: old.t, r: old.r, m: old.m });
  // The further from neutral, the harder to move.
  relation.t = round2(clamp(relation.t + trust * (1 - Math.abs(relation.t) / R.spread), -100, 100));
  relation.r = round2(clamp(relation.r + respect, 0, 100));
  project(career, ref);
  return relation;
};

/**
 * Move a relation and, with `kind`, remember why. A `grave` memory keeps its part of the trust from fading. A quarter of
 * the change reaches his agent and a tenth his team.
 */
export const adjustRelation = (career, ref, { trust = 0, respect = 0, kind = null, grave = false } = {}) => {
  if (!career.gestion || !isRef(ref)) return { t: 0, r: R.respectNeutral };
  const relation = move(career, ref, trust, respect);
  if (kind) {
    relation.m.push({ k: kind, tick: nowTick(career), y: career.year, d: Math.round(trust * 10) / 10, ...(grave ? { grave: true } : {}) });
    if (relation.m.length > LIMITS.memories) {
      // The oldest leaves first; a grave one only when all the others are grave too.
      const index = relation.m.findIndex((memory) => !memory.grave);
      relation.m.splice(index < 0 || index === relation.m.length - 1 ? 0 : index, 1);
    }
  }
  if (trust) {
    if (refKind(ref) === "driver") move(career, `agent:${refId(ref)}`, trust * R.agentShare, 0);
    const team = teamRefOf(career, ref);
    if (team) move(career, team, trust * R.teamShare, 0);
  }
  if (Object.keys(career.gestion.relations).length > LIMITS.relations) trimGestion(career);
  return { t: relation.t, r: relation.r };
};

/** One of the events with a price (gestion.json `relations.events`). */
export const relationEvent = (career, ref, event) => {
  const change = R.events[event];
  return change ? adjustRelation(career, ref, { ...change, kind: event }) : relationOf(career, ref);
};

/** One Grand Prix of forgetting. What a grave memory holds down does not fade. */
export const fadeRelations = (career) => {
  Object.keys(career.gestion.relations).forEach((ref) => {
    const now = read(career, ref);
    const relation = (career.gestion.relations[ref] = { t: now.t, r: now.r, m: now.m });
    const held = relation.m.filter((memory) => memory.grave).reduce((sum, memory) => sum + memory.d, 0);
    const kept = relation.t < 0 ? clamp(held, relation.t, 0) : clamp(held, 0, relation.t);
    relation.t = round2(kept + (relation.t - kept) * R.decay);
    relation.r = round2(R.respectNeutral + (relation.r - R.respectNeutral) * R.respectDecay);
    project(career, ref);
  });
};

export const relationWord = (career, ref) => {
  const { t } = read(career, ref);
  const w = R.words;
  if (t <= w.broken) return "broken";
  if (t <= w.tense) return "tense";
  if (t >= w.trusted) return "trusted";
  return t >= w.cordial ? "cordial" : "neutral";
};

/** Why he thinks what he thinks, the weightiest first: [{ kind, year, delta, grave }]. */
export const relationReasons = (career, ref) =>
  [...read(career, ref).m].sort((a, b) => Math.abs(b.d) - Math.abs(a.d) || b.tick - a.tick).map((memory) => ({ kind: memory.k, year: memory.y, delta: memory.d, grave: Boolean(memory.grave) }));

const FICTIONAL = new Set(["sponsor", "supplier", "board", "investors", "investor", "media", "team"]);

/**
 * RF-HIS-00: may anything new - a talk, a rumour, a story - be about this person? Not if he could not see out this season
 * and the next one. Nothing says why. Someone nobody knows is not castable either.
 */
export const castable = (career, ref) => {
  const kind = refKind(ref);
  if (!kind) return false;
  if (FICTIONAL.has(kind)) return kind !== "team" || Boolean(career.world.teams[refId(ref)]);
  if (kind === "staff") return hasFact("staff.castable") ? readFact(career, "staff.castable", { id: refId(ref) }) === true : staffKnown(career, refId(ref));
  const driver = career.world.drivers[refId(ref)];
  if (!driver || driver.status === "retired") return false;
  return Boolean(career.customSeason) || availableOn(driver, `${career.year + 1}-12-31`);
};

/**
 * RF-HIS-00: may a line speak of this driver as somebody who is racing now? Only one who is castable, has a car and does not
 * miss the next Grand Prix. A table of results keeps the name of whoever scored; a conversation does not bring him up.
 */
export const racingNow = (career, ref) => refKind(ref) === "driver" && castable(career, ref) && career.world.drivers[refId(ref)].status === "grid"
  && (Boolean(career.customSeason) || !isAbsent(career, refId(ref)));

/** Without the staff lane, only the people on the payroll are known. */
const staffKnown = (career, id) => Object.values(career.staff || {}).some((person) => person?.id === id) && staysAround(id, career.year);

/** A fictional person of the cast: an agent, a director, an investor, a journalist. Always the same one in a career. */
export const castPerson = (career, ref) => inventPerson(substream(career.seed, "cast", ref));

/** The name to put in a mark: { ref, name }. The interface may hide real ones (`prefs.realNames`). */
export const personOf = (career, ref) => {
  const id = refId(ref);
  switch (refKind(ref)) {
    case "driver": return { ref, name: career.world.drivers[id]?.name || "" };
    case "team": return { ref, name: career.world.teams[id]?.name || "" };
    case "staff": return { ref, name: [...Object.values(career.staff || {}), career.gestion?.staff.second, ...(career.gestion?.staff.moves || []).map((entry) => entry.person)].find((person) => person?.id === id)?.name || (hasFact("staff.name") && readFact(career, "staff.name", { id })) || "" };
    case "sponsor": case "supplier": return { ref, name: id };
    default: return { ref, name: castPerson(career, ref).name };
  }
};
