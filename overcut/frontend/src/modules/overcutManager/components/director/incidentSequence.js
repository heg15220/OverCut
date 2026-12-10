/**
 * The director's incident sequence, as a pure step (INC-6 of docs/manager/INCIDENTS.md §1 «Presentación», §5
 * «Realización», §6; RF-3D-04, RF-SIM-10, RF-WKD-07, RF-SIM-15, RNF-05, RNF-07). No React, no three.js, no randomness:
 * the same inputs always give the same state, and nothing here reads or writes the race.
 *
 * When something happens on track a broadcast leaves the car it was following: it cuts live to the camera that sees the
 * place, stays there while the car slides and stops, then shows the moment again (the sting, two or three high angles)
 * and, for a car that matters, the team in its garage; then it goes back to the car the viewer chose. Which incidents
 * count, how long each phase lasts and how the replay is cut is data (data/balance/broadcast.json sequences.incident);
 * this module only walks it.
 *
 *   stepIncident(prev, { events, rows, tau, now, seed, userIds, replay, sc, year, blocked, rig }, cfg?) → state
 *
 * - `events`: the race events seen so far (the step engine's §3.2 `impact`, `partLost`, `failure`, `dnf` and the
 *   `mistake` events, each with its race time `at`; an event without one - the quick mode - is never filmed).
 * - `rows`: the timing rows ({ car: {id}, position, out, pose: {progress, motion} }): the §3.1 `motion` of each car
 *   (a car entering SLIDE or CRASHED is an incident too: a spin from a touch has no `mistake` event) and its place.
 * - `tau` the race clock, `now` the wall clock (seconds). The phase lengths the viewer sees are real seconds (the cut
 *   rhythm of docs/manager/TV-DIRECTOR.md §2: «tiempo real para el corte»); what ends the live shot - the car stops
 *   sliding - and how far back the replay can reach are race seconds (the buffer). The choice of incident, of camera and
 *   of the garage length depend only on the race and the seed (RNF-05).
 * - `replay`: the replay on air ({ trigger, at, ... }, LiveRace): the sequence asks for one (`request`) and waits for it.
 * - `sc`: snapshot.sc - a deployment seen during the sequence skips the garage so the safety car follows at once.
 * - `blocked`: another sequence has the air (the followed car's pit stop, the safety car's, a start or finish script):
 *   nothing starts (the incident may still be taken when it ends, within maxLagSec).
 * - `rig`: the trackside cameras (directorState.cameraFor picks the one covering the place, as the zone TV does).
 *
 * State: { active, phase: "live" | "replay" | "garage" | null, key, type, carId, otherId, at, share, user, top, cam,
 *   since, sinceTau, dur, replaySeen, request, scSeen, count, lastEndReal, lastByCar, motions }.
 */

import broadcast from "../../data/balance/broadcast.json";
import { zoneChoice } from "../../three/cameraZones";
import { scDrawn } from "../../three/safetyCarView";

export const INCIDENT_SEQ = broadcast.sequences.incident;

const fnv = (text) => {
  let h = 0x811c9dc5;
  const str = String(text);
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};
const hash01 = (seed, n) => {
  let h = (seed ^ Math.imul(n | 0, 0x27d4eb2d)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
const wrap = (value) => ((value % 1) + 1) % 1;
const finite = (value) => Number.isFinite(value);
const MOTION = { SLIDE: 1, CRASHED: 4 };

const IDLE = (prev = null, extra = {}) => ({
  active: false,
  phase: null,
  key: null,
  type: null,
  carId: null,
  otherId: null,
  at: null,
  share: null,
  user: false,
  top: false,
  cam: null,
  since: null,
  sinceTau: null,
  dur: null,
  replaySeen: false,
  request: null,
  scSeen: false,
  count: prev?.count ?? 0,
  lastEndReal: prev?.lastEndReal ?? -Infinity,
  lastByCar: prev?.lastByCar ?? {},
  motions: prev?.motions ?? {},
  ...extra,
});

/** Seconds (real) the garage shot stays on air: drawn with the seed and the sequence's number between minRealSec and maxRealSec. */
export const garageShotLength = (cfg = INCIDENT_SEQ, { seed = 0, count = 0 } = {}) => {
  const lo = cfg.garage.minRealSec ?? 0;
  const hi = Math.max(lo, cfg.garage.maxRealSec ?? lo);
  return lo + (hi - lo) * hash01(fnv(`${seed}|incident|${count}`), 1);
};

/** The broadcast.json replay configuration of an incident's replay: the base one with sequences.incident.replay over it. */
export const incidentReplayConfig = (cfg = INCIDENT_SEQ, base = broadcast.replay) => {
  const own = cfg?.replay || {};
  return { ...base, preSec: own.preSec ?? base.preSec, postSec: own.postSec ?? base.postSec, maxSec: own.maxSec ?? base.maxSec, angles: { ...base.angles, ...(own.angles || {}) }, onboard: own.onboard === undefined ? base.onboard : own.onboard, angleTypes: own.angleTypes || null };
};

const idOf = (row) => row?.car?.id ?? null;

/**
 * Every incident worth filming at race time `tau`, best first: [{ key, type, carId, otherId, at, score, user, top }].
 * `motions` the cars' motion at the previous step (a car entering SLIDE or CRASHED since). Pure.
 */
export const incidentCandidates = ({ events = [], rows = [], tau = 0, userIds = [], motions = {} } = {}, cfg = INCIDENT_SEQ) => {
  const rel = cfg.relevance;
  const users = userIds instanceof Set ? userIds : new Set(userIds || []);
  const position = {};
  rows.forEach((row) => {
    const id = idOf(row);
    if (id !== null) position[id] = row.position;
  });
  const isTop = (id) => finite(position[id]) && position[id] <= rel.topPositions;
  const out = [];
  const push = (type, scoreKey, event, at) => {
    const carId = event.carId;
    if (carId === undefined || carId === null) return;
    const user = users.has(carId) || (event.otherId !== undefined && users.has(event.otherId));
    const top = isTop(carId) || (event.otherId !== undefined && isTop(event.otherId));
    const score = (rel.score[scoreKey] ?? 0) + (user ? rel.userBonus : 0) + (type === "impact" && finite(event.severity) ? event.severity : 0);
    out.push({ key: `${type}:${carId}:${Math.round(at * 1000)}`, type, carId, otherId: event.otherId ?? event.other ?? null, at, score, user, top });
  };
  (events || []).forEach((event) => {
    const at = event?.at;
    if (!finite(at) || at > tau || tau - at > rel.maxLagSec) return;
    const id = event.carId;
    const user = users.has(id);
    switch (event.type) {
      case "impact":
        if (finite(event.severity) && event.severity >= rel.impactMinSeverity) push("impact", "impact", event, at);
        break;
      case "partLost":
        push("partLost", "partLost", event, at);
        break;
      case "failure":
        if ((!event.phase || rel.failurePhases.includes(event.phase)) && (user || isTop(id))) push("failure", "failure", event, at);
        break;
      case "mistake":
        if (rel.mistakeKinds.includes(event.kind) && (user || isTop(id))) push("mistake", "mistake", event, at);
        break;
      case "dnf":
        if (user) push("dnf", "dnf", event, at);
        break;
      default:
        break;
    }
  });
  // §3.1 motion: a car that has just started to slide (a spin with no `mistake` event: a touch) or come to rest crashed.
  rows.forEach((row) => {
    const id = idOf(row);
    const motion = row?.pose?.motion;
    if (id === null || !finite(motion)) return;
    const before = motions[id] ?? 0;
    if (motion === MOTION.CRASHED && before !== MOTION.CRASHED) push("crashed", "crashed", { carId: id }, tau);
    else if (motion === MOTION.SLIDE && before !== MOTION.SLIDE && (users.has(id) || isTop(id))) push("spin", "spin", { carId: id }, tau);
  });
  return out.sort((a, b) => b.score - a.score || a.at - b.at || String(a.carId).localeCompare(String(b.carId)));
};

const inSpan = (share, from, to) => {
  const s = wrap(share);
  const a = wrap(from);
  const b = wrap(to);
  return a <= b ? s >= a && s <= b : s >= a || s <= b;
};

/** The trackside camera that covers the place (the zone TV's own choice with the race seed, else the highest priority). */
export const incidentCamera = (rig, share, seed = 0) => {
  if (!rig?.length || !finite(share)) return null;
  const covering = rig.filter((cam) => inSpan(share, cam.from, cam.to));
  const zoned = zoneChoice(covering, share, Math.max(0, Math.floor(share)), seed);
  if (zoned) return zoned[0];
  return covering.slice().sort((a, b) => b.priority - a.priority)[0] || null;
};

const motionsOf = (rows, prev = {}) => {
  const next = { ...prev };
  (rows || []).forEach((row) => {
    const id = idOf(row);
    if (id !== null && finite(row?.pose?.motion)) next[id] = row.pose.motion;
  });
  return next;
};

export const stepIncident = (prev, { events = [], rows = [], tau, now, seed = 0, userIds = [], replay = null, sc = null, year, blocked = false, rig = [] } = {}, cfg = INCIDENT_SEQ) => {
  const t = finite(tau) ? tau : 0;
  const real = finite(now) ? now : t;
  const base = prev || IDLE();
  const motions = motionsOf(rows, base.motions);
  const scOut = Boolean(sc) && scDrawn(sc, year);
  const rowOf = (id) => rows.find((row) => idOf(row) === id) || null;

  const end = (state) => IDLE(state, { lastEndReal: real, motions });
  const garageOrEnd = (state) => {
    const g = cfg.garage;
    const scope = g.scope === "user" ? state.user : state.user || state.top;
    if (!g.enabled || !scope || (g.skipWithSc && (scOut || state.scSeen))) return end(state);
    return { ...state, phase: "garage", cam: g.cam, since: real, sinceTau: t, dur: garageShotLength(cfg, { seed, count: state.count }), request: null, motions };
  };

  if (base.active) {
    const state = { ...base, motions, scSeen: base.scSeen || scOut };
    if (state.phase === "live") {
      const realAge = real - state.since;
      const simAge = t - state.sinceTau;
      const motion = rowOf(state.carId)?.pose?.motion;
      const moving = finite(motion) && cfg.live.holdMotions.includes(motion);
      const done = realAge >= cfg.live.maxRealSec || (realAge >= cfg.live.minRealSec && (!moving || simAge >= cfg.live.maxSimSec));
      if (!done) return state;
      if (cfg.replay.enabled) return { ...state, phase: "replay", since: real, sinceTau: t, replaySeen: false, request: { key: state.key, trigger: "incident", type: state.type, carId: state.carId, otherId: state.otherId, at: state.at } };
      return garageOrEnd(state);
    }
    if (state.phase === "replay") {
      const seen = Boolean(replay) && replay.trigger === "incident" && replay.at === state.at;
      if (seen) return { ...state, replaySeen: true };
      if (state.replaySeen || real - state.since >= cfg.replay.waitRealSec) return garageOrEnd(state);
      return state;
    }
    if (state.phase === "garage") return real - state.since >= state.dur ? end(state) : state;
    return end(state);
  }

  const idle = IDLE(base, { motions });
  if (blocked || real - base.lastEndReal < cfg.relevance.gapRealSec) return idle;
  const fresh = incidentCandidates({ events, rows, tau: t, userIds, motions: base.motions }, cfg).filter((c) => !(finite(base.lastByCar[c.carId]) && t - base.lastByCar[c.carId] < cfg.relevance.carCooldownSec));
  const pick = fresh[0];
  if (!pick) return idle;
  const share = rowOf(pick.carId)?.pose?.progress;
  const cam = incidentCamera(rig, share, seed);
  return {
    ...idle,
    active: true,
    phase: "live",
    key: pick.key,
    type: pick.type,
    carId: pick.carId,
    otherId: pick.otherId,
    at: pick.at,
    share: finite(share) ? share : null,
    user: pick.user,
    top: pick.top,
    cam: cam?.id ?? null,
    camType: cam?.type ?? null,
    since: real,
    sinceTau: t,
    scSeen: scOut,
    count: base.count + 1,
    lastByCar: { ...base.lastByCar, [pick.carId]: t },
  };
};

export default stepIncident;
