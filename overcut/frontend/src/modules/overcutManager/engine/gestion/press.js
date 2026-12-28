/**
 * The press (GESTION-VIVA §7.5; RF-INB-06, RF-HIS-00, RNF-05, RNF-07). An appointment is made for a reason everybody has seen:
 * the season, the home race, a win, both cars out, a signing, a board that has lost its patience, a loud rumour. Three
 * questions born from it, three or four positions for each, and what is said in public is remembered in `press.stance`.
 *
 *   press.due     { tick, why, actor, q: ["rumour:<id>" | "driver:<id>" | "result" | "plans" | "next"], step, used: [] }
 *   press.stance  { back_driver | demand | target | deflect: { tick, … } }
 *
 * Whoever does not turn up sends somebody else, and the public notices.
 */

import { substream } from "../../../overcutTrayectoria/engine/rng";
import balance from "../../data/balance/rumours.json";
import { userTeam } from "../market";
import { addNews } from "../inbox";
import { nowTick, racesLeft } from "./clock";
import { mateOf, teamRowOf } from "./dialogue/chatFacts";
import { applyEffect } from "./registry";
import { adjustRelation, castable, personOf, relationEvent } from "./relations";
import { answerRumour, answersTo, isOwn, isQuiet, liveRumours, rumourOf } from "./rumours";

const P = balance.press;
export const OUTLETS = balance.outlets;
export const outletOf = (ref) => OUTLETS.find((entry) => `media:${entry.id}` === ref) || null;
export const appointmentOf = (career) => career.gestion?.press.due || null;

const ownIds = (career) => userTeam(career)?.drivers || [];
const spoken = (career) => ownIds(career).filter((id) => castable(career, `driver:${id}`));
const lastRace = (career) => career.season?.results[career.season.results.length - 1] || null;
const ownRows = (career) => (lastRace(career)?.rows || []).filter((row) => row.teamId === career.teamId);
export const bestOwn = (career) => ownRows(career).filter((row) => row.status === "finished").sort((a, b) => a.position - b.position)[0] || null;
const usual = (career) => career.board?.expected ?? teamRowOf(career)?.position ?? 1;
/** A race to explain: nobody at the end, or well behind what the board expects of the team. */
export const wentBadly = (career) => {
  const best = bestOwn(career);
  return ownRows(career).length > 0 && (!best || best.position > usual(career) * 2 + P.poor);
};

const loudRumour = (career) => liveRumours(career).find((rumour) => isOwn(career, rumour) && !rumour.answer && rumour.reach > balance.reach.loud) || null;
const whyNow = (career) => {
  const rows = ownRows(career);
  if (loudRumour(career)) return "rumour";
  if (rows.some((row) => row.position === 1 && row.status === "finished")) return "win";
  if (rows.length > 1 && rows.every((row) => row.status !== "finished")) return "double_out";
  if (career.gestion.dealLog.some((entry) => entry.type === "driver_deal" && entry.outcome === "agreed" && nowTick(career) - entry.tick <= 1)) return "signing";
  if (career.board?.warned) return "board";
  const next = career.world.races[career.round];
  return next && next.country && String(next.country).toLowerCase() === String(userTeam(career)?.country || "").toLowerCase() ? "home" : null;
};

const questionsFor = (career, why) => {
  const loud = loudRumour(career) || liveRumours(career).find((rumour) => isOwn(career, rumour) && !rumour.answer);
  const raced = career.season?.results.length > 0;
  const table = career.season?.drivers || {};
  const points = (id) => (table[id]?.points || []).reduce?.((sum, value) => sum + value, 0) ?? 0;
  // The one who is behind is the one they ask about.
  const [driver] = [...spoken(career)].sort((a, b) => points(a) - points(b) || (a < b ? 1 : -1));
  const pool = [
    loud ? `rumour:${loud.id}` : null, raced && ownRows(career).length ? "result" : null, raced && driver && mateOf(career, driver) ? `driver:${driver}` : null,
    "plans", career.round < career.world.races.length ? "next" : null,
  ].filter(Boolean);
  const first = { win: "result", double_out: "result", home: "next", season: "plans", board: "plans" }[why];
  return [...new Set([...(pool.includes(first) ? [first] : []), ...pool])].slice(0, P.questions);
};

const book = (career, why) => {
  const loud = why === "rumour" ? loudRumour(career) : null;
  const stream = substream(career.seed, "media", career.year, nowTick(career), why);
  // Whoever printed it comes to ask about it.
  const own = OUTLETS.filter((entry) => loud?.roots.some((root) => root.source === entry.source));
  const outlet = stream.pick(own.length ? own : OUTLETS);
  career.gestion.press.due = { tick: nowTick(career), why, actor: `media:${outlet.id}`, q: questionsFor(career, why), step: 0, used: [] };
};

const fans = (career, share) => applyEffect(career, { type: "fans", share });

/** The appointment is over: answered, or missed. */
const leave = (career, { missed = false } = {}) => {
  const { press } = career.gestion;
  delete press.due;
  press.last = nowTick(career);
  if (missed) fans(career, P.skipFans);
};
export const skipPress = (career) => leave(career, { missed: true });

/** What was said in public, against what happened afterwards. */
const judge = (career) => {
  const { stance } = career.gestion.press;
  const now = nowTick(career);
  const position = teamRowOf(career)?.position ?? null;
  const backed = stance.back_driver;
  if (backed) {
    if (now - backed.tick > P.back_driver.steps) delete stance.back_driver;
    else if (![...ownIds(career), userTeam(career)?.reserve].includes(backed.driver)) {
      delete stance.back_driver;
      applyEffect(career, { type: "reputation", delta: P.back_driver.reputation });
      addNews(career, { kind: "press-contradicted", driverId: backed.driver });
    }
  }
  const asked = stance.demand;
  if (asked) {
    if (position !== null && asked.position && position < asked.position) {
      ownIds(career).forEach((id) => adjustRelation(career, `driver:${id}`, { respect: P.demand.respect }));
      delete stance.demand;
    } else if (now - asked.tick >= P.demand.steps) delete stance.demand;
  }
  const target = stance.target;
  if (target && now >= target.until) {
    const kept = position !== null && position <= target.position;
    relationEvent(career, target.to, kept ? "kept" : "broken");
    addNews(career, { kind: kept ? "press-target-met" : "press-target-missed", position: target.position });
    delete stance.target;
  }
};

/** After the rumours of the step: what was promised in public, whoever was left waiting, and the next appointment. */
export const pressStep = (career) => {
  const { press } = career.gestion;
  judge(career);
  if (press.due && press.due.tick < nowTick(career)) leave(career, { missed: true });
  if (career.ended || press.due || isQuiet(career) || career.round >= career.world.races.length) return;
  if (press.last && nowTick(career) - press.last < P.every) return;
  const why = whyNow(career);
  if (why) book(career, why);
};

/** The season opens with the press at the door. What was said last year is not judged with this year's table. */
export const pressNewSeason = (career) => {
  const { press } = career.gestion;
  delete press.due;
  delete press.stance.demand;
  delete press.stance.target;
  if (!isQuiet(career)) book(career, "season");
};

/** Nobody asks the new team for what was said at the old one. */
export const pressSwitchTeam = (career) => {
  career.gestion.press = { last: career.gestion.press.last, stance: {} };
};

// ------------------------------------------------------------ the positions

const subjectOf = (question) => question.slice(question.indexOf(":") + 1);
/** Who the question is about, or the driver who has it hardest. */
const driverIn = (career, question) => {
  const rumour = question.startsWith("rumour:") ? rumourOf(career, subjectOf(question)) : null;
  const id = question.startsWith("driver:") ? subjectOf(question) : rumour?.claim.subject.startsWith("driver:") ? rumour.claim.subject.slice(7) : null;
  return spoken(career).includes(id) ? id : null;
};

/** The place the principal would promise: better than where the team is, or what is expected of it. */
export const targetPosition = (career) => Math.max(1, (teamRowOf(career)?.position ?? usual(career) + P.target.better) - P.target.better);

/** The positions a question leaves open: three or four, never the same one twice except not answering. */
export const positionsFor = (career, due = appointmentOf(career)) => {
  const question = due?.q[due.step];
  if (!question) return [];
  const [kind] = question.split(":");
  const rumour = kind === "rumour" ? rumourOf(career, subjectOf(question)) : null;
  const first = kind === "rumour" ? answersTo(career, rumour).filter((entry) => ["rumour:deny", "rumour:confirm", "rumour:silent"].includes(entry.option)).map((entry) => entry.option) : [];
  const order = {
    rumour: driverIn(career, question) ? ["press:back_driver", "press:deflect"] : ["press:deflect"],
    driver: ["press:back_driver", "press:demand", "press:deflect"],
    result: wentBadly(career) ? ["press:take_blame", "press:demand", "press:deflect"] : ["press:back_driver", "press:target", "press:deflect"],
    plans: ["press:target", "press:demand", "press:deflect"],
    next: ["press:target", "press:back_driver", "press:deflect"],
  }[kind];
  const can = {
    "press:back_driver": spoken(career).length > 0, "press:demand": spoken(career).length > 0, "press:take_blame": wentBadly(career),
    "press:target": !career.gestion.press.stance.target && career.round < career.world.races.length, "press:deflect": !first.includes("rumour:silent"),
  };
  const open = (option) => can[option] && (option === "press:deflect" || !due.used.includes(option));
  const list = [...first, ...order.filter(open)];
  const spare = ["press:back_driver", "press:demand", "press:target", "press:take_blame"].filter((option) => open(option) && !list.includes(option));
  while (list.length < P.options[0] && spare.length) list.splice(list.length - 1, 0, spare.shift());
  return list.slice(0, P.options[1]);
};

/** One position, and what it does at once. { ok } or { error }. */
export const takePosition = (career, option) => {
  const due = appointmentOf(career);
  if (!positionsFor(career, due).includes(option)) return { error: "illegal" };
  const { press } = career.gestion;
  const question = due.q[due.step];
  const now = nowTick(career);
  const [family, name] = option.split(":");
  if (family === "rumour") {
    const answer = answerRumour(career, subjectOf(question), option);
    if (answer.error) return answer;
  } else {
    const driver = driverIn(career, question) || spoken(career)[0];
    const morale = (delta) => spoken(career).forEach((id) => applyEffect(career, { type: "morale", driver: id, delta }));
    if (name === "back_driver") {
      relationEvent(career, `driver:${driver}`, "defended");
      press.stance.back_driver = { tick: now, driver };
    }
    if (name === "demand") {
      applyEffect(career, { type: "confidence", delta: P.demand.confidence });
      const asked = driverIn(career, question);
      if (asked) applyEffect(career, { type: "morale", driver: asked, delta: P.demand.morale });
      else morale(P.demand.morale);
      press.stance.demand = { tick: now, ...(asked ? { driver: asked } : {}), position: teamRowOf(career)?.position ?? null };
      // He was told in public that you were with him.
      const backed = press.stance.back_driver;
      if (backed && (!asked || backed.driver === asked)) {
        relationEvent(career, `driver:${backed.driver}`, "renegotiated");
        delete press.stance.back_driver;
      }
    }
    if (name === "take_blame") {
      morale(P.take_blame.morale);
      applyEffect(career, { type: "confidence", delta: P.take_blame.confidence });
    }
    if (name === "target") {
      fans(career, P.target.fans);
      press.stance.target = { tick: now, to: due.actor, position: targetPosition(career), until: now + Math.max(1, Math.min(P.target.steps, racesLeft(career))) };
    }
  }
  const quiet = ["press:deflect", "rumour:silent"].includes(option);
  const times = quiet ? (press.stance.deflect?.times || 0) + 1 : 0;
  if (times >= P.deflect.times) fans(career, P.deflect.fans);
  if (times && times < P.deflect.times) press.stance.deflect = { tick: now, times };
  else delete press.stance.deflect;
  due.used = [...due.used, option];
  due.step += 1;
  const over = due.step >= due.q.length;
  if (over) leave(career);
  return { ok: true, over };
};

export const pressMatters = (career) => {
  const due = appointmentOf(career);
  if (!due || career.ended) return [];
  return [{ id: `press:${due.tick}`, kind: "press", from: due.actor, title: { key: `desk.press.${due.why}`, slots: { person: personOf(career, due.actor) } }, why: { key: "matter.press.why", slots: {} }, due: { ticks: 1, date: career.world.races[career.round]?.date || null }, stake: [], open: { section: "talk", params: { type: "media", actor: due.actor } } }];
};
