/**
 * The closed effects the core can apply with what the game already has (GESTION-VIVA §6.2). Money goes through the ledger,
 * confidence through adjustConfidence and the car through applyAreaGain; nothing here writes a balance. The rest of the
 * list belongs to the lane that owns its system, and is not legal until that lane registers it.
 */

import { clamp } from "../../../overcutTrayectoria/engine/rng";
import { adjustConfidence } from "../board";
import { applyAreaGain } from "../development";
import { roundMoney } from "../economy";
import { CATEGORY_IDS, postTransaction } from "../finance/ledger";
import { userTeam } from "../market";
import { adjustRelation } from "./relations";
import { promise, promiseError } from "./obligations";
import { registerEffect } from "./registry";
import { dealError, openDeal } from "./deals";

const done = { ok: true };
const isError = (answer) => (answer?.error ? { error: answer.error } : null);

const cash = (career, { share, category }, { dry }) => {
  if (!CATEGORY_IDS.includes(category)) return { error: "invalid" };
  const amount = roundMoney(Math.abs(share) * career.finances.seasonIncome) * Math.sign(share);
  if (amount < 0 && career.finances.balance + amount < 0) return { error: "money" };
  if (dry) return { ok: true, amount };
  const row = postTransaction(career, { amount, category, kind: "gestion", meta: { effect: "cash" } });
  return { ok: true, amount, posted: row.id };
};

const design = (career, { designId, param, delta }, { dry }) => {
  const entry = (career.rd?.designs || []).find((item) => item.id === designId);
  if (!entry || param === "units") return { error: "invalid" };
  if (param === "cost") {
    const amount = -roundMoney(Math.abs(entry.cost * delta)) * Math.sign(delta);
    if (amount < 0 && career.finances.balance + amount < 0) return { error: "money" };
    if (dry) return { ok: true, amount };
    entry.cost = Math.max(0, entry.cost - amount);
    return { ok: true, amount, posted: postTransaction(career, { amount, category: "development", kind: "development", meta: { part: entry.part, stage: "design" } }).id };
  }
  if (dry) return done;
  if (param === "rounds") entry.roundsLeft = Math.max(1, entry.roundsLeft + Math.round(delta));
  if (param === "risk") entry.failure = clamp(entry.failure * (1 + delta), 0, 1);
  if (param === "quality") {
    const scale = Math.max(0, 1 + delta);
    entry.expected = Object.fromEntries(Object.entries(entry.expected).map(([group, gains]) => [group, Object.fromEntries(Object.entries(gains).map(([id, gain]) => [id, Math.round(gain * scale * 100) / 100]))]));
  }
  return done;
};

export const registerCoreEffects = () => {
  registerEffect("cash", cash);
  registerEffect("design", design);
  registerEffect("trust", (career, { to, delta }, { dry }) => {
    if (!dry) adjustRelation(career, to, { trust: delta, kind: "choice" });
    return done;
  });
  registerEffect("morale", (career, { driver, delta }, { dry }) => {
    const person = career.world.drivers[driver.replace(/^driver:/, "")];
    if (!person) return { error: "invalid" };
    if (!dry) person.morale = clamp((person.morale ?? 70) + delta, 0, 100);
    return done;
  });
  registerEffect("confidence", (career, { delta }, { dry }) => {
    if (!dry) adjustConfidence(career, delta, "decision");
    return done;
  });
  registerEffect("reputation", (career, { delta }, { dry }) => {
    if (!dry) career.reputation = clamp(career.reputation + delta, 0, 100);
    return done;
  });
  registerEffect("fans", (career, { share }, { dry }) => {
    if (!dry) career.fans = clamp((career.fans ?? 60) * (1 + share), 0, 100);
    return done;
  });
  registerEffect("areaGain", (career, { area, points }, { dry }) => {
    if (!dry) applyAreaGain(userTeam(career), area, points);
    return done;
  });
  registerEffect("obligation", (career, { kind, to, cond, ticks, weight }, { dry }) => {
    if (dry) {
      const error = promiseError(career, { kind, to, cond });
      return error ? { error } : done;
    }
    const answer = promise(career, { kind, to, cond, ticks, weight, src: "story" });
    return isError(answer) || done;
  });
  registerEffect("deal", (career, { dealType, actor, subject }, { dry }) => {
    const error = dealError(career, { type: dealType, actor });
    if (error || dry) return error ? { error } : done;
    return isError(openDeal(career, { type: dealType, actor, subject })) || done;
  });
};
