/**
 * The management layer inside a career (GESTION-VIVA §4, §6.1): the hooks career.js, offseason.js and interval.js call, in
 * order, and the registry filled. An empty lane changes nothing: without a director the old event is drawn, without promises
 * the old rule settles them.
 *
 * Nothing under engine/gestion imports career.js, save.js or offseason.js, React, three.js or llm/, and nothing here reads
 * what was said or the log.
 */

import chat from "../../data/dialogue/chat.json";
import driverTalkLines from "../../data/dialogue/driver-talk.json";
import { maybeEvent, settlePromises } from "../events";
import { advanceNegotiations } from "../market";
import { closeGone } from "./acts";
import { ORDER } from "./dialogue/contract";
import { nowTick, preseasonKey, raceKey, tickOnce, winterKey } from "./clock";
import { expireDeals, talkTicksLeft } from "./deals";
import { registerCoreEffects } from "./effects";
import { registerCoreMeasures } from "./measures";
import { observeObligations, settleObligations, trackOffers } from "./obligations";
import { driverTalk } from "./parties/driverTalk";
import { hooksOf, registerLines, registerParty } from "./registry";
import { fadeRelations, projectRelations } from "./relations";
import { ensureGestion, ensureRecords, isStamped, stampTalks, trimGestion } from "./state";
import { register as personas } from "./lanes/personas";
import { register as negocio } from "./lanes/negocio";
import { register as mundo } from "./lanes/mundo";
import { register as miEquipo } from "./lanes/miEquipo";

/** Fill the registry: the core first, so a lane may replace what it knows better. */
export const registerAll = () => {
  registerCoreMeasures();
  registerCoreEffects();
  registerParty(driverTalk);
  registerLines("chat", chat);
  registerLines("driver-talk", driverTalkLines);
  [personas, negocio, mundo, miEquipo].forEach((register) => register());
};
registerAll();

/** The core's steps and the lanes' in one order (contract.js ORDER). Returns what each one gave back. */
const run = (name, career, context, core = []) => [...core.map(([order, fn]) => ({ order, fn })), ...hooksOf(name)]
  .map((entry, index) => ({ ...entry, index })).sort((a, b) => a.order - b.order || a.index - b.index).map((entry) => entry.fn(career, context));

const NOTHING = { income: 0, costs: 0 };
const sumOf = (answers) => answers.reduce((sum, answer) => ({ income: sum.income + (answer?.income || 0), costs: sum.costs + (answer?.costs || 0) }), NOTHING);

/**
 * closeWeekend, after the board and before the race report: one step of the clock, then clauses, sponsors, arrivals,
 * promises and forgetting. Money moved here goes into the race's settlement.
 */
export const gestionAfterRace = (career, summary) => {
  if (!ensureGestion(career)) return NOTHING;
  let moved = NOTHING;
  tickOnce(career, raceKey(career.year, career.round + 1), () => {
    moved = sumOf(run("afterRace", career, summary, [
      [ORDER.afterRace.obligations, () => {
        observeObligations(career);
        settleObligations(career);
      }],
      [ORDER.afterRace.oblivion, () => fadeRelations(career)],
    ]));
    trimGestion(career);
  });
  return moved;
};

/** Once the market has moved: intentions, rumours and the tables that ran out of time. */
export const gestionAfterMarket = (career, context = null) => {
  if (!career.gestion || career.ended) return;
  if (career.customSeason) expireDeals(career);
  else run("afterMarket", career, context, [[ORDER.afterMarket.deadlines, () => expireDeals(career)]]);
  trackOffers(career);
  closeGone(career);
  trimGestion(career);
};

/** One milestone of the director; until there is one, the event the game always had. Returns the message id, or null. */
export const gestionBeat = (career, date = null) => {
  if (career.ended || career.spectator) return null;
  const hooks = hooksOf("beat");
  if (!career.gestion || career.customSeason || !hooks.length) return maybeEvent(career, date);
  for (const { fn } of hooks) {
    const id = fn(career, date);
    if (id) return id;
  }
  return null;
};

/** Offers do not wait for ever because no race is run (DF-16): in the winter they lapse by steps. */
const lapseTalks = (career) => {
  Object.values(career.market.talks).forEach((talks) => {
    // This quiet step is one of the steps an offer made since the last one had left.
    if (!isStamped(talks)) stampTalks(career, talks, nowTick(career) - 1);
    if (talkTicksLeft(career, talks) <= 0) talks.untilRound = career.round;
  });
  advanceNegotiations(career);
};

const quietTick = (career, name, key, context) => {
  if (!ensureGestion(career)) return null;
  let id = null;
  tickOnce(career, key, () => {
    if (career.ended) return;
    if (career.paddock) career.paddock.contacts = [];
    const answers = run(name, career, context, [
      [ORDER.tick.deadlines, () => {
        if (!career.customSeason) lapseTalks(career);
        expireDeals(career);
        settleObligations(career);
        trackOffers(career);
        closeGone(career);
      }],
      // The director's milestone goes last, and only where there is a director: the winter never had events.
      [ORDER.tick.beat, () => (hooksOf("beat").length ? gestionBeat(career) : null)],
    ]);
    id = answers.filter((answer) => typeof answer === "string").pop() || null;
    trimGestion(career);
  });
  return id;
};

/** A third of the winter, 1..3. Returns the id of the message that asks for a decision, or null. */
export const gestionWinterTick = (career, n, context = null) => quietTick(career, "winterTick", winterKey(career.year, n), context);
/** Half of the preseason, 1..2. */
export const gestionPreseasonTick = (career, n, context = null) => quietTick(career, "preseasonTick", preseasonKey(career.year, n), context);

/** endSeason: conditions, promises, mandate and dividends of the year. */
export const gestionSeasonEnd = (career) => {
  if (!career.gestion) {
    settlePromises(career);
    return;
  }
  run("seasonEnd", career, null, [[ORDER.seasonEnd.obligations, () => settleObligations(career, { seasonEnd: true })]]);
  trimGestion(career);
};

/**
 * The principal changes team (DF-7). What was signed stays with the team that signed it: sponsors, tables, engineers, plan
 * and promises. What people think of him goes with him.
 */
export const gestionSwitchTeam = (career, oldId) => {
  career.finances.sponsors = [];
  career.finances.sponsorOffers = [];
  career.promises = [];
  const g = career.gestion;
  if (!g) return;
  run("switchTeam", career, oldId, [[ORDER.switchTeam.core, () => {
    const now = nowTick(career);
    Object.values(g.convs).forEach((conv) => {
      if (conv.closed === null) conv.closed = now;
    });
    g.obligations.forEach((entry) => {
      if (entry.state === "active") entry.state = "void";
    });
    g.deals = {};
    g.scars = {};
    g.clauses = {};
    g.staff = { ...g.staff, window: "", pools: {}, moves: [], away: {}, second: null, byDriver: {} };
    g.sponsors = {};
    g.mandate = null;
    g.budget = { year: career.year, plan: {}, spent: {}, moved: 0, line: null };
    g.parts = [];
    g.founder = { used: "" };
    g.arcs = { ...g.arcs, open: [] };
  }]]);
};

/** A season opens (and a career): the records of the year, and the lanes' windows, plan and proposals. */
export const gestionNewSeason = (career, context = null) => {
  if (!ensureGestion(career)) return;
  const g = career.gestion;
  run("newSeason", career, context, [[ORDER.newSeason.core, () => {
    ensureRecords(career);
    projectRelations(career);
    if (g.budget.year !== career.year) g.budget = { year: career.year, plan: {}, spent: {}, moved: 0, line: g.budget.line };
    Object.keys(g.scars).forEach((ref) => {
      if (g.scars[ref].y !== career.year) delete g.scars[ref];
    });
    // A promise to someone who has left the grid is nobody's debt.
    g.obligations.forEach((entry) => {
      if (entry.state === "active" && entry.to.startsWith("driver:") && !career.world.drivers[entry.to.slice(7)]) entry.state = "void";
    });
    closeGone(career);
  }]]);
  trimGestion(career);
};


