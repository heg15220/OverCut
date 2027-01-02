/**
 * The race in fixed time steps (RF-SIM-01, SRS 4.2), the mode the live view will watch;
 * race.js stays as the quick mode.
 *
 * Each step (`step.dt`, 0.25 s) every car advances along the circuit's speed trace:
 *
 *   1. pace       at each line crossing the car's lap-time budget is planned with the
 *                 quick mode's own model (lapModel.planLap: pace, tyres, heat, fuel,
 *                 battery, rubber, mode, problems, scatter). With nothing in the way the
 *                 car covers the lap in exactly that budget, slowing where the trace
 *                 slows (trackTables). Both modes therefore share balance (SRS 4.2).
 *   2. air        dirty air in corners and the tow on straights, by the time gap to the
 *                 car ahead and by era (RF-SIM-06); DRS opens on its zones (RF-SIM-08).
 *   3. traffic    nobody drives through the car in front: a follower is held a car's
 *                 length back unless it wins a duel for a corner (duel.js, RF-SIM-07).
 *                 SIM-2 (lateral.js): every car is a box of its era; closer than a car's
 *                 length only a car's width apart sideways, inside the measured asphalt,
 *                 with a limited lateral speed; a pass is completed by speed, never by
 *                 moving P; out of the pit lane a car rejoins on the lane's side (PIT_EXIT).
 *   4. the lap    wear, fuel, battery and reliability move per lap at the line, as in the
 *                 quick mode; failures and mistakes are rolled there but happen at a real
 *                 point of the lap (a corner apex for accidents and mistakes).
 *   5. control    race control is the quick mode's (race.js retire, investigate,
 *                 decideInvestigations, redFlag pieces, on its `seed::control` stream),
 *                 played out on the track (RF-SIM-10): a local yellow at the incident's
 *                 corner (slower there, no duel for that corner), the safety car where
 *                 the era has it as a real train, the VSC as a delta (pace cap), the red
 *                 flag with the era's restart (aggregate, standing grid or rolling behind
 *                 the SC, tyres by the rules) and drive-through / stop-go penalties
 *                 driven through the pit lane. SC laps count down on the leader's line.
 *   6. strategy   every pit wall decides at pit entry (lapModel.pitDecision, the quick
 *                 mode's); the car then drives the physical pit lane (pitLane.js, RF-SIM-12):
 *                 limiter, a real stop in its own box (v = 0, stages from pitStop.js on the
 *                 `crew` stream), release and exit, with speeding and unsafe releases judged
 *                 by their cause. Its loss is the one the quick mode charges (SRS 4.2).
 *   7. timing     line crossings are interpolated inside the step and written to each
 *                 car's `history` exactly as the quick mode writes it, so raceClock,
 *                 LiveRace and career.completeRace read a step race unchanged.
 *
 *   8. drive      the power unit and gearbox (powertrain.js; RF-SIM-01, RF-SIM-02, RF-DEV-01): gear,
 *                 rpm, pedals, g and body motion from the speed each car does; the launch from
 *                 the grid limited by traction and lift and coast on the lean mix shape the
 *                 trace, and the time they cost is given back inside the same lap (SRS 4.2).
 *   9. energy     the store and the fuel step by step (engine/energy.js; RF-SIM-04, RF-SIM-05,
 *                 RF-CMD-01): the lap's energy time (the quick mode's energyStep) is spent where the
 *                 mode's deployment differs from the reference one - the slowest full-power cells
 *                 first, so deploying more reaches further down the straights and harvesting more
 *                 clips earlier - and the lap still lasts its budget. The store harvests under
 *                 braking and lifting and deploys on full power within the era's per-lap and power
 *                 limits (2026: the speed taper); the fuel flow is measured from the engine's load
 *                 and rpm. The ledgers (battery %, laps of fuel) stay the quick mode's.
 *  10. start/end  SIM-3 (F1M24-GAMEPLAY §2.13, RF-SIM-10, RF-WKD-07): an optional PRE_START phase
 *                 (`preStart: { formation: "drive" | "skip" }`) - the formation lap, the grid and the
 *                 era's lights (era-defaults.json startProcedure, race-sim.json start) with the wait
 *                 drawn on its own `start` stream - and, after the flag, a `finished` event per car and
 *                 its cooldown lap as a ghost (race-sim.json cooldown). Neither touches a race stream
 *                 or the state the race reads: with or without them the race is the same (RNF-05).
 *
 * Determinism (RF-SIM-15, RNF-05): four seeded streams (laps, duels, pits, incidents),
 * a fixed step and a fixed processing order; the same seed and the same commands at the
 * same race time give byte-identical output. Hot loops run on typed arrays with no
 * per-step allocation (RNF-01).
 */

import balanceData from "../../data/balance/race-sim.json";
import { clamp, createStream } from "../../../overcutTrayectoria/engine/rng";
import {
  answerIncident, applyContact, applyPitStop, budgetBeforeService, cancelPit as quickCancelPit, createRace, decideInvestigations, investigate, pitStopTime, delayStop as quickDelayStop, skipStop as quickSkipStop, duePitPenalty, energyStep, jumpStartChecks, markPenaltyServed, mixEffect, modeEffect, pitLaneLoss,
  rainRedFlagCheck, redFlagRestart, redFlagTyres, requestPit as quickRequestPit, restartProcedureOf, setErs as quickSetErs, setMix as quickSetMix, setAuto as quickSetAuto, setBoost as quickSetBoost, boostOfCar,
  followPace as quickFollowPace, refreshPace, setDefence as quickSetDefence, setOvertakeRisk as quickSetOvertakeRisk,
  setMode as quickSetMode, setTeamOrder as quickSetTeamOrder, showRedFlag, spotOn, stateRules, waveYellow,
  activeDebris, applyDebrisPuncture, collisionInvestigation, debrisPass, wornPass, judgeTrackLimits, rollFloorDamage, rollTrackLimits, setTactics as quickSetTactics, tacticTime,
  cleanAirOf, launchLapOf, tyreLifeUsed,
} from "../race";
import { isCrash, placeFrom } from "../raceControl";
import { byYear, raceBalance } from "../rules";
import { calibrationFor, damageOf, RELIABILITY, turnOnePlan } from "../incidents";
import { circuitFor } from "../venue";
import { confirmTeamSwaps, teamOrderStep } from "./teamSwap";
import { teamFightBlocked } from "../teamOrders";
import { DUEL_GEOMETRY, LANE_NAMES, ROLE, SP, battleOf, battleSetup, battleStep, claimMult, claimTouchStep, confirmContact, contactClaim, contactConfirmed, defenceExitStep, drsAllowed, duelGeometrySetup, duelWatch, endDuel, fightOf, insideOverlapStep, lineRadio, openDuel, passTellStep, rePassHeld, resolveClaim, straightAtAttack, straightGapOf, straightMult, straightPassOf, straightPassSetup, straightPassStep, supersedeClaim, trySwitchback, upgradeDive } from "./duel";
import { forgetLane, LANE, alongsideSetup, alongsideStep, bandEdgeCap, exitBlocked, fightRoomAt, fitsAbreast, gateBoxes, lateralSetup, maneuverSetup, rejoin, roomAt, naturalSetup, smoothSetup, stepLateral } from "./lateral";
import { gridSlotOf, positionAt, roadRoomAt } from "../trackData";
import { cornerNoiseSigmaOf, coverChanceOf, profileFactorsOf, skillZ, triggerFactorOf } from "../drivers/skills";
import { holdStop } from "../race";
import { beginLeaderLap, finishRace, pitDecision, planLap, pushEvent, radioFor, retire, rivalCalls, rollFailure, wetnessAt } from "./lapModel";
import physicsData from "../../data/balance/race-physics.json";
import { buildTrackTables, dAt, dirtyAt, fullBinsOf, inCorner, isStreetCircuit, shapeAt, shapeAtTau, tauAtD } from "./trackTables";
import { PHASE, PHASE_NAMES, PIT_LANE_BALANCE, atlasLaneRules, atlasLaneStep, atlasRelease, boxPosition, buildProfile, createLaneState, laneGeometry, limitSpeed, pitExitLineEvents, pitLinesFor, rejoinAccel, sampleProfile, timeAtS } from "./pitLane";
import { stageAt, stageInfoAt, stopEvents } from "./pitStop";
import { contactDepth, fieldReport, planFieldGrip, raceField, stepRaceField } from "./raceField";
import { approachTrail, contactEvidence, trailPush } from "../tia";
import { penaltyCrossing } from "../race";
import { CELEBRATION, routineOf, soberRace } from "../celebration";
import { STATES, WEATHER_BALANCE, gripRatio, sprayLevelOf, sprayLossOf, weatherSnapshot } from "../weather";
import { POWERTRAIN, coastDecel, coastPlan, createDrive, curvatureBins, driveSnapshot, launchAccel, powertrainFor, updateDrive } from "./powertrain";
import { NO_STEER, laneCurvature, steerSnapshotAt, steeringSetup } from "./steering";
import { aeroSetup, wingsOf } from "./aero";
import { anyFeatureOn, circuitClassOf, defenceStep, diveStep, featureOn, latRingPush, tacticsBlockOf, tacticsSetup, towPullOutStep } from "./tactics";
import { cornerRatioOf, downforceCutOf, dragCutOf, towStep, wakePhysicsSetup } from "./wakePhysics";
import { ENERGY, battleAssistModeOf, cellsFor, energyPlanOf, ersSpecOf, fuelEraOf, fuelFlowOf, lapDeployOf, referenceDeployOf, storeKwAt, traceDriveOf } from "../energy";
import { SC_BALANCE, neutralAfter, gridDue, neutralEnding, releaseToGrid, neutralLeader, neutralLine, neutralStep, pitClosedFor, redRateCap, scLimit, scRateCap, scSnapshot, unlapExempt, vscDeltaStep, vscRate, vscSnapshot, weaveOf } from "./safetyCar";
import { TYRE_THERMAL, heatStep, legacyIndexOf, loadOf, windowFor } from "../tyres/thermal";
import { RACE_DAMAGE, anyDamage, extraLossOf, floorStateOf, freshParts, touchWheelOf, wallDamage, wallHitOf, wingStateOf } from "./raceDamage";
import { CAUSE, OBSTACLE_MOTIONS, carImpact, contactSpins, contactVictim, cosmeticStep, crashOn, crashSetup, crashStep, crashView, failurePhase, kickOf, lineAt as crashLineAt, lossStep, rejoinCar, startRetired, startSpin, startWide } from "./crash";
import { hazardBlocks, hazardReach, hazardStep } from "./hazards";

export const SIM_BALANCE = balanceData;

/** The error's trip off the road (race-physics.json mistake.recovery); the tactics are race.js's (cleanAirOf). */
const RECOVERY = physicsData.mistake.recovery;

const frac = (value) => value - Math.floor(value);
/** PISTA-FLUIDA PF-4 (diagnostics): the cap that held a car's advance last step (sim.heldBy), the last one applied. */
export const HELD_BY = Object.freeze({ NONE: 0, LEVEL: 1, SECOND: 2, YIELD: 3, MIN_GAP: 4, SETTLED: 5, GATE: 6 });
/** PISTA-FLUIDA PF-4 (diagnostics): bits of what slowed a car's pace last step (sim.liftBy). */
export const LIFT_BY = Object.freeze({ DELAY: 1, BLUE: 2, SQUEEZE: 4, COST: 8, BAND: 16, YELLOW: 32, DUEL: 64, CLEAN_AIR: 128, DIRTY: 256 });
// OVERTAKE-AI §3.1 A1: how far short of level (metres) a car beside the car ahead is held - numerical, not balance.
const LEVEL_EPS = 0.0005;

/** g in m/s² (race-physics.json constants), to read the drive's accelerations as g for the tyre's load (SIM-6). */
const G_ACCEL = physicsData.constants.g;
/** The quick mode's start stagger per grid slot (race-eras.json `start.gridSpacing`); here the slot is physical. */
const START_SPACING = raceBalance.start.gridSpacing;

/** GS-03: keep this step's starting places in the ring (newest at followHead). */
const recordPlaces = (sim) => {
  const K = sim.followSteps;
  if (!sim.followHist) sim.followHist = new Float64Array(sim.n * K).fill(NaN);
  sim.followHead = (sim.followHead + 1) % K;
  const base = sim.followHead * sim.n;
  for (let i = 0; i < sim.n; i += 1) sim.followHist[base + i] = sim.P0[i];
};

/**
 * GS-03: where car `a` was `ago` seconds before the end of this step (it has already moved): between its place
 * now and its starting places of the last steps, linearly. Older than the ring holds, its oldest place.
 */
const placeAgo = (sim, a, ago) => {
  const { dt, n, followHist, followSteps: K } = sim;
  const back = ago / dt;
  const at = (k) => (k === 0 ? sim.P[a] : followHist ? followHist[((sim.followHead - (k - 1) + K * 4) % K) * n + a] : NaN);
  const k0 = Math.min(K, Math.floor(back));
  const k1 = Math.min(K, k0 + 1);
  const p0 = at(k0);
  const p1 = at(k1);
  if (!Number.isFinite(p0)) return sim.P0[a];
  if (!Number.isFinite(p1) || k1 === k0) return p0;
  return p0 + (p1 - p0) * (back - k0);
};

/**
 * GS-03 (RF-SIM-06; F1M24-CHINA §2.1, §1.5 «Seguimiento»): the least time gap (s) a car keeps behind
 * another outside a duel in `year`, from race-sim.json traffic.minFollowSec.eras ({from, to, value,
 * source, status}); 0 without the key or the era (only minGapMetres then).
 */
export const minFollowSecOf = (traffic, year) => {
  const eras = traffic && traffic.minFollowSec && traffic.minFollowSec.eras;
  if (!Array.isArray(eras) || !Number.isFinite(year)) return 0;
  const era = eras.find((entry) => year >= entry.from && year <= entry.to);
  return era && era.value > 0 ? era.value : 0;
};

/** SIM-8 (F1M24-GAMEPLAY §3.3 trafico-sesion): what the step simulator runs - a race, or a session's traffic. */
export const SIM_MODE = { RACE: "race", SESSION: "session" };

// ----------------------------------------------------------------- set up

/**
 * Wrap a fresh quick-mode race (createRace output, lap 0) as a step race. `race` is the
 * calendar entry createRace was given (for the circuit); `circuit` may be passed directly.
 */
export const fromQuickRace = (state, { race, circuit, balance = balanceData, preStart = null, liveClimate = false } = {}) => {
  if (state.lap !== 0 || state.finished) throw new Error("fromQuickRace needs a race that has not started");
  const track = circuit || circuitFor(race || state.race, state.year);
  const tables = buildTrackTables(track, { size: balance.step.tableSize, approachMetres: balance.duel.approachMetres });
  const n = state.cars.length;
  const laps = state.laps;
  // The season's rules (pack regulations or era-defaults), never a bare year (RNF-07, criterio 7.2).
  const rules = stateRules(state);
  const seed = state.seed;
  // SIM-4: each corner's span and its apex (the `s` of a yellow waved there).
  const cornerRange = new Map((track.corners || []).map((corner) => [corner.number, { from: frac(corner.from), to: frac(corner.to), apex: frac(corner.apex ?? (corner.from + corner.to) / 2) }]));
  // SIM-4 / RF-SIM-11: the circuit's three timing sectors (distance shares where each starts), as trackTables reads them.
  const sectorStarts = Array.isArray(track.sectors) && track.sectors.length === 3 ? track.sectors : [0, 1 / 3, 2 / 3];
  const sim = {
    balance,
    tables,
    circuitRef: track.ref || track.id,
    dt: balance.step.dt,
    n,
    clock: 0,
    steps: 0,
    requested: 0,
    leaderLap: 1,
    started: false,
    streams: {
      laps: createStream(`${seed}::step::laps`),
      duel: createStream(`${seed}::step::duels`),
      pits: createStream(`${seed}::step::pits`),
      incidents: createStream(`${seed}::step::incidents`),
      // RF-SIM-12 / RNF-05: the crew's own stream (stop stages, release, the limiter).
      crew: createStream(`${seed}::step::crew`),
      // RF-STF-02 / RNF-05: the per-corner noise of the drivers' accuracy, its own stream.
      corners: createStream(`${seed}::step::corners`),
      // SIM-4 (RF-SIM-10): how long each local yellow stays out, its own stream (no other draw moves).
      yellows: createStream(`${seed}::step::yellows`),
      // SIM-7 (RF-SIM-09/10, RF-DEV-08): track limits and damage (floor, debris), each its own stream (RNF-05).
      limits: createStream(`${seed}::step::limits`),
      damage: createStream(`${seed}::step::damage`),
      // OVERTAKE-AI §4.2 (RF-SIM-15, RNF-05): the tactics' own stream, last (a stream is seeded by its name: creating
      // it draws nothing from the others). Never `::step::duels` nor `::step::start` (startPlanOf's holdSec).
      tactics: createStream(`${seed}::step::tactics`),
    },
    rules,
    // RF-SIM-06: the era's dirty air is the quick mode's (rules.js), the tow is step-only data.
    dirtyLoss: rules.dirtyAir,
    slipGain: byYear(balance.slipstream.byEra, rules.year)?.gainPerLap ?? 0,
    // GS-03 (RF-SIM-06; F1M24-CHINA §2.1): the era's least time gap kept behind a car outside a duel (race-sim.json
    // traffic.minFollowSec.eras); 0 (absent) leaves only minGapMetres, the behaviour before.
    minFollowSec: minFollowSecOf(balance.traffic, rules.year ?? state.year),
    followSettleSec: balance.traffic.minFollowSec ? balance.traffic.minFollowSec.settleSec ?? 0 : 0,
    // GS-03: the car each one has had ahead since `followSince` (race time) with no duel between them.
    followOf: new Int32Array(n).fill(-1),
    followSince: new Float64Array(n),
    // GS-03: each car's place at the start of the last steps (ring of followSteps per car), to read where the car
    // ahead was minFollowSec ago.
    followSteps: Math.max(1, Math.ceil(minFollowSecOf(balance.traffic, rules.year ?? state.year) / balance.step.dt) + 1),
    followHist: null,
    followHead: 0,
    // RF-SIM-05: 2026's overtake mode, run by distance: the extra over "deploy" per lap, from the era's energy balance.
    overtake: rules.energy.overtakeMode
      ? {
          gap: rules.energy.balance.overtakeGap,
          gain: rules.energy.balance.modes.deploy.time - rules.energy.balance.modes.overtake.time,
          drain: rules.energy.balance.modes.deploy.charge - rules.energy.balance.modes.overtake.charge,
          minCharge: rules.energy.balance.minChargeToAttack,
        }
      : null,
    overtakeOn: new Uint8Array(n),
    lapOut: { energyTime: 0 },
    // SIM-6 (RF-SIM-03): the tyre's two nodes in °C at this step, for the view (snapshot tyreC) and the duels;
    // the race's own heat is the lap model's (race.js heatLapOf), resynced at every line. `loadSum/loadN` the
    // lap's g load, its mean (`loadMean`, 0 until a green lap is done) and the set on the car (`set`, a new set resets).
    heat: {
      s: new Float64Array(n),
      c: new Float64Array(n),
      loadSum: new Float64Array(n),
      loadN: new Int32Array(n),
      loadMean: new Float64Array(n),
      set: new Int32Array(n),
      // 1 while the lap is all green and out of the pit lane: only such a lap sets `loadMean` (a slow lap would inflate the next).
      green: new Uint8Array(n),
      view: state.cars.map(() => ({ surface: 0, carcass: 0 })),
      inputs: { q: 0, airC: 0, trackC: 0 },
      node: { surface: 0, carcass: 0 },
    },
    // RF-SIM-10: local yellows ({ corner, from, to, until, double, sector, s }) and the red flag in progress.
    cornerRange,
    sectorStarts,
    yellows: [],
    // SIM-4: the first event a yellow sync has not looked at yet (the race.js `yellow` events it completes).
    yellowScan: 0,
    // RF-SIM-10: the cars just retired on the road, waiting for race control's answer (answerRest).
    rests: [],
    red: null,
    tau: new Float64Array(n),
    laps: new Int32Array(n),
    P: new Float64Array(n),
    P0: new Float64Array(n),
    approachV: new Float64Array(n),
    approachLatV: new Float64Array(n),
    // RF-SIM-10: the last seconds of every car, so the stewards see how a touch was reached (tia.js approachOf).
    trail: approachTrail(n, balance.step.dt),
    tau0: new Float64Array(n),
    budget: new Float64Array(n),
    paceStart: new Float64Array(n),
    paceSet: new Int32Array(n),
    // WP3: share of the budget over the physical trace, spent by band (race-physics.json `budget`).
    dev: new Float64Array(n),
    // TYR-1 (RF-SIM-03): the tyre's share of the budget (race.js lapBudget tyreTime), spent by trackTables tyreSens.
    tyreQ: new Float64Array(n),
    // RF-SIM-11: this lap's share of the budget per sector (wetter sectors take more, mean-preserving),
    // the extra cost off the drier racing line and the water the spray comes from (engine/weather).
    sectorF: new Float64Array(n * 3).fill(1),
    offPen: new Float64Array(n),
    sprayH: new Float64Array(n),
    // Speed on the road this step (m/s), for the view and the tests (SIM-FISICA §3.7).
    v: new Float64Array(n),
    // RF-SIM-04 (powertrain.js coastPlan): 1 when last step's place was cut below the car's free one by the traffic,
    // the safety car, the red flag's grid or the box gate (shapeDrive reads it where a lift-and-coast zone starts).
    heldStep: new Uint8Array(n),
    // PISTA-FLUIDA PF-4 (diagnostics only, nothing in the race reads it): which cap held the car last step (HELD_BY).
    heldBy: new Uint8Array(n),
    // PISTA-FLUIDA PF-4 (race-physics.json trace.pace): the two stages of each car's pace filter (time share a second;
    // NaN: start again from the raw pace).
    paceA: new Float64Array(n).fill(NaN),
    paceB: new Float64Array(n).fill(NaN),
    // PISTA-FLUIDA PF-4 (diagnostics only): what slowed the car's pace last step (LIFT_BY bits).
    liftBy: new Uint16Array(n),
    lapStart: new Float64Array(n),
    active: new Uint8Array(n),
    inPit: new Uint8Array(n),
    delay: new Float64Array(n),
    failTau: new Float64Array(n).fill(-1),
    failReason: new Array(n).fill(null),
    failCorner: new Int32Array(n),
    mistakeTau: new Float64Array(n).fill(-1),
    // RF-SIM-09: where on lap 1 a car meets its first-corner touch (state.turnOne), -1 if none.
    t1Tau: new Float64Array(n).fill(-1),
    mistakeCorner: new Int32Array(n),
    // WP8 (SIM-FISICA §3.6): how the error being paid is driven (race-physics.json mistake).
    mistakeSlow: new Float64Array(n).fill(1),
    spinLeft: new Float64Array(n),
    wideSign: new Int8Array(n),
    recoverUntil: new Float64Array(n),
    incident: new Array(n).fill(null),
    // SIM-7 errores-visibles: until when a paid error shows as LOCKUP (`lon`), and the trip through the run-off
    // (race-physics.json mistake.recovery): metres beyond the asphalt edge and on which side (+ right).
    lonUntil: new Float64Array(n),
    offM: new Float64Array(n),
    offSide: new Int8Array(n),
    // SIM-7: this lap's track-limits offence and debris puncture, at a corner (time share, -1 none; corner -1 = unknown).
    limitsTau: new Float64Array(n).fill(-1),
    limitsCorner: new Int32Array(n).fill(-1),
    debrisTau: new Float64Array(n).fill(-1),
    debrisWorn: new Uint8Array(n),
    // RF-SIM-04: the kg of this lap's fuel left in the tank of a car that runs dry on it (-1: it has enough).
    dryKg: new Float64Array(n).fill(-1),
    debrisCorner: new Int32Array(n).fill(-1),
    debrisLimp: new Float64Array(n),
    lapFlags: new Uint8Array(n),
    lat: new Float64Array(n),
    latTarget: new Float64Array(n),
    // WP4: what each car is doing sideways (lateral.js LANE), for the view.
    latState: new Uint8Array(n),
    // SIM-2 (RF-SIM-07): the era's car box, the room across this circuit's measured asphalt and
    // each car's lateral speed (lateral.js, race-physics.json lateral).
    // PF-1: the approach to the pit entry (race-pit.json pitLane.entryApproach, drift) for the car called in.
    side: lateralSetup(track, rules.year ?? state.year, n, undefined, PIT_LANE_BALANCE.entryApproach),
    // RF-SIM-10: each car's grid number (its column on the grid; engine/trackData.js gridSlotOf).
    gridNo: state.cars.map((car, i) => car.grid ?? i + 1),
    // RF-STF-02 (WP8): the driver's time density in braking zones and corners, this lap's noise per
    // corner (accuracy) and the factor that keeps the lap at its budget (driverLap).
    drvBrake: new Float64Array(n).fill(1),
    drvCorner: new Float64Array(n).fill(1),
    drvNorm: new Float64Array(n).fill(1),
    cornerNoise: new Float64Array(n * Math.max(1, tables.nCorners)),
    cooldownUntil: new Float64Array(n),
    duelOther: new Int32Array(n).fill(-1),
    duelRole: new Uint8Array(n),
    duelMult: new Float64Array(n),
    duelUntil: new Float64Array(n),
    switchTarget: new Int32Array(n).fill(-1),
    switchTau: new Float64Array(n),
    switchCorner: new Int32Array(n),
    drsOpen: new Int8Array(n),
    // Blue flags (blueFlagStep): shown to the car now, the car it lets by (-1: none), the side it moved to (0: to be
    // chosen, lateral.js) and whether it lifts (until the other car is past).
    blueShown: new Int8Array(n),
    blueFor: new Int32Array(n).fill(-1),
    blueSide: new Int8Array(n),
    blueLift: new Int8Array(n),
    ahead: new Int32Array(n).fill(-1),
    behind: new Int32Array(n).fill(-1),
    gapM: new Float64Array(n),
    gapS: new Float64Array(n),
    lapDiff: new Int32Array(n),
    ring: new Int32Array(n),
    ringSize: 0,
    order: new Int32Array(n),
    firstCross: new Float64Array(laps + 2).fill(-1),
    firstCrossCar: new Int32Array(laps + 2).fill(-1),
    lastCross: new Float64Array(laps + 2).fill(-1),
    lastCrossCar: new Int32Array(laps + 2).fill(-1),
    boxFree: {},
    // RF-SIM-12 (WP6): the physical pit lane - geometry, limit, garages and per-car state.
    lane: laneSetup(state, track, n, tables),
    // HUD-PIT HP-4 capa 2 (RF-SIM-12, RF-SIM-01): the pit wall's call at the approach point (1 = the car pits at this
    // entry: a stop or a penalty to serve; `pitCallOf` what and on which lap) and, back on the track, the speed the car
    // still accelerates from on the traction limit (m/s; 0 = at its race pace).
    pitCall: new Int8Array(n),
    pitCallOf: new Array(n).fill(null),
    rejoinV: new Float64Array(n),
    retireAt: null,
    scOpen: null,
    // SIM-5 (F1M24-GAMEPLAY §2.11, RF-SIM-10): the safety car on the ring or the VSC delta (safetyCar.js), the SC's
    // speed profile on this circuit, and the side a lapped car let through goes by on (lateral.js).
    neutral: null,
    scProfile: null,
    unlapSide: null,
    unlapShare: SC_BALANCE.sc.unlapLateralShare,
    // RF-SIM-09: the era's scale of duel touches against f1db (race-reliability.json calibration.stepCollision).
    collisionScale: calibrationFor(rules.year ?? state.year).stepCollision * RELIABILITY.contact.stepRiskScale,
    // RF-SIM-01 / RF-SIM-02 / RF-DEV-01: the era's power unit and gearbox, fitted to this circuit, and each car's drive state.
    ...driveSetup(rules.year ?? state.year, track, tables, n, rules),
    // SIM-3 (RF-SIM-10, RF-SIM-15): the era's start procedure with its seeded wait, the PRE_START phase if asked for,
    // and the cooldown lap after the flag (race-sim.json start / cooldown, era-defaults.json startProcedure).
    startPlan: startPlanOf(rules, balance, seed),
    pre: null,
    cool: new Uint8Array(n),
    coolEnd: new Float64Array(n),
    coolP: new Float64Array(n),
    coolLat: new Float64Array(n),
    coolV: new Float64Array(n),
    // RF-3D-04: the celebration of the first three (engine/celebration.js): its routine, seconds past the line, the metres off the
    // race's own line shown before the flag, the sideways speed, acceleration and place, and the weave.
    coolRoutine: new Array(n).fill(null),
    coolSec: new Float64Array(n),
    coolFrom: new Float64Array(n),
    partyLat: new Float64Array(n),
    partyV: new Float64Array(n),
    partyA: new Float64Array(n),
    partyAxis: new Float64Array(n),
    partySwing: new Float64Array(n),
    partyPhase: new Float64Array(n),
    partyWoven: new Float64Array(n),
    cooling: 0,
    finishedCount: 0,
    // SIM-4 (F1M24-GAMEPLAY §1.7): battle states, duel events and the battle radio (duel.js); the timing lines
    // of a lap - the two sector lines, as time shares - for `pass.confirmedAt`.
    ...battleSetup(n, [tables.tauAt(sectorStarts[1]), tables.tauAt(sectorStarts[2])].filter((tau) => tau > 0 && tau < 1).sort((a, b) => a - b)),
    // SIM-8 (SIM-FISICA §3.5): the fights per pair - tries, cool-downs, switchbacks, the claim's exit and the squeeze.
    ...duelGeometrySetup(n),
    // OVT-0 (OVERTAKE-AI §5.2-5.3, RF-SIM-07): the tactics memory (tactics.js), reserved once; read by nothing while
    // every duel.tactics.features flag is off.
    tac: tacticsSetup(n, balance.step.dt, physicsData.duel.tactics),
    // SIM-C2 (F1M24-CHINA §2.2 GS-04): the pass with DRS on the straight (race-sim.json duel.straightPass).
    ...straightPassSetup(n, tables, balance),
    // SIM-C2 (GS-06): side by side by corner band (race-physics.json lateral.alongsideByBand).
    ...alongsideSetup(track, tables, n),
    // SIM-8 trafico-sesion: "race" (everything) or "session" (setStepMode: no duels, no grid, no pit wall).
    mode: SIM_MODE.RACE,
    onLine: null,
    sessionYield: new Uint8Array(n),
  };
  // RF-SIM-04 / RF-SIM-05 (engine/energy.js): the era's energy store and fuel flow on this circuit.
  Object.assign(sim, energySetup(state, rules, tables, sim.pt, n));
  // RF-SIM-08 / RF-SIM-05 (aero.js): the DRS flap and 2026's straight mode as drag, per time bin of this circuit.
  sim.aero = aeroSetup(tables, sim.pt, rules, sim.fullBin);
  // RF-SIM-01 / RF-SIM-02 / RF-3D-05 (steering.js, race-steering.json): the era's steering ratio and lock (Monaco's
  // own high-lock rack) with the era's wheelbase, for the snapshot's steerRoad / steerWheel. View only: nothing the
  // race reads (RNF-05).
  sim.steer = steeringSetup(rules.year ?? state.year, track.ref || null, sim.pt.wheelbase);
  // ERS-4 (RF-SIM-05, SRS 6.2 2026): the overtake mode's extra deployment goes where the car is on the power
  // (fullBin), so its share of the lap's time there sets how much faster it is there - the same time a lap.
  if (sim.overtake) {
    let full = 0;
    for (let j = 0; j < tables.M; j += 1) full += sim.fullBin[j];
    sim.overtake.fullShare = full > 0 ? full / tables.M : 1;
  }
  for (let i = 0; i < n; i += 1) sim.order[i] = i;
  if (liveClimate && state.weather?.states) {
    sim.field = raceField(state, track, race || state.race);
    sim.fieldGrip = new Float64Array(n).fill(1);
  }
  state._sim = sim;
  state.mode = "step";
  state.clock = 0;
  state.duels = [];
  state.safetyCarSpells = [];
  if (!state.investigations) state.investigations = [];
  sim.retireAt = (i, reason, corner) => retireCar(state, i, reason, corner);
  // RF-SIM-10: after a touch's debris race control may have called the SC/VSC or a yellow.
  sim.afterIncident = () => {
    if (state.safetyCar && state.safetyCar.since === undefined) state.safetyCar.since = scSince(state);
    syncYellows(state);
  };
  sim.raceControl = () => raceControl(state);
  state.cars.forEach((car, i) => {
    car.defence = car.defence || balance.defence.default;
    car.overtakeRisk = car.overtakeRisk || balance.risk.default;
    const profile = profileFactorsOf(car);
    sim.drvBrake[i] = profile.brake;
    sim.drvCorner[i] = profile.corner;
    // SIM-6: the view's heat starts at the grid's (race.js createRace gridSet).
    syncHeat(state, i);
  });
  // OVT-1 (OVERTAKE-AI §4.5; RF-SIM-06, RF-SIM-07): the geometry flags of race-physics.json duel.tactics.features, read
  // once for the race; with all of them off nothing below is set and the race is the one before OVT-1 (RNF-05).
  sim.ovt = ovtSetup(state, sim, track);
  if (preStart) sim.pre = preStartOf(state, preStart);
  // INC-1 (INCIDENTS §4.1; RF-SIM-09, RF-SIM-15): the physics of a car out of control, on its own `${seed}::step::crash`
  // stream (crash.js); absent with race-physics.json crash.enabled off (the step race of before, byte for byte).
  if (track.pit?.atlas) {
    sim.lane.traffic = atlasLaneRules(track, sim.side.spec, PIT_LANE_BALANCE.entryApproach.view.workingLane);
  }
  if (crashOn()) sim.crash = crashSetup({ track, tables, side: sim.side, n, year: rules.year ?? state.year, seed });
  if (sim.crash) {
    // §4.2: who takes a touch's outcome by the pair's geometry, and the touch's impact and spin (duel.js contact).
    sim.contactVictim = (a, b, drawn, kind) => contactVictim(sim, a, b, drawn, kind);
    sim.contactSpin = (victim, other, outcome, lost, corner) => touchOf(state, victim, other, outcome, lost, corner);
    // INC-2 (INCIDENTS §4.3; RF-DEV-08): every car's parts in the race, damaged by the touches and the barrier.
    state.cars.forEach((car) => {
      car.parts = freshParts();
    });
    sim.crash.onImpact = (st, i, hit) => partsOnImpact(st, i, hit);
  }
  return state;
};


/**
 * INC-2 (§4.3, §3.2): the events of a part that got worse - `partDamage` {carId, part, wheel?, state, cause} for
 * development/damage.js after the race (every team), and `partLost` {carId, part, s, lat, vx, vz} when a wing goes
 * (the view drops it on the road).
 */
const partEvent = (state, i, part, state1, cause, wheel = -1) => {
  const sim = state._sim;
  const car = state.cars[i];
  const lap = sim.laps[i] + 1;
  pushEvent(state, lap, { type: "partDamage", carId: car.id, part, ...(wheel >= 0 ? { wheel } : {}), state: state1, cause, t: Math.round(sim.clock * 1000) / 1000 });
  if ((part === "frontWing" || part === "rearWing") && state1 >= 3) {
    const C = sim.crash;
    const moving = C && (C.off[i] || C.cos[i]);
    const P = moving ? C.P[i] : sim.P[i];
    const vx = moving ? C.vy[i] : 0;
    const vz = moving ? C.vs[i] : sim.v[i];
    pushEvent(state, lap, { type: "partLost", carId: car.id, part, s: Math.round(frac(P) * 1000) / 1000, lat: Math.round((moving && C.cos[i] ? C.y[i] - crashLineAt(C, P) : sim.lat[i]) * 100) / 100, vx: Math.round(vx * 100) / 100, vz: Math.round(vz * 100) / 100, t: Math.round(sim.clock * 1000) / 1000 });
  }
};

/**
 * INC-2 (§4.3): car `i`'s parts brought into line with the quick mode's ledgers - the front wing's state from its loss
 * (car.damage: a touch's wing, a barrier hit, back to 0 after a nose change), the floor's from car.floorDamage, the
 * tyres (a puncture on its wheel; all new after a stop) - with an event for every part that got worse.
 */
const syncParts = (state, i, cause) => {
  const sim = state._sim;
  const car = state.cars[i];
  const parts = car.parts;
  if (!parts) return;
  const wing = wingStateOf(car.damage || 0);
  const floor = floorStateOf(car.floorDamage || 0);
  // A retired car keeps what it had (the wing it lost stays lost); a running one follows its ledgers (a new nose).
  const keep = car.status !== "running";
  if (wing > parts.frontWing) partEvent(state, i, "frontWing", wing, cause);
  parts.frontWing = keep ? Math.max(parts.frontWing, wing) : wing;
  if (floor > parts.floor) partEvent(state, i, "floor", floor, cause);
  parts.floor = keep ? Math.max(parts.floor, floor) : floor;
  if (car.puncture) {
    if (!(car.punctureWheel >= 0)) car.punctureWheel = sim.crash.stream.int(0, 3);
    if (parts.tyre[car.punctureWheel] < 3) {
      parts.tyre[car.punctureWheel] = 3;
      partEvent(state, i, "tyre", 3, cause, car.punctureWheel);
    }
  } else if (!keep) {
    parts.tyre.fill(0);
    car.punctureWheel = -1;
  }
};

/**
 * INC-2 (§4.3) on an impact of car `i` (crash.js onImpact): against the barrier, the part that touches from the angle
 * of the hit (raceDamage.js wallHitOf / wallDamage) - a front wing's state becomes its loss in car.damage, so the pit
 * wall changes it as any wing; against a car, the wheel the touch hits for a puncture or a broken suspension, by the
 * pair's geometry, and the wing of a wing outcome (already in car.damage).
 */
const partsOnImpact = (state, i, hit) => {
  const sim = state._sim;
  const car = state.cars[i];
  const parts = car.parts;
  if (!parts) return;
  const running = car.status === "running";
  if (hit.kind === "wall") {
    // The barrier is on the side the car hit: its normal points back into the road (nx = -1 for a barrier on the right).
    const side = hit.nx < 0 ? 1 : -1;
    wallDamage(parts, wallHitOf(sim.crash.yaw[i], side), hit.severity, running).forEach((change) => {
      if (change.part === "frontWing" && running) {
        // The wing's loss is the quick mode's ledger (lapBudget, the stop's wing stage).
        car.damage = Math.max(car.damage || 0, RACE_DAMAGE.wing.lossByState[change.state]);
        return;
      }
      if (change.wheel !== undefined) parts[change.part][change.wheel] = change.state;
      else parts[change.part] = change.state;
      partEvent(state, i, change.part === "susp" ? "susp" : change.part, change.state, "wall", change.wheel ?? -1);
      if (change.part === "frontWing") car.damage = Math.max(car.damage || 0, RACE_DAMAGE.wing.lossByState[change.state]);
    });
    syncParts(state, i, "wall");
    return;
  }
  if (hit.kind !== "car") return;
  const w = touchWheelOf({ victimInFront: Boolean(hit.front), otherToRight: hit.nx < 0 });
  if (hit.outcome === "puncture") car.punctureWheel = w;
  if (hit.outcome === "suspension" || hit.outcome === "retire") {
    if (parts.susp[w] < 2) {
      parts.susp[w] = 2;
      partEvent(state, i, "susp", 2, "contact", w);
    }
  }
  if (hit.outcome === "retire" && parts.frontWing < 3 && hit.noseTail && !hit.front) {
    parts.frontWing = 3;
    partEvent(state, i, "frontWing", 3, "contact");
  }
  syncParts(state, i, "contact");
};

/**
 * INC-2 (§4.3) at the line of car `i`'s lap `lap` (crash stream only): a bent suspension may break (suspension.breakPerLap:
 * it limps to the line and retires there, as a touch's broken suspension does); a puncture driven a whole lap may
 * damage the floor (car.floorDamage, the quick mode's ledger) and bend that wheel's suspension.
 */
const partsAtLine = (state, i, lap) => {
  const sim = state._sim;
  const car = state.cars[i];
  const parts = car.parts;
  if (!parts || car.status !== "running") return;
  const stream = sim.crash.stream;
  const D = RACE_DAMAGE;
  for (let w = 0; w < 4; w += 1) {
    if (parts.susp[w] === 1 && stream.chance(D.suspension.breakPerLap)) {
      parts.susp[w] = 2;
      partEvent(state, i, "susp", 2, "break", w);
      if (!car.retireAtLine) {
        car.retireAtLine = lap;
        car.retireCorner = null;
        car.suspensionFailure = true;
      }
    }
  }
  if (car.puncture && car.punctureLap !== undefined && car.punctureLap < lap) {
    if (stream.chance(D.puncture.floorChance)) car.floorDamage = (car.floorDamage || 0) + D.puncture.floorLossSec;
    const w = car.punctureWheel >= 0 ? car.punctureWheel : 2;
    if (stream.chance(D.puncture.suspChance) && parts.susp[w] < 1) {
      parts.susp[w] = 1;
      partEvent(state, i, "susp", 1, "puncture", w);
    }
  }
  if (car.puncture && car.punctureLap === undefined) car.punctureLap = lap;
  if (!car.puncture) car.punctureLap = undefined;
  syncParts(state, i, "line");
};

/** The sign of corner `corner` (+ right-hander), 0 when unknown. */
const turnSignOf = (sim, corner) => {
  if (corner === null || corner === undefined) return 0;
  const apex = sim.tables.apexes ? sim.tables.apexes.find((item) => item.corner === corner) : null;
  return apex ? apex.sign || 0 : 0;
};

/**
 * INC-1 §4.2 (RF-SIM-09): a touch's outcome on car `victim` (from `other`), its seconds `lost` (race.js applyContact):
 * the impact event for the view and, for an outcome of only time ("loss"), a spin on contact.spinShare of them whose
 * loss is those seconds (crash.js). Returns the seconds still to be paid as a delay (0 when the spin pays them).
 */
const touchOf = (state, victim, other, outcome, lost, corner) => {
  const sim = state._sim;
  if (!sim.crash || !sim.active[victim] || sim.inPit[victim] !== 0) return lost;
  if (other >= 0) carImpact(state, victim, other, outcome.kind, pushEvent);
  if (outcome.kind !== "loss" || sim.crash.off[victim] || !contactSpins(sim)) return lost;
  if (sim.duelOther[victim] >= 0) endDuel(sim, victim);
  startSpin(state, victim, { target: lost, turn: turnSignOf(sim, corner), yawRateDegS: sim.crash.data.contact.yawRateDegS, kickMs: other >= 0 ? kickOf(sim, victim, other) : 0, cause: CAUSE.CONTACT });
  return 0;
};

/**
 * OVT-1 (OVERTAKE-AI §4.5, §5.4-5.6): the race's OVT-1 switches (null when all are off) and what they need built once:
 * the circuit class of the overlap offset (`cls`), the wake by side (`sim.wakeSide`: halfWidth, fade, the era block's
 * shareNorm; `sim.dirtyW`: the dirty-air weights with the era's band shape of wake.eras, renormalised over the
 * corners so the lap loses the same, RF-SIM-06) and the manoeuvre limits of lateral.js (`sim.side.maneuver`).
 */
const ovtSetup = (state, sim, track) => {
  const flags = {
    wakeBySide: featureOn("wakeBySide"),
    twoStage: featureOn("twoStage"),
    sideBySide: featureOn("sideBySide") && featureOn("twoStage"),
    maneuverLateral: featureOn("maneuverLateral"),
    contactShape: featureOn("contactShape"),
    // OVT-2 (OVERTAKE-AI §5.3, §5.8, §5.11): the defender, the re-pass on the straight and the energy defence.
    defender: featureOn("defender"),
    repass: featureOn("repass") && featureOn("twoStage"),
    energyDefend: featureOn("energyDefend") && featureOn("defender"),
    // OVERTAKE-AI §5.4.1: the wake as aerodynamics (wakePhysics.js) instead of seconds a lap.
    physicalWake: featureOn("physicalWake"),
    // OVERTAKE-AI §3.1 A1: out of the tow on a straight.
    towPullOut: featureOn("towPullOut"),
    // OVERTAKE-AI §3.1 A2 on the road (08/12/2026): the dive of a car whose nose reaches the rear wheel with the inside.
    attackPlanner: featureOn("attackPlanner") && featureOn("twoStage"),
    // OVERTAKE-AI §5.4.3 (08/12/2026): smooth, committed lateral movement in a fight.
    smoothLateral: featureOn("smoothLateral"),
    // OVERTAKE-AI §5.4.4 (25/12/2026): lane changes and lines through the corners as a driver draws them.
    naturalLines: featureOn("naturalLines") && featureOn("smoothLateral"),
    // OVERTAKE-AI §5.6 (08/12/2026): the braking of a pair side by side (late anchor, squeeze, the outside's go for the next inside).
    sbsBraking: featureOn("sbsBraking") && featureOn("sideBySide"),
  };
  if (!flags.wakeBySide && !flags.twoStage && !flags.maneuverLateral && !flags.contactShape && !flags.defender && !flags.repass && !flags.physicalWake && !flags.towPullOut && !flags.smoothLateral) return null;
  const year = sim.rules.year ?? state.year;
  const block = tacticsBlockOf(year);
  const W = physicsData.wake;
  if (flags.wakeBySide) {
    sim.wakeSide = { halfWidth: W.halfWidth, fade: W.fade, norm: W.shareNorm[block.key] || 1 };
    const row = W.eras.find((era) => year >= era.from && year <= era.to) || null;
    if (row) sim.dirtyW = dirtyWeightsOf(sim.tables, row.shape);
  }
  if (flags.maneuverLateral) sim.side.maneuver = maneuverSetup(sim.side, sim.tables, year, track.ref || null, sim.n);
  if (flags.smoothLateral) sim.side.smooth = smoothSetup(sim.side, track, sim.n);
  if (flags.naturalLines) sim.side.smooth.natural = naturalSetup(sim.side, track, sim.tables, sim.n);
  // The wake by side needs its widths even when only the physical wake is on.
  if (flags.physicalWake) {
    if (!sim.wakeSide) sim.wakeSide = { halfWidth: W.halfWidth, fade: W.fade, norm: 1 };
    sim.wakePhys = wakePhysicsSetup(sim.tables, sim.pt, year, track.ref || null, sim.n);
  }
  return { ...flags, contactShape: flags.contactShape, cls: circuitClassOf(isStreetCircuit(track), state.race && state.race.profile), block };
};

/**
 * OVT-1 (OVERTAKE-AI §2, §5.4; RF-SIM-06): the dirty-air weight per time-share bin with an era's band shape (wake.eras
 * shape × wake.dirtyBand), normalised to mean 1 over the corners' bins as trackTables' dirtyW is: the era moves the loss
 * between slow and fast corners, never the loss of the lap (race-eras.json dirtyAir, the quick mode's).
 */
const dirtyWeightsOf = (tables, shape) => {
  const M = tables.M;
  const out = new Float64Array(M);
  const band = physicsData.wake.dirtyBand;
  const { slowMaxKmh, fastMinKmh } = physicsData.bands;
  let sum = 0;
  let bins = 0;
  for (let j = 0; j < M; j += 1) {
    if (!(tables.dirtyW[j] > 0)) continue;
    const kmh = tables.vRef[j] * 3.6;
    const key = !tables.traceLap ? "medium" : kmh < slowMaxKmh ? "slow" : kmh > fastMinKmh ? "fast" : "medium";
    out[j] = band[key] * shape[key];
    sum += out[j];
    bins += 1;
  }
  for (let j = 0; j < M; j += 1) out[j] = sum > 0 ? (out[j] * bins) / sum : tables.dirtyW[j];
  return out;
};

// ------------------------------------------------------------- the start

/**
 * SIM-3 (RF-SIM-10, RF-SIM-15, RNF-05): the season's start procedure (era-defaults.json or the pack's
 * `startProcedure`: "fiveRed" or "redGreen", with or without a formation lap) and its timing
 * (race-sim.json start.procedures). The wait after the last light is drawn here, once, on the race's
 * own `seed::step::start` stream: the other streams are untouched, so a race is the same with or
 * without its PRE_START and the same seed always gives the same lights.
 */
const startPlanOf = (rules, balance, seed) => {
  const cfg = balance.start;
  const era = (rules.regulations && rules.regulations.startProcedure) || null;
  const name = era && cfg && cfg.procedures[era.lights] ? era.lights : null;
  if (!name) return { procedure: null, formationLap: false, spec: null, holdSec: 0 };
  const spec = cfg.procedures[name];
  const hold = createStream(`${seed}::step::start`).range(spec.holdSec.min, spec.holdSec.max);
  return { procedure: name, formationLap: Boolean(era.formationLap), spec, holdSec: hold };
};

/**
 * The grid slot of car index `i`, as a share of the lap behind the finish line (negative: past it): the boxes
 * painted on a calibrated circuit's mesh, else race-sim.json grid as before (engine/trackData.js gridSlotOf;
 * RF-SIM-10, RF-3D-03). The lap-1 budget is spread over whatever distance the slot leaves (start below).
 */
const gridBackOf = (sim, i) => -gridSlotOf(sim.side.track, i, sim.gridNo[i]).P;
/** The engine's lateral (off the racing line) of car `i` in its grid slot (its column). */
const gridLatOf = (sim, i) => gridSlotOf(sim.side.track, i, sim.gridNo[i]).lat;

/**
 * SIM-3: the PRE_START phase, when the caller asks for it (`preStart: { formation: "drive" | "skip" }`;
 * without it the lights go out at the first step, as before). Times are seconds from the start of the
 * procedure: the formation lap (if the era has one and it is driven) - the pole car leaves at 0 and is
 * back in its slot after `formation.lapFactor` race laps, car k leaves k·departStaggerSec later and
 * stops k·arriveStaggerSec later (OpenF1, Baréin 2024) -, the grid settles for gridSettleSec once the
 * last car stops, the lights come on one every lightIntervalSec and go out after the seeded wait. The
 * step grid is shifted so the lights go out exactly on a step boundary: race time 0.
 */
const preStartOf = (state, options) => {
  const sim = state._sim;
  const plan = sim.startPlan;
  if (!plan.spec) return null;
  const cfg = sim.balance.start;
  const formation = plan.formationLap && options.formation !== "skip";
  const f = cfg.formation;
  const lapSec = state.race.baseLap * f.lapFactor;
  let tGrid = 0;
  if (formation) {
    for (let i = 0; i < sim.n; i += 1) if (state.cars[i].status === "running") tGrid = Math.max(tGrid, lapSec + i * f.arriveStaggerSec);
  }
  const lightTimes = [];
  for (let k = 0; k < plan.spec.lights; k += 1) lightTimes.push(tGrid + cfg.gridSettleSec + k * plan.spec.lightIntervalSec);
  const tOut = lightTimes[lightTimes.length - 1] + plan.holdSec;
  const kOut = Math.max(1, Math.ceil(tOut / sim.dt - 1e-9));
  const timeline = [];
  if (formation) timeline.push({ t: 0, type: "formation" });
  timeline.push({ t: tGrid, type: "grid" });
  lightTimes.forEach((t, k) => timeline.push({ t, type: "light", n: k + 1 }));
  const pre = { formation, skipped: false, lapSec, tGrid, lightTimes, tOut, k: 0, kOut, t0: tOut - kOut * sim.dt, t: 0, next: 0, timeline, phase: formation ? "formation" : "grid" };
  pre.t = pre.t0;
  pre.lit = 0;
  // The field on the grid (a lap before it, with a formation lap to drive), engines running and still.
  state.cars.forEach((car, i) => {
    if (car.status !== "running") return;
    sim.P[i] = -gridBackOf(sim, i) - (formation ? 1 : 0);
    sim.lat[i] = gridLatOf(sim, i);
    sim.v[i] = 0;
  });
  return pre;
};

/** SIM-3: car `i`'s share of its formation lap at procedure time `t` (smooth away and smooth into its slot). */
const formationShare = (sim, pre, i, t) => {
  if (!pre.formation || pre.skipped) return 1;
  const f = sim.balance.start.formation;
  const from = i * f.departStaggerSec;
  const to = pre.lapSec + i * f.arriveStaggerSec;
  if (t <= from) return 0;
  if (t >= to) return 1;
  const u = (t - from) / (to - from);
  return u * u * (3 - 2 * u);
};

/** SIM-3: one step of the PRE_START phase - the formation lap driven, the grid, the lights (events on lap 0). */
const preStep = (state) => {
  const sim = state._sim;
  const pre = sim.pre;
  const { dt, tables } = sim;
  pre.k += 1;
  pre.t = pre.k >= pre.kOut ? pre.tOut : pre.t0 + pre.k * dt;
  const t = pre.t;
  while (pre.next < pre.timeline.length && pre.timeline[pre.next].t <= t + 1e-9) {
    const entry = pre.timeline[pre.next];
    pushEvent(state, 0, { type: entry.type, ...(entry.n ? { n: entry.n } : {}), t: Math.round(Math.max(0, entry.t) * 1000) / 1000 });
    pre.next += 1;
  }
  for (let i = 0; i < sim.n; i += 1) {
    if (state.cars[i].status !== "running") continue;
    const P = -gridBackOf(sim, i) - 1 + formationShare(sim, pre, i, t);
    sim.v[i] = Math.max(0, ((P - sim.P[i]) * tables.length) / dt);
    sim.P[i] = P;
    const bin = Math.min(tables.M - 1, (frac(P) * tables.M) | 0);
    updateDrive(sim.pt, sim.drive, i, sim.v[i], sim.kappaBin[bin], dt, { coast: false, stopped: sim.v[i] === 0, full: false });
  }
  let lit = 0;
  for (let k = 0; k < pre.lightTimes.length; k += 1) if (t + 1e-9 >= pre.lightTimes[k]) lit = k + 1;
  pre.lit = lit;
  pre.phase = lit > 0 ? "lights" : pre.formation && !pre.skipped && t < pre.tGrid - 1e-9 ? "formation" : "grid";
};

/**
 * SIM-3: the formation lap is skippable ("1x o saltable"): the field is put back in its slots and the
 * procedure goes on from the grid. Nothing the race reads changes (no stream, no car state but the pose).
 */
export const skipFormation = (state) => {
  const sim = state._sim;
  const pre = sim && sim.pre;
  if (!pre || sim.started || !pre.formation || pre.skipped || pre.t >= pre.tGrid) return state;
  pre.skipped = true;
  const left = pre.tOut - pre.tGrid;
  pre.kOut = pre.k + Math.max(1, Math.ceil(left / sim.dt - 1e-9));
  pre.t0 = pre.tOut - pre.kOut * sim.dt;
  pre.t = pre.t0 + pre.k * sim.dt;
  pre.phase = "grid";
  state.cars.forEach((car, i) => {
    if (car.status !== "running") return;
    sim.P[i] = -gridBackOf(sim, i);
    sim.v[i] = 0;
  });
  return state;
};

/**
 * SIM-3 / F1M24-GAMEPLAY §1.7 `snapshot.start`: `{ phase: "formation"|"grid"|"lights"|"out", lights: 0..5, t }`,
 * with `t` the seconds since the procedure began (the time of lights out, when they are out) and the era's
 * `procedure` ("fiveRed" | "redGreen": with "redGreen", "out" is the green light). Without a PRE_START the
 * field is on the grid until the first step and the lights go out at race time 0.
 */
export const startOf = (state) => {
  const sim = state._sim;
  const pre = sim.pre;
  const procedure = sim.startPlan.procedure;
  if (sim.started) return { phase: "out", lights: 0, t: pre ? Math.round(pre.tOut * 1000) / 1000 : 0, procedure };
  if (!pre) return { phase: "grid", lights: 0, t: 0, procedure };
  return { phase: pre.phase, lights: pre.lit, t: Math.max(0, pre.t), procedure, formation: pre.formation && !pre.skipped };
};

/**
 * RF-SIM-01 / RF-SIM-02 / RF-DEV-01 (powertrain.js): the power unit and gearbox of the era with the
 * ratios fitted to this circuit's reference top speed (or the season's, since 2014), the curvature
 * per distance bin for lateral g, the lift-and-coast plan of the lean mix (no refuelling only: its
 * time is the quick mode's lean-mix time) and the straights' band weight for each car's power share.
 */
const driveSetup = (year, track, tables, n, rules) => {
  let top = 0;
  for (let j = 0; j < tables.M; j += 1) if (tables.vRef[j] > top) top = tables.vRef[j];
  const pt = powertrainFor({ year, layoutRef: track.ref || null, circuitTop: top > 0 ? top : null });
  let straightSens = Infinity;
  for (let j = 0; j < tables.M; j += 1) if (tables.sens[j] < straightSens) straightSens = tables.sens[j];
  return {
    pt,
    drive: createDrive(n),
    kappaBin: curvatureBins(track, tables.M),
    // Where the reference trace is on the power (1), per time-share bin: full throttle there, and on
    // the top-speed plateau (holding the top speed down a straight is flat out, race-physics.json
    // trace.fullThrottleTopShare).
    fullBin: fullBinsOf(tables.vRef),
    coast: rules.refuelling ? null : coastPlan(tables, pt, mixEffect("lean").time),
    straightSens: Number.isFinite(straightSens) ? straightSens : 1,
  };
};

/**
 * RF-SIM-04 / RF-SIM-05 (engine/energy.js): the circuit's energy plan for the era's store (deploy
 * order, the trace's harvest, the reference deployment the quick mode's energy times are measured
 * against), the fuel era, and per-car typed arrays: state of charge (MJ), the lap's deployment and
 * harvest, the energy time and where it is spent (ranks [kLo, kHi) of the plan), power now,
 * clipping, and the fuel the lap has burnt against the ledger's.
 */
const energySetup = (state, rules, tables, pt, n) => {
  const spec = ersSpecOf(rules);
  const drive = spec ? traceDriveOf(tables, pt) : null;
  const plan = spec && drive ? energyPlanOf(tables, drive, spec) : null;
  const fuelSpec = state.fuelSpec || { kgPerLap: 1 };
  return {
    ers: plan && plan.K > 0 ? { spec, plan, kers: Boolean(rules.energy.kers), refDeploy: referenceDeployOf({ rules, spec, plan }) } : null,
    fuelEra: fuelEraOf(rules.year ?? state.year),
    kgPerLap: fuelSpec.kgPerLap,
    // The race's real lap over the circuit the engine drives (engine/energy.js geometryScaleOf).
    fuelGeo: fuelSpec.geometryScale ?? 1,
    en: {
      soc: new Float64Array(n),
      planned: new Float64Array(n),
      lapDep: new Float64Array(n),
      // RF-SIM-05: what the lap's plan meant to deploy in a cell the car crossed off full throttle (traffic, a
      // traction-limited exit), carried to the next full-throttle cells of the same lap.
      missed: new Float64Array(n),
      lapHarv: new Float64Array(n),
      kCar: new Int32Array(n),
      kLo: new Int32Array(n),
      kHi: new Int32Array(n),
      eTime: new Float64Array(n),
      eRate: new Float64Array(n),
      deployKw: new Float64Array(n),
      // HUD-PIT HP-0 (§7): the store's own deploy power (kW, without the MGU-H's direct feed), for the snapshot only.
      storeKw: new Float64Array(n),
      harvestKw: new Float64Array(n),
      clip: new Uint8Array(n),
      lapFuel: new Float64Array(n),
      ledgerKg: new Float64Array(n),
      flow: new Float64Array(n),
    },
  };
};

/**
 * RF-SIM-05 / RF-CMD-01: car `i`'s energy this lap - what its mode deploys from a store that held
 * `battery` % at the line (engine/energy.js lapDeployOf), and where the lap's energy time
 * `energyTime` (s, the quick mode's) goes: the ranks between the reference deployment and the car's,
 * at least `minDeployShare` of the lap wide. Out of those cells the budget is spent as before.
 */
const planEnergy = (state, i, battery, energyTime) => {
  const sim = state._sim;
  const { en, ers } = sim;
  const car = state.cars[i];
  en.eTime[i] = 0;
  en.eRate[i] = 0;
  en.kLo[i] = 0;
  en.kHi[i] = 0;
  en.kCar[i] = 0;
  en.planned[i] = 0;
  if (!ers || car.battery === null || car.battery === undefined) return;
  // SIM-7: the battle assist's mode for this lap when it differs from the pit wall's (race.js lapBudget car.ersLap).
  const deploy = lapDeployOf({ rules: sim.rules, spec: ers.spec, plan: ers.plan, mode: car.ersLap || car.ersMode, battery });
  const kCar = cellsFor(ers.plan, deploy);
  en.kCar[i] = kCar;
  en.planned[i] = deploy;
  if (!energyTime) return;
  const kRef = cellsFor(ers.plan, ers.refDeploy);
  let lo = Math.min(kCar, kRef);
  let hi = Math.max(kCar, kRef);
  const least = Math.min(ers.plan.K, Math.ceil(ENERGY.step.minDeployShare * ers.plan.M));
  if (hi - lo < least) {
    hi = Math.min(ers.plan.K, lo + least);
    lo = Math.max(0, hi - least);
  }
  if (hi <= lo) return;
  en.kLo[i] = lo;
  en.kHi[i] = hi;
  en.eTime[i] = energyTime;
  en.eRate[i] = (energyTime * ers.plan.M) / (hi - lo);
};

/** A step race from the same arguments as race.js createRace (RF-SIM-01). */
export const createStepRace = (args) => fromQuickRace(createRace(args), { race: args.race, preStart: args.preStart || null, liveClimate: args.liveClimate });

/** The lights go out: grid slots behind the line and every car's first lap planned. */
const start = (state) => {
  const sim = state._sim;
  const { tables } = sim;
  sim.started = true;
  // SIM-3 (RNF-05): what the PRE_START did to the drive state is dropped, so the race is the one without it.
  if (sim.pre) sim.drive = createDrive(sim.n);
  // The quick mode's plan pairs cars by their arrival time; on the road most of those pairs are not alongside and their
  // touch never happens (contactConfirmed), so the same plan names more candidates (race-reliability.json turnOne.step).
  if (state.turnOne) {
    state.turnOne = turnOnePlan({
      cars: state.cars, circuit: sim.side.track, year: sim.rules.year ?? state.year, wetness: state.weather.wetness[0], grid: sim.balance.grid,
      stream: createStream(`${state.seed}::start`), candidates: calibrationFor(sim.rules.year ?? state.year).stepTurnOne, temper: state.temper,
    });
  }
  beginLeaderLap(state, 1);
  // SIM-3 / F1M24-GAMEPLAY §1.7: the lights go out (race time 0; `t` on the procedure's clock).
  pushEvent(state, 1, { type: "lightsOut", t: sim.pre ? Math.round(sim.pre.tOut * 1000) / 1000 : 0 });
  state.cars.forEach((car, i) => {
    const back = gridBackOf(sim, i);
    sim.P[i] = -back;
    sim.tau[i] = tauAtD(tables, 1 - back) - 1;
    sim.laps[i] = 0;
    sim.active[i] = car.status === "running" ? 1 : 0;
    sim.v[i] = 0;
    sim.lat[i] = gridLatOf(sim, i);
    // RF-SIM-01: a standing start in first gear, limited by traction until the car reaches the trace.
    sim.drive.launching[i] = sim.active[i];
    sim.drive.vLaunch[i] = 0;
    sim.drive.gear[i] = 1;
    beginLap(state, i, 1, 0);
  });
  // RF-SIM-09: the start plan nominates candidates only. Group members
  // can meet different neighbours, especially after a poor launch.
  const groups = state.turnOne?.contacts || [];
  const zone = tables.attacks.find((z) => z.corner === state.turnOne?.corner);
  sim.openingGroups = groups.map(({ ids }) => ids.map((id) => state.cars.findIndex((car) => car.id === id)).filter((i) => i >= 0));
  sim.openingFrom = zone?.tau ?? 0;
  sim.openingTo = zone?.exitTau;
  sim.contactRisk = (i, j) => (sim.claimOther[i] === j && contactClaim(sim, i)) ||
    (sim.claimOther[j] === i && contactClaim(sim, j)) ||
    (sim.t1Tau[i] >= 0 && sim.t1Tau[j] >= 0 && sim.tau[i] >= sim.openingFrom && sim.tau[j] >= sim.openingFrom &&
      sim.openingGroups.some((group) => group.includes(i) && group.includes(j)));
  // RF-SIM-10: race control watches the lights (the quick mode's check and stream); not after a wet start behind
  // the safety car (SIM-C4, GS-12: race.js launchLapOf).
  if (launchLapOf(state) === 1) jumpStartChecks(state, state.cars.filter((car) => car.status === "running"), 1);
};

// ------------------------------------------------------------------ laps

/** Weighted pick of a corner for a mistake or an accident (race.js spotOn, "mistake"). */
const mistakeCorner = (state, stream) => spotOn(state, stream, "mistake");

const apexTauOf = (sim, corner, stream) => {
  const known = corner !== null && sim.tables.apexTau.get(corner);
  return known !== undefined && known !== false ? known : stream.range(0.08, 0.95);
};

/**
 * WP3 (SIM-FISICA §3.0): how much slower than the physical trace this lap's budget is, as a
 * share of the budget, within race-physics.json `budget.share`. The car spends
 * budget × (1 − dev + dev × sens(tau)) per unit of time share, so the extra time goes to the
 * corners (tyres, fuel, grip) and little to the straights (power), and the lap still lasts
 * exactly its budget (sens has mean 1). 0 without a trace (uniform scaling, as before).
 */
const devOf = (tables, budget) => {
  if (!tables.traceLap) return 0;
  const [lo, hi] = physicsData.budget.share;
  return clamp((budget - tables.traceLap) / budget, lo, hi);
};

/**
 * TYR-1 / TYR-2 (RF-SIM-03, SRS 4.2): car `i`'s budget split for the lap - the share `q` that is the tyre's
 * (`tyreTime` of a lap planned at `planned` s, within race-physics.json budget.tyre.share) goes by trackTables
 * tyreSens, the rest by band with its own deviation from the trace (devOf). The power share reads the rest
 * only: a worn tyre loses traction, not power. No trace: q = 0 (as before).
 */
const splitBudget = (sim, i, tyreTime, planned) => {
  const [lo, hi] = physicsData.budget.tyre.share;
  const q = sim.tables.traceLap && planned > 0 && tyreTime ? clamp(tyreTime / planned, lo, hi) : 0;
  sim.tyreQ[i] = q;
  const rest = sim.budget[i] * (1 - q);
  sim.dev[i] = devOf(sim.tables, rest);
  // The car's share of the era's peak power: its straight-line speed against the reference trace, cubed (drag).
  const straight = sim.tables.traceLap ? sim.tables.traceLap / (rest * (1 - sim.dev[i] + sim.dev[i] * sim.straightSens)) : 1;
  sim.drive.powerShare[i] = straight >= 1 ? 1 : straight * straight * straight;
};

/**
 * RF-STF-02 (WP8, SIM-FISICA §3.3/§3.6): the driver's share of the lap. A good braker spends
 * less of the lap in the braking zones, a good corner driver less in the corners (drvBrake,
 * drvCorner), and every corner gets this lap's noise of the driver's accuracy, zero mean over
 * the corners' time; `drvNorm` rescales so the lap still lasts exactly its budget (SRS 4.2).
 */
const driverLap = (state, i) => {
  const sim = state._sim;
  const { tables } = sim;
  const K = tables.nCorners;
  const base = i * Math.max(1, K);
  if (K > 0) {
    const sigma = cornerNoiseSigmaOf(state.cars[i]);
    let mean = 0;
    let weight = 0;
    for (let k = 0; k < K; k += 1) {
      const e = sim.streams.corners.normal(0, sigma);
      sim.cornerNoise[base + k] = e;
      mean += e * tables.cornerTimeK[k];
      weight += tables.cornerTimeK[k];
    }
    mean = weight > 0 ? mean / weight : 0;
    for (let k = 0; k < K; k += 1) sim.cornerNoise[base + k] = Math.max(-0.5, sim.cornerNoise[base + k] - mean);
  }
  const dev = sim.dev[i];
  const q = sim.tyreQ[i];
  let plain = 0;
  let shaped = 0;
  for (let j = 0; j < tables.M; j += 1) {
    const b = shapeAt(tables, dev, q, j) * sim.sectorF[i * 3 + tables.sectorOf[j]];
    plain += b;
    shaped += b * driverShape(sim, i, j, base);
  }
  sim.drvNorm[i] = shaped > 0 ? plain / shaped : 1;
};

/** The driver's time-density factor in bin `j` before normalising (driverLap). */
const driverShape = (sim, i, j, base) => {
  const { tables } = sim;
  const c = tables.cls[j];
  const k = tables.cornerIx[j];
  return (c === 1 ? sim.drvBrake[i] : c === 2 ? sim.drvCorner[i] : 1) * (k >= 0 ? 1 + sim.cornerNoise[base + k] : 1);
};

/** Plan car `i`'s lap `lap`, starting at race time `t`. */
const beginLap = (state, i, lap, t) => {
  const sim = state._sim;
  const car = state.cars[i];
  const stream = sim.streams.laps;
  sim.lapStart[i] = t;
  sim.lapFlags[i] = state.safetyCar ? 1 : 0;
  if (car.isUser) {
    sim.paceStart[i] = tyreLifeUsed(car, sim.rules);
    sim.paceSet[i] = car.tyreSet || 0;
  }
  rivalCalls(state, car, lap);
  // RF-SIM-04 / RF-SIM-05: the ledgers at the line, before the lap model moves them.
  const batteryBefore = car.battery;
  const fuelBefore = car.fuel;
  const lapOut = sim.lapOut;
  lapOut.energyTime = 0;
  lapOut.tyreTime = 0;
  // SIM-6: the view's tyre heat back on the lap model's before this lap is planned (planLap moves it to the lap's end).
  heatAtLine(state, i);
  // SIM-C2: the pace of the lap that ends here, for a straight pass decided before the line (duel.js openDuel).
  if (sim.expPrev) {
    sim.expPrev[i] = car.expected ?? 0;
    sim.expLap[i] = lap;
  }
  let budget = planLap(state, car, lap, stream, { gridIndex: i, scrumShare: sim.balance.lapOne.scrumShare }, lapOut);
  const planned = budget;
  // INC-2 (§4.3): the parts at the line (a bent suspension breaking, a puncture driven on) and what only the step race
  // charges for them (bent suspension, sidepod: race-damage.json), on the step budget.
  if (car.parts) {
    partsAtLine(state, i, lap);
    budget += extraLossOf(car.parts);
  }
  const en = sim.en;
  en.lapFuel[i] = 0;
  en.lapDep[i] = 0;
  en.missed[i] = 0;
  en.lapHarv[i] = 0;
  // The fuel this lap burns by the quick mode's model (laps of fuel x kg a lap).
  en.ledgerKg[i] = Math.max(0, (fuelBefore - car.fuel) * sim.kgPerLap);
  // KERS: the 400 kJ come back at the line; ERS: the store holds what the ledger says.
  if (sim.ers && batteryBefore !== null && batteryBefore !== undefined) en.soc[i] = sim.ers.kers ? sim.ers.spec.storeMJ : (batteryBefore / 100) * sim.ers.spec.storeMJ;
  planEnergy(state, i, batteryBefore, lapOut.energyTime);
  const t1 = lap === 1 && launchLapOf(state) === 1 && state.turnOne ? state.turnOne : null;
  if (lap === 1) {
    // The quick mode staggers the start by START_SPACING a slot; here the slot is physical.
    // RF-SIM-09: the launch against the median (state.turnOne), as the quick mode adds it to lap 1.
    budget = (budget + i * START_SPACING + (t1?.launch[car.id] || 0)) / (1 - sim.tau[i]);
  }
  sim.t1Tau[i] = -1;
  // RF-SIM-09: the apex bounds the opening risk window if no exit is mapped.
  if (t1 && t1.outcomes[car.id]) sim.t1Tau[i] = apexTauOf(sim, t1.corner, sim.streams.incidents);
  // Lift and coast (powertrain.js coastPlan): on the lean mix the car coasts before the braking
  // zones instead of losing the mix's time evenly; the budget gives that time to the coasting.
  const drive = sim.drive;
  drive.debt[i] -= drive.allowance[i];
  drive.allowance[i] = 0;
  drive.coastZone[i] = 0;
  drive.coasting[i] = sim.coast && car.fuelMode === "lean" ? 1 : 0;
  if (drive.coasting[i]) budget -= sim.coast.loss;
  sim.budget[i] = Math.max(1, budget);
  // INC-2 (§4.3): a damaged front wing loses its time where the grip limits the car (understeer in the corners: the
  // trace's grip sensitivity, as the tyre's share), race-damage.json wing.cornerShare of car.damage.
  splitBudget(sim, i, lapOut.tyreTime + (car.parts ? (car.damage || 0) * RACE_DAMAGE.wing.cornerShare : 0), planned);
  wetLap(state, i, lap);
  driverLap(state, i);
  sim.mistakeTau[i] = -1;
  if (car.pendingMistake) {
    const corner = mistakeCorner(state, stream);
    sim.mistakeCorner[i] = corner ?? 0;
    sim.mistakeTau[i] = apexTauOf(sim, corner, stream);
  }
  sim.failTau[i] = -1;
  sim.dryKg[i] = -1;
  // A predicted retirement need not occur. Keep the independent failure check.
  const failure = rollFailure(state, car, lap, sim.streams.incidents);
  if (failure && failure.reason === "fuel") {
    // RF-SIM-04: it stops where the tank empties, by the fuel it really burns on the road (dryStep).
    sim.dryKg[i] = Math.max(0, fuelBefore) * sim.kgPerLap;
  } else if (failure) {
    const inc = sim.streams.incidents;
    let at;
    let corner = null;
    if (failure.at === "early") at = inc.range(0.02, 0.18);
    else if (failure.at === "mistake" && sim.mistakeTau[i] >= 0) {
      at = Math.min(0.999, sim.mistakeTau[i] + 1e-6);
      corner = sim.mistakeCorner[i];
    } else if (failure.at === "corner" || failure.at === "mistake") {
      corner = mistakeCorner(state, inc);
      at = apexTauOf(sim, corner, inc);
    } else at = inc.range(0.08, 0.95);
    sim.failTau[i] = at;
    sim.failReason[i] = failure.reason;
    sim.failCorner[i] = corner ?? 0;
    // INC-3: the planned distance is an upper bound. A car losing power also has a wall-clock limit in race time.
    if (sim.crash && failure.reason === "mechanical" && car.failure && car.failure.mode === "progressive" && car.failure.symptomSec > 0) {
      sim.crash.symptomTau[i] = Math.max(0.001, at - car.failure.symptomSec / sim.budget[i]);
    }
  }
  lapExtras(state, i, lap);
};

/**
 * SIM-7 (errores-visibles, danos-visibles): the quick mode's per-lap rolls, at the line on their own streams -
 * a track-limits offence (judged at its corner, checkpoints), floor damage (from the next lap, as the quick
 * mode) and a puncture on debris (paid at the debris' corner).
 */
const lapExtras = (state, i, lap) => {
  const sim = state._sim;
  const car = state.cars[i];
  const sc = state.safetyCar;
  car.lapDeleted = false;
  sim.limitsTau[i] = -1;
  const limits = rollTrackLimits(state, car, { rules: sim.rules, wetness: wetnessAt(state, lap), sc, stream: sim.streams.limits });
  if (limits !== undefined) {
    sim.limitsCorner[i] = limits ?? -1;
    sim.limitsTau[i] = apexTauOf(sim, limits ?? null, sim.streams.limits);
  }
  rollFloorDamage(state, car, { lap, kind: car.pendingMistake ? car.mistakeKind : null, rules: sim.rules, sc, stream: sim.streams.damage });
  sim.debrisTau[i] = -1;
  const debris = debrisPass(state, car, { raceLap: sim.leaderLap, stream: sim.streams.damage }) || wornPass(state, car, { rules: sim.rules, lap });
  if (debris) {
    sim.debrisWorn[i] = debris.worn ? 1 : 0;
    sim.debrisCorner[i] = debris.corner ?? -1;
    sim.debrisLimp[i] = debris.limp;
    sim.debrisTau[i] = apexTauOf(sim, debris.corner ?? null, sim.streams.damage);
  }
};

/**
 * RF-SIM-11 (step mode): the wet lap of car `i`. The quick mode's budget (lapBudget, from the
 * line's mean water) is shared out over the three sectors by the compound's grip ratio on each
 * sector's water, normalised so the lap still lasts exactly its budget (SRS 4.2):
 * f_k = r_k / Σ_j G_j r_j, with G_j the sector's weighted time share. Off the racing line the
 * track is wetter: the cost of the compound there against on the line (`offPen`), paid only by
 * a car away from the line (advance). The spray comes from the line's water (lap 2 on).
 */
const wetLap = (state, i, lap) => {
  const sim = state._sim;
  if (sim.field) return planFieldGrip(sim, i, state.cars[i].compound);
  const weather = state.weather;
  const base = i * 3;
  const k = Math.min(Math.max(0, lap), state.laps);
  const h = weather.water ? weather.water[k] ?? 0 : 0;
  if (!(h > 0) && !(weather.offLine && weather.offLine[k] > 0)) {
    sim.sectorF[base] = 1;
    sim.sectorF[base + 1] = 1;
    sim.sectorF[base + 2] = 1;
    sim.offPen[i] = 0;
    sim.sprayH[i] = 0;
    return;
  }
  const { sectorTime, sectorSens } = sim.tables;
  const compound = state.cars[i].compound;
  const dev = sim.dev[i];
  const q = sim.tyreQ[i];
  const { sectorTyre } = sim.tables;
  const sectors = weather.sectors[k];
  let norm = 0;
  for (let j = 0; j < 3; j += 1) norm += ((1 - q) * ((1 - dev) * sectorTime[j] + dev * sectorSens[j]) + q * sectorTyre[j]) * gripRatio(compound, sectors[j]);
  for (let j = 0; j < 3; j += 1) sim.sectorF[base + j] = gripRatio(compound, sectors[j]) / norm;
  const onLine = gripRatio(compound, h);
  sim.offPen[i] = Math.max(0, (gripRatio(compound, weather.offLine[k]) - onLine) / onLine);
  sim.sprayH[i] = lap > 1 ? h : 0;
};

/** Order of the running cars by distance covered (the timing tower's order). */
const runningCars = (state) => {
  const sim = state._sim;
  const out = [];
  for (let k = 0; k < sim.n; k += 1) {
    const car = state.cars[sim.order[k]];
    if (car.status === "running") out.push(car);
  }
  return out;
};

/** Car `i` crossed the line at race time `tc`, ending lap `lap`. */
const endLap = (state, i, lap, tc) => {
  const sim = state._sim;
  const car = state.cars[i];
  const lapTime = tc - sim.lapStart[i];
  car.time = tc;
  car.lastLap = lapTime;
  car.lapTime = lapTime;
  car.lastLapRaced = lap;
  const pit = sim.inPit[i] === 1 ? car.pit || null : null;
  if (sim.inPit[i] === 1) sim.inPit[i] = 2;
  // RF-CMD-01 / RF-SIM-13: the pace mode and fuel mix the lap was driven on, as in the quick mode.
  const entry = { lap, start: sim.lapStart[i], end: tc, pit, compound: car.compound, mode: car.mode, mix: car.fuelMode };
  // RF-SIM-04 / RF-SIM-05: the lap's fuel as measured and as the ledger burnt it (kg), and the store's lap (MJ).
  const en = sim.en;
  entry.fuel = { kg: Math.round(en.lapFuel[i] * 1000) / 1000, model: Math.round(en.ledgerKg[i] * 1000) / 1000 };
  if (sim.ers && car.battery !== null && car.battery !== undefined) {
    entry.ers = { deploy: Math.round(en.lapDep[i] * 1000) / 1000, harvest: Math.round(en.lapHarv[i] * 1000) / 1000, soc: Math.round(en.soc[i] * 1000) / 1000 };
  }
  // A lap spent in someone's air, held up or in a fight (not visible at the line).
  if (sim.lapFlags[i] & 24) entry.held = true;
  // A lap through a local yellow (RF-SIM-10).
  if (sim.lapFlags[i] & 32) entry.yellow = true;
  // SIM-7: a lap deleted for track limits (no best lap from it, as in the quick mode).
  if (sim.lapFlags[i] & 64) entry.deleted = true;
  car.history.push(entry);
  car.pit = null;
  if (!sim.inPit[i] && penaltyCrossing(state, car, lap)) {
    entry.retired = true;
    entry.share = 1;
    sim.active[i] = 0;
    if (sim.duelOther[i] >= 0) endDuel(sim, i);
    if (sim.crash) startRetired(state, i, { crash: false, turn: 0 });
    return false;
  }
  if (!(sim.lapFlags[i] & 71) && (car.bestLap === null || lapTime < car.bestLap)) car.bestLap = lapTime;

  // Timing at the line: who crossed this line just before, and the leader.
  const baseLap = state.race.baseLap;
  if (sim.firstCross[lap] < 0) {
    sim.firstCross[lap] = tc;
    sim.firstCrossCar[lap] = i;
    state.lap = lap;
    sim.leaderLap = lap + 1;
    const sc = state.safetyCar;
    if (sim.red) {
      // RF-SIM-10: under the red flag the field goes round to the grid (gridSoon).
    } else if (sc && sim.neutral && sim.neutral.ref === sc) {
      // SIM-5: the safety car's phases end it (safetyCar.js), the restart at this line in the "control" eras.
      neutralLine(state, pushEvent);
    } else if (sc && lap > sc.since) {
      sc.laps -= 1;
      if (sc.laps <= 0) {
        state.safetyCar = null;
        // DRS waits after a restart (RF-SIM-08), as in the quick mode.
        state.restartLap = lap;
        pushEvent(state, lap, { type: "sc-in", virtual: sc.virtual });
      }
    }
    if (lap > 1 && sim.firstCrossCar[lap - 1] !== i) pushEvent(state, lap, { type: "lead", carId: car.id });
    // RF-SIM-10: the stewards decide at the leader's line, and rain no car can race in stops the race.
    decideInvestigations(state, sim.rules, lap);
    if (!sim.red) rainRedFlagCheck(state, wetnessAt(state, lap), lap);
    if (lap < state.laps) beginLeaderLap(state, lap + 1);
    car.gapAhead = null;
  } else {
    const gap = tc - sim.lastCross[lap];
    car.gapAhead = gap < baseLap * 0.5 ? gap : null;
    const ahead = state.cars[sim.lastCrossCar[lap]];
    if (ahead) ahead.gapBehind = gap;
  }
  // RF-SIM-13 / SRS 4.2: the pit wall decides this car's next lap now (rivalCalls), before the car
  // behind reaches the line; the interval to it is its time gap on the road (measureGaps), as the
  // quick mode reads the gap at the end of the same lap - not last lap's crossing (one lap stale).
  const behind = sim.behind[i];
  car.gapBehind = behind >= 0 && sim.lapDiff[behind] === 0 && sim.active[behind] && sim.gapS[behind] < baseLap * 0.5 ? sim.gapS[behind] : null;
  sim.lastCross[lap] = tc;
  sim.lastCrossCar[lap] = i;
  car.gap = tc - sim.firstCross[lap];
  car.lapsDown = Math.max(0, state.lap - lap);

  if (car.bestLap !== null && (!state.fastestLap || car.bestLap < state.fastestLap.time)) {
    const changed = state.fastestLap && state.fastestLap.carId !== car.id;
    state.fastestLap = { carId: car.id, time: car.bestLap, lap };
    if (changed && lap > 3) pushEvent(state, lap, { type: "fastest", carId: car.id, time: car.bestLap });
  }
  if (car.isUser) radioFor(state, car, lap);
  // SIM-4 (RF-CMD-03): the gaps at this line, and the engineer if the player's car is catching or being caught.
  lineRadio(state, i);

  if (lap >= state.laps) {
    car.status = "finished";
    sim.active[i] = 0;
    // SIM-3 / F1M24-GAMEPLAY §1.7: the flag for this car (`pos` = its place on the road at the line), then its cooldown lap.
    sim.finishedCount += 1;
    pushEvent(state, lap, { type: "finished", carId: car.id, t: Math.round(tc * 1000) / 1000, pos: sim.finishedCount });
    sim.cool[i] = 1;
    sim.coolEnd[i] = lap + 1;
    sim.coolP[i] = sim.P[i];
    sim.coolLat[i] = sim.lat[i] + sim.partyLat[i];
    sim.coolV[i] = sim.v[i];
    sim.coolFrom[i] = sim.P[i];
    if (sim.side?.track) sim.partyAxis[i] = positionAt(sim.side.track, sim.P[i], sim.coolLat[i]).axisOffset;
    sim.coolRoutine[i] = sim.finishedCount <= 3 ? routineOf({ pos: sim.finishedCount, carId: car.id, sober: soberRace(state.race, state.year) }) : null;
    sim.cooling += 1;
    return false;
  }
  const booking = sim.inPit[i] && sim.lane.cars.prof[i]?.flow?.booking;
  if (booking) budgetBeforeService(state, car, booking, sim.rules, () => beginLap(state, i, lap + 1, tc));
  else beginLap(state, i, lap + 1, tc);
  return true;
};

/**
 * The leader's lap after which a new safety car's laps count down (SRS 4.2): the quick
 * mode neutralises exactly `laps` whole laps; here the SC comes out mid-lap and goes in at
 * the line, so the partial lap counts when the leader was in its first half - on average
 * the same neutralised time.
 */
const scSince = (state) => {
  const sim = state._sim;
  return frac(sim.P[sim.order[0]]) < 0.5 ? sim.leaderLap - 1 : sim.leaderLap;
};

/** Car `i` stops for good where it is. */
const retireCar = (state, i, reason, corner) => {
  const sim = state._sim;
  const car = state.cars[i];
  if (car.status !== "running") return;
  const lap = sim.laps[i] + 1;
  const share = clamp(frac(sim.tau[i]), 0.001, 0.999);
  retire(state, car, lap, reason, corner || null, sim.streams.incidents, share);
  car.history.push({ lap, start: sim.lapStart[i], end: sim.clock, retired: true, share });
  // INC-1 (§4.1, §5 "coche retirado"): already counted above; from now on the car moves for the view only - a crash slides
  // on to the barrier or to a stop (CRASHED), anything else pulls over off the road (PARKED). Not in the pit lane.
  if (sim.crash && sim.inPit[i] === 0) {
    const crash = (reason === "accident" || reason === "collision") && !(car.retireAtLine && lap >= car.retireAtLine);
    startRetired(state, i, { crash, turn: turnSignOf(sim, corner) });
    // RF-SIM-10: the marshals wave yellows at once; the rest is decided when the car has stopped (answerRest).
    const at = corner || sim.crash.post[Math.min(sim.crash.m - 1, (frac(sim.crash.P[i]) * sim.crash.m) | 0)];
    if (!state.safetyCar && at > 0) waveYellow(state, at, car.id, lap);
    sim.rests.push({ i, reason, corner: at > 0 ? at : null, lap, share, since: sim.clock, m: sim.crash.P[i] });
  }
  syncYellows(state);
  sim.active[i] = 0;
  sim.inPit[i] = 0;
  if (sim.duelOther[i] >= 0) endDuel(sim, i);
};

// RF-SIM-09. Resolve failures before building the traffic ring, even if a car
// is stationary and will never cross its next distance-based checkpoint.
const failureTraffic = (state) => {
  const sim = state._sim;
  const C = sim.crash;
  if (!C) return;
  for (let i = 0; i < sim.n; i++) {
    if (!sim.active[i]) continue;
    const car = state.cars[i];
    const lap = sim.laps[i] + 1;
    const failing = C.failPhase[i] === 1;
    if (failing && sim.clock - C.failSince[i] >= C.data.retired.limpMaxSec) {
      sim.failTau[i] = -1;
      retireCar(state, i, "mechanical", null);
      failurePhase(state, i, 2, (event) => pushEvent(state, lap, event));
      continue;
    }
    const broken = car.retireAtLine && lap >= car.retireAtLine;
    if (broken && !C.limpSince[i]) C.limpSince[i] = sim.clock;
    if (broken && sim.clock - C.limpSince[i] >= RACE_DAMAGE.suspension.limpMaxSec) {
      retireCar(state, i, car.suspensionFailure ? "mechanical" : "collision", car.retireCorner ?? null);
      continue;
    }
    if (sim.inPit[i] || C.off[i] || !(failing || broken || (car.puncture && sim.delay[i] > 0))) {
      C.pullSide[i] = 0;
      continue;
    }
    if (C.pullSide[i]) continue;
    if (sim.duelOther[i] >= 0) endDuel(sim, i);
    // Choose only once. If already alongside, move away from the neighbour.
    const mid = (roomAt(sim.side, sim.P[i], 1) + roomAt(sim.side, sim.P[i], -1)) / 2;
    let sign = sim.lat[i] >= mid ? 1 : -1;
    for (const j of [sim.behind[i], sim.ahead[i]]) {
      if (j < 0 || !sim.active[j] || sim.inPit[j]) continue;
      const gap = Math.abs(sim.P[i] - sim.P[j]);
      if (Math.abs(gap - Math.round(gap)) * sim.tables.length < sim.side.spec.carLength) {
        sign = sim.lat[i] >= sim.lat[j] ? 1 : -1;
        break;
      }
    }
    C.pullSide[i] = sign;
  }
};

/** Is car `i`, beside `a` and on the clear side, what keeps `a` boxed in behind the stricken car both have to pass? */
const zipBehind = (sim, i, a, gapM) => {
  const C = sim.crash;
  // The same behind a car stopped on the road (hazards.js).
  if (C?.avoid.of[a] >= 0 && C.avoid.of[a] === C.avoid.of[i]) {
    const H = C.avoid;
    return gapM < sim.balance.traffic.minGapMetres && Math.abs(sim.lat[a] - sim.lat[i]) >= sim.side.spec.carWidth &&
      hazardBlocks(H, a, sim.lat[a]) && !hazardBlocks(H, i, sim.lat[i]) && H.side[a] === H.side[i];
  }
  const side = C?.bypassSide[i];
  if (!side || C.bypassSide[a] !== side || gapM >= sim.balance.traffic.minGapMetres || (sim.lat[a] - sim.lat[i]) * side < sim.side.spec.carWidth) return false;
  let x = sim.ahead[a];
  while (x >= 0 && x !== a && x !== i && C.bypassSide[x] === side) x = sim.ahead[x];
  return x >= 0 && Boolean(C.pullSide[x]) && Math.abs(sim.lat[a] - sim.lat[x]) < sim.side.spec.separation - 1e-9;
};

// Reserve the same clear side for approaching traffic. Otherwise a second
// attacker can box in the first follower and pin the whole train to the edge.
const routeAroundFailures = (sim) => {
  const C = sim.crash;
  if (!C) return;
  C.bypassSide.fill(0);
  for (let k = 0; k < sim.ringSize; k++) {
    const i = sim.ring[k];
    if (!C.pullSide[i] || sim.pitCall[i]) continue;
    let distance = 0;
    for (let j = sim.behind[i]; j >= 0 && j !== i; j = sim.behind[j]) {
      distance += sim.gapM[j];
      if (distance > C.data.retired.bypassApproachM || C.pullSide[j] || sim.pitCall[j]) break;
      C.bypassSide[j] = C.pullSide[i];
    }
  }
};

// ------------------------------------------------------------------ a step

/** Insertion sort of `keys`-ordered indices (nearly sorted already: cheap). */
const sortRing = (sim) => {
  const ring = sim.ring;
  const P = sim.P;
  for (let a = 1; a < sim.ringSize; a += 1) {
    const value = ring[a];
    const key = frac(P[value]);
    let b = a - 1;
    while (b >= 0 && frac(P[ring[b]]) > key) {
      ring[b + 1] = ring[b];
      b -= 1;
    }
    ring[b + 1] = value;
  }
};

const raceKey = (state, i) => {
  const car = state.cars[i];
  if (car.status === "finished") return 1e6 - car.time * 1e-3;
  if (car.status === "running") return state._sim.P[i];
  return car.retireReason === "disqualified" ? -2e6 : -1e6 + (car.retiredLap ?? 0);
};

const sortOrder = (state) => {
  const sim = state._sim;
  const order = sim.order;
  for (let a = 1; a < sim.n; a += 1) {
    const value = order[a];
    const key = raceKey(state, value);
    let b = a - 1;
    while (b >= 0 && raceKey(state, order[b]) < key) {
      order[b + 1] = order[b];
      b -= 1;
    }
    order[b + 1] = value;
  }
  for (let k = 0; k < sim.n; k += 1) state.cars[order[k]].position = k + 1;
};

/** Rebuild the ring of cars on track (not retired, finished or in the pit lane). */
const buildRing = (sim) => {
  let size = 0;
  // Keep the previous ring order for the cars still in it, then add rejoining ones.
  const seen = sim.seen || (sim.seen = new Uint8Array(sim.n));
  seen.fill(0);
  // INC-1: a car in an episode (crash.js) is off the ring of cars on the road until it rejoins.
  const crashOff = sim.crash ? sim.crash.off : null;
  for (let k = 0; k < sim.ringSize; k += 1) {
    const i = sim.ring[k];
    if (sim.active[i] && sim.inPit[i] === 0 && !(crashOff && crashOff[i])) {
      sim.ring[size] = i;
      size += 1;
      seen[i] = 1;
    }
  }
  for (let i = 0; i < sim.n; i += 1) {
    if (!seen[i] && sim.active[i] && sim.inPit[i] === 0 && !(crashOff && crashOff[i])) {
      sim.ring[size] = i;
      size += 1;
    }
  }
  sim.ringSize = size;
  sortRing(sim);
};

/** Who is in front of whom on the road, at the start of the step. */
const measureGaps = (sim) => {
  const { ring, ringSize, P, tau, budget, tables } = sim;
  sim.ahead.fill(-1);
  sim.behind.fill(-1);
  let best = -1;
  let bestGap = -1;
  for (let k = 0; k < ringSize; k += 1) {
    const i = ring[k];
    if (ringSize < 2) {
      sim.gapM[i] = Infinity;
      sim.gapS[i] = Infinity;
      best = k;
      break;
    }
    const a = ring[(k + 1) % ringSize];
    sim.ahead[i] = a;
    sim.behind[a] = i;
    const gapD = frac(P[a] - P[i]);
    sim.gapM[i] = gapD * tables.length;
    // Seconds at this car's pace over that stretch: its time share times its local density (WP3).
    sim.gapS[i] = frac(tauAtD(tables, frac(P[a])) - frac(tau[i])) * budget[i] * shapeAtTau(tables, sim.dev[i], sim.tyreQ[i], tau[i]);
    sim.lapDiff[i] = Math.round(P[a] - P[i] - gapD);
    // SIM-8: in a session the lap counts mean nothing on the road - one lap for all, except that a car giving
    // way (on its out- or in-lap, setSessionYield) is let by as a lapped car is in a race (blue flags).
    if (sim.mode === SIM_MODE.SESSION) sim.lapDiff[i] = sim.sessionYield[a] && !sim.sessionYield[i] ? -1 : 0;
    if (sim.gapM[i] > bestGap) {
      bestGap = sim.gapM[i];
      best = k;
    }
  }
  return best;
};

/**
 * Blue flags (RF-SIM-01, RF-SIM-10; race-sim.json blueFlags): the flag is shown to a car when the one about to lap it
 * is within showSec and stays until it is past or falls beyond releaseSec. Within yieldSec the lapped car moves over
 * and lifts, and holds it until the other car is wholly past; it keeps its side until that car is clearMetres ahead.
 * In a session it is how a car on its out- or in-lap lets a flying one by (setSessionYield).
 */
const blueFlagStep = (state) => {
  const sim = state._sim;
  const B = sim.balance.blueFlags;
  const neutral = Boolean(state.safetyCar) || Boolean(sim.red);
  const onRoad = (i) => sim.active[i] === 1 && sim.inPit[i] === 0 && !(sim.crash && sim.crash.off[i]);
  for (let a = 0; a < sim.n; a += 1) {
    let by = sim.blueFor[a];
    sim.blueLift[a] = 0;
    if (neutral || !onRoad(a)) {
      sim.blueShown[a] = 0;
      sim.blueFor[a] = -1;
      sim.blueSide[a] = 0;
      continue;
    }
    const b = sim.behind[a];
    const gap = b >= 0 && b !== a && sim.ahead[b] === a && sim.lapDiff[b] < 0 && onRoad(b) ? sim.gapS[b] : Infinity;
    let past = false;
    if (by >= 0) {
      const along = (frac(sim.P[by] - sim.P[a] + 0.5) - 0.5) * sim.tables.length;
      past = along >= sim.side.spec.carLength;
      if (!onRoad(by) || along > B.clearMetres || (along <= 0 && (b !== by || gap > B.releaseSec))) by = -1;
    }
    // The next car of a train lapping it: let by at once, from the side it is already on.
    if ((by < 0 || past) && gap <= B.yieldSec) {
      by = b;
      past = false;
    }
    if (by < 0) sim.blueSide[a] = 0;
    sim.blueFor[a] = by;
    sim.blueLift[a] = by >= 0 && !past ? 1 : 0;
    sim.blueShown[a] = gap <= (sim.blueShown[a] ? B.releaseSec : B.showSec) ? 1 : 0;
  }
};

/**
 * RF-SIM-06: the change in speed (a fraction) for a car `gapSec` behind another, in a
 * corner (dirty air: the era's loss per lap, spent in the corners) or on a straight (the
 * tow: the era's gain per lap, spent on the straights). Zero outside the windows.
 */
export const airEffect = (sim, budget, gapSec, corner, dev = 0, q = 0, dLat = undefined) => {
  const { dirtyAir, slipstream } = sim.balance;
  // The share of this car's lap time spent in corners, with its budget spent by band (WP3) and the tyre's share
  // by tyreSens (TYR-1).
  const banded = (1 - dev) * sim.tables.cornerTime + dev * (sim.tables.cornerSens ?? sim.tables.cornerTime);
  const cornerShare = q === 0 ? banded : (1 - q) * banded + q * (sim.tables.cornerTyre ?? banded);
  const effect = corner
    ? gapSec < dirtyAir.windowSec ? -(sim.dirtyLoss * (1 - gapSec / dirtyAir.windowSec)) / budget / cornerShare : 0
    : gapSec < slipstream.windowSec ? (sim.slipGain * (1 - gapSec / slipstream.windowSec)) / budget / (1 - cornerShare) : 0;
  // OVT-1 (OVERTAKE-AI §5.4; RF-SIM-06, RF-SIM-08): by side - the tow and the dirty air fade out between wake.halfWidth and
  // wake.halfWidth + wake.fade of sideways offset to the car ahead, over the era's shareNorm so a follower still loses
  // rules.dirtyAir a lap (WP5). Without `dLat` (or the flag) the wake is the one before OVT-1.
  if (dLat === undefined || !sim.wakeSide || effect === 0) return effect;
  return (effect * wakeSideShare(sim.wakeSide, dLat)) / sim.wakeSide.norm;
};

/** OVT-1 (§5.4): the share of the wake a car `dLat` metres sideways of the car ahead is in (1 inside halfWidth, 0 past the fade). */
export const wakeSideShare = (side, dLat) => {
  const off = (dLat < 0 ? -dLat : dLat) - side.halfWidth;
  if (off <= 0) return 1;
  return off >= side.fade ? 0 : 1 - off / side.fade;
};

/** PF-4 ronda 3 (race-physics.json duel.tactics.claim.lookUntilApexSec): how long past its time a look waits for its apex. */
const LOOK_UNTIL_APEX = physicsData.duel.tactics.claim.lookUntilApexSec || 0;

/** PISTA-FLUIDA PF-4 (race-physics.json trace.pace): the pace filter's settings. */
const PACE = physicsData.trace.pace || { filterSec: 0, costOffThrottle: false };

/**
 * PISTA-FLUIDA PF-4 (a, b) (petición del usuario del 11/12/2026: saltitos en pantalla y minifrenadas a fondo al final de
 * las rectas; RF-SIM-01, RF-SIM-06, RNF-05, RNF-07): car `i`'s pace this step, `rate × mult` (the share of the lap a
 * second it would cover against the reference trace), through two first-order filters of trace.pace.filterSec / 2
 * each, so it changes smoothly - continuous, with a continuous rate of change - however its parts jump (the budget's
 * band at a corner's edge, the dirty air of each sample of a fast corner, a manoeuvre's cost, the tow ending). A filter
 * keeps the mean, so the lap still lasts its budget. `filtered` false (safety car, red flag) passes the pace through and
 * the filter follows it, so the field leaves a neutralisation from its pace there. Returns the multiplier to use.
 */
const pacedMult = (sim, i, rate, mult, filtered) => {
  const q = rate * mult;
  const tau = PACE.filterSec;
  if (!filtered || !(tau > 0) || !(rate > 0) || !Number.isFinite(sim.paceA[i])) {
    sim.paceA[i] = q;
    sim.paceB[i] = q;
    return mult;
  }
  const k = 1 - Math.exp(-(2 * sim.dt) / tau);
  sim.paceA[i] += (q - sim.paceA[i]) * k;
  sim.paceB[i] += (sim.paceA[i] - sim.paceB[i]) * k;
  return sim.paceB[i] / rate;
};

/** Advance car `i` one step. */
const advance = (state, i) => {
  const sim = state._sim;
  if (sim.inPit[i] !== 0 && sim.lane.cars.prof[i]) {
    // PF-4: back on the road the pace filter starts again from the car's own pace (pacedMult).
    sim.paceA[i] = NaN;
    advanceInLane(state, i);
    return;
  }
  const { balance, tables, dt } = sim;
  const car = state.cars[i];
  const sc = state.safetyCar;
  const baseLap = state.race.baseLap;
  // SIM-7 (mistake.recovery.path): out through the run-off while the error is paid, then back to the asphalt.
  if (sim.offSide[i] !== 0) {
    if (sim.incident[i]) sim.offM[i] = Math.min(RECOVERY.runoffMetres, sim.offM[i] + RECOVERY.outRate * dt);
    else {
      sim.offM[i] = Math.max(0, sim.offM[i] - RECOVERY.rejoinRate * dt);
      if (sim.offM[i] === 0) sim.offSide[i] = 0;
    }
  }
  const a = sim.ahead[i];
  const gapS = sim.gapS[i];
  const gapM = sim.gapM[i];
  const d0 = frac(sim.P[i]);
  if (sim.field) sim.sprayH[i] = contactDepth(sim, i);
  const dev = sim.dev[i];
  const cell = Math.min(tables.M - 1, (frac(sim.tau[i]) * tables.M) | 0);
  // RF-SIM-05: the lap's energy time is spent where the deployment differs (planEnergy), the rest as before.
  const en = sim.en;
  const base = shapeAt(tables, dev, sim.tyreQ[i], cell) * sim.sectorF[i * 3 + tables.sectorOf[cell]] * driverShape(sim, i, cell, i * Math.max(1, tables.nCorners)) * sim.drvNorm[i];
  let span = (sim.budget[i] - en.eTime[i]) * base;
  if (en.eRate[i] !== 0) {
    const r = sim.ers.plan.rank[cell];
    if (r >= en.kLo[i] && r < en.kHi[i]) span += en.eRate[i];
  }
  const floor = 0.5 * sim.budget[i] * base;
  let rate = 1 / (span > floor ? span : floor);
  let mult = 1;
  // INC-1 (§4.1): a car out of control moves by its own physics (crash.js) until it is back on the road.
  if (sim.crash && sim.crash.off[i]) {
    advanceCrash(state, i, rate);
    return;
  }
  const paceRate = rate;
  sim.liftBy[i] = 0;

  const N = sim.neutral && sim.neutral.ref === sc ? sim.neutral : null;
  // §5.4.1: no tow carried through a neutralisation; out of anyone's wake the excess fades with the car's own drag.
  if (sim.wakePhys) {
    if (sc || sim.inPit[i] !== 0) sim.wakePhys.dv[i] = 0;
    else if (!(a >= 0)) mult += towStep(sim.wakePhys, i, 0, dt, tables.vRef ? tables.vRef[cell] : 0, sim.fullBin[cell] === 1);
  }
  if (sc && sim.inPit[i] === 0 && N) {
    // SIM-5: the VSC delta, or the train behind the safety car on the ring (safetyCar.js).
    rate = N.virtual ? Math.min(rate, vscRate(sim, N, i, baseLap)) : scRateCap(state, i, rate);
    sim.lapFlags[i] |= 1;
  } else if (sc && sim.inPit[i] === 0) {
    const scRate = 1 / (baseLap * (sc.virtual ? balance.safetyCar.virtualLapFactor : balance.safetyCar.lapFactor));
    if (sc.virtual) rate = Math.min(rate, scRate);
    else if (a >= 0 && sim.lapDiff[i] >= 0 && gapM > balance.safetyCar.trainGapMetres && car.position > 1) rate = Math.min(rate, scRate * balance.safetyCar.catchUp);
    else rate = Math.min(rate, scRate);
    if (sc.red) rate = redRateCap(state, i, rate);
    sim.lapFlags[i] |= 1;
  } else if (a >= 0 && sim.inPit[i] === 0) {
    const inTurn = inCorner(tables, d0);
    // WP5: in a corner, the era's loss spread by speed band (fast corners lose most).
    // OVT-1 (§5.4): with the wake by side, the offset to the car ahead and the era's band shape of the dirty air.
    // OVERTAKE-AI §5.4.1: with the physical wake, the tow is the follower's force balance with less drag and the dirty
    // air the corner speed its lost downforce allows (wakePhysics.js), by the gap in metres and the side.
    if (sim.wakePhys) {
      const W = sim.wakePhys;
      const d = gapM - sim.side.spec.carLength;
      const side = wakeSideShare(sim.wakeSide, sim.lat[i] - sim.lat[a]);
      mult += towStep(W, i, dragCutOf(W.row, d, side), dt, tables.vRef ? tables.vRef[cell] : 0, sim.fullBin[cell] === 1);
      // PISTA-FLUIDA PF-4 (b): with trace.pace.dirtyOffThrottle the dirty air costs nothing where the trace is flat out (on
      // the power, not the grip). Off by default: it took the follower's loss calibrated in wake.physics (2025: 0,53 s a
      // lap) and raised the passes 40 % (Bahrain 2024); the loss there is now smoothed by the pace filter instead of a
      // step (LIFT_BY.DIRTY tags it, engine/sim/liftWatch.js).
      if (inTurn && !(PACE.dirtyOffThrottle && sim.fullBin[cell] === 1)) {
        const ratio = cornerRatioOf(W.kappa[cell], W.muq[cell], W.mug[cell], W.vRef ? W.vRef[cell] : 0, downforceCutOf(W.row, d, side));
        if (ratio < 1) sim.liftBy[i] |= LIFT_BY.DIRTY;
        mult *= ratio;
      }
    } else if (sim.wakeSide) mult += airEffect(sim, sim.budget[i], gapS, inTurn, sim.dev[i], sim.tyreQ[i], sim.lat[i] - sim.lat[a]) * (inTurn ? sim.dirtyW ? sim.dirtyW[Math.min(tables.M - 1, (frac(sim.tau[i]) * tables.M) | 0)] : dirtyAt(tables, sim.tau[i]) : 1);
    else mult += airEffect(sim, sim.budget[i], gapS, inTurn, sim.dev[i], sim.tyreQ[i]) * (inTurn ? dirtyAt(tables, sim.tau[i]) : 1);
    if (gapS < balance.traffic.followWindowSec) sim.lapFlags[i] |= 8;
    // RF-SIM-11: the spray of the car ahead, all round the lap (the quick mode adds it to the wake).
    const plume = sim.field ? contactDepth(sim, a) : sim.sprayH[i];
    if (plume > 0) mult -= sprayLossOf(plume, gapS, sim.field ? state.year : undefined) / sim.budget[i];
    // RF-SIM-08 (aero.js): the open flap's drag cut, growing down the straight until the flap shuts at the braking point.
    if (sim.drsOpen[i] > 0 && sim.aero && sim.aero.drs) mult += sim.aero.drs.gain[cell];
    // SIM-7 tacticas: in clean-air mode the driver lifts within the target gap, maxDropSecPerLap a lap (as the quick mode).
    // SIM-C4 (GS-11): with spray the gap and the lift grow (race.js cleanAirOf, the quick mode's rule).
    if (car.tactics && car.tactics.cleanAir && sim.lapDiff[i] === 0) {
      const air = cleanAirOf(sprayLevelOf(sim.sprayH[i], sim.rules.year ?? state.year));
      if (gapS < air.targetGapSec) {
        mult -= air.maxDropSecPerLap / sim.budget[i];
        sim.liftBy[i] |= LIFT_BY.CLEAN_AIR;
      }
    }
  }
  // SIM-2: a pass keeps its edge until it is made (settleDuels), not only through the corner.
  if (sim.duelUntil[i] > sim.clock || sim.duelRole[i] === ROLE.PASSING || sim.duelRole[i] === ROLE.YIELDING) {
    // WP4 (SIM-FISICA §3.3): on a straight the fight is tow and DRS, not extra top speed; the
    // move is made under braking and through the corner (race-sim.json duel.straight).
    const edge = sim.duelMult[i];
    const straight = balance.duel.straight;
    // SIM-C2 (GS-06): side by side in a fast corner the pass takes at least lateral.alongsideByBand.fast.minAlongsideSec.
    mult += inCorner(tables, d0) ? bandEdgeCap(sim, i, d0, edge) : edge > 0 ? Math.min(edge, straight.attackerBoost) : Math.max(edge, -straight.defenderLoss);
    if (edge < 0) sim.liftBy[i] |= LIFT_BY.DUEL;
    sim.lapFlags[i] |= 16;
  }
  // SIM-C2 (GS-06): side by side at the turn-in of a slow corner, the one losing it lifts until they are in file.
  if (sim.bandYield && sim.bandYield[i] >= 0) {
    mult *= sim.bandLift;
    // A yield at turn-in cannot wait for the full pace filter.
    if (sim.duelOther[i] !== sim.bandYield[i]) {
      const cap = rate * mult;
      sim.paceA[i] = Math.min(sim.paceA[i], cap);
      sim.paceB[i] = Math.min(sim.paceB[i], cap);
    }
    sim.liftBy[i] |= LIFT_BY.BAND;
    sim.lapFlags[i] |= 16;
  }
  if (sim.delay[i] > 0) {
    // WP8: a spin stops the car first (v = 0), then it pays the rest at its kind's pace; a
    // contact's delay (duel.js) is paid at the old pace.
    if (sim.spinLeft[i] > 0) {
      mult = 0;
      const paid = Math.min(dt, sim.spinLeft[i], sim.delay[i]);
      sim.spinLeft[i] -= paid;
      sim.delay[i] = Math.max(0, sim.delay[i] - paid);
    } else {
      const slow = sim.incident[i] ? sim.mistakeSlow[i] : balance.mistake.slowFactor;
      mult *= slow;
      sim.liftBy[i] |= LIFT_BY.DELAY;
      sim.delay[i] = Math.max(0, sim.delay[i] - dt * (1 - slow));
    }
    if (sim.delay[i] <= 0 && sim.incident[i]) {
      sim.recoverUntil[i] = sim.clock + physicsData.mistake.recoverySec;
      sim.incident[i] = null;
    }
    sim.lapFlags[i] |= 16;
  } else if (sim.blueLift[i]) {
    // Blue flags: off the line and lifting until the car lapping it is past (blueFlagStep).
    mult *= balance.blueFlags.slowFactor;
    sim.liftBy[i] |= LIFT_BY.BLUE;
    sim.lapFlags[i] |= 16;
  } else if (sim.squeezeDelay[i] > 0) {
    // SIM-8: squeezed on an exit - a lift (race-physics.json duel.geometry.squeeze.liftFactor), not an error's crawl.
    const slow = DUEL_GEOMETRY.squeeze.liftFactor;
    mult *= slow;
    sim.liftBy[i] |= LIFT_BY.SQUEEZE;
    sim.squeezeDelay[i] = Math.max(0, sim.squeezeDelay[i] - dt * (1 - slow));
    sim.lapFlags[i] |= 16;
  } else if (sim.ovt && sim.tac.tcDelay[i] > 0 && !(PACE.costOffThrottle && sim.fullBin[cell] === 1)) {
    // OVT-1 (OVERTAKE-AI §5.7): what a manoeuvre costs (a lock, a claim lost after braking, a corner side by side), paid
    // as a lift (duel.tactics.costs.liftFactor), never as a draw. PISTA-FLUIDA PF-4 (b): paid where the trace is off full
    // throttle (the braking zone and the corner the cost belongs to), never as a lift down the straight before it. Paid on
    // the exit too (a softer, longer throttle) it gave the car just passed a switchback and a re-pass in the same two laps
    // three times as often (orderWatch VIEW-09, Bahrain 2024): kept off it.
    const slow = physicsData.duel.tactics.costs.liftFactor;
    mult *= slow;
    sim.liftBy[i] |= LIFT_BY.COST;
    sim.tac.tcDelay[i] = Math.max(0, sim.tac.tcDelay[i] - dt * (1 - slow));
    sim.lapFlags[i] |= 16;
  }
  // RF-SIM-05: 2026's overtake mode, by distance - within the era's gap of the car ahead
  // on the same lap, more deployment (the era's overtake row against deploy), more drain.
  const ot = sim.overtake;
  if (ot) {
    const on = !sc && a >= 0 && sim.inPit[i] === 0 && (car.ersLap || car.ersMode) === "overtake" && sim.lapDiff[i] === 0 && gapS < ot.gap && (car.battery ?? 0) > ot.minCharge;
    // ERS-4: only on the power (sim.fullBin), scaled by the share of the lap there, so a lap in the mode gains
    // the era's time (race-eras.json ers2026 modes.overtake against deploy) and drains its charge (SRS 4.2).
    const deploying = on && sim.fullBin[cell] === 1;
    if (deploying) {
      mult += ot.gain / (sim.budget[i] * ot.fullShare);
      car.battery = Math.max(0, car.battery - (ot.drain * dt) / (sim.budget[i] * ot.fullShare));
    }
    // `overtakeActive` is the extra deployment itself (what the view, the sound and the store's kW read): off in the
    // corners and under braking. `overtakeArmed` is the mode live - within the gap, charged, on the lead lap - which
    // the duel's attack bonus, the pass's log and 2026's extra harvest allowance read (race.js energyPush).
    car.overtakeArmed = on;
    car.overtakeActive = deploying;
  }
  // INC-2 (§4.3): a broken suspension limps (race-damage.json suspension.limpShare) to the line, or for limpMaxSec and
  // then pulls over (failureTraffic): it retires in the same lap.
  if (car.parts) {
    const limping = Boolean(car.retireAtLine) && sim.laps[i] + 1 >= car.retireAtLine;
    sim.crash.limp[i] = limping || (car.puncture && sim.delay[i] > 0) || sim.crash.failPhase[i] === 1 ? 1 : 0;
    if (limping) mult *= RACE_DAMAGE.suspension.limpShare;
  }
  // INC-3 (§4.4): the symptom of a progressive failure - the power or grip left (car.failure.limp).
  if (sim.crash && sim.crash.failPhase[i] === 1 && car.failure) {
    mult *= car.failure.limp || sim.crash.data.retired.limpShare;
    sim.crash.limp[i] = 1;
  }
  // RF-SIM-10: a local yellow - everyone lifts through that corner.
  if (sim.yellows.length && !sc) {
    for (let k = 0; k < sim.yellows.length; k += 1) {
      if (inZone(d0, sim.yellows[k])) {
        mult *= balance.raceControl.yellow.slowFactor;
        sim.liftBy[i] |= LIFT_BY.YELLOW;
        sim.lapFlags[i] |= 32;
        break;
      }
    }
  }
  // RF-SIM-11: away from the racing line the track is wetter (race-weather.json offLine).
  if (sim.field && !sim.inPit[i]) {
    const local = gripRatio(car.compound, sim.sprayH[i], state.year);
    const correction = sim.fieldGrip[i] / local;
    // Do not accelerate through a safety-car speed cap.
    mult *= sc ? Math.min(1, correction) : correction;
  } else if (sim.offPen[i] > 0) {
    const off = WEATHER_BALANCE.offLine;
    const away = Math.abs(sim.lat[i]) - off.lineHalfWidthM;
    if (away > 0) mult /= 1 + sim.offPen[i] * Math.min(1, away / (off.fullAtM - off.lineHalfWidthM));
  }
  // RF-SIM-05 / SRS §6.2 (2026, aero.js): straight mode on the long straights, corner mode elsewhere, for every car
  // racing; budget-neutral, so the lap keeps the quick mode's length (SRS 4.2).
  if (sim.aero && sim.aero.active && !sc && !sim.red && sim.inPit[i] === 0) mult *= sim.aero.active.factor[cell];
  // PISTA-FLUIDA PF-4 (a, b) (race-physics.json trace.pace): the pace against the trace, filtered (pacedMult).
  const swap = state.teamSwaps?.[car.teamId];
  if (swap?.frontId === car.id && (swap.stage === "closing" || swap.stage === "passing")) {
    mult *= 1 - balance.teamOrders.yieldLift;
    sim.liftBy[i] |= LIFT_BY.DUEL;
  }
  mult = pacedMult(sim, i, rate, mult < 0 ? 0 : mult, !sc && !sim.red);
  mult = shapeDrive(state, i, cell, rate, Math.max(0, mult), sc);
  // SIM-C2 (GS-04): a pass won on a DRS straight is driven there at the closing speed of its phase (duel.js).
  if (!sc && (sim.spPhase[i] === SP.PULL_OUT || sim.spPhase[i] === SP.ALONGSIDE)) mult = straightMult(sim, i, sim.tau[i], rate, mult);
  // OVT-1 (OVERTAKE-AI §5.5): a claim on its way to the apex is driven to the overlap its execution achieves (duel.js).
  // OVERTAKE-AI §5.5 (05/12): a look - a held attempt with some overlap - is driven to its overlap too, until the apex.
  else if (!sc && sim.ovt && sim.tac.ckStage[i] === 1 && (sim.duelRole[i] === ROLE.PASSING || (sim.tac.ckLook[i] === 1 && sim.duelRole[i] === ROLE.LOST))) mult = claimMult(sim, i, sim.tau[i], rate, mult);
  const tau0 = sim.tau[i];
  let tau1 = tau0 + rate * mult * dt;
  const laps = sim.laps[i];
  // SIM-2: never backwards - the time-share table inverts distance to a hair, and a gated car sits
  // where the gate put it (lateral.js gateBoxes), not where its time share maps back.
  let P1 = laps + dAt(tables, tau1);
  if (P1 < sim.P0[i]) P1 = sim.P0[i];
  // HUD-PIT HP-4 capa 2 (RF-SIM-12): just out of the pit lane, the car accelerates from the lane's end speed on the
  // traction limit (pitLane.js rejoinAccel, the lane's own law) until its race pace is the slower; pitLane.js
  // rejoinTailLoss charges the quick mode the same time (SRS 4.2).
  if (sim.rejoinV[i] > 0) {
    const v0 = sim.rejoinV[i];
    const v1 = v0 + rejoinAccel(v0) * dt;
    const most = sim.P0[i] + (0.5 * (v0 + v1) * dt) / tables.length;
    if (P1 > most) {
      P1 = most;
      tau1 = Math.max(tau0, tauAtD(tables, P1 - laps));
      sim.rejoinV[i] = v1;
    } else sim.rejoinV[i] = 0;
  }
  const Pfree = P1;
  sim.heldBy[i] = HELD_BY.NONE;
  // A stricken car yields its place without a duel. The box gate below,
  // the next car's gap and all neutralisation limits remain in force.
  const bypass = a >= 0 && !sc && !sim.red && sim.crash && sim.crash.pullSide[a] &&
    !sim.crash.pullSide[i] && !sim.inPit[a] && !sim.pitCall[a] &&
    Math.abs(sim.lat[i] - sim.lat[a]) >= sim.side.spec.separation - 1e-9;

  // Two abreast behind a stricken car (RF-SIM-09; Suzuka 2024): the one on the clear side has the other, a nose ahead,
  // boxed in behind it and may not go by without a duel - neither ever got past. It drops back to minGapMetres; the other slots in
  // ahead of it and both go by in order.
  if (a >= 0 && zipBehind(sim, i, a, gapM)) {
    const most = sim.P0[i] + Math.max(0, sim.P[a] - sim.P0[a] - (sim.crash.data.retired.zipMps * dt) / tables.length);
    if (P1 > most) {
      P1 = most;
      tau1 = Math.max(tau0, tauAtD(tables, P1 - laps));
      sim.lapFlags[i] |= 8;
      sim.heldBy[i] = HELD_BY.MIN_GAP;
    }
  }

  // Nor through one stopped or spinning on the road (RF-SIM-09, hazards.js).
  if (sim.crash && sim.crash.avoid.of[i] >= 0 && sim.inPit[i] === 0) {
    const most = sim.P0[i] + hazardReach(sim, i) / tables.length;
    if (P1 > most) {
      P1 = most;
      tau1 = Math.max(tau0, tauAtD(tables, P1 - laps));
      sim.lapFlags[i] |= 8;
    }
  }

  // Nobody drives through the car in front (unless passing it or lapping it).
  if (a >= 0 && sim.inPit[i] === 0) {
    const exempt =
      bypass ||
      (sim.duelOther[i] === a && (sim.duelRole[i] === ROLE.PASSING || sim.duelRole[i] === ROLE.YIELDING || sim.duelRole[i] === ROLE.SIDE_BY_SIDE)) ||
      (sim.lapDiff[i] < 0 && !sc) ||
      (sim.lapDiff[i] > 0 && !sc && gapM < balance.traffic.minGapMetres) ||
      // SIM-5 (art. 55.13): a lapped car let through passes the cars on the lead lap.
      unlapExempt(sim, i);
    // OVERTAKE-AI §3.1 A1 (05/12): a car a whole width to the side of the car ahead is not behind it: it may come up
    // alongside, to level, but not by - getting ahead is a duel's (the attack point opens it with the overlap reached,
    // the geometry of OVT-1 decides). Before, a car out of the tow was held minGapMetres (1.5 lengths) behind even
    // beside the other one and could never get alongside.
    const pending = Boolean(sim.passPending && sim.passPending[i] && sim.passPending[i].b === a);
    const beside = !exempt && !pending && !sim.crash?.bypassSide[i] && Boolean(sim.ovt && sim.ovt.towPullOut) && Math.abs(sim.lat[i] - sim.lat[a]) >= sim.side.spec.carWidth;
    if (beside) {
      // Up to level, never exactly on it (LEVEL_EPS, a fraction of a millimetre): two cars tied on P have no order -
      // the one in front then measured the car beside it as "ahead" at frac(0) = 0 instead of a lap, held itself where
      // it was, and the pair froze at 0 km/h for the rest of the race (scenario dive-3, Bahrain 2024 T4, 08/12/2026).
      const ahead = frac(sim.P[a] - sim.P0[i]);
      const level = sim.P0[i] + ahead - LEVEL_EPS / tables.length;
      // A tie already there (ahead exactly 0) holds the car where it is, unless each of the two is the other's car
      // ahead (two cars alone on the ring): then neither would ever move again. Skipping every tie let a car through
      // the one level with it with no duel (orderWatch, 08/12/2026).
      if ((ahead > 0 || sim.ahead[a] !== i) && P1 > level) {
        P1 = Math.max(sim.P0[i], level);
        sim.heldBy[i] = HELD_BY.LEVEL;
        tau1 = tauAtD(tables, P1 - laps);
        if (tau1 < tau0) tau1 = tau0;
      }
    }
    // SIM-C3 (GS-05, orderWatch.js): passing the car ahead lets it through that car only - not, in the same step,
    // through the next one too (a second place gained with no duel of its own). The same for lapping it: a car let
    // through a lapped car (or a lapped car let by the one lapping it) is not let through a car on its own lap
    // running just past it (Bahrain 2024 gs5-25: Perez lapping Albon went through Piastri, side by side with Albon,
    // with no duel between them).
    const a2 = sim.ahead[a];
    // PISTA-FLUIDA PF-4 (gs5-18): by the road, not by the lap count - a car passing the car ahead went in the same step past
    // a lapped car running just ahead of that one (|ΔP| ≈ 1 lap), with no blue flag and no duel of its own.
    if (exempt && a2 >= 0 && a2 !== i && sim.duelOther[i] !== a2 && !unlapExempt(sim, i) && frac(sim.P[a2] - sim.P0[i]) < 0.5) {
      const limit2 = sim.P0[i] + frac(sim.P[a2] - sim.P0[i]) - balance.traffic.minGapMetres / tables.length;
      if (P1 > limit2) {
        P1 = Math.max(sim.P0[i], limit2);
        sim.heldBy[i] = HELD_BY.SECOND;
        tau1 = tauAtD(tables, P1 - laps);
        if (tau1 < tau0) tau1 = tau0;
        sim.lapFlags[i] |= 8;
      }
    }
    // PISTA-FLUIDA PF-4 (orderWatch.js, Bahrain 2024 gs5-21 / gs5-31): a car coming up beside the car ahead (A1, "up to
    // level, never by") is not let by the car ahead of that one either when the two run abreast (three wide, the outer
    // one in a duel with the middle one): it came up level with the middle car and went by the outer one, slowed off the
    // line, with no duel of its own. Up to level with it too.
    if (beside && a2 >= 0 && a2 !== i && sim.duelOther[i] !== a2 && frac(sim.P[a2] - sim.P0[i]) < 0.5) {
      const level2 = sim.P0[i] + frac(sim.P[a2] - sim.P0[i]) - LEVEL_EPS / tables.length;
      if (P1 > level2 && level2 > sim.P0[i]) {
        P1 = level2;
        sim.heldBy[i] = HELD_BY.SECOND;
        tau1 = Math.max(tau0, tauAtD(tables, P1 - laps));
        sim.lapFlags[i] |= 8;
      }
    }
    // SIM-C3 (GS-05, orderWatch.js): a car giving way (YIELDING) is let into the box of the car passing it - alongside,
    // nose to nose - but never back past it while it gives way: its answer is the switchback at the exit (SIM-8) or a
    // new attempt. Held by the car ahead of the pair, the passer was retaken on the road by the car it was passing and
    // then passed it again, three changes of place in one move (Bahrain 2024 gs5-10, Sainz on Bottas at T1).
    if (exempt && sim.duelOther[i] === a && sim.duelRole[i] === ROLE.YIELDING) {
      const limit = sim.P0[i] + frac(sim.P[a] - sim.P0[i]);
      if (P1 > limit) {
        P1 = Math.max(sim.P0[i], limit);
        sim.heldBy[i] = HELD_BY.YIELD;
        tau1 = tauAtD(tables, P1 - laps);
        if (tau1 < tau0) tau1 = tau0;
        sim.lapFlags[i] |= 8;
      }
    }
    if (!exempt && !beside) {
      const limit = sim.P0[i] + frac(sim.P[a] - sim.P0[i]) - balance.traffic.minGapMetres / tables.length;
      if (P1 > limit) {
        P1 = Math.max(sim.P0[i], limit);
        sim.heldBy[i] = HELD_BY.MIN_GAP;
        tau1 = tauAtD(tables, P1 - laps);
        if (tau1 < tau0) tau1 = tau0;
        sim.lapFlags[i] |= 8;
      }
    }
  }
  // GS-03 (RF-SIM-06, F1M24-CHINA §2.1): a car settled behind another - the same car ahead for
  // traffic.minFollowSec.settleSec, no duel between them - keeps a gap in time, as a timing interval is: it is
  // never further on than the car ahead was minFollowSec ago (its own past places, followHist), nor closer than
  // minGapMetres. So it brakes where the car ahead braked, not when, and in a train it "breathes" by itself:
  // close in the slow corners, a few lengths back on the straights. Already inside that gap it gains nothing on
  // the car ahead this step - nobody is stopped or pushed back, the gap opens on pace. A car still closing in on
  // a new car ahead, or with the DRS open (an attack: the tow and the flap take it to the braking zone, where
  // the duel is decided, RF-SIM-08), runs free; so does everybody behind the safety car or the VSC, under a red
  // flag and between cars on different laps.
  // OVERTAKE-AI §3.1 A1 (05/12): out of the tow (pulled out, or a whole width to the side) it is not settled behind
  // either - before, a faster car without DRS (laps 1-2, every season before 2011) settled into a time gap it could
  // never close.
  const besideAhead = Boolean(sim.ovt && sim.ovt.towPullOut) && a >= 0 && (sim.tac.towSide[i] !== 0 || Math.abs(sim.lat[i] - sim.lat[a]) >= sim.side.spec.carWidth);
  if (a >= 0 && sim.inPit[i] === 0 && (sim.followOf[i] !== a || sim.duelOther[i] === a || sim.duelOther[a] === i || sim.drsOpen[i] !== 0 || besideAhead)) {
    sim.followOf[i] = a;
    sim.followSince[i] = sim.clock;
  }
  if (
    a >= 0 && sim.inPit[i] === 0 && sim.minFollowSec > 0 && sim.clock - sim.followSince[i] >= sim.followSettleSec && !sc && !N && !sim.red &&
    sim.lapDiff[i] === 0 && !bypass && !unlapExempt(sim, i)
  ) {
    const ahead = sim.P0[i] + frac(sim.P[a] - sim.P0[i]);
    const limit = Math.min(ahead - balance.traffic.minGapMetres / tables.length, ahead - (sim.P[a] - placeAgo(sim, a, sim.minFollowSec)));
    if (P1 > limit) {
      const keep = sim.P0[i] + Math.max(0, sim.P[a] - sim.P0[a]);
      const held = Math.max(sim.P0[i], Math.max(limit, Math.min(P1, keep)));
      if (held < P1) {
        P1 = held;
        tau1 = Math.max(tau0, tauAtD(tables, P1 - laps));
        sim.lapFlags[i] |= 8;
        sim.heldBy[i] = HELD_BY.SETTLED;
      }
    }
  }
  // SIM-5: the leader stays behind the safety car (the cars between them are waved by, art. 55.9).
  if (N && !N.virtual && sim.inPit[i] === 0) {
    const held = scLimit(sim, i, P1);
    if (held < P1) {
      P1 = held;
      tau1 = Math.max(tau0, tauAtD(tables, P1 - laps));
      sim.lapFlags[i] |= 8;
    }
  }
  // WP11: forming the grid behind a red flag - nobody drives past its slot.
  if (sim.red && sim.red.slot && Number.isFinite(sim.red.slot[i]) && P1 > boxLimit(sim, i)) {
    P1 = Math.max(sim.P0[i], boxLimit(sim, i));
    tau1 = Math.max(tau0, tauAtD(tables, P1 - laps));
  }
  // SIM-2 (RF-SIM-07): no box runs into another - closer than a car's length only a car's width
  // apart sideways; otherwise the car lifts to stay nose to tail (lateral.js gateBoxes).
  if (sim.inPit[i] === 0 && a >= 0) {
    const gated = gateBoxes(sim, i, P1);
    if (gated < P1) {
      P1 = gated;
      sim.heldBy[i] = HELD_BY.GATE;
      tau1 = Math.max(tau0, tauAtD(tables, P1 - laps));
      sim.lapFlags[i] |= 8;
    }
  }
  // RF-SIM-12. Two cars side by side on the approach cannot occupy
  // the single entry at once. Stay on the road before the gate until
  // the previous car has cleared it. A short oval can reach the entry
  // before its first approach call, so retain that call if it waits.
  if (sim.lane.traffic && sim.mode !== SIM_MODE.SESSION && !sim.inPit[i] && !sim.red &&
    tau0 < tables.pitEntryTau && tau1 >= tables.pitEntryTau) {
    const gap = sim.lane.traffic.gap;
    let room = gap;
    for (let j = 0; j < sim.n; j += 1) {
      if (sim.active[j] && sim.inPit[j]) {
        // At most one car crosses the gate in a tick. Even if a fast
        // leader has already covered the full gap by its end, two
        // simultaneous interpolated turns would otherwise intersect.
        const newArrival = sim.lane.cars.enteredAt[j] > sim.clock - dt;
        room = Math.min(room, newArrival ? 0 : sim.lane.cars.s[j]);
      }
    }
    if (room < gap) {
      if (sim.pitCallOf[i]?.lap !== laps + 1) callPit(state, i, laps + 1);
      if (sim.pitCall[i] || car.pitRequest) {
        P1 = Math.max(sim.P0[i], laps + sim.lane.geo.entry + (room - gap) / tables.length);
        tau1 = Math.max(tau0, Math.min(tables.pitEntryTau - 1e-10, tauAtD(tables, P1 - laps)));
        sim.heldBy[i] = HELD_BY.GATE;
        sim.lapFlags[i] |= 8;
      }
    }
  }
  // INC-1 (§4.1, SRS 4.2): back on the road after an episode, the time lost is measured until the car is up to speed again.
  if (sim.crash && sim.crash.settle[i]) settleCrash(state, i, tau1 - tau0, paceRate, sim.rejoinV[i] === 0 || Boolean(sc) || Boolean(sim.red));
  sim.heldStep[i] = P1 < Pfree ? 1 : 0;
  sim.v[i] = ((P1 - sim.P0[i]) * tables.length) / dt;
  sim.P[i] = P1;
  sim.tau[i] = tau1;
  // SIM-5 (FIA art. 56.5): the VSC delta, minisector by minisector.
  if (N && N.virtual && sim.inPit[i] === 0) vscDeltaStep(sim, N, i, tau0, tau1, baseLap);
  checkpoints(state, i, tau0, Math.min(tau1, 1));
  if (sim.active[i] && tau1 >= 1) {
    const tc = sim.clock - dt + (dt * (1 - tau0)) / Math.max(1e-12, tau1 - tau0);
    sim.laps[i] = laps + 1;
    sim.tau[i] = tau1 - 1;
    // SIM-8: a session's line is its own (setStepMode onLine: timing, the next lap's budget, back to the garage).
    const going = sim.mode === SIM_MODE.SESSION && sim.onLine ? sim.onLine(state, i, laps + 1, tc) !== false : endLap(state, i, laps + 1, tc);
    if (going) checkpoints(state, i, 0, sim.tau[i]);
  }
};

/**
 * INC-1 (INCIDENTS §4.1; RF-SIM-01, RF-SIM-09): one step of car `i` out of control - its episode's motion (crash.js
 * crashStep: slide, stop, the way back, the gap at the edge), never backwards along the road; the time lost against its
 * own pace there (`rate`, the time share a second it would cover) is measured for the settlement (SRS 4.2). The line
 * and the checkpoints of the lap run as for any car; back on the road it rejoins the ring next step.
 */
const advanceCrash = (state, i, rate) => {
  const sim = state._sim;
  const C = sim.crash;
  const { tables, dt } = sim;
  const tau0 = sim.tau[i];
  const laps = sim.laps[i];
  const back = crashStep(state, i, pushEvent);
  if (C.P[i] < sim.P0[i]) C.P[i] = sim.P0[i];
  const P1 = C.P[i];
  const dRel = P1 - laps;
  let tau1 = dRel >= 1 ? 1 + tauAtD(tables, dRel - 1) : tauAtD(tables, dRel);
  if (tau1 < tau0) tau1 = tau0;
  sim.lat[i] = C.y[i] - crashLineAt(C, P1);
  sim.v[i] = Math.hypot(C.vs[i], C.vy[i]);
  sim.P[i] = P1;
  sim.tau[i] = tau1;
  sim.heldStep[i] = 0;
  sim.lapFlags[i] |= 18;
  lossStep(C, i, dt, tau1 - tau0, rate, false);
  if (back) {
    rejoinCar(state, i);
    // The racing line has moved under it since it left: carried from there, it jumped up to 5 m sideways.
    forgetLane(sim.side, i);
    // Rejoin before this step’s separation pass. buildRing left the car out while off track.
    sim.ring[sim.ringSize++] = i;
  }
  checkpoints(state, i, tau0, Math.min(tau1, 1));
  if (sim.active[i] && tau1 >= 1) {
    const tc = sim.clock - dt + (dt * (1 - tau0)) / Math.max(1e-12, tau1 - tau0);
    sim.laps[i] = laps + 1;
    sim.tau[i] = tau1 - 1;
    if (endLap(state, i, laps + 1, tc)) checkpoints(state, i, 0, sim.tau[i]);
  }
};

/**
 * INC-1 (SRS 4.2): the settlement of an episode once car `i` is back up to speed (`done`) - what the motion cost less
 * than the quick mode's seconds is paid as an error's delay (mistake.kinds slowFactor), what it cost more is given
 * back over the lap as the launch is (powertrain debt, crash.loss.giveBackShare). Measured until then (lossStep).
 */
const settleCrash = (state, i, dTau, rate, done) => {
  const sim = state._sim;
  const residual = lossStep(sim.crash, i, sim.dt, dTau, rate, done, sim.clock);
  if (residual === null) return;
  if (residual > 0) {
    sim.delay[i] += residual;
    if (!sim.incident[i]) sim.recoverUntil[i] = Math.max(sim.recoverUntil[i], sim.clock + physicsData.mistake.recoverySec);
    return;
  }
  sim.drive.debt[i] -= residual * sim.crash.data.loss.giveBackShare;
  if (sim.incident[i]) {
    sim.recoverUntil[i] = sim.clock + physicsData.mistake.recoverySec;
    sim.incident[i] = null;
  } else sim.recoverUntil[i] = Math.max(sim.recoverUntil[i], sim.clock + physicsData.mistake.recoverySec);
};

/**
 * RF-SIM-01 / SRS 4.2 (powertrain.js): the two shapes of the trace the power unit makes, as a cap
 * on this step's speed, with the time they cost given back within the lap.
 *
 *   launch   from the grid the car is held to its own traction-limited launch speed until it
 *            reaches the trace (lap 1's budget already holds the quick mode's standing start);
 *   coast    on the lean mix, in a lift zone of the circuit's coast plan, it coasts on drag,
 *            engine braking and harvesting until the braking curve takes over; the zone's
 *            reference loss is the time the lap's budget gave up for it.
 *
 * `debt` is the time behind the budget the caps made (scaled by the step's multiplier, so the
 * traffic's own losses stay as they were), `allowance` the coasting the budget already paid for;
 * out of a cap the difference is repaid by at most launch.repayMaxShare of speed over the rest
 * of the lap. Under a safety car or a red flag everything is dropped (the train sets the pace).
 */
const shapeDrive = (state, i, cell, rate, mult, sc) => {
  const sim = state._sim;
  const drive = sim.drive;
  drive.lifted[i] = 0;
  if (sc || sim.inPit[i] !== 0 || sim.red) {
    drive.launching[i] = 0;
    drive.coastZone[i] = 0;
    drive.debt[i] = 0;
    drive.allowance[i] = 0;
    return mult;
  }
  const { tables, dt, pt } = sim;
  const vFree = (tables.dOfTau[cell + 1] - tables.dOfTau[cell]) * tables.M * tables.length * rate * mult;
  let capped = false;
  let out = mult;
  if (drive.launching[i]) {
    const vl = drive.vLaunch[i] + launchAccel(pt, drive.vLaunch[i]) * dt;
    drive.vLaunch[i] = vl;
    if (vFree > vl && vFree > 0) {
      const c = vl / vFree;
      drive.debt[i] += dt * mult * (1 - c);
      out = mult * c;
      capped = true;
    } else drive.launching[i] = 0;
  }
  const zone = drive.coasting[i] && sim.coast ? sim.coast.zoneOf[cell] : 0;
  if (zone > 0 && !capped) {
    if (drive.coastZone[i] !== zone) {
      drive.coastZone[i] = zone;
      // The lift is made at the car's own trace speed (coastPlan: "lift at the trace's speed there"). A car that
      // reaches the zone held below it - nose to tail behind a slower car, cut by the box gate - does not coast down
      // from the speed it was held to: coasting from 30 m/s on a lift zone planned from 85 took it to the 1 m/s floor
      // and kept it there for the rest of the zone (SIM-C3 GS-05, Bahrain 2024 gs5-25: a train crawled at 1 m/s for
      // 40 s in green, and the order changed through it with no duel). The car behind it stays held by the traffic.
      const from = sim.v[i] > 0 ? sim.v[i] : vFree;
      drive.vCoast[i] = sim.heldStep[i] && vFree > from ? vFree : from;
      drive.allowance[i] += sim.coast.zones[zone - 1].loss;
    }
    const vc = drive.vCoast[i] - coastDecel(pt, drive.vCoast[i], drive.rpm[i]) * dt;
    drive.vCoast[i] = vc > 1 ? vc : 1;
    if (vFree > drive.vCoast[i]) {
      const c = drive.vCoast[i] / vFree;
      drive.debt[i] += dt * mult * (1 - c);
      out = mult * c;
      capped = true;
      drive.lifted[i] = 1;
    }
  } else if (zone === 0) drive.coastZone[i] = 0;
  const owed = drive.debt[i] - drive.allowance[i];
  if (!capped && (owed > 1e-4 || owed < -1e-4)) {
    const rest = sim.budget[i] * Math.max(0.05, 1 - sim.tau[i]);
    const most = POWERTRAIN.launch.repayMaxShare;
    const g = clamp(owed / rest, -most, most);
    drive.debt[i] -= dt * mult * g;
    out = mult * (1 + g);
  }
  return out;
};

/** Where on its lap a car with a broken suspension stops (the quick mode's share of that lap). */
const RETIRE_AT_LINE_TAU = 0.97;

/**
 * RF-SIM-09: car `i` reaches the first corner's touch of state.turnOne (the quick mode's
 * outcome, on the road): retirement there, or its delay, damage or puncture. True if it is out.
 */
const firstCorner = (state, i, other, lap) => {
  const sim = state._sim;
  const plan = state.turnOne;
  const car = state.cars[i];
  const outcome = plan.outcomes[car.id];
  const otherId = state.cars[other].id;
  if (outcome.kind === "retire") {
    pushEvent(state, lap, { type: "contact", carId: car.id, otherId, corner: plan.corner, outcome: "retire", turnOne: true });
    if (sim.crash) touchOf(state, i, other, outcome, 0, plan.corner);
    retireCar(state, i, "collision", plan.corner);
    return true;
  }
  const lost = applyContact(state, car, outcome, { otherId, corner: plan.corner, stream: sim.streams.incidents, lap, raceLap: sim.leaderLap, turnOne: true });
  // INC-1 (§4.2): a first-corner touch of only time may spin the car (crash.js); the spin pays those seconds.
  sim.delay[i] += sim.crash ? touchOf(state, i, other, outcome, lost, plan.corner) : lost;
  sim.afterIncident();
  return false;
};

/** Resolve both outcomes from one snapshot. Do not assign everyone in
 * a multi-car plan to the first driver, or charge absent partners later. */
export const openingContacts = (state) => {
  const sim = state._sim;
  if (!sim.openingGroups?.length) return;
  if (state.safetyCar || sim.red) {
    sim.openingGroups.length = 0;
    sim.t1Tau.fill(-1);
    return;
  }
  let pending = false;
  for (const group of sim.openingGroups) {
    for (const i of group) {
      if (sim.t1Tau[i] < 0) continue;
      const end = Math.max(sim.t1Tau[i], sim.openingTo ?? 0);
      if (!sim.active[i] || sim.laps[i] !== 0 || sim.tau0[i] > end) sim.t1Tau[i] = -1;
      else pending = true;
    }
    const hits = [];
    for (const i of group) {
      if (sim.t1Tau[i] < 0 || sim.tau[i] < sim.openingFrom) continue;
      const other = group.find((j) => j !== i && sim.t1Tau[j] >= 0 && sim.tau[j] >= sim.openingFrom && contactConfirmed(sim, i, j));
      if (other !== undefined) hits.push({ i, other });
    }
    // Both cars can be in the damage plan. Freeze both velocities before
    // retiring either and report each confirmed pair only once.
    const cases = new Map();
    for (const { i, other } of hits) {
      const key = Math.min(i, other) * sim.n + Math.max(i, other);
      if (cases.has(key)) continue;
      const outcome = state.turnOne.outcomes[state.cars[i].id];
      cases.set(key, { i, other, evidence: contactEvidence(state, i, other, state.turnOne.corner, null, outcome, true, group.length > 2) });
    }
    for (const { i, other } of hits) {
      sim.t1Tau[i] = -1;
      const from = state.events.length;
      firstCorner(state, i, other, 1);
      confirmContact(state, i, other, from);
    }
    for (const { i, other, evidence } of cases.values()) {
      collisionInvestigation(state, state.cars[i], state.cars[other].id, 1, evidence);
    }
  }
  if (!pending) sim.openingGroups.length = 0;
};

/**
 * May car `i` go for the car ahead now? WP8: not while paying an error or getting back on the line (SIM-7: or
 * still off the road); SIM-7 tacticas: not within the target gap in clean-air mode (race-sim.json tactics.cleanAir).
 */
const mayAttack = (state, i) => {
  const sim = state._sim;
  const car = state.cars[i];
  const recovering = sim.incident[i] !== null || sim.recoverUntil[i] > sim.clock || sim.offM[i] > 0;
  const mate = sim.ahead[i];
  if (car.isUser && mate >= 0 && sim.lapDiff[i] === 0 && car.teamId === state.cars[mate].teamId &&
      teamFightBlocked(state, car.teamId)) return false;
  const holding = car.tactics && car.tactics.cleanAir && sim.gapS[i] < cleanAirOf(sprayLevelOf(sim.sprayH[i], sim.rules.year ?? state.year)).targetGapSec;
  // HUD-PIT HP-4 capa 2: a car called in is on its way to the pit side of the road, not attacking.
  const boxing = sim.pitCall[i] === 1;
  return !recovering && !holding && !boxing;
};

/** Everything that happens between time shares `from` and `to` of car `i`'s lap. */
const checkpoints = (state, i, from, to) => {
  const sim = state._sim;
  const { tables } = sim;
  const car = state.cars[i];
  const lap = sim.laps[i] + 1;
  if (to <= from) return;
  // SIM-8 trafico-sesion: a session's car has no first-corner plan, no pit wall and no duels.
  const session = sim.mode === SIM_MODE.SESSION;

  // RF-SIM-09: the line can come before the independent time limit in failureTraffic.
  if (car.retireAtLine && lap >= car.retireAtLine && to >= RETIRE_AT_LINE_TAU) {
    retireCar(state, i, car.suspensionFailure ? "mechanical" : "collision", car.retireCorner ?? null);
    return;
  }
  if (sim.crash && sim.crash.symptomTau[i] >= 0 && sim.crash.symptomTau[i] <= to) {
    sim.crash.symptomTau[i] = -1;
    failurePhase(state, i, 1, (event) => pushEvent(state, lap, event));
  }
  if (sim.failTau[i] >= 0 && (sim.failTau[i] > from && sim.failTau[i] <= to)) {
    const corner = sim.failCorner[i] || null;
    const reason = sim.failReason[i];
    sim.failTau[i] = -1;
    retireCar(state, i, reason, corner);
    // INC-3 (§4.4): the stop of a failure - the view's smoke at full, then fading where the car parks.
    if (sim.crash && reason === "mechanical") failurePhase(state, i, 2, (event) => pushEvent(state, lap, event));
    return;
  }
  if (sim.mistakeTau[i] >= 0 && (sim.mistakeTau[i] > from && sim.mistakeTau[i] <= to)) {
    sim.mistakeTau[i] = -1;
    // INC-1 (§4.1): with the crash physics a spin or a wide is driven (crash.js) and its loss is the motion's; the quick
    // mode's seconds are its target (SRS 4.2). A lock-up stays a delay paid at its pace. An error during an episode adds
    // its seconds to the episode's.
    const driven = Boolean(sim.crash) && (car.mistakeKind === "spin" || car.mistakeKind === "wide");
    const merged = driven && sim.crash.off[i] === 1;
    if (merged) {
      sim.crash.target[i] += car.pendingMistake;
      pushEvent(state, lap, { type: "mistake", carId: car.id, kind: car.mistakeKind, corner: sim.mistakeCorner[i] || null, loss: Math.round(car.pendingMistake * 10) / 10 });
    } else {
      if (!driven) sim.delay[i] += car.pendingMistake;
      // WP8: the kind decides how the time goes (race-physics.json mistake.kinds).
      const how = physicsData.mistake.kinds[car.mistakeKind] || physicsData.mistake.kinds.lockup;
      sim.incident[i] = car.mistakeKind || "lockup";
      sim.mistakeSlow[i] = how.slowFactor;
      sim.spinLeft[i] = car.pendingMistake * how.stopShare;
      const turn = sim.tables.attacks.find((attack) => attack.corner === sim.mistakeCorner[i]);
      // Wide on the exit: to the outside of the corner (sign + = right-hander, outside = left).
      sim.wideSign[i] = how.wide ? -(turn?.sign ?? 1) : 0;
      // SIM-7 errores-visibles (F1M24-GAMEPLAY §1.7 lon[i], §2.10): the lock-up at the start of the error, and the
      // trip through the run-off on the outside for the kinds that leave the road (race-physics.json mistake.recovery).
      sim.lonUntil[i] = sim.clock + (how.lockupSec || 0);
      const recovery = physicsData.mistake.recovery;
      sim.offSide[i] = recovery && recovery.path && recovery.kinds.includes(sim.incident[i]) ? sim.wideSign[i] || -(turn?.sign ?? 1) : 0;
      if (sim.duelOther[i] >= 0) endDuel(sim, i);
      if (driven) {
        // The trip off the road is the physics' own (crash.js), not the old WIDE target and run-off offset.
        sim.spinLeft[i] = 0;
        sim.wideSign[i] = 0;
        sim.offSide[i] = 0;
        const sign = turn ? turn.sign || 0 : turnSignOf(sim, sim.mistakeCorner[i] || null);
        if (car.mistakeKind === "spin") startSpin(state, i, { target: car.pendingMistake, turn: sign });
        else startWide(state, i, { target: car.pendingMistake, turn: sign });
      }
      sim.lapFlags[i] |= 2;
      const corner = sim.mistakeCorner[i] || null;
      pushEvent(state, lap, { type: "mistake", carId: car.id, kind: car.mistakeKind, corner, loss: Math.round(car.pendingMistake * 10) / 10 });
      // A car stopped or off the road at a corner: yellow flags there, as in the quick mode (RF-SIM-10).
      if (!state.safetyCar && raceBalance.raceControl.yellow.mistakeKinds.includes(car.mistakeKind)) {
        waveYellow(state, corner, car.id, lap);
        syncYellows(state);
      }
    }
  }
  // SIM-7: the track-limits offence rolled at the line, judged at its corner (the lap deleted, the era's ladder).
  if (sim.limitsTau[i] >= 0 && (sim.limitsTau[i] > from && sim.limitsTau[i] <= to)) {
    sim.limitsTau[i] = -1;
    if (sim.inPit[i] === 0) {
      judgeTrackLimits(state, car, sim.limitsCorner[i] >= 0 ? sim.limitsCorner[i] : null, { lap, raceLap: sim.leaderLap, rules: sim.rules });
      if (car.lapDeleted) sim.lapFlags[i] |= 64;
    }
  }
  // SIM-7: a puncture on debris at the debris' corner - the car limps on (its delay) and stops at the next entry.
  if (sim.debrisTau[i] >= 0 && (sim.debrisTau[i] > from && sim.debrisTau[i] <= to)) {
    sim.debrisTau[i] = -1;
    if (sim.inPit[i] === 0 && !car.puncture) {
      sim.delay[i] += applyDebrisPuncture(state, car, { corner: sim.debrisCorner[i] >= 0 ? sim.debrisCorner[i] : null, limp: sim.debrisLimp[i], worn: sim.debrisWorn[i] === 1 }, lap);
      // INC-2: the puncture on its wheel (drawn on the crash stream: debris has no geometry).
      if (car.parts) syncParts(state, i, "debris");
    }
  }
  // HUD-PIT HP-4 capa 2: the call is made `approachMetres` before the lane leaves the track, so a car that pits is on
  // the pit side of the road (lateral.js, lane PIT) when it gets there.
  const approach = sim.lane.approach;
  // INC-1: a car out of control does not take the pit lane until it is back on the road.
  const loose = Boolean(sim.crash) && sim.crash.off[i] === 1;
  if (!session && !loose && approach && sim.inPit[i] === 0 && (approach.tau > from && approach.tau <= to)) callPit(state, i, lap);
  if (!session && !loose && sim.inPit[i] === 0 && (tables.pitEntryTau > from && tables.pitEntryTau <= to)) enterPit(state, i, lap);
  if (sim.inPit[i] === 2 && (tables.pitExitTau > from && tables.pitExitTau <= to)) {
    sim.inPit[i] = 0;
    rejoin(sim, i);
    // INC-2 (§4.3, RF-SIM-12): what the stop repaired - a new nose (stage wing: car.damage back to 0), new tyres.
    if (car.parts) syncParts(state, i, "pit");
  }
  if (sim.inPit[i] !== 0) return;

  // DRS: detection at the start of each zone, closed at its end.
  for (let z = 0; z < tables.drsZones.length; z += 1) {
    const zone = tables.drsZones[z];
    if (zone.tauFrom > from && zone.tauFrom <= to) sim.drsOpen[i] = sim.ahead[i] >= 0 && drsAllowed(state, lap, sim.gapS[i]) ? z + 1 : 0;
    if ((zone.tauTo > from && zone.tauTo <= to) && sim.drsOpen[i] === z + 1) sim.drsOpen[i] = 0;
  }
  if (session) return;
  // Attack points before the braking zones.
  if (!state.safetyCar) {
    // SIM-C2 (GS-04, RF-SIM-08): on a DRS straight, with the flap open for it, the attempt at its braking zone is made
    // here - by the gap the car will have at the attack point (duel.js straightGapOf) - and driven on the straight.
    for (let z = 0; z < tables.attacks.length; z += 1) {
      const at = sim.spTau[z];
      if (!(at >= 0 && at > from && at <= to) || sim.drsOpen[i] - 1 !== tables.attacks[z].drs || tables.attacks[z].drs < 0) continue;
      const a = sim.ahead[i];
      if (a >= 0 && sim.lapDiff[i] === 0 && mayAttack(state, i)) {
        const b0 = sim.behind[i];
        const b = b0 >= 0 && mayAttack(state, b0) ? b0 : -1;
        const behindGap = b >= 0 && sim.lapDiff[b] === 0 ? sim.gapS[b] : Infinity;
        if (openDuel(state, i, z, a, straightGapOf(sim, i, z), b, behindGap, { straight: true })) {
          sim.spZone[i] = z + 1;
          // The lap count the car will have at the attack point (the straight may cross the line).
          sim.spLapAt[i] = sim.laps[i] + Math.floor(sim.tau[i]) + (tables.attacks[z].tau > frac(sim.tau[i]) ? 0 : 1);
        }
      }
    }
    for (let z = 0; z < tables.attacks.length; z += 1) {
      if (!(tables.attacks[z].tau > from && tables.attacks[z].tau <= to)) continue;
      // SIM-C2: the attempt of this braking zone was made on the straight; what it left for the corner is settled now.
      if (straightAtAttack(state, i, z)) continue;
      const a = sim.ahead[i];
      if (a >= 0 && sim.lapDiff[i] === 0 && mayAttack(state, i)) {
        // SIM-8: the car behind joins the claim as a third only if it may attack too (no error, no clean-air hold).
        const b0 = sim.behind[i];
        const b = b0 >= 0 && mayAttack(state, b0) ? b0 : -1;
        const behindGap = b >= 0 && sim.lapDiff[b] === 0 ? sim.gapS[b] : Infinity;
        openDuel(state, i, z, a, sim.gapS[i], b, behindGap);
      }
    }
  }
  // The exit of a corner lost: the switchback.
  if (sim.switchTarget[i] >= 0 && (sim.switchTau[i] > from && sim.switchTau[i] <= to)) {
    const target = sim.switchTarget[i];
    const gap = sim.active[target] && sim.inPit[target] === 0 ? (frac(sim.P[target] - sim.P[i]) * tables.length) : Infinity;
    trySwitchback(state, i, target, gap);
  }
  // SIM-8: the exit of a claimed corner whose incident roll left a touch on the outside or a squeeze there.
  if (sim.claimTau[i] > from && sim.claimTau[i] <= to && sim.claimTau[i] >= 0) {
    if (contactClaim(sim, i)) sim.claimDue[i] = 1;
    else resolveClaim(state, i);
  }
};

/**
 * HUD-PIT HP-4 capa 2 (RF-SIM-12, RF-SIM-13, RF-SIM-10): the pit wall's call for car `i`, `approachMetres` before the
 * lane leaves the track on lap `lap` - a penalty to serve, a stop (race.js pitDecision, on the `pits` stream: the
 * call the old code made at the entry itself, made a few seconds earlier) or neither. Stored for enterPit; while
 * `pitCall` is 1 the car heads for the pit side of the road (lateral.js targets, lane PIT) and makes no attack.
 */
const callPit = (state, i, lap) => {
  const sim = state._sim;
  const car = state.cars[i];
  sim.pitCall[i] = 0;
  sim.pitCallOf[i] = { lap, penalty: null, decision: null };
  if (sim.red) return;
  const penalty = duePitPenalty(state, car);
  if (penalty) {
    sim.pitCall[i] = 1;
    sim.pitCallOf[i].penalty = penalty;
    return;
  }
  if (pitClosedFor(state, car, sim.rules, lap)) {
    // Asked again at the entry: it may open meanwhile.
    sim.pitCallOf[i] = null;
    return;
  }
  const decision = pitDecision(state, car, lap, runningCars(state), sim.streams.pits);
  if (!decision) return;
  sim.pitCall[i] = 1;
  sim.pitCallOf[i].decision = decision;
};

/** Car `i` reaches pit entry on lap `lap`: a penalty to serve, a stop, or neither? */
const enterPit = (state, i, lap) => {
  const sim = state._sim;
  const car = state.cars[i];
  const called = sim.pitCallOf[i] && sim.pitCallOf[i].lap === lap ? sim.pitCallOf[i] : null;
  sim.pitCall[i] = 0;
  sim.pitCallOf[i] = null;
  // Under the red flag the field comes round to line up; nobody stops on the way. A fuel stop due now is still owed.
  if (sim.red) {
    if (sim.rules.refuelling) holdStop(state, car, lap);
    return;
  }
  const stream = sim.streams.pits;
  // The moment the car crossed the entry inside this step.
  const tau0 = sim.tau0[i];
  const tau1 = sim.tau[i];
  const entered = sim.clock - sim.dt + (tau1 > tau0 ? (sim.dt * (sim.tables.pitEntryTau - tau0)) / (tau1 - tau0) : 0);

  // RF-SIM-10: a drive-through or stop-go is driven through the pit lane (race.js duePitPenalty). HP-4 capa 2: the
  // call made at the approach (callPit); a penalty given since, or the player's call after it (pitRequest, no draw:
  // race.js pitDecision answers it first), is still taken here - without the approach.
  // A hold, SC or VSC can arrive between the approach and the entry line.
  const penalty = duePitPenalty(state, car);
  if (penalty) {
    const stopGo = penalty.type === "stopGo";
    const lane = pitLaneLoss(state, null, { through: !stopGo });
    penalty.serving = true;
    // The lane cannot serve a penalty and a stop at once: a stop planned for this lap waits one.
    if (car.plan.stops.includes(lap) && lap + 1 < state.laps) car.plan = { ...car.plan, stops: car.plan.stops.map((stop) => (stop === lap ? lap + 1 : stop)) };
    car.pit = { lane, stationary: penalty.seconds, penalty: penalty.type };
    intoLane(state, i, entered, { stop: stopGo, stationary: penalty.seconds, queue: 0, plan: null });
    sim.lane.cars.prof[i].sanction = { penalty, loss: lane + penalty.seconds, lap };
    return;
  }

  // SIM-5 (era-defaults.json scPitClosed): the pit lane closed until the train has formed.
  if (pitClosedFor(state, car, sim.rules, lap)) {
    holdStop(state, car, lap);
    return;
  }
  const decision = called ? called.decision || (car.pitRequest ? pitDecision(state, car, lap, runningCars(state), stream) : null) : pitDecision(state, car, lap, runningCars(state), stream);
  if (!decision) return;
  const L = sim.lane;
  // The crew draw stays at entry. On Atlas, the garage is a physical
  // resource: neither tyres, repairs, penalties nor the stop counter
  // can be booked for a car that has not reached it.
  const stop = pitStopTime(car, decision, { rules: sim.rules, stream, crew: sim.streams.crew, kgPerLap: sim.kgPerLap });
  if (L.traffic) {
    const seconds = car.pendingTime || 0;
    const plan = serviceAfterPenalty(stop, seconds);
    const ready = plan.stages.find(stage => stage.stage === (stop.tyresChanged ? "wheels" : "refuel"));
    const readyAfter = ready ? ready.start + ready.duration : plan.stationary;
    car.pitRequest = null;
    car.pit = { lane: pitLaneLoss(state, state.safetyCar), stationary: plan.stationary };
    intoLane(state, i, entered, { stop: true, stationary: plan.stationary, queue: 0, plan });
    L.cars.prof[i].flow.booking = { lap, stop, decision, readyAfter, seconds, penaltyCount: car.penalties?.length || 0 };
    return;
  }
  const box = L.boxOf[car.teamId] ?? (L.geo.slotFrom + L.geo.slotTo) / 2;
  const arrival = entered + timeAtS(buildProfile(L.circuit, { vLimit: L.vLimit, baseLap: L.baseLap, stopAt: box }), box);
  const free = sim.boxFree[car.teamId] ?? -Infinity;
  const queue = free > arrival ? free - arrival + raceBalance.pit.doubleStackWait : 0;
  const served = applyPitStop(state, car, decision, stop, { lap, queue, rules: sim.rules });
  const own = stop.stationary + served;
  sim.boxFree[car.teamId] = arrival + queue + own;
  car.pit = { lane: pitLaneLoss(state, state.safetyCar), stationary: own + queue };
  intoLane(state, i, entered, { stop: true, stationary: own + queue, queue, plan: stop, served });
};

// ------------------------------------------------------------ the pit lane (WP6)

// A time penalty is served at rest, before even the first jack. Keep
// the original crew times for the pit report and move every one-shot
// in the visible plan without adding a new trail phase.
const serviceAfterPenalty = (stop, seconds) => {
  if (!seconds) return stop;
  const stages = stop.stages.map((stage, index) => {
    if (index === 0) return { ...stage, duration: stage.duration + seconds };
    const delayed = { ...stage, start: stage.start + seconds };
    if (stage.wheels) delayed.wheels = stage.wheels.map(w => ({ ...w, start: w.start + seconds }));
    return delayed;
  });
  return { ...stop, stages, stationary: stop.stationary + seconds };
};

/**
 * RF-SIM-12 / SRS 6.2: the race's pit lane for the step simulator - the circuit's lane
 * geometry (pitLane.laneGeometry), the era's limit for this circuit and date (state.pitLane,
 * set by createRace), and one garage per team between the first and last box, in entry order.
 */
const laneSetup = (state, circuit, n, tables) => {
  const geo = laneGeometry(circuit);
  const kmh = state.pitLane ? state.pitLane.kmh : null;
  const vLimit = limitSpeed(circuit, kmh, state.race.baseLap);
  const teams = [];
  const slotOf = {};
  state.cars.forEach((car) => {
    if (!teams.includes(car.teamId)) teams.push(car.teamId);
    if (Number.isFinite(car.boxSlot)) slotOf[car.teamId] = car.boxSlot;
  });
  // HP-4: each team stops in front of its own garage - its place in the row (race.js boxSlot, the share the sessions'
  // garage uses too: components/raceClock.js carAt), spread over the measured garages (laneGeometry slotFrom..slotTo).
  const boxOf = {};
  teams.forEach((teamId, slot) => {
    const share = slotOf[teamId];
    boxOf[teamId] = Number.isFinite(share) ? geo.slotFrom + (geo.slotTo - geo.slotFrom) * Math.min(1, Math.max(0, share)) : boxPosition(geo, slot, teams.length);
  });
  // HP-4 capa 2 (race-pit.json pitLane.entryApproach): where the approach begins, as a time share of the lap.
  const app = PIT_LANE_BALANCE.entryApproach;
  const lapMetres = circuit.length || (tables && tables.length) || 0;
  const approach = app.enabled && tables && lapMetres > 0
    ? { metres: app.approachMetres, entry: geo.entry, tau: tauAtD(tables, frac(geo.entry - app.approachMetres / lapMetres)) }
    : null;
  // A limit only counts where the era had one and the stewards judged it (race-eras.json offences).
  const offences = raceBalance.penalties.offences;
  const year = stateRules(state).year;
  return {
    circuit,
    geo,
    kmh,
    vLimit,
    baseLap: state.race.baseLap,
    boxOf,
    approach,
    judgesSpeeding: kmh !== null && year >= offences.pitSpeeding.from,
    judgesRelease: year >= offences.unsafeRelease.from,
    cars: createLaneState(n),
    // SIM-C3 (PIT-C2 handover, prerequisite of AUD-C7): the white exit line still ahead of a car back on the track -
    // the lap share it was at at the end of the last step (NaN once crossed or not leaving the lane), and that time.
    exitShare0: new Float64Array(n).fill(NaN),
    exitT0: new Float64Array(n),
  };
};

/** Car `i` leaves the track into the lane at race time `entered`: its profile for this pass. */
const intoLane = (state, i, entered, { stop, stationary, queue, plan }) => {
  const sim = state._sim;
  const L = sim.lane;
  const cars = L.cars;
  const car = state.cars[i];
  const crew = sim.streams.crew;
  // RF-SIM-10 with a cause: late on the limiter (same rate as the quick mode's blind roll).
  const late = crew.next() < PIT_LANE_BALANCE.speeding.chancePerPass;
  const overKmh = PIT_LANE_BALANCE.speeding.overKmh[0] + crew.next() * (PIT_LANE_BALANCE.speeding.overKmh[1] - PIT_LANE_BALANCE.speeding.overKmh[0]);
  const over = late && L.kmh !== null ? { kmh: overKmh, metres: PIT_LANE_BALANCE.speeding.metres } : null;
  // An Atlas queue is a physical wait before the garage, never a
  // second service point seven metres short of it.
  const targetS = stop ? Math.max(L.geo.limitFromS + 1, (L.boxOf[car.teamId] ?? (L.geo.slotFrom + L.geo.slotTo) / 2) - (queue > 0 && !L.traffic ? PIT_LANE_BALANCE.queueOffsetMetres : 0)) : -1;
  // RF-SIM-12. On symmetric Atlas aprons the middle garage and line
  // coincide. The two interpolation formulas can differ by a few ULPs.
  const boxS = stop && L.circuit.pit.atlas && Math.abs(targetS - L.geo.lineS) <= 8 * Number.EPSILON * L.geo.total
    ? L.geo.lineS : targetS;
  cars.prof[i] = buildProfile(L.circuit, { vLimit: L.vLimit, baseLap: L.baseLap, stopAt: stop ? boxS : null, over });
  cars.plan[i] = plan;
  cars.boxS[i] = boxS;
  cars.enteredAt[i] = entered;
  cars.stopFor[i] = stop ? stationary : 0;
  cars.queue[i] = queue;
  if (L.traffic) {
    cars.prof[i].flow = { delay: 0, lineDelay: 0, recover: false, ticket: car.pit };
  }
  // HP-4 capa 2: the car has been in the lane since `entered`, inside this step - where it is at the step's end (before,
  // the first snapshot said 0 m and the car stood still for a step; the view guessed the rest).
  let first = sampleProfile(cars.prof[i], Math.max(0, sim.clock - entered));
  if (L.traffic) {
    cars.s[i] = 0;
    cars.v[i] = cars.prof[i].v[0];
    first = atlasLaneStep(sim, i, first, Math.max(0, sim.clock - entered), false);
  }
  cars.s[i] = first.s;
  cars.v[i] = first.v;
  cars.maxInZone[i] = 0;
  cars.stage[i] = null;
  cars.phase[i] = PHASE.ENTRY_ROAD;
  cars.over[i] = over;
  sim.inPit[i] = 1;
  sim.lapFlags[i] |= 4;
  sim.drsOpen[i] = 0;
  if (sim.duelOther[i] >= 0) endDuel(sim, i);
};

/** Time-share of the lap equivalent to `s` metres along the lane (entry → line → exit). */
const laneTau = (sim, s) => {
  const { geo } = sim.lane;
  const { pitEntryTau, pitExitTau } = sim.tables;
  if (s < geo.lineS) return Math.min(0.999999, pitEntryTau + (1 - pitEntryTau) * (s / geo.lineS));
  return pitExitTau * ((s - geo.lineS) / Math.max(1e-9, geo.total - geo.lineS));
};

/** Seconds of driving (the stop excluded) car `i` has done at race time `t`. */
const drivenAt = (cars, i, t) => {
  const flow = cars.prof[i].flow;
  const e = t - cars.enteredAt[i] - (flow ? flow.delay : 0);
  const tStop = cars.prof[i].tStop;
  if (tStop < 0 || e <= tStop) return e;
  const service = cars.stopFor[i] - (flow ? cars.queue[i] : 0);
  return e < tStop + service ? tStop : e - service;
};

/** RF-SIM-10: is a car coming down the fast lane within `gapMetres` behind `i`'s box? */
const carComing = (state, i) => {
  const sim = state._sim;
  const cars = sim.lane.cars;
  const gap = PIT_LANE_BALANCE.unsafeRelease.gapMetres;
  for (let j = 0; j < sim.n; j += 1) {
    if (j === i || sim.inPit[j] === 0 || !cars.prof[j]) continue;
    if (cars.phase[j] === PHASE.STATIONARY || cars.phase[j] === PHASE.QUEUE) continue;
    const d = cars.boxS[i] - cars.s[j];
    if (d > 0 && d < gap) return { otherId: state.cars[j].id, distance: d };
  }
  return false;
};

/** RF-SIM-10: the stewards look at a pit-lane offence (race.js investigate), with what the lane saw. */
const investigateWithCause = (state, car, offence, cause) => {
  investigate(state, car, offence, cause.otherId ?? null, state._sim.leaderLap, cause);
};

/** One step of car `i` in the pit lane: the profile, the stop, the line, the release and the exit. */
const advanceInLane = (state, i) => {
  const sim = state._sim;
  const L = sim.lane;
  const cars = L.cars;
  const prof = cars.prof[i];
  const car = state.cars[i];
  const t1 = sim.clock;
  const s0 = cars.s[i];
  const tau0 = sim.tau[i];
  const tStop = prof.tStop;
  const flow = prof.flow;
  const service = cars.stopFor[i] - (flow ? cars.queue[i] : 0);
  const e1 = t1 - cars.enteredAt[i] - (flow ? flow.delay : 0);
  const stoppedNow = tStop >= 0 && e1 >= tStop && e1 < tStop + service;
  const wasStopped = cars.phase[i] === PHASE.STATIONARY || (!flow && cars.phase[i] === PHASE.QUEUE);

  // The release (RF-SIM-10): a parked car is not a fast-lane hazard,
  // and a second car already alongside has precedence even after a
  // crew mistake. A genuinely unsafe move can still be investigated.
  const leaving = !stoppedNow && wasStopped && tStop >= 0;
  if (wasStopped && flow?.booking && e1 >= tStop + flow.booking.readyAfter) {
    const booking = flow.booking;
    applyPitStop(state, car, booking.decision, booking.stop, { lap: booking.lap, queue: cars.queue[i], rules: sim.rules, booking });
    flow.booking = null;
  }
  const witness = leaving && flow ? {} : null;
  const traffic = witness ? atlasRelease(sim, i, witness) : "clear";
  const approaching = traffic === "yield"
    ? { otherId: state.cars[witness.index].id, distance: witness.distance }
    : leaving && !flow && carComing(state, i);
  if (leaving && (flow ? traffic !== "clear" : approaching)) {
    const miss = traffic !== "occupied" && sim.streams.crew.next() < PIT_LANE_BALANCE.unsafeRelease.crewMissChance * Math.max(0, sim.balance.pitRelease.crewCeiling - car.crew / sim.balance.pitRelease.crewScale);
    if (miss) {
      if (L.judgesRelease) investigateWithCause(state, car, "unsafeRelease", { metres: PIT_LANE_BALANCE.unsafeRelease.gapMetres, traffic: true, ...approaching });
    } else {
      const hold = PIT_LANE_BALANCE.unsafeRelease.holdSeconds;
      cars.stopFor[i] += hold;
      const ticket = flow ? flow.ticket : car.pit;
      if (ticket) ticket.stationary += hold;
      cars.phase[i] = PHASE.STATIONARY;
      return;
    }
  }

  // A nominal arrival does not start the jacks while the box is
  // occupied. Consume only driving time until the car really reaches it.
  let at = stoppedNow ? { s: cars.boxS[i], v: 0 } : sampleProfile(prof, drivenAt(cars, i, t1));
  const delay0 = flow ? flow.delay : 0;
  if (flow && !(stoppedNow && wasStopped)) {
    at = atlasLaneStep(sim, i, at, sim.dt, tStop >= 0 && e1 >= tStop + service);
    if (at.queued) {
      cars.queue[i] += at.waited;
      cars.stopFor[i] += at.waited;
      if (flow.ticket) flow.ticket.stationary += at.waited;
    }
  }
  const { s: s1, v: v1 } = at;
  if (at.queued) {
    cars.phase[i] = PHASE.QUEUE;
    cars.stage[i] = null;
  } else if (stoppedNow && s1 === cars.boxS[i]) {
    const inStop = e1 - tStop;
    const queue = flow ? 0 : cars.queue[i];
    cars.phase[i] = inStop < queue ? PHASE.QUEUE : PHASE.STATIONARY;
    cars.stage[i] = inStop < queue || !cars.plan[i] ? null : stageAt(cars.plan[i], inStop - queue);
  } else {
    const afterBox = tStop < 0 ? -1 : s1 >= cars.boxS[i] ? 1 : s1 >= L.geo.limitFromS ? 0 : -1;
    cars.phase[i] = s1 < L.geo.limitFromS ? PHASE.ENTRY_ROAD : s1 > L.geo.limitToS ? PHASE.EXIT_ROAD : afterBox === 1 ? PHASE.RELEASE : afterBox === 0 ? PHASE.BOX_APPROACH : PHASE.LIMITER;
    cars.stage[i] = null;
  }
  cars.s[i] = s1;
  cars.v[i] = v1;
  if (s1 >= L.geo.limitFromS && s1 <= L.geo.limitToS && v1 > cars.maxInZone[i]) cars.maxInZone[i] = v1;
  // SIM-C3 (PIT-C2 handover, AUD-C7): the end of the limited zone on the way out - the limiter goes off (pitLane.js).
  if (s0 < L.geo.limitToS && s1 >= L.geo.limitToS) pushExitLines(state, i, { t0: t1 - sim.dt, t1, s0, s1 });

  // The line, inside the lane: the lap ends when the car passes it (exact time from the profile).
  const lineS = L.geo.lineS;
  if (s0 < lineS && s1 >= lineS && sim.inPit[i] === 1) {
    checkpoints(state, i, tau0, 1);
    if (!sim.active[i]) return;
    // An Atlas car stopped on the line has already reached it. Its
    // service belongs to the next lap. Keep historical timing unchanged.
    const beforeLine = L.circuit.pit.atlas ? cars.boxS[i] < lineS : cars.boxS[i] <= lineS;
    const nominal = cars.enteredAt[i] + timeAtS(prof, lineS) + (tStop >= 0 && beforeLine ? service : 0);
    // If blocked in this very step, interpolate only the part of its
    // extra delay paid before the line. Never charge a later queue.
    if (flow) flow.lineDelay = delay0 + (flow.delay - delay0) * (lineS - s0) / (s1 - s0);
    const tc = nominal + (flow ? flow.lineDelay : 0);
    sim.laps[i] += 1;
    // At the chequered flag there is no pit exit step. Credit the transit,
    // or a stop actually completed before the line, exactly once.
    if (sim.laps[i] >= state.laps && prof.sanction && (tStop < 0 || beforeLine)) {
      const { penalty, loss, lap } = prof.sanction;
      markPenaltyServed(state, car, penalty, loss, lap);
    }
    sim.tau[i] = 0;
    sim.P[i] = sim.laps[i];
    const going = endLap(state, i, sim.laps[i], Math.min(t1, tc));
    if (!going) {
      sim.inPit[i] = 0;
      cars.prof[i] = null;
      return;
    }
  }

  const fromTau = sim.tau[i];
  if (s1 >= L.geo.total - 1e-9) {
    // Out of the lane: back on the track at the exit. HP-4 capa 2: the rest of the step from the lane's end speed (from
    // rest if it was held there), on the traction limit - not at race pace at once (it went 21 → 80 m/s in a step).
    const side = sim.side;
    const tEnd = cars.enteredAt[i] + prof.T + (tStop >= 0 ? service : 0) + (flow ? flow.delay : 0) + side.exitWait[i];
    const rest = Math.max(0, t1 - tEnd);
    const vEnd = side.exitWait[i] > 0 ? 0 : flow ? v1 : prof.v[prof.N];
    const aEnd = rejoinAccel(vEnd);
    const exitD = dAt(sim.tables, sim.tables.pitExitTau);
    const P = sim.laps[i] + exitD + (vEnd * rest + 0.5 * aEnd * rest * rest) / sim.tables.length;
    const tau = Math.max(sim.tables.pitExitTau, tauAtD(sim.tables, P - sim.laps[i]));
    // SIM-2: the car coming out gives way - it waits at the end of the lane while its spot on the
    // pit side of the road is taken by a car on the track (lateral.js exitBlocked).
    if (exitBlocked(sim, i, P)) {
      const end = L.geo.total - 1e-6;
      cars.s[i] = end;
      cars.v[i] = 0;
      side.exitWait[i] += sim.dt;
      const held = laneTau(sim, end);
      sim.tau[i] = held;
      sim.P[i] = sim.laps[i] + dAt(sim.tables, held);
      if (held > fromTau) checkpoints(state, i, fromTau, held);
      return;
    }
    sim.tau[i] = tau;
    sim.P[i] = P;
    checkpoints(state, i, fromTau, tau);
    rejoin(sim, i);
    // HP-4 capa 2: on the traction limit up to the race pace (advance, rejoinV); never 0, which means "at race pace".
    sim.rejoinV[i] = Math.max(1e-3, vEnd + aEnd * rest);
    sim.v[i] = vEnd + aEnd * rest;
    // SIM-C3 (PIT-C2 handover, AUD-C7): from the end of the lane, watch for the end of the painted exit line.
    const lines = pitLinesFor(L.circuit);
    if (lines) {
      L.exitShare0[i] = lines.exit.laneEndShare;
      L.exitT0[i] = Math.min(t1, tEnd);
      exitLineStep(state, i);
    }
    if (prof.sanction) {
      const { penalty, loss, lap } = prof.sanction;
      markPenaltyServed(state, car, penalty, loss, lap);
    }
    // RF-SIM-10: late on the limiter is only an offence if the car really went over it (held up in the lane, it never did).
    if (cars.over[i] && L.judgesSpeeding && Math.round(cars.maxInZone[i] * 3.6 * 10) / 10 > L.kmh) investigateWithCause(state, car, "pitSpeeding", { kmh: Math.round(cars.maxInZone[i] * 3.6 * 10) / 10, limit: L.kmh });
    sim.inPit[i] = 0;
    cars.prof[i] = null;
    cars.plan[i] = null;
    cars.stage[i] = null;
    cars.phase[i] = PHASE.TRACK;
    return;
  }
  const tau = laneTau(sim, s1);
  sim.tau[i] = tau;
  sim.P[i] = sim.laps[i] + dAt(sim.tables, tau);
  if (tau > fromTau) checkpoints(state, i, fromTau, tau);
};

/** SIM-C3: push the `pitExitLine` events of car `i` for one stretch of its way out (pitLane.js pitExitLineEvents). */
const pushExitLines = (state, i, step) => {
  const sim = state._sim;
  const out = pitExitLineEvents(sim.lane.circuit, { carId: state.cars[i].id, ...step });
  for (let k = 0; k < out.length; k += 1) pushEvent(state, sim.laps[i] + 1, { ...out[k], t: Math.round(out[k].t * 1000) / 1000 });
  return out;
};

/**
 * SIM-C3 (PIT-C2 handover, F1M24-CHINA §3.3, prerequisite of AUD-C7): a car back on the track from the lane, until it
 * passes the end of the painted exit line (`pitExitLine` line "white"), once per step; no draw (RNF-05).
 */
const exitLineStep = (state, i) => {
  const L = state._sim.lane;
  const share0 = L.exitShare0[i];
  if (!Number.isFinite(share0)) return;
  const sim = state._sim;
  const lines = pitLinesFor(L.circuit);
  const share1 = frac(sim.P[i]);
  // Only the step that crosses the mark asks pitLane.js for the event (its geometry is not rebuilt every step).
  const from = lines ? frac(share0 - lines.exit.laneEndShare) * lines.lapMetres : 0;
  const to = lines ? from + frac(share1 - share0) * lines.lapMetres : 0;
  const crosses = lines && from < lines.exit.pastLaneEnd && to >= lines.exit.pastLaneEnd;
  const out = crosses && sim.active[i] && sim.inPit[i] === 0 ? pushExitLines(state, i, { t0: L.exitT0[i], t1: sim.clock, share0, share1 }) : [];
  const done = !lines || !sim.active[i] || sim.inPit[i] !== 0 || out.some((event) => event.line === "white") || frac(share1 - lines.exit.laneEndShare) * lines.lapMetres > Math.max(lines.exit.pastLaneEnd, lines.lapMetres / 4);
  L.exitShare0[i] = done ? NaN : share1;
  L.exitT0[i] = sim.clock;
};

/**
 * SIM-C3 (PIT-C2 handover; F1M24-GAMEPLAY §1.7 `pitStage`, prerequisite of AUD-C7): the stage of car `i`'s stop as
 * pitStop.js stageInfoAt gives it - `{name, t}` with `t` the seconds since that stage began - while it stands in its
 * box; null otherwise (queueing, held for a car coming down the lane, driving). Read only.
 */
const pitStageOf = (sim, i) => {
  if (sim.inPit[i] === 0 || !sim.lane) return null;
  const cars = sim.lane.cars;
  if (!cars.prof[i] || !cars.plan[i] || !cars.stage[i]) return null;
  const tStop = cars.prof[i].tStop;
  if (!(tStop >= 0)) return null;
  const flow = cars.prof[i].flow;
  const inStop = sim.clock - cars.enteredAt[i] - tStop - (flow ? flow.delay : cars.queue[i]);
  const info = stageInfoAt(cars.plan[i], inStop);
  if (info) return { name: info.name, t: Math.round(info.t * 1000) / 1000 };
  // Held past the end of the stop for a car coming down the lane (unsafe release): still the release, its time running on.
  return { name: cars.stage[i], t: Math.round(Math.max(0, inStop - cars.plan[i].stationary) * 1000) / 1000 };
};

/** For the view and the tests: where car `i` is in the pit lane (null on the track). */
export const laneStateOf = (state, carId) => {
  const sim = state._sim;
  const i = state.cars.findIndex((car) => car.id === carId);
  if (i < 0 || sim.inPit[i] === 0 || !sim.lane.cars.prof[i]) return null;
  const cars = sim.lane.cars;
  return { phase: PHASE_NAMES[cars.phase[i]], s: cars.s[i], v: cars.v[i], stage: cars.stage[i], boxS: cars.boxS[i], vLimit: sim.lane.vLimit, kmh: sim.lane.kmh, geometry: sim.lane.geo };
};

// ------------------------------------------------------------ race control

/** Circular "d is inside the zone" on the unit lap. */
const inZone = (d, zone) => (zone.from <= zone.to ? d >= zone.from && d <= zone.to : d >= zone.from || d <= zone.to);

const yellowCrossing = (state, a, b) => {
  const sim = state._sim;
  if (state.safetyCar || sim.red || sim.P0[a] > sim.P0[b] || sim.P[a] <= sim.P[b]) return null;
  if ([a, b].some(i => !sim.active[i] || sim.inPit[i] || sim.crash?.off?.[i] || sim.crash?.limp?.[i] ||
    sim.incident?.[i] || state.cars[i].puncture || state.cars[i].failure || !(sim.v[i] > 0))) return null;
  const zone = sim.yellows.find(z => z.until >= sim.clock && [a,b].every(i =>
    inZone(frac(sim.P0[i]), z) && inZone(frac(sim.P[i]), z)));
  return zone ? { lap: sim.leaderLap, corner: zone.corner, yellow: true, crossed: true,
    competitive: true, double: Boolean(zone.double) } : null;
};

/** RF-SIM-10. A pass is announced once clear, possibly after the yellow has
 * expired. Store the crossing with the pending attempt, never on the car. */
export function judgeYellowPasses(state, firstEvent) {
  const sim = state._sim;
  if (sim.rules.year < raceBalance.penalties.offences.yellowPass.from) return;
  if (firstEvent === undefined) {
    for (let a = 0; a < sim.n; a++) {
      const pending = sim.passPending?.[a];
      const event = pending?.event ?? sim.spEvent?.[a];
      if (event?.type !== "pass") continue;
      const b = pending?.b ?? sim.spOther[a];
      if (b < 0) continue;
      if (sim.P[a] <= sim.P[b]) {
        if (event.yellowCrossing) delete event.yellowCrossing;
      } else if (sim.P0[a] <= sim.P0[b]) {
        const cause = yellowCrossing(state, a, b);
        if (cause) event.yellowCrossing = cause;
      }
    }
    return;
  }
  for (let k = firstEvent; k < state.events.length; k++) {
    const pass = state.events[k];
    if (pass.type !== "pass" || pass.undoes) continue;
    const a = state.cars.findIndex(c => c.id === pass.carId);
    const b = state.cars.findIndex(c => c.id === pass.otherId);
    if (a < 0 || b < 0 || sim.P[a] <= sim.P[b]) continue;
    const cause = pass.yellowCrossing ?? yellowCrossing(state, a, b);
    if (cause) investigate(state, state.cars[a], "yellowPass", pass.otherId, cause.lap, cause);
  }
}

/** SIM-4: the timing sector (1-based) of distance share `s`, against the circuit's sector starts. */
const sectorAt = (sim, s) => {
  let sector = 1;
  for (let k = 1; k < sim.sectorStarts.length; k += 1) if (s >= sim.sectorStarts[k]) sector = k + 1;
  return sector;
};

/**
 * SIM-4 (amarilla-sector; FIA ISC Appendix H): is the yellow of car `i` a double one? The era must have it
 * (era-defaults.json / pack `yellowFlags.double`) and the car be stopped on the track: retired there, or in
 * one of race-sim.json raceControl.yellow.double.incidents (a spin, v = 0). A car gone wide and back is a single.
 */
const doubleYellowFor = (state, i) => {
  const sim = state._sim;
  const era = sim.rules.regulations && sim.rules.regulations.yellowFlags;
  if (i < 0 || (era && era.double === false)) return false;
  const cfg = sim.balance.raceControl.yellow.double;
  const car = state.cars[i];
  return (cfg.retired && car.status === "retired") || cfg.incidents.includes(sim.incident[i]);
};

/**
 * SIM-4: how long a yellow of this kind stays out until the marshals clear it - a log-normal with the median and
 * p90 measured in races (race-sim.json raceControl.yellow.holdSec, OpenF1 race_control), cut to [p10, p90],
 * on the race's own `yellows` stream - and never before a spun car has got going again. A yellow with no car
 * to it (none is waved so today) stays the fixed `durationSec`.
 */
const yellowHoldOf = (state, i, double) => {
  const sim = state._sim;
  const cfg = sim.balance.raceControl.yellow;
  if (i < 0) return cfg.durationSec;
  const spread = cfg.holdSec[double ? "double" : "single"];
  const sigma = Math.log(spread.p90 / spread.median) / 1.2815515655446004;
  const held = clamp(spread.median * Math.exp(sigma * sim.streams.yellows.normal()), spread.p10, spread.p90);
  return Math.max(held, i >= 0 ? sim.spinLeft[i] : 0);
};

/**
 * RF-SIM-10: race.js waveYellow marks a corner on `state.yellow`; here it becomes a
 * local yellow on the track - from `approachMetres` before the corner to `afterMetres`
 * after it, until the marshals clear it - where cars lift and no duel is fought for that corner.
 * SIM-4 (F1M24-GAMEPLAY §1.7, amarilla-sector): the zone and race.js's `yellow` event get
 * {sector, marshalPost, double, s, until}: the timing sector of the corner (circuit.sectors), the post at that
 * corner (the FIA marshal-post numbering is not in the circuit data: the corner, as the sessions do), double for
 * a car stopped on the track, the apex's distance share and the race time it clears. A second incident at a
 * yellow corner keeps it out longer and may make it double.
 */
const syncYellows = (state) => {
  const sim = state._sim;
  const flagged = state.yellow;
  if (!flagged) return;
  const cfg = sim.balance.raceControl.yellow;
  // The race.js `yellow` events this sync answers (pushed since the last one, not yet completed).
  const fresh = [];
  for (let k = sim.yellowScan; k < state.events.length; k += 1) if (state.events[k].type === "yellow" && state.events[k].until === undefined) fresh.push(state.events[k]);
  sim.yellowScan = state.events.length;
  flagged.corners.forEach((corner) => {
    const range = sim.cornerRange.get(corner);
    if (!range) return;
    const event = fresh.find((item) => item.corner === corner) || null;
    const i = event ? state.cars.findIndex((car) => car.id === event.carId) : -1;
    const double = doubleYellowFor(state, i);
    const until = sim.clock + yellowHoldOf(state, i, double);
    let zone = sim.yellows.find((item) => item.corner === corner);
    if (zone) {
      zone.until = Math.max(zone.until, until);
      zone.double = zone.double || double;
    } else {
      const s = Math.round(range.apex * 10000) / 10000;
      zone = { corner, from: frac(range.from - cfg.approachMetres / sim.tables.length), to: frac(range.to + cfg.afterMetres / sim.tables.length), until, double, sector: sectorAt(sim, range.apex), marshalPost: corner, s };
      sim.yellows.push(zone);
    }
    if (event) Object.assign(event, { t: Math.round(sim.clock * 1000) / 1000, sector: zone.sector, marshalPost: zone.marshalPost, double: zone.double, s: zone.s, until: Math.round(zone.until * 1000) / 1000 });
  });
  state.yellow = null;
  state.yellowZones = sim.yellows.map(zoneOut);
};

/** SIM-4: a local yellow as the view reads it (`state.yellowZones`, the worker's tick). */
const zoneOut = (zone) => ({ corner: zone.corner, until: zone.until, sector: zone.sector, marshalPost: zone.marshalPost, double: zone.double, s: zone.s });

/** Is the corner of attack zone `corner` under a local yellow (no passing there)? */
export const yellowAt = (sim, corner) => {
  for (let k = 0; k < sim.yellows.length; k += 1) if (sim.yellows[k].corner === corner) return true;
  return false;
};

/**
 * RF-SIM-10: race.js decided the race must stop (`state.pendingRed`, from a heavy crash
 * or rain, on the race-control stream). Aggregate eras restart at once with the gaps
 * standing; otherwise the field is neutralised (a train, no passing, no stops) until
 * the leader reaches the line, where it lines up and restarts by the era's procedure.
 */
const startRed = (state) => {
  const sim = state._sim;
  const reason = state.pendingRed;
  state.pendingRed = null;
  const lap = sim.leaderLap;
  showRedFlag(state, reason, lap);
  sim.yellows.length = 0;
  state.yellowZones = [];
  sim.red = { reason, lineUpLap: null };
  state.safetyCar = { laps: 0, virtual: false, red: true, since: lap };
  for (let i = 0; i < sim.n; i += 1) if (sim.duelOther[i] >= 0) endDuel(sim, i);
};

/**
 * RF-SIM-10 (WP11, race-sim.json redFlag): the grid forms by driving, as before a normal start. Once the leader is
 * approachMetres from the pole, every car gets the painted box of its place in the queue and brakes into it; lapped cars
 * keep their laps. A lapped car between the leader and the line goes round and takes the last boxes.
 */
const gridSoon = (state) => {
  const sim = state._sim;
  const L = sim.tables.length;
  const { order } = sim;
  let leader = -1;
  for (let k = 0; k < sim.n && leader < 0; k += 1) if (sim.active[order[k]] && state.cars[order[k]].status === "running" && sim.inPit[order[k]] === 0) leader = order[k];
  if (leader < 0) return;
  const lap = sim.laps[leader] + 1;
  const left = (lap + gridSlotOf(sim.side.track, 0).P - sim.P[leader]) * L;
  if (left > sim.balance.redFlag.approachMetres || left < sim.balance.redFlag.brakeRoomMetres) return;
  // A wet start released to the grid: the safety car must have left the road first (FIA 2024 art. 51.1).
  if (!sim.red && !releaseToGrid(state, pushEvent)) return;
  formGrid(state, leader, lap);
};

const formGrid = (state, leader, lap) => {
  const sim = state._sim;
  const { track } = sim.side;
  const queue = [];
  for (let i = 0; i < sim.n; i += 1) if (state.cars[i].status === "running" && sim.active[i] && sim.inPit[i] === 0) queue.push({ i, behind: i === leader ? 0 : frac(sim.P[leader] - sim.P[i]) });
  queue.sort((a, b) => a.behind - b.behind || a.i - b.i);
  Object.assign(sim.red, { lineUpLap: lap, formingSince: sim.clock, slot: new Float64Array(sim.n).fill(NaN), lat: new Float64Array(sim.n).fill(NaN), lights: null });
  queue.forEach(({ i, behind }, k) => {
    const box = gridSlotOf(track, k);
    sim.red.slot[i] = sim.P[i] + behind + (lap + box.P - sim.P[leader]);
    sim.red.lat[i] = box.lat;
  });
};

/** The furthest car `i` may be after this step on its way into its box: braking at gridDecel, never past it. */
const boxLimit = (sim, i) => {
  const slot = sim.red.slot[i];
  const room = Math.max(0, slot - sim.P0[i]) * sim.tables.length;
  return Math.min(slot, sim.P0[i] + (Math.sqrt(2 * sim.balance.redFlag.gridDecel * room) * sim.dt) / sim.tables.length);
};

/** Is everyone with a slot in it (or has the wait run out)? */
const gridFormed = (state) => {
  const sim = state._sim;
  if (sim.clock - sim.red.formingSince > sim.balance.redFlag.lineUpTimeoutLaps * state.race.baseLap) return true;
  for (let i = 0; i < sim.n; i += 1) {
    const slot = sim.red.slot[i];
    if (Number.isFinite(slot) && sim.active[i] && state.cars[i].status === "running" && sim.P[i] < slot - 1e-7) return false;
  }
  return true;
};

/** RF-SIM-10: the lights of the restart, as at the start of the race (the era's procedure, its own seeded wait). True when they go out. */
const restartLights = (state) => {
  const sim = state._sim;
  const { red } = sim;
  const { spec } = sim.startPlan;
  if (!spec) return true;
  if (!red.lights) {
    const hold = createStream(`${state.seed}::step::restart::${sim.leaderLap}`).range(spec.holdSec.min, spec.holdSec.max);
    const first = sim.clock + sim.balance.start.gridSettleSec;
    red.lights = { first, lit: 0, out: first + (spec.lights - 1) * spec.lightIntervalSec + hold };
  }
  const { lights } = red;
  while (lights.lit < spec.lights && sim.clock >= lights.first + lights.lit * spec.lightIntervalSec - 1e-9) {
    lights.lit += 1;
    pushEvent(state, sim.leaderLap, { type: "restartLight", n: lights.lit, of: spec.lights, t: Math.round(sim.clock * 1000) / 1000 });
  }
  return sim.clock >= lights.out - 1e-9;
};

/** The grid is formed and the lights are out: tyres by the rules and a standing start from the boxes, as the first one. */
const finishRed = (state) => {
  const sim = state._sim;
  const { tables } = sim;
  const lap = sim.red.lineUpLap;
  const running = runningCars(state);
  // SIM-C4 (GS-12): the grid after a wet start behind the SC keeps its tyres (no red flag was shown).
  const wetGrid = Boolean(sim.red.wetStart);
  if (!wetGrid) redFlagTyres(state, running, wetnessAt(state, lap), lap);
  for (let i = 0; i < sim.n; i += 1) {
    if (!sim.active[i] || state.cars[i].status !== "running") continue;
    const slot = sim.red.slot[i];
    if (!Number.isFinite(slot)) continue;
    // Anyone the wait ran out on takes its slot now (lineUpTimeoutLaps).
    if (sim.P[i] < slot) {
      sim.P[i] = slot;
      sim.tau[i] = Math.min(0.9999, tauAtD(tables, slot - sim.laps[i]));
    }
    // FIA 2024 art. 51: every car launched from rest, DRS waiting after it.
    sim.drive.launching[i] = 1;
    sim.drive.vLaunch[i] = 0;
    sim.drive.gear[i] = 1;
  }
  sim.red = null;
  state.safetyCar = null;
  if (wetGrid) {
    state.restartLap = lap;
    return;
  }
  redFlagRestart(state, lap);
};

/**
 * RF-SIM-10: the cars that have just stopped for good, answered by race control (race.js answerIncident) from where they
 * lie and how hard they hit - not before minSec, at the latest after maxSec. Cars stopping together are one incident. An
 * incident under a neutralisation that is already ending waits for the green.
 */
const answerRest = (state) => {
  const sim = state._sim;
  const cfg = raceBalance.raceControl.response;
  if (!sim.rests.length || sim.red || neutralEnding(sim)) return;
  const C = sim.crash;
  const first = sim.rests[0];
  const age = sim.clock - first.since;
  const still = (row) => !OBSTACLE_MOTIONS.has(C.motion[row.i]) || C.vs[row.i] < cfg.stillMps;
  if (age < cfg.minSec || (age < cfg.maxSec && !still(first))) return;
  const near = (row) => row.since - first.since <= cfg.togetherSec && Math.abs(frac(row.m - first.m + 0.5) - 0.5) * sim.tables.length <= cfg.togetherM;
  const group = sim.rests.filter(near);
  sim.rests = sim.rests.filter((row) => !near(row));
  const outside = ({ i }) => {
    const P = C.P[i];
    const lat = C.y[i] - crashLineAt(C, P);
    return Math.max(lat - roomAt(sim.side, P, 1), roomAt(sim.side, P, -1) - lat);
  };
  const place = group.some((row) => placeFrom(outside(row)) === "road") ? "road" : "off";
  const severity = Math.max(...group.map((row) => C.severity[row.i]));
  // A crash decides over a failure in the same place.
  const main = group.find((row) => isCrash(row.reason)) || first;
  answerIncident(state, { car: state.cars[main.i], reason: main.reason, corner: main.corner, share: main.share, place, severity, cars: group.length, lap: main.lap, raceLap: sim.leaderLap, waved: true });
  if (state.safetyCar && state.safetyCar.since === undefined) state.safetyCar.since = scSince(state);
};

/** RF-SIM-04: the cars whose tank has just run dry stop where they are, whatever lap it is - the last one too. */
const dryStep = (state) => {
  const sim = state._sim;
  if (!sim.dry) return;
  sim.dry = false;
  for (let i = 0; i < sim.n; i += 1) {
    if (sim.dryKg[i] < 0 || sim.en.lapFuel[i] < sim.dryKg[i] || !sim.active[i] || sim.inPit[i] !== 0 || state.cars[i].status !== "running") continue;
    sim.dryKg[i] = -1;
    retireCar(state, i, "fuel", null);
  }
};

/** Race control's moves after a step: a red flag to show or to restart from, yellows to expire. */
const raceControl = (state) => {
  const sim = state._sim;
  dryStep(state);
  answerRest(state);
  if (state.yellow) syncYellows(state);
  if (state.pendingRed && !sim.red) startRed(state);
  if (sim.red ? !sim.red.slot : gridDue(sim, state)) gridSoon(state);
  else if (sim.red && gridFormed(state) && restartLights(state)) finishRed(state);
  if (sim.yellows.length) {
    let kept = 0;
    for (let k = 0; k < sim.yellows.length; k += 1) if (sim.yellows[k].until > sim.clock) sim.yellows[kept++] = sim.yellows[k];
    if (kept !== sim.yellows.length) {
      sim.yellows.length = kept;
      state.yellowZones = sim.yellows.map(zoneOut);
    }
  }
};

/** The restart procedure the era uses after a red flag (race.js restartProcedureOf), for the view. */
export const restartProcedure = (state) => restartProcedureOf(state._sim.rules);

/**
 * Passes in progress: done once clear by the follow gap (traffic.minGapMetres). SIM-2: the pass is
 * completed by speed - after the corner's `passMaxSeconds` the attacker keeps its edge for up to
 * `passSettleSeconds` more; nobody is put ahead by hand. A pass still not made then is logged as
 * "unfinished" and both go back to their own pace.
 */
const settleDuels = (state) => {
  const sim = state._sim;
  const minGap = sim.balance.traffic.minGapMetres / sim.tables.length;
  for (let i = 0; i < sim.n; i += 1) {
    if (sim.duelRole[i] === ROLE.NONE) continue;
    const other = sim.duelOther[i];
    if (sim.duelRole[i] === ROLE.PASSING && other >= 0) {
      // SIM-C2: a pass made on a DRS straight is held until the corner's exit (duel.js straightPassStep ends it).
      if (sim.spPhase[i] === SP.AHEAD) continue;
      const lead = sim.P[i] - sim.P[other];
      if (lead > minGap || !sim.active[other] || !sim.active[i]) {
        endDuel(sim, i);
        continue;
      }
      if (sim.clock >= sim.duelUntil[i] + sim.balance.duel.passSettleSeconds) {
        // SIM-4: with the corner it was tried at (the duels' log always names one).
        state.duels.push({ t: Math.round(sim.clock * 100) / 100, lap: sim.laps[i] + 1, corner: sim.duelCorner[i] || null, attacker: state.cars[i].id, defender: state.cars[other].id, outcome: "unfinished", lead: Math.round(lead * sim.tables.length * 10) / 10 });
        endDuel(sim, i);
      }
    } else if (sim.duelRole[i] !== ROLE.YIELDING && sim.clock >= sim.duelUntil[i]) {
      // PISTA-FLUIDA PF-4 (ronda 3, «imposible adelantar por dentro en la frenada»; RF-SIM-07): a look (a held attempt
      // driven to its overlap, its claim on the way to the apex) is not over before that apex says whose the corner is -
      // with the attacker's time out at the attack point + passMaxSeconds/2 it ended in the middle of the braking of a
      // long braking zone, the attacker braked at its own point and reached the apex behind (Albert Park 2012 T3: level at
      // the turn-in, -0,3 at the apex). Bounded by claim.lookUntilApexSec more.
      const k = sim.duelRole[i] === ROLE.LOST ? i : other;
      const looking = LOOK_UNTIL_APEX > 0 && k >= 0 && other >= 0 && sim.tac && sim.tac.ckStage[k] === 1 && sim.tac.ckLook[k] === 1 && sim.tac.ckOther[k] === (k === i ? other : i) && sim.clock < sim.duelUntil[i] + LOOK_UNTIL_APEX;
      if (looking) continue;
      endDuel(sim, i);
    }
  }
};

/** Is the road straight from `P` for the next `metres` (celebration.json lateral.straightKappa)? */
const straightFrom = ({ tables, kappaBin }, P, metres) => {
  for (let m = 0; m <= metres; m += 25) {
    if (Math.abs(kappaBin[Math.min(tables.M - 1, (frac(P + m / tables.length) * tables.M) | 0)]) >= CELEBRATION.lateral.straightKappa) return false;
  }
  return true;
};

/**
 * RF-3D-04 (celebration.json lateral): one step of a car across the road towards the wall's side (`mode` "hug", at edgeM from
 * the measured asphalt) or to `want` from the racing line, from `lat` (m from the line). Kept in `sim.party*` of car `i`:
 * its sideways speed and acceleration. Returns the new `lat`, inside the road and ready for a narrower one ahead.
 */
const partySlide = (sim, i, P, v, lat, want, hug, maxMps) => {
  const { dt, tables } = sim;
  const C = CELEBRATION.lateral;
  const G = sim.side;
  // Along the wall the car keeps its distance to the edge (the racing line sweeps from side to side, the wall does not).
  const line = positionAt(G.track, P, 0).lineOffset;
  const base = hug ? line : 0;
  const from = hug ? sim.partyAxis[i] : lat;
  const roomOf = (Q) => {
    const road = hug ? roadRoomAt(G.track, Q) : null;
    const shift = hug ? positionAt(G.track, Q, 0).lineOffset - line : 0;
    return road ? [road.lo - line, road.hi - line] : [roomAt(G, Q, -1) + shift, roomAt(G, Q, 1) + shift];
  };
  const [edgeLo, edgeHi] = roomOf(P);
  let [lo, hi] = [edgeLo, edgeHi];
  for (let k = 1; k <= 4; k += 1) {
    const [l, h] = roomOf(P + (v * C.lookSec * k) / (4 * tables.length));
    lo = Math.max(lo, l);
    hi = Math.min(hi, h);
  }
  const to = base + clamp(hug ? (G.pitSide > 0 ? hi - C.edgeM : lo + C.edgeM) : want, Math.min(lo, hi), Math.max(lo, hi));
  const speed = clamp((to - from) * C.gain, -maxMps, maxMps);
  const change = clamp(speed - sim.partyV[i], -C.latAccelMps2 * dt, C.latAccelMps2 * dt);
  sim.partyV[i] += change;
  sim.partyA[i] = change / dt;
  const next = clamp(from + sim.partyV[i] * dt - base, Math.min(edgeLo, lat + maxMps * dt), Math.max(edgeHi, lat - maxMps * dt));
  sim.partyAxis[i] = next + line;
  return next;
};

/**
 * RF-3D-04 / RNF-05 (celebration.json lateral.approach): the first three on their last straight, with nobody near, go over to
 * the pit wall before the line. Only what the view draws moves (`partyLat`, added to the snapshot's `weave`): the race keeps
 * its own line, times and gaps.
 */
const approachStep = (state) => {
  const sim = state._sim;
  if (!sim.side?.track || sim.finishedCount >= 3) return;
  const C = CELEBRATION.lateral;
  const { tables } = sim;
  for (let i = 0; i < sim.n; i += 1) {
    const left = (state.laps - sim.P[i]) * tables.length;
    if (!sim.active[i] || sim.inPit[i] !== 0 || !(left > 0 && left < C.approach.fromM)) continue;
    if (sim.coolWet === undefined) sim.coolWet = wetnessAt(state, state.laps);
    if (sim.partySober === undefined) sim.partySober = soberRace(state.race, state.year);
    let place = sim.finishedCount + 1;
    let near = false;
    for (let k = 0; k < sim.n; k += 1) {
      if (k === i || !sim.active[k] || sim.inPit[k] !== 0) continue;
      if (sim.P[k] > sim.P[i]) place += 1;
      const ahead = (sim.P[k] - sim.P[i] - Math.round(sim.P[k] - sim.P[i])) * tables.length;
      if (ahead > -C.approach.behindSec * sim.v[i] && ahead < C.approach.aheadM) near = true;
    }
    const routine = place <= 3 ? routineOf({ pos: place, carId: state.cars[i].id, sober: sim.partySober }) : null;
    const go = Boolean(routine?.hug) && !near && !state.safetyCar && !sim.incident[i] && sim.coolWet <= C.maxWetness && straightFrom(sim, sim.P[i], 0);
    if (!go && Math.abs(sim.partyLat[i]) < 0.02) {
      sim.partyLat[i] = 0;
      sim.partyV[i] = 0;
      continue;
    }
    const shown = sim.lat[i] + sim.partyLat[i];
    sim.partyAxis[i] = positionAt(sim.side.track, sim.P[i], shown).axisOffset;
    sim.partyLat[i] = partySlide(sim, i, sim.P[i], sim.v[i], shown, sim.lat[i], go, C.approach.maxLatMps) - sim.lat[i];
  }
};

/**
 * RF-3D-04 / RNF-05 (celebration.json lateral, weave): one of the first three past the flag - along the pit wall as far as
 * hugUntilM, then from side to side while the road is straight - inside the road, with no other cooling car within clearM
 * and never in the wet. Only the ghost's own arrays move.
 */
const celebrateStep = (state, i, calm) => {
  const sim = state._sim;
  const { dt, tables } = sim;
  const { lateral: C, weave: W } = CELEBRATION;
  const routine = sim.coolRoutine[i];
  const P = sim.coolP[i];
  const v = sim.coolV[i];
  const alone = sim.coolWet <= C.maxWetness && !sim.cool.some((on, k) => k !== i && on === 1 && Math.abs(sim.coolP[k] - P) * tables.length < C.clearM);
  const hug = alone && routine.hug && (P - sim.coolFrom[i]) * tables.length < C.hugUntilM && straightFrom(sim, P, 0);
  const weave = alone && !hug && sim.partyWoven[i] < (routine.weaveSec || 0) && straightFrom(sim, P, v * W.aheadSec);
  sim.partySwing[i] = clamp(sim.partySwing[i] + (weave ? dt : -dt) / W.easeSec, 0, 1);
  if (weave) sim.partyWoven[i] += dt;
  let want = calm;
  if (sim.partySwing[i] > 0) {
    // About the middle of the road, starting away from the wall.
    const mid = (roomAt(sim.side, P, -1) + roomAt(sim.side, P, 1)) / 2;
    sim.partyPhase[i] += (dt * 2 * Math.PI) / W.periodSec;
    want = calm + (mid - sim.side.pitSide * W.amplitudeM * Math.sin(sim.partyPhase[i]) - calm) * sim.partySwing[i];
  } else sim.partyPhase[i] = 0;
  sim.coolLat[i] = partySlide(sim, i, P, v, sim.coolLat[i], want, hug, C.maxLatMps);
};

/**
 * SIM-3 vuelta-enfriamiento (RF-WKD-07, RF-3D-04; FIA art. 59.3): every car past the flag drives one more lap
 * as a ghost - out of the ring (no duels, no traffic, no pit lane), no stream drawn - easing from its speed at
 * the line to cooldown.lapFactor of the base lap and over towards the pit side, then stops. Its pose lives in
 * its own arrays (coolP, coolLat, coolV; sim.P stays at the line, where race control still reads the
 * leader), so nothing the race or its classification reads moves (RNF-05).
 */
const coolStep = (state) => {
  if (state._sim.finishedCount > 0 && state._sim.coolWet === undefined) state._sim.coolWet = wetnessAt(state, state.laps);
  const sim = state._sim;
  const { dt, tables } = sim;
  const cfg = sim.balance.cooldown;
  const vTarget = tables.length / (state.race.baseLap * cfg.lapFactor);
  const ease = Math.min(1, dt / cfg.slowDownSec);
  const G = sim.side;
  for (let i = 0; i < sim.n; i += 1) {
    if (sim.cool[i] !== 1) continue;
    let v = sim.coolV[i] + (vTarget - sim.coolV[i]) * ease;
    // Never into the car in front, on its own lap of honour too: a field bunched by the safety car opens up.
    for (let k = 0; k < sim.n; k += 1) {
      if (k === i || sim.cool[k] !== 1) continue;
      const gap = frac(sim.coolP[k] - sim.coolP[i]) * tables.length;
      if (gap > 0 && gap < cfg.followM * 3) v = Math.min(v, Math.max(sim.coolV[i] - cfg.followDecelMps2 * dt, vTarget * cfg.followSlowest, sim.coolV[k] + (gap - cfg.followM) / cfg.followSec));
    }
    let P = sim.coolP[i] + (v * dt) / tables.length;
    if (P >= sim.coolEnd[i]) {
      P = sim.coolEnd[i];
      v = 0;
      sim.cool[i] = 2;
      sim.cooling -= 1;
    }
    sim.coolV[i] = v;
    sim.coolP[i] = P;
    const lo = roomAt(G, P, -1);
    const hi = roomAt(G, P, 1);
    const want = clamp(G.pitSide * cfg.lateralMetres, lo, hi);
    sim.coolSec[i] += dt;
    if (sim.coolRoutine[i] && v > 0) celebrateStep(state, i, want);
    else sim.coolLat[i] += (want - sim.coolLat[i]) * ease;
    const bin = Math.min(tables.M - 1, (frac(P) * tables.M) | 0);
    updateDrive(sim.pt, sim.drive, i, v, sim.kappaBin[bin], dt, { coast: true, stopped: v === 0, full: false });
  }
};

/**
 * SIM-6 (RF-SIM-03): the view's heat of car `i` back to the lap model's (race.js heatLapOf leaves the
 * heat at the line on the car as `tyreThermal`): at the start and at every line before the lap is planned.
 * A new set (a stop or a red flag bumps `car.tyreSet`, race.js fitFreshSet keeps it as `tyreFitted`) comes
 * on when the car leaves its box: until then the old set is still on the car (`fresh`).
 */
const syncHeat = (state, i, fresh = false) => {
  const { heat } = state._sim;
  const car = state.cars[i];
  const th = fresh && car.tyreFitted ? car.tyreFitted : car.tyreThermal;
  if (!th) return;
  heat.s[i] = th.surface;
  heat.c[i] = th.carcass;
  heat.set[i] = car.tyreSet || 0;
  publishStepHeat(state, i);
};

/** The car's `tyreC` (°C, F1M24-GAMEPLAY §1.7) and the 0..1 `tyreTemp` the older views read, from the step's two nodes. */
const publishStepHeat = (state, i) => {
  const { heat, rules } = state._sim;
  const car = state.cars[i];
  const view = heat.view[i];
  view.surface = heat.s[i];
  view.carcass = heat.c[i];
  car.tyreC = view;
  car.tyreTemp = legacyIndexOf(view, windowFor(car.compound, rules.year), raceBalance.tyres.thermal);
};

/**
 * SIM-6 (RF-SIM-03): one step of car `i`'s tyre heat, thermal.js heatStep with this lap's inputs (race.js
 * endLapWear leaves them on the car as `tyreLap`) and the heat put in where the car loads its tyres: its g
 * (race-tyres.json `load`) over its mean of the last lap, so the lap still takes in what the quick mode's
 * does. A safety car or VSC out now scales the heat as race-tyres.json `neutralHeat` says. Reads no stream;
 * the lap model never reads it back (only the duels' cold-tyre term does, duel.js; RF-SIM-15).
 */
const heatStepOf = (state, i) => {
  const sim = state._sim;
  const { heat, drive } = sim;
  const car = state.cars[i];
  const lapIn = car.tyreLap;
  if (!lapIn) return;
  if ((car.tyreSet || 0) !== heat.set[i] && !beforeRelease(sim, i)) syncHeat(state, i, true);
  const load = loadOf(drive.latA[i] / G_ACCEL, drive.lonA[i] / G_ACCEL);
  heat.loadSum[i] += load;
  heat.loadN[i] += 1;
  const sc = state.safetyCar;
  if (sc || sim.inPit[i] !== 0) heat.green[i] = 0;
  const neutral = sc ? (sc.virtual ? TYRE_THERMAL.neutralHeat.vsc : TYRE_THERMAL.neutralHeat.sc) : 1;
  const inputs = heat.inputs;
  inputs.q = (lapIn.q / (lapIn.neutral || 1)) * neutral;
  inputs.airC = lapIn.airC;
  inputs.trackC = lapIn.trackC;
  const node = heat.node;
  node.surface = heat.s[i];
  node.carcass = heat.c[i];
  heatStep(node, inputs, sim.dt, heat.loadMean[i] > 0 ? load / heat.loadMean[i] : 1);
  heat.s[i] = node.surface;
  heat.c[i] = node.carcass;
  publishStepHeat(state, i);
};

/** SIM-6: at the line, a green lap's mean g load (the next laps' normaliser), then the view back on the lap model. */
const heatAtLine = (state, i) => {
  const { heat } = state._sim;
  if (heat.green[i] === 1 && heat.loadN[i] > 0) heat.loadMean[i] = heat.loadSum[i] / heat.loadN[i];
  heat.loadSum[i] = 0;
  heat.loadN[i] = 0;
  heat.green[i] = 1;
  // A line crossed in the pit lane before the crew is done: the old set stays on the view until the release.
  if (beforeRelease(state._sim, i) && (state.cars[i].tyreSet || 0) !== heat.set[i]) return;
  syncHeat(state, i);
};

/** In the pit lane and not yet released from the box (pitLane.js PHASE before RELEASE). */
const beforeRelease = (sim, i) => sim.inPit[i] !== 0 && Boolean(sim.lane.cars.prof[i]) && sim.lane.cars.phase[i] < PHASE.RELEASE;

/** RF-SIM-01 / RF-SIM-02: every running car's gear, rpm, pedals and g from the speed it did this step. */
const driveStep = (state) => {
  const sim = state._sim;
  const { pt, drive, tables, dt } = sim;
  const lane = sim.lane.cars;
  for (let i = 0; i < sim.n; i += 1) {
    if (!sim.active[i]) continue;
    const inLane = sim.inPit[i] !== 0 && lane.prof[i];
    const v = inLane ? lane.v[i] : sim.v[i];
    const bin = Math.min(tables.M - 1, (frac(sim.P[i]) * tables.M) | 0);
    const stopped = Boolean(inLane) && v === 0 && (lane.phase[i] === PHASE.STATIONARY || lane.phase[i] === PHASE.QUEUE);
    const cell = Math.min(tables.M - 1, (frac(sim.tau[i]) * tables.M) | 0);
    const full = !inLane && sim.fullBin[cell] === 1 && sim.delay[i] <= 0;
    updateDrive(pt, drive, i, v, inLane ? 0 : sim.kappaBin[bin], dt, { coast: drive.lifted[i] === 1, stopped, full });
    energyStepOf(state, i, v, cell, Boolean(inLane));
    heatStepOf(state, i);
  }
};

/**
 * RF-SIM-04 / RF-SIM-05 (engine/energy.js): car `i`'s fuel and energy for this step.
 *   fuel     the era's flow at the engine's load and rpm (and the mix's map), every step;
 *   deploy   on full power in a cell its plan deploys in, the store's power at this speed (2026's
 *            taper, the overtake curve when that mode is live), cut by the era's per-lap limit and
 *            what the store holds - a cut, or full power past the plan's cells, is clipping
 *            (hybrid eras; the MGU-K can no longer push at the end of the straight);
 *   harvest  off the throttle (braking or lifting), the braking power up to the MGU-K's, within
 *            the era's per-lap harvest and the store's window.
 */
const energyStepOf = (state, i, v, cell, inLane) => {
  const sim = state._sim;
  const { en, ers, drive, dt, pt } = sim;
  const car = state.cars[i];
  const mix = sim.rules.refuelling ? 1 : ENERGY.step.mixFlow[car.fuelMode] ?? 1;
  const flow = fuelFlowOf(sim.fuelEra, pt, drive.load[i], drive.rpm[i], drive.powerShare[i]) * mix * sim.fuelGeo;
  en.flow[i] = flow;
  en.lapFuel[i] += flow * dt;
  if (sim.dryKg[i] >= 0 && en.lapFuel[i] >= sim.dryKg[i] && sim.inPit[i] === 0) sim.dry = true;
  en.deployKw[i] = 0;
  en.storeKw[i] = 0;
  en.harvestKw[i] = 0;
  en.clip[i] = 0;
  if (!ers || car.battery === null || car.battery === undefined || inLane) return;
  const { spec } = ers;
  const kmh = v * 3.6;
  const neutral = Boolean(state.safetyCar) || Boolean(sim.red);
  let dep = 0;
  const r = ers.plan.rank[cell];
  const planned = r >= 0 && r < en.kCar[i];
  if (!neutral && drive.throttle[i] >= 0.999 && sim.fullBin[cell] === 1 && !(drive.launching[i] && kmh < spec.startMinKmh)) {
    // A planned cell, or (RF-SIM-05) any full-throttle cell of the plan while the lap still owes what a planned cell
    // crossed off the throttle could not deploy: the mode's energy is spent in the lap, not lost to traffic.
    const owed = !planned && r >= 0 && en.missed[i] > 0;
    if (planned || owed) {
      dep = (storeKwAt(spec, kmh, car.overtakeActive) * dt) / 1000;
      if (owed && dep > en.missed[i]) dep = en.missed[i];
      const limit = spec.deployPerLapMJ === null ? Infinity : spec.deployPerLapMJ - en.lapDep[i];
      const room = en.soc[i] < limit ? en.soc[i] : limit;
      if (dep > room) {
        dep = room > 0 ? room : 0;
        if (!ers.kers) en.clip[i] = 1;
      }
      if (owed) en.missed[i] -= dep;
    } else if (!ers.kers) en.clip[i] = 1;
  } else if (!neutral && planned) en.missed[i] += (storeKwAt(spec, kmh, car.overtakeActive) * dt) / 1000;
  let harv = 0;
  if (drive.throttle[i] === 0 && v > 5 && drive.lonA[i] < 0) {
    const braking = (pt.mass * -drive.lonA[i] * v) / 1000;
    const most = spec.harvestKw * spec.harvestShare;
    harv = ((braking < most ? braking : most) * dt) / 1000;
    const cap = spec.harvestPerLapMJ === null ? Infinity : spec.harvestPerLapMJ + ((car.overtakeArmed ?? car.overtakeActive) ? spec.overtakeExtraHarvestMJ || 0 : 0) - en.lapHarv[i];
    const window = spec.storeMJ - en.soc[i];
    const room = cap < window ? cap : window;
    if (harv > room) harv = room > 0 ? room : 0;
  }
  // KERS (HUD-PIT §10.2 answer 2, §9.2): the store is the lap's 400 kJ allowance - it drains as it deploys and comes
  // back whole at the line (beginLap); what the braking recovers is counted (lapHarv) but does not refill it mid-lap.
  en.soc[i] += (ers.kers ? 0 : harv) - dep;
  en.lapDep[i] += dep;
  en.lapHarv[i] += harv;
  en.deployKw[i] = (dep * 1000) / dt + (drive.throttle[i] >= 0.999 && !neutral ? spec.mguhDirectKw : 0);
  en.storeKw[i] = (dep * 1000) / dt;
  en.harvestKw[i] = (harv * 1000) / dt;
};

/**
 * SIM-5: the safety car and the VSC as the worker's tick carries them (`state.safetyCar` goes to the view whole):
 * `car` = snapshot.sc, `deltaSec` = snapshot.vsc.deltaSec. Plain data, nothing the race reads.
 */
const mirrorNeutral = (state) => {
  const sc = state.safetyCar;
  if (!sc || sc.red) return;
  if (sc.virtual) {
    const vsc = vscSnapshot(state);
    if (vsc) sc.deltaSec = vsc.deltaSec;
  } else {
    const car = scSnapshot(state);
    if (car) sc.car = car;
  }
};

/** One fixed step of `dt` seconds for the whole field. */
/**
 * OVT-2 (OVERTAKE-AI §5.3, §5.10, §5.11): what tactics.js defenceStep needs of the race - the drivers' helpers
 * (skills.js, read only), the track and the energy model (engine/energy.js, race-energy.json; no constant of its own).
 */
const DEFENCE_OPS = {
  skillZ,
  coverChanceOf,
  triggerOf: null,
  dAt: null,
  approachMetres: balanceData.duel.approachMetres,
  sprayOf: null,
  energyDefend: null,
};

/**
 * OVT-2 (D11, RF-SIM-05): defender `a` deploys on the straight attacker `i` threatens, `tLeft` s before the attacker's
 * attack point: only with the era's system (sim.ers; none before 2009 nor in 2010) and the battery above
 * defence.energy.minShare. It spends what the deployment curve gives at its speed until the braking point (storeKwAt),
 * within the lap's deployment allowance and its store, out of en.soc and car.battery (as the 2026 overtake mode drains,
 * advance). Returns whether it does.
 */
const energyDefendOf = (state, a, i, zone, tLeft) => {
  const sim = state._sim;
  const car = state.cars[a];
  if (!sim.ers || !sim.en || car.battery === null || car.battery === undefined || !(sim.rules.energy && sim.rules.energy.balance)) return false;
  const spec = sim.ers.spec;
  if (car.battery / 100 < physicsData.duel.tactics.defence.energy.minShare) return false;
  const v = Math.max(10, sim.v[a] || 0);
  const sec = tLeft + sim.balance.duel.approachMetres / v;
  const want = (storeKwAt(spec, v * 3.6) * sec) / 1000;
  const allowance = spec.deployPerLapMJ === null || spec.deployPerLapMJ === undefined ? Infinity : spec.deployPerLapMJ - sim.en.lapDep[a];
  const mj = Math.max(0, Math.min(want, allowance, sim.en.soc[a]));
  if (!(mj > 0)) return false;
  sim.en.soc[a] -= mj;
  sim.en.lapDep[a] += mj;
  car.battery = Math.max(0, car.battery - (mj / spec.storeMJ) * 100);
  return true;
};

const defenceOpsFor = (state) => {
  const sim = state._sim;
  DEFENCE_OPS.triggerOf = (i) => sim.balance.duel.triggerSec * triggerFactorOf(state.cars[i]);
  DEFENCE_OPS.dAt = (tau) => dAt(sim.tables, tau);
  DEFENCE_OPS.approachMetres = sim.balance.duel.approachMetres;
  DEFENCE_OPS.sprayOf = (a) => (sim.sprayH[a] > 0 ? sprayLevelOf(sim.sprayH[a], sim.rules.year ?? state.year) : 0);
  DEFENCE_OPS.energyDefend = sim.ovt.energyDefend ? energyDefendOf : null;
  return DEFENCE_OPS;
};

/**
 * OVERTAKE-AI §3.1 A2 on the road (08/12/2026): what tactics.js diveStep needs of the race - the duel's rules (read only),
 * the drivers' helpers and the two ways a dive is made (duel.js openDuel late, upgradeDive).
 */
const DIVE_OPS = { ROLE, skillZ, mayAttack: null, dAt: null, approachMetres: balanceData.duel.approachMetres, tyreLife: null, fitsAbreastAt: null, yellowAt: null, rePassHeld: null, pairRest: null, openLate: null, upgrade: upgradeDive };
const diveOpsFor = (state) => {
  const sim = state._sim;
  DIVE_OPS.mayAttack = (i) => mayAttack(state, i);
  DIVE_OPS.dAt = (tau) => dAt(sim.tables, tau);
  DIVE_OPS.approachMetres = sim.balance.duel.approachMetres;
  DIVE_OPS.tyreLife = (car) => tyreLifeUsed(car, sim.rules);
  DIVE_OPS.fitsAbreastAt = (zone) => fitsAbreast(sim.side, dAt(sim.tables, Number.isFinite(zone.apexTau) ? zone.apexTau : zone.exitTau), 2);
  DIVE_OPS.rePassHeld = (i, a) => rePassHeld(state, i, a);
  DIVE_OPS.yellowAt = (zone) => sim.yellows.length > 0 && sim.yellows.some((flag) => flag.corner === zone.corner);
  // After attemptsPerDefender.max held in a row the attacker sits back for restLaps (its tyres): a dive waits for that.
  DIVE_OPS.pairRest = (i, a) => Boolean(sim.pairCool) && sim.pairCool[i * sim.n + a] - sim.clock > DUEL_GEOMETRY.attemptsPerDefender.pairCooldownSec;
  DIVE_OPS.openLate = (s, i, z, a, ov, side) => {
    const b0 = sim.behind[i];
    const b = b0 >= 0 && mayAttack(s, b0) ? b0 : -1;
    const behindGap = b >= 0 && sim.lapDiff[b] === 0 ? sim.gapS[b] : Infinity;
    // The lift after the corner before, lost to this same car, ends here (tactics.js diveStep `lingering`).
    if (sim.duelRole[i] === ROLE.LOST && sim.duelOther[i] === a) endDuel(sim, i);
    // A claim of the corner before with its duel over, still waiting for an apex past this attack point, gives way.
    if (sim.duelRole[i] === ROLE.NONE) supersedeClaim(s, i);
    return openDuel(s, i, z, a, sim.gapS[i], b, behindGap, { late: true, ovNow: ov, lateSide: side });
  };
  return DIVE_OPS;
};

/** OVERTAKE-AI §3.1 A1: what tactics.js towPullOutStep needs of the race (no draw). */
const TOW_OPS = { mayAttack: null, fullAt: null, cornerAt: null, roomAt: null, dAt: null };
const towOpsFor = (state) => {
  const sim = state._sim;
  const cellOf = (i) => Math.min(sim.tables.M - 1, (frac(sim.tau[i]) * sim.tables.M) | 0);
  TOW_OPS.mayAttack = (i) => mayAttack(state, i);
  TOW_OPS.fullAt = (i) => sim.fullBin[cellOf(i)] === 1;
  TOW_OPS.cornerAt = (i) => inCorner(sim.tables, frac(sim.P[i]));
  TOW_OPS.natural = Boolean(sim.ovt && sim.ovt.naturalLines);
  TOW_OPS.roomAt = (P, s) => fightRoomAt(sim.side, P, s);
  TOW_OPS.dAt = (tau) => dAt(sim.tables, tau);
  return TOW_OPS;
};

export const stepOnce = (state) => {
  const sim = state._sim;
  if (state.finished) return;
  if (!sim.started) {
    // SIM-3: the PRE_START phase runs on its own clock; the race clock starts at lights out.
    if (sim.pre && sim.pre.k < sim.pre.kOut) {
      preStep(state);
      sim.steps += 1;
      return;
    }
    start(state);
  }
  sim.clock += sim.dt;
  sim.steps += 1;
  if (sim.lane.traffic) sim.lane.traffic.departed.length = 0;
  failureTraffic(state);
  if (state.safetyCar && state.safetyCar.since === undefined) state.safetyCar.since = scSince(state);

  // SIM-5: a new neutralisation taken on, the safety car moved and the VSC clock run before the cars move.
  neutralStep(state, pushEvent);
  buildRing(sim);
  const first = measureGaps(sim);
  routeAroundFailures(sim);
  hazardStep(sim);
  neutralLeader(state);
  blueFlagStep(state);
  if (sim.mode === SIM_MODE.RACE) teamOrderStep(state);
  // The worker counts the grid and lights towards playback time. Tactical
  // reviews start at lights out, even after a skipped formation lap.
  const racingStep = sim.steps - (sim.pre?.k || 0);
  if (sim.mode === SIM_MODE.RACE && racingStep % Math.max(1, Math.round(sim.balance.paceTactics.reviewSec / sim.dt)) === 0) {
    for (let i = 0; i < sim.n; i += 1) {
      const car = state.cars[i];
      if (!car.tacticPins || !sim.active[i]) continue;
      applyPaceOrder(state, car.id, () => refreshPace(state, car, sim.laps[i] + 1));
    }
  }
  // RF-SIM-10. Preserve velocities before the following and spacing solvers
  // slow or separate the pair. P0 and side.prev hold the matching positions.
  sim.approachV.set(sim.v);
  sim.approachLatV.set(sim.side.nV);
  trailPush(sim);
  for (let i = 0; i < sim.n; i += 1) {
    sim.P0[i] = sim.P[i];
    sim.tau0[i] = sim.tau[i];
  }
  recordPlaces(sim);
  // SIM-C2 (GS-06): who gives way side by side at the turn-in of a slow corner, from where the cars are now.
  if (sim.mode === SIM_MODE.RACE) insideOverlapStep(state, mayAttack);
  alongsideStep(sim, ROLE);
  // OVT-0 (OVERTAKE-AI §5.3): the ring of lateral offsets the defender reads with a delay, only with a tactics flag on
  // (none yet: nothing written, no cost, RNF-01).
  if (anyFeatureOn()) latRingPush(sim);
  // OVT-2 (OVERTAKE-AI §5.3, §5.4 order): the defenders read the attackers and decide, before the cars move.
  if (sim.ovt && sim.ovt.defender) defenceStep(state, defenceOpsFor(state));
  // OVERTAKE-AI §3.1 A1: the followers in the tow on a straight pull out (or come back in line).
  if (sim.ovt && sim.ovt.towPullOut) towPullOutStep(state, towOpsFor(state));
  // OVERTAKE-AI §3.1 A2 on the road (08/12/2026): a nose at the rear wheel with the inside dives (or says why not).
  if (sim.ovt && sim.ovt.attackPlanner) diveStep(state, diveOpsFor(state));
  sim.moving = true;
  // Front to back around the loop, starting behind the biggest gap, so each car sees
  // the car ahead where it already is this step.
  for (let k = 0; k < sim.ringSize; k += 1) {
    const i = sim.ring[(first - k + sim.ringSize) % sim.ringSize];
    if (sim.active[i]) advance(state, i);
  }
  // With Atlas traffic, advance front to back so a following car sees
  // the actual space left by the leader, including a refused exit.
  // Stable index order resolves ties and preserves all historical races.
  const laneOrder = sim.lane.traffic?.order;
  if (laneOrder) laneOrder.length = 0;
  for (let i = 0; i < sim.n; i += 1) {
    if (sim.active[i] && sim.inPit[i] !== 0 && sim.P0[i] === sim.P[i] && sim.tau0[i] === sim.tau[i]) {
      sim.ahead[i] = -1;
      if (laneOrder) laneOrder.push(i);
      else advance(state, i);
    }
  }
  if (laneOrder && laneOrder.length) {
    const laneCars = sim.lane.cars;
    laneOrder.sort((i, j) => laneCars.s[j] - laneCars.s[i] || laneCars.enteredAt[i] - laneCars.enteredAt[j] || i - j);
    for (const i of laneOrder) {
      if (!sim.active[i]) continue;
      const previous = laneCars.s[i];
      advance(state, i);
      if (!sim.active[i] && state.cars[i].status === "retired") sim.lane.traffic.departed.push(previous);
    }
  }
  // INC-1 (§4.1): the cars out of control move by their own physics (off the ring), then the retired ones for the view.
  if (sim.crash) {
    const C = sim.crash;
    // A spin or wide triggered by checkpoints has already used this step on the road.
    for (let i = 0; i < sim.n; i += 1) {
      if (sim.active[i] && C.off[i] && C.t0[i] < sim.clock && sim.inPit[i] === 0) advance(state, i);
    }
    // A car retired at a checkpoint had moved already: a second step here made it jump up to 50 m.
    for (let i = 0; i < sim.n; i += 1) {
      if (!C.cos[i]) continue;
      if (C.moved[i]) C.moved[i] = 0;
      else cosmeticStep(state, i, pushEvent);
    }
  }
  sim.moving = false;
  // SIM-C3 (PIT-C2 handover, AUD-C7): the end of the painted exit line for the cars just out of the lane.
  const exitWatch = sim.lane.exitShare0;
  for (let i = 0; i < sim.n; i += 1) if (Number.isFinite(exitWatch[i]) && sim.lane.exitT0[i] < sim.clock) exitLineStep(state, i);
  // SIM-C2 (GS-04): the phases of the passes driven on a DRS straight, told when made (before they are settled).
  const firstPassEvent = state.events.length;
  if (sim.rules.year >= raceBalance.penalties.offences.yellowPass.from) judgeYellowPasses(state);
  straightPassStep(state);
  settleDuels(state);
  // OVT-1 (OVERTAKE-AI §5.4, §5.5, §5.6): the claims at their apex or exit are judged on the road, SIDE_BY_SIDE goes on -
  // before the passes are told, so a claim lost there is never told (nothing with every flag off).
  if (sim.ovt) defenceExitStep(state);
  // SIM-C3 (VIEW-09): the passes made on the road this step are told.
  passTellStep(state);
  confirmTeamSwaps(state, pushEvent);
  if (state.events.length > firstPassEvent) judgeYellowPasses(state, firstPassEvent);
  raceControl(state);
  // SIM-5: the safety car's phase changes once the field has moved (train grouped, lapped cars through, lights off).
  neutralAfter(state, pushEvent);
  mirrorNeutral(state);
  // SIM-4 (§1.7): the duel events of this step and every car's battle state (no roll, nothing the race reads).
  duelWatch(state);
  // SIM-2 (RF-SIM-07): sideways, inside the measured asphalt, nobody on top of anybody (lateral.js).
  stepLateral(sim, ROLE.NONE, physicsData.mistake, sim.balance.blueFlags.yieldShare);
  openingContacts(state);
  claimTouchStep(state);
  // A confirmed contact can retire a car or neutralise the field this step.
  battleStep(state);
  driveStep(state);
  if (sim.field) stepRaceField(state);
  approachStep(state);
  if (sim.cooling > 0) coolStep(state);
  sortOrder(state);
  state.clock = sim.clock;
  // Safety-car spells in race time, for the view and the timing.
  if (state.safetyCar && sim.scOpen && (Boolean(sim.scOpen.red) !== Boolean(state.safetyCar.red) ||
      sim.scOpen.virtual !== Boolean(state.safetyCar.virtual))) {
    // VSC to physical SC (or a red flag/restart) changes the applicable rules.
    // The old interval ends exactly where the new one begins.
    sim.scOpen.to = sim.clock - sim.dt;
    sim.scOpen = null;
  }
  if (state.safetyCar && !sim.scOpen) {
    sim.scOpen = { from: sim.clock - sim.dt, to: null, virtual: Boolean(state.safetyCar.virtual), ...(state.safetyCar.red ? { red: true } : {}) };
    state.safetyCarSpells.push(sim.scOpen);
  } else if (!state.safetyCar && sim.scOpen) {
    sim.scOpen.to = sim.clock;
    sim.scOpen = null;
  }

  let running = 0;
  for (let i = 0; i < sim.n; i += 1) if (sim.active[i]) running += 1;
  const guard = state.laps * state.race.baseLap * 4;
  if (running === 0 || sim.clock > guard) finishRace(state);
};

// ------------------------------------------- SIM-8: the step simulator for sessions

/**
 * SIM-8 (F1M24-GAMEPLAY §3.3 trafico-sesion; RF-WKD-02, RF-SIM-01, RF-SIM-06): run a step race's machinery for a
 * practice or qualifying session (engine/sessionSim/stepSession.js, SES-8). In "session" mode a car still moves
 * on the circuit's trace with its dirty air, tow, DRS zones, local yellows, its errors and the boxes that never
 * overlap (lateral.js), but there is no first-corner plan, no pit wall (pit entry is the session's own business),
 * no duel or switchback (nobody fights in a session), and at the line `onLine(state, i, lap, t)` decides: it
 * times the lap, plans the next one (beginSessionLap) and returns false to take the car off the road (garage).
 * Without `onLine` the race's own line runs. "race" puts everything back. No stream is drawn (RNF-05).
 */
export const setStepMode = (state, mode, { onLine = null } = {}) => {
  const sim = state._sim;
  sim.mode = mode === SIM_MODE.SESSION ? SIM_MODE.SESSION : SIM_MODE.RACE;
  sim.onLine = sim.mode === SIM_MODE.SESSION ? onLine : null;
  return state;
};

/**
 * SIM-8: car `i` starts lap `lap` of a session at time `t` with a lap budget of `budget` seconds (the session's
 * own, e.g. sessionSim qualifyingPaceOf: SRS 4.2 equivalence with the quick session). The trace, the wet sectors
 * and the driver's corners are set as for a race lap (the corners' noise on its own stream, as in a race); no
 * error, failure or offence is rolled here (the session rolls its own).
 * TYR-1 (RF-SIM-03, RF-WKD-03): `tyreTime` is the share of that budget that is the set's own loss of grip against a
 * new set of its compound (sessionSim/session.js lapTimeOf `tyreWearTime`: the trace the session runs on is the
 * best car's qualifying lap, on a new set), spent where grip limits the car (trackTables tyreSens) as in a race
 * lap: a worn set loses its time in the corners and out of the slow ones, a new one keeps the trace's shape.
 */
export const beginSessionLap = (state, i, lap, t, budget, tyreTime = 0) => {
  const sim = state._sim;
  sim.lapStart[i] = t;
  sim.lapFlags[i] = 0;
  const en = sim.en;
  en.lapFuel[i] = 0;
  en.lapDep[i] = 0;
  en.missed[i] = 0;
  en.lapHarv[i] = 0;
  en.ledgerKg[i] = 0;
  const drive = sim.drive;
  drive.debt[i] = 0;
  drive.allowance[i] = 0;
  drive.coastZone[i] = 0;
  drive.coasting[i] = 0;
  sim.budget[i] = Math.max(1, budget);
  // A session lap's budget is the session's own; the set's share of it goes by tyreSens (TYR-1), the rest by band.
  splitBudget(sim, i, Number.isFinite(tyreTime) ? tyreTime : 0, sim.budget[i]);
  wetLap(state, i, lap);
  driverLap(state, i);
  sim.t1Tau[i] = -1;
  sim.mistakeTau[i] = -1;
  sim.failTau[i] = -1;
  sim.limitsTau[i] = -1;
  sim.debrisTau[i] = -1;
  return state;
};

/**
 * SIM-8: a session's car goes on the road (out of the garage, at distance share `at` of the lap, `lat` metres off
 * the line) or comes off it (`on: false`, back in the garage). Its next lap is the session's to plan
 * (beginSessionLap). The race's lights are never run in session mode.
 */
export const setOnTrack = (state, i, { on = true, at = 0, lat = 0 } = {}) => {
  const sim = state._sim;
  sim.started = true;
  if (!on) {
    sim.active[i] = 0;
    sim.v[i] = 0;
    if (sim.duelOther[i] >= 0) endDuel(sim, i);
    return state;
  }
  const d = frac(at);
  sim.P[i] = sim.laps[i] + d;
  sim.P0[i] = sim.P[i];
  sim.tau[i] = tauAtD(sim.tables, d);
  sim.tau0[i] = sim.tau[i];
  sim.lat[i] = lat;
  sim.side.prev[i] = lat;
  sim.side.nV[i] = 0;
  sim.v[i] = 0;
  sim.inPit[i] = 0;
  sim.active[i] = 1;
  return state;
};

/** SIM-8: in a session, car `i` gives way (out- or in-lap) - the car behind it goes by as past a lapped car. */
export const setSessionYield = (state, i, on) => {
  state._sim.sessionYield[i] = on ? 1 : 0;
  return state;
};

/**
 * SIM-8: one fixed step of a session's traffic (the cars on the road, front to back as in a race step), then the
 * sideways step, the drive and the order. The session's own clock, flags and garage stay in sessionSim; no race
 * control, safety car or duel runs here.
 */
export const advanceField = (state) => {
  const sim = state._sim;
  if (sim.mode !== SIM_MODE.SESSION) {
    stepOnce(state);
    return state;
  }
  sim.clock += sim.dt;
  sim.steps += 1;
  buildRing(sim);
  const first = measureGaps(sim);
  blueFlagStep(state);
  for (let i = 0; i < sim.n; i += 1) {
    sim.P0[i] = sim.P[i];
    sim.tau0[i] = sim.tau[i];
  }
  // SIM-C2 (GS-06): the same rule of the corner bands for cars side by side in a session.
  alongsideStep(sim, ROLE);
  for (let k = 0; k < sim.ringSize; k += 1) {
    const i = sim.ring[(first - k + sim.ringSize) % sim.ringSize];
    if (sim.active[i]) advance(state, i);
  }
  stepLateral(sim, ROLE.NONE, physicsData.mistake, sim.balance.blueFlags.yieldShare);
  driveStep(state);
  sortOrder(state);
  state.clock = sim.clock;
  return state;
};

/** SIM-8 (F1M24-GAMEPLAY §3.2): one car's step, exported for the session mode (setStepMode). */
export { advance };

// ------------------------------------------------------------------ API

/** Run the race clock forward `seconds` (RF-CMD-04: the view picks ×1…×16 by how much it asks for). */
export const stepFor = (state, seconds) => {
  const sim = state._sim;
  sim.requested += seconds;
  const target = Math.floor(sim.requested / sim.dt + 1e-9);
  while (sim.steps < target && !state.finished) stepOnce(state);
  // SIM-3: after the flag the view may keep watching the cooldown laps (no result moves).
  while (sim.steps < target && state.finished && sim.cooling > 0) {
    sim.clock += sim.dt;
    sim.steps += 1;
    coolStep(state);
    state.clock = sim.clock;
  }
  return state;
};

/** Run until the next event the view should not miss (RF-CMD-04 "saltar al siguiente evento"). */
export const stepToNextEvent = (state, types = ["pass", "pit", "dnf", "sc", "vsc", "rain", "lead", "contact", "flag"]) => {
  const sim = state._sim;
  const from = state.events.length;
  while (!state.finished) {
    stepOnce(state);
    if (state.events.slice(from).some((event) => types.includes(event.type))) break;
  }
  sim.requested = sim.steps * sim.dt;
  return state;
};

/** Headless: the whole race (RNF-01). */
export const runStepToFinish = (state) => {
  const sim = state._sim;
  while (!state.finished) stepOnce(state);
  sim.requested = sim.steps * sim.dt;
  return state;
};

/** Fuel on board (kg: the ledger after this lap plus what the lap has not burnt yet), flow (kg/h), this lap's kg. */
const fuelSnapshot = (sim, car, i) => {
  const { en } = sim;
  const left = en.ledgerKg[i] - en.lapFuel[i];
  return { kg: Math.max(0, car.fuel * sim.kgPerLap + (left > 0 ? left : 0)), flowKgH: en.flow[i] * 3600, lapKg: en.lapFuel[i] };
};

/**
 * The store now (MJ and share of its window), deploy and harvest power (kW), clipping; null without a system.
 * HUD-PIT HP-0 (§7, contract with components/energyModel.js): `storeDeployKw` the store's own deploy power (`deployKw`
 * less the MGU-H's direct feed of 2014-2025, so full throttle with nothing out of the store reads 0), the 2026
 * overtake mode (`overtakeArmed` live, `overtakeActive` deploying), the store's size and the era's per-lap limits
 * (race-energy.json via ersSpecOf: `deployLimitMJ` null in 2026 - no per-lap deploy limit, FIA 2026 C5.2.8 - and
 * `harvestLimitMJ` with the overtake mode's extra while it is armed, as energyStepOf caps it). Read only.
 */
const energySnapshot = (sim, car, i) => {
  if (!sim.ers || car.battery === null || car.battery === undefined) return null;
  const { en, ers } = sim;
  const { spec } = ers;
  const armed = Boolean(car.overtakeArmed ?? car.overtakeActive);
  return {
    soc: en.soc[i],
    share: en.soc[i] / spec.storeMJ,
    deployKw: en.deployKw[i],
    storeDeployKw: en.storeKw[i],
    harvestKw: en.harvestKw[i],
    clipping: en.clip[i] === 1,
    lapDeploy: en.lapDep[i],
    lapHarvest: en.lapHarv[i],
    planned: en.planned[i],
    overtakeArmed: Boolean(car.overtakeArmed),
    overtakeActive: Boolean(car.overtakeActive),
    storeMJ: spec.storeMJ,
    deployLimitMJ: spec.deployPerLapMJ ?? null,
    harvestLimitMJ: spec.harvestPerLapMJ === null || spec.harvestPerLapMJ === undefined ? null : spec.harvestPerLapMJ + (armed ? spec.overtakeExtraHarvestMJ || 0 : 0),
  };
};

/**
 * HUD-PIT HP-0 (§7; RF-SIM-08, SRS §6.2): may car `i` use its moving wing now? `drsEligible` (2011-2025) is 1 when the
 * car is armed for the zone it is in (detected within the gap) or would be armed at the next detection point -
 * the engine's own rule (duel.js drsAllowed → rules.js drsOpen: laps before `fromLap`, a restart, a wet track,
 * the safety car, within `detectionGap` of a car ahead) - and never in the pit lane. `aeroAvailable` (2026) is 1
 * while straight mode may open (aero.js wingsOf: closed under SC/VSC/red flag when `neutralisedClosed`, and in the
 * pit lane). 0 in every season without them; the view only reads them. Read only.
 */
export const aeroFlagsOf = (state, i) => {
  const sim = state._sim;
  const aero = sim.aero;
  if (!aero || sim.active[i] === 0 || sim.cool[i]) return { drsEligible: 0, aeroAvailable: 0 };
  if (aero.active) {
    const neutral = Boolean(state.safetyCar) || Boolean(sim.red);
    const closed = (neutral && balanceData.activeAero.neutralisedClosed) || sim.inPit[i] !== 0;
    return { drsEligible: 0, aeroAvailable: closed ? 0 : 1 };
  }
  if (!aero.drs || sim.inPit[i] !== 0) return { drsEligible: 0, aeroAvailable: 0 };
  const armed = sim.drsOpen[i] > 0 || (sim.ahead[i] >= 0 && drsAllowed(state, sim.laps[i] + 1, sim.gapS[i]));
  return { drsEligible: armed ? 1 : 0, aeroAvailable: 0 };
};

/**
 * HUD-PIT HP-0 (§7; RF-SIM-12): car `i` in the pit lane - `laneS` its metres along the lane (lane.cars.s, as
 * laneStateOf), and while it stands in its box (phase STATIONARY) `stopT` the seconds since the stop began (pitStageOf's
 * `inStop`: after any double-stack queue) and `stopTotal` the stop's length (the box time less the queue: the crew's
 * work, a penalty served first and any hold for a car coming down the lane). Nulls elsewhere. Read only.
 */
export const pitClockOf = (state, i) => {
  const sim = state._sim;
  if (sim.inPit[i] === 0 || !sim.lane || !sim.lane.cars.prof[i]) return { laneS: null, stopT: null, stopTotal: null };
  const cars = sim.lane.cars;
  const laneS = cars.s[i];
  if (cars.phase[i] !== PHASE.STATIONARY) return { laneS, stopT: null, stopTotal: null };
  const tStop = cars.prof[i].tStop;
  const flow = cars.prof[i].flow;
  const inStop = sim.clock - cars.enteredAt[i] - tStop - (flow ? flow.delay : cars.queue[i]);
  return { laneS, stopT: Math.max(0, inStop), stopTotal: Math.max(0, cars.stopFor[i] - cars.queue[i]) };
};

/**
 * HUD-PIT HP-0 (§7; RF-SIM-12, RF-SIM-15): the plan of car `i`'s stop while it is in the pit lane with one - what
 * pitStop.js planStop drew at the pit entry (pitStopTime): `stages[]` with `start`/`duration` (the wheels' own
 * `wheels[]`), `mistake {stage, role, wheel, delay}` (the wheel the slowest corner when the wheels erred), `tyres`,
 * `refuelSec`, `wing` ("change" with a wing stage, else null), `compound` (fitted at this stop), `stationary` and
 * `events` = stopEvents(plan), the one source of the stop's one-shots for the sound and the pit-crew view. A
 * drive-through or stop-go has no crew work: null. Plain data, a fresh copy (the engine's plan is not exposed).
 */
export const stopPlanOf = (state, i) => {
  const sim = state._sim;
  if (sim.inPit[i] === 0 || !sim.lane || !sim.lane.cars.prof[i]) return null;
  const plan = sim.lane.cars.plan[i];
  if (!plan || !Array.isArray(plan.stages)) return null;
  const car = state.cars[i];
  const stages = plan.stages.map((stage) => ({ ...stage, ...(stage.wheels ? { wheels: stage.wheels.map((wheel) => ({ ...wheel })) } : {}) }));
  const wheelStage = stages.find((stage) => stage.stage === "wheels");
  const refuel = stages.find((stage) => stage.stage === "refuel");
  let mistake = null;
  if (plan.mistake) {
    let wheel = null;
    if (plan.mistake.stage === "wheels" && wheelStage && wheelStage.wheels) {
      const longest = wheelStage.wheels.reduce((best, corner) => (!best || corner.duration > best.duration ? corner : best), null);
      wheel = longest ? longest.wheel : null;
    }
    mistake = { stage: plan.mistake.stage, role: plan.mistake.role, wheel, delay: plan.mistake.delay };
  }
  return {
    stages,
    wheels: wheelStage && wheelStage.wheels ? wheelStage.wheels.map((wheel) => ({ ...wheel })) : [],
    mistake,
    tyres: Boolean(plan.tyresChanged),
    refuelSec: refuel ? refuel.duration : 0,
    wing: stages.some((stage) => stage.stage === "wing") ? "change" : null,
    compound: plan.tyresChanged ? sim.lane.cars.prof[i].flow?.booking?.decision.compound ?? car.compound : car.compound,
    stationary: plan.stationary,
    // RF-3D-04: the metre of the lane the car stops at (laneGeometry), so the TV and the crew know it from the entry.
    boxS: Number.isFinite(sim.lane.cars.boxS[i]) ? sim.lane.cars.boxS[i] : null,
    events: stopEvents(plan),
  };
};

/** Where every car is right now, for a live view that reads the step sim directly. */
export const snapshot = (state) => {
  const sim = state._sim;
  const cars = state.cars.map((car, i) => {
    // INC-1 (INCIDENTS §3.1): the incident's pose and state; a retired car moving for the view has its own place.
    const cv = sim.crash ? crashView(sim, i, car, lonOf(sim, i) === "LOCKUP") : null;
    const pose = cv && cv.pose;
    return {
    id: car.id,
    lap: sim.laps[i] + 1,
    // SIM-3: past the flag, the cooldown lap's pose (its own arrays).
    progress: pose ? pose.progress : sim.cool[i] ? sim.coolP[i] : sim.P[i],
    share: frac(pose ? pose.progress : sim.cool[i] ? sim.coolP[i] : sim.P[i]),
    lateral: pose ? pose.lateral : sim.cool[i] ? sim.coolLat[i] : sim.lat[i],
    // GS-07 / VIEW-08 (F1M24-CHINA §1.5): the racing line's offset from the centreline where the car is (metres, + right
    // of travel; engine/trackData.js positionAt, the view's own placement) and the car's distance from the centreline
    // (line + lateral), in every phase on the road - start, safety car and cooldown lap included; null in the pit lane.
    ...lineOf(sim, i),
    // SIM-FISICA §3.7: speed on the road (m/s), from the sim - the view no longer infers it.
    v: pose ? pose.v : sim.cool[i] ? sim.coolV[i] : sim.inPit[i] !== 0 && sim.lane.cars.prof[i] ? sim.lane.cars.v[i] : sim.v[i],
    inPit: sim.inPit[i] !== 0,
    // RF-SIM-12 (WP6/WP7): where in the pit lane, how fast, and the stage of the stop.
    pit: sim.inPit[i] !== 0 && sim.lane.cars.prof[i] ? { phase: PHASE_NAMES[sim.lane.cars.phase[i]], v: sim.lane.cars.v[i], stage: sim.lane.cars.stage[i] } : null,
    // SIM-C3 (PIT-C2 handover, §1.7 `pitStage`): `{name, t}` of the stop while the car stands in its box, else null.
    pitStage: pitStageOf(sim, i),
    status: car.status,
    position: car.position,
    duel: sim.duelRole[i],
    // RF-SIM-10: 1 while the blue flag is shown to this car (blueFlagStep).
    blueFlag: sim.blueShown[i] && sim.inPit[i] === 0 ? 1 : 0,
    // SIM-4 (F1M24-GAMEPLAY §1.7 `battle[i]`): "RUNNING" | "FOLLOWING" | "ATTACKING" | "DEFENDING" | "TRAIN".
    battle: battleOf(sim, i),
    // SIM-8 (SIM-FISICA §3.5): the car's fight - "CLAIM" | "SWITCHBACK" | "SQUEEZED", null out of one.
    fight: fightOf(sim, i),
    // SIM-C2 (F1M24-CHINA §2.2 GS-04 / VIEW-09): the phase of a pass with DRS on the straight, for the attacker -
    // "pullOut" | "alongside" | "ahead" (made, until the move is settled) - and null out of one.
    straightPass: straightPassOf(sim, i),
    // WP4: the lateral state ("racing", "attack-inside", "attack-outside", "defend", "alongside", "yield", "wide"; SIM-2:
    // "pit" in the lane, "pit-exit" back on the pit side of the road after it - F1M24-GAMEPLAY §1.7 lane[i]).
    lane: sim.inPit[i] !== 0 ? "pit" : LANE_NAMES[sim.latState[i]],
    // WP8: an error being paid ("lockup" | "wide" | "spin"), for the view.
    incident: sim.incident[i],
    // SIM-7 (F1M24-GAMEPLAY §1.7 `lon[i]`): "NORMAL" | "LOCKUP" | "SPIN" (race-physics.json mistake.kinds[].lon).
    lon: lonOf(sim, i),
    // SIM-7 (mistake.recovery.path): beyond the asphalt edge on `side` (+1 right, -1 left), going OUT or REJOINing.
    // INC-1: with the crash physics, beyond the painted edge in the episode (crash.js; already inside `lateral`).
    offTrack: cv && cv.offTrack !== undefined ? cv.offTrack : sim.offM[i] > 0 ? { metres: Math.round(sim.offM[i] * 100) / 100, side: sim.offSide[i], phase: sim.incident[i] ? "OUT" : "REJOIN" } : null,
    // SIM-7 (§1.7 `damage[i]`): front wing and floor as RF-DEV-08 states, a puncture, s a lap lost; null undamaged.
    // INC-1/INC-2 (INCIDENTS §3.1): `damage.states` the parts as integers 0-3 (dm in the trail).
    damage: damageWithStates(car, sim, i),
    // INC-1 (INCIDENTS §3.1): yaw against the road (rad, + nose right; 0 in NORMAL), motion (crash.js MOTION), surface,
    // tyre smoke / dust ({kind, rate}) and the share of power or grip left (limp).
    yaw: cv ? cv.yaw : 0,
    motion: cv ? limpMotionOf(sim, i, car, cv.motion) : 0,
    surface: cv ? cv.surface : 0,
    smoke: cv ? cv.smoke : { kind: 0, rate: 0 },
    limp: cv ? limpOf(sim, i, car, cv.limp) : 1,
    // INC-2 (§4.3): a punctured car on the road throws sparks from the rim (the view's flag).
    sparks: Boolean(car.puncture) && sim.active[i] === 1 && sim.inPit[i] === 0,
    // SIM-7: the driver's tactics and track-limits offences so far (HUD-7).
    tactics: car.tactics || null,
    trackLimits: car.trackLimits || 0,
    // RF-SIM-01 / RF-SIM-02 (powertrain.js): gear, rpm, throttle, brake, g, pitch, roll, front load share.
    ...driveSnapshot(sim.pt, sim.drive, i),
    // RF-SIM-04 / RF-SIM-05: the fuel on board (kg) and its flow, and the energy store (MJ, kW, clipping).
    fuel: fuelSnapshot(sim, car, i),
    energy: energySnapshot(sim, car, i),
    // SIM-6 (F1M24-GAMEPLAY §1.7 `tyreC[i]`): the tyre's surface and carcass in °C at this step.
    tyreC: { surface: Math.round(sim.heat.s[i] * 10) / 10, carcass: Math.round(sim.heat.c[i] * 10) / 10 },
    // SIM-3: on its cooldown lap after the flag (a ghost: no duels, no pit lane).
    cooldown: sim.cool[i] === 1,
    // SIM-C4 (F1M24-CHINA AUD-C9, §1.6; RF-SIM-10): the weave behind the safety car (m, + right), for the view to add to
    // `lateral` (safetyCar.js weaveOf; 0 elsewhere). The view only: the simulation's line, boxes and fuel stay as
    // they were (SRS 4.2, RNF-05); the engine tone behind the SC already moves through the corners (AUD-C9 test).
    // RF-3D-04: and the first three going over to the pit wall for the flag (approachStep).
    weave: weaveLatOf(state, i) + (sim.active[i] && !sim.cool[i] ? Math.round(sim.partyLat[i] * 1000) / 1000 : 0),
    // RF-SIM-08 / RF-SIM-05 (aero.js; contract with three/): rear flap `wingOpen` (DRS open or 2026 straight mode) and
    // front flap `frontWingOpen` (2026 straight mode only), 0 or 1; 0 in every season without either (SRS §6.2).
    ...wingsOf(sim, i, Math.min(sim.tables.M - 1, (frac(sim.tau[i]) * sim.tables.M) | 0), Boolean(state.safetyCar) || Boolean(sim.red)),
    // HUD-PIT HP-0 (§7): may the wing open now - `drsEligible` (2011-2025) / `aeroAvailable` (2026), 0 or 1 (aeroFlagsOf).
    ...aeroFlagsOf(state, i),
    // RF-SIM-01 / RF-SIM-02 / RF-3D-05 (steering.js; contract with three/): road-wheel and steering-wheel angle (rad,
    // + = right) from the path the car drives where it is, the era's ratio and lock; null in the pit lane.
    ...steerOf(sim, i, cv?.motion),
    };
  });
  // SIM-3 / F1M24-GAMEPLAY §1.7 `snapshot.start` (on the array, so `snapshot(state)[i]` stays per car).
  cars.start = startOf(state);
  // SIM-5 / F1M24-GAMEPLAY §1.7 `snapshot.sc` and `snapshot.vsc` (null without one).
  cars.sc = scSnapshot(state);
  cars.vsc = vscSnapshot(state);
  // SIM-7 danos-visibles: debris on the track, at its corner's apex (distance share `s`), for the view.
  cars.debris = activeDebris(state, sim.leaderLap).map((item) => ({ corner: item.corner, s: sim.cornerRange.get(item.corner)?.apex ?? null, until: item.until }));
  // F1M24-CHINA §1.5 «Spray» (SIM-C1 contract): the water the view and the sound read, never recomputed there.
  cars.weather = weatherOf(state);
  cars.spray = state.cars.map((car, i) => sprayOf(state, i));
  return cars;
};

/**
 * SIM-7 `damage` (damageOf: front wing and floor as RF-DEV-08 words, puncture, s a lap - what the HUD reads) plus, with
 * the crash physics, INCIDENTS §3.1's integer states in `states` {frontWing, rearWing, floor, susp[4], puncture[4]}
 * (packDamage packs them into the trail's `dm`); null on an undamaged car, as before.
 */
const STATE_INDEX = { perfect: 0, light: 1, heavy: 2, destroyed: 3 };
const damageWithStates = (car, sim, i) => {
  const parts = car.parts || null;
  let base = damageOf(car);
  // INC-2: a car whose only damage is one the quick mode does not know (bent suspension, sidepod, rear wing).
  if (!base && parts && anyDamage(parts)) base = { frontWing: "perfect", floor: "perfect", puncture: false, lossSecPerLap: Math.round(extraLossOf(parts) * 1000) / 1000 };
  if (!base || !sim.crash) return base;
  const states = parts
    ? { frontWing: parts.frontWing, rearWing: parts.rearWing, floor: parts.floor, sidepod: parts.sidepod, susp: parts.susp.slice(), puncture: parts.tyre.map((t) => t >= 3) }
    : { frontWing: STATE_INDEX[base.frontWing] || 0, rearWing: 0, floor: Math.min(2, STATE_INDEX[base.floor] || 0), susp: [0, 0, 0, 0], puncture: [false, false, Boolean(base.puncture), false] };
  return { ...base, states };
};

/** INC-2 (§3.1 motion 5): a car racing with a puncture or a broken suspension limps (LIMP) unless an episode drives it. */
const limpMotionOf = (sim, i, car, motion) => {
  if (motion !== 0 || !car.parts || sim.active[i] !== 1 || sim.inPit[i] !== 0) return motion;
  return car.puncture || (car.retireAtLine && sim.laps[i] + 1 >= car.retireAtLine) ? 5 : motion;
};

/** INC-2 (§3.1 limp): the share of its pace a limping car keeps - its delay's pace with a puncture, the suspension's. */
const limpOf = (sim, i, car, limp) => {
  if (limp < 1 || !car.parts || sim.active[i] !== 1) return limp;
  if (car.retireAtLine && sim.laps[i] + 1 >= car.retireAtLine) return RACE_DAMAGE.suspension.limpShare;
  if (car.puncture && sim.delay[i] > 0) return sim.balance.mistake.slowFactor;
  return limp;
};

/**
 * RF-SIM-01 / RF-SIM-02 (steering.js): `steerRoad` and `steerWheel` of car `i` - on the road (the cooldown lap's own
 * place and speed past the flag) from the curvature of its path at its share and lateral offset, the speed and the
 * error being paid; NO_STEER (both null) in the pit lane, out of the race once it started, or without the racing line's geometry.
 */
const steerOf = (sim, i, motion) => {
  if (!sim.steer || sim.inPit[i] !== 0 || !sim.side || !sim.side.track) return NO_STEER;
  const cool = sim.cool[i] === 1;
  // Before the lights every car is on the grid or on the formation lap (not yet `active`): steered like on the road.
  if (!cool && !sim.active[i] && sim.started) return NO_STEER;
  // RF-SIM-07: include the move out, the correction alongside and the return to the racing line.
  // Read only the bounded acceleration after separation. Never steer towards a speculative target.
  const lane = sim.latState[i];
  const moving = sim.started && !cool && !motion && !sim.incident[i] && lane !== LANE.PIT && lane !== LANE.PIT_EXIT;
  const extra = moving ? laneCurvature(sim.steer, sim.v[i], sim.side.smooth?.aL[i], sim.dt) : cool && sim.coolRoutine[i] ? laneCurvature(sim.steer, sim.coolV[i], sim.partyA[i], sim.dt) : 0;
  return steerSnapshotAt(sim.steer, sim.side.track, cool ? sim.coolP[i] : sim.P[i], cool ? sim.coolLat[i] : sim.lat[i], cool ? sim.coolV[i] : sim.v[i], sim.incident[i], extra);
};

/** SIM-C4 (AUD-C9): car `i`'s weave offset now (m, 3 decimals), 0 when nobody weaves. */
const weaveLatOf = (state, i) => {
  const weave = state._sim.active[i] ? weaveOf(state, i) : null;
  return weave ? Math.round(weave.lat * 1000) / 1000 : 0;
};

/** GS-07: `lineOffset` and `axisOffset` of car `i` for the snapshot (null in the pit lane). */
const lineOf = (sim, i) => {
  if (sim.inPit[i] !== 0 || !sim.side || !sim.side.track) return { lineOffset: null, axisOffset: null };
  const cool = sim.cool[i] === 1;
  const pose = positionAt(sim.side.track, cool ? sim.coolP[i] : sim.P[i], cool ? sim.coolLat[i] : sim.lat[i]);
  return { lineOffset: Math.round(pose.lineOffset * 1000) / 1000, axisOffset: Math.round(pose.axisOffset * 1000) / 1000 };
};

/**
 * F1M24-CHINA §1.5 «Spray» / §3.2 contract of SIM-C1 (RF-SIM-11): `snapshot.weather` - the state, the rain
 * rate (mm/h) and the water (mm) on the racing line, off it and per timing sector on the leader's lap - read
 * from engine/weather weatherSnapshot (nothing computed here); null without a weather model.
 */
const weatherOf = (state) => {
  const live = state._sim.field;
  if (live) return { state: STATES[live.state].id, rainRate: live.rainRate, waterMm: live.stats };
  const w = weatherSnapshot(state, state._sim.leaderLap);
  if (!w) return null;
  return { state: w.state, rainRate: w.rainMmPerHour, waterMm: { line: w.waterMm, off: w.offLineMm, sectors: w.sectorsMm } };
};

/**
 * F1M24-CHINA §1.5 «Spray» (RF-SIM-11): how much spray car `i` throws now, 0..1 - engine/weather's level of
 * the water under it (its sector on its lap). WX-C2 calibrates a pure `sprayAt` in engine/weather; this is
 * where it goes in then.
 * 0 in the pit lane, stopped, on the cooldown lap or on a dry track. The view and the sound only read it.
 */
const sprayOf = (state, i) => {
  const sim = state._sim;
  const weather = state.weather;
  if (!weather || !weather.water || sim.inPit[i] !== 0 || sim.cool[i] || !sim.active[i] || !(sim.v[i] > 0)) return 0;
  if (sim.field) return sprayLevelOf(contactDepth(sim, i), state.year);
  const k = Math.min(Math.max(0, sim.laps[i] + 1), weather.water.length - 1);
  const sectors = weather.sectors && weather.sectors[k];
  const h = sectors ? sectors[sim.tables.sectorOf[Math.min(sim.tables.M - 1, (frac(sim.tau[i]) * sim.tables.M) | 0)]] ?? weather.water[k] : weather.water[k];
  return Math.round(sprayLevelOf(h) * 1000) / 1000;
};

/**
 * F1M24-CHINA §1.5 (contracts of wave 1, SIM-C1 declares them): the race-control messages the engine emits as
 * events `{type: "control", kind, lap, t, sector?, reason?}`. "drsEnabled" `{lap}` and "drsDisabled" `{reason}`
 * (GS-08, engine/rules.js drsOpen); the wet chain "climaticChange", "wetTrack", "slippery" (by sector) and
 * "lowGrip", with the thresholds of race-sim.json raceControl.wet (GS-12, SIM-C4), and the wet start's
 * "startBehindSc", "standingStart" and "rollingStart" (FIA 2024 arts. 49, 51, 52; engine/rules.js WET_CONTROL).
 * SIM-C4 emits them in both modes (race.js wetControlStep / drsControlStep at the start of each leader's lap,
 * createRace for the grid, safetyCar.js / race.js for the release); the HUD and the sound only read them.
 */
export const CONTROL_KINDS = Object.freeze(["drsEnabled", "drsDisabled", "climaticChange", "wetTrack", "slippery", "lowGrip", "startBehindSc", "standingStart", "rollingStart"]);

/** SIM-7: the longitudinal state of car `i` for the view (F1M24-GAMEPLAY §1.7 `lon[i]`). */
const lonOf = (sim, i) => {
  const kind = sim.incident[i];
  if (!kind) return "NORMAL";
  if (sim.clock < sim.lonUntil[i]) return "LOCKUP";
  const how = physicsData.mistake.kinds[kind];
  return how ? how.lon : "NORMAL";
};

/**
 * RF-SIM-11: the weather now, on the leader's lap, for the view (rain visuals) and the sound
 * agent (rain ambience): state, rain, water on and off the line per sector, spray, track
 * temperature, rubber (engine/weather weatherSnapshot).
 */
export const weatherNow = (state) => {
  const report = weatherSnapshot(state, state._sim ? state._sim.leaderLap : state.lap);
  return state._sim?.field ? fieldReport(state._sim.field, report) : report;
};

/**
 * The state as the UI and career read it (classificationOf, completeRace, raceClock): the
 * same object without the simulator's internals.
 */
export const toRaceState = (state) => {
  const { _sim, _stream, _control, _neutral, _calls, ...rest } = state;
  return rest;
};

// ------------------------------------------------------------- commands

const indexOf = (state, carId) => state.cars.findIndex((car) => car.id === carId);

/**
 * RF-CMD-01: the quick mode's setters, with the pace change felt from now on rather than
 * from the next line (the rest of the lap's budget moves by the change).
 */
const retimed = (state, carId, apply, termOf) => {
  const i = indexOf(state, carId);
  if (i < 0) return state;
  const car = state.cars[i];
  const before = termOf(car);
  apply();
  const delta = termOf(car) - before;
  if (delta && state._sim && state._sim.started && car.status === "running") {
    state._sim.budget[i] = Math.max(1, state._sim.budget[i] + delta);
    car.expected = (car.expected ?? 0) + delta;
  }
  return state;
};

// A battle can start and end between two timing lines. Re-plan the remaining
// deployment cells only when the effective mode actually changes. Do not
// refill the store, repeat the lap allowance or change the driver's ERS dial.
const syncBattleEnergy = (state, i, previous) => {
  const sim = state._sim;
  const car = state.cars[i];
  if (!car.tacticPins || !sim?.started || !sim.ers || car.battery == null || !sim.active[i]) return;
  const battery = 100 * sim.en.soc[i] / sim.ers.spec.storeMJ;
  const rear = sim.behind[i];
  const gapAhead = car.paceContext?.ahead ? sim.gapS[i] : null;
  const gapBehind = car.paceContext?.behind && rear >= 0 ? sim.gapS[rear] : null;
  const mode = car.paceContext?.reason === "neutral" ? car.ersMode : battleAssistModeOf(sim.rules, {
    tactics: car.tactics, ersMode: car.ersMode, gapAhead, gapBehind, battery,
  });
  car.ersLap = mode === car.ersMode ? null : mode;
  if (mode === previous) return;
  const { time } = energyStep({ rules: sim.rules, mode, battery, gapAhead });
  const delta = time - sim.en.eTime[i];
  sim.budget[i] = Math.max(1, sim.budget[i] + delta);
  car.expected = (car.expected ?? 0) + delta;
  sim.en.missed[i] = 0;
  planEnergy(state, i, battery, time);
};

const applyPaceOrder = (state, carId, apply) => {
  const i = indexOf(state, carId);
  if (i < 0) return state;
  const car = state.cars[i];
  const previous = car.ersLap || car.ersMode;
  retimed(state, carId, apply, (driver) => modeEffect(driver.mode).time + tacticTime(driver, state.race.baseLap));
  syncBattleEnergy(state, i, previous);
  return state;
};

export const setMode = (state, carId, mode) => applyPaceOrder(state, carId, () => quickSetMode(state, carId, mode));
export const followPace = (state, carId, key) => applyPaceOrder(state, carId, () => quickFollowPace(state, carId, key));
export const setMix = (state, carId, mix) => retimed(state, carId, () => quickSetMix(state, carId, mix), (car) => mixEffect(car.fuelMode).time);
/** RF-CMD-01 (engine/turboBoost.js): the turbo boost of 1977-1988, felt from now on like the fuel mixture. */
export const setBoost = (state, carId, level) => retimed(state, carId, () => quickSetBoost(state, carId, level), (car) => boostOfCar(state, car).time);
/** RF-CMD-01 energy mode (race.js setErs, era-checked): the lap time it is worth on a charged battery (race.js energyStep); 2026's overtake mode is run by distance. */
export const setErs = (state, carId, mode) => {
  if (state.cars[indexOf(state, carId)]?.tacticPins) return applyPaceOrder(state, carId, () => quickSetErs(state, carId, mode));
  const termOf = (car) => (car.battery === null || car.battery === undefined ? 0 : energyStep({ rules: stateRules(state), mode: car.ersMode, battery: 100, gapAhead: null }).time);
  const i = indexOf(state, carId);
  const before = i >= 0 ? termOf(state.cars[i]) : 0;
  retimed(state, carId, () => quickSetErs(state, carId, mode), termOf);
  // The rest of the lap deploys by the new mode, from what the store holds now (RF-SIM-05).
  const sim = state._sim;
  if (i >= 0 && sim && sim.started && sim.ers && state.cars[i].status === "running") {
    const car = state.cars[i];
    const held = (sim.en.soc[i] / sim.ers.spec.storeMJ) * 100;
    planEnergy(state, i, sim.ers.kers ? car.battery : held, sim.en.eTime[i] + termOf(car) - before);
  }
  return state;
};
/** RF-CMD-01 (race.js setAuto): a part of a player's car back to its automatic engineer, from the car's next line. */
export const setAuto = (state, carId, part, on) => applyPaceOrder(state, carId, () => quickSetAuto(state, carId, part, on));
export const requestPit = (state, carId, compound, options) => quickRequestPit(state, carId, compound, options);
/** RF-CMD-02: the next planned stop a lap later, or not at all (read at pit entry, so it holds until the car gets there). */
export const delayStop = (state, carId) => quickDelayStop(state, carId);
export const skipStop = (state, carId) => quickSkipStop(state, carId);
export const cancelPit = (state, carId) => quickCancelPit(state, carId);
export const setTeamOrder = (state, teamId, order) => quickSetTeamOrder(state, teamId, order);

/** RF-CMD-01 defence style: "holdCarBehind", "block" or "holdRacingLine". */
export const setDefence = quickSetDefence;
export const setOvertakeRisk = quickSetOvertakeRisk;

export const setTactics = (state, carId, tactics) => applyPaceOrder(state, carId, () => quickSetTactics(state, carId, tactics));

export const DEFENCE_KEYS = Object.keys(balanceData.defence.styles);
export const RISK_KEYS = Object.keys(balanceData.risk.levels);
