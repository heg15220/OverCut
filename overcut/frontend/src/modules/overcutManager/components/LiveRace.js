/**
 * The race, live from the pit wall.
 *
 * Two ways in. A live Sunday (`args`, career.weekendRaceArgs) is a step race
 * (engine/sim, RF-SIM-01) run in the race worker (SRS 4, engine/worker): every
 * animation frame the view asks the engine for `dt × speed` seconds of race
 * (RF-CMD-04: ×1, ×2, ×4, ×8, ×16) a little ahead of the pictures, and draws every car
 * between the per-step positions the worker sends back (raceClock.liveCarAt), so passes,
 * duels and the safety car happen on the road. A finished or quick-mode race (`state`)
 * is replayed from its lap history (raceClock.carAt), as before.
 *
 * On top sit the cameras (the whole map, the overhead camera locked to a driver, or a
 * TV director hunting for fights; RNF-09: the 2D map and the timing tower work without
 * 3D), a timing tower read at the line, and the pit wall: pace, fuel mixture, battery,
 * defence and overtaking risk for each car, the stop calls and team orders (RF-CMD-01/02,
 * the era's orders from rules.commandsFor), the engineer on the radio and the commentary.
 *
 * Playback (HUD-1 of F1M24-GAMEPLAY): one 1-16 scale and the starting speed from
 * data/balance/live-view.json; auto-speed (useAutoSpeed) drops it when your car pits, retires
 * or fights, under the safety car, the red flag and the chequered flag, and gives it back;
 * an open dialog pauses the clock. The view (map, TV, camera) is picked apart from the
 * camera; in the camera view the director never cuts, and the car arrows step through the
 * tower by position. None of it touches the engine (RNF-05).
 *
 * Tower and director (HUD-2): the tower's modes from data/balance/hud.json (interval,
 * leader, tyres, tyre %, last lap, sectors when the engine times them, stops), row tags for
 * incidents, out and in laps and the flag, and a header tinted by the flag with its words -
 * a yellow says its sector. The TV follows the car you pick in the tower or on the map
 * (components/director/directorState, CAM-1); "follow the action" is broadcast.json's.
 *
 * Banners, panel and stop (HUD-3): one event banner at a time over the picture (passes,
 * incidents, the fastest lap, DRS by the era's rule, laps to go; hudBanners.js), each of your
 * cars' panel in tabs with its units (status, tactics, telemetry, pit), the pit dialog
 * (PitDialog: engine/sim/pitLane.js previewPit) that holds the session while it is open, and
 * the pit widget (pitTimer.js) reading the engine's pit phase. All from hud.json.
 *
 * Start, finish, replays and conditions (HUD-4): a live race asks the engine for its PRE_START
 * (SIM-3, live-view.json start) and the lights are the engine's own - its grid, light and
 * lights-out events on the procedure clock, the wait drawn with the race's seed (startLights.js;
 * the quick replay shows the era's procedure with the same seeded wait). The HUD comes back
 * hud.json start.hudDelaySec after lights out. Each car's flag is its `finished` event (the tower's
 * chequered tag, your panel folded to its result), and the view hands the race back
 * live-view.json finish after the last car. Replays (CAM-3's replayBuffer and ReplayOverlay) are
 * queued by broadcast.json replay.triggers on TV and asked for from a banner; while one runs the race
 * clock stands still (pauseOn replay). The conditions strip reads the engine: local start time from
 * the pack or the circuit's climate, air, water in mm and rubber (hudConditions.js).
 *
 * Safety car and VSC (HUD-5, sc-pose-from-sim; hudSafetyCar.js, hud.json sc): the safety car on the 2D map
 * is where the engine puts it (§1.7 snapshot.sc, raceClock.liveSafetyCarAt) and nowhere else - no more
 * 90 m ahead of the leader; the flag says its phase, a banner says when it comes in this lap (the engine's
 * IN_THIS_LAP, or its own count of the spell), another when race control ends the VSC, and your cards
 * show each car's VSC delta (snapshot.vsc.deltaSec). Only in the eras that have them (rules.raceControl).
 *
 * Tyre in °C (HUD-6, driver-panel-units; tyreTempHud.js, hud.json driverPanel.tyreTemp): when the engine sends
 * each car's tyreC {surface, carcass} (§1.7, SIM-6) your panel shows it in °C with its trend on the race clock
 * and the warning against the compound's window (race-tyres.json windowC, or the engine's own); without it,
 * the 0..1 meter on the engine's window as before - no conversion is invented (§1.5).
 *
 * Tactics and damage (HUD-7, tacticas and danos-visibles; tacticsHud.js, hud.json driverPanel.tactics/damage): the
 * tactics tab offers what the era's commandsFor allows and the engine behind the view takes (the worker's COMMANDS,
 * race.js's exports in the quick mode): defence and overtaking risk, and avoid kerbs, clean air and the battle
 * energy assist (only with KERS or ERS) through setTactics once SIM-7 has it. Your card shows the car's damage in
 * words with its loss a lap (§1.7 damage, or the engine's own front-wing loss and puncture before SIM-7) and when to
 * change the nose, at the engine's own repair threshold.
 *
 * Continuity and zones (HUD-C1 of F1M24-CHINA: GS-01, VIEW-01, AUD-C1): the clock has a mode - live, replay
 * or seek (raceClock.clockModeOf) - and in live it only runs forward (nextLiveTau) and no car is drawn
 * further from where it was the frame before than its speed allows (raceClock.createContinuity,
 * live-view.json continuity): only a skip (seek) moves a car at once. On a big enough window the HUD sits in
 * zones over the picture (hudLayout.js, hud.json layout): tower top left, playback on one row top centre,
 * conditions top right, map bottom right with the radio on demand, your cards along the bottom folding to
 * one line, and an immersive live mode over the site header and the GP stepper (HudZones.js). The sound
 * gets the playback speed in every frame (audio.frame speed; its fast-forward mix is AUD-C-1's).
 *
 * Tower, selector, pit and radio (HUD-C2 of F1M24-CHINA: VIEW-16, VIEW-14, VIEW-17, GS-15 the menu, AUD-C3): the tower
 * header counts the last laps down (hud.json lapCountdown, instead of the laps-to-go banners), the sectors mode times a
 * step race at the sector lines on the engine's trace (tower.stepSectorClock), the minimap draws the DRS zones only in
 * the eras with DRS, and the pit widget shows the stop's steps by the engine's phase with the dialog's line-to-line
 * estimate (previewPit). The camera ring comes by era from cameras.json in broadcast.json's order, holding the mirror
 * key shows the rear T-cam until it is released, a new car to follow keeps the camera, and the optional map in fast
 * forward gives the camera back when the speed drops (live-view.json views.ring/mirror, fastForward). The radio
 * messages go to the sound with the side of their card.
 *
 * Start and race control in the wet (HUD-C3 of F1M24-CHINA: VIEW-10 and GS-12, the HUD parts): the HUD is hidden
 * with the lights and fades in after lights out on the race clock, from the engine's start (hud.json start
 * hiddenPhases, hudDelaySec, fadeSec; hudStart.js). Race control's messages are the engine's `control` events -
 * the wet chain (change in conditions, wet track, slippery by sector, low grip) and DRS enabled/disabled with its
 * reason - shown as banners in the engine's order and, what still holds, in the conditions header
 * (hudRaceControl.js); with no such events nothing is said, and the view's own DRS rule speaks only until the
 * engine does. The rubber shows the engine's five bands with word and tone. The sound gets snapshot.weather, the
 * spray by car, each car's compound, the replay's phase and the safety car; Race3D gets the safety car, the
 * director's shot on TV, the session, the weather, the spray and the camera bus (hooks of AUD-C-3/4, CAM-C3,
 * LOOK-C3/C4).
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  cancelPit, commandsFor, delayStop, energyEra, requestPit, rulesOf, runToFinish, setBoost, setErs, setMix, setMode, setTeamOrder, skipStop,
  stepLap,
} from "../engine/race";
import * as RACE from "../engine/race";
import { COMMANDS as STEP_COMMANDS } from "../engine/worker/raceSession";
import { applyTick, createRaceClient, mirrorOf } from "../engine/worker/raceClient";
import { circuitFor } from "../engine/venue";
import { useManager } from "./context";
import { Segmented, Tyre } from "./atoms";
import { EventBanner, HudMiniMap, PitTimer, PlaybackBar, SectorBars, SpeedCallout, StatusStrip, TimingTower } from "./Broadcast";
import RadioChat, { radioOrderText, useRadioDetails } from "./RadioChat";
import { mirrorTyreC } from "./tyreTempHud";
import { createBannerQueue, currentBanner, dismissBanner, drsBanners, drsCalls, eventBanners, lapCallouts, offerBanners, offerReplay } from "./hudBanners";
import { createPitClock, setPitEstimate, stepPitClock } from "./pitTimer";
import PitDialog, { pitEstimateOf } from "./PitDialog";
import { engineSupports, mirrorDamage } from "./tacticsHud";
import DriverCard, { pitFuelDefault, pitFuelLeast } from "./DriverCard";
import { createCardRadio, mirrorBattle, pitCardOf, radioOf, sayOrder } from "./driverCardModel";
import { tvShotOf } from "./tvDirector";
import { PACING } from "../three/cutPacing";
import BROADCAST_DATA from "../data/balance/broadcast.json";
import { countdownReplacesBanners, createSectorClock, hasSectorTimes, incidentOf, lapCountdownOf, lapSectorsOf, lastLapOf, raceInLap, raceOutLap, sectorClockBest, sectorClockSectors, stepSectorClock, stopsOf, towerModeName, towerModesFor, yellowFlag } from "./tower";
import { HUD, LIVE_VIEW, cameraModeOf, cameraName, cameraOnFocus, cameraRingOf, cameraSegmentOf, createFastForward, cycle, defaultCameraOf, defaultSpeedOf, defaultViewOf, engineChunk, fastForwardStep, isMirrorKey, mirrorCameraOf, pickViewDuringFastForward, radioForAudio, raceTriggers, rateOf, reasonText, segmentName, speedsOf, stepCar, viewName, viewsOf } from "./playback";
import useAutoSpeed from "./useAutoSpeed";
import { IconFastForward, IconFlag, IconHeadset, IconBattle, IconLock, IconShuffle, IconRadio } from "./icons";
import { createTowerTiming, lifePercent, observeTyres, tyresAt } from "./raceReadouts";
import { IconLap, IconNextEvent } from "./icons";
import "./styles/weekend.css";
import { STATUS, commentary, duelEvent, lapTime, t } from "./texts";
import RaceStage from "./RaceStage";
import { canRender3D } from "../three/support";
import { useRaceAudio } from "../three/audio";
import SoundControl from "../three/audio/SoundControl";

import { battlesIn, carAt, clockModeOf, computedUntil, createContinuity, eventTime, leaderLap, liveCarAt, liveSafetyCarAt, liveSafetyCarWindows, liveVscAt, liveYellowsAt, nextLiveTau, raceEndTime, safetyCarWindows, standingsAt } from "./raceClock";
import { ImmersiveHost, ImmersiveToggle, useHudShell } from "./HudZones";
import { cardOpenOf, foldKeyOf, hudZonesOf, towerRowsShown, zoneStyleOf } from "./hudLayout";
import { SC_HUD, scInThisLap, scMapPose, scPhaseLabel, scPhaseOf, vscDeltaOf, vscEnding } from "./hudSafetyCar";
import { lightsOutOf, procedureLimit, replayTimelineOf, startProcedureOf, startStateAt, startTimelineOf } from "./startLights";
import { clockLabel, frameWeatherOf, raceConditionsOf, raceStartOf } from "./hudConditions";
import { controlBanners, engineHasDrsControl, raceControlLabel, raceControlState } from "./hudRaceControl";
import { hudOpacityOf } from "./hudStart";
import { incidentReplayConfig } from "./director/incidentSequence";
import { REPLAY, createReplayQueue, enqueueReplay, nextReplay, planReplay, replayFrameAt, replayPoseAt } from "./replay/replayBuffer";
import { createReplayArchive, hasAction } from "./replay/replayArchive";
import ReplayOverlay from "./replay/ReplayOverlay";
import WeatherRadar from "./WeatherRadar";
import { useRainChance } from "./useRainChance";
import { useWeatherOutlook } from "./weatherOutlook";
import { weatherAheadOf } from "../three/lighting/transition";
import { BattleGraphic, LowerThird, RadioPlate, TelemetryBand, chipWords, useTelemetryBus } from "./BroadcastHud";
import FlagBanner from "./FlagBanner";
import { flagBannerOf } from "./flagBannerModel";
import { carAtPose, damageMapOf, incidentRadioOf, mirrorIncident, rowMarkOf } from "./incidentModel";
import { radioLine, worded } from "./radioLines";
import { createDriverChannel, teamCalls } from "./driverRadio";
import { useDriverVoice } from "./useDriverVoice";
import driverRadioConfig from "../data/balance/driver-radio.json";
import { soberRace } from "../engine/celebration";
import { installHudPreview, previewCar, previewCountdown, previewEvents, previewFrame } from "./hudPreview";
import { BROADCAST, battleTrendOf, broadcastViewOf, lapClockOf, radioNowOf, rpmScaleOf, showsIn, telemetryFrameOf } from "./broadcastModel";
// HUD-R2: the pit-board skin of the zoned HUD, last so it dresses what the blocks' own sheets lay out.
import { onboardHidden, useOnboardHud } from "./onboardHud";
import "./styles/hudR2.css";
import "./styles/liveInstruments.css";
import "./styles/raceControls.css";
import { RaceBreak, useRaceBreak } from "./RaceBreak";
import RaceDock from "./RaceDock";
import "./styles/raceViewport.css";

// three.js is only fetched when a race is watched in 3D, so the rest of OverCut stays light.
import CircuitLoading, { CircuitScene, useCircuitView } from "./CircuitLoading";

/** Overhead camera widths, in metres of track across the screen. */
const ZOOMS = [70, 130, 280];

/** HUD-4: the replay a banner asks for, by banner kind (ReplayOverlay labels them; the rest say "Replay"). */
const BANNER_REPLAY = { pass: "pass", mistake: "mistake", contact: "contact", investigation: "contact", penalty: "contact", fastest: "fastest", crash: "incident", damage: "incident", failure: "incident", dnf: "incident" };
/** INC-6: an incident's replay is cut as broadcast.json sequences.incident.replay says (high angles, no onboard). */
const INCIDENT_REPLAY = incidentReplayConfig();

/** Three-letter timing code from the surname ("Nelson Piquet Jr." is PIQ, not JR.). */
const code = (name = "") => {
  const parts = name.split(" ").filter((part) => part && !/^(jr|sr|ii|iii)\.?$/i.test(part));
  return (parts[parts.length - 1] || name).replace(/[^\p{L}]/gu, "").slice(0, 3).toUpperCase();
};

/** Events the feed shows: everything at the front, everything about you, every race-control call. */
const worthTelling = (event, carsById, positions) => {
  if (event.tia) return true;
  if (["sc", "vsc", "sc-in", "rain", "drying", "flag", "lead", "yellow", "red", "restart"].includes(event.type)) return true;
  const car = carsById[event.carId];
  const other = carsById[event.otherId];
  if (car?.isUser || other?.isUser) return true;
  if (["dnf", "contact", "penalty", "investigation", "grid-penalty"].includes(event.type)) return true;
  if (event.type === "pass") return (positions[event.otherId] ?? 99) <= 8;
  if (event.type === "mistake") return event.kind === "spin" || (positions[event.carId] ?? 99) <= 5;
  return event.type === "fastest" && event.lap > 5;
};

const unwrap = (from, to) => {
  let target = to;
  while (target - from > Math.PI) target -= Math.PI * 2;
  while (target - from < -Math.PI) target += Math.PI * 2;
  return target;
};

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** Seconds of the day as hh:mm:ss, for the broadcast clock (hudConditions.clockLabel). */
export const clockOf = clockLabel;

/** Feed lines worth a second look: race control and retirements. */
const ALERTS = ["sc", "vsc", "sc-in", "red", "restart", "dnf", "contact", "penalty", "investigation", "rain"];

/** RF-CMD-04 "saltar al siguiente evento": what the skip button stops at (live-view.json nextEvent.race). */
const NEXT_TYPES = LIVE_VIEW.nextEvent.race;

// ------------------------------------------------------------------ sources

/**
 * HUD-7: race.js orders the quick mode may have (SIM-7 tacticas: defence, overtaking risk and setTactics in both
 * modes). Read by name so the view builds before they exist; absent = not offered.
 */
const OPTIONAL_QUICK = ["setTactics", "setDefence", "setOvertakeRisk"];

/** The quick-mode orders by name (race.js setters), for a replayed quick race. */
const QUICK_COMMANDS = {
  setMode,
  setStrategy: RACE.setStrategy,
  setMix,
  setErs,
  // HUD-PIT HP-2 (§3.1, §3.4): the turbo boost of 1977-1988 (race.js setBoost: a turbo car and a level of the year only);
  // the card offers it from commandsFor(rules, car).boost, never by years.
  setBoost,
  // RF-CMD-01: a part of a player's car back to its automatic engineer (race.js setAuto).
  setAuto: RACE.setAuto,
  setPenaltyHold: RACE.setPenaltyHold,
  requestPit,
  cancelPit,
  delayStop,
  skipStop,
  setTeamOrder,
  ...Object.fromEntries(OPTIONAL_QUICK.map((name) => [name, RACE[name]]).filter(([, fn]) => typeof fn === "function")),
};

/**
 * A quick-mode race (race.js), run lap by lap just ahead of the pictures and replayed
 * from its line crossings (raceClock.carAt).
 */
const quickSource = (state) => {
  const circuit = circuitFor(state.race, state.year);
  const lapRef = state.race.baseLap;
  const times = new Map();
  const advanceLap = () => {
    stepLap(state);
    observeTyres(state.cars, false);
  };
  observeTyres(state.cars, false);
  const ensure = (tau) => {
    if (state.lap === 0) advanceLap();
    let guard = 0;
    while (!state.finished && tau >= computedUntil(state) && guard < 60) {
      advanceLap();
      guard += 1;
    }
  };
  ensure(0);
  const leaderOf = (tau) => standingsAt(state.cars, tau, circuit, lapRef).find((row) => !row.out);
  const timeOf = (event, leaderId) => {
    if (!times.has(event)) times.set(event, eventTime(event, Object.fromEntries(state.cars.map((car) => [car.id, car])), circuit, leaderId));
    return times.get(event);
  };
  // HUD-4: the quick mode has no PRE_START; the view shows the era's procedure with the race's seeded wait.
  const startTimeline = replayTimelineOf({ rules: rulesOf(state.era, state.year), seed: state.seed ?? `${state.year}` });
  const source = {
    kind: "quick",
    driverChannel: createDriverChannel(),
    current: state,
    circuit,
    lapRef,
    steps: false,
    limit: (tau) => tau,
    advance: (tau) => ensure(tau),
    timeline: () => startTimeline,
    procedureLimit: (wanted) => procedureLimit(startTimeline, wanted),
    advancePre: () => {},
    raceBegins: () => {},
    liveStart: () => null,
    rows: (tau) => standingsAt(state.cars, tau, circuit, lapRef),
    sample: (car, tau) => carAt(car, tau, circuit, lapRef),
    eventTime: (event, leaderId) => timeOf(event, leaderId),
    radioTime: (message) => message.token ? message.at : state.cars.find((car) => car.id === message.carId)?.history?.[message.lap - 1]?.end ?? Infinity,
    scWindows: (leaderId) => safetyCarWindows(state.events, Object.fromEntries(state.cars.map((car) => [car.id, car])), circuit, leaderId),
    duels: () => [],
    yellows: () => [],
    // HUD-5: the quick mode places no safety car and times no VSC delta (§1.7: absent, the view draws nothing).
    safetyCar: () => null,
    vsc: () => null,
    engineSafetyCar: () => ({ sc: null, lap: null, tolerance: 1e-6 }),
    command: (name, ...args) => QUICK_COMMANDS[name]?.(state, ...args),
    supports: engineSupports(QUICK_COMMANDS),
    next: (tau) => {
      for (let guard = 0; guard < 80; guard += 1) {
        ensure(tau);
        const leader = leaderOf(tau)?.car.id;
        const ahead = state.events.filter((event) => NEXT_TYPES.includes(event.type)).map((event) => timeOf(event, leader)).filter((time) => time > tau + 0.05);
        if (ahead.length) {
          source.jump(Math.min(...ahead));
          return;
        }
        if (state.finished) break;
        advanceLap();
      }
      source.jump(raceEndTime(state) + 0.01);
    },
    oneLap: (tau) => {
      ensure(tau);
      const lead = leaderOf(tau);
      const entry = lead?.car.history?.[lead.completed];
      source.jump(entry ? entry.end + 0.01 : raceEndTime(state));
      ensure(entry ? entry.end + 0.01 : raceEndTime(state));
    },
    toFlag: () => {
      runToFinish(state);
      source.jump(raceEndTime(state) + 0.01);
    },
    finalState: () => state,
    jump: () => {},
  };
  return source;
};

/**
 * A step race behind the race worker: the view's mirror of it (raceClient), a clock
 * that never runs ahead of the engine, and requests sized so the engine stays a little
 * ahead of the pictures at every speed.
 */
const stepSource = (client, mirror) => {
  const circuit = circuitFor(mirror.race, mirror.year);
  const lapRef = mirror.race.baseLap;
  const pose = (car, tau) => liveCarAt(mirror, car, tau, circuit, lapRef);
  const jumps = new Map();
  // Register the skip before sending: the in-thread engine replies synchronously.
  const awaitJump = (kind, send) => {
    jumps.set(client.upcomingId, kind);
    send();
  };
  // HUD-4: the engine's PRE_START events (SIM-3), read again only when new events arrive.
  let timelineAt = -1;
  let timeline = [];
  const startTimeline = () => {
    if (timelineAt !== mirror.events.length) {
      timelineAt = mirror.events.length;
      timeline = startTimelineOf(mirror.events);
    }
    return timeline;
  };
  const source = {
    kind: client.kind,
    driverChannel: createDriverChannel(),
    current: mirror,
    circuit,
    lapRef,
    steps: true,
    requested: 0,
    final: null,
    // The pictures wait for the engine (never draw a race that is not computed yet). PISTA-FLUIDA PF-4 (a): one step
    // behind it, so the snapshot after the one ahead of the pictures is there and the curve through them
    // (raceClock.easedProgress / easedLateral) never changes under a car already drawn.
    limit: (tau) => (mirror.finished ? tau : Math.min(tau, mirror.clock - (mirror.dt || 0))),
    advance: (tau, speed) => {
      if (mirror.finished || client.busy || jumps.size) return;
      // Ask for a chunk of race once less than half a chunk is left ahead of the clock (live-view.json engineLead).
      const ask = engineChunk(source.requested, tau, speed);
      if (ask <= 0) return;
      client.step(ask);
      source.requested += ask;
    },
    timeline: startTimeline,
    // The procedure clock never runs ahead of the engine's PRE_START (one step of slack: its clock
    // starts up to a step before 0 so that lights out falls on a step boundary, SIM-3).
    procedureLimit: (wanted) => procedureLimit(startTimeline(), wanted, source.requested - mirror.dt),
    advancePre: (clock, speed) => {
      if (mirror.finished || client.busy || jumps.size || startTimeline().some((entry) => entry.type === "lightsOut")) return;
      const ask = engineChunk(source.requested, clock, speed);
      if (ask <= 0) return;
      client.step(ask);
      source.requested += ask;
    },
    // Lights out: from now on the requests are counted on the race clock.
    raceBegins: () => {
      source.requested = mirror.clock;
    },
    // §1.7 snapshot.start, if the worker ever sends it (absent today: the events say the same).
    liveStart: () => mirror.start || null,
    rows: (tau) => standingsAt(mirror.cars, tau, circuit, lapRef, pose),
    sample: pose,
    eventTime: (event) => event.at ?? 0,
    radioTime: (message) => message.at ?? 0,
    scWindows: () => liveSafetyCarWindows(mirror),
    yellows: (tau) => liveYellowsAt(mirror, tau),
    duels: () => mirror.duels,
    // HUD-5 (§1.7 sc/vsc, SIM-5): the engine's safety car and VSC at the pictures' clock; its own spell count.
    safetyCar: (tau) => liveSafetyCarAt(mirror, tau, SC_HUD.map.staleSec),
    vsc: (tau) => liveVscAt(mirror, tau),
    engineSafetyCar: () => ({ sc: mirror.safetyCar || null, lap: mirror.lap ?? null, tolerance: mirror.dt ?? 0 }),
    command: (name, ...args) => client.command(name, ...args),
    // HUD-7: the worker throws on an order it does not know, so the view only offers the ones it has.
    supports: engineSupports(STEP_COMMANDS),
    next: () => awaitJump("next", () => client.next(NEXT_TYPES)),
    oneLap: () => awaitJump("lap", () => client.lap()),
    toFlag: () => awaitJump("finish", () => client.finish()),
    finalState: () => source.final,
    jump: () => {},
    /** A reply arrived (already folded into the mirror). */
    replied: (reply) => {
      if (reply.final) source.final = reply.final.state;
      if (reply.type === "finished") source.final = reply.state;
      const kind = jumps.get(reply.id);
      if (!kind) return;
      jumps.delete(reply.id);
      source.requested = mirror.clock;
      source.jump(kind === "finish" ? Math.max(raceEndTime(mirror), mirror.clock) + 0.01 : mirror.clock);
    },
  };
  return source;
};

// ------------------------------------------------------------------ the view

export default function LiveRace({ state, args, onFinished, title }) {
  return args ? <LiveStepRace args={args} onFinished={onFinished} title={title} /> : <LiveQuickRace state={state} onFinished={onFinished} title={title} />;
}

function LiveQuickRace({ state, onFinished, title }) {
  const source = useMemo(() => quickSource(state), [state]);
  return <RaceView source={source} onFinished={onFinished} title={title} sprint={state.sprint} />;
}

/** RF-WKD-02 live: the step race built and run in the race worker from the career's arguments. */
function LiveStepRace({ args, onFinished, title }) {
  const [source, setSource] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let mirror = null;
    let current = null;
    const client = createRaceClient({
      listener: (reply) => {
        if (reply.type === "created") {
          mirror = mirrorOf(reply);
          observeTyres(mirror.cars, true);
          current = stepSource(client, mirror);
          setSource(current);
          return;
        }
        if (reply.type === "error") {
          setError(reply.message);
          return;
        }
        if (!mirror) return;
        const view = reply.type === "tick" ? reply : reply.view;
        if (view) {
          applyTick(mirror, view);
          observeTyres(mirror.cars, true);
          // applyTick keeps the initial observation and every later radar scan in the mirror.
          // HUD-C3 (F1M24-CHINA §1.5 «Spray»): each car's spray when the worker sends it (absent today: the sound
          // and the 3D view then read the water on the line, as before).
          const spray = view.spray !== undefined ? view.spray : view.snapshot?.spray;
          if (spray !== undefined) mirror.spray = Array.isArray(spray) ? spray : null;
          if (view.start) mirror.start = view.start;
          // HUD-5 (§1.7): snapshot.sc and snapshot.vsc when the engine sends them (SIM-5); null = none now.
          const sc = view.sc !== undefined ? view.sc : view.snapshot?.sc;
          if (sc !== undefined) {
            mirror.sc = sc;
            mirror.scClock = view.clock;
          }
          const vsc = view.vsc !== undefined ? view.vsc : view.snapshot?.vsc;
          if (vsc !== undefined) mirror.vsc = vsc;
          // HUD-6 (§1.7 tyreC[i], SIM-6): the tyre in °C per car when the engine sends it; absent = as before.
          mirrorTyreC(mirror, view);
          // HUD-7 (§1.7 damage[i], SIM-7): each car's damage when the engine sends it; absent = as before.
          mirrorDamage(mirror, view);
          // HUD-PIT HP-2 (§3.2 point 1): each car's battle state (snapshot battle, SIM-4) for the card's state title.
          mirrorBattle(mirror, view);
          // HUD-R (INCIDENTS.md §3.1): motion, smoke, limp and the packed damage when the worker sends them (INC-1…3).
          mirrorIncident(mirror, view);
        }
        current.replied(reply);
      },
    });
    // HUD-4: the engine's own start procedure (SIM-3 PRE_START); the race is the same with it or without (RNF-05).
    const start = LIVE_VIEW.start;
    client.create(start.preStart ? { ...args, preStart: { formation: start.formation } } : args);
    return () => client.dispose();
  }, [args]);
  if (error) return <div className="lv-loading">{t(`Error del motor de carrera: ${error}`, `Race engine error: ${error}`)}</div>;
  if (!source) return <CircuitLoading phase="engine" race={args.race} year={args.year} session={title || t("Carrera", "Race")} />;
  return <RaceView source={source} onFinished={onFinished} title={title} sprint={args.sprint} />;
}

function RaceView({ source, onFinished, title = t("Carrera", "Race"), sprint }) {
  const { career } = useManager();
  const teamOfCar = (car) => career?.world?.teams?.[car.teamId]; // a team you built shows its badge (RF-CAR-06)
  // HUD-R: window.__ocHud for the browser checks of the incident states (development only; hudPreview.js).
  useEffect(() => installHudPreview(), []);
  // PF-3: development only, the race's orders from the browser (window.__ocRaceCommand("devSafetyCar") brings out a
  // safety car to check its motion; engine/worker/raceSession.js).
  useEffect(() => {
    if (process.env.NODE_ENV === "production" || typeof window === "undefined" || !source.command) return undefined;
    window.__ocRaceCommand = (name, ...args) => source.command(name, ...args);
    return () => {
      delete window.__ocRaceCommand;
    };
  }, [source]);
  const current = source.current;
  const { circuit, lapRef } = source;
  const userCars = current.cars.filter((car) => car.isUser);
  const { driverChannel } = source;
  const hasResultRadio = useRef(false);

  const [, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const sessionKind = source.steps ? "race" : "raceReplay";
  // RF-CMD-04 / HUD-1: the 1-16 scale, the starting speed and auto-speed (live-view.json).
  const auto = useAutoSpeed({ initial: defaultSpeedOf(sessionKind) });
  const speed = auto.speed;
  const has3D = useMemo(() => canRender3D(), []);
  // user-camera-lock: the view (map, TV, camera) apart from the camera of the camera view.
  // VIEW-14 (HUD-C2): the ring by era from cameras.json in broadcast.json's order (playback.cameraRingOf).
  const cameraList = useMemo(() => cameraRingOf({ has3D, year: current.year }), [has3D, current.year]);
  const [viewPick, setViewPick] = useState(() => defaultViewOf(sessionKind, has3D));
  const [cameraPick, setCameraPick] = useState(() => defaultCameraOf(cameraList, has3D));
  // VIEW-17 (HUD-C2): the optional map in fast forward (live-view.json fastForward), the player's view given back.
  const [ffMap, setFfMap] = useState(Boolean(LIVE_VIEW.fastForward.enabled));
  const fastForward = useRef(createFastForward());
  const ffShown = fastForwardStep(fastForward.current, { view: viewPick, camera: cameraPick, speed, enabled: ffMap, has3D });
  useEffect(() => {
    if (ffShown.settle) setViewPick(ffShown.settle);
  }, [ffShown.settle]);
  // A view or camera the player picks ends the replay on air: the replay drives the 3D camera (Race3D `replay`)
  // and its clock runs only while playing, so paused it kept drawing the same frame while the label changed.
  const setView = (value) => {
    pickViewDuringFastForward(fastForward.current);
    if (replayRef.current) endReplay();
    setViewPick(value);
  };
  // VIEW-14: the rear-view camera while its key is held (live-view.json views.mirror); released, the same frame back.
  const mirrorCamera = useMemo(() => mirrorCameraOf({ has3D, year: current.year }), [has3D, current.year]);
  const [mirrorHeld, setMirrorHeld] = useState(false);
  useEffect(() => {
    if (!mirrorCamera || typeof window === "undefined") return undefined;
    const down = (event) => {
      if (!isMirrorKey(event)) return;
      event.preventDefault?.();
      setMirrorHeld(true);
    };
    const up = (event) => {
      if (isMirrorKey(event)) setMirrorHeld(false);
    };
    const blur = () => setMirrorHeld(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [mirrorCamera]);
  const view = mirrorHeld && mirrorCamera ? "camera" : ffShown.view;
  const cameraMode = mirrorHeld && mirrorCamera ? mirrorCamera : cameraModeOf(view, ffShown.camera);
  const in3D = has3D && cameraMode !== "map";
  const sceneView = useCircuitView(in3D);
  const in3DRef = useRef(in3D);
  in3DRef.current = in3D;
  const zoom = 1;
  const [focusId, setFocusRaw] = useState(userCars[0]?.id ?? current.cars[0]?.id);
  // VIEW-14 (HUD-C2): a new car to follow keeps the camera's type (live-view.json views.ring.keepTypeOnFocus).
  const setFocusId = useCallback(
    (next) => {
      setFocusRaw(next);
      setCameraPick((value) => cameraOnFocus(value, cameraList, has3D));
    },
    [cameraList, has3D],
  );
  // VIEW-01: the shell (zones, immersive) and what the viewer has folded.
  const rootRef = useRef(null);
  const shell = useHudShell(rootRef, { compactLive: true });
  const [panel, setPanel] = useState(null);
  const compact = shell.immersive && !shell.canZone;
  const [cardFolds, setCardFolds] = useState({});
  const [towerOpen, setTowerOpen] = useState(false);
  const [feedOpen, setFeedOpen] = useState(HUD.layout.blocks.side.feedOpen);
  const radioButton = useRef(null);
  const chatOrders = useRef([]);
  const closeChat = () => {
    setFeedOpen(false);
    radioButton.current?.focus({ preventScroll: true });
  };
  // tower-modes (HUD-2): hud.json's order for the year; sectors only when the engine times them.
  const sectorTimes = hasSectorTimes(current.cars);
  // VIEW-16 (HUD-C2): a step race's history has no sector times; the view times them on the engine's trace.
  const liveSectors = !sectorTimes && Boolean(source.steps && HUD.tower.liveSectors?.enabled && Array.isArray(circuit.sectors) && circuit.sectors.length === 3);
  const towerModes = towerModesFor({ session: "race", year: current.year, available: HUD.tower.modes.filter((mode) => mode !== "sectors" || sectorTimes || liveSectors) });
  const [towerModePick, setTowerMode] = useState(towerModes[0]);
  const towerMode = towerModes.includes(towerModePick) ? towerModePick : towerModes[0];
  // RF-3D-04 sound: engines per car and era, spatial mix per camera, ambience (three/audio).
  const audio = useRaceAudio({ seed: current.seed ?? `${current.year}`, year: current.year });

  const tau = useRef(0);
  // HUD-4: the start procedure's clock (seconds since it began: the formation lap, the grid, the lights);
  // the race clock `tau` starts at lights out.
  const procedureClock = useRef(0);
  const introDone = useRef(false);
  const procedure = useMemo(() => startProcedureOf(rulesOf(current.era, current.year)), [current.era, current.year]);
  // RF-3D-04: record the engine on its own clock, even when the map is on air.
  const archive = useMemo(() => createReplayArchive(source, {
    ...REPLAY, incidentPreSec: INCIDENT_REPLAY.preSec, incidentPostSec: INCIDENT_REPLAY.postSec,
  }), [source]);
  const replayBuffer = archive.ring;
  const replayQueue = useRef(createReplayQueue());
  const bannerQueue = useRef(null);
  if (!bannerQueue.current) bannerQueue.current = createBannerQueue();
  const replayClock = useRef(0);
  const [replay, setReplay] = useState(null);
  const drawer = compact && !replay ? panel : null;
  const replayRef = useRef(null);
  replayRef.current = replay;
  // GS-01: the continuity guard over every pose the view draws (live-view.json continuity), and a skip
  // waiting to be told to it (seek: the only time a car may move at once).
  const continuity = useMemo(() => createContinuity({ circuit, lapRef, config: LIVE_VIEW.continuity }), [circuit, lapRef]);
  const seeking = useRef(false);
  // VIEW-16 (HUD-C2): each car timed at the sector lines on the engine's trace (tower.stepSectorClock).
  const sectorClocks = useRef(new Map());
  const sectorSeek = useRef(false);
  const guardedSample = useCallback((car, at) => continuity.pose(car, at, source.sample(car, at)), [continuity, source]);
  const rowsAt = (at) => standingsAt(current.cars, at, circuit, lapRef, guardedSample);
  const camera = useRef(null);
  // The director's last shot (directorState keeps its camera and its follow-the-action hold).
  const director = useRef(null);
  const finishedRef = useRef(false);
  // HUD-3: the pit dialog of one of your cars; while it is open the session is held (pauseOn).
  const [pitDialogId, setPitDialogId] = useState(null);
  const { hold, release } = auto;
  useEffect(() => {
    if (!pitDialogId || !HUD.pitDialog.pauseOnOpen) return undefined;
    hold("pitDialog");
    return () => release("pitDialog");
  }, [pitDialogId, hold, release]);
  // HUD-4: a replay on air holds the race clock (live-view.json pauseOn replay, broadcast.json replay.pauseSim).
  useEffect(() => {
    if (!replay || !REPLAY.pauseSim || !LIVE_VIEW.pauseOn.list.includes("replay")) return undefined;
    hold("replay");
    return () => release("replay");
  }, [replay, hold, release]);
  const startReplay = (plan, clip = replayBuffer) => {
    if (!plan) return;
    replayClock.current = 0;
    setReplay({ plan, clip, paused: false, rate: 1, key: `${plan.trigger}:${plan.at}` });
  };
  // TV pacing (broadcast.json zonesPolicy.pacing.replayGapSec): an automatic replay waits that many real
  // seconds after the last one ended - at x4 the race-time cooldown (replay.cooldownSec) was 10 s of screen.
  const replayEndedAt = useRef(-Infinity);
  // INC-6: the incident sequence's last replay request already served (one replay per incident).
  const incidentReplayKey = useRef(null);
  const endReplay = () => {
    replayEndedAt.current = now() / 1000;
    setReplay(null);
  };
  // The loop reads the auto-speed machine itself (a drop lands on the very next frame).
  const playRef = useRef({ playing, auto });
  // The audio is fed from the animation loop, every frame (below), not on React's repaints.
  const audioPump = useRef(null);
  // The broadcast plates' per-frame channel (components/BroadcastHud.js): the onboard band and the live
  // speed repaint from the loop below, without a React render per frame (RNF-02).
  const broadcastPump = useRef(null);
  const telemetryBus = useTelemetryBus();
  const onboardHud = useOnboardHud();
  playRef.current = { playing: playing && !auto.held, auto, loading: sceneView.loading };
  const repaint = () => setFrame((value) => (value + 1) % 1e9);

  // Skips (next event, one lap, to the flag) land here, whenever the engine answers.
  source.jump = (time) => {
    // A skip during the start procedure goes past lights out (the local clock with it).
    const out = lightsOutOf(source.timeline());
    if (out !== null) procedureClock.current = Math.max(procedureClock.current, out);
    introDone.current = true;
    tau.current = Math.max(tau.current, time);
    // GS-01: a skip is a seek - the cars are placed where the engine has them, at once.
    continuity.frame(tau.current, "seek");
    archive.record(tau.current, true);
    seeking.current = false;
    // VIEW-16: no sector is timed across a skip.
    sectorSeek.current = true;
    repaint();
  };

  // The clock: real time times the playback speed, after the start procedure; the engine
  // is asked for what the clock is about to need (RF-CMD-04).
  useEffect(() => {
    let last = now();
    let handle = null;
    let lastPaint = 0;
    const raf = typeof requestAnimationFrame !== "undefined" ? requestAnimationFrame : (fn) => setTimeout(() => fn(now()), 50);
    const cancel = typeof cancelAnimationFrame !== "undefined" ? cancelAnimationFrame : clearTimeout;
    const tick = () => {
      const time = now();
      const dt = Math.min(0.1, (time - last) / 1000);
      last = time;
      if (playRef.current.loading) {
        handle = raf(tick);
        return;
      }
      const { auto: playback } = playRef.current;
      const isPlaying = playRef.current.playing && !replayRef.current;
      // HUD-4: a replay runs on its own clock, in real time, while the race clock is held.
      if (replayRef.current && !replayRef.current.paused) {
        const { plan, rate } = replayRef.current;
        const content = replayClock.current >= plan.stingSec && replayClock.current < plan.stingSec + plan.contentSec;
        replayClock.current += dt * (content ? rate : 1);
      }
      if (isPlaying && !finishedRef.current) playback.tick(tau.current);
      const rate = rateOf(playback.machine.speed);
      if (isPlaying && !finishedRef.current) {
        if (!introDone.current) {
          // HUD-4 (§1.5): the procedure clock runs only as far as the engine has run its PRE_START; the
          // lights at live-view.json start.lightsSpeed, a driven formation lap at the playback speed.
          const before = startStateAt(source.timeline(), procedureClock.current, procedure);
          const lightsSpeed = LIVE_VIEW.start.lightsSpeed;
          const preRate = before.phase === "formation" || lightsSpeed === null ? rate : lightsSpeed;
          procedureClock.current = source.procedureLimit(procedureClock.current + dt * preRate);
          source.advancePre(procedureClock.current, preRate);
          if (startStateAt(source.timeline(), procedureClock.current, procedure).phase === "out") {
            introDone.current = true;
            source.raceBegins();
          }
        } else {
          // GS-01: live, the clock only runs forward (and never past the engine).
          tau.current = nextLiveTau(tau.current, dt, rate, source.limit);
        }
      }
      // GS-01: every pose drawn this frame is guarded at this τ, in the clock's mode.
      if (introDone.current && !replayRef.current) archive.record(tau.current, seeking.current);
      continuity.frame(tau.current, clockModeOf({ replay: Boolean(replayRef.current), seeking: seeking.current }));
      seeking.current = false;
      // Paused (or held by an open dialog, HUD-3 PitDialog): the engine is asked for nothing.
      if (isPlaying && introDone.current && !finishedRef.current) source.advance(tau.current, rate);
      // The sound follows the clock every frame, as the 3D view does: fed only on React's repaints
      // (every 90 ms in 3D) the revs moved in steps eleven times a second and the engines stumbled.
      if (audioPump.current) audioPump.current();
      if (broadcastPump.current) broadcastPump.current();
      // The 3D view samples the clock itself every frame; the data around it
      // only needs repainting a dozen times a second.
      if (!in3DRef.current || time - lastPaint >= 90) {
        lastPaint = time;
        repaint();
      }
      handle = raf(tick);
    };
    handle = raf(tick);
    return () => cancel(handle);
  }, [source, procedure, continuity, archive]);

  const raceEnd = raceEndTime(current);
  // HUD-4: the view stays on after the last car's flag (live-view.json finish), then hands the race back.
  const done = tau.current >= raceEnd + LIVE_VIEW.finish.afterLastSec;

  // Hand the race back once everyone is home. Keyed on `done` alone: the view
  // re-renders every frame, and a timer cleared on each render would never fire.
  const finish = useRef(onFinished);
  finish.current = onFinished;
  useEffect(() => {
    if (!done) return undefined;
    finishedRef.current = true;
    const delay = hasResultRadio.current ? Math.max(driverRadioConfig.finishMs, LIVE_VIEW.finish.handBackRealMs) : LIVE_VIEW.finish.handBackRealMs;
    const id = setTimeout(() => finish.current(source.finalState()), delay);
    return () => clearTimeout(id);
  }, [done, source]);

  const rows = rowsAt(tau.current);
  if (liveSectors && introDone.current) {
    // VIEW-16: the sector lines timed on the engine's trace (source.sample, never the guarded pose), by bisection.
    const seek = sectorSeek.current;
    sectorSeek.current = false;
    current.cars.forEach((car) => {
      if (!sectorClocks.current.has(car.id)) sectorClocks.current.set(car.id, createSectorClock());
      stepSectorClock(sectorClocks.current.get(car.id), source.sample, car, tau.current, circuit, { seek });
    });
  }
  const byId =Object.fromEntries(current.cars.map((car) => [car.id, car]));
  const rowOf = Object.fromEntries(rows.map((row) => [row.car.id, row]));
  const positions = Object.fromEntries(rows.map((row) => [row.car.id, row.position]));
  const names = Object.fromEntries(current.cars.map((car) => [car.id, car.name]));
  const leader = rows.find((row) => !row.out);
  const displayLap = leaderLap(rows, current.laps);
  const wetness = current.weatherNow?.wetness ?? current.weather.wetness[Math.min(displayLap, current.laps)] ?? 0;
  const leaderFinished = Boolean(leader?.pose.finished);
  // HUD-4 (§1.7 `finished` {carId, t, pos}, SIM-3): each car's flag at its own race time; the quick
  // replay has no such event and its line crossings say it (pose.finished).
  const flagOf = {};
  current.events.forEach((event) => {
    if (event.type === "finished" && Number.isFinite(event.t) && event.t <= tau.current && !flagOf[event.carId]) flagOf[event.carId] = { t: event.t, pos: event.pos };
  });
  const flagged = (car) => Boolean(flagOf[car.id] || rowOf[car.id]?.pose.finished);
  const winnerFlagAt = Object.values(flagOf).find((entry) => entry.pos === 1)?.t ?? (leaderFinished ? leader.car.history?.[leader.car.history.length - 1]?.end ?? tau.current : null);
  // The HUD comes back hudDelaySec after lights out (hud.json start; null = at once, as before).
  const hudLive = introDone.current && tau.current >= (HUD.start.hudDelaySec ?? 0);
  // §1.7 snapshot.start as the view has it now: from the engine's events at the view's procedure clock
  // (the engine runs a little ahead of the pictures); the worker's own snapshot only if it sends no events.
  const startTimeline = source.timeline();
  const startFromEvents = startTimeline.length || !source.liveStart() ? startStateAt(startTimeline, procedureClock.current, procedure) : { ...source.liveStart(), lamps: procedure ? procedure.spec.lights : 0 };
  const startNow = introDone.current ? { ...startFromEvents, phase: "out", lights: 0 } : startFromEvents;
  // VIEW-10 (HUD-C3): the HUD is hidden with the lights and fades in after lights out, from the engine's
  // start (its phase) and the race clock since lights out (hud.json start; hudStart.hudOpacityOf).
  const hudFade = hudOpacityOf({ phase: startNow.phase, sinceOut: tau.current });

  // HUD-R (development only, hudPreview.js): the incident events injected from the console join the engine's.
  previewFrame(current.cars, positions, tau.current);
  const visibleEvents = [...current.events.filter((event) => source.eventTime(event, leader?.car.id) <= tau.current), ...previewEvents(tau.current)];
  // Duels the defender won (step race): a line in the commentary when the player's car
  // is in it, once per pair and lap (a fight is retried at every corner).
  const told = new Set();
  const held = source
    .duels()
    .filter((duel) => (duel.t ?? duel.at ?? 0) <= tau.current && (byId[duel.attacker]?.isUser || byId[duel.defender]?.isUser))
    .map((duel) => {
      const event = duelEvent(duel);
      const key = event && `${event.carId}:${event.otherId}:${event.lap}`;
      if (!event || told.has(key)) return null;
      told.add(key);
      return { ...event, at: duel.t ?? duel.at ?? 0 };
    })
    .filter(Boolean);
  // The commentary tells the engine's events only (an injected preview event has none of their figures).
  const feed = [...visibleEvents.filter((event) => !event.preview), ...held].filter((event) => worthTelling(event, byId, positions));
  // A step race: in race-time order (events and duels come from two logs).
  if (source.steps) feed.sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  const recent = feed.slice(-16);
  const scWindow = source.scWindows(leader?.car.id).find((w) => tau.current >= w.from && tau.current < w.to);
  const fastest = visibleEvents.filter((event) => event.type === "fastest").pop();
  // RF-SIM-10: a red-flag neutralisation is a spell with `red` (step race) or a red flag
  // not yet restarted (quick mode); local yellows by corner (step race).
  const flags = visibleEvents.filter((event) => event.type === "red" || event.type === "restart");
  const redFlag = Boolean(scWindow?.red) || (flags.length > 0 && flags[flags.length - 1].type === "red");
  const yellows = source.yellows(tau.current);

  // ---- the camera
  const battles = battlesIn(rows);
  const focusRow = rowOf[focusId] && !rowOf[focusId].pose.gone ? rowOf[focusId] : leader;
  let target = focusRow?.pose;
  let directorLabel = "";
  // director-follow-focus (HUD-2 on CAM-1's directorState): the TV films the car picked in
  // the tower or on the map, framing its rival when they race; it never swaps the subject
  // unless broadcast.json followAction is on. SIM-4's battle state when the engine sends it.
  let tvSubjectId = focusId;
  if (cameraMode === "tv") {
    // HUD-4 (start-finish-scripts, the hook): the race clock, the seed and the start for CAM-4's sequences.
    // HUD-C3 (hooks of CAM-5 and CAM-C3): the engine's safety car and the season for the SC sequences, the
    // replay on air and your cars for the director's priorities (no camera lock: in the camera view the
    // director is not consulted, the viewer's camera is the lock).
    const tv = tvShotOf({
      focusId,
      rows,
      events: visibleEvents,
      battle: current.battle,
      cars: current.cars,
      prev: director.current,
      now: now() / 1000,
      tau: tau.current,
      seed: current.seed,
      start: startNow,
      sc: source.safetyCar(tau.current),
      year: current.year,
      laps: current.laps,
      lapM: circuit?.length,
      // INC-6: the replay's moment too, so the incident sequence knows its own replay (incidentSequence.js).
      replay: replay ? { trigger: replay.plan.trigger, subjectId: replay.plan.subjectId ?? null, otherId: replay.plan.otherId ?? null, at: replay.plan.at } : null,
      userIds: userCars.map((car) => car.id),
    });
    director.current = tv.shot;
    if (tv.subjectId !== null) {
      tvSubjectId = tv.subjectId;
      target = tv.target;
      directorLabel = tv.label;
    }
  }
  if (target) {
    // Locked to the car's position at any playback speed; only the turn of the
    // camera is eased, so it swings through a corner instead of snapping.
    const cam = camera.current;
    if (!cam) camera.current = { x: target.x, y: target.y, heading: target.heading };
    else {
      cam.x = target.x;
      cam.y = target.y;
      const wanted = unwrap(cam.heading, target.heading);
      cam.heading += (wanted - cam.heading) * (Math.abs(wanted - cam.heading) > 1.2 ? 1 : 0.18);
    }
  }
  const cam = camera.current || { x: 0, y: 0, heading: 0 };
  const viewWidth = cameraMode === "tv" ? ZOOMS[2] : ZOOMS[zoom];

  // ---- auto-speed (HUD-1): what has just happened, read from the engine's events and your
  // cars' poses once per commit; the drop lands on the next frame of the clock.
  const seenEvents = useRef(null);
  const pitBefore = useRef(null);
  useEffect(() => {
    if (!seenEvents.current) seenEvents.current = new WeakSet();
    const fresh = visibleEvents.filter((event) => !seenEvents.current.has(event));
    fresh.forEach((event) => {
      seenEvents.current.add(event);
      archive.remember(event, source.eventTime(event, leader?.car.id));
    });
    const inPit = Object.fromEntries(userCars.map((car) => [car.id, Boolean(rowOf[car.id] && !rowOf[car.id].out && rowOf[car.id].pose.inPit)]));
    const pitEntries = pitBefore.current ? userCars.filter((car) => inPit[car.id] && pitBefore.current[car.id] === false).map((car) => car.id) : [];
    pitBefore.current = inPit;
    const triggers = raceTriggers({ events: fresh, pitEntries, isUser: (id) => Boolean(byId[id]?.isUser) });
    if (triggers.length) auto.notify(triggers, tau.current);
    // HUD-4 replays: broadcast.json replay.triggers queue themselves on TV (live-view.json replay), one at a time.
    if (!in3D) {
      if (replayRef.current) endReplay();
      return;
    }
    const users = userCars.map((car) => car.id);
    if (LIVE_VIEW.replay.auto && LIVE_VIEW.replay.autoViews.includes(cameraMode)) {
      fresh.forEach((event) => {
        const recording = archive.find(event);
        const at = recording?.at ?? source.eventTime(event, leader?.car.id);
        replayQueue.current = enqueueReplay(replayQueue.current, { ...event, at, recording }, { userIds: users, leaderId: leader?.car.id ?? null });
      });
    }
    if (replayRef.current) {
      if (replayFrameAt(replayRef.current.plan, replayClock.current).phase === "done") endReplay();
      return;
    }
    // Let the viewer decide before the TV director cuts away to an automatic replay.
    const queue = bannerQueue.current;
    if (queue.offer && now() / 1000 < queue.until) return;
    // The effect may just have recorded the event after its banner rendered. Give it the next paint.
    if (!leaderFinished && !queue.offer && HUD.banners.replay.enabled && hasAction(archive.find(queue.shown?.replayEvent))) return;
    const pitOnAir = Boolean(director.current?.sequence?.active);
    const replayGap = now() / 1000 - replayEndedAt.current < PACING.replayGapSec;
    // INC-6 (INCIDENTS.md §5 «Realización»): the incident sequence asks for its own replay once its live shot is over
    // (broadcast.json sequences.incident.replay); the queued replays wait while it runs and drop what it already showed.
    const incidentNow = cameraMode === "tv" ? director.current?.incident : null;
    const request = LIVE_VIEW.replay.auto && incidentNow?.active && incidentNow.phase === "replay" ? incidentNow.request : null;
    if (request && incidentReplayKey.current !== request.key) {
      incidentReplayKey.current = request.key;
      if (!replayGap) {
        const saved = archive.resolve(request.carId, request.at);
        const clip = hasAction(saved) ? saved : replayBuffer;
        startReplay(planReplay({ trigger: "incident", event: { type: request.type, carId: request.carId, otherId: request.otherId ?? saved?.otherId }, at: request.at }, clip, { year: current.year, seed: current.seed ?? 0, config: INCIDENT_REPLAY }), clip);
        replayQueue.current = { ...replayQueue.current, lastAt: Math.max(replayQueue.current.lastAt, request.at) };
        return;
      }
    }
    const next = nextReplay(replayQueue.current, { tau: tau.current, buffer: replayBuffer, blocked: pitOnAir || replayGap || Boolean(incidentNow?.active) || (cameraMode === "tv" && winnerFlagAt !== null && tau.current < winnerFlagAt + BROADCAST_DATA.sequences.finish.replayAfterSec) });
    replayQueue.current = next.queue;
    if (next.item) {
      const item = next.item;
      const saved = item.event.recording;
      const recording = hasAction(saved) ? saved : replayBuffer;
      startReplay(planReplay(item, recording, { year: current.year, seed: current.seed ?? 0 }), recording);
    }
  });

  // HUD-5 (sc-pose-from-sim): the safety car where the engine has it (§1.7 snapshot.sc), never placed by the view.
  const raceRules = rulesOf(current.era, current.year);
  const scNow = source.safetyCar(tau.current);
  const vscNow = scWindow && scWindow.virtual ? source.vsc(tau.current) : null;
  const safetyCar = scWindow && !scWindow.virtual && !scWindow.red ? scMapPose(circuit, scNow, raceRules) : null;
  const scPhase = scWindow && !scWindow.virtual && !scWindow.red ? scPhaseOf(scNow) : null;
  const engineSc = source.engineSafetyCar();
  const scIn = Boolean(scWindow) && scInThisLap({ sc: scNow, window: scWindow, leaderHistory: leader?.car.history || [], tau: tau.current, tolerance: engineSc.tolerance, engineSc: engineSc.sc, engineLap: engineSc.lap, rules: raceRules });
  // FLAG-HUD (RF-SIM-10, RF-3D-04): race control's flag graphic - yellows by sector and corner, the safety car and
  // its phase, "in this lap", the VSC and its end, the red flag and the green when a neutralisation ends - from what
  // the engine said (flagBannerModel.js; hud.json flagBanner), only in the eras that have each (SRS §6.2).
  const leaderLaps = (leader?.car.history || []).filter((entry) => !entry.retired);
  const lapAtTime = (time) => {
    const entry = leaderLaps.find((item) => item.start <= time && time < item.end);
    if (entry) return entry.lap;
    const last = leaderLaps[leaderLaps.length - 1];
    if (!last) return 1;
    return time >= last.end ? last.lap + 1 : null;
  };
  const lastRed = [...flags].reverse().find((event) => event.type === "red");
  const lastRestart = flags.length > 0 && flags[flags.length - 1].type === "restart" ? flags[flags.length - 1] : null;
  const eventAt = (event) => event.at ?? source.eventTime(event, leader?.car.id);
  // Development only: window.__ocFlagPreview overrides the model's input for browser checks of the graphic
  // (e.g. { window: { from: 0, to: Infinity }, phase: "TRAIN" }); the era's rules still apply. Never in a build.
  const flagPreview = process.env.NODE_ENV !== "production" && typeof window !== "undefined" ? window.__ocFlagPreview || null : null;
  const flagBanner = hudLive && !replay
    ? flagBannerOf({
        rules: raceRules,
        tau: tau.current,
        window: scWindow || null,
        windows: source.scWindows(leader?.car.id),
        phase: scPhase,
        inThisLap: scIn,
        vscEnding: vscEnding({ vsc: vscNow, window: scWindow, rules: raceRules }),
        red: redFlag,
        redSince: lastRed ? eventAt(lastRed) : null,
        restartAt: lastRestart ? eventAt(lastRestart) : null,
        yellows,
        events: visibleEvents,
        timeOf: eventAt,
        circuit,
        lapAt: lapAtTime,
        finished: leaderFinished,
        ...flagPreview,
      })
    : null;
  const carIndex = useMemo(() => Object.fromEntries(current.cars.map((car, index) => [car.id, index])), [current.cars]);

  const stageCars = rows.map((row) => ({ car: row.car, code: code(row.car.name), pose: row.pose, row: row.out ? null : row }));

  // One audio frame per animation frame (a no-op until the viewer turns the sound on), the cars
  // sampled at that frame's clock. The audio hears what is on screen: the race clock only while it
  // runs (a hold - a replay, a pit dialog - is a pause, never engines frozen at their last revs),
  // and during a replay's content the replayed cars at the replay's own race time (the buffer
  // Race3D draws), on the replay mix. The rest (camera, events, start) is this repaint's.
  // AUD-C3 (HUD-C2): the engineer's messages heard so far, each with its car and the side of its panel (your first card
  // on the left, the second on the right; hud.json layout) for the radio's pan (audio.json ui.radio, AUD-C-2).
  const towerRules = rulesOf(current.era, current.year);
  const towerTiming = useMemo(() => createTowerTiming(source.lapRef), [source]);
  const relatives = towerTiming(rows, tau.current);
  const responses = driverChannel.update({
    race: current, rows, events: [...visibleEvents, ...held], now: tau.current, lap: displayLap, wetness, focusId, relatives,
    life: (row) => tyresAt(row.car, row.pose, towerRules).life, eventTime: eventAt, radioTime: source.radioTime,
    final: current.finished && tau.current >= raceEnd ? source.finalState() || current : null,
    neutral: Boolean(redFlag || scWindow), minImpact: HUD.incidents.radio.impactMinSeverity,
  });
  hasResultRadio.current = Boolean(responses[responses.length - 1]?.result);
  const audioRadio = radioForAudio([...(current.radio || []), ...responses], (message) => source.radioTime(message) <= tau.current, userCars);
  // HUD-C3 (hooks of AUD-C-3 / AUD-C-4, F1M24-CHINA §1.5 «Spray»): the engine's weather in the §1.5 shape (the
  // worker's weatherNow renamed, nothing computed) and each car's spray when the worker sends it; absent, null.
  const frameWeather = source.steps ? frameWeatherOf(current.weatherNow) : null;
  // VIEW-19 (three/lighting/transition.js): this lap's and the next lap's state and rain from the engine's fixed
  // timeline (read only) and the leader's progress through the lap, so the light blends instead of jumping at the line.
  const leaderProgress = Number.isFinite(leader?.pose?.progress) ? leader.pose.progress : 0;
  const rainChance = useRainChance(frameWeather?.radar);
  const weatherOutlook = useWeatherOutlook(frameWeather?.radar);
  const weatherAhead = frameWeather?.radar ? null : weatherAheadOf(current.weather, Math.min(displayLap, current.laps), leaderProgress - Math.floor(leaderProgress));
  // The engine's spray is by its car index; the sound and the 3D view get it by car id / in their own order.
  const sprayById = source.steps && Array.isArray(current.spray) ? Object.fromEntries(current.cars.map((car, index) => [car.id, current.spray[index]]).filter(([, level]) => Number.isFinite(level))) : null;
  const frameSpray = sprayById;
  const audioContext = { playing, held: auto.held, done, cameraMode, tvSubjectId, wetness, events: visibleEvents, start: startNow, radio: audioRadio, weather: frameWeather, spray: frameSpray, sc: scNow ?? null, vsc: vscNow ?? null };
  audioPump.current = audio.enabled
    ? () => {
        const ctx = audioContext;
        const replayNow = replayRef.current ? replayFrameAt(replayRef.current.plan, replayClock.current) : null;
        const replayLive = Boolean(replayNow && replayNow.phase === "content");
        const at = replayLive ? replayNow.tau : tau.current;
        const live = rowsAt(tau.current);
        audio.frame({
          tau: at,
          // AUD-C1 (HUD-C1): the playback speed - a replay plays in real time; the mix decides (audio.json).
          speed: replayLive ? replayRef.current.rate : playRef.current.auto.machine.speed,
          playing: (replayLive ? !replayRef.current.paused : ctx.playing && !ctx.held) && !ctx.done,
          view: replayLive ? "replay" : null,
          mode: ctx.cameraMode,
          focusId: replayLive ? replayRef.current.plan.subjectId ?? ctx.tvSubjectId : ctx.tvSubjectId,
          // HUD-C3 (AUD-C5): each car's compound for the colour of its spray's hiss.
          cars: live.map((row) => ({ id: row.car.id, teamId: row.car.teamId, compound: row.car.compound ?? null, pose: (replayLive && replayPoseAt(replayRef.current.clip, row.car.id, at)) || row.pose })),
          wetness: ctx.wetness,
          events: ctx.events,
          started: introDone.current,
          // AUD-3 reads the engine's start (§1.7) for the lights and the revs on the grid.
          start: ctx.start,
          // AUD-C3 (HUD-C2): the radio of the race, as it is heard (replays have their own mix).
          radio: replayLive ? undefined : ctx.radio,
          // HUD-C3 (AUD-C5, AUD-C12, AUD-5): snapshot.weather and the spray by car id, the replay overlay's phase
          // (stingIn / content / stingOut; absent without a replay) and the engine's safety car and VSC.
          weather: ctx.weather,
          spray: ctx.spray,
          replayPhase: replayNow && replayNow.phase !== "done" ? replayNow.phase : undefined,
          sc: ctx.sc,
          vsc: ctx.vsc,
        });
      }
    : null;

  // ---- player calls: through the engine (the worker for a step race), RF-CMD-01/02
  const command = (name, ...callArgs) => {
    source.command(name, ...callArgs);
    driverChannel.order(name, callArgs[0], tau.current, displayLap, callArgs[1]);
    const text = radioOrderText(name, callArgs[1]);
    if (text && byId[callArgs[0]]?.isUser) {
      chatOrders.current.push({
        key: `order-${callArgs[0]}-${tau.current}-${name}-${chatOrders.current.length}`,
        at: tau.current, lap: displayLap, kind: "radio", message: { carId: callArgs[0], kind: "order" }, text,
      });
      if (chatOrders.current.length > driverRadioConfig.history) chatOrders.current.shift();
    }
    repaint();
  };
  const skip = (fn) => () => {
    introDone.current = true;
    seeking.current = true;
    fn(tau.current);
    repaint();
  };

  // RF-CMD-01/02: only the orders the era has (engine/rules.js).
  const commands = commandsFor(rulesOf(current.era, current.year));
  const refuel = commands.pit.fuel;
  const energy = energyEra(rulesOf(current.era, current.year));
  const userTeam = userCars[0]?.teamId;
  // HUD-4: the lights lit now, from the engine's start (startLights.js), not a timer of the view.
  // RF-SIM-10: the lights again for the restart after a red flag (the engine's restartLight events), out with the restart.
  const redAt = visibleEvents.map((event) => event.type).lastIndexOf("red");
  const restartLit = redAt >= 0 && !visibleEvents.slice(redAt).some((event) => event.type === "restart") ? visibleEvents.slice(redAt).filter((event) => event.type === "restartLight") : [];
  const lightsOn = restartLit.length ? restartLit[restartLit.length - 1].n : startNow.phase === "out" ? 0 : startNow.lights;
  const lamps = startNow.lamps || 0;
  const teams = useMemo(() => {
    const seen = new Map();
    current.cars.forEach((car) => {
      if (!seen.has(car.teamId)) seen.set(car.teamId, { id: car.teamId, color: car.color, slot: car.boxSlot });
    });
    return [...seen.values()].sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
  }, [current.cars]);
  const focusName = focusRow?.car.name || "";

  // ---- the conditions panel
  const weatherClassOf = (w) => (w >= 0.55 ? 2 : w >= 0.2 ? 1 : 0);
  let change = t("Condiciones estables", "Settled conditions");
  // RF-HQ-02: the pit wall sees the forecast (sharper with the weather centre and as the weather nears), not the future.
  const outlook = current.weather.outlook || current.weather.wetness;
  if (weatherOutlook) change = weatherOutlook.headline;
  else if (rainChance !== null) change = t(`Lluvia a 5 min · ${rainChance}%`, `Rain in 5 min · ${rainChance}%`);
  for (let lap = displayLap + 1; rainChance === null && lap <= current.laps; lap += 1) {
    if (weatherClassOf(outlook[lap] ?? 0) !== weatherClassOf(wetness)) {
      const minutes = Math.max(1, Math.round(((lap - displayLap) * lapRef) / 60));
      change = (outlook[lap] ?? 0) > wetness ? t(`Lluvia en ${minutes} min`, `Rain in ${minutes} min`) : t(`Seca en ${minutes} min`, `Drying in ${minutes} min`);
      break;
    }
  }
  // HUD-4 status-strip-data: the local time (the official start time is the formation lap's, so the clock
  // runs through the procedure), and air, track, water and rubber as the engine has them (hudConditions.js).
  const raceStart = useMemo(() => raceStartOf(current.race), [current.race]);
  // HUD-C3 (hook of LOOK-C3): the session three/sky.js lights - the circuit, the day and the local start hour
  // the strip already uses (pack, climate or fallback); absent fields = the site's own.
  const raceSession = useMemo(
    () => ({ circuitId: current.race?.packCircuitId ?? current.race?.circuitId ?? null, date: current.race?.date ?? null, startLocal: clockLabel(raceStart.startSec).slice(0, 5) }),
    [current.race, raceStart],
  );
  const clock = clockLabel(raceStart.startSec + procedureClock.current + Math.max(0, tau.current));
  const conditions = raceConditionsOf(current, Math.min(displayLap, current.laps), source.steps ? current.weatherNow : null);
  const trackTemp = conditions.trackC;

  // user-camera-lock: the camera arrows pick the camera view first, then step through its cameras.
  const onCamera = (step) => {
    if (view !== "camera") setView("camera");
    else {
      if (replayRef.current) endReplay();
      setCameraPick((value) => cycle(cameraList, value, step));
    }
  };
  // VIEW-14 (HUD-C2): the label names the ring's segment (exterior or onboard), and the mirror while it is held.
  const shownCamera = mirrorHeld && mirrorCamera ? mirrorCamera : ffShown.camera;
  const cameraLabel = view === "tv" ? `TV · ${directorLabel}` : view === "map" ? viewName("map") : `${segmentName(cameraSegmentOf(shownCamera))} · ${cameraName(shownCamera)}`;
  const towerOrder = rows.map((row) => ({ id: row.car.id, out: Boolean(row.out || row.pose.gone) }));

  // tower-modes (HUD-2): what each mode shows, read from the lap history up to the clock.
  // Building every driver's timing marks scans the race log. Defer that work
  // on phones until the tower is opened, while the race clock keeps sampling.
  const showTower = !compact || drawer === "tower";
  const timedEvents = !showTower ? [] : visibleEvents.map((event) => ({
    type: event.type,
    carId: event.carId,
    // INC-6: a car-to-car impact names the other car `other` (§3.2): the other car gets its contact mark too.
    otherId: event.otherId ?? event.other,
    at: event.at ?? source.eventTime(event, leader?.car.id),
    // HUD-R: what the tower's mark needs to tell a spin from a crash or a failure (incidentModel.rowMarkOf).
    kind: event.kind,
    outcome: event.outcome,
    reason: event.reason,
  }));
  const ownBestSectors = (car) => {
    const best = [Infinity, Infinity, Infinity];
    (car.history || []).forEach((entry) => {
      if (entry.end > tau.current || !Array.isArray(entry.sectors)) return;
      entry.sectors.forEach((value, index) => {
        if (value < best[index]) best[index] = value;
      });
    });
    return best;
  };
  // VIEW-16 (HUD-C2): in a step race the sector times are the view's own timing of the engine's trace.
  const ownSectorBest = (car) => (liveSectors ? sectorClockBest(sectorClocks.current.get(car.id)) : ownBestSectors(car));
  const sectorsOf = (car) => (liveSectors ? sectorClockSectors(sectorClocks.current.get(car.id)) : lapSectorsOf(car, tau.current));
  const raceBestSectors = showTower && towerMode === "sectors" ? current.cars.map(ownSectorBest).reduce((best, own) => best.map((value, index) => Math.min(value, own[index])), [Infinity, Infinity, Infinity]) : null;
  const towerRows = !showTower ? [] : rows.map((row, index) => {
    const relative = relatives[index];
    const { pose } = row;
    // INC-6: the car at the clock of the pictures (the trail's §3.1 motion, smoke, limp and `dm`), then the dev preview over it.
    const car = previewCar(carAtPose(row.car, pose));
    const tyre = tyresAt(car, pose, towerRules);
    const out = row.out;
    let value;
    if (out) value = car.retireReason === "disqualified" ? "DSQ" : STATUS[car.retireReason] ? STATUS[car.retireReason]() : t("Ab", "Out");
    else if (pose.inPit) value = t("En boxes", "In pit");
    else if (towerMode === "tyres") value = <Tyre compound={tyre.compound} age={Math.floor(tyre.age)} size={18} />;
    else if (towerMode === "tyresPct") {
      const life = lifePercent(tyre.life);
      value = (
        <span className="lv-row__tyre">
          <Tyre compound={tyre.compound} size={16} /> {life}%
        </span>
      );
    } else if (towerMode === "lastLap") {
      const last = lastLapOf(car, tau.current);
      value = last !== null ? lapTime(last) : "—";
    } else if (towerMode === "sectors") {
      const sectors = sectorsOf(car);
      value = sectors ? <SectorBars sectors={sectors} best={raceBestSectors} own={ownSectorBest(car)} /> : "—";
    } else if (towerMode === "stops") {
      const stops = stopsOf(car, tau.current);
      value = stops === 1 ? t("1 parada", "1 stop") : t(`${stops} paradas`, `${stops} stops`);
    } else if (index === 0) value = pose.finished ? t("Meta", "Finish") : t("Líder", "Leader");
    else if (row.lapsDown > 0) value = `+${row.lapsDown} ${t("V", "L")}`;
    else {
      const gap = towerMode === "gap" ? relative.gap : relative.interval;
      value = gap !== undefined ? `+${Math.max(0, gap).toFixed(3)}` : "";
    }
    // HUD-R2 (DESIGN.md §5.5): the interval ruler (only where the tower shows a gap), the tyre on every running row.
    const gapSec = !out && !pose.inPit && index > 0 && !(row.lapsDown > 0) && (towerMode === "interval" || towerMode === "gap") ? (towerMode === "gap" ? relative.gap : relative.interval) : undefined;
    return {
      id: car.id,
      position: index + 1,
      code: code(car.name),
      color: car.color,
      team: teamOfCar(car),
      value,
      gapSec: Number.isFinite(gapSec) ? Math.max(0, gapSec) : null,
      tyre: towerMode === "tyres" || towerMode === "tyresPct" || out ? null : { compound: tyre.compound, age: Math.floor(tyre.age) },
      flags: {
        // HUD-R2: DRS open on this car, only in the eras that have it (SRS §6: 2011-2025).
        drs: Boolean(commands.drs) && !out && !pose.inPit && (pose.wingOpen ?? 0) > 0.5,
        user: car.isUser,
        out,
        pit: pose.inPit && !out,
        focus: car.id === focusId,
        battle: (pose.duel ?? 0) > 0 || battles.some((entry) => entry.attacker === row || entry.defender === row),
        fastest: fastest?.carId === car.id,
        incident: !out && incidentOf(car.id, timedEvents, tau.current, pose),
        // HUD-R (INCIDENTS.md §7 moment 1): the row's one mark - retired, crash, failure, spin, damage, pit, penalty,
        // fastest… - from the engine's events, the §3 motion and damage, the pit and the fastest lap.
        mark: rowMarkOf({ carId: car.id, pose, out, fastest: fastest?.carId === car.id, events: timedEvents, tau: tau.current, map: damageMapOf(car) }),
        outLap: !out && raceOutLap(car, tau.current, pose),
        inLap: !out && raceInLap(car, pose),
        finished: HUD.tower.flags.finished && flagged(car),
        blue: HUD.tower.flags.blue && !out && !pose.inPit && Boolean(pose.blueFlag),
      },
    };
  });

  const over = current.finished && tau.current >= raceEnd;

  // RF-CMD-03: chronological team conversation and track commentary.
  const leaderId = leader?.car.id;
  // INC-6 (RF-CMD-03, RNF-08): the team radio as it is heard - the engine's calls and the view's own words for your
  // incidents (incidentModel.incidentRadioOf), in race order, and never a message without words (radioLines.worded:
  // the battle radio and the spray call reached the plate empty, HUD-R2 open item).
  const incidents = incidentRadioOf(visibleEvents, userCars.map((car) => car.id))
    .filter((msg) => !["incident-out", "incident-impact"].includes(msg.kind) ||
      !responses.some((r) => r.carId === msg.carId && r.at === msg.at && ["out", "impact"].includes(r.topic)));
  const teamRadio = worded([...teamCalls(current.radio, responses, source.radioTime), ...incidents, ...responses], career, names)
    .sort((a, b) => source.radioTime(a) - source.radioTime(b));
  const feedEntries = (compact ? drawer === "radio" : feedOpen || !shell.canZone || shell.box.h < HUD.layout.minViewportPx.h || shell.box.w < HUD.layout.minViewportPx.w) ? [
    ...chatOrders.current.filter((entry) => entry.at <= tau.current),
    ...teamRadio
      .filter((message) => (!message.carId || byId[message.carId]?.isUser) && source.radioTime(message) <= tau.current)
      .slice(-driverRadioConfig.history)
      .map((message) => ({
        key: message.token || `r-${source.radioTime(message)}-${message.carId}-${message.kind}-${message.otherId}`,
        at: source.radioTime(message), lap: message.lap, kind: "radio", message,
        text: radioLine(career, message, names),
      })),
    ...recent.map((event, index) => ({
      key: `e-${event.lap}-${event.type}-${event.carId}-${index}`,
      at: event.at ?? source.eventTime(event, leaderId),
      lap: event.lap,
      kind: "race",
      alert: Boolean(event.tia) || ALERTS.includes(event.type) || Boolean(byId[event.carId]?.isUser),
      text: commentary(event, names, current.track),
    })),
  ]
    .sort((a, b) => (a.at ?? 0) - (b.at ?? 0)) : [];

  // ---- HUD-3 event banners: one at a time, at the race time the engine gives (hudBanners.js)
  const leaderEnds = (leader?.car.history || []).filter((entry) => !entry.retired).map((entry) => entry.end);
  const drsPlan = useMemo(
    () => drsCalls(rulesOf(current.era, current.year), { laps: current.laps, wetness: current.weather.wetness, zones: current.track?.drs ?? 0, restartLap: current.restartLap || 0 }),
    [current.era, current.year, current.laps, current.weather.wetness, current.track, current.restartLap],
  );
  // GS-12 / GS-08 (HUD-C3, F1M24-CHINA §1.5): race control's own messages from the engine (control events), in its
  // order; once the engine announces DRS itself the view's rule (drsCalls) is quiet - one source.
  const controlRules = rulesOf(current.era, current.year);
  const engineDrs = engineHasDrsControl(current.events);
  const raceControlNow = raceControlLabel(raceControlState(visibleEvents, tau.current, { rules: controlRules }));
  const realNow = now() / 1000;
  let banner = null;
  if (hudLive) {
    offerBanners(
      bannerQueue.current,
      [
        ...eventBanners({ events: visibleEvents, timeOf: (event) => event.at ?? source.eventTime(event, leaderId), positions, isUser: (id) => Boolean(byId[id]?.isUser) }),
        // VIEW-16 (HUD-C2): with the tower's countdown on, the laps to go are said there, not twice.
        ...(countdownReplacesBanners() ? [] : lapCallouts({ laps: current.laps, ends: leaderEnds })),
        ...(engineDrs ? [] : drsBanners(drsPlan, { ends: leaderEnds })),
        ...controlBanners({ events: visibleEvents, rules: controlRules }),
      ],
      tau.current,
    );
    // Past the flag the picture is for who celebrates: nothing over it.
    if (!replay && !leaderFinished) {
      banner = currentBanner(bannerQueue.current, realNow, tau.current);
    }
  }

  // ---- HUD-3 pit widget: your cars' stops from the engine's pit phase (pitTimer.js)
  const pitClocks = useRef(new Map());
  const battleMemo = useRef({});
  const pitEntries = userCars
    .map((car) => {
      const row = rowOf[car.id];
      if (!pitClocks.current.has(car.id)) pitClocks.current.set(car.id, createPitClock());
      const clockState = row && !row.out ? stepPitClock(pitClocks.current.get(car.id), row.pose, tau.current, now() / 1000) : null;
      return clockState ? { id: car.id, code: code(car.name), position: row.position, clock: clockState } : null;
    })
    .filter(Boolean);
  // HUD-PIT HP-2 (§3.2 «Pit dentro de la tarjeta»): the stop's clock goes into the card of each of your cars that is
  // running; the widget over the picture stays only for a car without a running card.
  const cardClockOf = Object.fromEntries(
    pitEntries.map((entry) => [entry.id, pitCardOf({ clock: entry.clock, pose: rowOf[entry.id]?.pose, realNow, exitReal: pitClocks.current.get(entry.id)?.exitReal ?? null })]),
  );
  const widgetEntries = pitEntries.filter((entry) => byId[entry.id]?.status !== "running" || flagged(byId[entry.id]));
  // HUD-PIT HP-2 (§3.2 «Radio», RF-CMD-03): the card's radio channel - the orders given from the cards and the engineer's calls.
  const cardRadio = useRef(null);
  if (!cardRadio.current) cardRadio.current = createCardRadio();
  const onSaid = (said) => sayOrder(cardRadio.current, { ...said, at: now() / 1000, reply: false });
  const pitCar = pitDialogId ? byId[pitDialogId] : null;
  const pitRow = pitCar ? rowOf[pitCar.id] : null;
  const closePitDialog = () => setPitDialogId(null);
  // A car that retires or finishes takes its dialog (and the hold) with it.
  const pitGone = Boolean(pitDialogId && (!pitCar || pitCar.status !== "running"));
  useEffect(() => {
    if (pitGone) setPitDialogId(null);
  }, [pitGone]);

  // ---- the flag state over the picture (RF-SIM-10): colour and words, never colour alone
  const flag = redFlag
    ? { kind: "red", label: t("Bandera roja", "Red flag") }
    : scWindow
      ? scWindow.virtual
        ? { kind: "vsc", label: t("Coche de seguridad virtual", "Virtual safety car") }
        : { kind: "sc", label: [t("Coche de seguridad", "Safety car"), scPhaseLabel(scIn ? "IN_THIS_LAP" : scPhase)].filter(Boolean).join(" · ") }
      : leaderFinished
        ? { kind: "chequered", label: t("Bandera a cuadros", "Chequered flag") }
        : yellows.length > 0
          ? yellowFlag(circuit, yellows)
          : !introDone.current
            ? { kind: "session", label: startNow.phase === "formation" ? t("Vuelta de formación", "Formation lap") : t("Salida", "Start") }
            : { kind: "green", label: t("Bandera verde", "Green flag") };

  // A banner may be several laps later than the action (a steward decision).
  const recording = banner && in3D && HUD.banners.replay.enabled ? archive.find(banner.replayEvent) : null;
  const clip = banner && in3D ? offerReplay(bannerQueue.current, hasAction(recording) ? recording : null, realNow) : null;
  const replayDrivers = useRadioDetails(source);
  const onBannerReplay = clip
    ? (shown) => {
        const trigger = clip.type === "pass" ? "pass" : BANNER_REPLAY[shown.kind] || shown.kind;
        const config = trigger === "incident" || trigger === "contact" ? INCIDENT_REPLAY : REPLAY;
        const plan = planReplay({ trigger, event: clip, at: clip.at }, clip, { year: current.year, seed: current.seed ?? 0, config });
        if (!plan) return;
        dismissBanner(bannerQueue.current);
        replayQueue.current = { ...replayQueue.current, lastAt: Math.max(replayQueue.current.lastAt, clip.at) };
        startReplay(plan, clip);
      }
    : null;
  const chequeredUp = leaderFinished && winnerFlagAt !== null && tau.current < winnerFlagAt + HUD.finish.chequeredBannerSec;
  // VIEW-16 (HUD-C2): the lap countdown in the tower header (hud.json lapCountdown), from the leader's line crossings.
  const countdown = hudLive && !replay ? previewCountdown(lapCountdownOf({ laps: current.laps, completed: leader?.completed ?? 0, finished: leaderFinished })) : null;

  // ---- the broadcast plates (hud.json broadcast; BroadcastHud.js): the car on air (the director's subject
  // on TV, the followed car on a camera), the onboard band on the onboards, the lower third on TV and the
  // exterior cameras, your team's radio. Telemetry only from the step engine's pose (RF-SIM-01): the quick
  // mode has no speed, gear or revs to show, so it shows none.
  // INC-6 (HUD-R2 open item): the TV director's onboard insert is an onboard picture too - the band and its lower third.
  const tvOnboard = cameraMode === "tv" && in3D && director.current?.shotKind === "insert" && director.current?.camType === "onboard";
  const airView = tvOnboard ? "onboard" : broadcastViewOf(cameraMode, view === "camera" ? cameraSegmentOf(shownCamera) : null);
  const airRow = rowOf[tvSubjectId] && !rowOf[tvSubjectId].out && !rowOf[tvSubjectId].pose.gone ? rowOf[tvSubjectId] : null;
  const hideInstruments = onboardHidden(airView, onboardHud.enabled);
  const onAir = hudLive && !hideInstruments && !replay && !leaderFinished && airRow;
  const showBand = Boolean(onAir && source.steps && in3D && showsIn("telemetry", airView));
  const showPlate = Boolean(onAir && showsIn("plate", airView));
  const showSpeed = Boolean(showPlate && source.steps && showsIn("speed", airView));
  const airEra = { drs: Boolean(commands.drs), activeAero: Boolean(commands.activeAero) };
  const rpmScale = rpmScaleOf(current.year);
  broadcastPump.current = showBand || showSpeed
    ? () => {
        const car = airRow.car;
        const pose = source.sample(car, tau.current) || airRow.pose;
        telemetryBus.publish(telemetryFrameOf({ pose, car, year: current.year, rules: airEra, energy, words: chipWords(), scale: rpmScale }));
      }
    : null;
  const fastestNow = fastest && Number.isFinite(fastest.time) ? { label: t("VR", "FL"), code: code(names[fastest.carId] || ""), time: fastest.time } : null;
  const airClock = showPlate ? lapClockOf(airRow.car.history || [], tau.current, BROADCAST.plate.lastLapHoldSec) : null;
  const airBest = showPlate ? (airRow.car.history || []).filter((lap) => lap.end <= tau.current && !lap.retired && !lap.deleted && !lap.pit && lap.lap > 1).reduce((best, lap) => Math.min(best, lap.end - lap.start), Infinity) : null;
  const radioOn = hudLive && !replay && BROADCAST.radio.enabled
    ? radioNowOf(teamRadio.filter((message) => (userCars.some((car) => car.id === message.carId) || !message.carId)
      // No engine or tyre advice for a driver whose race is over: past the flag the radio is for the celebration.
      && !(BROADCAST.radio.untilFlag.includes(message.kind) && flagOf[message.carId]?.t <= source.radioTime(message))), source.radioTime, tau.current, BROADCAST.radio.showSec)
    : null;
  const voice = useDriverVoice(radioOn?.message, audio, !replay && playing && !auto.held, speed, userCars);

  // Match an onboard fight to its actual driver. On other cameras keep
  // the director's headline battle.
  const battle = airView === "onboard"
    ? battles.find(({ attacker, defender }) => attacker.car.id === tvSubjectId || defender.car.id === tvSubjectId)
    : battles[0];
  const battleOn = Boolean(BROADCAST.battle?.enabled && hudLive && !hideInstruments && !replay && !leaderFinished && battle && cameraMode !== "map");
  const battleKey = battleOn ? `${battle.attacker.car.id}|${battle.defender.car.id}` : null;
  const battleTrend = battleOn ? battleTrendOf(battleMemo.current, battleKey, tau.current, battle.gap) : null;

  // ---- VIEW-01: the HUD by zones over the picture (hudLayout.js, hud.json layout)
  const userIds = userCars.map((car) => car.id);
  // HUD-PIT HP-2 (§3.2 «Plegado», hud.json layout.cards.foldIn): on an onboard camera (3D) and while a replay is on air
  // the cards fold to their title and head.
  const foldContext = replay ? "replay" : in3D && view === "camera" && cameraSegmentOf(shownCamera) === "onboard" ? "onboard" : null;
  const zoneState = {
    cards: userCars.slice(0, 2).map((car) => ({ open: cardOpenOf({ id: car.id, zoned: shell.canZone, folds: cardFolds, focusId, userIds, foldContext }) })),
    mid: userCars.length > 1 && !current.finished && !commands.teamOrdersBanned,
    towerRows: towerRowsShown({ rows: towerRows, open: towerOpen }),
    towerFlag: true,
    towerModes: towerModes.length > 1,
    feedOpen: false,
    radioAccess: !replay,
    radioChat: feedOpen && !replay,
    map: cameraMode !== "map",
    centre: showBand ? "telemetry" : showPlate ? "plate" : null,
    centrePlate: showBand && showPlate,
    radio: Boolean(radioOn) && !feedOpen,
    flag: Boolean(flagBanner),
  };
  const spot = useRaceBreak({
    lap: displayLap, laps: current.laps,
    green: flag.kind === "green", sprint: sprint || current.sprint,
    paused: !playing, drawerOpen: compact && !!drawer, width: shell.box.w, height: shell.box.h,
    blocked: !source.steps || auto.held || !!replay || !!pitCar || pitEntries.length > 0 ||
      sceneView.loading || leaderFinished || over || !hudLive,
  });
  const stripHeight = !spot.active ? 0 : spot.unit ? spot.pausedHeight :
    (shell.box.h < 500 ? 48 : shell.box.h < 700 ? 60 : 78);
  const zones = shell.canZone ? hudZonesOf(shell.box, { ...zoneState, stripHeight }) : { zoned: false };
  const zoned = Boolean(zones.zoned);
  const clockMode = clockModeOf({ replay: Boolean(replay) });

  const eraNotes = [commands.drs && "DRS", commands.activeAero && t("Aero activa", "Active aero"), energy === "kers" ? "KERS" : energy ? "ERS" : null, refuel && t("Repostaje", "Refuelling")].filter(Boolean);
  const orderOptions = commands.teamOrders;
  const ORDER_LABEL = { free: t("Libres", "Race"), hold: t("Mantener", "Hold"), swap: t("Intercambiar", "Swap") };
  const orderIcons = { free: IconBattle, hold: IconLock, swap: IconShuffle };

  const finishButton = (
    <button type="button" className="mn-btn mn-btn--sm mn-btn--ghost lv-play__finish" onClick={skip(source.toFlag)} disabled={over}>
      <IconFastForward size={16} />
      {t("Al final", "To the flag")}
    </button>
  );

  return (
    <ImmersiveHost active={shell.immersive} portal={shell.canImmerse}>
    <div
      ref={rootRef}
      data-loading-3d={sceneView.loading ? "" : undefined}
      className={`lv lv--race${in3D ? " is-3d" : ""}${replay ? " is-replay" : ""}${zoned ? " is-zoned" : ""}${shell.immersive ? " is-immersive" : ""}`}
      style={{ ...zoneStyleOf(zones), "--hud-fade": String(Math.round(hudFade * 1000) / 1000), "--strip": stripHeight + "px" }}
      data-pocket={compact ? drawer || "track" : undefined}
      data-break={spot.active?.id}
      data-engine={source.kind}
      data-onboard={showBand ? "instruments" : hideInstruments ? "clean" : undefined}
      data-start={startNow.phase}
      data-hud-fade={Math.round(hudFade * 1000) / 1000}
      data-hud-hidden={hudFade <= 0 ? "" : undefined}
      data-sc={scPhase || undefined}
      data-flag-banner={zoned && flagBanner ? flagBanner.kind : undefined}
      data-clock-mode={clockMode}
      data-continuity={continuity.stats.corrected}
      data-testid="live-race"
    >
      {compact && !replay && (
        <RaceDock panel={drawer} setPanel={setPanel} drivers={userCars} rows={rowOf} code={code}
          lap={displayLap} laps={current.laps} flag={flag} orders={zoneState.mid}
          radio={radioOn && radioLine(career, radioOn.message, names)} />
      )}
      <StatusStrip flag={flag} clock={clock} airTemp={conditions.airC} rainChance={rainChance ?? current.weather.forecast ?? 0} rainRate={frameWeather?.rainRate} cloud={frameWeather?.radar?.cloud} change={change} trackTemp={trackTemp} wetness={wetness} waterMm={conditions.waterMm} rubber={conditions.rubber} rubberBand={conditions.rubberLevel ?? null} notes={[current.year, ...eraNotes].join(" · ")} raceControl={raceControlNow} />
      {frameWeather?.radar && <WeatherRadar radar={frameWeather.radar} surface={frameWeather.surface} circuit={circuit} />}

      {sceneView.loading && (
        <CircuitLoading phase={sceneView.phase} circuit={circuit} race={current.race} year={current.year} session={title || t("Carrera", "Race")}
          onMap={() => { setMirrorHeld(false); setView("map"); }} />
      )}
      <div className="lv-stage">
        {sceneView.mounted && (
          <CircuitScene
              active={in3D}
              onPhase={sceneView.onPhase}
              onFailure={() => {
                sceneView.onPhase("module");
                setMirrorHeld(false);
                setView("map");
              }}
              circuit={circuit}
              year={current.year}
              fullTank={Boolean(raceRules.fullTank)}
              round={current.race?.round ?? null}
              cars={stageCars}
              focusId={tvSubjectId}
              mode={cameraMode}
              wet={wetness > 0.2}
              lights={lightsOn}
              safetyCarOn={Boolean(scWindow && !scWindow.virtual && !scWindow.red)}
              clock={tau}
              sample={guardedSample}
              teams={teams}
              onPick={setFocusId}
              labels={{ near: t("Retransmisión en 3D", "3D broadcast") }}
              seed={current.seed}
              replayBuffer={replay?.clip}
              replay={replay ? { plan: replay.plan, clock: replayClock } : null}
              // HUD-C3 (hooks of CAM-5, CAM-C3, LOOK-C3/C4): the engine's safety car (snapshot.sc), the director's
              // shot on TV (scripts, SC sequences, framing), the session's place and hour for the sun, the engine's
              // weather and spray (in `cars` order), and the camera bus the sound's ear sits on.
              sc={scNow ?? null}
              // PF-3: the safety car read at every frame's race time, as the cars are (`sample`): `sc` alone was the
              // last render's, so the drawn car stood still between renders and then jumped 6-20 m.
              scSample={source.safetyCar}
              director={cameraMode === "tv" ? director.current : null}
              session={raceSession}
              weather={frameWeather}
              weatherAhead={weatherAhead}
              spray={sprayById ? stageCars.map((item) => sprayById[item.car.id] ?? null) : null}
              cameraBus={audio.cameraBus}
              // crowds (RF-3D-04): the GP's country (local drivers), the race log, the lights out and the last lap.
              crowd={{ country: current.race?.country ?? null, session: "race", events: visibleEvents, lightsOut: Boolean(introDone.current) || startNow.phase === "out", lastLap: displayLap >= current.laps }}
              // INCIDENTS INC-5 §3.2: the engine's impact, partLost, debris and marshals events for the debris and marshals.
              incidents={visibleEvents}
              // RF-SIM-10: the marshals work under a neutralisation or a yellow, never under green.
              neutralWindows={source.scWindows(leader?.car.id)}
              // RF-3D-04 / RF-HIS-00: the first three celebrate past the flag, unless a real death was that weekend's news.
              finish={{ laps: current.laps, sober: soberRace(current.race, current.year) }}
            />
        )}
        {!in3D && (
          <RaceStage
            circuit={circuit}
            year={current.year}
            cars={stageCars}
            camera={{ mode: cameraMode === "map" ? "map" : cameraMode === "tv" ? "tv" : "follow", x: cam.x, y: cam.y, heading: cam.heading, rotate: cameraMode !== "tv", view: viewWidth }}
            wet={wetness > 0.2}
            teams={teams}
            safetyCar={safetyCar}
            focusId={tvSubjectId}
            onPick={setFocusId}
            labels={{ map: t("Mapa del circuito", "Circuit map"), near: t("Cámara cenital", "Overhead camera"), box: "Box", sc: t("Coche de seguridad", "Safety car") }}
          />
        )}
        {(frameWeather ? frameWeather.rainRate > 0 : wetness > 0.2) && !in3D && <div className="lv-rain" style={{ opacity: Math.min(0.85, wetness + 0.15) }} aria-hidden="true" />}
        {(!introDone.current || restartLit.length > 0) && !in3D && lamps > 0 && (
          <div className="lv-lights" role="img" aria-label={t(`Semáforo de salida: ${lightsOn} de ${lamps} luces`, `Start lights: ${lightsOn} of ${lamps} lit`)} data-procedure={startNow.procedure || undefined}>
            {Array.from({ length: lamps }, (_, index) => (
              <span key={index} className={index < lightsOn ? "is-on" : ""} />
            ))}
          </div>
        )}
        <div className="lv-overlay">
          {!replay && introDone.current && tau.current < HUD.start.lightsOutBannerSec && (
            <div className="lv-banner is-go">{startNow.procedure === "redGreen" ? t("Luz verde", "Green light") : t("Se apagan los semáforos", "Lights out")}</div>
          )}
          {!replay && chequeredUp && (
            <div className="lv-banner">
              <IconFlag size={16} />
              {t("Bandera a cuadros", "Chequered flag")} · {leader?.car.name}
            </div>
          )}
          {!zoned && flagBanner && <FlagBanner banner={flagBanner} />}
          {!replay && <EventBanner banner={banner} {...replayDrivers} clip={clip} onReplay={onBannerReplay} />}
        </div>
        {hudLive && !replay && <PitTimer entries={widgetEntries} />}
        <SpeedCallout callout={auto.callout} reasonText={reasonText} />
        {replay && (
          <ReplayOverlay key={replay.key} plan={replay.plan} elapsed={replayClock.current} {...replayDrivers}
            paused={replay.paused} rate={replay.rate} onSkip={endReplay}
            onPause={() => setReplay((prev) => prev && { ...prev, paused: !prev.paused })}
            onRate={() => setReplay((prev) => prev && { ...prev, rate: prev.rate === 1 ? 0.5 : 1 })}
            onSeek={(seconds) => { replayClock.current = replay.plan.stingSec + Math.max(0, Math.min(replay.plan.contentSec - 0.001, seconds)); }}
          />
        )}
        {spot.active && <RaceBreak key={spot.active.id} slot={spot.active} unit={spot.unit} device={spot.device}
          close={spot.close} circuit={circuit} race={current.race} lap={displayLap} laps={current.laps} />}
        {battleOn && (
          <div className="lv-chip lv-chip--battle" key={battleKey}>
            <BattleGraphic
              position={battle.position}
              attacker={{ position: battle.position + 1, code: code(battle.attacker.car.name), color: battle.attacker.car.color }}
              defender={{ position: battle.position, code: code(battle.defender.car.name), color: battle.defender.car.color }}
              gap={battle.gap}
              trend={battleTrend}
            />
          </div>
        )}
      </div>

      {zones.rects?.centre && (showBand || showPlate) && (
        <div className="bc-zone" data-zone="centre" key={showBand ? "band" : "plate"}>
          {showBand ? (
            // INC-6 (HUD-R2 open item): on an onboard the lower third names the driver over the band (hud.json plate.views).
            <div className={`bc-stack${showPlate ? " has-plate" : ""}`} style={{ "--bc-plate-h": `${BROADCAST.plate.heightPx}px`, "--bc-plate-w": `${BROADCAST.plate.widthPx}px` }}>
              {showPlate && (
                <LowerThird who={{ position: airRow.position, name: airRow.car.name, team: airRow.car.teamName, ownTeam: teamOfCar(airRow.car), color: airRow.car.color }} clock={airClock} reference={fastestNow} ownBest={Number.isFinite(airBest) ? airBest : null} speed={null} />
              )}
              <TelemetryBand bus={telemetryBus} scale={rpmScale} who={{ position: airRow.position, code: code(airRow.car.name), color: airRow.car.color }} />
            </div>
          ) : (
            <LowerThird
              who={{ position: airRow.position, name: airRow.car.name, team: airRow.car.teamName, ownTeam: teamOfCar(airRow.car), color: airRow.car.color }}
              clock={airClock}
              reference={fastestNow}
              ownBest={Number.isFinite(airBest) ? airBest : null}
              speed={showSpeed ? { bus: telemetryBus } : null}
            />
          )}
        </div>
      )}
      {zones.rects?.flag && flagBanner && (
        <div className="bc-zone" data-zone="flag">
          <FlagBanner banner={flagBanner} />
        </div>
      )}
      {zones.rects?.radio && feedOpen && !replay && (
        <div className="bc-zone rc-zone" data-zone="radio">
          <RadioChat entries={feedEntries} details={replayDrivers} onClose={closeChat} />
        </div>
      )}
      {zones.rects?.radio && !feedOpen && radioOn && (
        <div className="bc-zone" data-zone="radio" key={`radio-${radioOn.at}`}>
          <RadioPlate radio={radioOn} details={replayDrivers} onOpen={() => setFeedOpen(true)}
            name={byId[radioOn.message.carId]?.name || t("Muro", "Pit wall")} color={byId[radioOn.message.carId]?.color || userCars[0]?.color} text={radioLine(career, radioOn.message, names)} />
        </div>
      )}

      {showTower && <TimingTower
        label={t("Torre de tiempos", "Timing tower")}
        title={title}
        subtitle={
          <>
            {t("Vuelta", "Lap")} <b>{displayLap}</b>/{current.laps}
          </>
        }
        modes={{ value: towerMode, onChange: setTowerMode, options: towerModes.map((value) => ({ value, label: towerModeName(value) })) }}
        rows={towerRows}
        onPick={(id) => { setFocusId(id); if (compact) setPanel(null); }}
        flag={flag}
        fold={zoned || compact ? { open: towerOpen, onToggle: setTowerOpen, rows: HUD.layout.blocks.tower.foldedRows } : null}
        countdown={countdown}
        lap={{ now: displayLap, of: current.laps }}
      />}

      <section className="lv-cards" aria-label={t("Órdenes", "Orders")}>
        {userCars.map((car, index) => (
          <React.Fragment key={car.id}>
            {index === 1 && (
              <div className="lv-cards__mid" data-zone="mid">
                {!current.finished && !commands.teamOrdersBanned && (
                  <div className="lv-orders__team">
                    <span><IconHeadset size={14} />{t("Órdenes de equipo", "Team orders")}</span>
                    <Segmented label={t("Órdenes de equipo", "Team orders")} value={current.teamOrders[userTeam] || "free"} onChange={(value) => command("setTeamOrder", userTeam, value)} options={orderOptions.map((value) => {
                      const Icon = orderIcons[value];
                      return { value, label: <>{Icon && <Icon size={15} />}{ORDER_LABEL[value]}</> };
                    })} />
                  </div>
                )}
              </div>
            )}
            <DriverCard
              car={previewCar(carAtPose(car, rowOf[car.id]?.pose))}
              row={rowOf[car.id]}
              state={current}
              commands={commands}
              command={command}
              steps={source.steps}
              supports={source.supports}
              pitThisLap={(((rowOf[car.id]?.pose?.progress ?? 0) % 1) + 1) % 1 < circuit.pit.entry}
              focused={focusId === car.id}
              onFocus={() => setFocusId(car.id)}
              onPitDialog={() => setPitDialogId(car.id)}
              flag={HUD.finish.foldPanel && flagged(car) ? { pos: flagOf[car.id]?.pos ?? rowOf[car.id]?.position ?? car.position } : null}
              vscDelta={vscNow ? vscDeltaOf(vscNow, carIndex[car.id], raceRules) : null}
              clock={tau.current}
              zone={index < 2 ? `card${index}` : undefined}
              fold={zoned && HUD.layout.cards.foldable ? { open: zoneState.cards[index]?.open ?? true, onToggle: (open) => setCardFolds((folds) => ({ ...folds, [foldKeyOf(car.id, foldContext)]: !open })) } : null}
              neutral={scWindow && !scWindow.red ? { sc: !scWindow.virtual, vsc: Boolean(scWindow.virtual) } : null}
              pitClock={cardClockOf[car.id] ?? null}
              radio={radioOf(cardRadio.current, car.id, realNow)}
              radioMemo={cardRadio.current}
              realNow={realNow}
              onSaid={onSaid}
            />
          </React.Fragment>
        ))}
      </section>

      {pitCar && (
        <PitDialog
          open={Boolean(pitCar && pitCar.status === "running")}
          onClose={closePitDialog}
          car={pitCar}
          strategyLap={source.steps ? (pitRow?.pose?.laps ?? pitCar.lastLapRaced ?? 0) + 1 : current.lap}
          progress={source.steps ? Object.fromEntries(rows.map((item) => [item.car.id, item.pose?.progress])) : undefined}
          onStrategy={(plan, mode) => {
            command("setStrategy", pitCar.id, plan);
            if (mode) command("setMode", pitCar.id, mode);
            closePitDialog();
          }}
          state={current}
          rules={towerRules}
          commands={commands}
          circuit={circuit}
          share={pitRow ? (((pitRow.pose.progress ?? 0) % 1) + 1) % 1 : null}
          position={pitRow && !pitRow.out ? pitRow.position : null}
          tyreLife={tyresAt(pitCar, pitRow?.pose, towerRules).life}
          pitThisLap={(((pitRow?.pose?.progress ?? 0) % 1) + 1) % 1 < circuit.pit.entry}
          defaultFuel={pitFuelDefault(current, pitCar)}
          minFuel={pitFuelLeast(pitCar, (((pitRow?.pose?.progress ?? 0) % 1) + 1) % 1 < circuit.pit.entry)}
          maxFuel={Math.max(1, Math.min(current.laps - current.lap + 1, RACE.maxRefuelLaps(current, pitCar)))}
          neutralised={scWindow && !scWindow.red ? (scWindow.virtual ? "vsc" : "sc") : null}
          onConfirm={(compound, options, preview) => {
            command("requestPit", pitCar.id, compound, options);
            // GS-15 (HUD-C2): the dialog's line-to-line estimate rides with the stop to the pit widget.
            if (!pitClocks.current.has(pitCar.id)) pitClocks.current.set(pitCar.id, createPitClock());
            setPitEstimate(pitClocks.current.get(pitCar.id), pitEstimateOf(preview, scWindow && !scWindow.red ? (scWindow.virtual ? "vsc" : "sc") : null));
            closePitDialog();
          }}
          onCancelCall={() => {
            command("cancelPit", pitCar.id);
            if (pitClocks.current.has(pitCar.id)) setPitEstimate(pitClocks.current.get(pitCar.id), null);
            closePitDialog();
          }}
        />
      )}

      <aside className={`lv-side${zoned && !feedOpen ? " is-feed-closed" : ""}`} aria-label={t("Pista", "Track")}>
        {zoned && !replay && (
          <span className="lv-side__radio">
            <button type="button" ref={radioButton} className="rc-toggle" aria-expanded={feedOpen}
              aria-label={feedOpen ? t("Plegar la radio", "Collapse radio") : t("Desplegar la radio", "Expand radio")}
              onClick={() => setFeedOpen((open) => !open)}>
              <IconRadio size={15} /> Radio
            </button>
          </span>
        )}
        {!compact && cameraMode !== "map" && <HudMiniMap circuit={circuit} cars={stageCars} focusId={tvSubjectId} rules={raceRules} box={shell.box} zoned={zoned} label={t("Minimapa", "Mini map")} />}
        {!zoned && !replay && (!compact || drawer === "radio") && <RadioChat entries={feedEntries} details={replayDrivers} onClose={compact ? () => setPanel(null) : undefined} />}
      </aside>

      <PlaybackBar
        playing={playing}
        onPlay={() => setPlaying((value) => !value)}
        disabled={done}
        speeds={speedsOf()}
        speed={speed}
        onSpeed={auto.choose}
        autoSpeed={{ enabled: auto.enabled, onToggle: auto.setEnabled }}
        held={auto.held}
        views={{ value: view, onChange: setView, options: viewsOf().map((value) => ({ value, label: viewName(value) })) }}
        car={{ label: code(focusName), onStep: (step) => setFocusId((id) => stepCar(towerOrder, id, step)) }}
        cameraLabel={cameraLabel}
        onCamera={onCamera}
        onboardHud={in3D && airView === "onboard" ? onboardHud : null}
        fastForwardMap={has3D && LIVE_VIEW.fastForward.userToggle ? { enabled: ffMap, onToggle: setFfMap, atSpeed: LIVE_VIEW.fastForward.mapAtSpeed } : null}
      >
        <button type="button" className="mn-btn mn-btn--sm" onClick={skip(source.next)} aria-label={t("Siguiente evento", "Next event")} title={t("Saltar al siguiente evento", "Skip to the next event")} disabled={over}>
          <IconNextEvent size={16} />
          <span className="wk-hide-md">{t("Siguiente evento", "Next event")}</span>
        </button>
        <button type="button" className="mn-btn mn-btn--sm mn-btn--ghost" onClick={skip(source.oneLap)} aria-label={t("Una vuelta", "One lap")} title={t("Una vuelta", "One lap")} disabled={over}>
          <IconLap size={16} />
          <span className="wk-hide-md">{t("Una vuelta", "One lap")}</span>
        </button>
        {!compact && finishButton}
        <SoundControl audio={audio} driverVoice={voice} />
        <ImmersiveToggle shell={shell} />
      </PlaybackBar>
      {compact && finishButton}
    </div>
    </ImmersiveHost>
  );
}
