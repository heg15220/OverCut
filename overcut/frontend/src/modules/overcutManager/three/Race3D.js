/**
 * The race in 3D: the circuit, the field in its liveries, and the cameras.
 *
 *   chase    behind and above the car you follow, the way a game or a drone
 *            shot rides with it.
 *   onboard  the T-camera on top of the airbox: the driver's view of the road.
 *   heli     the helicopter: high overhead and a little behind, looking down
 *            on the car and the cars around it.
 *   tv       trackside broadcast cameras: the nearest one to the car takes the
 *            shot and zooms to keep it framed.
 *
 * The race clock (see raceClock.js) already knows where every car is; this view
 * only places, turns and draws them. Onboards come from data/balance/cameras.json
 * by era (an onboard the season lacks is filmed by the chase camera); their
 * vibration is seeded noise on the race clock (RNF-05), and the camera on air is
 * published every frame on `cameraBus` ({ current: { id, kind, mode, subjectId,
 * position, target, fov } }, F1M24-GAMEPLAY Â§1.7) for the TV listener of the sound. Props arrive every frame from the live
 * view and are read by the render loop through a ref, so React does no work
 * per frame here beyond handing them over.
 *
 * CAM-3 (F1M24-GAMEPLAY Â§2.5, Â§2.9; RF-3D-04, RF-SIM-12, RNF-05, RNF-07):
 *   - pit and garage sequences: on TV, when the car on air pits (or leaves its garage in a
 *     session) components/director/pitSequence.js tells it with the pit-lane cameras of
 *     three/pitCameras.js, over the zones; the crew steps into the box crewLeadSec before the car.
 *   - replays: `replayBuffer` (components/replay/replayBuffer.js createReplayBuffer) is filled
 *     from `sample` at fixed instants of the race clock; `replay` = { plan, clock } (planReplay,
 *     a ref with the seconds since it began) draws the buffer instead of the race - the angles of
 *     the plan, the subject of the replay - and the live view owns the clock and the pause.
 *   - the safety pass (three/viewOverlap.js): no two cars drawn inside one another, every
 *     correction counted (viewOverlapStats).
 * None of it touches the race (RNF-05): it reads poses and draws.
 *
 * CAM-5 (F1M24-GAMEPLAY §2.11 sc-pose-from-sim; RF-SIM-10, RF-3D-04, RNF-07): the safety car is
 * drawn where the engine puts it - `sc`, snapshot.sc of §1.7 (SIM-5) - with its light bar flashing
 * (broadcast.json scLights; dark when the engine says the lights are off) and only in the seasons
 * that have one (three/safetyCarView.js). Without the snapshot no safety car runs (the 90 m ahead of
 * the leader are gone). On TV the director's `shotKind: "sc"` (sequences.scDeploy) films it leaving
 * the pits.
 *
 * LOOK-C3 (F1M24-CHINA §2.8, §2.4, §2.5; VIEW-06, VIEW-05, VIEW-18, VIEW-10; RF-3D-04, RF-SIM-11,
 * RNF-02, RNF-05, RNF-07):
 *   - daylight: the real sun of the circuit at the session's hour (three/sky.js lookContextFor from
 *     data/circuits/sites.json + the race clock; optional `session` {date, startLocal, tzHours} and
 *     `weather` = snapshot.weather from the live view), the engine's clouds softening the shadows and
 *     lifting the sky light, a Preetham dome, FogExp2 by humidity; floodlit races keep their night.
 *   - post (three/post/*) by quality (`quality` prop, else view-look.json quality): grade, asymmetric
 *     auto exposure metered on the drawn frame and carried across cuts, onboard motion blur with the
 *     car on air masked (layer blur.maskLayer); nothing in `low`.
 *   - sparks from the floor in the eras with skids and smoke on the engine's lock-ups (three/fx/sparks.js,
 *     seeded on the race clock).
 *   - every object hung on the scene has an owner; meshes without one, or small ones floating above the
 *     road inside the circuit model, are hidden and counted (three/fx/strays.js, data-strays on the host).
 *
 * LOOK-C4 (F1M24-CHINA §2.9, §1.5 «Spray»; GS-10, VIEW-07; RF-SIM-11, RF-3D-04, RNF-02, RNF-05, RNF-07):
 * the wet is the engine's water, no longer a boolean. `weather` (snapshot.weather or the worker's
 * weatherNow) and each car's spray (`pose.spray`, `car.spray` or the `spray` prop, in `cars` order) are
 * read through three/rain/hookup.js; without them the old `wet` flag stands for a wet track
 * (view-look.json rain.hookup.flagFallback). The asphalt darkens and the racing line dries first
 * (trackScene.js setWater on the procedural road; three/rain/worldWet.js on a real circuit's GLB); every
 * car throws its spray, with a trail that follows the track; the rain fog follows the rain rate; lens
 * drops only on the onboards (a post pass); rain streaks seeded on the race clock (seedFor, never an
 * unseeded random). Nothing here touches the race.
 *
 * VIEW-19 (proposed; RF-3D-04, RF-SIM-11, RNF-02, RNF-05, RNF-07, SRS §6): one light rig for day, dusk,
 * night and rain (three/lighting/rig.js lightRigFor) instead of the day/night fork: the night is the
 * sun's hour, not the venue's flag; the floodlights stand only on the circuits and years of
 * lighting.floodlit, on the procedural track or the GLB, with point lights on the towers nearest the car
 * on air, HDR lamp heads and a bloom pass; the reflections come from the sky (lighting/environment.js),
 * with a night dome over the Preetham one; the rain dims the light by its rate; spray and streaks are lit
 * by the scene; clouds blend into the next lap's state (`weatherAhead` from the engine's timeline,
 * lighting/transition.js) and drift over the sun (lighting/cloudShadow.js); cars get glossier when wet
 * (lighting/wetCar.js) and light their rain lights by era (lighting/carLights.js). Shadow map and box by
 * quality (lighting.shadow).
 */

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { buildCar } from "./carModel";
import { buildTrack } from "./trackScene";
import { angularShake, buildPitRig, buildZoneRig, carBodyFrame, fitRig, reliefTowers, frame, garageShot, isOnboard, laneShot, modeForYear, onboardFor, onboardWobble, pitShot, roadRoughness, gantryCorrection, gantryShareOf, setGantryShift, scParkedPose, scriptShot, seedOf, shakeOffset, START_GANTRY, teamBoxOf, tvRival } from "./cameras";
import { layoutTags, tagPolicyOf } from "./nameTags";
import { shiftRpmFor, wheelFrameOf } from "./wheelDisplay";
import { boostEffectOf } from "../engine/turboBoost";
import { kerbZonesFor, onKerb } from "./audio/kerbs";
import cameraData from "../data/balance/cameras.json";
import { onRacingLine } from "./racingLine";
import { liveTvCamera } from "./cameraZones";
import { boxSpecFor, countOverlap, createSafetyPass, wakePullOuts } from "./viewOverlap";
import { boxPointOf, etaToBox, stepSequence } from "../components/director/pitSequence";
import { isTopCut, paceCut } from "./cutPacing";
import { recordReplay, replayFrameAt, replayPoseAt, tracksideFor } from "../components/replay/replayBuffer";
import broadcast from "../data/balance/broadcast.json";
import { easeAttitude, isScSnapshot, scInEra, scAttitudeOf, scLightLevels, scLightsOn, scPoseOf } from "./safetyCarView";
import { createSafetyCarAsset, primeSafetyCar, safetyCarAsset } from "./assets/safetyCarAsset";
import { buildSafetyCar } from "./safetyCarModel";
import { createRenderer, environmentFor } from "./studio";
import { carAssetFor, circuitAssetFor } from "./assets/manifest";
import { createAssetCar } from "./assets/assetCar";
import { createOwnCar } from "./ownCar/ownCar";
import { ownNumberOf, ownTeamOf } from "./ownCar/ownTeams";
import { disposeOwnKit } from "./ownKit/textures";
import { useManager } from "../components/context";
import { dressDriver, setOwnHeadHidden } from "./assets/helmets";
import { hidesOwnHead } from "./assets/helmetPick";
import { hasSeasonPack, loadSeasonPack } from "../engine/packs/seasonPacks";
import { flapStep, targetOf } from "./aeroFlaps";
import { buildHeightField, loadCircuitAsset } from "./assets/assetCircuit";
import { detailCircuit } from "./circuitDetail";
import { axisOffsetOf, carOnRoad, roadSurfaceSampler } from "./assets/roadHeight";
import { fitTyres, settleRide } from "./assets/tyreContact";
import { tyreShadows } from "./lighting/tyreShadows";
import { roadProfileLoader } from "../data/circuits/roadProfiles";
import { createCrowd, proceduralStands, standSources } from "./crowd";
import { createAtlasCrowd } from "./atlas/surroundings";
import { clearCrowd, publishCrowd } from "./crowd/registry";
import { pruneOldCaches } from "./assets/loader";
import { firstFrame } from "./assets/firstFrame";
import { compileInBackground, createLevelQueue } from "./assets/compileGate";
import LOOK from "../data/balance/view-look.json";
import { applySkyDome, circuitIdFor, createSkyDome, lookAt, lookContextFor, lookIsStale } from "./sky";
import { assetCastsShadow, atlasStemsOf, raceLightingSite, keyFillIntensitiesOf, lightRigFor, materialStemOf, shadowSetupFor } from "./lighting/rig";
import { lightWeatherOf } from "./lighting/transition";
import { createFloodlights } from "./lighting/floodlights";
import { createEnvironmentBaker, createNightDome, envIsStale, envKeyOf } from "./lighting/environment";
import { localRainOf } from "./rain/hookup";
import { waterAt } from "../engine/weather/surface";
import { updateCloudSky, smoothCloudLight } from "./lighting/cloudShadow";
import { attachRainLights, flashPhaseOf, harvestingOf, pitLimitKmhFor, pitPhaseOf, rainLightLevel } from "./lighting/carLights";
import { createWetPaint, wetPaintFor } from "./lighting/wetCar";
import { wetnessOfDepth } from "../engine/weather";
import { createPostChain, livePixelRatio, qualityFor, renderMask } from "./post/chain";
import { cutExposure, createExposure, exposureMultiplier, sceneLuminanceFrom, stepExposure } from "./post/exposure";
import { gradeFor } from "./post/grade";
import { blurParams } from "./post/motionBlur";
import { createSparkSystem, lockupOf } from "./fx/sparks";
import { createSmokeSystem, emittersOf, smokeLightOf, windOf, SMOKE } from "./fx/smoke";
import { createDebrisSystem } from "./fx/debris";
import { damageLookOf } from "./fx/carDamage";
import { createMarshals } from "./marshals/marshals";
import { createPitWallTeams } from "./celebration/pitWallTeam";
import { CELEBRATION, gestureAt, routineOf } from "../engine/celebration";
import { applyInjected, installInjectHook } from "./fx/incidentInject";
import { offRoadMotion } from "./racingLine";
import { hideStrays, own, roadTopOf } from "./fx/strays";
import { carSprayOf, createSprayLayer, frameWeatherFor, isRaining, lensDrops, rainFogDensity, seedFor, sprayAheadOf, sprayIntensityOf, spraySeedOf, streakCountFor, streakPositions } from "./rain";
import { racingLine } from "./racingLine";
import { poseAt } from "../engine/trackGeometry";
import { roadRoomAt } from "../engine/trackData";
import { beginCameraFrame, presentShot, scriptTower } from "./cameraMotion";
import { createPlaybackFrames } from "../components/playbackFrames";
import { drawnYawTarget, stepDrawnYaw, engineYawOf } from "./drawnYaw";
import { VIEW_STEER_RATE, viewSteerFallback } from "../engine/sim/steering";
import { viewWheelAngle } from "./steeringRig";
import driverFigure from "../data/balance/driver-figure.json";
// HUD-PIT HP-0 (§7 pre-commit 2): the pit-lane offset and the pit crew behind one hook each (HP-4 and HP-5 fill them).
import { pitBoxPoseOf, pitLanePose } from "./pitLanePose";
import { createPitCrewRig } from "./pitCrewRig";

/** Milliseconds a frame may give to looking for relief towers (RNF-02). */
const RELIEF_SLICE_MS = 6;

const IK_MAX_DISTANCE = driverFigure.steer.ikMaxDistanceM;
const SUN_DISTANCE = LOOK.sky.shadow.lightDistanceM;
// VIEW-19: the steps the light's rain and ahead-dim are rounded to before a relight (lighting.quantise, RNF-07).
const QUANT = LOOK.lighting.quantise;
const quantise = (value, step) => Math.round((Number.isFinite(value) ? value : 0) / step) * step;


const idle = (fn) => (typeof window !== "undefined" && window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 500 }) : setTimeout(fn, 0));

/**
 * VIEW-19: relight the scene for the moment - the light rig of the sun, the engine's clouds and rain and
 * the floodlights (lighting/rig.js), applied to the track's lights and air, the skies, the floodlights,
 * spray and streaks; the sky's environment rebuilt when stale, in idle time (never per frame). Without a
 * place or a day (no look) the fixed light of before (trackScene.js applyWeather).
 */
const relightScene = (state, { raining, rainFog, lightRain, aheadDim }) => {
  const biome = state.track.biome || {};
  const rig = state.look ? lightRigFor({ look: state.look, floodlit: state.floodlit, rainMmH: lightRain, quality: state.quality, circuitId: state.circuitId, haze: biome.haze, sand: biome.sand, aheadDim }) : null;
  state.lightRig = rig;
  // The cloud field's seed text of this circuit and day (lighting/cloudShadow.js), built per relight, not per frame.
  state.cloudSeed = `${state.circuitId ?? ""}|${state.lookCtx?.date ?? ""}`;
  if (rig) state.track.applyRig(state, rig, { dome: Boolean(state.dome), fogDensity: rainFog, lookFog: state.look.fogDensity });
  else {
    if (!state.scene.environment) state.scene.environment = environmentFor(state.renderer);
    state.track.applyWeather(state, raining, { fogDensity: rainFog });
    // RNF-02: off is intensity 0, never `visible` (that changes the light count and recompiles).
    state.fill.intensity = 0;
  }
  state.daylit = Boolean(rig && rig.sky.domeVisible);
  if (state.dome) {
    state.dome.visible = state.daylit;
    if (state.daylit) applySkyDome(state.dome, state.look.sun, state.look.cloud);
  }
  state.nightDome.update(rig);
  state.flood?.update(rig, state.scene.fog);
  state.sprayLayer.mesh.material.color.set(rig ? rig.particles.spray : LOOK.rain.spray.colour);
  state.rain.material.color.set(rig ? rig.particles.streak : LOOK.lighting.particles.streakColour);
  if (rig && state.envTarget && !state.envPending && envIsStale(state.envKey, rig)) {
    state.envPending = true;
    idle(() => {
      state.envPending = false;
      // The latest rig (a newer one may have come while waiting).
      const now = state.lightRig;
      if (state.disposed || !now) return;
      // Review 5: the view's one PMREMGenerator (lighting/environment.js createEnvironmentBaker).
      const target = state.envBaker.bake(now, state);
      state.envTarget?.dispose();
      state.envTarget = target;
      state.scene.environment = target.texture;
      state.envKey = envKeyOf(now);
    });
  }
};

const SC_VIEW = broadcast.scView;
/**
 * The box a car on its way to it is filmed at (CAM-3, RF-SIM-12): where it stands once stopped, its garage on the working
 * lane before that (the crew's shot comes before it brakes), its braking distance ahead without that geometry. null on
 * its way out: the box stays where the car stopped.
 */
const stopBoxOf = (circuit, car, pose) => {
  if (!pose.inPit || pose.garage || pose.pitPhase === "RELEASE" || pose.pitPhase === "EXIT_ROAD") return null;
  if (pose.stopped || pose.pitPhase === "STATIONARY") return boxPointOf(pose);
  if (Number.isFinite(pose.stopPlan?.boxS) && Number.isFinite(pose.laneS) && pose.laneS > pose.stopPlan.boxS + 1) return null;
  const own = pose.stopPlan && car ? pitBoxPoseOf(circuit, car) : null;
  return own ? { x: own.x, y: own.y, heading: own.heading } : boxPointOf(pose);
};

/**
 * INCIDENTS INC-5: a car's axles and half tracks in its own frame (+x forward from the middle of the wheelbase), for the
 * smoke's wheel emitters and the rim sparks: a GLB's measured metrics, else the procedural spec.
 */
const carGeomOf = (object) => {
  const spec = object.userData.spec || {};
  const metrics = object.userData.asset?.metrics;
  const front = Number.isFinite(spec.front) ? spec.front : 1.6;
  const rear = Number.isFinite(spec.rear) ? spec.rear : -1.6;
  const frontHalf = (metrics?.trackFrontM ?? spec.ft ?? 1.5) / 2;
  const rearHalf = (metrics?.trackRearM ?? spec.rt ?? 1.45) / 2;
  return { front, rear, frontHalf, rearHalf };
};

/**
 * INCIDENTS INC-5 (`partLost`): a copy of the part a car lost, placed where the part is drawn now - the GLB's
 * `front_wing` node or the procedural wing group (shared geometry and materials) - for three/fx/debris.js to drop.
 */
const partCopyOf = (state, id, part) => {
  if (part !== "frontWing") return null;
  const entry = state.carObjects.get(id);
  if (!entry) return null;
  const getter = entry.object.userData.frontWingNode;
  const node = typeof getter === "function" ? getter() : getter;
  if (!node) return null;
  node.updateWorldMatrix(true, true);
  const copy = node.clone(true);
  node.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale);
  copy.visible = true;
  return copy;
};

const frac01 = (x) => ((x % 1) + 1) % 1;

/** RF-3D-04: the cars about to take the flag in the first three places: { [carId]: { pos, sec (negative) } }. */
const partyComing = (items, flagged, laps, length) => {
  const taken = Object.keys(flagged).length;
  const out = {};
  items.filter((item) => !flagged[item.car.id] && !item.pose.gone && !item.pose.finished && !item.pose.inPit && item.pose.progress < laps && item.pose.progress > laps - 0.1)
    .sort((a, b) => b.pose.progress - a.pose.progress)
    .slice(0, Math.max(0, 3 - taken))
    .forEach((item, k) => {
      if (item.pose.v > 5) out[item.car.id] = { pos: taken + k + 1, sec: (-(laps - item.pose.progress) * length) / item.pose.v };
    });
  return out;
};

/** RF-SIM-10: the mesh's height over the road beside it, for the marshals' barrier (one function per height field). */
const marshalHeightOf = (state) => {
  const { field } = state;
  if (!field) return null;
  if (state.marshalHeight?.field !== field) {
    const read = (share, x, z) => {
      const y = field.topNear(x, z);
      return y === null ? null : y - (state.heightAt ? state.heightAt(share) : 0);
    };
    state.marshalHeight = { field, read };
  }
  return state.marshalHeight.read;
};

export default function Race3D({ active = true, onPhase, onFailure, circuit, year, cars, focusId, mode, wet, lights, sc, scSample, safetyCar, teams, onPick, labels, clock, frames, sample, cameraBus, seed, replayBuffer, replay, director, session, weather, weatherAhead, spray, humidity, quality, tagPolicy, grandPrixId = null, round = null, crowd = null, incidents = null, neutralWindows = null, finish = null, fullTank = false }) {
  const ownTeams = useManager()?.career?.world?.teams;
  const mount = useRef(null);
  const props = useRef({});
  props.current = { active, onPhase, onFailure, cars, focusId, mode, wet, lights, sc, scSample, safetyCar, onPick, clock, frames, sample, year, cameraBus, seed, replayBuffer, replay, director, session, weather, weatherAhead, spray, humidity, quality, tagPolicy, crowd, incidents, neutralWindows, finish, fullTank };
  const world = useRef(null);

  // Renderer, sky, sun and camera survive map switches within the season.
  useEffect(() => {
    const host = mount.current;
    const canvas = document.createElement("canvas");
    canvas.className = "mn-race3d__canvas";
    host.appendChild(canvas);
    const overlay = document.createElement("div");
    overlay.className = "mn-race3d__tags";
    host.appendChild(overlay);
    const renderer = createRenderer(canvas);
    const nativeRatio = renderer.getPixelRatio();
    const scene = new THREE.Scene();
    scene.environmentIntensity = 0.55;
    const sky = new THREE.Color("#8fb6dc");
    scene.background = sky;
    scene.fog = new THREE.Fog(sky, 300, 1600);
    const hemi = new THREE.HemisphereLight("#cfe4ff", "#4b5a3a", 1.1);
    scene.add(hemi);
    // LOOK-C3: the quality level, the sparks and the exposure; the sky dome and the post chain load lazily.
    const level = qualityFor(props.current.quality);
    // VIEW-19: the key light (the sun, or the floodlights when stronger) casts the shadow; map and box by quality.
    const shadowSetup = shadowSetupFor(level);
    const sun = new THREE.DirectionalLight("#fff3dd", 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadowSetup.mapSize, shadowSetup.mapSize);
    const half = shadowSetup.boxM / 2;
    Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 10, far: 400 });
    sun.shadow.bias = -0.0004;
    scene.add(sun, sun.target);
    // The other of the two (no shadow): the floodlights at dusk while the sun still keys, the low sun at night.
    // RNF-02: both directional lights are always visible and the key always casts (fixed light count).
    const fill = new THREE.DirectionalLight("#ffffff", 0);
    fill.castShadow = false;
    scene.add(fill, fill.target);
    const nightDome = createNightDome();
    own(nightDome.mesh, "sky");
    scene.add(nightDome.mesh);
    const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.3, 4000);
    own(sun, "light");
    own(sun.target, "light");
    own(fill, "light");
    own(fill.target, "light");
    own(hemi, "light");
    const sparks = createSparkSystem({ quality: level });
    scene.add(sparks.object);
    // INCIDENTS INC-5 §5: smoke and flame, debris and the track marshals, each with a fixed pool for the quality level.
    const smoke = createSmokeSystem({ quality: level });
    own(smoke.object, "fx");
    scene.add(smoke.object);
    const debris = createDebrisSystem({ quality: level });
    own(debris.object, "fx");
    scene.add(debris.object);
    const marshals = createMarshals({ quality: level, renderer });
    own(marshals.object, "marshals");
    scene.add(marshals.object);
    // RF-3D-04: the teams of the first three on the pit wall for the flag (three/celebration/pitWallTeam.js).
    const wallTeams = createPitWallTeams({ quality: level, renderer, year });
    own(wallTeams.object, "pit-wall-teams");
    scene.add(wallTeams.object);
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") installInjectHook(window);
    // LOOK-C4 (VIEW-07): rain streaks in a box around the camera, as many as the rain rate asks for at this
    // quality (three/rain/fog.js), placed from the race seed and clock each frame.
    const streakCapacity = Math.max(1, LOOK.rain.streaks.count[level] ?? LOOK.rain.streaks.count.medium);
    const drops = new Float32Array(streakCapacity * 6);
    const rainGeometry = new THREE.BufferGeometry();
    rainGeometry.setAttribute("position", new THREE.BufferAttribute(drops, 3));
    rainGeometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(streakCapacity * 8), 4));
    rainGeometry.setDrawRange(0, 0);
    const rain = own(new THREE.LineSegments(rainGeometry, new THREE.LineBasicMaterial({ color: LOOK.lighting.particles.streakColour, vertexColors: true, transparent: true, depthWrite: false, opacity: 0.45 })), "rain");
    rain.frustumCulled = false;
    rain.visible = false;
    scene.add(rain);
    // LOOK-C4 (GS-10, VIEW-07): the spray of every car, one instanced layer sized for the quality level.
    const sprayLayer = createSprayLayer({ quality: level });
    const sprayMesh = own(sprayLayer.mesh, "rain");
    scene.add(sprayMesh);

    pruneOldCaches();
    const state = {
      heightAt: null,
      surfaceAt: null,
      pitSurface: null,
      field: null,
      renderer, scene, camera, sun, fill, hemi, sky, rain, drops, streakCapacity, sprayLayer, overlay, host, nightDome,
      lightRig: null, envKey: null, envTarget: null, envPending: false, envBaker: createEnvironmentBaker(renderer), flood: null, floodlit: false, shadowSetup,
      wetPaint: createWetPaint(), sunLit: null, pitLimitKmh: null,
      raining: false, assetScene: null, detail: null,
      quality: level, qualityLevel: LOOK.quality.levels[level], sparks, smoke, debris, marshals, wallTeams, smokeLight: new THREE.Color(1, 1, 1), exposure: createExposure(), post: null, dome: null, look: null, lookCtx: null,
      track: null, carObjects: new Map(), tags: new Map(), pitCrew: null, safetyCar: null, rig: [], camState: {},
      cam: { pos: new THREE.Vector3(0, 50, 0), look: new THREE.Vector3(), heading: 0 },
    };
    world.current = state;
    let disposed = false;
    const parallel = renderer.extensions.has("KHR_parallel_shader_compile");
    if (parallel) {
      state.prepareLevel = createLevelQueue((roots) => {
        if (disposed || state.failed) return undefined;
        // Splitting out the satin wing creates its own shader variant.
        // Prepare the final paint before linking, not on the first close-up.
        for (const root of roots) state.wetPaint.trackCar(root);
        const boot = state.boot;
        const output = state.post?.composer?.readBuffer ?? null;
        return compileInBackground(renderer, scene, camera, { output, roots, cancelled: () => disposed || state.failed || state.boot !== boot });
      });
    }
    // The safety car waits behind the grid in the opening shot: asked for before the grid, it is there in time.
    if (scInEra(year)) primeSafetyCar(renderer);
    const skyReady = createSkyDome()
      .then((dome) => {
        if (disposed) return;
        own(dome, "sky");
        dome.visible = false;
        dome.frustumCulled = false;
        scene.add(dome);
        state.dome = dome;
        state.lookCtx = null;
      })
      .catch(() => {});
    const postReady = createPostChain({ renderer, scene, camera, quality: level, lens: true, bloom: true })
      .then((chain) => {
        if (disposed) {
          chain.dispose();
          return;
        }
        state.post = chain;
        chain.setSize(host.clientWidth || 800, host.clientHeight || 480);
      })
      .catch(() => {});

    state.effectsReady = Promise.all([skyReady, postReady]);

    let lastWidth = 0;
    let lastHeight = 0;
    const resize = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height || (width === lastWidth && height === lastHeight)) return;
      lastWidth = width;
      lastHeight = height;
      renderer.setDrawingBufferSize(width, height, livePixelRatio(level, nativeRatio, width, height));
      state.post?.setSize(width, height);
      if (state.mask) state.mask.target.setSize(Math.max(1, Math.round(width / 2)), Math.max(1, Math.round(height / 2)));
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    observer?.observe(host);

    // Click a car to follow it.
    const raycaster = new THREE.Raycaster();
    const click = (event) => {
      const rect = canvas.getBoundingClientRect();
      const pointer = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([...state.carObjects.values()].map((entry) => entry.object), true);
      if (!hits.length) return;
      let node = hits[0].object;
      while (node && !node.userData.carId) node = node.parent;
      if (node) props.current.onPick?.(node.userData.carId);
    };
    canvas.addEventListener("click", click);

    let detach = null;
    const fail = (error) => {
      if (disposed || state.failed) return;
      state.failed = true;
      detach?.();
      if (error) console.error("OverCut WebGL", error);
      props.current.onFailure?.();
    };
    const lostContext = () => fail();
    canvas.addEventListener("webglcontextlost", lostContext);
    const loop = (now, dt) => {
      if (disposed || !props.current.active || state.failed) return;
      try {
        const boot = state.boot;
        const action = boot.next(now, props.current.onPhase);
        if (action === "map") {
          fail();
          return;
        }
        if (action === "draw") {
          if (state.preparing === boot) return;
          const prepareGrid = state.prepared !== boot && !boot.ready && parallel;
          step(state, props.current, dt, !boot.ready && !prepareGrid);
          // RF-3D-04, RNF-02. Post renders into a buffer and bypasses the
          // canvas compile gate. Link the visible grid (including cars out
          // of this lens) while the loader is still holding the clocks.
          if (prepareGrid) {
            state.preparing = boot;
            const cancelled = () => disposed || state.failed || state.boot !== boot;
            const output = state.post?.composer?.readBuffer ?? null;
            // An incident can reveal all of these mid-pan. In particular
            // the first instanced shards were stalling the Singapore sprint.
            const hidden = [state.crowd?.group, debris.object, smoke.object, sparks.object, marshals.object, rain, sprayMesh];
            compileInBackground(renderer, scene, camera, { output, cancelled, hidden }).finally(() => {
              if (cancelled()) return;
              state.prepared = boot;
              state.preparing = null;
            });
            return;
          }
          const before = renderer.info.render.frame;
          if (state.post) state.post.render(dt);
          else renderer.render(scene, camera);
          if (!boot.ready && renderer.info.render.frame !== before) boot.submitted(renderer.getContext());
        }
      } catch (error) {
        fail(error);
      }
    };
    state.resume = (player) => {
      if (disposed || detach || state.failed) return undefined;
      resize();
      state.resumed = true;
      detach = (player || createPlaybackFrames()).onDraw(loop);
      return () => {
        detach?.();
        detach = null;
      };
    };

    return () => {
      disposed = true;
      state.disposed = true;
      detach?.();
      canvas.removeEventListener("webglcontextlost", lostContext);
      observer?.disconnect();
      canvas.removeEventListener("click", click);
      rainGeometry.dispose();
      rain.material.dispose();
      sprayLayer.dispose();
      sparks.dispose();
      smoke.dispose();
      debris.dispose();
      marshals.dispose();
      wallTeams.dispose();
      nightDome.dispose();
      state.envTarget?.dispose();
      state.envBaker.dispose();
      // Every paint material the view made wet (shared liveries, GLB materials, old LODs) back to dry.
      state.wetPaint.restore();
      // RF-CAR-06: the own team's painted sheets, garage and kit textures belong to this renderer.
      state.carObjects.forEach((entry) => entry.object.userData.own?.dispose());
      state.pitCrew?.garages.dispose();
      disposeOwnKit();
      state.post?.dispose();
      if (state.mask) {
        state.mask.target.dispose();
        state.mask.material.dispose();
      }
      renderer.dispose();
      host.removeChild(canvas);
      host.removeChild(overlay);
      world.current = null;
    };
  }, [year]);

  // Keep the WebGL context, decoded assets, camera grid and shader
  // programs when the map takes over. The loop sleeps until TV returns.
  useEffect(() => (active ? world.current?.resume(frames) : undefined), [active, frames, year]);

  // The circuit: rebuilt when it changes.
  useEffect(() => {
    const state = world.current;
    if (!state) return undefined;
    const boot = firstFrame(performance.now());
    state.boot = boot;
    state.resumed = true;
    state.effectsReady.then(boot.effectsReady);
    // RF-3D-01. Request the mesh before the temporary track, crowd and cars
    // are built. Kick off Basis in parallel with the cache read.
    const asset = circuit.splineId ? circuitAssetFor({ splineId: circuit.splineId }) : null;
    const pendingCircuit = circuit.atlasId
      ? import("./atlas/race").then(({ loadAtlasRace }) =>
        loadAtlasRace(circuit, state.renderer, () => disposed, props.current.cars?.length || 0,
          !LOOK.quality.levels[state.quality].post))
      : asset && loadCircuitAsset(asset, state.renderer, circuit);
    const profile = asset && roadProfileLoader(circuit.splineId)?.()
      .then((module) => roadSurfaceSampler(module.default || module, circuit))
      .catch(() => null);
    if (!pendingCircuit) boot.trackReady();
    const track = buildTrack(circuit, { teams, year });
    own(track.group, "track");
    state.scene.add(track.group);
    state.track = track;
    track.applyWeather(state, Boolean(state.raining));
    // LOOK-C4 (GS-10): the drier racing line of the wet asphalt is the engine's line (engine/trackData).
    const line = racingLine(circuit);
    track.setRacingLine((i) => line.offsets[i]);
    // VIEW-19: the floodlights, only on the circuits and years that had them (lighting.floodlit, SRS §6),
    // hung from the scene so they also stand on a GLB circuit; their point lights by quality.
    const lighting = raceLightingSite(circuitIdFor(props.current.session?.circuitId || circuit.ref), year, circuit.atlasId);
    state.circuitId = lighting.circuitId;
    state.floodlit = lighting.floodlit;
    // VIEW-19 (SRS §6, review 3): the season's pit lane speed limit at this circuit (engine/rules.js), for the rain light.
    state.pitLimitKmh = pitLimitKmhFor(year, { circuitId: state.circuitId, date: props.current.session?.date ?? null });
    state.sunLit = null;
    if (state.flood) {
      state.scene.remove(state.flood.group);
      state.flood.dispose();
      state.flood = null;
    }
    if (state.floodlit) {
      const flood = createFloodlights(circuit, {
        circuitId: state.circuitId, quality: state.quality, pointCount: LOOK.lighting.flood.pointLights[state.quality] ?? 0,
      });
      flood.attach(track.group);
      own(flood.group, "light");
      state.scene.add(flood.group);
      state.flood = flood;
    }
    // LOOK-C3: relight for this circuit on the next frame; audit the scene once it settles.
    state.lookCtx = null;
    state.lightRig = null;
    state.envKey = null;
    state.strayAt = null;
    state.sparks?.reset();
    state.smoke?.reset();
    state.debris?.reset();
    // The TV rig by zones (CAM-2): the circuit's camera-zones.json, or zones built from its geometry.
    state.rig = buildZoneRig(circuit).filter(liveTvCamera);
    state.camState = {};
    state.circuit = circuit;
    // CAM-3: the pit-lane cameras on this circuit's lane, and no sequence under way.
    state.pitRig = buildPitRig(circuit);
    state.pitSeq = null;
    state.pitBox = null;
    // crowds (RF-3D-02, RF-3D-04): the public on the procedural stands now, on the GLB's own stands when it arrives.
    const crowdContext = props.current.crowd || {};
    const crowdNow = (circuit.atlasId ? createAtlasCrowd : createCrowd)({
      circuit,
      circuitId: state.circuitId,
      year,
      session: crowdContext.session ?? "race",
      teams: teams || [],
      cars: (props.current.cars || []).map((item) => item.car).filter(Boolean),
      country: crowdContext.country ?? null,
      quality: state.quality,
      seed: props.current.seed ?? "crowd",
    });
    own(crowdNow.group, "crowd");
    state.scene.add(crowdNow.group);
    state.crowd = crowdNow;
    const publish = () => {
      const sources = standSources(crowdNow.stands);
      state.crowdShared = { owner: state, sources, fill: crowdNow.stats.fill, levels: new Float32Array(sources.length), leave: 0, cheer: 0, homeCarIds: crowdNow.homeCarIds };
      publishCrowd(state.crowdShared);
    };
    crowdNow.setStands(track.crowdStands || []);
    publish();
    // The real circuit, when the pipeline calibrated one for this layout (RF-3D-01, RF-3D-03); the
    // procedural track stays on screen until it arrives, and if it never does (RF-3D-02).
    let disposed = false;
    let assetScene = null;
    if (pendingCircuit) {
      Promise.all([pendingCircuit, profile])
        .then(([model, surfaceAt]) => {
          if (!model) return null;
          const { scene, spline, stands, detail } = model;
          // Yeongam's original spline follows a buried deck along the grid.
          // Share the measured upper asphalt with the cameras and gantry.
          const heightAt = circuit.splineId === "yeongam-1" && surfaceAt ? surfaceAt : model.heightAt;
          if (disposed) {
            detail?.dispose();
            return null;
          }
          state.detail = detail || detailCircuit(scene, { id: asset.splineId, renderer: state.renderer, quality: state.quality, circuit });
          state.flood?.attach(scene, track.city);
          // Circuits are cached between sessions, but the new gantry is
          // always created in its original position.
          setGantryShift(circuit, 0);
          state.gantryShiftDone = false;
          assetScene = own(scene, "circuit");
          state.scene.add(scene);
          track.group.visible = false;
          // crowds: the stands measured on this mesh (data/crowd-stands.json); none detected, the procedural ones
          // on its road, drawn with their own steps (RF-3D-02).
          const measured = stands && stands.length ? stands : null;
          crowdNow.setStands(measured || (circuit.atlasId ? [] : proceduralStands(circuit, { heightAt })), { geometry: !measured });
          publish();
          // CAM-C4 (VIEW-10): the procedural gantry stays for the start on the real circuit
          // (broadcast.json scriptRig.gantry.showOnAsset), standing on the mesh's road.
          if (track.gantry && START_GANTRY.showOnAsset !== "never") {
            state.scene.attach(own(track.gantry, "track"));
            track.gantry.position.y = heightAt(gantryShareOf(circuit)) || 0;
            state.assetGantry = track.gantry;
          }
          state.assetScene = scene;
          state.heightAt = heightAt;
          // RF-3D-03 / RF-3D-05: the road's cross profile measured on this mesh (tools/assets/road_profile.mjs, one
          // lazy chunk per circuit): the cars stand on the camber and the crown where they are drawn, not on the
          // centreline's height. Start both requests together to avoid a height jump.
          state.surfaceAt = surfaceAt || (circuit.atlasId ? heightAt : null);
          state.pitSurface = model.pitSurface ?? null;
          state.roadTop = roadTopOf(heightAt);
          state.strayAt = null;
          // VIEW-19: the towers on the mesh's road; in high quality its big standing meshes (stands, bridges,
          // buildings) cast shadows - never the receivers (asphalt, terrain, walls: rig.js assetCastsShadow).
          state.flood?.place({ heightAt });
          if (state.shadowSetup.assetCasters) {
            const box = new THREE.Box3();
            const size = new THREE.Vector3();
            scene.updateMatrixWorld(true);
            const meshes = [];
            scene.traverse((node) => {
              if (node.isMesh) meshes.push(node);
            });
            const nameOf = (node) => (Array.isArray(node.material) ? node.material[0] : node.material)?.name || "";
            // A texture atlas names dozens of whole-circuit batches after one object: those names say nothing.
            const atlas = atlasStemsOf(meshes.map(nameOf));
            meshes.forEach((node) => {
              if (node.userData.cameraCutaway) return;
              box.setFromObject(node).getSize(size);
              const name = nameOf(node);
              if (assetCastsShadow(size, state.shadowSetup, atlas.has(materialStemOf(name)) ? "" : name)) node.castShadow = true;
            });
          }
          // Once per circuit: what stands around the road, then the rig fitted to it (RF-3D-04).
          return buildHeightField(scene, spline.points, { seatProbe: measured ? crowdNow.seatProbe : null }).then((field) => {
            if (disposed || !field) return;
            state.field = field;
            state.flood?.place({ heightAt, field });
            const fitted = fitRig(buildZoneRig(circuit).filter(liveTvCamera), circuit, field, heightAt, { relief: false });
            state.rig = fitted;
            state.camState = {};
            // RNF-02: the relief towers are looked for a few milliseconds at a time; the race goes on meanwhile.
            const search = reliefTowers(fitted, circuit, field, heightAt);
            const look = () => {
              if (disposed || state.field !== field) return;
              const until = performance.now() + RELIEF_SLICE_MS;
              let step = search.next();
              while (!step.done && performance.now() < until) step = search.next();
              if (step.done) state.rig = [...fitted, ...step.value];
              else setTimeout(look, 0);
            };
            look();
          });
        })
        .catch(() => {})
        .then(boot.trackReady);
    }
    return () => {
      disposed = true;
      boot.dispose();
      state.scene.remove(crowdNow.group);
      crowdNow.dispose();
      clearCrowd(state);
      state.crowd = null;
      state.crowdShared = null;
      if (assetScene) state.scene.remove(assetScene);
      if (state.assetGantry) {
        state.scene.remove(state.assetGantry);
        track.group.add(state.assetGantry);
        state.assetGantry = null;
      }
      state.detail?.dispose();
      state.detail = null;
      state.assetScene = null;
      state.heightAt = null;
      state.surfaceAt = null;
      state.pitSurface = null;
      state.roadTop = 0;
      state.field = null;
      if (state.flood) {
        state.scene.remove(state.flood.group);
        state.flood.dispose();
        state.flood = null;
      }
      state.scene.remove(track.group);
      track.disposeSignals();
      track.group.traverse((node) => {
        if (node.geometry) node.geometry.dispose();
        if (node.material && !track.lights.some(light => light.mesh === node) && !node.material.userData?.shared && !Array.isArray(node.material)) node.material.dispose();
      });
      state.track = null;
    };
  }, [circuit, teams, year]);

  // The field: one car per entrant, in its livery, built once per race.
  useEffect(() => {
    const state = world.current;
    if (!state) return undefined;
    const created = [];
    const firstLevels = [];
    // Team-mates are told apart, as on TV, by the colour of the T-camera: black, then yellow.
    const seenTeams = new Map();
    cars.forEach(({ car, code }, index) => {
      if (state.carObjects.has(car.id)) return;
      const mate = seenTeams.get(car.teamId) || 0;
      seenTeams.set(car.teamId, mate + 1);
      // RF-CAR-06: the player's own team wears its brand; everyone else's car is built as always.
      const own3D = ownTeamOf(ownTeams, car.teamId);
      const procedural = own3D ? null : buildCar({ year, color: car.color, color2: car.color2, name: car.teamName || car.short || "", number: index + 1, compound: car.compound, tcam: mate ? "#f5e400" : "#111318" });
      // The team's real car when the manifest has one for this season (RF-3D-01); its era's procedural car otherwise.
      const asset = carAssetFor(year, car.teamId);
      const object = own3D
        ? createOwnCar({ ...own3D, year, number: ownNumberOf(own3D.team, mate), compound: car.compound, tcam: mate ? "#f5e400" : "#111318", renderer: state.renderer })
        : asset ? createAssetCar({ asset, placeholder: procedural, renderer: state.renderer, year, prepareLevel: state.prepareLevel }) : procedural;
      object.userData.carId = car.id;
      if (object.userData.firstLevel) firstLevels.push(object.userData.firstLevel);
      // The driver in his helmet of this season and the team's suit (three/assets/helmets.js; RF-3D-02, RF-3D-05).
      dressDriver(object, { driverId: car.driverId ?? car.id, year, grandPrixId, round, calendar: state.calendar || null, team: { id: car.teamId, color: car.color, color2: car.color2, ...(own3D ? { brand: own3D.brand, short: own3D.short, name: own3D.name } : {}) }, renderer: state.renderer });
      own(object, "car");
      state.scene.add(object);
      // F1-game name tag: position on the team colour, flag, surname, gap.
      const tag = document.createElement("div");
      tag.className = `mn-race3d__tag${car.isUser ? " is-user" : ""}`;
      tag.style.setProperty("--team", car.color);
      const position = document.createElement("span");
      position.className = "t-pos";
      tag.appendChild(position);
      if (car.nat) {
        const flag = document.createElement("img");
        flag.src = `https://flagcdn.com/w40/${car.nat}.png`;
        flag.alt = "";
        tag.appendChild(flag);
      }
      const nameNode = document.createElement("span");
      nameNode.className = "t-name";
      nameNode.textContent = (car.name || code).split(" ").filter((part) => !/^(jr|sr)\.?$/i.test(part)).pop().toUpperCase();
      tag.appendChild(nameNode);
      const gapNode = document.createElement("span");
      gapNode.className = "t-gap";
      tag.appendChild(gapNode);
      tag.userData = { position, gapNode };
      state.overlay.appendChild(tag);
      // VIEW-19: the car's own rain lights (by era) and its paint for the wet (lighting/carLights.js, wetCar.js).
      const rainLights = attachRainLights(object, { year, asset });
      state.wetPaint.trackCar(object);
      state.carObjects.set(car.id, { object, lateral: 0, last: null, compound: car.compound, spin: 0, yaw: 0, speed: 0, latAcc: 0, lonAcc: 0, steer: 0, turn: 0, wing: 0, frontWing: 0, rainLights, paintLoaded: object.userData.loaded ?? 0 });
      state.tags.set(car.id, tag);
      created.push(car.id);
    });
    const patches = tyreShadows(created.length);
    const contactMesh = own(patches.mesh, "car");
    state.scene.add(contactMesh);
    state.patches = patches;
    Promise.all(firstLevels).then(state.boot.gridReady);
    return () => {
      state.scene.remove(contactMesh);
      patches.dispose();
      state.patches = null;
      created.forEach((id) => {
        const entry = state.carObjects.get(id);
        if (entry) {
          state.scene.remove(entry.object);
          entry.rainLights?.dispose();
          entry.object.userData.own?.dispose();
          // The wet paint stays tracked by the view (shared materials other cars may still wear): all of it,
          // old LODs included, goes back to dry when the view closes (state.wetPaint.restore).
        }
        state.carObjects.delete(id);
        state.tags.get(id)?.remove();
        state.tags.delete(id);
      });
    };
    // Cars are created once per race; their positions arrive through the ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, circuit]);

  // A helmet changed mid-season (designs' fromRace) or a one-off for one Grand Prix needs the season's
  // calendar: once the pack is in, every driver re-picks, and only a changed helmet is redrawn (helmets.js).
  useEffect(() => {
    const state = world.current;
    if (!state || !hasSeasonPack(year) || (!grandPrixId && !Number.isFinite(round))) return undefined;
    let live = true;
    loadSeasonPack(year)
      .then(({ pack }) => {
        if (!live) return;
        state.calendar = pack.calendar.map((race) => race.grandPrixId);
        state.carObjects.forEach((entry) => entry.object.userData.driver?.update({ calendar: state.calendar, grandPrixId, round }));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [year, grandPrixId, round]);

  return <div ref={mount} hidden={!active} className="mn-race3d" role="img" aria-label={labels?.near || "3D"} />;
}

/**
 * One frame. Every car is placed from the race clock itself (so motion is as
 * smooth as the display, whatever React is doing), moved onto the racing line,
 * and given the body language of a racing car: yaw that follows the line, roll
 * against the corner, dive under braking and squat under power, steering lock
 * from the radius it is turning on and wheels that roll at its speed.
 */
function step(state, props, dt, primeOnboard) {
  const { cars = [], wet, lights, sc: scSnapshot, safetyCar, clock, sample, year, cameraBus, seed, replayBuffer, replay, director, session, weather, weatherAhead, spray: sprayGiven, humidity } = props;
  const { camera, circuit } = state;
  if (!circuit) return;
  const liveTau = clock ? clock.current : null;

  // CAM-3 replays: the buffer fills from the race clock while the race is on screen; a replay
  // draws the buffer at the replay's own race time, from the angles of its plan.
  const plan = replay?.plan && replayBuffer ? replay.plan : null;
  // Switch sources behind the closed shutters, never on a visible frame.
  const elapsed = replay?.clock?.current ?? 0;
  const replayed = plan && elapsed >= plan.stingSec / 2 && elapsed < plan.totalSec - plan.stingSec / 2
    ? replayFrameAt(plan, elapsed) : null;
  if (!plan && replayBuffer && liveTau !== null) {
    const byId = new Map(cars.map((item) => [item.car.id, item]));
    recordReplay(replayBuffer, liveTau, [...byId.keys()], (id, t) => (sample ? sample(byId.get(id).car, t) : byId.get(id).pose));
  }
  const tau = replayed ? replayed.tau : liveTau;
  const { cut: resetMotion, elapsed: simDt } = beginCameraFrame(state, tau, dt, replayed ? plan : null, props.frames?.epoch);
  const focusId = replayed ? plan.subjectId ?? props.focusId : props.focusId;
  // SRS 6.2: an onboard the cars of this season did not carry is filmed by the chase camera
  // (a replay angle may use the replay-only close-up, cameras.json).
  let mode = modeForYear(props.mode || "chase", year);
  let lockCam = null;
  if (replayed) {
    const angle = replayed.angle;
    if (angle.kind === "onboard") mode = angle.cam;
    else if (angle.kind === "pit") mode = "tv"; // the pit cameras, below (seqCam)
    else {
      const key = `${plan.at}|${angle.from}`;
      if (state.replayAngle?.key !== key) {
        // Cover the action itself, even when the approach was in another camera zone.
        const anchor = angle.from <= plan.at && plan.at <= angle.to ? plan.at : (angle.from + angle.to) / 2;
        const start = replayPoseAt(replayBuffer, focusId, anchor);
        state.replayAngle = { key, cam: tracksideFor(state.rig, start ? ((start.progress % 1) + 1) % 1 : NaN, angle.slot, seed ?? 0, angle.types ?? null) };
      }
      lockCam = state.replayAngle.cam;
      mode = lockCam ? "tv" : "chase";
    }
  } else state.replayAngle = null;
  const onboard = isOnboard(mode);

  // Poses: live from the clock where the view gave us one, otherwise as handed over; in a replay, from the buffer.
  const rawItems = cars.map((item) => {
    const raw = replayed ? replayPoseAt(replayBuffer, item.car.id, tau) || { ...item.pose, gone: true } : sample && tau !== null ? sample(item.car, tau) : item.pose;
    return { ...item, pose: raw };
  });
  // Development only (INCIDENTS INC-5 QA): synthetic §3 poses and events (three/fx/incidentInject.js).
  const injectedEvents = process.env.NODE_ENV !== "production" && !replayed ? applyInjected(rawItems, tau, circuit) : [];
  const items = rawItems.map((item) => ({ ...item, pose: onRacingLine(circuit, item.pose) }));
  // RF-3D-04 (engine/celebration.js): who crossed the line in the first three places, and how long ago.
  const flagged = {};
  const { finish } = props;
  if (finish && !finish.sober) (props.incidents || []).forEach((event) => {
    if (event.type === "finished" && event.pos <= 3 && event.t <= tau) flagged[event.carId] = { pos: event.pos, sec: tau - event.t };
  });
  // And who is about to: the arm goes up before the line (celebration.json routines, negative seconds).
  const coming = finish && !finish.sober ? partyComing(items, flagged, finish.laps, circuit.length) : {};

  // Side by side: a car right behind another pulls out of its wake.
  const length = circuit.length;
  const ordered = items.filter((item) => !item.pose.gone).map((item) => ({ ...item, metres: item.pose.progress * length })).sort((a, b) => b.metres - a.metres);
  // Side by side: a car right behind another pulls out of its wake (quick replay only; never on the grid,
  // start-procedure.md §2: three/viewOverlap.js wakePullOuts).
  const lateralTarget = wakePullOuts(ordered);

  const present = new Set(items.map((item) => item.car.id));
  state.carObjects.forEach((entry, id) => {
    if (!present.has(id)) entry.object.visible = false;
  });
  state.tags.forEach((tag, id) => {
    if (!present.has(id)) tag.style.display = "none";
  });

  let focus = null;
  const drawn = [];
  const smooth = (rate) => -Math.expm1(-rate * simDt);
  items.forEach((item) => {
    const entry = state.carObjects.get(item.car.id);
    if (!entry) return;
    const { pose, car } = item;
    const object = entry.object;
    object.visible = !pose.gone;
    if (pose.gone) {
      entry.last = null;
      return;
    }
    // A replay, a seek or a return from the map is a new starting pose.
    // The distance from the abandoned frame is not vehicle motion.
    if (resetMotion || !entry.last) {
      entry.last = entry.ride = entry.pitLaneMode = null;
      entry.pitLaneCarry = false;
      entry.lateral = lateralTarget.get(car.id) ?? 0;
      entry.speed = Number.isFinite(pose.v) ? pose.v : 0;
      entry.turn = entry.latAcc = entry.lonAcc = 0;
      entry.steer = pose.steerRoad ?? 0;
      entry.steerWheel = pose.steerWheel ?? 0;
      entry.pitch = THREE.MathUtils.clamp((-(pose.pitch || 0) * Math.PI) / 180, -0.06, 0.04);
      entry.roll = 0;
      entry.yaw = engineYawOf(pose) ? drawnYawTarget(pose, pose.heading) : pose.heading;
      object.rotation.z = entry.pitch;
    }
    // HUD-PIT HP-0: the sideways offset, into and out of the pit lane too (three/pitLanePose.js; HP-4 fills it).
    pitLanePose(entry, pose, { target: lateralTarget.get(car.id) ?? 0, blend: Math.min(1, smooth(1.6)), atlas: state.circuit?.pit?.atlas });
    // Development QA (PISTA-FLUIDA PF-1): the pose drawn this frame, for browser checks through window.__ocView.
    if (process.env.NODE_ENV !== "production") entry.devPose = pose;
    const x = pose.x - Math.sin(pose.heading) * entry.lateral;
    const z = pose.y + Math.cos(pose.heading) * entry.lateral;
    const spec = object.userData.spec;
    const wheelbase = (spec?.front ?? 1.5) - (spec?.rear ?? -1.5);

    if (entry.last && simDt > 0) {
      const travelled = Math.hypot(x - entry.last.x, z - entry.last.z);
      // SIM-FISICA Â§3.7 (WP9): the step race's own speed; the quick replay's from how far it moved.
      const speed = Number.isFinite(pose.v) ? pose.v : travelled / simDt;
      // start-procedure.md §1: towards the motion, but on the road never further than viewSafety.yaw.maxSlipDeg from the
      // road's heading (a car crawling sideways in the first-corner jam was drawn across the road, three/drawnYaw.js).
      const motion = Math.atan2(z - entry.last.z, x - entry.last.x);
      // Yaw follows the direction of travel, eased so sample joints never show. INCIDENTS INC-5: the engine's own yaw
      // (a spin, a car stopped across the road) is followed even standing still, and much faster (raceClock already
      // eases it between snapshots by the shortest arc).
      const engineYaw = engineYawOf(pose);
      // RF-3D-03: align with the garage even after motion falls below the yaw threshold.
      // Otherwise the last diagonal approach can leave the nose across a live Atlas lane.
      const align = !engineYaw && state.circuit?.pit?.atlas && pose.inPit && pose.pitPhase === "STATIONARY";
      const previousYaw = entry.yaw;
      entry.yaw = stepDrawnYaw(pose, previousYaw, motion, travelled, simDt, align);
      const yawRate = (entry.yaw - previousYaw) / simDt;
      const accel = (speed - (entry.speed ?? speed)) / simDt;
      entry.speed = speed;
      entry.latAcc += (speed * yawRate - entry.latAcc) * Math.min(1, smooth(5));
      entry.lonAcc += (accel - entry.lonAcc) * Math.min(1, smooth(4));
      // Old cars on soft springs lean far more than modern ones.
      const soft = (spec?.era === "front" || spec?.era === "cigar" || spec?.era === "highwing") ? 2.6 : spec?.era === "wedge" ? 1.6 : 1;
      entry.roll = THREE.MathUtils.clamp(-entry.latAcc * 0.0028 * soft, -0.075, 0.075);
      entry.pitch = THREE.MathUtils.clamp(entry.lonAcc * 0.0016 * soft, -0.045, 0.03);
      // RF-SIM-01 / RF-SIM-02: the step race gives the body motion itself (engine/sim/powertrain.js: weight
      // transfer by era, degrees; + nose down, roll to the outside), the side from the view's own turn.
      if (Number.isFinite(pose.pitch)) entry.pitch = THREE.MathUtils.clamp((-pose.pitch * Math.PI) / 180, -0.06, 0.04);
      if (Number.isFinite(pose.roll)) entry.roll = -Math.sign(entry.latAcc) * Math.min(0.09, (Math.abs(pose.roll) * Math.PI) / 180);
      // A spinning car's own yaw rate is no cornering: no roll from it.
      if (engineYaw) entry.roll = 0;
      // INCIDENTS INC-5: a broken corner sags (three/fx/carDamage.js bodyRoll / bodyPitch).
      if (entry.damageLook) {
        entry.roll += entry.damageLook.bodyRoll;
        entry.pitch += entry.damageLook.bodyPitch;
      }
      object.rotation.z = entry.pitch;
      entry.spin += travelled;
      const curvature = speed > 1 ? yawRate / speed : 0;
      // RF-SIM-01 / RF-3D-05 (engine/sim/steering.js, race-steering.json; RNF-07): the road wheels at the engine's
      // steerRoad (rad, + right) where the pose carries it (live step race, replays); else, as before, from the view's
      // own turn (quick mode, older trails, pit lane) with the data's gain inside the era's lock.
      const fromEngine = Number.isFinite(pose.steerRoad);
      const steer = fromEngine ? pose.steerRoad : viewSteerFallback(wheelbase, curvature, spec?.year);
      entry.steer += (steer - entry.steer) * Math.min(1, smooth(fromEngine ? VIEW_STEER_RATE.engine : VIEW_STEER_RATE.fallback));
      // The steering wheel (RF-3D-05, three/steeringRig.js): the engine's steerWheel, or the road wheels' angle × the
      // era's ratio inside its lock where the pose has none, eased like the road wheels.
      const wheelWanted = Number.isFinite(pose.steerWheel) ? pose.steerWheel : viewWheelAngle(entry.steer, spec?.year ?? year);
      entry.steerWheel = (entry.steerWheel ?? 0) + (wheelWanted - (entry.steerWheel ?? 0)) * Math.min(1, smooth(Number.isFinite(pose.steerWheel) ? VIEW_STEER_RATE.engine : VIEW_STEER_RATE.fallback));
      object.userData.wheels.forEach((wheel) => {
        wheel.spin.rotation.z = -entry.spin / wheel.radius;
        if (wheel.steer) wheel.pivot.rotation.y = -entry.steer;
      });
      object.userData.sync?.();
      entry.turn = yawRate;
    }
    entry.last = { x, z };
    // Development only (QUALI-DRIVERS Q-SIM): where the focused car is drawn, frame by frame, for browser checks of its
    // speed (window.__ocDrawTrace: [{tau, x, z, inPit, garage}], the last 3600 frames).
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined" && car.id === props.focusId && !replayed) {
      const trace = (window.__ocDrawTrace = window.__ocDrawTrace || []);
      trace.push({ tau, wall: state.wallSec, x, z, inPit: Boolean(pose.inPit), garage: Boolean(pose.garage) });
      if (trace.length > 3600) trace.splice(0, trace.length - 3600);
    }
    // Development only (PISTA-FLUIDA PF-2 r3): every car drawn, frame by frame, when window.__ocDrawAllOn is set
    // (window.__ocDrawAll[id]: [tau, x, z, yaw, progress, lineOffset, lateral, inPit, pitch, roll, steer, pose.v, drawn speed],
    // the last 7200 frames each), for
    // Playwright checks of what the view really draws (tools/assets/pf2_app_trace.mjs).
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined" && window.__ocDrawAllOn && !replayed) {
      const all = (window.__ocDrawAll = window.__ocDrawAll || {});
      const rows = (all[car.id] = all[car.id] || []);
      rows.push([tau, x, z, entry.yaw, pose.progress, pose.lineOffset ?? null, (pose.lateral ?? 0) + entry.lateral, pose.inPit || pose.garage ? 1 : 0, entry.pitch ?? 0, entry.roll ?? 0, entry.steer ?? 0, Number.isFinite(pose.v) ? pose.v : null, entry.speed ?? null]);
      if (rows.length > 7200) rows.splice(0, rows.length - 7200);
    }
    // RF-3D-03 / RF-3D-05: on the road, the asphalt under the car where it is drawn (three/assets/roadHeight.js
    // carOnRoad): its distance from the centreline read off the engine's own centreline, the measured cross profile
    // there (or the centreline's height without one) and the pitch and roll that put its four wheels on it.
    let ground = 0;
    let road = null;
    if (state.heightAt && Number.isFinite(pose.progress)) {
      if (pose.inPit) ground = state.heightAt(pose.progress);
      else {
        road = carOnRoad(state.surfaceAt || state.heightAt, pose.progress, axisOffsetOf(poseAt(circuit, pose.progress), x, z), length, { acrossM: (spec?.ft ?? 1.6) / 2 });
        ground = road.y;
      }
    }
    // RF-SIM-12 / RF-3D-03/05. Atlas pit roads can be a whole storey
    // above or below the track. Use the actual lane under the rendered car.
    if (pose.inPit && state.pitSurface) {
      if (!entry.tyreOffsets) {
        entry.tyreOffsets = new Float64Array(4);
        entry.axles = carGeomOf(object);
      }
      road = state.pitSurface.contact(x, z, ground, entry.yaw, entry.axles, entry.tyreOffsets);
      if (road) ground = road.y;
    }
    entry.pitContact = pose.inPit && !!road;
    // Keep the camera grid fallback for historical assets and missing faces.
    // INCIDENTS INC-5 §5: off the asphalt (grass, gravel, run-off, a wall) the mesh's own ground where the car is.
    const offRoad = offRoadMotion(pose) || pose.surface >= 2;
    if ((pose.inPit || offRoad) && !entry.pitContact && state.field) ground = state.field.floorNear(x, z, ground, offRoad ? 3 : undefined) ?? ground;
    object.position.set(x, ground, z);
    entry.road = road && !pose.inPit && !offRoad ? road : null;
    // INCIDENTS INC-5 (RF-DEV-08): the engine's damage on the car, repainted only when it changes.
    const damageKey = pose.damage ? `${pose.damage.frontWing}${pose.damage.rearWing}${(pose.damage.susp || []).join("")}${(pose.damage.puncture || []).map(Number).join("")}` : "";
    if (damageKey !== (entry.damageKey || "")) {
      entry.damageKey = damageKey;
      entry.damageLook = damageKey ? damageLookOf(pose.damage, car.id) : null;
      object.userData.setDamage?.(entry.damageLook || damageLookOf(null));
    }
    // For the safety pass (CAM-3): the cars on the road, where they are drawn and which way the road takes them.
    // The boxes are the drawn ones (entry.yaw), and a sideways push keeps the car's centre inside the road's room
    // (engine/trackData.js roadRoomAt: one wheel always on the track), start-procedure.md §1. A car the engine has out
    // of control or off the road (INCIDENTS §3.1) is drawn where the engine has it, never pushed back onto the road.
    if (!pose.inPit && !pose.parked && !pose.garage && !pose.onGrid && !offRoad && Number.isFinite(pose.progress)) {
      const centre = poseAt(circuit, pose.progress);
      const room = roadRoomAt(circuit, pose.progress);
      const lane = room ? { nx: -Math.sin(centre.heading), nz: Math.cos(centre.heading), axis: axisOffsetOf(centre, x, z), lo: room.lo, hi: room.hi } : null;
      drawn.push({ id: car.id, x, z, heading: entry.yaw, along: (((pose.progress % 1) + 1) % 1) * length, road: lane, object });
    }
    object.rotation.order = "YXZ";
    object.rotation.y = -entry.yaw;
    // Up and down the hills of a real circuit the car pitches with the road, and leans with its camber (local +Z is
    // the right of travel: a road rising to the right turns it by -roll about +X).
    object.rotation.x = (entry.roll || 0) - (road ? road.roll : 0);
    object.rotation.z = (entry.pitch || 0) + (road?.pitch || 0);
    // RF-3D-04 / RF-3D-05 (three/steeringRig.js): the rim, its screen and the driver's hands turn with the wheel angle;
    // the arms' IK only for the cars near the camera (driver-figure.json steer.ikMaxDistanceM, RNF-02).
    if (object.userData.setSteer && Number.isFinite(entry.steerWheel)) {
      const driverDistance = camera.position.distanceTo(object.position);
      object.userData.driver?.setBodyDistance?.(driverDistance);
      const party = flagged[car.id] || coming[car.id];
      const cheer = party && !pose.inPit ? gestureAt(routineOf({ pos: party.pos, carId: car.id }), party.sec) : null;
      if (party || entry.partied) {
        entry.partied = Boolean(party);
        const { wallDeg, standsDeg, wallUntilSec } = CELEBRATION.cockpit.head;
        const pits = circuit.pit?.side > 0 ? 1 : -1;
        // At their team on the wall, then at the stands they wave to. The hand is the one away from the pits.
        const look = !party || pose.inPit ? 0 : party.sec > -1 && party.sec < wallUntilSec ? pits * wallDeg : cheer?.id === "wave" ? -pits * standsDeg : 0;
        object.userData.driver?.cheer?.(cheer && { ...cheer, hand: pits > 0 ? 0 : 1 }, look, simDt);
      }
      object.userData.setSteer(entry.steerWheel, driverDistance < (party ? CELEBRATION.cockpit.maxDistanceM : IK_MAX_DISTANCE));
    }
    // RF-3D-05 / RF-SIM-08 (three/aeroFlaps.js): the DRS / active-aero flaps follow the engine's opening
    // in this frame's pose (live or replayed), eased over race time so they travel as the real ones do
    // (cameras.json aeroFlaps openSec / closeSec) and stay put while the race is paused.
    if (object.userData.setAero) {
      const rearWing = flapStep(entry.wing, targetOf(pose.wingOpen), simDt);
      const frontWing = flapStep(entry.frontWing, targetOf(pose.frontWingOpen), simDt);
      if (rearWing !== entry.wing || frontWing !== entry.frontWing) {
        entry.wing = rearWing;
        entry.frontWing = frontWing;
        object.userData.setAero(rearWing, frontWing);
      }
    }
    if (entry.compound !== car.compound) {
      object.userData.setCompound(car.compound);
      entry.compound = car.compound;
    }
    if (car.id === focusId) {
      focus = { x, z, y: ground, heading: entry.yaw, speed: entry.speed || 0, share: pose.progress, turn: entry.turn, spec, item: { ...item, pose }, entry };
      // The steering-wheel screen, read only from the cockpit (CAM-C4, VIEW-15): the era's fields and
      // the shift lights from this frame's pose (pose.rpm against race-powertrain.json shiftRpm) - the
      // same race-clock pose the sound reads, so lights and revs change on the same frame.
      if (onboard && object.userData.setDisplay && object.userData.wheelLayout) {
        // The era's shift point, the one the step race shifts at (stepRace builds powertrainFor without a
        // maker; when the engine assigns makers' units, pass the car's maker here too).
        if (entry.shiftRpm === undefined) entry.shiftRpm = shiftRpmFor(year);
        // Lamps (DRS / AERO with the flap open in this pose, KERS / ERS / OVT with the car's energy mode,
        // BOOST with the turbo pressure above the race one): engine/turboBoost.js, read only.
        const boostShare = car.turbo && car.boost ? boostEffectOf({ year, level: car.boost, turbo: true }).share : null;
        object.userData.setDisplay(wheelFrameOf({ year, pose, battery: Number.isFinite(car.battery) ? car.battery : null, shiftRpm: entry.shiftRpm, ersMode: car.ersLap || car.ersMode || null, boostShare, overtake: car.energyLive && car.energyLive.overtakeArmed != null ? { armed: !!car.energyLive.overtakeArmed, active: !!car.energyLive.overtakeActive } : null, layout: object.userData.wheelLayout }));
      } else if (onboard && Number.isFinite(pose.gear)) object.userData.setGear?.(pose.gear);
    }

    // The pit crew around a car stopped in its box during the race - and, for the car on air, already waiting in the
    // box crewLeadSec before it arrives (CAM-3) - behind the HUD-PIT HP-0 hook (three/pitCrewRig.js; HP-5 fills it
    // with the engine's stop plan and clock, and the wheels and jacks with it).
    if (!state.pitCrew) state.pitCrew = createPitCrewRig(state.scene);
    state.pitCrew.update(entry, pose, pose.stopPlan ?? car.stopPlan ?? null, { car, focusId, x, z, ground, circuit: state.circuit, fullTank: Boolean(props.fullTank) });
  });

  // The safety pass (CAM-3 no-overlap-view): no two silhouettes inside one another, each correction counted.
  if (drawn.length > 1) {
    // PF-4: preserve the correction throughout each live shot and clip. Only reset on a time discontinuity.
    if (!state.safetyPass) state.safetyPass = createSafetyPass();
    const box = boxSpecFor(year);
    box.incidents = props.incidents;
    box.time = tau;
    const fixes = state.safetyPass.frame(drawn, box, resetMotion ? null : Math.min(simDt, 0.1));
    countOverlap(state.safetyPass.last);
    fixes.forEach((fix, id) => {
      const entry = drawn.find((item) => item.id === id);
      if (!entry) return;
      entry.object.position.x += fix.dx;
      entry.object.position.z += fix.dz;
      if (focus && focus.item?.car?.id === id) {
        focus.x += fix.dx;
        focus.z += fix.dz;
      }
    });
  } else state.safetyPass?.reset();
  // RF-3D-03/05. Resolve tyre contact after the overlap pass, at the
  // final displayed coordinates. Pit jacks and incident poses keep their offsets.
  for (const entry of state.carObjects.values()) {
    const { object, road } = entry;
    if (!object.visible) {
      entry.ride = null;
      continue;
    }
    let offsets = entry.pitContact ? entry.tyreOffsets : undefined;
    if (road && state.field?.tyreHeight) {
      if (!entry.tyreOffsets) {
        entry.tyreOffsets = new Float64Array(4);
        entry.axles = carGeomOf(object);
      }
      const p = object.position;
      const ground = fitTyres(state.field.tyreHeight, road, p.x, p.z, entry.yaw, entry.axles, entry.tyreOffsets);
      if (!entry.ride) entry.ride = {};
      p.y = settleRide(entry.ride, road, ground, p.x, p.z, entry.tyreOffsets, simDt > 0.5);
      offsets = entry.ride.lift;
      if (focus?.entry === entry) focus.y = p.y;
    } else entry.ride = null;
    object.userData.setSuspension?.(entry.pitch || 0, entry.roll || 0, offsets);
  }
  state.patches?.update(state.carObjects.values());
  if (!focus && ordered[0]) {
    const lead = state.carObjects.get(ordered[0].car.id);
    // Keep the visor attached to the replacement car when the selected driver has left the picture.
    if (lead) focus = { x: lead.object.position.x, y: lead.object.position.y, z: lead.object.position.z, heading: lead.yaw, speed: lead.speed || 0, share: ordered[0].pose.progress, spec: lead.object.userData.spec, item: ordered[0], entry: lead };
  }

  // Safety car (CAM-5): where the engine says it is (snapshot.sc, §1.7, SIM-5, as `sc` - or as
  // `safetyCar` from a view that hands the snapshot over under that name), never a fixed distance
  // ahead of the leader; a plain pose handed over is drawn as it is. Not in a replay: the buffer
  // has no safety car, and the view invents none.
  // PF-3: at this frame's race time when the view hands over its reader (`scSample`, LiveRace), else the snapshot.
  const scFrame = !replayed && props.scSample && tau !== null && isScSnapshot(scSnapshot) ? props.scSample(tau) : scSnapshot;
  const scGiven = isScSnapshot(scFrame) ? scFrame : isScSnapshot(safetyCar) ? safetyCar : null;
  let sc = replayed ? null : scGiven ? scPoseOf(scGiven, circuit, year) : safetyCar && Number.isFinite(safetyCar.x) ? safetyCar : null;
  let scLit = Boolean(sc) && (scGiven ? scLightsOn(scGiven) : true);
  // CAM-4: before lights out the safety car waits behind the grid, in the years it exists (the director says so); lights off.
  if (!sc && !replayed && director?.scParked) {
    sc = scParkedPose(circuit, cars.length);
    scLit = false;
  }
  if (sc) {
    if (!state.safetyCar) {
      // The safety car's GLB (data/safety-car.json) over the procedural one while it loads or if it cannot (RF-3D-02).
      const scAsset = safetyCarAsset();
      state.safetyCar = scAsset ? own(createSafetyCarAsset({ asset: scAsset, placeholder: buildSafetyCar(), renderer: state.renderer }), "safetyCar") : own(buildSafetyCar(), "safetyCar");
      state.scene.add(state.safetyCar);
    }
    const object = state.safetyCar;
    const scShare = Number.isFinite(sc.progress) ? sc.progress : null;
    // On the road's cross profile where it is drawn, as the cars (RF-3D-05).
    const reference = state.heightAt && scShare !== null ? (state.surfaceAt ? state.surfaceAt(scShare, axisOffsetOf(poseAt(circuit, scShare), sc.x, sc.y)) : state.heightAt(scShare)) : 0;
    const ground = sc.inPit ? state.pitSurface?.height(sc.x, sc.y, reference) ?? reference : reference;
    if (object.visible && state.scLast) object.userData.roll(Math.hypot(sc.x - state.scLast.x, sc.y - state.scLast.y));
    state.scLast = { x: sc.x, y: sc.y };
    object.visible = true;
    object.position.set(sc.x, ground, sc.y);
    object.rotation.y = -sc.heading;
    // PF-3: the body pitches and rolls with the engine's acceleration and the path's curvature, the front wheels steer,
    // behind the suspension's lag on the race clock (safety-car-dynamics.json view; still when the race is paused).
    const attNow = Number.isFinite(tau) ? tau : state.viewTime || 0;
    const attTarget = scGiven ? scAttitudeOf(scGiven, circuit, year) : { pitch: 0, roll: 0, steer: 0 };
    state.scAtt = easeAttitude(state.scAtt, attTarget, Number.isFinite(state.scAttT) ? attNow - state.scAttT : 0);
    state.scAttT = attNow;
    object.userData.setAttitude?.(state.scAtt);
    // Development only (PF-3): where the safety car is drawn, frame by frame, for browser checks of its motion
    // (window.__ocScTrace: [{tau, wall, x, z, heading, pitch, roll, steer, inPit}], the last 3600 frames).
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined" && scGiven) {
      const trace = (window.__ocScTrace = window.__ocScTrace || []);
      trace.push({ tau, wall: state.wallSec, s: scGiven.s, sampled: scFrame !== scSnapshot, x: sc.x, z: sc.y, heading: sc.heading, pitch: state.scAtt.pitch, roll: state.scAtt.roll, steer: state.scAtt.steer, inPit: Boolean(sc.inPit) });
      if (trace.length > 3600) trace.splice(0, trace.length - 3600);
    }
    // The light bar flashes on the view's own clock (broadcast.json scLights).
    object.userData.setLights(scLightLevels(state.viewTime || 0, scLit));
    state.scFocus = { x: sc.x, y: ground, z: sc.y, heading: sc.heading, speed: Number.isFinite(sc.v) ? sc.v : 0, share: scShare ?? 0, turn: 0, spec: null, item: null };
  } else {
    if (state.safetyCar) state.safetyCar.visible = false;
    state.scLast = null;
    state.scFocus = null;
    state.scAtt = null;
    state.scAttT = undefined;
  }

  state.track?.setLights(typeof lights === "number" ? lights : 0);
  // CAM-C4 (VIEW-10): on a real circuit the gantry is up while lights are on or the start script is on air.
  if (state.assetGantry) {
    const scriptName = director?.shotKind === "script" ? director.script?.name : null;
    const startOnAir = scriptName === "start" || scriptName === "preRace";
    state.assetGantry.visible = START_GANTRY.showOnAsset === "always" || (typeof lights === "number" && lights > 0) || startOnAir;
  }

  // Weather. LOOK-C4 (GS-10, VIEW-07): the engine's water and rain (or the old flag's stand-in).
  const frameWeather = frameWeatherFor({ weather, wet });
  frameWeather.timeSec = tau ?? state.viewTime ?? 0;
  frameWeather.quality = state.quality;
  frameWeather.rainRate = localRainOf(frameWeather, focus?.share);
  const raining = isRaining(frameWeather);
  const rh = Number.isFinite(humidity) ? humidity : Number.isFinite(frameWeather.humidity) ? frameWeather.humidity : LOOK.fog.defaultHumidity;
  const rainFog = raining ? rainFogDensity({ humidity: rh, rainMmH: frameWeather.rainRate }) : null;
  let relight = false;
  if (state.raining !== raining) {
    state.raining = raining;
    state.track?.applyWeather?.(state, raining, { fogDensity: rainFog });
    relight = true;
  }
  // The asphalt from the water on and off the racing line, by sector: the procedural road and the GLB's.
  const wetLook = state.track ? state.track.setWater(frameWeather) : null;
  // VIEW-19 (lighting/transition.js): with the engine's timeline handed over (`weatherAhead`), the light
  // blends this lap's state into the next lap's and darkens ahead of rain; else the frame's own state.
  const ahead = frameWeather.radar ? null : lightWeatherOf(weatherAhead);
  const lookState = ahead ? ahead.state : frameWeather.state;
  const lightRain = quantise(ahead ? ahead.rainMmH : frameWeather.rainRate, QUANT.rainMmH);
  const aheadDim = ahead ? quantise(ahead.aheadDim, QUANT.aheadDim) : 0;
  // LOOK-C3 (VIEW-06): the sun of this circuit at the session's hour on the race clock, the engine's clouds.
  const ctx = lookContextFor({ circuit, year, tau: tau ?? 0, session, weather: lookState !== null && lookState !== undefined ? { ...frameWeather, state: lookState } : null, wet: raining, humidity: Math.round(rh) });
  if (ctx ? lookIsStale(state.lookCtx, ctx) : state.lookCtx !== null || state.look) {
    state.lookCtx = ctx;
    state.look = ctx ? lookAt(ctx) : null;
    relight = true;
  }
  if (state.lightRain !== lightRain || state.aheadDim !== aheadDim) {
    state.lightRain = lightRain;
    state.aheadDim = aheadDim;
    relight = true;
  }
  if (relight && state.track) relightScene(state, { raining, rainFog, lightRain, aheadDim });
  // VIEW-07: the rain's air thickens and thins with the rain rate between relights.
  if (raining && state.track) state.track.setRainFog(state, rainFog);

  // VIEW-19: every car's rain light (era rule, the engine's tyre or water, pit limiter by era and the
  // engine's pit phase, harvesting) and its wet paint from the engine's wetness of the line
  // (engine/weather wetnessOfDepth), on the race clock.
  const lineMm = frameWeather.waterMm?.line ?? 0;
  const carWetness = Number.isFinite(weather?.wetness) ? weather.wetness : frameWeather.source === "none" ? 0 : wetnessOfDepth(lineMm);
  const paint = wetPaintFor(carWetness);
  const lightTau = tau ?? state.viewTime ?? 0;
  state.detail?.update(lightTau, carWetness, wetLook, camera);
  state.flood?.setSurface(carWetness, lightTau);
  items.forEach((item) => {
    const entry = state.carObjects.get(item.car.id);
    if (!entry || !entry.object.visible) return;
    const pose = item.pose;
    if (entry.rainLights) {
      if (entry.lightPhase === undefined) entry.lightPhase = flashPhaseOf(seed ?? state.camState.seed ?? 0, item.car.id);
      entry.rainLights.set(
        rainLightLevel({
          year,
          compound: pose.compound ?? item.car.tyre ?? item.car.compound ?? null,
          waterMm: frameWeather.surface && Number.isFinite(pose.progress)
            ? waterAt(frameWeather.surface, pose.progress, (pose.lateral || 0) / frameWeather.surface.halfM)
            : frameWeather.source === "none" ? null : lineMm,
          rainMmH: localRainOf(frameWeather, pose.progress),
          // Review 3: the engine's phase (LIMITER, BOX_APPROACH, RELEASE), never inPit: no flash on the entry road.
          pitPhase: pose.inPit && !pose.garage && !pose.parked ? pitPhaseOf(pose) : null,
          pitLimitKmh: state.pitLimitKmh,
          harvesting: harvestingOf(pose),
          tau: lightTau,
          phase: entry.lightPhase,
        }),
      );
    }
    // Each new LOD can bring a different front wing and paint material.
    const loaded = entry.object.userData.loaded ?? 0;
    if (loaded !== entry.paintLoaded) {
      state.wetPaint.trackCar(entry.object);
      entry.paintLoaded = loaded;
    }
  });
  // Bake the first race environment once, with the live cloud field.
  // This replaces the studio PMREM and avoids its flash on the grid.
  if (!state.envTarget && state.lightRig) {
    if (focus) updateCloudSky(state, focus, lightTau, frameWeather);
    state.envTarget = state.envBaker.bake(state.lightRig, state);
    state.scene.environment = state.envTarget.texture;
    state.envKey = envKeyOf(state.lightRig);
  }
  // Review 2: the wetness reaches the shader through each paint's explicit envMap (lighting/wetCar.js).
  state.wetPaint.update(paint, { map: state.scene.environment, intensity: state.scene.environmentIntensity });

  // Camera.
  if (focus) {
    const cam = state.cam;
    const inGarage = focus.item?.pose?.garage && mode !== "heli";
    const subjectId = focus.item?.car?.id ?? null;
    const lensDt = simDt > 0 || tau === 0 ? dt : 0;
    if (state.lensMode !== mode || state.lensSubject !== subjectId) {
      state.camState = {};
      state.lensSubject = subjectId;
      state.lensMode = mode;
      state.onAir = null;
    }
    // CAM-2: the zone cameras are drawn with the race seed (the circuit and year when the live view
    // gives none), and the TV frame opens for two when the focused car is racing a rival.
    state.camState.seed = seed ?? seedOf(`${circuit.splineId ?? circuit.id ?? ""}|${year ?? ""}`);
    // CAM-C1 (VIEW-03, VIEW-12): the lenses are horizontal (made vertical for this canvas), the
    // onboard lens is the season's, and the helicopter swings round on the race clock.
    state.camState.aspect = camera.aspect;
    state.camState.year = Number.isFinite(year) ? year : null;
    state.camState.simDt = simDt;
    if (mode === "tv") {
      const rival = tvRival(ordered, focus.item?.car?.id, state.carObjects);
      focus.rival = rival ? { x: rival.object.position.x, z: rival.object.position.z } : null;
    }
    const world = state.heightAt ? { heightAt: state.heightAt, field: state.field, startScene: state.assetScene } : null;
    // CAM-3 pit-sequence / garage exit: on TV (not on a camera the viewer picked, not in a replay)
    // the stop of the car on air is told with the pit cameras, on the race clock (RNF-05).
    const subjectPose = focus.item?.pose;
    let seqCam = null;
    if (mode === "tv" && !replayed && !lockCam) {
      const was = state.pitSeq;
      state.pitSeq = stepSequence(was, { carId: subjectId, pose: subjectPose, tau: tau ?? state.viewTime ?? 0, seed: state.camState.seed, etaSec: etaToBox(subjectPose) });
      if (state.pitBox && state.pitBox.carId !== subjectId) state.pitBox = null;
      const box = subjectPose ? stopBoxOf(circuit, focus.item.car, subjectPose) : null;
      if (box) state.pitBox = { ...box, carId: subjectId };
      else if (!subjectPose?.inPit && !state.pitSeq.active) state.pitBox = null;
      if (state.pitSeq.active) seqCam = state.pitSeq.cam;
      // Out of the sequence the trackside director chooses afresh (and cuts).
      else if (was?.active) state.camState.tvCam = null;
    } else {
      state.pitSeq = null;
      // A replay of a stop: the same pit cameras, on the box of the car it shows.
      if (replayed?.angle.kind === "pit") {
        seqCam = replayed.angle.cam;
        const box = subjectPose ? stopBoxOf(circuit, focus.item.car, subjectPose) : null;
        if (box) state.pitBox = { ...box, carId: subjectId };
        else if (state.pitBox?.carId !== subjectId) state.pitBox = null;
      }
    }
    state.camState.lockCam = lockCam;
    // CAM-4 start-finish-scripts and onboard-inserts: on TV (not on a camera the viewer picked, not in
    // a replay) the director's script or insert shot (`director`, the directorState result) takes the air.
    const scripted = mode === "tv" && !replayed && !lockCam && director && (director.shotKind === "script" || director.shotKind === "insert") && director.cameraId ? director : null;
    let scriptShotOn = null;
    let scriptBus = null;
    let scriptRigCam = null;
    // A script shot drawn from its camera (also to keep one on air a little longer: TV pacing below).
    const drawScript = (id, kind, rigCam = null) => {
      if (kind === "script") return scriptShot(id, focus, circuit, { gridCount: cars.length, world, aspect: camera.aspect });
      if (kind === "onboard" || kind === "chase" || kind === "heli") return frame(id, focus, circuit, state.rig, state.camState, lensDt, world);
      if (kind === "rig" && rigCam) {
        state.camState.lockCam = rigCam;
        const drawn = frame("tv", focus, circuit, state.rig, state.camState, lensDt, world);
        state.camState.lockCam = lockCam;
        return drawn;
      }
      return null;
    };
    if (!scripted || inGarage || scripted.camType !== "rig") state.camState.scriptTower = null;
    if (scripted && !inGarage) {
      const id = scripted.cameraId;
      const kind = scripted.camType;
      if (kind === "rig") {
        // Keep the selected tower for this script beat. Re-selecting the
        // nearest one per frame fought the occlusion substitute (A-B-A-B).
        scriptRigCam = scriptTower(state.camState, state.rig, id, focus);
      }
      scriptShotOn = drawScript(id, kind, scriptRigCam);
      if (scriptShotOn && scriptRigCam) scriptBus = { id: scriptRigCam.id, kind: scriptRigCam.type };
      if (scriptShotOn && !scriptBus) scriptBus = { id, kind: kind === "script" ? "script" : kind === "onboard" ? "onboard" : kind };
    }
    // CAM-5 sc-pose-from-sim: the safety car sent out (directorState shotKind "sc", broadcast.json
    // sequences.scDeploy) is filmed from its pit camera - by the chase camera when it is too far from
    // it (scView.pitCamMaxM) - then chased and flown over; the shot frames the safety car, not a car.
    let scBus = null;
    // A safety-car shot from its camera (CAM-5), or null when the safety car is not to be seen.
    const drawSc = (cam, camType) => {
      const scFocus = state.scFocus;
      if (!scFocus) return null;
      let shotSc = null;
      let used = null;
      if (camType === "pit") {
        shotSc = pitShot(cam, scFocus, circuit, state.pitRig || [], null, world);
        if (shotSc && Math.hypot(shotSc.pos.x - scFocus.x, shotSc.pos.z - scFocus.z) > SC_VIEW.pitCamMaxM) shotSc = null;
        if (shotSc) used = { id: cam, kind: "pit" };
      } else if (cam === "heli" || cam === "chase") {
        shotSc = frame(cam, scFocus, circuit, state.rig, state.camState, lensDt, world);
        used = { id: cam, kind: cam };
      }
      if (!shotSc) {
        shotSc = frame("chase", scFocus, circuit, state.rig, state.camState, lensDt, world);
        used = { id: "chase", kind: "chase" };
      }
      return { shot: shotSc, bus: { ...used, subject: "safetyCar" } };
    };
    if (!scriptShotOn && mode === "tv" && !replayed && !lockCam && !inGarage && director?.shotKind === "sc" && director.scShot && state.scFocus) {
      const sc = drawSc(director.scShot.cam, director.camType);
      scriptShotOn = sc.shot;
      scBus = sc.bus;
      scriptBus = scBus;
    }
    // INC-6 (INCIDENTS.md §5 «Realización»; RF-3D-04, RF-SIM-10): the director's incident sequence (shotKind
    // "incident", components/director/incidentSequence.js) - the car of the incident is the focus. Live (and while its
    // replay is asked for): the trackside camera the director named, else the zone TV chooses afresh for the new
    // subject (as after a script); garage: the garage camera of pitRig on the box of the car's team (teamBoxOf).
    let incidentDraw = null;
    const incidentOn = !scriptShotOn && mode === "tv" && !replayed && !lockCam && !inGarage && director?.shotKind === "incident" && director.incidentShot ? director.incidentShot : null;
    if (incidentOn) {
      if (incidentOn.phase === "garage") {
        const box = teamBoxOf(circuit, focus.item?.car);
        const garageShotOn = box ? pitShot(incidentOn.cam || "garage", focus, circuit, state.pitRig || [], box, world) : null;
        if (garageShotOn) {
          incidentDraw = { type: "incident", phase: "garage", cam: incidentOn.cam || "garage", box, key: `incident:${incidentOn.key}:garage` };
          scriptShotOn = garageShotOn;
          scriptBus = { id: incidentDraw.cam, kind: "pit" };
        }
      } else {
        if (state.lastIncidentKey !== incidentOn.key) state.camState.tvCam = null;
        const rigCam = director.cameraId ? state.rig.find((cam) => cam.id === director.cameraId) || null : null;
        incidentDraw = { type: "incident", phase: "live", rigCam, key: `incident:${incidentOn.key}:live` };
        if (rigCam) {
          state.camState.lockCam = rigCam;
          scriptShotOn = frame("tv", focus, circuit, state.rig, state.camState, lensDt, world);
          state.camState.lockCam = lockCam;
          scriptBus = { id: rigCam.id, kind: rigCam.type };
        }
      }
    }
    state.lastIncidentKey = incidentOn?.key ?? null;
    let scriptKey = scriptShotOn ? (incidentDraw ? incidentDraw.key : `${scBus ? `sc:${scBus.id}` : scripted.cameraId}|${scBus ? "safetyCar" : focus.item?.car?.id ?? ""}`) : null;
    if (scriptShotOn && state.lastScriptKey !== scriptKey) scriptShotOn.snap = true;
    // start-procedure.md §3: once per circuit, with the mesh and its height field loaded and the head-on start on air,
    // the procedural gantry steps towards the camera until no piece of the mesh's own structure at the line (Albert
    // Park's gantry) hides its lights (gantryShiftFor), and the shot is framed again on the moved lights.
    if (scriptShotOn?.startEnd && state.assetScene && state.field && state.assetGantry && !state.gantryShiftDone) {
      state.gantryShiftDone = true;
      const { hits, line, shift, drop } = gantryCorrection(circuit, scriptShotOn.pos, state.assetScene, state.heightAt);
      if (state.host) state.host.dataset.gantryHits = JSON.stringify(hits.map((h) => [Math.round(h.light * 10) / 10, h.hit === null ? null : Math.round(h.hit * 10) / 10]));
      if (shift > 0 || drop > 0) {
        setGantryShift(circuit, shift, drop);
        state.assetGantry.position.x += Math.cos(line.heading) * shift;
        state.assetGantry.position.z += Math.sin(line.heading) * shift;
        state.assetGantry.position.y -= drop;
        // Moved onto the mesh's own structure: its lights only, on the mesh's beam (no second beam and posts).
        if (shift > 0) state.assetGantry.children.forEach((child) => {
          if (child.userData.gantryFrame) child.visible = false;
        });
        scriptShotOn = drawScript(scripted.cameraId, "script") || scriptShotOn;
        scriptShotOn.snap = true;
      }
    }
    // QA (start-procedure.md §3): where the head-on start stands and whether it found a spot clear of the mesh.
    if (state.host && scriptShotOn?.startEnd) state.host.dataset.startEnd = JSON.stringify({ ...scriptShotOn.startEnd, fov: Math.round(scriptShotOn.fov * 100) / 100, mesh: Boolean(world?.field) });
    // Out of a script the trackside director chooses afresh (and cuts).
    if (!scriptShotOn && state.lastScriptKey) state.camState.tvCam = null;
    state.lastScriptKey = scriptKey;
    // TV pacing (broadcast.json zonesPolicy.pacing.events, three/cutPacing.js; RF-3D-04, RF-CMD-04): the
    // pit sequence and the scripts run on the race clock (RNF-05), so at x4 their 1.5 s shots lasted
    // 0.4 s on screen. The switches between the trackside TV, the pit sequence and the scripts are paced
    // in wall-clock seconds: the shot on air stays until it has had events.minShotSec (the trackside TV:
    // its own shot clock) and is drawn again meanwhile; the start, the flag and the safety car (events.top)
    // cut at once, one per cooldownSec. A shot that cannot be drawn any more is left at once.
    let pacedSnap = false;
    if (mode === "tv" && !replayed && !lockCam) {
      const scriptClass = scBus ? "sc" : scripted?.script?.name === "start" ? "start" : scripted?.script?.name === "finish" ? "finish" : "script";
      const want = inGarage
        ? { key: "garage", kind: "garage", holdable: false, draw: { type: "garage" } }
        : incidentDraw
          ? { key: incidentDraw.key, kind: "incident", draw: incidentDraw }
        : scriptShotOn
          ? { key: `script:${scriptKey}`, kind: scriptClass, draw: scBus ? { type: "sc", cam: scBus.id, camType: scBus.kind, key: scriptKey } : { type: "script", id: scripted.cameraId, kind: scripted.camType, rigCam: scriptRigCam, bus: scriptBus, key: scriptKey } }
          : seqCam
            ? { key: `pit:${seqCam}`, kind: "pit", draw: { type: "pit", cam: seqCam } }
            : { key: "tv", kind: "tv", draw: { type: "tv" } };
      state.wallSec = (state.wallSec || 0) + lensDt;
      const was = state.onAir || null;
      // The garage (a car parked in it) is no switch to wait for: it is taken at once.
      let paced = want.kind === "garage" ? { key: want.key, kind: want.kind, since: state.wallSec, lastTopAt: was?.lastTopAt ?? -Infinity, held: false, holdable: false } : paceCut(was, { key: want.key, kind: want.kind, now: state.wallSec, top: isTopCut(want.kind) && was?.kind !== want.kind, punctual: want.kind === "pit" && (want.key === "pit:garage" || simDt < dt * broadcast.zonesPolicy.fastForward.enterX), holdable: want.holdable !== false, age: was?.key === "tv" ? state.camState.shotSec : null });
      let draw = want.draw;
      if (paced.held) {
        const d = was.draw;
        let kept = null;
        if (d.type === "tv") kept = { shot: null, bus: null, sc: null, seq: null, key: null };
        else if (d.type === "pit") kept = { shot: null, bus: null, sc: null, seq: d.cam, key: null };
        else if (d.type === "script") {
          const drawn = drawScript(d.id, d.kind, d.rigCam);
          kept = drawn ? { shot: drawn, bus: d.bus, sc: null, seq: null, key: d.key } : null;
        } else if (d.type === "sc") {
          const drawn = drawSc(d.cam, d.camType);
          kept = drawn ? { shot: drawn.shot, bus: drawn.bus, sc: drawn.bus, seq: null, key: d.key } : null;
        } else if (d.type === "incident") {
          // INC-6: a held incident shot - the garage again on its box, or the trackside camera it was on (the zone TV
          // when the director named none: as a held TV shot).
          if (d.phase === "garage") {
            const drawn = pitShot(d.cam, focus, circuit, state.pitRig || [], d.box, world);
            kept = drawn ? { shot: drawn, bus: { id: d.cam, kind: "pit" }, sc: null, seq: null, key: d.key } : null;
          } else if (d.rigCam) {
            state.camState.lockCam = d.rigCam;
            const drawn = frame("tv", focus, circuit, state.rig, state.camState, lensDt, world);
            state.camState.lockCam = lockCam;
            kept = drawn ? { shot: drawn, bus: { id: d.rigCam.id, kind: d.rigCam.type }, sc: null, seq: null, key: d.key } : null;
          } else kept = { shot: null, bus: null, sc: null, seq: null, key: null };
        }
        if (kept) {
          scriptShotOn = kept.shot;
          scriptBus = kept.bus;
          scBus = kept.sc;
          seqCam = kept.seq;
          scriptKey = kept.key;
          draw = d;
        } else paced = { ...paced, key: want.key, kind: want.kind, since: state.wallSec, held: false, holdable: want.holdable !== false };
      }
      if (!paced.held && was && was.key !== paced.key && paced.key !== "tv") pacedSnap = true;
      state.onAir = { ...paced, draw };
    } else state.onAir = null;
    let shot = null;
    if (inGarage) shot = garageShot(focus);
    else if (scriptShotOn) shot = scriptShotOn;
    else if (seqCam === "chase") shot = frame("chase", focus, circuit, state.rig, state.camState, lensDt, world);
    else if (seqCam === "lane") {
      // The camera that goes with the car along the lane, on a clock that stands still with the race.
      state.laneClock = (state.laneClock || 0) + Math.min(dt, simDt);
      const laneFor = `${subjectId}|${replayed ? replayed.angle.from : "live"}`;
      if (state.laneFor !== laneFor) state.laneCam = null;
      state.laneFor = laneFor;
      const lane = laneShot(state.laneCam, { focus, pose: subjectPose, circuit, world, tau: state.laneClock });
      state.laneCam = lane.state;
      shot = lane.shot || frame("chase", focus, circuit, state.rig, state.camState, lensDt, world);
      if (lane.state && lane.state.n !== state.laneShotN) shot.snap = true;
      state.laneShotN = lane.state?.n;
    } else if (seqCam) shot = pitShot(seqCam, focus, circuit, state.pitRig || [], state.pitBox, world);
    if (shot && seqCam && state.lastSeqCam !== seqCam) shot.snap = true;
    state.lastSeqCam = seqCam;
    if (seqCam !== "lane") state.laneCam = null;
    if (!shot) shot = frame(mode, focus, circuit, state.rig, state.camState, lensDt, world);
    if (pacedSnap) shot.snap = true;
    if (!replayed) state.lastReplayKey = null;
    if (replayed && state.lastReplayKey !== `${plan.at}|${replayed.angle.from}`) {
      shot.snap = true;
      state.lastReplayKey = `${plan.at}|${replayed.angle.from}`;
    }
    // On a real circuit the road climbs and falls: a shot framed on the flat plane follows the car's height.
    if (focus.y && !shot.abs) {
      shot.pos = shot.pos.clone();
      shot.look = shot.look.clone();
      shot.pos.y += focus.y;
      shot.look.y += focus.y;
    }
    // RF-3D-04 QA: every cut (the shot on air changes: another script shot, pit shot, tower or mode) counted
    // on the host with the shot's kind, for tests and captures (an onboard snapped every frame is not a cut).
    if (state.host) {
      const cs = state.camState;
      const tvCam = cs.tvCam;
      const fallback = `${mode}:fallback:${cs.fallbackKey ?? "-"}${cs.fallbackCovered ? ":covered" : ""}${cs.fastForward ? ":ff" : ""}`;
      const label = scriptKey ? `script:${scriptKey.split("|")[0]}` : seqCam ? `pit:${seqCam}` : tvCam && mode === "tv" ? `tv:${tvCam.type}${cs.fastForward ? ":ff" : ""}` : cs.fallback && mode === "tv" ? fallback : mode;
      // The same camera with only the fast-forward tag changed (the speed crossed fastForward.enterX) is
      // no cut on screen: the key leaves the tag out.
      const key = `${label.replace(/:ff$/, "")}|${scriptKey ? shot.cameraId ?? "" : seqCam === "lane" ? state.laneCam?.n : tvCam?.id ?? ""}`;
      if (key !== state.cutKey) {
        state.cutKey = key;
        state.cuts = (state.cuts || 0) + 1;
        state.host.dataset.cuts = String(state.cuts);
        state.host.dataset.shot = label;
        // Why the trackside director left its last tower (cameras.js frame state.cutWhy), for QA.
        state.host.dataset.cutWhy = cs.cutWhy ?? "";
        cs.cutWhy = null;
      }
    }
    const target = scBus ? state.scFocus : focus;
    const lensKey = [mode, scBus ? "safetyCar" : subjectId, inGarage ? "garage" : scriptKey ?? seqCam ?? "",
      shot.cameraId ?? "", shot.boom ? "boom" : "", state.lastReplayKey ?? "", camera.aspect].join("|");
    camera.fov = presentShot(cam, shot, target, lensKey, simDt);
    camera.near = shot.near ?? 0.3;
    camera.updateProjectionMatrix();
    camera.position.copy(cam.pos);
    // A little vibration on the onboard cameras, as the real ones have: seeded noise on the race
    // clock (the view's own time when there is none), never Math.random (RNF-05).
    state.viewTime = (state.viewTime || 0) + dt;
    const mount = !inGarage && scriptBus?.kind === "onboard" ? onboardFor(scriptBus.id) : !inGarage && !scriptBus && onboard ? onboardFor(mode) : null;
    // Hold the filter through a pause; avoid amplitude jumps on alternating short/long frames.
    if (simDt > 0) state.shakeStep = state.shakeStep == null ? simDt : state.shakeStep + (simDt - state.shakeStep) * smooth(cameraData.follow.chase.lag);
    const shakeSeed = seedOf(`${focus.item?.car?.id ?? ""}|${mode}`);
    const rider = mount && !seqCam ? focus.entry : null;
    // RF-3D-04: an onboard from the driver's own eyes (driver-figure.json hideOwnHeadOnboards) does not see
    // the inside of his helmet - that car's head is hidden for this camera only, and shown again after.
    const eyeCam = rider ? (scriptBus?.kind === "onboard" ? scriptBus.id : mode) : null;
    const headless = eyeCam && hidesOwnHead(eyeCam) ? rider.object : null;
    if (state.headless !== headless) {
      if (state.headless) setOwnHeadHidden(state.headless, false);
      if (headless) setOwnHeadHidden(headless, true);
      state.headless = headless;
    }
    if (rider) {
      // CAM-C2 (VIEW-04): the onboard is a child of the car - it turns with the chassis' own pitch
      // and roll (the body motion the engine gives the pose, as the car's group is drawn) - and its
      // shake turns the lens by angle, seeded on the race clock; a kerb (three/audio/kerbs.js, on
      // the engine's line + lateral) and a bumpy road (heightAt) make it bounce more.
      let wobble = null;
      let lift = 0;
      if (angularShake(mount.shake)) {
        const pose = focus.item?.pose || {};
        const offAxis = Number.isFinite(pose.lateral) ? (pose.lineOffset ?? 0) + pose.lateral : NaN;
        const kerb = onKerb(kerbZonesFor(circuit), focus.share, offAxis, cameraData.shakeModel.kerbReachM);
        const rough = roadRoughness(state.heightAt, focus.share, circuit.length);
        wobble = onboardWobble(mount.shake, { speed: focus.speed || 0, tSec: tau ?? state.viewTime, seed: shakeSeed, kerb, rough, step: state.shakeStep ?? 0 });
      } else if (mount.shake) lift = shakeOffset(mount.shake, focus.speed || 0, tau ?? state.viewTime, shakeSeed, state.shakeStep ?? 0);
      const placed = carBodyFrame(cam.pos, cam.look, rider.object.position, { yaw: rider.yaw, pitch: rider.pitch || 0, roll: rider.object.rotation.x }, wobble);
      placed.pos.y += lift;
      placed.look.y += lift;
      camera.position.copy(placed.pos);
      camera.up.copy(placed.up);
      camera.lookAt(placed.look);
    } else {
      camera.up.set(0, 1, 0);
      if (mount?.shake) camera.position.y += shakeOffset(mount.shake, focus.speed || 0, tau ?? state.viewTime, shakeSeed, state.shakeStep ?? 0);
      camera.lookAt(cam.look);
    }
    // Development QA (start-procedure.md §2): window.__ocDebugCam = { pos: [x, y, z], look: [x, y, z], fov, up: [x, y, z] }
    // overrides the camera, and window.__ocView reads the drawn cars (never in a production build).
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
      window.__ocView = { cars: state.carObjects, circuit, heightAt: state.heightAt, safetyCar: state.safetyCar, camera, field: state.field, pitRig: state.pitRig, shotOf: () => state.host?.dataset.shot ?? "", focusId: focus.item?.car?.id ?? null };
      const debug = window.__ocDebugCam;
      if (debug) {
        camera.position.set(...debug.pos);
        camera.up.set(...(debug.up || [0, 1, 0]));
        camera.lookAt(...debug.look);
        if (debug.fov) camera.fov = debug.fov;
        camera.updateProjectionMatrix();
      }
    }
    // Development only (RF-3D-04 QA, docs/manager/TV-DIRECTOR.md §7): with window.__ocTvProbe set, every
    // probe.every frames on TV the followed car is measured on screen (its length in px) and a ray from the
    // lens to it is cast against the circuit's mesh; the counts let a browser check say how often the TV
    // shows a speck or a fence instead of the car.
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined" && window.__ocTvProbe && mode === "tv" && !replayed && state.assetScene) {
      const probe = window.__ocTvProbe;
      probe.tick = (probe.tick || 0) + 1;
      if (probe.tick % (probe.every || 20) === 0) {
        const target = new THREE.Vector3(focus.x, (focus.y || 0) + 0.6, focus.z);
        const d = camera.position.distanceTo(target);
        const hfov = 2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
        const px = (5.6 / (2 * Math.max(1, d) * Math.tan(hfov / 2))) * (state.renderer.domElement.clientWidth || 1);
        const ray = new THREE.Raycaster(camera.position.clone(), target.clone().sub(camera.position).normalize(), 0.5, Math.max(0.5, d - 3));
        const blocked = ray.intersectObject(state.assetScene, true).length > 0;
        const shotKey = `${state.host?.dataset.shot || ""}|${state.camState?.tvCam?.id ?? ""}`;
        probe.frames = (probe.frames || 0) + 1;
        if (blocked) probe.occluded = (probe.occluded || 0) + 1;
        // How often the height field (what the director decides with) disagrees with the mesh.
        if (blocked && state.field && state.field.sight({ x: camera.position.x, y: camera.position.y, z: camera.position.z }, { x: target.x, y: target.y, z: target.z })) probe.fieldMissed = (probe.fieldMissed || 0) + 1;
        if (state.camState?.fastForward) probe.ffFrames = (probe.ffFrames || 0) + 1;
        if (px < (probe.minPx || 24)) probe.small = (probe.small || 0) + 1;
        if (blocked || px < (probe.minPx || 24)) {
          probe.bad = probe.bad || {};
          probe.bad[shotKey] = (probe.bad[shotKey] || 0) + 1;
        }
      }
    }
    // The camera on air, for whoever listens (the TV sound, AUD-2).
    if (cameraBus) {
      // A TV shot no tower can take is flown by the helicopter (cameras.js frame).
      const fallback = mode === "tv" && !inGarage && !seqCam && !scriptBus && state.camState.fallback;
      const tv = mode === "tv" && !inGarage && !seqCam && !scriptBus && !fallback ? state.camState.tvCam : null;
      // A pit-sequence shot is named by its pit camera (kind "pit"), the chase shot of a garage exit as the chase camera.
      const pit = !inGarage && !scriptBus && seqCam ? seqCam : null;
      // A script or insert shot (CAM-4) by its own camera: kind "script", "onboard", "chase", "heli" or the trackside type.
      const scriptOn = !inGarage ? scriptBus : null;
      cameraBus.current = {
        id: inGarage ? "garage" : scriptOn ? scriptOn.id : pit ?? (fallback ? "heli" : tv?.id ?? mode),
        kind: inGarage ? "garage" : scriptOn ? scriptOn.kind : pit ? (pit === "chase" ? "chase" : "pit") : fallback ? "heli" : tv ? tv.type : onboard ? "onboard" : mode,
        mode,
        replay: Boolean(replayed),
        // CAM-5: on the safety car's deployment shots the subject is the safety car.
        subjectId: scriptOn?.subject === "safetyCar" ? "safetyCar" : focus.item?.car?.id ?? null,
        position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
        target: { x: cam.look.x, y: cam.look.y, z: cam.look.z },
        fov: camera.fov,
      };
    }
    const base = focus.y || 0;
    // VIEW-06: the light comes from where the sun is (sky.js), the shadow camera still around the car on air.
    // VIEW-19: the rig's key light (sun or floodlights) casts the shadow, its fill comes from the other.
    const lightRig = state.lightRig;
    if (lightRig) {
      const d = lightRig.key.dir;
      state.sun.position.set(focus.x + d.x * SUN_DISTANCE, base + d.y * SUN_DISTANCE, focus.z + d.z * SUN_DISTANCE);
      const f = lightRig.fill.dir;
      state.fill.position.set(focus.x + f.x * SUN_DISTANCE, base + f.y * SUN_DISTANCE, focus.z + f.z * SUN_DISTANCE);
      state.fill.target.position.set(focus.x, base, focus.z);
      // Clouds drifting over the sun on the car on air (lighting/cloudShadow.js, seeded, race clock): the
      // normalised mask (mean 1 over Kasten–Czeplak), followed in time so a cut does not jump (review 7).
      const target = updateCloudSky(state, focus, tau ?? state.viewTime ?? 0, frameWeather);
      state.sunLit = smoothCloudLight(state.sunLit, target, simDt);
      const lit = keyFillIntensitiesOf(lightRig, state.sunLit);
      state.sun.intensity = lit.key;
      state.fill.intensity = lit.fill;
    } else state.sun.position.set(focus.x + 60, base + 120, focus.z + 40);
    state.sun.target.position.set(focus.x, base, focus.z);
    if (state.dome) state.dome.position.copy(camera.position);
    state.nightDome.mesh.position.copy(camera.position);
    // crowds (RF-3D-04, RNF-02): each stand's excitement from the race log on the race clock, the figures' LOD by the
    // camera, and the levels shared with the sound (three/crowd/registry.js).
    // Development only (browser checks of the crowd, Playwright): a fixed camera and the crowd's numbers.
    if (process.env.NODE_ENV === "development" && typeof window !== "undefined") {
      const fixed = window.__ocCamOverride;
      if (fixed && fixed.pos && fixed.look) {
        camera.position.set(fixed.pos.x, fixed.pos.y, fixed.pos.z);
        camera.lookAt(fixed.look.x, fixed.look.y, fixed.look.z);
        if (Number.isFinite(fixed.fov) && camera.fov !== fixed.fov) {
          camera.fov = fixed.fov;
          camera.updateProjectionMatrix();
        }
        camera.updateMatrixWorld();
      }
      if (state.crowd) {
        window.__ocCrowd = { stats: state.crowd.stats, stands: state.crowd.stands, levels: state.crowdShared ? state.crowdShared.levels : null };
        state.crowd.group.visible = !window.__ocCrowdOff;
      }
    }
    if (state.crowd) {
      const crowdProps = props.crowd || {};
      state.crowdItems = items;
      if (!state.crowdPositionOf) {
        state.crowdPositionOf = (id) => {
          const found = (state.crowdItems || []).find((item) => item.car.id === id);
          return found && found.pose && !found.pose.gone ? { x: found.pose.x, z: found.pose.y } : null;
        };
      }
      const crowdStep = state.crowd.update({ camera, dt, simDt: tau !== null ? simDt : dt, tau: replayed ? null : tau, events: crowdProps.events || [], positionOf: state.crowdPositionOf, lightsOut: Boolean(crowdProps.lightsOut), lastLap: Boolean(crowdProps.lastLap) });
      const shared = state.crowdShared;
      if (crowdStep && shared && shared.levels.length === crowdStep.levels.length) {
        shared.levels.set(crowdStep.levels);
        shared.leave = crowdStep.leave;
        shared.cheer = crowdStep.cheer;
      }
    }
    // The floodlights' point lights on the towers nearest the car on air.
    state.flood?.focus(focus, state.carObjects, boxSpecFor(year));
    // VIEW-05 / VIEW-06: grade, onboard blur with the car on air masked, auto exposure on the race clock.
    if (state.post) {
      const cloud = state.look ? state.look.cloud : raining ? 1 : 0;
      let blur = blurParams({ speedMps: 0, quality: state.quality });
      let maskTexture = null;
      if (state.post.passes?.motionBlur) {
        if (rider) blur = blurParams({ speedMps: focus.speed || 0, yawRate: focus.turn || 0, aspect: camera.aspect, quality: state.quality });
        // Link the mask during the first frame under the loading screen.
        // On a dry TV grid the first onboard cut would otherwise pay for
        // both the mask material and the blur shader at racing speed.
        if (blur.enabled || primeOnboard) {
          if (!state.mask) {
            const size = state.renderer.getSize(new THREE.Vector2());
            state.mask = { target: new THREE.WebGLRenderTarget(Math.max(1, Math.round(size.x / 2)), Math.max(1, Math.round(size.y / 2))), material: new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false }) };
          }
          renderMask(THREE, state.renderer, state.scene, camera, state.mask.target, state.mask.material, focus.entry.object);
          maskTexture = state.mask.target.texture;
        }
      }
      // VIEW-07: drops on the lens of an onboard only - the rain's and the spray of the car just ahead.
      let lens = [];
      if (rider && state.post.passes?.lens) {
        const subject = focus.item?.car?.id;
        const k = ordered.findIndex((item) => item.car.id === subject);
        const ahead = k > 0 ? ordered[k - 1] : null;
        const aheadEntry = ahead ? state.carObjects.get(ahead.car.id) : null;
        const aheadLevel = ahead ? sprayIntensityOf(carSprayOf({ car: ahead.car, pose: ahead.pose, index: cars.findIndex((c) => c.car.id === ahead.car.id), spray: sprayGiven, frame: frameWeather, year }), aheadEntry?.speed || 0) : 0;
        const sprayAhead = ahead ? sprayAheadOf(aheadLevel, ahead.metres - ordered[k].metres) : 0;
        lens = lensDrops({ radar: frameWeather.radar, heading: focus.heading, seed: seedFor("lens", seed ?? state.camState.seed ?? 0, subject ?? ""), t: tau ?? state.viewTime, rainRate: raining ? frameWeather.rainRate : 0, sprayAhead, speedMps: focus.speed || 0, cameraKind: "onboard" });
      }
      // VIEW-19: the grade of the moment (day, dusk, night, rain profiles) and the rig's bloom.
      const grade = lightRig ? gradeFor({ cloud, profile: lightRig.grade }) : gradeFor(cloud);
      state.post.update({ grade, blur, maskTexture, primeOnboard, lens: { drops: lens, aspect: camera.aspect }, bloom: lightRig ? lightRig.bloom : { enabled: false, strength: 0, threshold: 1, radius: 0 } });
      if (state.qualityLevel?.autoExposure) {
        // A cut keeps the previous shot's exposure (cutExposure); the meter reads the last drawn frame.
        const shotKey = cameraBus?.current?.id ?? mode;
        if (state.shotKey !== shotKey) {
          state.exposure = cutExposure(state.exposure);
          state.shotKey = shotKey;
        }
        const measured = state.post.luminance?.();
        if (measured !== null && measured !== undefined) state.sceneLum = sceneLuminanceFrom(measured, state.exposure);
        // VIEW-19: the key of the moment (lighting.exposureKey: lower at night).
        if (Number.isFinite(state.sceneLum)) state.exposure = stepExposure(state.exposure, state.sceneLum, tau !== null ? simDt : dt, undefined, lightRig?.exposureKey);
        state.renderer.toneMappingExposure = exposureMultiplier(state.exposure);
      }
    }
    // VIEW-07: the rain streaks, as many as the rain rate asks for, from the race seed and clock (RNF-05).
    const streaks = raining ? Math.min(state.streakCapacity, streakCountFor(frameWeather.rainRate, state.quality)) : 0;
    state.rain.visible = streaks > 0;
    if (streaks > 0) {
      const streakSeed = seedFor("streaks", seed ?? state.camState.seed ?? 0);
      streakPositions({ radar: frameWeather.radar, heading: focus.heading, speedMps: rider ? focus.speed : 0,
        rainRate: frameWeather.rainRate, colors: state.rain.geometry.attributes.color.array, seed: streakSeed, t: tau ?? state.viewTime, count: streaks, centre: { x: camera.position.x, y: camera.position.y, z: camera.position.z }, out: state.drops });
      state.rain.geometry.setDrawRange(0, streaks * 2);
      state.rain.geometry.attributes.position.needsUpdate = true;
      state.rain.geometry.attributes.color.needsUpdate = true;
    }
  }

  // GS-10 / VIEW-07: every car's spray from the engine's figure, the trail along the track behind it.
  if (state.sprayLayer) {
    const seedText = seed ?? state.camState.seed ?? 0;
    const sprayCars = [];
    items.forEach((item, index) => {
      const entry = state.carObjects.get(item.car.id);
      const pose = item.pose;
      if (!entry || pose.gone || pose.inPit || !entry.object.visible) return;
      const level = carSprayOf({ car: item.car, pose, index, spray: sprayGiven, frame: frameWeather, year });
      if (!(level > 0)) return;
      if (entry.spraySeedKey !== seedText) {
        entry.spraySeed = spraySeedOf(seedText, item.car.id);
        entry.spraySeedKey = seedText;
      }
      const at = entry.object.position;
      const off = (pose.lineOffset ?? 0) + (pose.lateral ?? 0) + entry.lateral;
      const behind = Number.isFinite(pose.progress)
        ? (metres) => {
            const share = pose.progress - metres / length;
            const p = poseAt(circuit, share);
            return { x: p.x - Math.sin(p.heading) * off, z: p.y + Math.cos(p.heading) * off, y: state.heightAt ? state.heightAt(share) : at.y, heading: p.heading };
          }
        : null;
      const tailLight = entry.rainLights?.lit ? state.lightRig?.cityLights ?? 0 : 0;
      sprayCars.push({ tailLight, geom: carGeomOf(entry.object), progress: pose.progress, lateral: (pose.lateral ?? 0) + entry.lateral, seed: entry.spraySeed, x: at.x, y: at.y, z: at.z, heading: entry.yaw, speedMps: entry.speed || 0, spray: level, behind });
    });
    state.sprayLayer.update(sprayCars, { radar: frameWeather.radar, surface: frameWeather.surface, t: tau ?? state.viewTime ?? 0, camera });
  }

  // VIEW-18: sparks on the race clock, seeded by the race (three/fx/sparks.js); INCIDENTS INC-5: the smoke, the
  // debris and the marshals (three/fx/smoke.js, debris.js, three/marshals/marshals.js), all on the same clock.
  if (state.sparks && tau !== null) {
    const seedNow = seed ?? state.camState.seed ?? 0;
    const sparkCars = [];
    const smokeCars = [];
    items.forEach((item) => {
      const entry = state.carObjects.get(item.car.id);
      if (!entry || item.pose.gone || item.pose.inPit || !entry.object.visible) return;
      const pos = entry.object.position;
      const geom = carGeomOf(entry.object);
      const c = Math.cos(entry.yaw);
      const s = Math.sin(entry.yaw);
      // The punctured wheels' contact points (rim sparks).
      const rim = entry.damageLook && entry.damageLook.rimSparks.length
        ? entry.damageLook.rimSparks.map((w) => {
            const lx = w[0] === "f" ? geom.front : geom.rear;
            const lz = (w[1] === "r" ? 1 : -1) * (w[0] === "f" ? geom.frontHalf : geom.rearHalf);
            return { x: pos.x + c * lx - s * lz, y: pos.y, z: pos.z + s * lx + c * lz };
          })
        : null;
      sparkCars.push({
        key: item.car.id,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        heading: entry.yaw,
        speedMps: entry.speed || 0,
        brake: item.pose.brake,
        lonG: item.pose.lonG,
        rough: roadRoughness(state.heightAt, item.pose.progress, length),
        lockup: lockupOf(item.pose),
        rim,
      });
      const emitters = emittersOf(item.pose, entry.speed || 0);
      // The car's velocity over the ground (its drawn motion), for what the puffs inherit.
      const vx = entry.fxLast && simDt > 0 ? (pos.x - entry.fxLast.x) / simDt : 0;
      const vz = entry.fxLast && simDt > 0 ? (pos.z - entry.fxLast.z) / simDt : 0;
      entry.fxLast = { x: pos.x, z: pos.z };
      smokeCars.push({ key: item.car.id, x: pos.x, y: pos.y, z: pos.z, yaw: entry.yaw, speedMps: entry.speed || 0, vx: Math.abs(vx) < 120 ? vx : 0, vz: Math.abs(vz) < 120 ? vz : 0, geom, emitters });
    });
    state.sparks.update({ year, tau, seed: seedNow, cars: sparkCars });
    if (state.smoke) {
      smokeLightOf({ hemi: state.hemi, key: state.sun, fill: state.fill }, undefined, state.smokeLight);
      state.smoke.update({ tau, seed: seedNow, cars: smokeCars, light: state.smokeLight, wind: windOf(props.weather, seedNow), camera });
    }
    const incidentEvents = injectedEvents.length ? [...(props.incidents || []), ...injectedEvents] : props.incidents || [];
    const carAt = (id) => {
      const entry = state.carObjects.get(id);
      const item = items.find((it) => it.car.id === id);
      if (!entry || !item || item.pose.gone) return null;
      const p = entry.object.position;
      return { x: p.x, y: p.y, z: p.z, yaw: entry.yaw, colour: item.car.color, motion: item.pose.motion, retired: Boolean(item.pose.retired || item.pose.parked), fire: Boolean(item.pose.smoke && item.pose.smoke.kind === 4) };
    };
    const groundAt = (share, lat, gx, gz) => {
      const y = state.surfaceAt ? state.surfaceAt(share, lat) : state.heightAt ? state.heightAt(share) : 0;
      return state.field && Number.isFinite(gx) ? state.field.floorNear(gx, gz, y, 3) ?? y : y;
    };
    if (state.debris) {
      state.debris.update({
        tau,
        seed: seedNow,
        events: incidentEvents,
        circuit,
        poseAt: (share) => poseAt(circuit, share),
        groundAt: (share, lat, gx, gz) => groundAt(share, lat, gx, gz),
        carAt,
        partOf: (id, part) => partCopyOf(state, id, part),
        onImpact: (event, at) => {
          const speed = (Number.isFinite(event.speedKmh) ? event.speedKmh : 100) / 3.6;
          state.sparks.impact({ x: at.x, y: at.y, z: at.z, heading: at.heading, speedMps: speed, seed: seedFor("impact", seedNow, event.carId ?? "", event.t ?? event.at ?? 0) });
          state.smoke?.burst({ tau, seed: seedNow, key: `${event.carId}|${event.t ?? event.at}`, x: at.x, y: at.y, z: at.z, kind: "dust", count: SMOKE.impact.dustPuffs });
          state.smoke?.burst({ tau, seed: seedNow, key: `${event.carId}|${event.t ?? event.at}|t`, x: at.x, y: at.y, z: at.z, kind: "tyre", count: SMOKE.impact.tyrePuffs });
        },
      });
    }
    if (state.marshals) {
      state.marshals.update({ tau, events: incidentEvents, circuit, poseAt: (share) => poseAt(circuit, share), roomAt: (share) => roadRoomAt(circuit, share), groundAt, carAt, camera, windows: props.neutralWindows || [], heightAt: marshalHeightOf(state), blue: items.filter((item) => item.pose.blueFlag && !item.pose.gone && !item.pose.inPit).map((item) => item.pose.progress) });
    }
    if (state.wallTeams) {
      const running = items.filter((item) => !item.pose.gone && Number.isFinite(item.pose.progress));
      const first = running.slice().sort((a, b) => (flagged[a.car.id]?.pos ?? 9) - (flagged[b.car.id]?.pos ?? 9) || b.pose.progress - a.pose.progress).slice(0, 3);
      // The car the marshal and the photographers look at: the next one to the line, or the last one over it.
      const toLine = running.filter((item) => !item.pose.finished).map((item) => ({ id: item.car.id, left: 1 - frac01(item.pose.progress) })).sort((a, b) => a.left - b.left)[0];
      const roadOf = (share) => (state.heightAt ? state.heightAt(share) : 0);
      state.wallTeams.update({
        tau, camera, sober: !finish || finish.sober, cars: first.map((item) => item.car), dt: simDt,
        lapsLeft: first.length && finish ? finish.laps - first[0].pose.progress : Infinity,
        finished: Object.fromEntries(Object.entries(flagged).map(([id, entry]) => [id, entry.sec])),
        shares: Object.fromEntries(running.map((item) => [item.car.id, frac01(item.pose.progress)])),
        at: Object.fromEntries(running.map((item) => [item.car.id, state.carObjects.get(item.car.id)?.object.position])),
        next: toLine?.id ?? first[0]?.car.id ?? null,
        place: {
          circuit, heightAt: marshalHeightOf(state), line: gantryShareOf(circuit), poseAt: (share) => poseAt(circuit, share),
          edgeAt: (share, side) => {
            const room = roadRoomAt(circuit, share);
            return room ? (side > 0 ? room.hi : -room.lo) : (circuit.width || 12) / 2;
          },
          floorAt: Object.assign((share, x, z) => state.field?.floorNear(x, z, roadOf(share), 3) ?? roadOf(share), { road: roadOf }),
        },
      });
    }
    if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
      window.__ocFx = { smoke: state.smoke?.stats, debris: state.debris?.stats, marshals: state.marshals?.stats, wallTeams: state.wallTeams?.stats, flag: { lapsLeft: finish ? finish.laps - Math.max(0, ...items.map((item) => item.pose.progress || 0)) : null, first: flagged, cam: props.cameraBus?.current?.id ?? null }, sparks: state.sparks?.stats };
    }
  }

  // VIEW-10: nothing on air without an owner, nothing small floating over the road (three/fx/strays.js).
  const viewTime = state.viewTime || 0;
  if (state.strayAt === null || state.strayAt === undefined || viewTime - state.strayAt >= LOOK.fx.strays.everySec) {
    state.strayAt = viewTime;
    const found = hideStrays(state.scene, { roadTopY: state.roadTop || 0 });
    state.strays = (state.strays || 0) + found.ownerless + found.floating;
    if (state.host) state.host.dataset.strays = String(state.strays);
  }

  // Name tags over the cars in shot. CAM-C4 (VIEW-11): hud.json tags.policy (focus+rival by default),
  // no tag on a car narrower than hideBelowWidthShare of the canvas, and a 1D repulsion so no two
  // tags overlap (three/nameTags.js).
  const width = state.renderer.domElement.clientWidth;
  const height = state.renderer.domElement.clientHeight;
  const v = new THREE.Vector3();
  const corner = new THREE.Vector3();
  const box = boxSpecFor(year);
  const halfLength = (box.length || 5) / 2;
  const halfWidth = (box.width || 2) / 2;
  const policy = tagPolicyOf(props.tagPolicy);
  const rivalEntry = policy === "focus+rival" || policy === "all" ? tvRival(ordered, focusId, state.carObjects) : null;
  const rivalId = rivalEntry?.object?.userData?.carId ?? null;
  const candidates = [];
  const shown = new Map();
  items.forEach((item) => {
    const tag = state.tags.get(item.car.id);
    const entry = state.carObjects.get(item.car.id);
    if (!tag || !entry) return;
    v.copy(entry.object.position);
    v.y += 1.6;
    const distance = v.distanceTo(camera.position);
    v.project(camera);
    const inShot = !item.pose.gone && entry.object.visible && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && distance < (mode === "heli" ? 500 : 260) && !(onboard && item.car.id === focusId);
    if (!inShot) return;
    // The car's width on screen: the spread in x of its four corners, projected.
    let minX = Infinity;
    let maxX = -Infinity;
    const c = Math.cos(entry.yaw);
    const s = Math.sin(entry.yaw);
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => {
      corner.set(entry.object.position.x + c * a * halfLength - s * b * halfWidth, entry.object.position.y + 0.5, entry.object.position.z + s * a * halfLength + c * b * halfWidth).project(camera);
      minX = Math.min(minX, corner.x);
      maxX = Math.max(maxX, corner.x);
    });
    const parts = tag.userData;
    const pos = item.row ? String(item.row.position) : "";
    const gap = item.pose.stopped && !item.pose.garage
      ? `BOX ${item.pose.stopLeft.toFixed(1)}s`
      : item.tag ?? (item.row && item.row.position > 1 && item.row.gap !== undefined ? `+${item.row.gap.toFixed(3)}` : "");
    shown.set(item.car.id, { tag, parts, pos, gap });
    candidates.push({ id: item.car.id, x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height, w: parts.size?.w || 0, h: parts.size?.h || 0, carWidthPx: ((maxX - minX) / 2) * width });
  });
  const placed = new Map(layoutTags(candidates, { policy, focusId, rivalId, viewWidth: width }).map((box) => [box.id, box]));
  state.tags.forEach((tag, id) => {
    const box = placed.get(id);
    const on = shown.get(id);
    if (!box || !box.visible || !on) {
      tag.style.display = "none";
      return;
    }
    tag.style.display = "flex";
    const { parts, pos, gap } = on;
    let changed = false;
    if (parts.position.textContent !== pos) {
      parts.position.textContent = pos;
      changed = true;
    }
    if (parts.gapNode.textContent !== gap) {
      parts.gapNode.textContent = gap;
      changed = true;
    }
    tag.classList.toggle("is-focus", id === focusId);
    // Measured once per text (the layout of the next frame uses it).
    if (changed || !parts.size) parts.size = { w: tag.offsetWidth || 0, h: tag.offsetHeight || 0 };
    tag.style.transform = `translate(${box.left}px, ${box.top}px)`;
  });
}
