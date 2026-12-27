/**
 * Practice, qualifying and the sprint shootout, played from the pit wall (DESIGN.md §6.5;
 * RF-WKD-02/03/05, RF-CMD-04): the same wall as the race - timing tower left, the circuit
 * in 3D or the 2D map in the centre, your drivers right, playback underneath - over the
 * session clock of an interactive session (engine/sessionSim).
 *
 * Nothing leaves the garage on its own. Each of your cars gets a run plan - programme,
 * laps, fuel and tyre set in practice; tyre set, push laps, style and, where the era
 * qualified on race fuel, the fuel in qualifying - and goes out when you press "Salir a
 * pista". On track: the lap clock and the sectors against the session's and the driver's
 * best, "Abortar vuelta" on a flying lap and "Volver a boxes". Rivals do their own runs.
 * At the flag the cars finish the lap they are on; the knockout drops the slowest and the
 * next segment starts. Single-lap qualifying sends each car out at its slot in run order:
 * you set the fuel and tyre for it. The session runs in-thread (it is a few lap decisions
 * a minute); the same seed and orders replay it (RF-SIM-15).
 *
 * Playback (HUD-1 of F1M24-GAMEPLAY): the same 1-16 scale as the race (RF-CMD-04, before
 * 1-60), the starting speed per session from data/balance/live-view.json, auto-speed when
 * your car leaves the garage, starts a flying lap or comes in and at the flag, "next event",
 * and the view (practice opens on the map) apart from the camera. The engine runs in fixed
 * steps whatever the speed, so none of it changes the session (RNF-05).
 *
 * Tower and run card (HUD-2 of F1M24-GAMEPLAY): the tower's modes from data/balance/hud.json
 * (best, last flying lap, its sectors in purple / green / yellow with words, tyre), out-lap
 * and in-lap tags, and a header tinted by the flag with its words (a yellow, when the
 * session engine waves one - SES-3 - says its sector). Each run card names the car's phase in
 * the §1.7 terms (garage, leaving the garage, out lap, preparing, flying, in lap) and, when the
 * engine gives it (SES-2 boxRequest.distanceM), how far the pit entry is.
 *
 * Continuity, zones and sound (HUD-C1 of F1M24-CHINA: GS-01, VIEW-01, AUD-C1): the cars are drawn through
 * the same continuity guard as the race (raceClock.createContinuity; a skip, the next event or a new segment
 * is a seek), the HUD sits in zones over the picture with the immersive live mode (HudZones.js, hudLayout.js,
 * hud.json layout), and the sound gets the playback speed in every frame.
 *
 * Selector, fast forward and radio (HUD-C2 of F1M24-CHINA: VIEW-14, VIEW-17, AUD-C3 the hook in sessions): the same
 * camera ring by era, held mirror and kept camera on a new focus as the race, the optional map in fast forward, and the
 * session engineer's radio (engine/sessionSim state.radio, SES-C1) in the feed in its own words (sessionRadioTexts.js)
 * and, with the session's log, in every audio frame with the side of each of your cards.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SESSION_BALANCE, advanceTo, carStatus, command, createSession, defaultCompound, nextSegment, runSegmentToEnd, sessionBestSectors, sessionRadioAt, sessionResult, sessionWingsAt } from "../engine/sessionSim";
import { Segmented, Tyre, readableOn } from "./atoms";
import { Feed, HudMiniMap, PlaybackBar, SectorBars, SpeedCallout, StatusStrip, TimingTower } from "./Broadcast";
import { boxDistanceOf, distanceText, isInPhase, isOutPhase, lapSectorsOf, runPhaseOf, runPhaseText, sessionYellowsAt, towerModeName, towerModesFor, yellowFlag } from "./tower";
import { HUD, LIVE_VIEW, cameraModeOf, cameraName, cameraOnFocus, cameraRingOf, cameraSegmentOf, createFastForward, cycle, defaultCameraOf, defaultSpeedOf, defaultViewOf, fastForwardStep, isMirrorKey, mirrorCameraOf, pickViewDuringFastForward, radioForAudio, rateOf, reasonText, runToNextSessionEvent, segmentName as cameraSegmentName, sessionTriggers, speedsOf, stepCar, viewName, viewsOf } from "./playback";
import { sessionRadioText } from "./sessionRadioTexts";
import useAutoSpeed from "./useAutoSpeed";
import { IconCheck, IconExit, IconFlag, IconFuel, IconLock, IconNextEvent, IconPit, IconPlay, IconTimer, IconTyre, IconWrench } from "./icons";
import { clockModeOf, createContinuity } from "./raceClock";
import { sessionCarAt } from "./sessionClock";
import { FoldToggle, ImmersiveHost, ImmersiveToggle, useHudShell } from "./HudZones";
import { LAYOUT, cardOpenOf, hudZonesOf, towerRowsShown, zoneStyleOf } from "./hudLayout";
import { QualiBanner, QualiPlate, QualiTower, SectorLights, TyreSets } from "./QualiHud";
import { QUALI, flyingLapOf, lapLightsOf, qualiBannerOf, qualiBoardOf, qualiClockOf, qualiClockWords, qualiFoldOf, qualiVariantOf, referenceSectors, runStateOf, runStateText, tyreSetsOf, usesQualiHud, visibleSectorBests } from "./qualiModel";
import { timeShareAtDistance } from "../engine/trackGeometry";
import { LowerThird } from "./BroadcastHud";
import { useManager } from "./context";
import { BROADCAST, broadcastViewOf, lapClockOf, showsIn } from "./broadcastModel";
import { sessionConditionsOf } from "./hudConditions";
import { garageWorkOf, localClockOf } from "../engine/sessionSim/session";
import { sessionLookOf, sessionWeatherOf } from "../three/lighting/session";
import { mandatoryDryTyre } from "../engine/sessionSim/sessionClimate";
import { liveView } from "../engine/weather/live";
import { useRainChance } from "./useRainChance";
import { useWeatherOutlook } from "./weatherOutlook";
import WeatherRadar from "./WeatherRadar";
import RaceStage from "./RaceStage";
import { COMPOUND, PROGRAM, QUALI_STYLE, lapTime, t } from "./texts";
import { canRender3D } from "../three/support";
import { useRaceAudio } from "../three/audio";
import SoundControl from "../three/audio/SoundControl";
import "./styles/weekend.css";
// HUD-R2: the pit-board skin of the zoned HUD, last so it dresses what the blocks' own sheets lay out.
import { onboardHidden, useOnboardHud } from "./onboardHud";
import "./styles/hudR2.css";
import "./styles/liveInstruments.css";

import CircuitLoading, { CircuitScene, useCircuitView } from "./CircuitLoading";

const LIMITS = SESSION_BALANCE.limits;
const PROGRAMMES = Object.keys(SESSION_BALANCE.programmes).filter((key) => !key.startsWith("$"));

const code = (name = "") => {
  const parts = name.split(" ").filter((part) => part && !/^(jr|sr|ii|iii)\.?$/i.test(part));
  return (parts[parts.length - 1] || name).replace(/[^\p{L}]/gu, "").slice(0, 3).toUpperCase();
};

const mmss = (seconds) => {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

const signed = (value) => `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(3)}`;

const PHASE = {
  garage: () => t("En boxes", "In garage"),
  queued: () => t("Saliendo", "Leaving"),
  out: () => t("Vuelta de salida", "Out lap"),
  flying: () => t("Vuelta lanzada", "Flying lap"),
  cool: () => t("Enfriando", "Cool-down"),
  in: () => t("Vuelta de entrada", "In lap"),
  pitlane: () => t("Entrando al box", "Pit lane"),
};

const SHORT_PHASE = {
  garage: () => t("Box", "Box"),
  queued: () => t("Sale", "Out"),
  out: () => t("Salida", "Out"),
  flying: () => t("Lanzada", "Flying"),
  cool: () => t("Enfría", "Cool"),
  in: () => t("Entra", "In"),
  pitlane: () => t("Box", "Box"),
};

/** A phase's words, long or short, for today's phases and the §1.7 ones (SES-2). */
const phaseWord = (status, short = false) => status?.garageWork ? runStateText("working", short)
  : (short ? SHORT_PHASE : PHASE)[status?.phase]?.() ?? runPhaseText(runPhaseOf(status));

/** The plan a driver's card starts with, before the player touches it. */
const startPlan = (engine, kind) => {
  const compound = defaultCompound(engine);
  return kind === "practice" ? { programme: "setup", laps: SESSION_BALANCE.programmes.setup.laps, fuel: null, compound, set: "new" } : { push: 1, fuel: null, compound, set: "new", style: "normal" };
};

/** A − n + stepper for laps and fuel. */
const Stepper = ({ label, value, min, max, onChange, unit, disabled }) => (
  <div className="lv-step" role="group" aria-label={label}>
    <button type="button" className="mn-icon-btn" onClick={() => onChange(Math.max(min, value - 1))} disabled={disabled || value <= min} aria-label={t(`Menos ${label.toLowerCase()}`, `Less ${label.toLowerCase()}`)}>
      −
    </button>
    <b>
      {value}
      {unit ? <small> {unit}</small> : null}
    </b>
    <button type="button" className="mn-icon-btn" onClick={() => onChange(Math.min(max, value + 1))} disabled={disabled || value >= max} aria-label={t(`Más ${label.toLowerCase()}`, `More ${label.toLowerCase()}`)}>
      +
    </button>
  </div>
);

/** The sets left of each compound: pick one, new or used (RF-WKD-05). */
const TyrePicker = ({ sets, compound, set, onChange, locked, wet }) => {
  // Rain tyres only when there is water about (or when one is already chosen).
  const compounds = [...new Set(sets.map((entry) => entry.compound))].filter((value) => wet || compound === value || (value !== "inter" && value !== "wet"));
  const of = (value) => sets.filter((entry) => entry.compound === value);
  const fresh = of(compound).filter((entry) => entry.laps === 0).length;
  const used = of(compound).filter((entry) => entry.laps > 0).sort((a, b) => a.laps - b.laps)[0];
  return (
    <div className="lv-tyres">
      <div className="lv-tyres__row" role="radiogroup" aria-label={t("Neumático", "Tyre")}>
        {compounds.map((value) => {
          const left = of(value).filter((entry) => entry.laps === 0).length;
          return (
            <button
              type="button"
              role="radio"
              key={value}
              aria-checked={value === compound}
              className={`lv-tyres__pick${value === compound ? " is-active" : ""}`}
              onClick={() => onChange({ compound: value, set: left ? "new" : "used" })}
              disabled={locked && value !== compound}
              title={`${COMPOUND[value]()} · ${t(`${left} nuevos`, `${left} new`)}`}
              aria-label={`${COMPOUND[value]()} · ${t(`${left} nuevos`, `${left} new`)}`}
            >
              <Tyre compound={value} size={20} />
              <small>{left}</small>
            </button>
          );
        })}
      </div>
      {!locked && (
        <Segmented
          label={t("Juego", "Set")}
          value={set === "used" && used ? "used" : "new"}
          onChange={(value) => onChange({ compound, set: value })}
          options={[
            { value: "new", label: fresh ? t(`Nuevo (${fresh})`, `New (${fresh})`) : t("Sin nuevos", "None new") },
            ...(used ? [{ value: "used", label: t(`Usado ${used.laps} v`, `Used ${used.laps} L`) }] : []),
          ]}
        />
      )}
    </div>
  );
};

/** Sector chips of the lap under way: purple session best, green personal best, yellow slower. */
const Sectors = ({ status, car, best }) => {
  const own = car.bestSectors || [];
  const chips = [0, 1, 2].map((index) => {
    const value = status.sectors[index];
    if (value === undefined) return { index, tone: "", text: `S${index + 1}` };
    const tone = value <= best[index] + 1e-9 ? "is-best" : own[index] === undefined || value < own[index] ? "is-pb" : "is-slow";
    return { index, tone, text: value.toFixed(3) };
  });
  return (
    <div className="lv-sectors" aria-label={t("Sectores", "Sectors")}>
      {chips.map((chip) => (
        <span key={chip.index} className={`lv-sectors__chip ${chip.tone}`}>
          {chip.text}
        </span>
      ))}
    </div>
  );
};

export default function SessionLive({ kind, options, entrants, circuit, year, baseLap, trackTemp = 32, rainChance = 0, onRun, onPhase, setupFor, onTune, editing = false, onDone, doneLabel, compact = false }) {
  const has3D = useMemo(() => canRender3D(), []);
  const engineRef = useRef(null);
  if (!engineRef.current) engineRef.current = createSession(options);
  const engine = engineRef.current;
  const [running, setPlaying] = useState(true);
  const playing = running && !editing;
  // RF-CMD-04 / HUD-1: the 1-16 scale, the starting speed of this session and auto-speed.
  const auto = useAutoSpeed({ initial: defaultSpeedOf(kind) });
  const speed = auto.speed;
  // user-camera-lock: the view apart from the camera (practice opens on the map).
  // VIEW-14 (HUD-C2): the ring by era from cameras.json in broadcast.json's order.
  const cameraList = useMemo(() => cameraRingOf({ has3D, year }), [has3D, year]);
  const [viewPick, setViewPick] = useState(() => defaultViewOf(kind, has3D));
  const [cameraPick, setCameraPick] = useState(() => defaultCameraOf(cameraList, has3D));
  const onboardHud = useOnboardHud();
  // VIEW-17 (HUD-C2): the optional map in fast forward, the player's view and camera given back when the speed drops.
  const [ffMap, setFfMap] = useState(Boolean(LIVE_VIEW.fastForward.enabled));
  const fastForward = useRef(createFastForward());
  const ffShown = fastForwardStep(fastForward.current, { view: viewPick, camera: cameraPick, speed, enabled: ffMap, has3D });
  useEffect(() => {
    if (ffShown.settle) setViewPick(ffShown.settle);
  }, [ffShown.settle]);
  const setView = (value) => {
    pickViewDuringFastForward(fastForward.current);
    setViewPick(value);
  };
  // VIEW-14: the rear-view camera while its key is held (live-view.json views.mirror).
  const mirrorCamera = useMemo(() => mirrorCameraOf({ has3D, year }), [has3D, year]);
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
  const shownCamera = mirrorHeld && mirrorCamera ? mirrorCamera : ffShown.camera;
  const cameraMode = mirrorHeld && mirrorCamera ? mirrorCamera : cameraModeOf(view, ffShown.camera);
  const in3D = has3D && cameraMode !== "map";
  const sceneView = useCircuitView(in3D);
  const in3DRef = useRef(false);
  const users = entrants.filter((entry) => entry.isUser);
  const [focusId, setFocusRaw] = useState(users[0]?.id ?? entrants[0]?.id);
  // VIEW-14: a new car to follow keeps the camera's type.
  const setFocusId = useCallback(
    (next) => {
      setFocusRaw(next);
      setCameraPick((value) => cameraOnFocus(value, cameraList, has3D));
    },
    [cameraList, has3D],
  );
  // VIEW-01: the shell (zones, immersive) and what the viewer has folded.
  const rootRef = useRef(null);
  const shell = useHudShell(rootRef, { defaultOn: !compact });
  const [cardFolds, setCardFolds] = useState({});
  const [towerOpen, setTowerOpen] = useState(false);
  const [feedOpen, setFeedOpen] = useState(HUD.layout.blocks.side.feedOpen);
  // GS-01: the continuity guard over the poses drawn (live-view.json continuity).
  const continuity = useMemo(() => createContinuity({ circuit, lapRef: baseLap, config: LIVE_VIEW.continuity }), [circuit, baseLap]);
  // tower-modes (HUD-2): the session's modes from hud.json tower.session.
  const towerModes = useMemo(() => towerModesFor({ session: kind, year }), [kind, year]);
  const [towerMode, setTowerMode] = useState(towerModes[0]);
  const [plans, setPlans] = useState(() => Object.fromEntries(users.map((user) => [user.id, startPlan(engine, kind)])));
  const [, setFrame] = useState(0);
  const tau = useRef(0);
  const seen = useRef(0);
  const radioSeen = useRef(0);
  const phases = useRef({});
  const feedRef = useRef([]);
  // Q-HUD: the banner on screen and since when (real milliseconds).
  const bannerHeld = useRef({ shown: null, since: 0 });
  const playRef = useRef({ playing, auto });
  playRef.current = { playing: playing && !auto.held, auto, loading: sceneView.loading };
  const callbacks = useRef({ onRun, onPhase });
  callbacks.current = { onRun, onPhase };
  const repaint = () => setFrame((value) => (value + 1) % 1e9);
  const byId = useMemo(() => Object.fromEntries(entrants.map((entry) => [entry.id, entry])), [entrants]);
  const names = useMemo(() => Object.fromEntries(entrants.map((entry) => [entry.id, entry.name])), [entrants]);
  const worldTeams = useManager()?.career?.world?.teams;
  const teamOfCar = (id) => worldTeams?.[byId[id]?.teamId]; // a team you built shows its badge (RF-CAR-06)
  const teamOrder = useMemo(() => [...new Set(entrants.map((entry) => entry.teamId))], [entrants]);
  const teams = useMemo(() => teamOrder.map((teamId, index) => ({ id: teamId, color: entrants.find((entry) => entry.teamId === teamId)?.color, slot: index / Math.max(1, teamOrder.length - 1) })), [teamOrder, entrants]);
  const segment = engine.segments[engine.segment];
  const segmentName = segment.name;

  // The view's copy of each car: the engine's lap records, drawn from the garage.
  const viewCars = useMemo(
    () =>
      engine.cars.map((car) => ({
        ...byId[car.id],
        id: car.id,
        history: car.history,
        garage: true,
        status: "session",
        compound: "soft",
        boxSlot: teamOrder.indexOf(byId[car.id]?.teamId) / Math.max(1, teamOrder.length - 1),
        garageBay: entrants.filter((entry) => entry.teamId === byId[car.id]?.teamId).findIndex((entry) => entry.id === car.id),
        // PF-1 b: the garage layout of the whole row (three/pitGarages.js) - how many teams and cars per team.
        teamCount: teamOrder.length,
        garageBays: Math.max(2, ...teamOrder.map((teamId) => entrants.filter((entry) => entry.teamId === teamId).length)),
      })),
    // A new segment gives every car a new history array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [engine, byId, teamOrder, engine.segment],
  );

  // Engine events since the last frame: runs back in the garage (setup feedback), the
  // feed, and your cars' phases (setup changes only in the garage).
  const digest = useCallback(() => {
    const events = engine.events;
    // HUD-1 auto-speed: the new events and the phases your cars have just entered.
    const fresh = events.slice(seen.current);
    const entered = [];
    for (; seen.current < events.length; seen.current += 1) {
      const event = events[seen.current];
      const entry = byId[event.carId];
      const mine = entry?.isUser;
      const name = entry?.name || "";
      const push = (text, extra = {}) => feedRef.current.unshift({ key: `${seen.current}`, at: event.t, kind: mine ? "radio" : "race", alert: Boolean(mine), text, ...extra });
      if (event.type === "best") push(t(`Vuelta más rápida: ${name} ${lapTime(event.time)}`, `Fastest lap: ${name} ${lapTime(event.time)}`));
      else if (event.type === "pb" && mine) push(t(`${name} mejora: ${lapTime(event.time)}`, `${name} improves: ${lapTime(event.time)}`));
      else if (event.type === "abort" && mine) push(t(`${name} aborta la vuelta`, `${name} aborts the lap`));
      else if (event.type === "out" && mine) push(t(`${name} sale a pista con ${COMPOUND[event.compound]().toLowerCase()} y ${event.fuel} v de combustible`, `${name} goes out on ${COMPOUND[event.compound]().toLowerCase()} with ${event.fuel} laps of fuel`));
      else if (event.type === "run" && mine) {
        push(
          event.laps
            ? t(`${name} vuelve al box: ${event.laps} v cronometradas, mejor ${lapTime(event.best)}, media ${lapTime(event.average)}`, `${name} is back: ${event.laps} timed laps, best ${lapTime(event.best)}, average ${lapTime(event.average)}`)
            : t(`${name} vuelve al box sin tiempo`, `${name} is back without a time`),
        );
        callbacks.current.onRun?.(event);
      } else if (event.type === "eliminated") push(t(`${name} queda eliminado`, `${name} is knocked out`), { kind: mine ? "radio" : "race" });
      else if (event.type === "flag") push(t("Bandera a cuadros", "Chequered flag"), { kind: "race", alert: true });
    }
    // AUD-C3 (HUD-C2, SES-C1): the session engineer's radio (state.radio) in the feed, in its own words.
    const radioLog = Array.isArray(engine.radio) ? engine.radio : [];
    if (radioSeen.current > radioLog.length) radioSeen.current = radioLog.length;
    for (; radioSeen.current < radioLog.length; radioSeen.current += 1) {
      const message = radioLog[radioSeen.current];
      const text = sessionRadioText(message, names);
      if (text) feedRef.current.unshift({ key: `radio-${radioSeen.current}`, at: message.t, kind: "radio", alert: Boolean(message.alert), text });
    }
    if (feedRef.current.length > 40) feedRef.current.length = 40;
    users.forEach((user) => {
      const phase = carStatus(engine, user.id, engine.clock)?.phase;
      if (phases.current[user.id] !== phase) {
        if (phases.current[user.id] !== undefined) entered.push(phase);
        phases.current[user.id] = phase;
        callbacks.current.onPhase?.(user.id, phase);
      }
    });
    const triggers = sessionTriggers({ events: fresh, phases: entered, isUser: (id) => Boolean(byId[id]?.isUser) });
    if (triggers.length) playRef.current.auto.notify(triggers, engine.clock);
  }, [engine, byId, users, names]);

  // The session clock: real time times the speed; the engine is run up to it every frame.
  useEffect(() => {
    let last = performance.now();
    let lastPaint = 0;
    let handle = 0;
    const raf = typeof requestAnimationFrame !== "undefined" ? requestAnimationFrame : (fn) => setTimeout(() => fn(performance.now()), 50);
    const cancel = typeof cancelAnimationFrame !== "undefined" ? cancelAnimationFrame : clearTimeout;
    const tick = () => {
      const time = performance.now();
      const dt = Math.min(0.1, (time - last) / 1000);
      last = time;
      if (playRef.current.loading) {
        handle = raf(tick);
        return;
      }
      if (playRef.current.playing && !engine.over) {
        playRef.current.auto.tick(tau.current);
        tau.current += dt * rateOf(playRef.current.auto.machine.speed);
        advanceTo(engine, tau.current);
        if (engine.over) tau.current = engine.clock;
        digest();
      }
      continuity.frame(tau.current, clockModeOf({}));
      if (!in3DRef.current || time - lastPaint >= 90) {
        lastPaint = time;
        repaint();
      }
      handle = raf(tick);
    };
    handle = raf(tick);
    return () => cancel(handle);
  }, [engine, digest, continuity]);

  const now = tau.current;
  // HUD-4 status-strip-data: the session's local clock, air and track by the hour, and its rubber (engine/sessionSim).
  const strip = sessionConditionsOf(engine, now);
  // VIEW-19 (gap 10): the sun of this session, not the race's - the engine's local clock at the start of the
  // segment, the race's date and circuit (three/lighting/session.js); Race3D adds the segment clock.
  const lookSession = useMemo(
    () => (engine.schedule ? sessionLookOf({ clock: localClockOf(engine, 0), raceDate: engine.climateRace?.date, circuitId: engine.climateRace?.circuitId, year }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [engine, engine.segment, year],
  );
  // RF-SIM-11: the circuit, timing and audio read the same film. The team's
  // forecast refreshes on the radar clock, including after a jump in time.
  const live = engine.liveWeather;
  const sessionWeather = live ? liveView(live) : sessionWeatherOf(engine.wetness);
  const forecast = useRainChance(sessionWeather?.radar) ?? rainChance;
  const weatherOutlook = useWeatherOutlook(sessionWeather?.radar);
  const flag = engine.flag || now >= segment.duration;
  const over = engine.over;
  const alive = engine.cars.filter((car) => !car.eliminated);
  const statuses = Object.fromEntries(engine.cars.map((car) => [car.id, carStatus(engine, car.id, now)]));
  const ordered = [...alive].sort((a, b) => {
    const ba = statuses[a.id].best;
    const bb = statuses[b.id].best;
    if (ba !== null && bb !== null) return ba - bb || a.index - b.index;
    if (ba !== null) return -1;
    if (bb !== null) return 1;
    return a.index - b.index;
  });
  const out = engine.cars.filter((car) => car.eliminated);
  const pole = statuses[ordered[0]?.id]?.best ?? null;
  const cut = segment.drop ? ordered.length - segment.drop : Infinity;
  const completedSectors = sessionBestSectors(engine, now);
  const bestSectors = usesQualiHud(kind) ? visibleSectorBests(completedSectors, alive.map((car) => statuses[car.id])) : completedSectors;
  const positionOf = Object.fromEntries(ordered.map((car, index) => [car.id, index + 1]));

  const towerValue = (car, st, index) => {
    if (towerMode === "lastLap") return st.lastLap !== null && st.lastLap !== undefined ? lapTime(st.lastLap) : phaseWord(st, true);
    if (towerMode === "sectors") {
      const sectors = lapSectorsOf(car, now);
      return sectors ? <SectorBars sectors={sectors} best={bestSectors} own={car.bestSectors || []} /> : phaseWord(st, true);
    }
    if (towerMode === "tyres") {
      const compound = st.record?.compound || car.run?.set?.compound;
      return compound ? <Tyre compound={compound} age={car.run?.set?.laps} size={18} /> : phaseWord(st, true);
    }
    return st.best === null ? phaseWord(st, true) : index === 0 ? lapTime(st.best) : `+${(st.best - pole).toFixed(3)}`;
  };
  const rows = [
    ...ordered.map((car, index) => {
      const st = statuses[car.id];
      const runPhase = runPhaseOf(st);
      return {
        id: car.id,
        position: index + 1,
        code: code(byId[car.id]?.name),
        color: byId[car.id]?.color,
        team: teamOfCar(car.id),
        value: towerValue(car, st, index),
        flags: {
          user: byId[car.id]?.isUser,
          pit: runPhase === "GARAGE" && st.best !== null,
          danger: index >= cut && !over,
          eliminated: index >= cut && over,
          focus: car.id === focusId,
          outLap: HUD.tower.flags.outLap && isOutPhase(runPhase),
          inLap: HUD.tower.flags.inLap && isInPhase(runPhase),
        },
      };
    }),
    ...out.map((car, index) => ({
      id: car.id,
      position: ordered.length + index + 1,
      code: code(byId[car.id]?.name),
      color: byId[car.id]?.color,
      team: teamOfCar(car.id),
      value: t(`Fuera ${engine.segments[car.out]?.name ?? ""}`, `Out ${engine.segments[car.out]?.name ?? ""}`),
      flags: { user: byId[car.id]?.isUser, eliminated: true, focus: car.id === focusId },
    })),
  ];

  const stageCars = viewCars
    .filter((car) => !engine.cars.find((entry) => entry.id === car.id)?.eliminated)
    .map((car) => {
      const st = statuses[car.id];
      const compound = st.record?.compound || car.compound;
      return {
        car: { ...car, compound, spray: live ? engine.cars.find((entry) => entry.id === car.id)?.spray : undefined },
        code: code(car.name),
        pose: continuity.pose(car, now, sessionCarAt(engine, car, now, circuit)),
        row: { position: positionOf[car.id] },
        tag: runPhaseOf(st) === "PUSH" ? lapTime(st.elapsed) : st.best !== null ? lapTime(st.best) : phaseWord(st),
      };
    });

  // HUD-PIT HP-3 (RF-SIM-08, SRS 6.2): the engine's moving wings of each car at that instant (sessionWingsAt: DRS
  // free or in its zones, 2026 straight mode) copied onto the pose, as the race's trail does; Race3D eases them.
  const sample = useCallback(
    (car, at) => ({ ...continuity.pose(car, at, sessionCarAt(engineRef.current, car, at, circuit)), ...sessionWingsAt(engineRef.current, car.id, at) }),
    [circuit, baseLap, continuity],
  );

  // RF-3D-04: the same engines and ambience as the race, one frame per repaint.
  const audio = useRaceAudio({ seed: `${options?.seed ?? year}::${kind}`, year });
  useEffect(() => {
    if (!audio.enabled) return;
    audio.frame({
      tau: tau.current,
      // AUD-C1 (HUD-C1): the playback speed; the mix decides what to do with it (audio.json).
      speed: playRef.current.auto.machine.speed,
      playing: playing && !engine.over,
      mode: cameraMode,
      focusId,
      // AUD-C5: compound and local spray.
      cars: stageCars.map((item) => ({ id: item.car.id, teamId: item.car.teamId, compound: item.car.compound ?? null, spray: item.car.spray, pose: item.pose })),
      weather: sessionWeather,
      wetness: engine.wetness || 0,
      // AUD-C3 (HUD-C2, F1M24-CHINA §1.5 «Radio en sesiones»): the session's log and its engineer's radio with the race's
      // shape (SES-C1), the radio with the side of each of your cards for its pan.
      events: engine.events,
      radio: radioForAudio(sessionRadioAt(engine, tau.current), null, users),
      started: false,
    });
  });

  const lastSegment = engine.segment >= engine.segments.length - 1;
  const advance = () => {
    if (!lastSegment) {
      nextSegment(engine);
      tau.current = 0;
      continuity.frame(tau.current, "seek");
      seen.current = engine.events.length;
      setPlans(Object.fromEntries(users.map((user) => [user.id, startPlan(engine, kind)])));
      setPlaying(true);
      repaint();
    } else onDone(sessionResult(engine), engine);
  };
  const skip = () => {
    if (setupFor) {
      for (const { id } of users) command(engine, "autopilot", id, setupFor(id));
    }
    runSegmentToEnd(engine, { autopilot: true });
    tau.current = engine.clock;
    continuity.frame(tau.current, "seek");
    digest();
    repaint();
  };
  // RF-CMD-04 "saltar al siguiente evento": the engine's own fixed steps up to the next event
  // of live-view.json nextEvent (or a phase change of your cars), never past the segment.
  const nextEvent = () => {
    runToNextSessionEvent(engine, { userIds: users.map((user) => user.id), from: tau.current });
    tau.current = Math.max(tau.current, engine.clock);
    continuity.frame(tau.current, "seek");
    digest();
    repaint();
  };

  in3DRef.current = in3D;
  // The car arrows step through the tower by position; cars knocked out earlier are off the track.
  const towerOrder = rows.map((row) => ({ id: row.id, out: Boolean(engine.cars.find((car) => car.id === row.id)?.eliminated) }));
  const focusPose = stageCars.find((item) => item.car.id === focusId)?.pose || stageCars[0]?.pose || { x: 0, y: 0, heading: 0 };
  const sessionTitle = kind === "practice" ? t("Libres", "Practice") : segmentName === "Q" ? t("Clasificación", "Qualifying") : segmentName;
  const remaining = segment.singleLap ? t(`${alive.filter((car) => car.history.length === 0).length} por salir`, `${alive.filter((car) => car.history.length === 0).length} to go`) : flag ? t("Bandera", "Flag") : mmss(segment.duration - now);
  // flag-header-sectors (HUD-2): a yellow only when the session engine waves one (SES-3).
  const yellow = flag ? null : yellowFlag(circuit, sessionYellowsAt(engine, now));
  const flagState = flag
    ? { kind: "chequered", label: t(`${sessionTitle} · bandera a cuadros`, `${sessionTitle} · chequered flag`) }
    : yellow
      ? { ...yellow, label: `${sessionTitle} · ${yellow.label}` }
      : { kind: "green", label: t(`${sessionTitle} · pista abierta`, `${sessionTitle} · track open`) };
  const dropped = over && segment.drop ? ordered.slice(cut).map((car) => byId[car.id]?.name) : [];
  const nextName = engine.segments[engine.segment + 1]?.name;
  const formatNote = segment.singleLap
    ? t("Vuelta única: cada coche sale en su turno", "Single lap: each car goes out in its slot")
    : segment.lapLimit
      ? t(`Máximo ${segment.lapLimit} vueltas por piloto`, `${segment.lapLimit} laps per driver at most`)
      : mandatoryDryTyre(engine)
        ? t(`Neumático obligatorio: ${COMPOUND[segment.tyre]().toLowerCase()} nuevo`, `Mandatory tyre: new ${COMPOUND[segment.tyre]().toLowerCase()}`)
        : segment.raceFuel
          ? t("Con el combustible de la salida (parque cerrado)", "On race fuel (parc fermé)")
          : kind === "practice"
            ? t("Elige el plan y saca a tus pilotos", "Pick a plan and send your drivers out")
            : t("Elige neumático y vueltas, y a pista", "Pick tyres and laps, then go");

  const order = (name, carId, ...args) => {
    command(engine, name, carId, ...args);
    digest();
    repaint();
  };
  const setPlan = (carId, patch) => {
    setPlans((current) => {
      const next = { ...current, [carId]: { ...current[carId], ...patch } };
      if (segment.singleLap) command(engine, "setPlan", carId, next[carId]);
      return next;
    });
  };

  // The lower third (hud.json broadcast plate; BroadcastHud.js) on TV and the exterior cameras: the car
  // you follow on a timed lap or on its way, its running lap against the session's P1 and, at the line,
  // the lap with its delta. The session engine's pose has no gear or revs (only the step race has them),
  // so there is no onboard band here rather than a made-up one.
  const airView = broadcastViewOf(cameraMode, view === "camera" ? cameraSegmentOf(shownCamera) : null);
  const airCar = engine.cars.find((car) => car.id === focusId) || null;
  const airStatus = airCar ? statuses[airCar.id] : null;
  const showPlate = Boolean(!onboardHidden(airView, onboardHud.enabled) && airCar && !airCar.eliminated && airStatus && runPhaseOf(airStatus) !== "GARAGE" && showsIn("plate", airView));
  const poleCar = ordered[0] && statuses[ordered[0].id]?.best !== null ? ordered[0] : null;
  const airReference = poleCar ? { label: "P1", code: code(poleCar.name), time: statuses[poleCar.id].best } : null;

  // Q-HUD (QUALI-DRIVERS.md §2, DESIGN.md §6.6; RF-WKD-03, RF-WKD-07, RF-3D-04): qualifying's own HUD - the board by
  // best lap with the clock and the cut, the sector lights, the plate of the flying lap and the banners - from the
  // session engine's snapshot through components/qualiModel.js (read-only, RNF-05); hud.json quali (RNF-07).
  const qualiHud = usesQualiHud(kind);
  const variant = qualiVariantOf({ kind, segment, format: engine.format });
  const who = Object.fromEntries(engine.cars.map((car) => [car.id, { code: code(byId[car.id]?.name), name: byId[car.id]?.name, team: byId[car.id]?.teamName, ownTeam: teamOfCar(car.id), color: byId[car.id]?.color }]));
  const board = qualiHud
    ? qualiBoardOf({
        entries: alive.map((car) => ({ id: car.id, index: car.index, best: statuses[car.id].best, status: statuses[car.id], user: byId[car.id]?.isUser })),
        out: out.map((car) => ({ id: car.id, best: car.results?.[car.out]?.best ?? null, segmentName: engine.segments[car.out]?.name, user: byId[car.id]?.isUser })),
        drop: segment.drop || 0,
        variant,
        over,
      })
    : null;
  const qualiLights = qualiHud ? Object.fromEntries(alive.map((car) => [car.id, lapLightsOf({ car, status: statuses[car.id], now, sessionBest: bestSectors })]).filter(([, value]) => value)) : {};
  const onFlyingLap = alive.filter((car) => runStateOf(statuses[car.id]) === "flying").length;
  const toGo = alive.filter((car) => car.history.length === 0).length;
  const qualiClock = qualiClockOf({ segment, now, flag, over, onLap: onFlyingLap, toGo, variant });
  const qualiWords = qualiClockWords(qualiClock, { segmentName: kind === "practice" ? t("Libres", "Practice") : segmentName, keep: board?.keep ?? null, drop: segment.drop || 0, variant });
  const foldKeep = board ? qualiFoldOf(board, { focusId }) : null;
  // The banner due now, held on screen for hud.json quali.banners.minShowMs real milliseconds (it is in session seconds).
  const bannerDue = qualiHud ? qualiBannerOf({ events: engine.events, now, segment: engine.segment, userIds: users.map((user) => user.id), variant }) : null;
  {
    const held = bannerHeld.current;
    const ms = typeof performance !== "undefined" ? performance.now() : Date.now();
    const settled = !held.shown || ms - held.since >= QUALI.banners.minShowMs;
    const outranks = bannerDue && held.shown && (QUALI.banners.priority[bannerDue.kind] ?? 0) > (QUALI.banners.priority[held.shown.kind] ?? 0);
    if (bannerDue && bannerDue.key !== held.shown?.key && (settled || outranks)) bannerHeld.current = { shown: bannerDue, since: ms };
    else if (!bannerDue && held.shown && settled) bannerHeld.current = { shown: null, since: ms };
  }
  const qualiBanner = qualiHud ? bannerHeld.current.shown : null;
  // The plate of the car you follow: its flying lap against its best and the pole, or the lap it has just finished.
  const leaderSectors = qualiHud ? referenceSectors(poleCar, pole, now) : null;
  const airRaw = qualiHud && airCar && showPlate ? sessionCarAt(engine, viewCars.find((car) => car.id === airCar.id) || airCar, now, circuit) : null;
  const airLap =
    qualiHud && airCar && showPlate
      ? flyingLapOf({
          car: airCar,
          status: airStatus,
          now,
          share: airRaw && Number.isFinite(airRaw.progress) ? airRaw.progress - (airRaw.laps || 0) : null,
          circuit,
          timeShareAt: (share) => timeShareAtDistance(circuit, share),
          pole: poleCar ? { id: poleCar.id, best: statuses[poleCar.id].best, sectors: leaderSectors } : null,
          bests: alive.map((car) => ({ id: car.id, best: statuses[car.id].best })),
          sessionBest: bestSectors,
        })
      : null;
  let airResult = null;
  if (qualiHud && airCar) {
    for (let index = engine.events.length - 1; index >= 0; index -= 1) {
      const event = engine.events[index];
      if (event.t > now) continue;
      if (now - event.t > QUALI.plate.resultHoldSec) break;
      if (event.type !== "lapComplete" || event.carId !== airCar.id || event.segment !== engine.segment) continue;
      const lit = lapLightsOf({ car: airCar, status: null, now, sessionBest: bestSectors });
      airResult = { time: event.time, position: event.position, gapSec: event.gapSec, improved: event.improved, pole: event.improved && event.position === 1, deleted: Boolean(event.deleted), cells: lit?.cells ?? null };
      break;
    }
  }

  // VIEW-01: the HUD by zones over the picture (hudLayout.js, hud.json layout).
  const userIds = users.map((user) => user.id);
  const zoneState = {
    cards: users.slice(0, 2).map((user) => ({ open: cardOpenOf({ id: user.id, zoned: shell.canZone, folds: cardFolds, focusId, userIds, inGarage: runPhaseOf(statuses[user.id]) === "GARAGE" }) })),
    mid: false,
    // Q-HUD: the folded board keeps the cut window, plus a row each for the cut line and the knocked-out divider.
    towerRows: board ? (towerOpen ? board.rows.length : foldKeep.size) + (board.keep !== null ? 1 : 0) + (board.live < board.rows.length ? 1 : 0) : towerRowsShown({ rows, open: towerOpen }),
    towerFlag: board ? Boolean(yellow) : true,
    towerModes: Boolean(board) || towerModes.length > 1,
    quali: qualiHud,
    feedOpen,
    map: cameraMode !== "map",
    centre: showPlate ? "plate" : null,
    flag: Boolean(qualiBanner),
  };
  const zones = shell.canZone
    ? qualiHud
      ? hudZonesOf(
          shell.box,
          zoneState,
          { ...LAYOUT, blocks: { ...LAYOUT.blocks, tower: { ...LAYOUT.blocks.tower, widthPx: QUALI.tower.widthPx, headPx: QUALI.tower.headPx, rowPx: QUALI.tower.rowPx } } },
          { ...BROADCAST, plate: { ...BROADCAST.plate, widthPx: QUALI.plate.widthPx, heightPx: QUALI.plate.heightPx } },
          QUALI.banners.layout,
        )
      : hudZonesOf(shell.box, { ...zoneState, flag: false })
    : { zoned: false };
  const zoned = Boolean(zones.zoned);

  return (
    <ImmersiveHost active={shell.immersive} portal={shell.canZone}>
    <div
      ref={rootRef}
      data-loading-3d={sceneView.loading ? "" : undefined}
      className={`lv lv--session${compact ? " is-compact" : ""}${in3D ? " is-3d" : ""}${zoned ? " is-zoned" : ""}${shell.immersive ? " is-immersive" : ""}`}
      style={qualiHud ? { ...zoneStyleOf(zones), "--qh-row": `${QUALI.tower.rowPx}px`, "--qh-head": `${QUALI.tower.headPx}px` } : zoneStyleOf(zones)}
      data-session={kind}
      data-hud={qualiHud ? "quali" : undefined}
      data-qbanner={qualiBanner && zones.rects?.flag ? "" : undefined}
      data-clock-mode="live"
    >
      <StatusStrip
        flag={flagState}
        clock={strip.clock ?? "—"}
        airTemp={strip.airC}
        rainChance={forecast}
        waterMm={sessionWeather?.waterMm?.line}
        rainRate={sessionWeather?.rainRate}
        cloud={sessionWeather?.radar?.cloud}
        change={[weatherOutlook?.headline, formatNote].filter(Boolean).join(" · ")}
        trackTemp={strip.trackC ?? trackTemp}
        wetness={engine.wetness}
        rubber={strip.rubber}
      />
      {live && <WeatherRadar radar={sessionWeather.radar} surface={sessionWeather.surface} circuit={circuit} />}

      {sceneView.loading && (
        <CircuitLoading phase={sceneView.phase} circuit={circuit} race={options.race} year={year} session={sessionTitle}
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
              circuit={circuit} year={year} cars={stageCars} focusId={focusId} mode={cameraMode} wet={engine.wetness || 0} weather={sessionWeather} session={lookSession} lights={0} safetyCar={null} teams={teams} onPick={setFocusId} labels={{ near: sessionTitle }} clock={tau} sample={sample} cameraBus={audio.cameraBus} crowd={{ session: kind, country: options.race?.country ?? null }} />
        )}
        {!in3D && (
          <RaceStage
            circuit={circuit}
            year={year}
            cars={stageCars}
            camera={{ mode: cameraMode === "map" ? "map" : cameraMode === "tv" ? "tv" : "follow", x: focusPose.x, y: focusPose.y, heading: focusPose.heading, rotate: cameraMode !== "tv", view: 130 }}
            wet={engine.wetness > 0.2}
            teams={teams}
            safetyCar={null}
            focusId={focusId}
            onPick={setFocusId}
            labels={{ map: t("Mapa del circuito", "Circuit map"), near: sessionTitle, box: "Box" }}
          />
        )}
        <SpeedCallout callout={auto.callout} reasonText={reasonText} />
        <div className="lv-overlay">
          {over && (
            <div className="lv-endcard" role="status">
              <strong>
                <IconFlag size={16} />
                {t(`Fin de ${sessionTitle}`, `End of ${sessionTitle}`)}
              </strong>
              {pole !== null && (
                <span>
                  {t("Mejor tiempo", "Fastest")} · {byId[ordered[0].id]?.name} {lapTime(pole)}
                </span>
              )}
              {dropped.length > 0 && (
                <span>
                  {t("Eliminados", "Knocked out")}: {dropped.join(", ")}
                </span>
              )}
              {users.map((user) => (
                <span key={user.id} className="lv-endcard__own">
                  {user.name}: {positionOf[user.id] ? `P${positionOf[user.id]}` : t("fuera", "out")} {statuses[user.id].best !== null ? `· ${lapTime(statuses[user.id].best)}` : ""}
                </span>
              ))}
              <button type="button" className="mn-btn mn-btn--primary" onClick={advance}>
                {!lastSegment ? t(`Ir a ${nextName}`, `On to ${nextName}`) : doneLabel || (kind === "practice" ? t("Cerrar libres", "Close practice") : t("Ver la parrilla", "See the grid"))}
              </button>
            </div>
          )}
        </div>
      </div>

      {qualiHud && zones.rects?.flag && qualiBanner && (
        <div className="bc-zone" data-zone="qflag">
          <QualiBanner banner={qualiBanner} who={who} segmentName={segmentName === "Q" ? t("la clasificación", "qualifying") : segmentName} variant={variant} />
        </div>
      )}

      {qualiHud && zones.rects?.centre && showPlate && (
        <div className="bc-zone" data-zone="centre">
          <QualiPlate
            key={`${airCar.id}-${airLap ? "lap" : airResult ? "result" : "state"}`}
            who={{ position: positionOf[airCar.id] ?? "–", code: who[airCar.id]?.code, name: who[airCar.id]?.name, team: byId[airCar.id]?.teamName, ownTeam: teamOfCar(airCar.id), color: airCar.color || byId[airCar.id]?.color }}
            lap={airLap}
            cutTime={board.cutTime}
            result={airLap ? null : airResult}
            state={runStateOf(airStatus)}
            best={airStatus.best}
            gapSec={pole !== null && airStatus.best !== null ? Math.round((airStatus.best - pole) * 1000) / 1000 : null}
            tyre={airStatus.record?.compound ? { compound: airStatus.record.compound, laps: airCar.run?.set?.laps } : null}
          />
        </div>
      )}

      {!qualiHud && zones.rects?.centre && showPlate && (
        <div className="bc-zone" data-zone="centre">
          <LowerThird
            who={{ position: positionOf[airCar.id] ?? "–", name: airCar.name, team: byId[airCar.id]?.teamName, ownTeam: teamOfCar(airCar.id), color: airCar.color || byId[airCar.id]?.color }}
            clock={lapClockOf(airCar.history || [], now, BROADCAST.plate.lastLapHoldSec)}
            reference={airReference && airReference.time !== null ? airReference : null}
            ownBest={airStatus.best}
          />
        </div>
      )}

      {board ? (
        <QualiTower
          label={t("Torre de tiempos", "Timing tower")}
          board={board}
          who={who}
          lights={qualiLights}
          monitor={{ statuses, now, leaderSectors, onFlyingLap }}
          clock={qualiClock}
          words={qualiWords}
          segmentName={kind === "practice" ? "FP" : segmentName}
          variant={variant}
          focusId={focusId}
          onPick={setFocusId}
          flag={yellow ? { kind: "yellow", label: yellow.label } : null}
          fold={{ open: towerOpen, onToggle: setTowerOpen, keep: foldKeep }}
        />
      ) : (
      <TimingTower
        label={t("Torre de tiempos", "Timing tower")}
        title={sessionTitle}
        subtitle={<b>{remaining}</b>}
        modes={towerModes.length > 1 ? { value: towerMode, onChange: setTowerMode, options: towerModes.map((value) => ({ value, label: towerModeName(value) })) } : null}
        rows={rows}
        onPick={setFocusId}
        flag={flagState}
        fold={zoned ? { open: towerOpen, onToggle: setTowerOpen, rows: HUD.layout.blocks.tower.foldedRows } : null}
      />
      )}

      <section className="lv-cards" aria-label={t("Tus pilotos", "Your drivers")}>
          {users.map((user, index) => (
            <RunCard
              key={user.id}
              zone={index < 2 ? `card${index}` : undefined}
              fold={zoned && HUD.layout.cards.foldable ? { open: zoneState.cards[index]?.open ?? true, onToggle: (open) => setCardFolds((folds) => ({ ...folds, [user.id]: !open })) } : null}
              kind={kind}
              engine={engine}
              user={user}
              status={statuses[user.id]}
              position={positionOf[user.id]}
              danger={positionOf[user.id] > cut}
              flag={flag}
              over={over}
              onTune={onTune}
              plan={setupFor ? { ...plans[user.id], setup: setupFor(user.id) } : plans[user.id]}
              onPlan={(patch) => setPlan(user.id, patch)}
              order={order}
              bestSectors={bestSectors}
              pole={pole}
              focused={focusId === user.id}
              onFocus={() => setFocusId(user.id)}
              slotAt={segment.singleLap ? segment.slots?.[user.id] : null}
              now={now}
              quali={qualiHud}
              lights={qualiLights[user.id] || null}
            />
          ))}
      </section>

      <aside className={`lv-side${zoned && !feedOpen ? " is-feed-closed" : ""}`} aria-label={t("Pista", "Track")}>
        {zoned && (
          <span className="lv-side__radio">
            <FoldToggle open={feedOpen} onToggle={setFeedOpen} what={t("la radio", "the radio")} />
          </span>
        )}
        {cameraMode !== "map" && <HudMiniMap circuit={circuit} cars={stageCars} focusId={focusId} box={shell.box} zoned={zoned} label={t("Minimapa", "Mini map")} />}
        <Feed entries={feedRef.current.slice(0, 24).map((entry) => ({ ...entry, lap: null }))} title={t("Radio y pista", "Radio and track")} />
      </aside>

      <PlaybackBar
        playing={playing}
        onPlay={() => setPlaying((value) => !value)}
        speeds={speedsOf()}
        speed={speed}
        onSpeed={auto.choose}
        autoSpeed={{ enabled: auto.enabled, onToggle: auto.setEnabled }}
        held={auto.held}
        disabled={over}
        views={{ value: view, onChange: setView, options: viewsOf().map((value) => ({ value, label: viewName(value) })) }}
        car={{ label: code(byId[focusId]?.name || ""), onStep: (step) => setFocusId((id) => stepCar(towerOrder, id, step)) }}
        onboardHud={in3D && airView === "onboard" ? onboardHud : null}
        cameraLabel={view === "tv" ? "TV" : view === "map" ? viewName("map") : `${cameraSegmentName(cameraSegmentOf(shownCamera))} · ${cameraName(shownCamera)}`}
        onCamera={(step) => (view !== "camera" ? setView("camera") : setCameraPick((value) => cycle(cameraList, value, step)))}
        fastForwardMap={has3D && LIVE_VIEW.fastForward.userToggle ? { enabled: ffMap, onToggle: setFfMap, atSpeed: LIVE_VIEW.fastForward.mapAtSpeed } : null}
      >
        {!over && (
          <button type="button" className="mn-btn mn-btn--sm" onClick={nextEvent} aria-label={t("Siguiente evento", "Next event")} title={t("Saltar al siguiente evento", "Skip to the next event")}>
            <IconNextEvent size={16} />
            <span className="wk-hide-md">{t("Siguiente evento", "Next event")}</span>
          </button>
        )}
        {!over && (
          <button type="button" className="mn-btn mn-btn--sm mn-btn--ghost" onClick={skip} title={t("Los ingenieros llevan a tus pilotos hasta el final", "The engineers run your drivers to the end")}>
            <IconNextEvent size={16} />
            {kind === "practice" ? t("Simular el resto", "Simulate the rest") : t(`Simular el resto de ${sessionTitle}`, `Simulate the rest of ${sessionTitle}`)}
          </button>
        )}
        <SoundControl audio={audio} />
        <ImmersiveToggle shell={shell} />
      </PlaybackBar>
    </div>
    </ImmersiveHost>
  );
}

const WORK_STEPS = {
  base: [IconPit, () => t("Preparación", "Preparation")],
  tyres: [IconTyre, () => t("Neumáticos", "Tyres")],
  fuel: [IconFuel, () => t("Combustible", "Fuel")],
  setup: [IconWrench, () => t("Reglajes", "Setup")],
};

/** Project the garage budget onto session time, including pauses and fast-forward. */
export function GarageProgress({ work, driver, onHold }) {
  const elapsed = Math.max(0, work.total - work.remaining);
  const fraction = Math.min(1, elapsed / work.total);
  const percent = Math.floor(fraction * 100);
  let start = 0;
  return (
    <div className="lv-work">
      <div className="lv-work__line">
        <IconWrench size={17} />
        <strong>{t("Trabajando en el coche", "Working on the car")}</strong>
        <b>{percent}%</b>
      </div>
      <div className="lv-work__rail" role="progressbar" aria-label={t(`Preparación de ${driver}`, `Preparing ${driver}`)}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
        aria-valuetext={t(`${percent} % · Faltan ${mmss(work.remaining)}`, `${percent}% · ${mmss(work.remaining)} left`)}>
        <i style={{ width: `${fraction * 100}%`, backgroundPositionX: `${(elapsed * 10) % 16}px` }} />
      </div>
      <div className="lv-work__steps">
        {work.items.map(({ kind, sec }) => {
          const [Icon, label] = WORK_STEPS[kind];
          const left = start + sec - elapsed;
          start += sec;
          const done = left <= 0;
          const active = !done && left <= sec;
          return <div key={kind} className={done ? "done" : active ? "active" : ""}>
            {done ? <IconCheck size={16}/> : <Icon size={16}/>}
            <span aria-current={active ? "step" : undefined}>{label()}</span>
            <b>{done ? t("Listo", "Done") : mmss(Math.min(left, sec))}</b>
          </div>;
        })}
      </div>
      <div className="lv-work__line">
        <IconTimer size={16}/><span>{t("Salida en", "Release in")}</span><b>{mmss(work.remaining)}</b>
        <button type="button" className="mn-btn mn-btn--sm mn-btn--ghost" onClick={onHold}>{t("Cancelar salida", "Cancel release")}</button>
      </div>
    </div>
  );
}

/**
 * One of your drivers: in the garage, the run plan and "Salir a pista"; on track, the lap
 * clock, the sectors and the calls; at the end, where they finished.
 */
function RunCard({ kind, engine, onTune, user, status, position, danger, flag, over, plan, onPlan, order, bestSectors, pole, focused, onFocus, slotAt, now, zone, fold = null, quali = false, lights = null }) {
  const car = status.car;
  const segment = engine.segments[engine.segment];
  const phase = status.phase;
  // garage-exit-presentation (HUD-2): the §1.7 phase (SES-2) or today's in its terms.
  const runPhase = runPhaseOf(status);
  const onTrack = runPhase !== "GARAGE" && runPhase !== "GARAGE_EXIT";
  const flying = runPhase === "PUSH";
  const boxDistance = boxDistanceOf(car);
  const qualifying = kind !== "practice";
  const raceFuelLocked = segment.raceFuel && car.declaredFuel !== null;
  const lapsLeft = segment.lapLimit ? Math.max(0, segment.lapLimit - car.laps) : null;
  const neededFuel = qualifying ? 2 + (plan.push || 1) * 2 : (plan.laps || 1) + 2;
  const fuel = raceFuelLocked ? car.declaredFuel : plan.fuel ?? (segment.raceFuel ? car.raceFuel ?? Math.max(neededFuel, 12) : neededFuel + (SESSION_BALANCE.programmes[plan.programme || "quali"]?.fuelExtra ?? 0));
  const canLeave = !car.eliminated && !flag && !segment.singleLap && (lapsLeft === null || lapsLeft >= 3);
  const lastRun = car.runs[car.runs.length - 1];
  const delta = status.record?.sectors && status.sectors.length && car.bestSectors
    ? status.sectors.reduce((sum, value, index) => sum + value - car.bestSectors[index], 0)
    : null;
  const requested = { ...plan, fuel };
  const send = () => order("sendOut", car.id, requested);
  const work = status.garageWork;
  const wait = canLeave && runPhase === "GARAGE" && !car.pending && car.lastRun
    ? garageWorkOf(engine, car.id, requested).readyAt - now : 0;
  const stateWord = car.eliminated
    ? t(`Eliminado en ${engine.segments[car.out]?.name ?? ""}`, `Out in ${engine.segments[car.out]?.name ?? ""}`)
    : danger && qualifying && !over
      ? t("Zona de corte", "Drop zone")
      : quali
        ? runStateText(runStateOf(status))
        : phaseWord(status);
  const state = runStateOf(status);
  return (
    <section className={`lv-card${quali ? " qh-card" : ""}${focused ? " is-focus" : ""}${car.eliminated ? " is-out" : ""}${fold && !fold.open ? " is-collapsed" : ""}`} aria-label={user.name} data-phase={phase} data-run-phase={runPhase} data-zone={zone}>
      {fold && <FoldToggle open={fold.open} onToggle={fold.onToggle} what={user.name} />}
      <button type="button" className="lv-card__head" onClick={onFocus}>
        <span className="lv-card__pos">{position ?? "—"}</span>
        <i className="lv-card__stripe" style={{ "--stripe": readableOn(user.color) }} aria-hidden="true" />
        <span className="lv-card__name">{user.name}</span>
        <span className={`lv-flagword${danger && qualifying && !car.eliminated ? " is-danger" : onTrack ? " is-on" : ""}`} data-state={quali ? state : undefined}>
          {work ? t(`Taller · ${mmss(work.remaining)}`, `Crew · ${mmss(work.remaining)}`) : stateWord}
        </span>
        <span className="lv-card__lap">{status.best !== null ? lapTime(status.best) : ""}</span>
      </button>

      {!car.eliminated && !over && runPhase !== "GARAGE" && (!quali || boxDistance !== null) && (
        <p className="lv-card__run" role="status">
          <b>{(quali ? runStateText(state) : runPhaseText(runPhase)) || phaseWord(status)}</b>
          {boxDistance !== null && <span>{t(`Entrada a boxes a ${distanceText(boxDistance)}`, `Pit entry in ${distanceText(boxDistance)}`)}</span>}
        </p>
      )}

      {onTrack && (
        <>
          <div className="lv-ctl">
            <span>{t("Vuelta", "Lap")}</span>
            <div className="lv-ctl__value">
              <b className={flying ? "is-warn" : "is-text"}>{status.elapsed !== null ? lapTime(status.elapsed) : phaseWord(status)}</b>
              {delta !== null && <small className={delta <= 0 ? "is-good" : "is-bad"}>{signed(delta)}</small>}
              <small>
                <Tyre compound={status.record?.compound || plan.compound} age={car.run?.set?.laps} size={18} />
              </small>
            </div>
          </div>
          {quali ? lights && <SectorLights cells={lights.cells} times /> : flying && <Sectors status={status} car={car} best={bestSectors} />}
          {quali && (
            <div className="lv-ctl qh-card__sets">
              <span>{t("Juegos", "Sets")}</span>
              <TyreSets sets={tyreSetsOf(car.tyres)} />
            </div>
          )}
          <div className="lv-ctl">
            <span>{qualifying ? t("Intentos", "Attempts") : t("Vueltas", "Laps")}</span>
            <div className="lv-ctl__value">
              <b>
                {qualifying ? `${car.run?.pushes ?? 0}/${car.run?.plan.push ?? 0}` : `${car.run?.timed ?? 0}/${car.run?.plan.laps ?? 0}`}
              </b>
              <small>
                {t("Combustible", "Fuel")} {Math.max(0, Math.round(car.fuel ?? 0))} v{lapsLeft !== null ? ` · ${t(`quedan ${lapsLeft} v`, `${lapsLeft} laps left`)}` : ""}
              </small>
            </div>
          </div>
          {qualifying && (
            <div className="lv-ctl">
              <span>{t("Estilo", "Style")}</span>
              <Segmented label={t("Estilo", "Style")} value={car.run?.plan.style || "normal"} onChange={(value) => order("setStyle", car.id, value)} options={Object.keys(SESSION_BALANCE.pace.styles).map((value) => ({ value, label: QUALI_STYLE[value]() }))} />
            </div>
          )}
          <div className="lv-box">
            {flying && (
              <button type="button" className="mn-btn mn-btn--sm mn-btn--danger" onClick={() => order("abortLap", car.id)}>
                {t("Abortar vuelta", "Abort lap")}
              </button>
            )}
            {!isInPhase(runPhase) && (
              <button type="button" className={`mn-btn mn-btn--sm${car.boxRequest ? " lv-box__called" : ""}`} onClick={() => order("boxNow", car.id)} disabled={Boolean(car.boxRequest)}>
                <IconExit size={16} />
                {car.boxRequest ? t("Entra al acabar la vuelta", "Boxing at the end of the lap") : flying ? t("Volver a boxes tras la vuelta", "Box after this lap") : t("Volver a boxes", "Box now")}
              </button>
            )}
          </div>
        </>
      )}

      {work && <GarageProgress work={work} driver={user.name} onHold={() => order("hold", car.id)} />}
      {runPhase === "GARAGE_EXIT" && status.garageExit && (
        <div className="lv-box">
          <span>{status.garageExit.queued ? t("En cola en la salida", "Exit queue") : t("En la calle de boxes", "In the pit lane")}</span>
          <b>{t("Pista en", "On track in")} {mmss(status.garageExit.toTrack)}</b>
        </div>
      )}

      {runPhase === "GARAGE" && !work && !car.eliminated && !over && (
        <>
          {onTune && <button type="button" className="oc-lab-link" onClick={() => onTune(car.id)}>{t("Ajustar reglajes", "Tune setup")} ›</button>}
          {!qualifying && (
            <div className="lv-ctl lv-ctl--stack">
              <span>{t("Programa", "Programme")}</span>
              <Segmented
                label={t("Programa", "Programme")}
                value={plan.programme}
                onChange={(value) => onPlan({ programme: value, laps: SESSION_BALANCE.programmes[value].laps, fuel: null })}
                options={PROGRAMMES.map((value) => ({ value, label: value === "quali" ? t("Clasif.", "Quali") : value === "longrun" ? t("Tanda larga", "Long run") : engine.setupMode === "fixed" ? t("Rodaje", "Running") : t("Reglajes", "Setup") }))}
              />
            </div>
          )}
          <div className="lv-ctl lv-ctl--stack">
            <span>{t("Neumático", "Tyre")}</span>
            <TyrePicker sets={car.tyres} compound={mandatoryDryTyre(engine) || plan.compound} set={plan.set} locked={Boolean(mandatoryDryTyre(engine))} wet={Boolean(engine.liveWeather) || engine.wetness >= 0.15} onChange={(patch) => onPlan(patch)} />
          </div>
          <div className="lv-ctl lv-ctl--stack">
            <span>{qualifying ? t("Intentos", "Attempts") : t("Vueltas", "Laps")}</span>
            {qualifying ? (
              segment.singleLap ? (
                <div className="lv-ctl__value">
                  <b>1</b>
                  <small>{t("una vuelta lanzada", "one flying lap")}</small>
                </div>
              ) : (
                <Stepper label={t("Intentos", "Attempts")} value={plan.push || 1} min={LIMITS.pushLaps[0]} max={LIMITS.pushLaps[1]} onChange={(value) => onPlan({ push: value })} />
              )
            ) : (
              <Stepper label={t("Vueltas", "Laps")} value={plan.laps || 1} min={LIMITS.practiceLaps[0]} max={LIMITS.practiceLaps[1]} onChange={(value) => onPlan({ laps: value, fuel: null })} />
            )}
          </div>
          <div className="lv-ctl lv-ctl--stack">
            <span>{t("Combustible", "Fuel")}</span>
            {raceFuelLocked ? (
              <div className="lv-ctl__value">
                <IconLock size={16} />
                <b>{fuel} v</b>
                <small>{t("parque cerrado", "parc fermé")}</small>
              </div>
            ) : qualifying && !segment.raceFuel ? (
              <div className="lv-ctl__value">
                <b>{fuel} v</b>
                <small>{t("lo justo para la tanda", "just enough for the run")}</small>
              </div>
            ) : (
              <Stepper label={t("Combustible", "Fuel")} value={fuel} min={Math.max(LIMITS.fuelLaps[0], neededFuel)} max={LIMITS.fuelLaps[1]} unit="v" onChange={(value) => onPlan({ fuel: value })} />
            )}
          </div>
          {qualifying && (
            <div className="lv-ctl lv-ctl--stack">
              <span>{t("Estilo", "Style")}</span>
              <Segmented label={t("Estilo", "Style")} value={plan.style || "normal"} onChange={(value) => onPlan({ style: value })} options={Object.keys(SESSION_BALANCE.pace.styles).map((value) => ({ value, label: QUALI_STYLE[value]() }))} />
            </div>
          )}
          {segment.raceFuel && !raceFuelLocked && <p className="lv-card__status">{t("El combustible de esta tanda será el de la salida del domingo.", "This run's fuel is the fuel you start the race with.")}</p>}
          {lastRun && !qualifying && (
            <p className="lv-card__status">
              {t("Última tanda", "Last run")}: {engine.setupMode === "fixed" && lastRun.programme === "setup" ? t("Rodaje", "Running") : PROGRAM[lastRun.programme]()} · {lastRun.laps} v{lastRun.average ? ` · ${t("media", "avg")} ${lapTime(lastRun.average)}` : ""}
            </p>
          )}
          <div className="lv-box">
            {segment.singleLap ? (
              <span className="lv-box__slot">
                {car.history.length ? t("Vuelta hecha", "Lap done") : t(`Sale en ${mmss(Math.max(0, (slotAt ?? 0) - now))}`, `Out in ${mmss(Math.max(0, (slotAt ?? 0) - now))}`)}
              </span>
            ) : (
              <button type="button" className="mn-btn mn-btn--sm lv-box__go" onClick={send} disabled={!canLeave}>
                <IconPlay size={16} />
                {t("Salir a pista", "Go out")}{wait > 0 && <span> · {t("Taller", "Crew")} {mmss(wait)}</span>}
              </button>
            )}
            {lapsLeft !== null && <small className="lv-box__issue">{t(`${lapsLeft} v disponibles`, `${lapsLeft} laps left`)}</small>}
          </div>
        </>
      )}

      {(over || car.eliminated) && (
        <p className="lv-card__status">
          {status.best !== null ? `${lapTime(status.best)}${pole !== null && status.best > pole ? ` · +${(status.best - pole).toFixed(3)}` : ""}` : t("Sin tiempo", "No time")}
        </p>
      )}
    </section>
  );
}
