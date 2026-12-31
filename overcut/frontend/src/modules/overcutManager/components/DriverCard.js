/**
 * HUD-PIT HP-2 (docs/manager/HUD-PIT.md §3): one of the player's cars on the pit wall - the decisions panel.
 * Extracted from LiveRace.js (HUD-3 driver-panel-units, HUD-6, HUD-7 kept: the °C of the tyre, the tactics, the
 * damage and their data-testid) and rebuilt as a compact card that is always readable (RF-CMD-01, RF-CMD-02,
 * RF-CMD-03, RF-CMD-04, RF-SIM-13, RNF-07, RNF-08, RNF-09, criterio 7.2):
 *
 *   title    the state of the car's phase (on track, attacking, defending, in a train, in lap, in the pit, leaving
 *            the pit, safety car; driverCardModel.stateTitleOf)
 *   head     position, name, damage tag, the camera, the plan's window chip (closed / open / optimal, "plan") and
 *            the wing chip (DRS 2011-2025 rear; Aero 2026 front and rear; off / available / open, from the engine's
 *            drsEligible / aeroAvailable), the last lap and the fold
 *   columns  tyre and pace (40 %), fuel (30 %), energy or boost (30 %): each with its key figure and the order
 *            below it, and a health figure under them. Hover: a passive chart; click: the column's orders,
 *            each with two effects as segment bars with words (driverCardModel *Options), sent on the pick
 *   fight    gap ahead and behind with their trend over the last laps (our own row)
 *   pit      the stop call, the stop plan (delay, drop, window, damage advice, compounds), "More orders" (defence,
 *            risk, the tactics toggles; category pickers) and the pit dialog; while the car is in the pit lane the
 *            columns give way to the stop's clock (lane time → stop time in gold → both → total dimmed)
 *   radio    each order goes out over the card (the engineer) and the driver answers; the engineer's calls too
 *
 * Every order goes through `command` (the race worker or race.js setters). Nothing here is a number of balance:
 * thresholds in hud.json driverPanel, effects in the engine's tables. Our own look: navy, bone, gold, Archivo and
 * Chivo Mono, the brand's cut on the head's top right (driverCard.css). From F1 Manager 24 only ideas (§1).
 */

import React, { useEffect, useRef, useState } from "react";
import { maxRefuelLaps, mixEffect, nextPitPenalty, rulesOf, strategyOutlook, tyreSpec } from "../engine/race";
import { lifePercent, tyresAt } from "./raceReadouts";
import { DEFENCE_KEYS, RISK_KEYS } from "../engine/sim";
import RACE_ERAS from "../data/balance/race-eras.json";
import HUD from "../data/balance/hud.json";
import { Meter, Segmented, TYRE_COLORS, Tyre, readableOn } from "./atoms";
import { Dots, TyreTemp, stageWord } from "./Broadcast";
import { TYRE_TEMP, createTempTrend, loadRaceTyres, pushTempSample, tempTrendOf, tyreCOf, tyreTempVerdict, tyreWindowOf } from "./tyreTempHud";
import { TACTIC_HINT, TACTIC_LABEL, adviceText, damageLines, damageOf, damageVerdict, lossText, tacticValue, tacticsFor, tacticsPatch } from "./tacticsHud";
import { FoldToggle } from "./HudZones";
import { EnergyGauge } from "./energyGauge";
import { energyGaugeOf } from "./energyModel";
import {
  PANEL, aeroChipOf, boostLevelsOf, boostOptions, columnsOf, createGapTrend, effectOf, energyOptions, fuelOf, gapsOf, mixOptions, nextPlannedStop, paceOptions, pushGap, stateTitleOf, stopWindowOf, watchCalls,
} from "./driverCardModel";
import { OrderList, OrderPopover, PeekChart } from "./OrderPopover";
import { vscDeltaText } from "./hudSafetyCar";
import {
  IconArrowDown, IconArrowUp, IconBolt, IconCamera, IconClock, IconFlag, IconFrontWing, IconFuel, IconGauge,
  IconHeadset, IconPit, IconPitBoard, IconPuncture, IconRadio, IconTyre, IconWrench,
} from "./icons";
import { BOOST, COMPOUND, COMPOUND_LETTER, DEFENCE, ERS, INCIDENT, MIX, MODE, RISK, STATUS, cardWord, lapTime, t } from "./texts";
import CarDamageMap from "./CarDamageMap";
import { damageMapOf, damageWords, hasPartDamage } from "./incidentModel";
import { TweenNumber } from "./motion";
import "./styles/driverCard.css";

/**
 * HUD-R2 (DESIGN.md §6.5; RF-SIM-03, RNF-09): the tyre as an instrument - the compound's ring with its letter and,
 * round it, the life left as an arc in the compound's colour on a quiet track; the laps on the tyre under the ring.
 * The figure beside it (life %) says it in numbers too.
 */
const TYRE_R = 15;
const TYRE_C = 2 * Math.PI * TYRE_R;
export const TyreGauge = ({ compound, age, life }) => {
  const share = Number.isFinite(life) ? Math.max(0, Math.min(1, life)) : 1;
  return (
    <span className="dc-tyregauge" style={{ "--tyre": TYRE_COLORS[compound] || "#9aa0a6" }} title={`${COMPOUND[compound] ? COMPOUND[compound]() : compound} · ${t(`${age ?? 0} vueltas`, `${age ?? 0} laps`)}`}>
      <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true" focusable="false">
        <circle className="dc-tyregauge__track" cx="18" cy="18" r={TYRE_R} />
        <circle className="dc-tyregauge__life" cx="18" cy="18" r={TYRE_R} strokeDasharray={`${(share * TYRE_C).toFixed(2)} ${TYRE_C.toFixed(2)}`} transform="rotate(-90 18 18)" />
      </svg>
      <b className="dc-tyregauge__letter">{COMPOUND_LETTER[compound] || "?"}</b>
      {Number.isFinite(age) && <small className="dc-tyregauge__age">{age}</small>}
    </span>
  );
};

/** The silhouette of a car with nothing lit (the head's small map before anything happens). */
const CLEAN_MAP = { frontWing: 0, rearWing: 0, floor: 0, susp: [0, 0, 0, 0], puncture: [false, false, false, false], smoke: { kind: 0, rate: 0 }, limp: null, motion: 0, lossSecPerLap: null };

/** The tyre's heat against the engine's own window (race-eras.json tyres.thermal, 0..1 scale; RNF-07). */
const THERMAL = RACE_ERAS.tyres.thermal;
/** HUD-6: race-tyres.json (SIM-6) for the compound's window in °C; null until that file exists. */
const RACE_TYRES = loadRaceTyres();
const TEMP_LABEL = (temp) => (temp < THERMAL.coldBelow ? { label: t("Fríos", "Cold"), tone: "info", state: "cold" } : temp > THERMAL.overheatAbove ? { label: t("Sobrecalentados", "Overheating"), tone: "neg", state: "overheating" } : { label: t("En ventana", "In window"), tone: "pos", state: "ok" });

/** A stop called now replaces the next planned one: fuel (laps) to the stop after it, or to the flag. */
export const pitFuelDefault = (state, car) => {
  const remaining = Math.max(0, state.laps - state.lap);
  const after = car.plan.stops.find((lap) => lap > (nextPlannedStop(car.plan, state.lap, car.lastPitLap) ?? state.lap));
  return Math.max(1, Math.min(remaining + 1, (after ?? state.laps) - state.lap));
};

/** The least a stop can leave with (laps): what is still in the tank there; the rig takes nothing out. */
export const pitFuelLeast = (car, pitThisLap) => Math.max(1, Math.ceil((car.fuel ?? 0) - (pitThisLap ? 0 : 1)));

const signed = (value, digits = 1) => `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(digits)}`;
const seconds = (value) => (Number.isFinite(value) ? `${value.toFixed(1)} s` : "—");

/**
 * HUD-7 danos-visibles: the car's damage on the card - every damaged part in words with its state and loss a lap,
 * the puncture, the total, and the advice (change the nose, box for the puncture) with the pit options.
 */
export function DamageRow({ damage, verdict, advice, onPitDialog, map = null }) {
  const lines = damageLines(damage);
  // HUD-R (INCIDENTS.md §7 moment 2): the car from above with each damaged part lit in its place, and every lit part in
  // words beside it - the engine's parts first (with their loss a lap), then what only the map knows (suspension,
  // tyres, the engine's smoke, the limp).
  const told = new Set(lines.map((line) => line.key));
  if (damage?.puncture) ["tyre_fl", "tyre_fr", "tyre_rl", "tyre_rr"].forEach((key) => told.add(key));
  const extra = damageWords(map).filter((line) => !told.has(line.key));
  const tone = verdict?.tone ?? "warn";
  const headline = damage
    ? Number.isFinite(damage.lossSecPerLap)
      ? lossText(damage.lossSecPerLap)
      : damage.puncture
        ? t("Pinchazo", "Puncture")
        : t("Con daños", "Damaged")
    : map && map.limp !== null
      ? INCIDENT.mark.limp()
      : INCIDENT.mark.failure();
  return (
    <div className="lv-ctl lv-damage dc-damage" data-testid="damage-row" data-tone={tone}>
      {map ? <CarDamageMap map={map} size={40} /> : <span>{t("Daños", "Damage")}</span>}
      <div className="lv-ctl__value">
        <b className={tone === "bad" ? "is-bad" : "is-warn"}>{headline}</b>
        <small>{[...lines, ...extra].map((line) => line.text).join(" · ")}</small>
        {advice && <small className="lv-damage__advice">{advice}</small>}
        {onPitDialog && (
          <button type="button" className="mn-btn mn-btn--sm mn-btn--ghost" onClick={onPitDialog}>
            {t("Opciones de parada", "Pit options")}
          </button>
        )}
      </div>
    </div>
  );
}

/** A scale shown, not picked (the pace in its column): every step up to the current one lit, with its word. */
const ScaleMark = ({ index, count, word, category = false, auto = false }) => (
  <span className="dc-scale" data-mode={category ? "category" : "scale"} data-auto={auto ? "1" : undefined}>
    <span className="dc-scale__steps" aria-hidden="true">
      {Array.from({ length: count }, (_, step) => (
        <i key={step} className={(category ? step === index : step <= index) ? "is-on" : ""} />
      ))}
    </span>
    <span className="dc-scale__word">
      {word}
      {auto && <small className="dc-auto" title={cardWord("auto.title")}> · {cardWord("auto.tag")}</small>}
    </span>
  </span>
);

/** The wing chip of the head: one element (DRS) or two (2026), each with its state in words (RNF-09). */
const AeroChip = ({ chip }) => {
  if (!chip) return null;
  const name = cardWord(chip.kind === "active" ? "aero.active" : "aero.drs");
  const words = chip.elements.map((element) => `${chip.elements.length > 1 ? `${cardWord(`aero.${element.id}`)} ` : ""}${cardWord(`aero.${element.state}`)}`);
  // Front and rear in the same state (the usual case in 2026) read as one word; split only when they differ.
  const together = chip.elements.length > 1 && chip.elements.every((element) => element.state === chip.elements[0].state);
  return (
    <span className="dc-chip dc-aero" data-testid="card-aero" data-kind={chip.kind} aria-label={`${name}: ${words.join(", ")}`} title={`${name}: ${words.join(", ")}`}>
      <b>{name}</b>
      {chip.elements.map((element, index) => (together && index > 0 ? null : (
        <span key={element.id} className="dc-aero__el" data-el={together ? "all" : element.id} data-state={element.state}>
          {chip.elements.length > 1 && !together ? `${cardWord(`aero.${element.id}`)} ` : ""}
          {cardWord(`aero.${element.state}`)}
        </span>
      )))}
    </span>
  );
};

/** The plan's window chip (§3.3 level 1): its state in words, the laps and the "plan" label. */
const WindowChip = ({ window: win }) => {
  if (!win) return null;
  const state = cardWord(`window.${win.state}`);
  const range = cardWord("window.range", { from: win.from, to: win.to });
  return (
    <span className="dc-chip dc-window" data-testid="card-window" data-state={win.state} data-source={win.source} title={`${state} · ${range} · ${cardWord("window.plan")}`}>
      <b>{state}</b>
      <span>{range}</span>
      <small>{cardWord("window.plan")}</small>
    </span>
  );
};

/** The stop's clock inside the card (§3.2): the engine's phase and stage, in the broadcast's type and gold. */
const PitClock = ({ clock }) => (
  <div className="dc-pitclock" data-testid="card-pit-clock" data-phase={clock.phase} data-dim={clock.dim ? "" : undefined} role="timer" aria-live="off">
    <span className="dc-pitclock__state">{cardWord(`clock.${clock.phase}`)}</span>
    <b className="dc-pitclock__lane" title={cardWord("clock.laneTime")}>
      {seconds(clock.phase === "done" ? clock.totalSec : clock.laneSec)}
    </b>
    {Number.isFinite(clock.stopSec) && (
      <b className={`dc-pitclock__stop${clock.phase === "stationary" ? " is-live" : ""}`} title={cardWord("clock.stopTime")}>
        {seconds(clock.stopSec)}
      </b>
    )}
    {clock.stage && <small className="dc-pitclock__stage">{cardWord("clock.stage", { stage: stageWord(clock.stage) })}</small>}
    {clock.estimate && (
      <small className="dc-pitclock__estimate" data-testid="pit-estimate">
        {cardWord("clock.estimate", { sec: seconds(clock.estimate.sec) })}
        {Number.isFinite(clock.deltaSec) ? ` · ${signed(clock.deltaSec)} s` : ""}
      </small>
    )}
  </div>
);

/** RF-SIM-10, RF-CMD-02. A hold lasts until explicitly released for this case. */
export function PenaltyControl({ car, paused, command }) {
  const serving = car.penalties?.find(p => p.serving);
  const p = serving || nextPitPenalty(car);
  if (!p) return null;
  const last = p.remaining === 1;
  const label = serving ? t("En cumplimiento", "Serving") : paused ? t("Plazo en pausa", "Clock paused")
    : last ? t("Entra ya o DSQ", "Pit now or DSQ") : t(`${p.remaining} vueltas`, `${p.remaining} laps`);
  return <div className="oc-tia-order" data-urgent={!paused && !serving && last} data-hold={Boolean(p.hold)}>
    <strong>TIA · {p.type === "driveThrough" ? "Drive-through" : `Stop & Go ${p.seconds} s`}</strong>
    <span role="status">{p.hold && !serving && t("Aplazado · ", "On hold · ")}{label}</span>
    {!serving && <button type="button" className="mn-btn mn-btn--sm"
      title={p.hold ? t("Cumplir en la próxima entrada permitida", "Serve at next permitted entry")
        : t("Seguir en pista hasta que ordenes entrar. El plazo sigue corriendo.", "Stay out until you order entry. The deadline still applies.")}
      onClick={() => command("setPenaltyHold", car.id, p.caseId, !p.hold)}>
      {p.hold ? t("Cumplir", "Serve") : t("Aplazar", "Hold")}
    </button>}
  </div>;
}

export default function DriverCard({
  car, row, state, commands, command, steps, supports = null, pitThisLap, focused, onFocus, onPitDialog, flag = null, vscDelta = null, clock = 0, zone, fold = null,
  neutral = null, pitClock = null, radio = null, radioMemo = null, realNow = 0, onSaid = null,
}) {
  const [open, setOpen] = useState(null);
  const [peek, setPeek] = useState(null);
  const [fuelLoad, setFuelLoad] = useState(null);
  const peekTimer = useRef(null);
  useEffect(() => () => clearTimeout(peekTimer.current), []);
  // HUD-4: past its own chequered flag (on the view's clock, not the engine's) the card folds to the result.
  const running = car.status === "running" && !flag;
  const rules = rulesOf(state.era, state.year);
  const refuel = commands.pit.fuel;
  const pose = row?.pose || {};
  const position = row && !row.out ? row.position : car.position;
  const lapsLeft = Math.max(0, state.laps - state.lap);
  // HUD-5: the car's VSC delta while the VSC is out (snapshot.vsc.deltaSec, hudSafetyCar.vscDeltaOf).
  const vscText = vscDeltaText(vscDelta);

  // ---- tyre and pace
  const tyre = tyresAt(car, pose, rules);
  const { life } = tyre;
  const temp = TEMP_LABEL(car.tyreTemp ?? 0.5);
  const tyreC = tyreCOf(car);
  const trendRef = useRef(null);
  if (!trendRef.current) trendRef.current = createTempTrend();
  if (tyreC) pushTempSample(trendRef.current, clock, tyreC.surface);
  const tyreTrend = tyreC ? tempTrendOf(trendRef.current, clock) : null;
  const suppliers = rules.tyres?.suppliers || [];
  const tyreWindow = tyreC ? tyreWindowOf(RACE_TYRES, { compound: car.compound, supplier: car.tyreSupplier ?? (suppliers.length === 1 ? suppliers[0] : null), year: state.year, engine: tyreC.window }) : null;
  const tyreVerdict = tyreTempVerdict(tyreC, tyreWindow);
  const lifeClass = life < PANEL.tyreLife.badBelow ? "is-bad" : life < PANEL.tyreLife.warnBelow ? "is-warn" : "";
  const paceKeys = commands.pace.filter((key) => MODE[key]);
  const wet = car.compound === "inter" || car.compound === "wet";
  const lifeLaps = wet ? null : tyreSpec(car.compound, rules).life;

  // ---- fuel
  const kgPerLap = state.fuelSpec?.kgPerLap ?? null;
  const mixKeys = commands.fuelMix.filter((key) => MIX[key]);
  const fuel = fuelOf({ refuel, car, kgPerLap, lapsLeft, burn: mixEffect(car.fuelMode).burn });
  const leastFuel = refuel ? pitFuelLeast(car, pitThisLap) : 1;
  const defaultFuel = Math.max(leastFuel, pitFuelDefault(state, car));
  const mostFuel = refuel ? Math.min(lapsLeft + 1, maxRefuelLaps(state, car)) : lapsLeft + 1;

  // ---- energy or boost (energyModel: one source with the onboard band)
  const gauge = energyGaugeOf(rules, car, pose);
  const columns = columnsOf(rules, car);
  const energyModes = commands.energy.filter((key) => ERS[key]);
  const hasBattery = gauge.kind === "charge" || gauge.kind === "allowance";
  const boostLevels = boostLevelsOf(rules, car).filter((level) => BOOST[level]);
  const canBoost = boostLevels.length > 0 && (!supports || supports("setBoost"));

  // ---- head: window and wing
  const nextStop = nextPlannedStop(car.plan, state.lap, car.lastPitLap);
  const stopWin = stopWindowOf({ lap: state.lap, stop: nextStop });
  const aeroChip = aeroChipOf(gauge.aero);
  const nextCompound = car.plan.compounds[Math.min(car.plan.compounds.length - 1, (car.stint ?? 0) + 1)];

  // ---- the fight row
  const gapRef = useRef(null);
  if (!gapRef.current) gapRef.current = createGapTrend();
  pushGap(gapRef.current, state.lap, car.gapAhead, car.gapBehind);
  const gaps = gapsOf(gapRef.current);

  // ---- tactics and damage (HUD-7)
  const tactics = tacticsFor({ commands, supports: supports || ((name) => steps && (name === "setDefence" || name === "setOvertakeRisk")), energyModes: hasBattery ? energyModes : [], defenceKeys: DEFENCE_KEYS, riskKeys: RISK_KEYS });
  const damage = damageOf(car);
  // HUD-R (INCIDENTS.md §3, §7): every part's level, the smoke and the limp for the car seen from above.
  const damageMap = damageMapOf(car);
  const damageCall = damageVerdict(damage, { canChangeWing: Boolean(commands.pit.frontWing), pitCalled: Boolean(car.pitRequest) && car.pitRequest.frontWing !== false });
  const damageAdvice = adviceText(damageCall);
  const mandatory = rules.tyres?.mandatoryDryCompounds ?? 0;
  const dryUsed = new Set((car.compoundsUsed || []).concat(car.compound ? [car.compound] : []).filter((value) => value && value !== "inter" && value !== "wet")).size;

  // ---- the state title (§3.2 point 1)
  // The entry fix (07/12/2026): "in the pit" once the drawn car has left the track's edge (raceClock.laneAt
  // `pitLeadIn`: the first metres of the drawn lane run alongside it); until then it is still the in-lap.
  const title = stateTitleOf({
    inPit: Boolean(pose.inPit) && !pose.pitLeadIn,
    pitPhase: pose.pitPhase ?? null,
    lane: pose.lane ?? null,
    sc: Boolean(neutral && neutral.sc),
    vsc: Boolean(neutral && neutral.vsc),
    battle: car.battle ?? null,
    gapAhead: car.gapAhead,
    gapBehind: car.gapBehind,
    inLap: (Boolean(car.pitRequest) && pitThisLap) || Boolean(pose.inPit && pose.pitLeadIn),
  });
  const titleWord = cardWord(title.virtual ? "title.vsc" : `title.${title.key}`);

  // ---- the engineer's calls on the card's radio channel (RF-CMD-03), once per change
  if (radioMemo && running) watchCalls(radioMemo, car.id, { windowState: stopWin?.state ?? null, share: hasBattery && gauge.kind !== "allowance" ? gauge.share : null, tyreState: tyreVerdict?.state ?? (tyreC ? null : temp.state) }, realNow);

  // ---- RF-CMD-01: the automatic engineer (race.js setAuto, driver-attributes.json effects.engineer): a part on auto is
  // the driver's own call each lap; an order takes it to manual until "Auto" is picked again.
  const canAuto = Boolean(car.auto) && (!supports || supports("setAuto"));
  const isAuto = (part) => canAuto && car.auto[part] !== false;
  const withAuto = (part, options) => (canAuto ? [{ value: "auto", label: cardWord("auto.option"), effects: [] }, ...options] : options);
  const valueOf = (part, current) => (isAuto(part) ? "auto" : current);

  // ---- orders, with the radio line
  const order = (kind, label, name, ...args) => {
    command(name, car.id, ...args);
    if (onSaid) onSaid({ carId: car.id, kind, value: label });
    setOpen(null);
  };
  const toggle = (id) => {
    clearTimeout(peekTimer.current);
    setPeek(null);
    setOpen((value) => (value === id ? null : id));
  };
  const hoverIn = (id) => {
    clearTimeout(peekTimer.current);
    peekTimer.current = setTimeout(() => setPeek(id), PANEL.hoverDelayMs);
  };
  const hoverOut = () => {
    clearTimeout(peekTimer.current);
    setPeek(null);
  };

  // ---- the passive charts (hover)
  const peekOf = (id) => {
    const laps = Math.max(1, state.laps);
    if (id === "tyrePace") {
      const nowLap = Math.max(0, pose.progress ?? state.lap);
      const wearLap = tyre.age > 0 ? (1 - life) / tyre.age : 0;
      const start = Math.max(0, nowLap - (tyre.age || 0));
      const until = Number.isFinite(nextStop) ? nextStop : laps;
      const stops = (car.history || []).filter((lap) => lap.pit).map((lap) => lap.lap).concat(car.plan.stops.filter((lap) => lap > state.lap));
      return {
        label: cardWord("chart.tyre"),
        series: [{ points: [[start / laps, 1], [nowLap / laps, life], [until / laps, Math.max(0, life - wearLap * (until - nowLap))]], tone: "accent" }],
        marks: [...stops.map((lap) => ({ x: lap / laps })), { x: nowLap / laps, now: true }],
      };
    }
    if (id === "fuel" && Number.isFinite(fuel.onboardKg) && Number.isFinite(kgPerLap)) {
      const top = Math.max(fuel.onboardKg, kgPerLap * lapsLeft, 1);
      const burn = Number.isFinite(fuel.lapKg) ? fuel.lapKg : kgPerLap;
      return {
        label: cardWord("chart.fuel"),
        series: [
          { points: [[state.lap / laps, fuel.onboardKg / top], [1, Math.max(0, fuel.onboardKg - burn * lapsLeft) / top]], tone: "accent" },
          { points: [[state.lap / laps, (kgPerLap * lapsLeft) / top], [1, 0]], tone: "muted" },
        ],
        marks: [{ x: state.lap / laps, now: true }],
      };
    }
    if (id === "energy" && Number.isFinite(gauge.share)) {
      return { label: `${cardWord("chart.energy")} · ${Math.round(gauge.share * 100)}%`, series: [{ points: [[0, gauge.share], [1, gauge.share]], tone: "accent" }], marks: [{ x: ((((pose.progress ?? 0) % 1) + 1) % 1), now: true }] };
    }
    return null;
  };

  // ---- the columns
  const paceIndex = Math.max(0, paceKeys.indexOf(car.mode));
  const columnBody = (column) => {
    if (column.id === "tyrePace") {
      return (
        <>
          <span className="dc-col__key">
            <TyreGauge compound={tyre.compound} age={Math.floor(tyre.age)} life={life} />
            <b className={lifeClass}>{lifePercent(life)}%</b>
            <small>{cardWord("life")}</small>
          </span>
          <span className="dc-col__order">
            <ScaleMark index={paceIndex} count={paceKeys.length} word={MODE[car.mode] ? MODE[car.mode]() : ""} auto={isAuto("pace")} />
          </span>
          <span className="dc-col__health" title={tyreC ? undefined : temp.label}>
            {tyreC ? (
              <TyreTemp tyreC={tyreC} window={tyreWindow} verdict={tyreVerdict} trend={tyreTrend} showCarcass={TYRE_TEMP.showCarcass} />
            ) : (
              <>
                <Meter value={Math.round((car.tyreTemp ?? 0.5) * 100)} tone={temp.tone} label={t("Temperatura", "Temperature")} />
                <small>{temp.label}</small>
              </>
            )}
          </span>
        </>
      );
    }
    if (column.id === "fuel") {
      const mixIndex = Math.max(0, mixKeys.indexOf(car.fuelMode));
      return (
        <>
          <span className="dc-col__key">
            {fuel.kind === "delta" ? (
              fuel.deltaKg !== null ? (
                <>
                  <b className={fuel.word === "short" ? "is-bad" : fuel.word === "even" ? "is-warn" : "is-good"}>{signed(fuel.deltaKg)} kg</b>
                  <small>{cardWord(`fuel.${fuel.word}`)}</small>
                </>
              ) : fuel.marginLaps !== null ? (
                <>
                  <b className={fuel.marginLaps < 0 ? "is-bad" : fuel.marginLaps < PANEL.fuel.warnLaps ? "is-warn" : "is-good"}>{signed(fuel.marginLaps, 2)} {t("v", "laps")}</b>
                  <small>{cardWord(`fuel.${fuel.word}`)}</small>
                </>
              ) : (
                <b>—</b>
              )
            ) : (
              <b>{Number.isFinite(fuel.onboardKg) ? `${fuel.onboardKg.toFixed(1)} kg` : cardWord("fuel.laps", { laps: Math.max(0, Math.round(car.fuel)) })}</b>
            )}
          </span>
          <span className="dc-col__order">
            {fuel.kind === "delta" && mixKeys.length > 0 ? (
              <ScaleMark index={mixIndex} count={mixKeys.length} word={MIX[car.fuelMode] ? MIX[car.fuelMode]() : ""} category auto={isAuto("mix")} />
            ) : refuel ? (
              <small>
                {cardWord("fuel.load")} {cardWord("fuel.laps", { laps: car.pitRequest && Number.isFinite(car.pitRequest.fuel) ? car.pitRequest.fuel : fuelLoad ?? defaultFuel })}
              </small>
            ) : null}
          </span>
          <span className="dc-col__health">{Number.isFinite(fuel.lapKg) ? <small>{cardWord("fuel.lapKg", { kg: fuel.lapKg.toFixed(2) })}</small> : Number.isFinite(fuel.onboardKg) && fuel.kind === "delta" ? <small>{cardWord("fuel.onboard", { kg: fuel.onboardKg.toFixed(1) })}</small> : null}</span>
        </>
      );
    }
    if (column.id === "boost") {
      const index = Math.max(0, boostLevels.indexOf(car.boost || "race"));
      return (
        <>
          <span className="dc-col__key">
            <EnergyGauge model={gauge} size="mini" />
            <b>{BOOST[car.boost || "race"] ? BOOST[car.boost || "race"]() : car.boost}</b>
          </span>
          <span className="dc-col__order">
            <ScaleMark index={index} count={boostLevels.length} word={cardWord("boost.level")} />
          </span>
          <span className="dc-col__health" />
        </>
      );
    }
    // energy
    const modeIndex = Math.max(0, energyModes.indexOf(car.ersMode));
    const lap = gauge.lap;
    return (
      <>
        <span className="dc-col__key">
          <EnergyGauge model={gauge} size="mini" />
          <b>{Number.isFinite(gauge.share) ? `${Math.round(gauge.share * 100)}%` : "—"}</b>
          <small>{cardWord(gauge.kind === "allowance" ? "energy.allowance" : "energy.charge")}</small>
        </span>
        <span className="dc-col__order">
          <ScaleMark index={modeIndex} count={energyModes.length} word={ERS[car.ersMode] ? ERS[car.ersMode]() : ""} category auto={isAuto("energy")} />
        </span>
        <span className="dc-col__health">
          <small data-dir={gauge.dir}>{cardWord(`dir.${gauge.dir}`)}</small>
          {lap && Number.isFinite(lap.deploy) && Number.isFinite(lap.harvest) && <small>{cardWord("energy.lap", { deploy: lap.deploy.toFixed(1), harvest: lap.harvest.toFixed(1) })}</small>}
          {gauge.overtake && (
            <small className="dc-overtake" data-state={gauge.overtake.active ? "active" : gauge.overtake.armed ? "armed" : "off"}>
              {cardWord(gauge.overtake.active ? "overtake.active" : gauge.overtake.armed ? "overtake.armed" : "overtake.off")}
            </small>
          )}
        </span>
      </>
    );
  };

  // ---- the popover of the open column
  const popover = () => {
    if (!open || !running) return null;
    const close = () => setOpen(null);
    if (open === "tyrePace") {
      const lap = steps ? (pose.laps ?? car.lastLapRaced ?? 0) + 1 : state.lap;
      const trends = state.weather && car.status === "running" && lap < state.laps
        ? strategyOutlook(state, car, { lap, trendsOnly: true }) : [];
      const normal = trends.find((r) => r.mode === "normal");
      const options = paceOptions(paceKeys, { lifeLaps, wearFactor: car.wearFactor ?? 1 }).map((option) => {
        const row = trends.find((r) => r.mode === option.value);
        const effects = row && normal ? [
          effectOf("time", row.delta), effectOf("wear", 100 * (normal.curve[1] - row.curve[1])),
        ].filter(Boolean) : option.effects;
        return { ...option, effects, label: MODE[option.value]() };
      });
      return (
        <OrderPopover title={cardWord("pace")} onClose={close}>
          <OrderList label={cardWord("pace")} options={withAuto("pace", options)} value={valueOf("pace", car.mode)} onPick={(mode) => (mode === "auto" ? order("pace", cardWord("auto.option"), "setAuto", "pace", true) : order("pace", MODE[mode](), "setMode", mode))} />
        </OrderPopover>
      );
    }
    if (open === "fuel") {
      if (mixKeys.length > 0) {
        const options = mixOptions(mixKeys, { kgPerLap }).map((option) => ({ ...option, label: MIX[option.value]() }));
        return (
          <OrderPopover title={cardWord("mix")} onClose={close}>
            <OrderList label={cardWord("mix")} options={withAuto("mix", options)} value={valueOf("mix", car.fuelMode)} onPick={(mix) => (mix === "auto" ? order("mix", cardWord("auto.option"), "setAuto", "mix", true) : order("mix", MIX[mix](), "setMix", mix))} />
          </OrderPopover>
        );
      }
      return (
        <OrderPopover title={cardWord("col.fuel")} onClose={close}>
          <div className="lv-step dc-load" role="group" aria-label={t("Combustible a cargar", "Fuel to load")}>
            <button type="button" className="mn-icon-btn" onClick={() => setFuelLoad(Math.max(leastFuel, (fuelLoad ?? defaultFuel) - 1))} aria-label={t("Menos combustible", "Less fuel")}>
              −
            </button>
            <b>{cardWord("fuel.laps", { laps: fuelLoad ?? defaultFuel })}</b>
            <button type="button" className="mn-icon-btn" onClick={() => setFuelLoad(Math.min(mostFuel, (fuelLoad ?? defaultFuel) + 1))} aria-label={t("Más combustible", "More fuel")}>
              +
            </button>
          </div>
        </OrderPopover>
      );
    }
    if (open === "energy") {
      const options = energyOptions(rules, energyModes).map((option) => ({ ...option, label: ERS[option.value]() }));
      return (
        <OrderPopover title={cardWord("col.energy")} onClose={close}>
          <OrderList label={cardWord("col.energy")} options={withAuto("energy", options)} value={valueOf("energy", car.ersMode)} onPick={(mode) => (mode === "auto" ? order("energy", cardWord("auto.option"), "setAuto", "energy", true) : order("energy", ERS[mode](), "setErs", mode))} />
        </OrderPopover>
      );
    }
    if (open === "boost") {
      const options = boostOptions(rules, boostLevels, { baseLap: state.race?.baseLap, kgPerLap }).map((option) => ({ ...option, label: BOOST[option.value]() }));
      return (
        <OrderPopover title={cardWord("col.boost")} onClose={close}>
          <OrderList label={cardWord("boost.level")} options={options} value={car.boost || "race"} onPick={(level) => order("boost", BOOST[level](), "setBoost", level)} />
        </OrderPopover>
      );
    }
    if (open === "more") {
      return (
        <OrderPopover title={cardWord("more.title", { name: car.name })} onClose={close} kind="more">
          {tactics.defence.some((style) => DEFENCE[style]) && (
            <div className="lv-ctl">
              <span>{t("Defensa", "Defence")}</span>
              <Dots mode="category" label={t("Defensa", "Defence")} value={car.defence} onChange={(style) => order("tactic", DEFENCE[style](), "setDefence", style)} options={tactics.defence.filter((style) => DEFENCE[style]).map((style) => ({ value: style, label: DEFENCE[style]() }))} />
            </div>
          )}
          {tactics.overtakeRisk.some((level) => RISK[level]) && (
            <div className="lv-ctl">
              <span>{t("Ataque", "Attack")}</span>
              <Dots mode="category" label={t("Riesgo al adelantar", "Overtaking risk")} value={car.overtakeRisk} onChange={(level) => order("tactic", RISK[level](), "setOvertakeRisk", level)} options={tactics.overtakeRisk.filter((level) => RISK[level]).map((level) => ({ value: level, label: RISK[level]() }))} />
            </div>
          )}
          {tactics.toggles.map((key) => (
            <div className="lv-ctl" key={key} title={TACTIC_HINT[key]()} data-tactic={key}>
              <span>{TACTIC_LABEL[key]()}</span>
              <Segmented
                label={TACTIC_LABEL[key]()}
                value={tacticValue(car, key) ? "on" : "off"}
                onChange={(value) => {
                  command("setTactics", car.id, tacticsPatch(car, tactics.toggles, key, value === "on"));
                  if (onSaid) onSaid({ carId: car.id, kind: "tactic", value: `${TACTIC_LABEL[key]()}: ${value === "on" ? t("Sí", "On") : t("No", "Off")}` });
                }}
                options={[
                  { value: "off", label: t("No", "Off") },
                  { value: "on", label: t("Sí", "On") },
                ]}
              />
            </div>
          ))}
        </OrderPopover>
      );
    }
    if (open === "pit") {
      return (
        <OrderPopover title={cardWord("pit.open", { name: car.name })} onClose={close} kind="pit">
          <div className="lv-box lv-box--plan">
            <span>{cardWord("pit.title")}</span>
            {nextStop !== undefined && !car.pitRequest ? (
              <>
                <small>
                  {cardWord("pit.planned", { lap: nextStop })}
                  {nextCompound && commands.pit.tyres && COMPOUND[nextCompound] ? ` · ${COMPOUND[nextCompound]()}` : ""}
                </small>
                <button type="button" className="mn-btn mn-btn--sm mn-btn--ghost" onClick={() => command("delayStop", car.id)} disabled={nextStop + 1 >= state.laps}>
                  {cardWord("pit.delay")}
                </button>
                <button type="button" className="mn-btn mn-btn--sm mn-btn--ghost" onClick={() => command("skipStop", car.id)}>
                  {cardWord("pit.drop")}
                </button>
              </>
            ) : (
              <small>{car.pitRequest ? cardWord("pit.called") : cardWord("pit.noPlan")}</small>
            )}
          </div>
          {stopWin && (
            <div className="lv-ctl">
              <span>{t("Ventana", "Window")}</span>
              <div className="lv-ctl__value">
                <b>{cardWord("window.range", { from: stopWin.from, to: stopWin.to })}</b>
                <small>
                  {cardWord(`window.${stopWin.state}`)} · {cardWord("window.plan")}
                </small>
              </div>
            </div>
          )}
          {damageAdvice && (
            <div className="lv-ctl" data-testid="damage-advice">
              <span>{t("Daños", "Damage")}</span>
              <div className="lv-ctl__value">
                <b className={damageCall.tone === "bad" ? "is-bad" : "is-warn"}>{damageAdvice}</b>
                {Number.isFinite(damage.lossSecPerLap) && <small>{lossText(damage.lossSecPerLap)}</small>}
              </div>
            </div>
          )}
          {mandatory >= 2 && commands.pit.tyres && (
            <div className="lv-ctl">
              <span>{cardWord("pit.compounds")}</span>
              <div className="lv-ctl__value">
                <b className={dryUsed < mandatory ? "is-warn" : "is-good"}>
                  {Math.min(dryUsed, mandatory)}/{mandatory}
                </b>
              </div>
            </div>
          )}
        </OrderPopover>
      );
    }
    return null;
  };

  const peekShown = running && peek && !open ? peekOf(peek) : null;
  const columnName = (column) => cardWord(column.id === "tyrePace" ? "col.tyrePace" : `col.${column.id}`);
  const callStop = (compound) => {
    const options = refuel ? { fuel: fuelLoad ?? defaultFuel, replace: true } : { replace: true };
    command("requestPit", car.id, compound, options);
    if (onSaid) onSaid({ carId: car.id, kind: "pit", value: commands.pit.tyres && COMPOUND[compound] ? COMPOUND[compound]() : cardWord("pit.fuelOnly") });
  };

  return (
    <section
      className={`lv-card dc${running ? "" : " is-out"}${flag ? " is-folded" : ""}${focused ? " is-focus" : ""}${fold && !fold.open ? " is-collapsed" : ""}`}
      aria-label={car.name}
      data-zone={zone}
      data-state={running ? title.key : undefined}
      style={{ "--stripe": readableOn(car.color) }}
    >
      {running && radio && (
        <div className="dc-radio" role="status" aria-live="polite" data-testid="card-radio" data-kind={radio.kind}>
          <b><IconRadio size={14} />{cardWord("radio.engineer")}</b>
          <span>{cardWord(`radio.${radio.kind}`, { value: radio.value })}</span>
          {radio.replied && (
            <span className="dc-radio__reply">
              <b>{car.name}</b> {cardWord("radio.reply")}
            </span>
          )}
        </div>
      )}
      {popover()}
      {peekShown && <PeekChart {...peekShown} />}
      {fold && <FoldToggle open={fold.open} onToggle={fold.onToggle} what={car.name} />}
      <div className="lv-card__head dc-head">
        {running && (
          <div className="dc-title" data-testid="card-title" data-state={title.key}>
            <b>{titleWord}</b>
            <WindowChip window={stopWin} />
            <AeroChip chip={commands.drs || commands.activeAero ? aeroChip : null} />
          </div>
        )}
        <div className="dc-ident">
          <span className="lv-card__pos">{car.retireReason === "disqualified" ? "DSQ" : position}</span>
          <CarDamageMap map={damageMap || CLEAN_MAP} size={14} mini />
          <span className="lv-card__name">
            {car.name}
            {running && row?.pose?.blueFlag && !row.pose.inPit && (
              <span className="lv-flagword lv-blue-tag" data-testid="blue-flag-tag" title={t("Bandera azul: deja pasar al que le dobla", "Blue flag: letting a car lap it")}>
                {t("Bandera azul", "Blue flag")}
              </span>
            )}
            {running && damage && (
              <span className={`lv-flagword lv-damage-tag is-${damageCall.tone}`} data-testid="damage-tag" title={damageLines(damage).map((line) => line.text).join(" · ")}>
                {damage.puncture ? <IconPuncture size={16} /> : <IconFrontWing size={16} />}
                {damage.puncture ? t("Pinchazo", "Puncture") : t("Daños", "Damage")}
              </span>
            )}
          </span>
          <button type="button" className="mn-icon-btn dc-camera" onClick={onFocus} aria-pressed={Boolean(focused)} aria-label={cardWord("camera", { name: car.name })} title={cardWord("camera", { name: car.name })}>
            <IconCamera size={16} />
          </button>
          {car.lastLap > 0 && (
            <span className="lv-card__lap" title={t("Última vuelta", "Last lap")}><IconClock size={13} />{lapTime(car.lastLap)}</span>
          )}
        </div>
      </div>
      {running ? (
        <div className="dc-body">
          {vscText && (
            <div className="lv-ctl" data-testid="vsc-delta" data-state={vscDelta.state}>
              <span>{t("Delta VSC", "VSC delta")}</span>
              <div className="lv-ctl__value">
                <b className={vscText.tone}>{vscText.value}</b>
                <small>{vscText.word}</small>
              </div>
            </div>
          )}
          {pitClock ? (
            <PitClock clock={pitClock} />
          ) : (
            <div className="dc-cols" data-testid="card-columns">
              {columns.map((column) => (
                <div key={column.id} className={`dc-col${open === column.id ? " is-open" : ""}`} data-col={column.id} style={{ flexBasis: `${column.widthPct}%` }} onMouseEnter={() => hoverIn(column.id)} onMouseLeave={hoverOut}>
                  <span className="dc-col__name">
                    {column.id === "tyrePace" ? <IconTyre size={15} /> : column.id === "fuel" ? <IconFuel size={15} /> : column.id === "boost" ? <IconGauge size={15} /> : <IconBolt size={15} />}
                    {columnName(column)}
                  </span>
                  {columnBody(column)}
                  <button
                    type="button"
                    className="dc-col__hit"
                    aria-haspopup="dialog"
                    aria-expanded={open === column.id}
                    aria-label={cardWord("col.open", { what: columnName(column) })}
                    title={cardWord("col.open", { what: columnName(column) })}
                    onClick={() => toggle(column.id)}
                    onFocus={() => hoverIn(column.id)}
                    onBlur={hoverOut}
                    disabled={column.id === "boost" && !canBoost}
                  />
                </div>
              ))}
            </div>
          )}
          {(damage || (damageMap && (hasPartDamage(damageMap) || damageMap.limp !== null))) && (
            <DamageRow damage={damage} verdict={damageCall} advice={damageAdvice} map={damageMap} onPitDialog={!car.pitRequest && damageCall?.advice ? onPitDialog : null} />
          )}
          {PANEL.gaps.show && (
            <div className="dc-gaps" data-testid="card-gaps">
              {[
                ["ahead", gaps.ahead],
                ["behind", gaps.behind],
              ].map(([side, gap]) => (
                <span key={side} className="dc-gap" data-side={side} data-trend={gap.trend || undefined}>
                  <small>{side === "ahead" ? <IconArrowUp size={14} /> : <IconArrowDown size={14} />}{cardWord(`gap.${side}`)}</small>
                  {Number.isFinite(gap.gap) ? <TweenNumber value={`${gap.gap.toFixed(1)} s`} className="dc-gap__value" /> : <b>{cardWord("gap.none")}</b>}
                  {gap.trend && Number.isFinite(gap.gap) && <small className="dc-gap__trend">{cardWord(side === "behind" && gap.trend !== "steady" ? `trend.${gap.trend}Behind` : `trend.${gap.trend}`)}</small>}
                </span>
              ))}
            </div>
          )}
          <div className="lv-box dc-pit">
            {car.penalties?.some(p => p.serving) || nextPitPenalty(car) ? (
              <PenaltyControl car={car} paused={Boolean(state.safetyCar)} command={command} />
            ) : car.pitRequest ? (
              <button type="button" className="mn-btn mn-btn--sm lv-box__called" onClick={() => {
                command("cancelPit", car.id);
                if (onSaid) onSaid({ carId: car.id, kind: "cancel", value: null });
              }} aria-label={cardWord("pit.cancelLabel")}>
                {pitThisLap ? cardWord("pit.boxThis") : cardWord("pit.boxNext")} · {commands.pit.tyres && COMPOUND[car.pitRequest.compound || car.compound] ? COMPOUND[car.pitRequest.compound || car.compound]() : cardWord("pit.fuelOnly")} · {cardWord("pit.cancel")}
              </button>
            ) : HUD.pitDialog.quickCall && commands.pit.tyres ? (
              <>
                <span><IconPit size={15} />{pitThisLap ? cardWord("pit.boxThis") : cardWord("pit.boxNext")}</span>
                {commands.pit.compounds.map((compound) => (
                  <button type="button" key={compound} className="lv-box__tyre" onClick={() => callStop(compound)} aria-label={cardWord("pit.boxFor", { tyre: COMPOUND[compound]() })} title={cardWord("pit.boxFor", { tyre: COMPOUND[compound]() })}>
                    <Tyre compound={compound} size={20} />
                  </button>
                ))}
              </>
            ) : HUD.pitDialog.quickCall ? (
              <button type="button" className="mn-btn mn-btn--sm" onClick={() => callStop(car.compound)}>
                {pitThisLap ? cardWord("pit.boxThis") : cardWord("pit.boxNext")} · {cardWord("pit.fuelOnly")}
              </button>
            ) : null}
            <span className="dc-pit__more">
              <button type="button" className="mn-btn mn-btn--sm mn-btn--ghost" aria-haspopup="dialog" aria-expanded={open === "pit"} onClick={() => toggle("pit")}>
                <IconPitBoard size={14} />{cardWord("pit.title")}
              </button>
              {onPitDialog && (
                <button type="button" className="mn-btn mn-btn--sm mn-btn--ghost" onClick={onPitDialog}>
                  <IconWrench size={14} />{t("Opciones de parada", "Pit options")}
                </button>
              )}
              <button type="button" className="mn-btn mn-btn--sm mn-btn--ghost" aria-haspopup="dialog" aria-expanded={open === "more"} onClick={() => toggle("more")}>
                <IconHeadset size={14} />{cardWord("more")}
              </button>
            </span>
            {car.issue ? <em className="lv-box__issue">{t("Problema", "Issue")} +{car.issue.toFixed(1)} s</em> : null}
          </div>
        </div>
      ) : (
        <p className="lv-card__status" data-folded={flag ? "" : undefined}>
          {flag ? (
            <>
              <IconFlag size={14} /> {t(`Bandera a cuadros · P${flag.pos}`, `Chequered flag · P${flag.pos}`)}
            </>
          ) : car.status === "finished" ? (
            t("Terminado", "Finished")
          ) : STATUS[car.retireReason] ? (
            STATUS[car.retireReason]()
          ) : (
            ""
          )}
        </p>
      )}
    </section>
  );
}

