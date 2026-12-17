/**
 * HUD-PIT HP-2 (docs/manager/HUD-PIT.md §3): the driver card's model - pure, no React, no balance number of its own
 * (RNF-07: every threshold is hud.json driverPanel.*, every effect the engine's own tables). RF-CMD-01, RF-CMD-02,
 * RF-CMD-03, RF-SIM-13 (the plan's window, §3.3 level 1), RNF-09, SRS §6 (nothing outside its era: everything from
 * rulesFor / commandsFor and the engine's flags, never a switch on years).
 *
 *   stateTitleOf(input)         the state title of the car's phase (§3.2 point 1), first of stateTitle.order whose
 *                               predicate holds
 *   columnsOf(rules, car)       the card's columns: tyrePace, fuel, and energy (KERS/ERS/2026) or boost (a turbo with
 *                               levels) or neither, with their widths (compact.widthPct)
 *   fuelOf(input)               the fuel column: delta against the target in kg (no refuelling) or kg on board
 *   stopWindowOf(input)         the window derived from the plan, labelled "plan": closed / open / optimal
 *   paceOptions, mixOptions, energyOptions, boostOptions
 *                               each order's two effects as 0..levels segments against the neutral option
 *   aeroChipOf(model)           the wing chip's state per element (off / available / open) from energyModel's aero
 *   createGapTrend, pushGap, gapsOf
 *                               the fight row: gaps ahead and behind with their trend over gaps.trendLaps laps
 *   pitCardOf(input)            the stop's clock inside the card, by the engine's phase and stage (STAGES only)
 *   createCardRadio, sayOrder, watchCalls, radioOf
 *                               the radio card over the driver card: the order, the reply, the engineer's calls
 *   mirrorBattle(mirror, view)  each car's battle state (snapshot battle, SIM-4) into the view's mirror
 */

import HUD from "../data/balance/hud.json";
import RACE_ERAS from "../data/balance/race-eras.json";
import { commandsFor } from "../engine/rules";
import { ersSpecOf } from "../engine/energy";
import { boostEffectOf } from "../engine/turboBoost";
import { STAGES } from "../engine/sim/pitStop";
import { kindOf } from "./energyModel";

export const PANEL = HUD.driverPanel;

const finite = (value) => (Number.isFinite(value) ? value : null);
const round = (value, digits = 6) => Math.round(value * 10 ** digits) / 10 ** digits;

// ------------------------------------------------------------------ the state title

const EXIT_PHASES = ["RELEASE", "EXIT_ROAD"];

/**
 * The predicates of §3.2 point 1, by key. `input`: { inPit, pitPhase, lane, sc, vsc, battle ("ATTACKING" |
 * "DEFENDING" | "TRAIN" | "FOLLOWING" | "RUNNING", SIM-4), gapAhead, gapBehind, inLap }.
 */
const PREDICATES = {
  pit: (s) => Boolean(s.inPit) && !EXIT_PHASES.includes(s.pitPhase),
  pitExit: (s) => (Boolean(s.inPit) && EXIT_PHASES.includes(s.pitPhase)) || s.lane === "pit-exit",
  sc: (s) => Boolean(s.sc || s.vsc),
  attacking: (s, gap) => s.battle === "ATTACKING" && Number.isFinite(s.gapAhead) && s.gapAhead < gap,
  defending: (s, gap) => s.battle === "DEFENDING" && Number.isFinite(s.gapBehind) && s.gapBehind < gap,
  train: (s, gap) => s.battle !== "ATTACKING" && s.battle !== "DEFENDING" && Number.isFinite(s.gapAhead) && s.gapAhead < gap && Number.isFinite(s.gapBehind) && s.gapBehind < gap,
  inLap: (s) => Boolean(s.inLap),
  running: () => true,
};

/** The state title's key (and `virtual` for the VSC's words) of a car now. */
export const stateTitleOf = (input = {}, config = PANEL.stateTitle) => {
  const key = config.order.find((name) => PREDICATES[name] && PREDICATES[name](input, config.gapSec)) || "running";
  return { key, virtual: key === "sc" && !input.sc && Boolean(input.vsc) };
};

// ------------------------------------------------------------------ columns

/**
 * The columns of the card in compact.columns order: "energy" becomes "boost" for a turbo with levels
 * (commandsFor(rules, car).boost, energyModel.kindOf "boost") and goes when the car has no system (kindOf null:
 * no system in the era, 2009 without KERS). Widths in % from compact.widthPct (the boost takes energy's).
 */
export const columnsOf = (rules, car = {}, config = PANEL.compact) => {
  const kind = kindOf(rules, car);
  return config.columns
    .map((id) => {
      if (id !== "energy") return { id, widthPct: config.widthPct[id] };
      if (kind === "boost") return { id: "boost", widthPct: config.widthPct.energy };
      return kind ? { id: "energy", kind, widthPct: config.widthPct.energy } : null;
    })
    .filter(Boolean);
};

/** The boost levels this car may be given (commandsFor(rules, car), already cut by the pop-off valve): [] otherwise. */
export const boostLevelsOf = (rules, car) => (rules && typeof rules === "object" ? commandsFor(rules, car).boost || [] : []);

// ------------------------------------------------------------------ fuel

/**
 * The fuel column (§3.2): without refuelling, the delta against the target - kg on board minus fuelSpec.kgPerLap
 * times the laps left (driverPanel.fuel.targetSource) - with its word, or the margin in laps when the engine gives
 * no kg; with refuelling, the kg on board. `lapKg` is the engine's own burn this lap (fuelLive.lapKg).
 */
export const fuelOf = ({ refuel = false, car = {}, kgPerLap = null, lapsLeft = 0, burn = 1 } = {}, config = PANEL.fuel) => {
  const live = car.fuelLive || null;
  const onboard = finite(live && live.kg) ?? (Number.isFinite(kgPerLap) && Number.isFinite(car.fuel) ? car.fuel * kgPerLap : null);
  const lapKg = finite(live && live.lapKg);
  if (refuel) return { kind: "load", onboardKg: onboard, lapKg, deltaKg: null, marginLaps: null, word: null };
  const marginLaps = Number.isFinite(car.fuel) ? car.fuel / (burn || 1) - lapsLeft : null;
  const deltaKg = onboard !== null && Number.isFinite(kgPerLap) ? onboard - kgPerLap * lapsLeft : null;
  const measure = deltaKg ?? (marginLaps !== null && Number.isFinite(kgPerLap) ? marginLaps * kgPerLap : null);
  const word = measure === null ? (marginLaps === null ? null : marginLaps < 0 ? "short" : "over") : Math.abs(measure) < config.evenKg ? "even" : measure > 0 ? "over" : "short";
  return { kind: "delta", onboardKg: onboard, lapKg, deltaKg, marginLaps, word };
};

// ------------------------------------------------------------------ the plan's window

/** The next stop of the plan not made yet (car.plan.stops; one already made is not "next"). */
export const nextPlannedStop = (plan, lap, lastPitLap = null) => (plan && Array.isArray(plan.stops) ? plan.stops.find((stop) => stop >= lap && !(lastPitLap >= stop)) : undefined);

/**
 * §3.3 level 1 (answer 5 of §10.2): the window derived from the plan, `[stop − halfLaps, stop + halfLaps]` around
 * its next stop, labelled "plan" - closed before it, optimal within optimalLaps of the stop, open otherwise. Null
 * without a stop ahead or with the window disabled. Pure: the engine is not asked (§9.4).
 */
export const stopWindowOf = ({ lap, stop }, config = PANEL.stopWindow) => {
  if (!config.enabled || !Number.isFinite(stop) || !Number.isFinite(lap)) return null;
  const from = Math.max(1, stop - config.halfLaps);
  const to = stop + config.halfLaps;
  const state = lap < from ? "closed" : Math.abs(lap - stop) <= config.optimalLaps ? "optimal" : "open";
  return { source: config.source, state, from, to, stop };
};

// ------------------------------------------------------------------ effects

/** 0, 1 or 2 segments (effects.levels) for |delta| against [one, two] (hud.json driverPanel.effects.thresholds). */
export const segmentsOf = (delta, [one, two], levels = PANEL.effects.levels) => {
  if (!Number.isFinite(delta)) return 0;
  const size = round(Math.abs(delta));
  return Math.min(levels, size >= two ? 2 : size >= one ? 1 : 0);
};

const THRESHOLD_OF = { time: "lapSec", wear: "wearPerLap", fuel: "fuelKgLap", mj: "mjLap" };

/** One effect: its kind, the signed difference, its segments and its sense ("more" / "less" / "same"). */
export const effectOf = (kind, delta, config = PANEL.effects) => {
  if (!Number.isFinite(delta)) return null;
  const segments = segmentsOf(delta, config.thresholds[THRESHOLD_OF[kind]], config.levels);
  return { kind, delta: round(delta, 4), segments, sense: segments === 0 ? "same" : delta > 0 ? "more" : "less" };
};

const optionsOf = (keys, effects) => keys.map((value) => ({ value, effects: effects(value).filter(Boolean) }));

/**
 * The pace orders (race-eras.json modes): time a lap and tyre wear a lap against "normal". Wear in % of the tyre's
 * life a lap: (modes.wear − normal) × wearFactor × 100 / life (race.js endLapWear and tyreLifeUsed); without a life
 * (wet tyres) only the time.
 */
export const paceOptions = (keys, { lifeLaps = null, wearFactor = 1 } = {}, modes = RACE_ERAS.modes) => {
  const neutral = modes.normal || { time: 0, wear: 1 };
  return optionsOf(keys.filter((key) => modes[key]), (key) => [
    effectOf("time", modes[key].time - neutral.time),
    Number.isFinite(lifeLaps) && lifeLaps > 0 ? effectOf("wear", ((modes[key].wear - neutral.wear) * (wearFactor || 1) * 100) / lifeLaps) : null,
  ]);
};

/** The fuel mixtures (race-eras.json fuel.mixes): time a lap and kg a lap ((burn − 1) × fuelSpec.kgPerLap) against "standard". */
export const mixOptions = (keys, { kgPerLap = null } = {}, mixes = RACE_ERAS.fuel.mixes) => {
  const neutral = mixes.standard || { time: 0, burn: 1 };
  return optionsOf(keys.filter((key) => mixes[key]), (key) => [
    effectOf("time", mixes[key].time - neutral.time),
    Number.isFinite(kgPerLap) ? effectOf("fuel", (mixes[key].burn - neutral.burn) * kgPerLap) : null,
  ]);
};

/**
 * The energy modes of the era (rules.energy.balance = race-eras.json energy.<system>): time a lap and net MJ a lap
 * against "balanced". ERS / 2026: modes[].time and modes[].charge (% of the store a lap) × the store (race-energy.json
 * via ersSpecOf). KERS: the lap's allowance spent (use × deployPerLapMJ, negative) and its time
 * (−use × perLapDeploySeconds × gainPerSecond, as race.js energyStep).
 */
export const energyOptions = (rules, keys) => {
  const balance = rules && rules.energy ? rules.energy.balance : null;
  if (!balance || !balance.modes) return [];
  const spec = ersSpecOf(rules) || {};
  const modes = balance.modes;
  const neutral = modes.balanced;
  if (rules.energy.kers) {
    const time = (mode) => -(mode.use * balance.perLapDeploySeconds * balance.gainPerSecond);
    const allowance = finite(spec.deployPerLapMJ) ?? finite(spec.storeMJ);
    return optionsOf(keys.filter((key) => modes[key]), (key) => [
      effectOf("time", time(modes[key]) - time(neutral)),
      allowance === null ? null : effectOf("mj", -(modes[key].use - neutral.use) * allowance),
    ]);
  }
  const store = finite(spec.storeMJ);
  return optionsOf(keys.filter((key) => modes[key]), (key) => [
    effectOf("time", modes[key].time - neutral.time),
    store === null ? null : effectOf("mj", ((modes[key].charge - neutral.charge) / 100) * store),
  ]);
};

/** The turbo's boost levels (engine/turboBoost.js boostEffectOf): time a lap and kg a lap against "race". */
export const boostOptions = (rules, levels, { baseLap = 90, kgPerLap = null } = {}) => {
  const year = rules ? rules.year : null;
  const of = (level) => boostEffectOf({ year, level, turbo: true, baseLap });
  const neutral = of("race");
  return optionsOf(levels, (level) => {
    const effect = of(level);
    return [effectOf("time", effect.time - neutral.time), Number.isFinite(kgPerLap) ? effectOf("fuel", (effect.burn - neutral.burn) * kgPerLap) : null];
  });
};

// ------------------------------------------------------------------ the wing chip

/**
 * The wing chip of the head (§3.2 point 2) from energyModel's `aero` (the engine's drsEligible / aeroAvailable, never
 * computed here): one element in 2011-2025 (DRS, rear), two in 2026 (front and rear), none before 2011. Each is
 * "open", "available" or "off" (hud.json broadcast.telemetry.aeroChip.states is HP-1's same contract).
 */
export const aeroChipOf = (aero) => {
  if (!aero) return null;
  const state = (open) => (open ? "open" : aero.eligible ? "available" : "off");
  if (aero.kind === "active") return { kind: "active", elements: [{ id: "front", state: state(aero.frontOpen) }, { id: "rear", state: state(aero.open) }] };
  return { kind: "drs", elements: [{ id: "rear", state: state(aero.open) }] };
};

// ------------------------------------------------------------------ the fight row

export const createGapTrend = () => ({ samples: [] });

/** One sample a lap (the latest of each lap kept) of the gaps ahead and behind (s; null = nobody near). */
export const pushGap = (memo, lap, ahead, behind, config = PANEL.gaps) => {
  if (!Number.isFinite(lap)) return memo;
  const last = memo.samples[memo.samples.length - 1];
  const sample = { lap, ahead: finite(ahead), behind: finite(behind) };
  if (last && last.lap === lap) memo.samples[memo.samples.length - 1] = sample;
  else if (!last || lap > last.lap) memo.samples.push(sample);
  else memo.samples = [sample]; // a skip back (replay): start afresh
  while (memo.samples.length > config.trendLaps + 1) memo.samples.shift();
  return memo;
};

const trendOf = (now, then, deadband) => {
  if (now === null || then === null) return null;
  const change = now - then;
  if (Math.abs(change) <= deadband) return "steady";
  return change < 0 ? "closing" : "opening";
};

/** The fight row: { ahead: {gap, trend}, behind: {gap, trend} }, the trend against the sample trendLaps laps back. */
export const gapsOf = (memo, config = PANEL.gaps) => {
  const now = memo.samples[memo.samples.length - 1] || { ahead: null, behind: null };
  const then = memo.samples.length > 1 ? memo.samples[0] : null;
  return {
    ahead: { gap: now.ahead, trend: then ? trendOf(now.ahead, then.ahead, config.deadbandSec) : null },
    behind: { gap: now.behind, trend: then ? trendOf(now.behind, then.behind, config.deadbandSec) : null },
  };
};

// ------------------------------------------------------------------ the stop's clock in the card

/**
 * §3.2 «Pit dentro de la tarjeta»: from the pit widget's clock (pitTimer.stepPitClock state, the engine's phase)
 * and the engine's stop clock (pose.stopT of HP-0 while standing), the card's clock: "lane" (time in the pit),
 * "stationary" (the stop's time, highlighted), "leaving" (both figures), "done" (the total, dimmed, for
 * pitCard.holdTotalSec real seconds after the exit line), else null (the normal card). The stage is the engine's
 * (pitStop.js STAGES) or none - never the reference's eight steps.
 */
export const pitCardOf = ({ clock = null, pose = {}, realNow = 0, exitReal = null } = {}, config = PANEL.pitCard) => {
  if (!clock) return null;
  if (clock.state === "done" && Number.isFinite(exitReal) && realNow - exitReal > config.holdTotalSec) return null;
  const engineStop = finite(pose && pose.stopT);
  const stopSec = clock.state === "stationary" && engineStop !== null ? engineStop : finite(clock.stationarySec);
  const stageName = clock.stage && typeof clock.stage === "object" ? clock.stage.name : clock.stage;
  return {
    phase: clock.state,
    laneSec: finite(clock.laneSec),
    stopSec,
    stopTotal: finite(pose && pose.stopTotal),
    totalSec: finite(clock.totalSec),
    stage: STAGES.includes(stageName) ? stageName : null,
    estimate: clock.estimate || null,
    deltaSec: finite(clock.deltaSec),
    dim: clock.state === "done",
  };
};

// ------------------------------------------------------------------ radio

export const createCardRadio = () => ({ messages: [], watch: {} });

/** An order given from the card: the engineer's line now, the driver's reply radio.replyDelaySec later. */
export const sayOrder = (memo, { carId, kind, value, at, reply = true }) => {
  memo.messages.push({ carId, from: "engineer", kind: `order.${kind}`, value, at, reply });
  return memo;
};

/**
 * The engineer's calls on the same channel (RF-CMD-03), once per change: the plan's window opening, the battery empty
 * (share ≤ radio.emptyShare), the tyre out of its window (tyreTempHud verdict "overheating" / "cold").
 */
export const watchCalls = (memo, carId, { windowState = null, share = null, tyreState = null } = {}, at = 0, config = PANEL.radio) => {
  const last = memo.watch[carId] || {};
  const calls = [];
  if (windowState && last.windowState === "closed" && (windowState === "open" || windowState === "optimal")) calls.push("window");
  const empty = Number.isFinite(share) && share <= config.emptyShare;
  if (empty && last.empty === false) calls.push("battery");
  const tyre = tyreState === "overheating" ? "tyreHot" : tyreState === "cold" ? "tyreCold" : null;
  if (tyre && last.tyre !== tyre && last.tyre !== undefined) calls.push(tyre);
  memo.watch[carId] = { windowState: windowState ?? last.windowState ?? null, empty: Number.isFinite(share) ? empty : last.empty, tyre };
  calls.forEach((kind) => memo.messages.push({ carId, from: "engineer", kind: `call.${kind}`, value: null, at, reply: false }));
  return calls;
};

/** The radio card of car `carId` at real time `at`: its latest message within radio.showSec, the reply once due. */
export const radioOf = (memo, carId, at, config = PANEL.radio) => {
  const own = memo.messages.filter((message) => message.carId === carId && at >= message.at && at - message.at <= config.showSec);
  const message = own[own.length - 1];
  if (!message) return null;
  return { ...message, replied: Boolean(message.reply) && at - message.at >= config.replyDelaySec };
};

// ------------------------------------------------------------------ the mirror

/**
 * SIM-4's battle state per car (snapshot[i].battle: "RUNNING" | "FOLLOWING" | "ATTACKING" | "DEFENDING" | "TRAIN")
 * into the view's mirror as car.battle, when the engine sends it; absent = as before (the title then reads the gaps).
 */
export const mirrorBattle = (mirror, view) => {
  const snap = view && Array.isArray(view.snapshot) ? view.snapshot : null;
  if (!snap) return mirror;
  snap.forEach((entry, index) => {
    const car = mirror.cars[index];
    if (car && entry && entry.battle !== undefined) car.battle = entry.battle;
  });
  return mirror;
};
