/**
 * What waits on the desk, worked out from the state every time and never saved (GESTION-VIVA §6; RF-INB-01). Keys and
 * values only: the interface writes the sentences.
 */

import balance from "../../data/balance/gestion.json";
import { isPendingDecision } from "../inbox";
import { driversOf } from "../world";
import { racesLeft, nowTick } from "./clock";
import { MATTER_KINDS, refKind } from "./dialogue/contract";
import { dealsOf, talkTicksLeft, viewDeal } from "./deals";
import { dueObligations, ticksLeft } from "./obligations";
import { matterSources } from "./registry";
import { castable, personOf, relationWord } from "./relations";

const M = balance.matters;

/** The day of the Grand Prix that many steps away, or null past the end of the season. */
const dayIn = (career, ticks) => career.world.races[career.round + Math.max(0, ticks - 1)]?.date || null;
export const dueIn = (career, ticks) => (ticks === null || ticks === undefined ? { ticks: null, date: null } : { ticks, date: dayIn(career, ticks) });

export const matter = (career, kind, key, { from = null, title = {}, why = {}, ticks = null, stake = [], open }) => ({
  id: `${kind}:${key}`, kind, from, title: { key: `matter.${kind}`, slots: {}, ...title }, why: { key: `matter.${kind}.why`, slots: {}, ...why }, due: dueIn(career, ticks), stake, open,
});

const pending = (career) => career.inbox.filter(isPendingDecision).map((item) => matter(career, "story", item.id, {
  from: item.story?.cast ? Object.values(item.story.cast)[0] ?? null : null, title: { slots: { arc: item.story?.arc || item.event?.template || "" } }, ticks: 0, open: { section: "inbox", params: { id: item.id } },
}));

const deals = (career) => {
  const own = dealsOf(career).map((deal) => viewDeal(career, deal.id)).filter((view) => view.status !== "walked");
  // Having asked a driver a question is not an open deal.
  const onTable = own.filter((view) => view.type !== "driver_deal" || view.mine || view.theirs);
  const listed = new Set(onTable.filter((view) => view.type === "driver_deal").map((view) => view.subject));
  const rows = onTable.map((view) => matter(career, "deal", view.id, {
    from: view.actor, title: { slots: { person: view.person, status: view.status } }, ticks: view.ticksLeft,
    stake: view.issues.filter((issue) => issue.kind === "money" && issue.theirs !== null).slice(0, 1).map((issue) => ({ key: issue.id, value: issue.theirs })), open: { section: "talk", params: { type: view.type, actor: view.actor } },
  }));
  // Talks opened from the market screen are the same table, without a conversation.
  Object.entries(career.market.talks || {}).forEach(([id, talks]) => {
    if (listed.has(id) || talks.walked || !(talks.agreed || talks.counter) || !career.world.drivers[id]) return;
    rows.push(matter(career, "deal", `driver:${id}`, {
      from: `driver:${id}`, title: { slots: { person: personOf(career, `driver:${id}`), status: talks.agreed ? "agreed" : "counter" } }, ticks: talkTicksLeft(career, talks),
      stake: [{ key: "salary", value: (talks.agreed || talks.counter).salary }], open: { section: "drivers", params: { driverId: id } },
    }));
  });
  return rows;
};

// RF-HIS-00: nobody is reminded of a promise to someone he cannot talk to.
const promises = (career) => dueObligations(career).filter((entry) => castable(career, entry.to)).map((entry) => matter(career, "promise_due", entry.id, {
  from: entry.to, title: { slots: { promise: entry.kind, person: personOf(career, entry.to) } }, ticks: Math.min(ticksLeft(career, entry), racesLeft(career)),
  stake: [{ key: "trust", value: balance.relations.events.broken.trust }], open: { section: "talk", params: { type: refKind(entry.to) === "driver" ? "driver_talk" : null, actor: entry.to } },
}));

const contracts = (career) => {
  if (career.customSeason || career.round < career.world.races.length * M.expiringShare) return [];
  return driversOf(career.world, career.teamId).filter((driver) => driver.contract && driver.contract.until <= career.year && !career.market.signed[driver.id] && castable(career, `driver:${driver.id}`))
    .map((driver) => matter(career, "contract_expiring", driver.id, { from: `driver:${driver.id}`, title: { slots: { person: personOf(career, `driver:${driver.id}`), year: driver.contract.until } }, ticks: racesLeft(career), open: { section: "drivers", params: { driverId: driver.id } } }));
};

const moods = (career) => driversOf(career.world, career.teamId).filter((driver) => (driver.morale ?? 70) <= M.unhappyMorale || ["broken", "tense"].includes(relationWord(career, `driver:${driver.id}`)))
  .filter((driver) => castable(career, `driver:${driver.id}`) && !Object.values(career.gestion.convs).some((conv) => conv.actor === `driver:${driver.id}` && conv.turns > 0 && nowTick(career) - (conv.closed ?? nowTick(career)) < M.calmTicks))
  .map((driver) => matter(career, "talk", driver.id, { from: `driver:${driver.id}`, title: { slots: { person: personOf(career, `driver:${driver.id}`) } }, ticks: null, open: { section: "talk", params: { type: "driver_talk", actor: `driver:${driver.id}` } } }));

/** The soonest first; what has no date, at the end. A lane adds its own with registerMatterSource. */
export const mattersOf = (career) => {
  if (!career.gestion || career.ended) return [];
  const own = [...pending(career), ...deals(career), ...promises(career), ...contracts(career), ...moods(career)];
  const added = matterSources().flatMap(([, source]) => source(career) || []).filter((entry) => MATTER_KINDS.includes(entry?.kind));
  const when = (entry) => entry.due?.ticks ?? 999;
  return [...new Map([...own, ...added].map((entry) => [entry.id, entry])).values()]
    .sort((a, b) => when(a) - when(b) || MATTER_KINDS.indexOf(a.kind) - MATTER_KINDS.indexOf(b.kind) || (a.id < b.id ? -1 : 1)).slice(0, M.max);
};
