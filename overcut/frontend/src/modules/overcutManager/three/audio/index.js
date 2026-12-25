/**
 * Race audio for the live view (RF-3D-04; RNF-02): engines synthesised per car and era
 * (engineSynth.js), or recorded where the era's engine has a bank and it has loaded
 * (engineSamples.js, data/manager-sounds.json; never in public builds), spatialised with distance, Doppler and a mix per camera (mixer.js),
 * and the ambience (ambience.js). Nothing plays until the viewer clicks the sound button
 * (browser autoplay policy); the context is suspended while the tab is hidden; at most
 * `mixer.maxVoices` engines sound at once, pooled.
 *
 * The view hands one frame per repaint: race time, playing or not, the camera, the focus
 * car, every car's pose (raceClock: x, y, heading, v, pitPhase, pitStage, incident; and
 * rpm/gear when the engine has a powertrain), the wetness and the race log. Audio never
 * writes back to the race. Randomness (crackle, noise) only from a seeded stream
 * (RF-SIM-15, RNF-05): no unseeded randomness and no wall clock.
 *
 * Per view (AUD-2, F1M24-GAMEPLAY §2.1): the frame may name the screen's view (`replay`,
 * `menu`; a stopped clock is `paused`, the map camera `map`) and the mix crossfades to its
 * snapshot; the TV and helicopter ear sits on the camera on air (`camera`, or the hook's
 * `cameraBus` ref that Race3D fills), the virtual post when there is none. The cars without a
 * voice of their own sound as the field bed, and the focus car's kerbs (data/circuits/
 * <splineId>/kerbs.json, with `circuit`) rumble under it. Everything optional: a frame
 * without them sounds as before.
 *
 * The start (AUD-3, F1M24-GAMEPLAY §2.13): with the engine's `snapshot.start` in the frame
 * (`start`, §1.7, SIM-3) each light that comes on sounds a thump and a tone, the lights going
 * out does not, and the cars standing on the grid idle and then hold their launch revs
 * (ambience.startLights, ambience.gridRevs). Without `start` none of that happens.
 *
 * Interface and radio (AUD-4, radio-ui-sounds, F1M24-GAMEPLAY §2.1; uiSounds.js) on their own
 * bus: a rising stair of tones for the race-control events of the log (audio.json
 * ui.alert.events), a whoosh into and out of the replay view and on a skip forward, the
 * «radio» without a voice for each new message of the frame's optional `radio` list (the
 * engineer's feed; absent, no radio sound), and `cue(kind)` for the view's own moments. The
 * hook clicks every button of the page while the live view is mounted (ui.click.selector).
 * None of it draws from the seeded stream or touches the race.
 *
 * Safety car and VSC (AUD-5, sc-vsc-sound, F1M24-GAMEPLAY §2.11; safetyCarSound.js): with the
 * engine's `sc` (snapshot.sc, §1.7, SIM-5) on the road and a place for it (its x/y, the view's
 * optional `scPose`, or its `s` on the frame's `circuit`), the season's safety car sounds on
 * the voice pool (audio.json safetyCar.cars[]); deploying and withdrawing the SC or the VSC
 * (`vsc`, snapshot.vsc) sound the alert and the «radio». None before 1993 (SC) or 2015 (VSC),
 * nothing without `sc`/`vsc`; the F1 cars slow down by their own poses.
 *
 * Fast forward and cuts (AUD-C1, AUD-C2, F1M24-CHINA §1.5, §2.7): the frame's optional
 * `speed` (the simulation speed, x1 when absent) from `mixer.views.fastForward.minSpeed` puts
 * the mix in the `fastForward` view at any camera: voices silent in ~50 ms, a fixed-pitch
 * stereo bed (fastForwardBed.js) instead, and a slow way back (hold, then ramp). A camera cut,
 * or another focus car in the same camera, dips the engine and ambience buses (views.cut)
 * instead of crossfading. The ui bus (radio, alerts, clicks) never follows either.
 *
 * Radio, loudness and beds (AUD-C3, AUD-C4, F1M24-CHINA §2.7): the radio plays its own
 * sequence (whoosh, motif, gap, static, tail) in a wide band, panned to the side of its
 * driver's card (the frame's optional `panels`), the same in a race and in a playable session
 * (its `radio[]`, SES-C1, which HUD-C2 hands over). A makeup gain before the limiter brings the
 * onboard mix to its target loudness; a stereo track bed sits under TV, helicopter and chase
 * and the crowd is decorrelated left and right.
 *
 * Pit lane, kerbs and rain (AUD-C7, AUD-C8, AUD-C5, F1M24-CHINA §2.7, §2.9): the stop sounds as
 * one-shots on the engine's stages (pose.pitStage, PIT-C2's `{ name, t, start, duration }` or the
 * old string), scheduled on the audio clock from the race time; the engine idles `pit.idleDb` lower
 * in the box; the pit limiter cuts on the engine's `pitExitLine` event (events, line "limit") rather
 * than on the nearest snapshot. The kerb under the focus car is found with the engine's distance
 * from the spline (axisOffsetOf) and rumbles at its own measured pitch. The rain is `drops` (the
 * frame's optional `weather`, snapshot.weather: rain rate and state; without it the wetness as
 * before) and `spray` per voiced car (the frame's optional `spray`, snapshot.spray[], or the water
 * on the line), each with its camera's share (mixer.cameras.mix.*.rain). All optional: a frame
 * without them sounds as before, but with the drops in 1-8 kHz under the engines.
 *
 * Timbre and polish (AUD-C6, AUD-C12, F1M24-CHINA §2.6, §2.7): each engine carries its maker's
 * timbre in its years (voicing.byManufacturer); an upshift has a small rebound after its cut;
 * going from live to a pause or a menu sounds a low thump; the replay's sting sounds its three
 * layers on the length of broadcast.json replay.stingSec, on the frame's optional `replayPhase`
 * (stingIn / stingOut) or, without it, on entering and leaving the replay; and the menus carry
 * our own generative music (music.js) on the `music` bus, silent in every live view.
 *
 * The crowd on the stands (crowds, RF-3D-04, SRS §6): when the 3D view has published its stands and their excitement
 * (three/crowd/registry.js), the nearest `ambience.crowd.stands.voices` stands sound from where they are - murmur and
 * roar at their size, fill and excitement, ducked under the cars passing close, louder with a local driver racing -
 * with claps, whistles and (from airHorn.fromYear) air horns on their own seeded stream, never scheduled while paused
 * and capped per frame (no backlog at x16 or after a skip); the old stereo bed stays under them at bedShare as the far
 * crowd. Without published stands (the 2D map) the bed sounds alone, as before.
 *
 * Recorded engines: on by default (mixer.defaults.recorded true, 2026-11-28, author's decision
 * replacing AUD-C10). Every bank is riskRipped; a public build ships the ones audio.json
 * samples.publicBanks declares public (today all) and the licensed ones (engineSamples.bankAllowed).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { createStream } from "../../../overcutTrayectoria/engine/rng";
import { loadSeasonPack } from "../../engine/packs/seasonPacks";
import audioData from "../../data/balance/audio.json";
import { createEngineVoice, driveStep, engineSpecFor, safetyCarSpecFor } from "./engineSynth";
import { assignVoices, blendMix, busGains, cameraListener, cameraUsable, createMixer, distanceGain, dopplerFactor, listenerFor, loadSettings, resolveView, saveSettings, selectVoices, transitionAt, viewMix, viewTransition } from "./mixer";
import { airGunsOn, createAmbience, createPitSoundState, createSprayVoice, crowdLevel, dropGrains, dropsOf, fieldBedOf, idleGainOf, limiterPhaseOf, pitEventTime, pitShotPlace, pitSoundStep, pitUnhear, rainShareOf, releaseRevsOf, sprayLevelFor, sprayVoiceOf, trackBedOf, gridRevsOf, kerbRumble, makeNoiseBuffer, squeals, startLightsStep, swellFor, windOf } from "./ambience";
import { firingFrequency } from "./engineSynth";
import { axisOffsetOf, kerbAt, kerbZonesFor } from "./kerbs";
import { clickCueFor, createUiCueState, gateCue, isUiCue, playCue, uiCuesStep } from "./uiSounds";
import { SAFETY_CAR_ID, createScCueState, scCarOf, scCuesStep } from "./safetyCarSound";
import { createSampledVoice, loadEngineBank, recordedAvailable, sampleBankFor } from "./engineSamples";
import { createFastForwardBed } from "./fastForwardBed";
import { createMenuMusic } from "./music";
import { currentCrowd } from "../crowd/registry";
import { crowdShots, pickStandVoices, standVoiceLevels } from "../crowd/crowdSound";

export { engineSpecFor, eraFor, firingFrequency, nextGear, parseFormula } from "./engineSynth";
export { gridRevsOf, startLightsStep } from "./ambience";
export { blendMix, cameraMix, cutEnvelope, distanceGain, dopplerFactor, fastForwardOn, loadSettings, resolveView, saveSettings, sliderToGain, transitionAt, viewMix, viewTransition } from "./mixer";
export { mixLevels } from "./levels";
export { clickCueFor, cueShots, panFromDb, panGains, radioPanOf, radioSideOf, radioTimeline, stingSecOf, uiCuesStep } from "./uiSounds";
export { musicBar } from "./music";
export { SAFETY_CAR_ID, scCarOf, scCuesStep, scPoseOf } from "./safetyCarSound";
export { safetyCarSpecFor } from "./engineSynth";
export { binWeights, layerWeights, recordedAvailable, sampleBankFor, sampleTargets } from "./engineSamples";

const KMH = 3.6;
const VOICING = audioData.voicing;

/**
 * A car whose engine is off takes no voice and stays out of the field bed: gone from the view,
 * parked after retiring (raceClock `parked`, from the moment it stops, not 1.2 laps later when it
 * becomes `gone`), back in its garage, or stopped after the flag. Before, a retired car idled by
 * the track until it went: a steady tone at its idle firing frequency (~280 Hz for a V8).
 */
export const engineOff = (pose, state = {}) => Boolean(pose && (pose.gone || pose.parked || pose.garage || (pose.finished && (state.v ?? pose.v ?? 0) < 1)));

/** teamId → { id, formula, manufacturer } from a season pack (f1db engines; the first one a team entered). */
export const teamEnginesOf = (pack) => {
  const out = {};
  (pack?.teams || []).forEach((team) => {
    const engine = team.engines && team.engines[0];
    if (engine) out[team.id] = { id: engine.id, formula: engine.formula, manufacturer: engine.manufacturer || null };
  });
  return out;
};

const audioContextClass = () => {
  if (typeof window === "undefined") return null;
  return window.AudioContext || window.webkitAudioContext || null;
};

/** Can this browser play the race sound at all? */
/**
 * AUD-C11 (F1M24-CHINA §3.1; RF-SIM-07, RF-SIM-09, RF-3D-04): does this race-log event sound as an impact? Only a
 * contact the engine did not mark unconfirmed (engine/sim/duel.js contactConfirmed: the boxes really touch). A touch
 * rolled with the cars still apart (`confirmed: false`) is a racing incident, not a bang; the quick mode does not
 * mark its contacts, so they keep their impact.
 */
export const impactHeard = (event) => Boolean(event && event.type === "contact" && event.confirmed !== false);

export const audioSupported = () => Boolean(audioContextClass());

/**
 * The controller. `start()` must run inside a user gesture; until then `frame()` is a
 * no-op, so the view can call it from the first render.
 */
export const createRaceAudio = ({ seed = "race", year = 2012, engines = {}, circuitId = null, date = null, cameraBus = null, circuit = null } = {}) => {
  let ctx = null;
  let mixer = null;
  let ambience = null;
  let ffBed = null;
  let music = null;
  let noiseBuffer = null;
  const uiState = createUiCueState();
  const scState = createScCueState();
  // The season's safety car (null before 1993 or without a row: then it never sounds).
  const scSpec = safetyCarSpecFor(year);
  let voices = [];
  // The recorded twin of each pooled voice (engineSamples.js): a car with a loaded bank sounds on it.
  let sampled = [];
  const banks = new Map();
  const bankLoads = new Map();
  const bankOfSpec = new WeakMap();
  const sampleRandom = createStream(`${seed}::audio::samples`).next;
  let panners = [];
  // AUD-C5: one spray voice per pooled slot, on that slot's panner.
  let sprays = [];
  // AUD-C7: the stop one-shots heard per car, and the race time each car crosses the end of the limiter.
  const pitMemo = createPitSoundState();
  const exitAt = new Map();
  // Development only: the pit shots scheduled, for browser checks of their sync (window.__ocAudioDebug.pit).
  const pitLog = process.env.NODE_ENV === "development" ? [] : null;
  let pitSpeed = null;
  let lineSeen = 0;
  // AUD-C5: the drop grains on their own seeded stream (RF-SIM-15), so they never move the shared one.
  const rainRandom = createStream(`${seed}::audio::rain`).next;
  let slots = [];
  let settings = loadSettings();
  let teamEngines = engines;
  const specs = new Map();
  const drive = new Map();
  const incidents = new Map();
  let swells = [];
  let seen = -1;
  let started = false;
  let lastTau = null;
  let lastTime = null;
  let post = null;
  let ear = null;
  let fade = null;
  let shownMix = null;
  let kerbCircuit = circuit;
  let kerbZones = kerbZonesFor(circuit);
  const VIEWS = audioData.mixer.views;
  const LIGHTS = audioData.ambience.startLights;
  const GRID = audioData.ambience.gridRevs;
  let lightsSeen = null;
  let riseSec = null;
  const launchRevs = new Map();
  const gridPicks = new Map();
  const random = createStream(`${seed}::audio`).next;
  // crowds: the stands' one-shots on their own seeded stream (RF-SIM-15), and each stand's last level (a jump fires a burst).
  const crowdRandom = createStream(`${seed}::audio::crowd`).next;
  const crowdSeen = new Map();
  // Where each car sits inside the measured grid ranges: its own seeded stream (RF-SIM-15), so
  // it never moves the shared audio stream and is the same whichever frame first sees the car.
  const gridPickOf = (id) => {
    if (!gridPicks.has(id)) {
      const stream = createStream(`${seed}::audio::grid::${id}`);
      gridPicks.set(id, { idle: stream.next(), hold: stream.next() });
    }
    return gridPicks.get(id);
  };

  const specOf = (teamId) => {
    if (!specs.has(teamId)) specs.set(teamId, engineSpecFor(year, teamEngines[teamId] || null, { circuitId, date }));
    return specs.get(teamId);
  };

  const bankIdOf = (spec) => {
    if (!spec) return null;
    if (!bankOfSpec.has(spec)) bankOfSpec.set(spec, sampleBankFor(spec));
    return bankOfSpec.get(spec);
  };
  /** The loaded bank a car sounds on, or null for the synth (setting off, no bank, still loading). */
  const bankFor = (spec) => {
    if (settings.recorded === false) return null;
    const id = bankIdOf(spec);
    return (id && banks.get(id)) || null;
  };
  /** Start loading every bank this race can use: the teams' engines, the era's default and the safety car. */
  const ensureBanks = () => {
    if (!ctx || settings.recorded === false) return;
    const ids = new Set([...Object.keys(teamEngines), null].map((teamId) => bankIdOf(specOf(teamId))));
    ids.add(bankIdOf(scSpec));
    ids.forEach((id) => {
      if (!id || banks.has(id) || bankLoads.has(id)) return;
      const job = loadEngineBank(ctx, id).then(
        (bank) => {
          banks.set(id, bank);
        },
        () => {
          // Missing on this machine or a failed download: the synth keeps the car; retry next time.
          bankLoads.delete(id);
        },
      );
      bankLoads.set(id, job);
    });
  };

  const onVisibility = () => {
    if (!ctx || typeof document === "undefined") return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else ctx.resume().catch(() => {});
  };

  const controller = {
    get running() {
      return Boolean(ctx);
    },
    get settings() {
      return settings;
    },
    /** Build the graph and resume the context. Call from a click. Returns false without Web Audio. */
    start() {
      if (ctx) {
        ctx.resume().catch(() => {});
        return true;
      }
      const Ctx = audioContextClass();
      if (!Ctx) return false;
      ctx = new Ctx();
      mixer = createMixer(ctx);
      const noise = makeNoiseBuffer(ctx, random);
      noiseBuffer = noise;
      ambience = createAmbience(ctx, mixer.ambience, noise, mixer.engine);
      ffBed = createFastForwardBed(ctx, mixer.fastForward, noise);
      if (audioData.music) music = createMenuMusic(ctx, mixer.music);
      const size = audioData.mixer.maxVoices;
      voices = Array.from({ length: size }, () => createEngineVoice(ctx, noise, random));
      sampled = Array.from({ length: size }, () => createSampledVoice(ctx, sampleRandom));
      panners = voices.map((voice, index) => {
        const panner = mixer.panner();
        voice.out.connect(panner);
        sampled[index].out.connect(panner);
        return panner;
      });
      sprays = panners.map((panner, index) => createSprayVoice(ctx, noise, panner, index));
      slots = new Array(size).fill(null);
      mixer.apply(settings, ctx.currentTime);
      ensureBanks();
      if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);
      ctx.resume().catch(() => {});
      return true;
    },
    setSettings(next) {
      settings = saveSettings({ ...settings, ...next });
      if (ctx) mixer.apply(settings, ctx.currentTime);
      ensureBanks();
      return settings;
    },
    /**
     * Play an interface cue now (click, whoosh, alert, radio; uiSounds.cueShots for `opts`),
     * behind its cooldown and only when the ui bus is audible. Returns whether it sounded.
     */
    cue(kind, opts = {}) {
      if (!ctx || ctx.state === "closed" || !isUiCue(kind)) return false;
      const gains = busGains(settings);
      if (gains.master <= 0 || gains.ui <= 0) return false;
      if (!gateCue(uiState, kind, ctx.currentTime)) return false;
      return playCue(ctx, mixer.ui, noiseBuffer, kind, opts, ctx.currentTime) > 0;
    },
    setEngines(map) {
      teamEngines = map || {};
      specs.clear();
      ensureBanks();
    },
    /**
     * One view frame: { tau, playing, mode, focusId, cars: [{ id, teamId, pose }],
     * wetness, events, started } and, optional, start (the engine's snapshot.start), sc and
     * vsc (snapshot.sc / snapshot.vsc) with scPose (where the view draws the safety car), and
     * speed (the simulation speed, AUD-C1; x1 when absent), and panels (AUD-C3: the player's
     * driver cards' carIds in screen order, left to right, so each radio message sounds on
     * its driver's side; absent, the radio is centred). AUD-C5: weather (snapshot.weather
     * { state, rainRate, waterMm: { line, off, sectors } }) and spray (snapshot.spray[], by the
     * index of `cars`, or { carId: level }); a car may carry its own `spray` and `compound`.
     * AUD-C12: replayPhase (the replay overlay's phase, stingIn / stingOut / ...; absent, the
     * sting follows the replay view).
     */
    frame({ tau = 0, playing = true, mode = "tv", focusId = null, cars = [], wetness = 0, events = [], started: startedFlag = false, view = null, camera, circuit: frameCircuit, start: frameStart = null, radio, panels = null, sc = null, vsc = null, scPose = null, speed = 1, weather = null, spray = null, replayPhase }) {
      if (!ctx || ctx.state === "closed") return;
      const now = ctx.currentTime;
      const dt = lastTime === null ? 0 : Math.max(0, now - lastTime);
      lastTime = now;
      let dtau = lastTau === null ? 0 : tau - lastTau;
      lastTau = tau;
      // A skip (next event, a lap, to the flag) is not driving: start every car afresh.
      const skipped = dtau < 0 || dtau > 3;
      const skippedAhead = dtau > 3;
      if (skipped) {
        drive.clear();
        dtau = 0;
      }
      // The start: only what the engine's snapshot says (§1.7); nothing without it.
      const start = frameStart && typeof frameStart === "object" ? frameStart : null;
      const lightsOut = Boolean(startedFlag) || start?.phase === "out";
      const lights = startLightsStep(lightsSeen, start, { reset: skipped });
      lightsSeen = lights.seen;
      const rising = Boolean(start) && start.phase === "lights" && (Number(start.lights) || 0) >= GRID.fromLight;
      // The race clock stands at 0 until the lights go out, so the rise runs on the sound's own clock while playing.
      if (!rising) riseSec = null;
      else riseSec = riseSec === null || skipped ? 0 : riseSec + (playing ? dt : 0);
      if (frameCircuit !== undefined && frameCircuit !== kerbCircuit) {
        kerbCircuit = frameCircuit;
        kerbZones = kerbZonesFor(frameCircuit);
      }
      // The view's snapshot on the camera's mix, crossfaded on a cut or a change of view.
      const viewName = resolveView({ view, playing, mode, speed });
      // Interface cues (AUD-4): new alert events and radio messages, the replay, a skip.
      // AUD-5: deploying and withdrawing the SC/VSC; the log's own sc/vsc alert shares the cooldown.
      const scCues = scCuesStep(scState, { sc, vsc, year }).filter((cue) => gateCue(uiState, cue.kind, now));
      const uiCues = [...uiCuesStep(uiState, { events, radio, panels, view: viewName, skipped: skippedAhead, replayPhase }, now), ...scCues].slice(0, audioData.ui.maxPerFrame);
      const uiGains = busGains(settings);
      if (uiGains.master > 0 && uiGains.ui > 0) uiCues.forEach((cue, k) => playCue(ctx, mixer.ui, noiseBuffer, cue.kind, cue.opts, now + k * audioData.ui.cueSpacingSec));
      const target = viewMix(mode, viewName);
      const onAir = camera !== undefined ? camera : cameraBus ? cameraBus.current : null;
      const useCamera = cameraUsable(onAir, mode, target);
      // A cut is another camera group, another camera on air, or (views.cut.onFocusChange) another car.
      const focusKey = VIEWS.cut && VIEWS.cut.onFocusChange ? focusId ?? "" : "";
      const fadeKey = `${target.group}|${viewName || ""}|${useCamera ? onAir.id ?? "" : ""}|${focusKey}`;
      if (!fade || fade.key !== fadeKey) {
        // The first frame has nothing to fade from: no dip, no ramp.
        const transition = fade ? viewTransition(fade.view, viewName, { cut: true }) : null;
        fade = { key: fadeKey, view: viewName, from: shownMix, at: now, transition };
      }
      const step = transitionAt(fade.transition, (now - fade.at) * 1000);
      const mix = blendMix(fade.from, target, step.k);
      shownMix = mix;
      // AUD-C5: this camera's rain shares (drops, spray, the halo's low-pass on board).
      const rainShare = rainShareOf(mix);
      mixer.applyView(mix, now, { extraDb: step.db, tauSec: fade.transition ? fade.transition.tauSec : undefined });
      // AUD-C12: menu music only while the view's music share is up (0 in every live view).
      if (music) music.update(now, Math.max(Number(mix.music) || 0, Number(target.music) || 0));

      // AUD-C7: the end of the limited zone of each car leaving the lane (the engine's pitExitLine events).
      if (lineSeen > events.length) lineSeen = 0;
      events.slice(lineSeen).forEach((event) => {
        if (event && event.type === "pitExitLine" && event.line === "limit" && event.carId != null && Number.isFinite(event.t)) exitAt.set(event.carId, event.t);
      });
      lineSeen = events.length;
      // Every car's drivetrain, cheap pure maths (22 cars).
      const placed = [];
      cars.forEach((entry, carIndex) => {
        const { id, teamId, pose: seenPose } = entry;
        if (!seenPose) return;
        // The limiter cuts on the line the engine crossed, not on the snapshot the view is nearest to.
        const phase = limiterPhaseOf(seenPose, exitAt.get(id), tau);
        const pose = phase !== seenPose.pitPhase ? { ...seenPose, pitPhase: phase } : seenPose;
        const spec = specOf(teamId);
        const state = driveStep(spec, drive.get(id), pose, dtau, dt);
        drive.set(id, state);
        // Standing on the grid: idle, then the launch revs from the light (unless the engine gives rpm).
        if (start && !Number.isFinite(pose.rpm) && state.v * KMH < GRID.stationaryKmh) {
          const revs = gridRevsOf(spec, start, riseSec === null ? -1 : riseSec, gridPickOf(id));
          if (revs) {
            if (rising) launchRevs.set(id, revs);
            else launchRevs.delete(id);
            state.rpm = revs.rpm;
            state.load = revs.load;
            state.limiter = false;
          }
        }
        // Lights out: the revs held on the grid stay until its trace has reached them, launchHoldSec at most
        // (its first samples climb from idle, which would drop the engine for an instant at the launch).
        const held = lightsOut ? launchRevs.get(id) : null;
        if (held) {
          if (skipped || state.rpm >= held.rpm || tau > GRID.launchHoldSec) launchRevs.delete(id);
          else {
            state.rpm = held.rpm;
            state.load = Math.max(state.load, held.load);
          }
        }
        // wp/pit-sound-fix (RF-SIM-12): in the box, idle until the car drops off the jacks, then the revs for the release.
        const revs = releaseRevsOf(spec, pose);
        if (revs) {
          state.rpm = Math.max(state.rpm, revs.rpm);
          state.load = Math.max(state.load, revs.load);
          state.limiter = false;
        }
        const heading = pose.heading || 0;
        const sprayLevel = sprayLevelFor({ car: entry, index: carIndex, spray, weather, year });
        const compound = entry.compound || pose.compound || null;
        placed.push({ id, spec, state, pose, sprayLevel, compound, revving: revs ? revs.share : 0, x: pose.x, y: pose.y, vx: Math.cos(heading) * state.v, vy: Math.sin(heading) * state.v, gone: engineOff(pose, state) });
      });
      // The safety car on the road (AUD-5): one more car for the pool, after the field.
      const scCar = scCarOf(scSpec, sc, { pose: scPose, circuit: kerbCircuit });
      if (scCar) {
        const state = driveStep(scSpec, drive.get(SAFETY_CAR_ID), scCar.pose, dtau, dt);
        drive.set(SAFETY_CAR_ID, state);
        const heading = scCar.pose.heading || 0;
        placed.push({ id: SAFETY_CAR_ID, spec: scSpec, state, pose: scCar.pose, x: scCar.pose.x, y: scCar.pose.y, vx: Math.cos(heading) * state.v, vy: Math.sin(heading) * state.v, gone: false });
      } else drive.delete(SAFETY_CAR_ID);
      const byId = new Map(placed.map((car) => [car.id, car]));
      // Development only: what the audio hears per car, for browser checks (Playwright). Not in builds.
      if (process.env.NODE_ENV === "development" && typeof window !== "undefined") {
        window.__ocAudioDebug = {
          tau,
          focusId,
          mode,
          slots: slots.slice(),
          cars: placed.map((car) => ({ id: car.id, x: car.x, y: car.y, kmh: car.state.v * KMH, rpm: car.state.rpm, gear: car.state.gear, load: car.state.load, poseRpm: car.pose.rpm, poseGear: car.pose.gear, poseV: car.pose.v, progress: car.pose.progress, lap: car.pose.lap, throttle: car.pose.throttle, brake: car.pose.brake, inPit: car.pose.inPit, bank: bankIdOf(car.spec), loaded: Boolean(bankFor(car.spec)), revLimit: car.spec.revLimit })),
        };
      }
      const focus = byId.get(focusId) || placed.find((car) => car.id !== SAFETY_CAR_ID);
      let listener;
      let heading;
      if (useCamera) {
        // The ear on the camera that is on screen (cameraBus, §1.7): what is left of the picture is on the left.
        listener = cameraListener(onAir, ear, dtau);
        heading = listener.heading;
        ear = listener;
      } else {
        listener = listenerFor(mix, focus ? { ...focus.pose, v: focus.state.v } : null, post);
        post = listener.post;
        ear = null;
        heading = mix.listener === "post" && focus ? Math.atan2(focus.y - listener.y, focus.x - listener.x) : focus?.pose.heading || 0;
      }
      mixer.setListener(listener, heading, now);
      if (process.env.NODE_ENV === "development" && typeof window !== "undefined" && window.__ocAudioDebug) {
        window.__ocAudioDebug.ear = { x: listener.x, y: listener.y, z: listener.z, camera: useCamera ? onAir.id ?? onAir.kind : null };
      }

      // Voices: the focus car and the loudest others, kept on their voice.
      slots = assignVoices(slots, selectVoices(placed, listener, focus?.id), voices.length);
      slots.forEach((id, index) => {
        const voice = voices[index];
        const twin = sampled[index];
        const car = id && byId.get(id);
        const sprayVoice = sprays[index];
        if (!car) {
          voice.silence(now);
          twin.silence(now);
          if (sprayVoice) sprayVoice.silence(now);
          return;
        }
        const bank = bankFor(car.spec);
        // Onboard and chase ride with the car: its own engine sits at the ear.
        const atEar = car.id === focus?.id && mix.listener === "car";
        const sx = atEar ? listener.x : car.x;
        const sy = atEar ? listener.y : car.y;
        mixer.setPosition(panners[index], sx, sy, atEar ? listener.z : 0.6, now);
        const doppler = atEar ? 1 : dopplerFactor({ x: car.x, y: car.y, z: 0.6, vx: car.vx, vy: car.vy }, listener);
        // AUD-C7: standing in the box the engine idles lower (pit.idleDb).
        const share = (car.id === focus?.id ? mix.focus : mix.field) * (car.spec.safetyCar ? audioData.safetyCar.voiceGain : 1) * idleGainOf(car.pose, undefined, car.revving);
        // AUD-C5: its spray, on its own panner with its Doppler, at the camera's spray share.
        if (sprayVoice) {
          const hiss = car.gone ? { gain: 0 } : sprayVoiceOf(car.sprayLevel, car.state.v * KMH, car.compound);
          sprayVoice.update({ ...hiss, gain: hiss.gain * (car.id === focus?.id ? 1 : mix.field) * rainShare.spray, doppler, time: now });
        }
        const overrun = car.state.load < 0.2 && car.state.rpm > car.spec.revLimit * 0.5;
        // wp/pit-sound-fix: the pit limiter cutting the ignition pops too (voicing.pitLimiter.crackleRatePerSec),
        // on the same seeded stream; a car that is neither on the overrun nor on the limiter draws nothing, as before.
        const limiterPops = car.state.pitLimiter && Number.isFinite(VOICING.pitLimiter.crackleRatePerSec) ? VOICING.pitLimiter.crackleRatePerSec : 0;
        const crackleRate = overrun ? VOICING.crackleRatePerSec : limiterPops;
        const crackle = crackleRate > 0 && random() < crackleRate * car.spec.crackle * Math.max(dt, 0.016) ? 1 : 0;
        const voiceMix = { gain: share, doppler, interior: atEar ? mix.interior : 0, lowpassHz: mix.lowpassHz, time: now, crackle };
        if (bank) {
          // Recorded: the synth voice of this slot goes quiet (its crackle draw stays, so the seeded stream does not move).
          voice.silence(now);
          twin.assign(bank, car.spec);
          twin.update({ ...car.state }, voiceMix);
        } else {
          twin.silence(now);
          voice.assign(car.spec);
          voice.update({ ...car.state }, voiceMix);
        }
      });

      // Race log: the crowd and the bangs (only what is new since the last frame).
      if (seen < 0) seen = events.length;
      events.slice(seen).forEach((event) => {
        const car = byId.get(event.carId);
        const metres = car ? Math.hypot(car.x - listener.x, car.y - listener.y) : 0;
        const amount = swellFor(event, metres);
        if (amount > 0) swells.push({ at: now, amount });
        if (impactHeard(event) && car && metres < audioData.ambience.impact.audibleMetres) ambience.impact(now, distanceGain(metres));
      });
      seen = Math.max(seen, events.length);
      // One thump and tone per light that came on (several in one frame at high speed are spaced).
      if (playing) lights.hits.forEach((_, k) => ambience.startLight(now + LIGHTS.delaySec + k * LIGHTS.burstSpacingSec));
      if (lightsOut && !started) swells.push({ at: now, amount: audioData.ambience.crowd.swell.start });
      started = Boolean(lightsOut);
      swells = swells.filter((swell) => now - swell.at < audioData.ambience.crowd.decaySec * 6);

      // Lock-ups and spins squeal when they start; air guns while a stop changes wheels near the ear.
      // AUD-C7: with pit.events the stop is its one-shots (two gun hits per wheel, the jacks, the
      // release) on the engine's stage times; the rattle loop only without them.
      const PIT = audioData.ambience.pit;
      let guns = 0;
      // wp/pit-sound-fix (RF-CMD-04, RNF-05): the box follows the race clock. Paused, nothing is stepped (no event is
      // used up unheard) and what was scheduled ahead is cut; a skip cuts it too and starts the memory afresh,
      // marking what lies behind the new time as heard (stale 0) so nothing sounds late; in the muted views (the
      // fast-forward) the events are used up silently, or a whole stop would pile up in a tenth of a second.
      const pitMuted = Boolean(PIT.events) && (PIT.events.mutedViews || []).includes(viewName);
      // A shot cut before it sounded is handed out again when the clock reaches it (pitUnhear).
      // A change of speed re-times them the same way (they were placed on the audio clock at the old rate).
      const speedChanged = pitSpeed !== null && pitSpeed !== speed;
      pitSpeed = speed;
      if (PIT.events && (!playing || skipped || pitMuted || speedChanged)) ambience.cancelPit(now).forEach((tag) => pitUnhear(pitMemo, tag));
      if (skipped) pitMemo.clear();
      const playRate = Number.isFinite(speed) && speed > 0 ? speed : 1;
      placed.forEach((car) => {
        const metres = Math.hypot(car.x - listener.x, car.y - listener.y, listener.z || 0);
        const was = incidents.get(car.id) || null;
        const is = car.pose.incident || null;
        if (is !== was && squeals(is) && metres < audioData.ambience.impact.audibleMetres && playing) ambience.squeal(now, distanceGain(metres));
        incidents.set(car.id, is);
        if (PIT.events) {
          if (!playing) return;
          const rate = Math.max(1, playRate);
          const shots = pitSoundStep(pitMemo, car.id, car.pose, tau, { lookahead: PIT.events.lookaheadSec * rate, stale: skipped ? 0 : PIT.events.staleSec * rate });
          if (pitMuted) return;
          shots.forEach((shot) => {
            // Each wheel's gun from its own corner of the car: its distance and its side for the ear (TV and
            // helicopter far and quiet, on board and the box camera close and wide).
            const place = pitShotPlace({ x: car.x, y: car.y, heading: car.pose.heading }, shot.wheel, listener, heading);
            if (place.metres >= PIT.audibleMetres) return;
            const at = pitEventTime(now, tau, shot.at, speed);
            const started = ambience.pitShot(shot.kind, at, distanceGain(place.metres), { wheel: shot.wheel, pan: place.pan, duration: Number.isFinite(shot.duration) ? shot.duration / playRate : undefined, tag: { carId: car.id, kind: shot.kind, wheel: shot.wheel } });
            if (pitLog && started) {
              pitLog.push({ carId: car.id, kind: shot.kind, wheel: shot.wheel, raceAt: shot.at, tau, audioAt: at, now, speed: playRate, pan: place.pan, metres: place.metres });
              if (pitLog.length > 200) pitLog.splice(0, pitLog.length - 200);
            }
          });
        } else if (airGunsOn(car.pose.pitStage) && metres < PIT.audibleMetres) guns = Math.max(guns, distanceGain(metres));
      });
      if (pitLog && typeof window !== "undefined" && window.__ocAudioDebug) {
        window.__ocAudioDebug.pit = pitLog;
        window.__ocAudioDebug.pitActive = ambience.pitActive(now);
      }

      const focusKmh = focus ? focus.state.v * KMH : 0;
      // The field bed: the cars near the ear without a voice, at their mean firing frequency.
      const bed = fieldBedOf(
        placed.map((car) => ({ id: car.id, x: car.x, y: car.y, gone: car.gone, firingHz: firingFrequency(car.state.rpm, car.spec.engine.cylinders) })),
        listener,
        slots,
      );
      // The kerb under the focus car (only when it is heard up close: its gain goes with the distance).
      // AUD-C8: on the engine's distance from the spline (racing line + lateral, §1.5), at the kerb's measured pitch.
      const kerb = focus && playing && !focus.pose.inPit ? kerbAt(kerbZones, focus.pose.progress, axisOffsetOf(focus.pose, kerbCircuit), audioData.ambience.kerb.reachM) : null;
      const rumble = kerbRumble(focusKmh, Boolean(kerb), audioData.ambience.kerb, kerb ? kerb.stripeM : null);
      const kerbNear = mix.listener === "car" || !focus ? 1 : distanceGain(Math.hypot(focus.x - listener.x, focus.y - listener.y, listener.z || 0));
      // crowds: the nearest stands' voices and one-shots, ducked under the cars passing close to the ear.
      const crowdNow = currentCrowd();
      let standsFrame = null;
      let bedShare = 1;
      if (crowdNow && crowdNow.sources && crowdNow.sources.length && crowdNow.fill > 0) {
        const CS = audioData.ambience.crowd.stands;
        let duck = 0;
        let home = false;
        placed.forEach((car) => {
          if (car.gone) return;
          duck = Math.max(duck, distanceGain(Math.hypot(car.x - listener.x, car.y - listener.y, listener.z || 0)));
          if (crowdNow.homeCarIds && crowdNow.homeCarIds.has(car.id)) home = true;
        });
        const leave = Number.isFinite(crowdNow.leave) ? crowdNow.leave : 0;
        const voices = pickStandVoices(crowdNow.sources, listener, crowdNow.fill).map((pick) => {
          const source = crowdNow.sources[pick.index];
          const excite = crowdNow.levels[pick.index] ?? audioData.ambience.crowd.base;
          const before = crowdSeen.has(pick.index) && !skipped ? crowdSeen.get(pick.index) : excite;
          crowdSeen.set(pick.index, excite);
          const levels = standVoiceLevels({ loud: pick.loud, excite, duck, home });
          return { x: source.x, y: source.z, z: source.y, murmur: levels.murmur * mix.crowd * (1 - leave), cheer: levels.cheer * mix.crowd, loud: pick.loud, excite, jump: excite - before };
        });
        standsFrame = { voices, shots: crowdShots(crowdRandom, voices, { dt, year, playing: playing && !skipped }) };
        bedShare = CS.bedShare;
      }
      ambience.update({
        stands: standsFrame,
        bed: { level: bed.level * mix.field, hz: bed.hz },
        kerb: { gain: rumble.gain * mix.focus * kerbNear, hz: rumble.hz },
        time: now,
        crowd: crowdLevel(swells, now) * bedShare,
        crowdShare: mix.crowd,
        trackBed: trackBedOf(mix),
        wind: windOf(playing ? focusKmh : 0, mix.wind),
        drops: (() => {
          // AUD-C5: what falls (never the water left on the track), at the camera's share, with its seeded grains.
          const level = dropsOf(weather, wetness) * rainShare.drops;
          return { gain: level, lowpassHz: rainShare.lowpassHz, grains: playing ? dropGrains(rainRandom, level, dt) : [] };
        })(),
        guns: playing ? guns : 0,
      });
    },
    dispose() {
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
      if (!ctx) return;
      voices.forEach((voice) => voice.stop());
      sampled.forEach((voice) => voice.stop());
      sprays.forEach((voice) => voice.stop());
      if (ambience) ambience.stop();
      if (ffBed) ffBed.stop();
      if (music) music.stop();
      if (mixer) mixer.disconnect();
      ctx.close().catch(() => {});
      ctx = null;
    },
  };
  return controller;
};

/**
 * React hook for LiveRace: one controller per race, the season's f1db engines from its
 * pack, the viewer's mix, and `enable()` for the sound button's click.
 */
export const useRaceAudio = ({ seed, year, circuitId = null, date = null, circuit = null }) => {
  const ref = useRef(null);
  // The camera on air: the view hands this ref to Race3D (its `cameraBus` prop, §1.7) and the TV ear sits on it.
  const cameraBus = useRef(null);
  if (!ref.current) ref.current = createRaceAudio({ seed, year, circuitId, date, cameraBus, circuit });
  const [settings, setLocal] = useState(() => ref.current.settings);
  const [enabled, setEnabled] = useState(false);

  // The season's engines are only fetched once the viewer turns the sound on.
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    loadSeasonPack(year).then(
      ({ pack }) => {
        if (live && ref.current) ref.current.setEngines(teamEnginesOf(pack));
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [year, enabled]);

  useEffect(
    () => () => {
      if (ref.current) ref.current.dispose();
    },
    [],
  );

  const enable = useCallback(() => {
    const ok = ref.current.start();
    setEnabled(ok);
    return ok;
  }, []);

  // Browsers only let audio start once the page has had a gesture. The click that opened the session is
  // one, so the sound is on from the start (their saved mix, mute included, still applies). A browser
  // that wants the gesture in this view gets it with the first click or key, which resumes the context.
  useEffect(() => {
    if (!audioSupported() || typeof window === "undefined") return undefined;
    if (window.navigator?.userActivation?.hasBeenActive) enable();
    const onGesture = () => enable();
    const opts = { once: true, capture: true };
    window.addEventListener("pointerdown", onGesture, opts);
    window.addEventListener("keydown", onGesture, opts);
    return () => {
      window.removeEventListener("pointerdown", onGesture, opts);
      window.removeEventListener("keydown", onGesture, opts);
    };
  }, [enable]);
  // Interface clicks (AUD-4): every button of the page while this view is mounted and the
  // sound is on (ui.click.selector; data-ui-sound="off" silences a container).
  useEffect(() => {
    if (!enabled || typeof document === "undefined") return undefined;
    const onClick = (event) => {
      if (clickCueFor(event.target) && ref.current) ref.current.cue("click");
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [enabled]);
  const update = useCallback((patch) => setLocal(ref.current.setSettings(patch)), []);
  const frame = useCallback((data) => ref.current.frame(data), []);
  const cue = useCallback((kind, opts) => (ref.current ? ref.current.cue(kind, opts) : false), []);
  return { settings, update, enabled, enable, frame, cue, cameraBus, supported: audioSupported(), recordedAvailable: recordedAvailable() };
};
