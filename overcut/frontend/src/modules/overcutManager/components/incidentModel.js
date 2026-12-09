/**
 * HUD-R (docs/manager/INCIDENTS.md §3, §7): what the live HUD shows of a car's incidents, pure (no React).
 * RF-SIM-09, RF-SIM-10, RF-DEV-08, RF-3D-04, RNF-07, RNF-08, RNF-09.
 *
 *   unpackDamage(n)          the §3.1 `dm` integer of the worker's trace into the damage object
 *   damageMapOf(car)         every part's level for the damage map (front and rear wing 0-3, floor 0-2, suspension
 *                            per corner 0-2, puncture per corner) plus the smoke, the limp share and the motion, from
 *                            the §3 contract (car.damageLive, car.incidentLive) or the older SIM-7 shape (states or
 *                            seconds a lap; car.damage, car.puncture). Nothing the engine did not say is drawn
 *   mirrorIncident(mirror, view)   a worker tick's §3.1 fields (motion/mo, smoke/sk+sr, limp/lp, dm) into the mirror
 *   rowMarkOf(input)         the one mark the timing tower shows for a car: retired, crash, failure, spin, off, limp,
 *                            contact, damage, penalty, investigation, pit or fastest (hud.json incidents.marks.order)
 *   markTone(kind)           the token family a mark is painted in (the words always go with it)
 *   damageWords(map)         one line per lit part, in words (the map never says it by colour alone)
 *
 * The view only reads: nothing here changes the race (RNF-05). Every choice is in data/balance/hud.json `incidents`.
 */

import HUD from "../data/balance/hud.json";
import RELIABILITY from "../data/balance/race-reliability.json";
import { INCIDENT } from "./texts";

export const INCIDENTS = HUD.incidents;

const finite = (value) => Number.isFinite(value);
const WHEELS = ["fl", "fr", "rl", "rr"];

/** §3.1 motion states and smoke kinds, by name (the contract's integers). */
export const MOTION = { normal: 0, slide: 1, off: 2, stopped: 3, crashed: 4, limp: 5, parked: 6 };
export const SMOKE = { none: 0, tyre: 1, steam: 2, oil: 3, fire: 4, dust: 5, brakes: 6 };

// ------------------------------------------------------------------ damage

/**
 * The §3.1 packed damage: fields in hud.json incidents.damagePacking.order with their bit widths, least significant
 * bit first (fw(2) rw(2) fl(2) sfl(2) sfr(2) srl(2) srr(2) pfl pfr prl prr: 18 bits; §3.1 says "20", amendment proposed).
 */
export const unpackDamage = (packed, hud = HUD) => {
  if (!finite(packed) || packed < 0) return null;
  const { order, bits } = hud.incidents.damagePacking;
  let rest = Math.floor(packed);
  const out = { susp: [0, 0, 0, 0], puncture: [false, false, false, false] };
  order.forEach((field, index) => {
    const width = bits[index];
    const value = rest % 2 ** width;
    rest = Math.floor(rest / 2 ** width);
    const [group, wheel] = field.split("_");
    if (group === "susp") out.susp[WHEELS.indexOf(wheel)] = value;
    else if (group === "puncture") out.puncture[WHEELS.indexOf(wheel)] = value > 0;
    else out[field] = value;
  });
  return out;
};

const STATE_LEVEL = { perfect: 0, none: 0, ok: 0, light: 1, minor: 1, heavy: 2, severe: 2, major: 2, destroyed: 3, broken: 3, lost: 3 };
const REPAIR_ABOVE = RELIABILITY.contact.repairAbove;

/** A part of the older SIM-7 shape (s a lap, a state word, or {lossSecPerLap, state}) as a level 0-3. */
const legacyLevel = (value) => {
  if (value === undefined || value === null || value === false) return 0;
  if (value === true) return 1;
  if (typeof value === "string") return STATE_LEVEL[value] ?? 0;
  if (finite(value)) return value >= HUD.driverPanel.damage.minShownSec ? (value >= REPAIR_ABOVE ? 2 : 1) : 0;
  if (typeof value === "object") {
    const byState = STATE_LEVEL[value.state ?? value.level];
    if (byState !== undefined) return byState;
    const loss = [value.lossSecPerLap, value.lossSec, value.loss].find(finite);
    return loss === undefined ? 0 : legacyLevel(loss);
  }
  return 0;
};

const clampLevel = (value, max) => (finite(value) ? Math.max(0, Math.min(max, Math.round(value))) : 0);

/** Is this damage object the §3 contract (per-corner arrays or the rear wing), not the older SIM-7 one? */
const isContract = (raw) => Boolean(raw) && typeof raw === "object" && (Array.isArray(raw.susp) || Array.isArray(raw.puncture) || "rearWing" in raw);

const wheelIndex = (wheel) => WHEELS.indexOf(typeof wheel === "string" ? wheel.replace(/^wheel_/, "") : "");

/**
 * Every part's level now, or null when nothing is lit and the car moves as normal. Shape:
 * { frontWing, rearWing, floor, susp[4], puncture[4], smoke {kind, rate}, limp (0-1 or null), motion, lossSecPerLap }.
 */
export const damageMapOf = (car) => {
  if (!car) return null;
  const live = car.damageLive;
  const raw = finite(live) ? unpackDamage(live) : live && typeof live === "object" ? live : car.damage && typeof car.damage === "object" ? car.damage : null;
  const map = { frontWing: 0, rearWing: 0, floor: 0, susp: [0, 0, 0, 0], puncture: [false, false, false, false], smoke: { kind: 0, rate: 0 }, limp: null, motion: 0, lossSecPerLap: null };
  if (raw && isContract(raw)) {
    map.frontWing = clampLevel(raw.frontWing, 3);
    map.rearWing = clampLevel(raw.rearWing, 3);
    map.floor = clampLevel(raw.floor, 2);
    if (Array.isArray(raw.susp)) map.susp = WHEELS.map((_, index) => clampLevel(raw.susp[index], 2));
    if (Array.isArray(raw.puncture)) map.puncture = WHEELS.map((_, index) => Boolean(raw.puncture[index]));
    if (finite(raw.lossSecPerLap)) map.lossSecPerLap = raw.lossSecPerLap;
  } else if (raw) {
    map.frontWing = legacyLevel(raw.frontWing);
    map.rearWing = legacyLevel(raw.rearWing);
    map.floor = Math.min(2, legacyLevel(raw.floor));
    if (raw.puncture && raw.puncture !== "none") {
      const index = wheelIndex(typeof raw.puncture === "string" ? raw.puncture : raw.puncture.wheel);
      map.puncture = WHEELS.map((_, k) => (index < 0 ? k === 0 : k === index));
    }
    if (finite(raw.lossSecPerLap)) map.lossSecPerLap = raw.lossSecPerLap;
  } else {
    map.frontWing = legacyLevel(finite(car.damage) ? car.damage : null);
    if (car.puncture && car.puncture !== "none") {
      const index = wheelIndex(typeof car.puncture === "string" ? car.puncture : null);
      map.puncture = WHEELS.map((_, k) => (index < 0 ? k === 0 : k === index));
    }
  }
  const incident = car.incidentLive && typeof car.incidentLive === "object" ? car.incidentLive : null;
  if (incident) {
    map.motion = clampLevel(incident.motion, 6);
    if (incident.smoke && finite(incident.smoke.kind)) map.smoke = { kind: clampLevel(incident.smoke.kind, 6), rate: finite(incident.smoke.rate) ? Math.max(0, Math.min(100, incident.smoke.rate)) : 0 };
    if (finite(incident.limp) && incident.limp < INCIDENTS.map.limpBelow) map.limp = Math.max(0, Math.min(1, incident.limp));
  }
  const lit = map.frontWing || map.rearWing || map.floor || map.susp.some(Boolean) || map.puncture.some(Boolean) || map.smoke.kind || map.limp !== null || map.motion;
  return lit ? map : null;
};

/** Does the map show damage to the car itself (not only its motion or tyre smoke)? */
export const hasPartDamage = (map) =>
  Boolean(map) && Boolean(map.frontWing || map.rearWing || map.floor || map.susp.some(Boolean) || map.puncture.some(Boolean) || [SMOKE.steam, SMOKE.oil, SMOKE.fire].includes(map.smoke.kind));

/** The engine's smoke as a failure the map lights (steam, oil, fire); tyre, dust and brake smoke are not the engine. */
export const engineSmokeOf = (map) => (map && [SMOKE.steam, SMOKE.oil, SMOKE.fire].includes(map.smoke.kind) ? map.smoke.kind : 0);

/** One line per lit part, in words (RNF-09): "Front wing · heavy", "Front left tyre · punctured", "Engine · steam". */
export const damageWords = (map) => {
  if (!map) return [];
  const lines = [];
  const level = (value) => INCIDENT.level[value]?.() ?? "";
  if (map.frontWing) lines.push({ key: "frontWing", text: `${INCIDENT.part.frontWing()} · ${level(map.frontWing)}` });
  if (map.rearWing) lines.push({ key: "rearWing", text: `${INCIDENT.part.rearWing()} · ${level(map.rearWing)}` });
  if (map.floor) lines.push({ key: "floor", text: `${INCIDENT.part.floor()} · ${level(map.floor)}` });
  map.susp.forEach((value, index) => {
    if (value) lines.push({ key: `susp_${WHEELS[index]}`, text: `${INCIDENT.part[`susp_${WHEELS[index]}`]()} · ${level(value)}` });
  });
  map.puncture.forEach((value, index) => {
    if (value) lines.push({ key: `tyre_${WHEELS[index]}`, text: `${INCIDENT.part[`tyre_${WHEELS[index]}`]()} · ${INCIDENT.punctured()}` });
  });
  const smoke = engineSmokeOf(map);
  if (smoke) lines.push({ key: "engine", text: `${INCIDENT.part.engine()} · ${INCIDENT.smoke[smoke]()}` });
  if (map.limp !== null) lines.push({ key: "limp", text: `${INCIDENT.motion[MOTION.limp]()} · ${INCIDENT.limpShare(Math.round(map.limp * 100))}` });
  return lines;
};

// ------------------------------------------------------------------ the worker's trace

/** The §3.1 fields of a worker tick into the mirror's cars (by id, else by index). Absent = left as it is. */
export const mirrorIncident = (mirror, view) => {
  if (!mirror || !view || !Array.isArray(mirror.cars) || !Array.isArray(view.snapshot)) return mirror;
  const byId = new Map(mirror.cars.map((car) => [car.id, car]));
  view.snapshot.forEach((entry, index) => {
    if (!entry) return;
    const car = (entry.id !== undefined && byId.get(entry.id)) || mirror.cars[index];
    if (!car) return;
    const motion = entry.motion ?? entry.mo;
    const smoke = entry.smoke ?? (entry.sk !== undefined ? { kind: entry.sk, rate: entry.sr ?? 0 } : undefined);
    const limp = entry.limp ?? entry.lp;
    if (motion !== undefined || smoke !== undefined || limp !== undefined) {
      car.incidentLive = { ...(car.incidentLive || {}), ...(motion !== undefined ? { motion } : {}), ...(smoke !== undefined ? { smoke } : {}), ...(limp !== undefined ? { limp } : {}) };
    }
    if (finite(entry.dm)) car.damageLive = entry.dm;
  });
  return mirror;
};

// ------------------------------------------------------------------ the tower's mark

const MOTION_MARK = { [MOTION.slide]: "spin", [MOTION.off]: "off", [MOTION.stopped]: "spin", [MOTION.crashed]: "crash", [MOTION.limp]: "limp", [MOTION.parked]: "retired" };
const CRASH_REASONS = ["accident", "collision"];

/** The mark an engine event earns for `carId`, or null. */
const eventMark = (event, carId) => {
  const own = event.carId === carId;
  const other = event.otherId === carId;
  if (!own && !other) return null;
  switch (event.type) {
    case "impact":
      return own ? "crash" : null;
    case "failure":
      return own ? "failure" : null;
    case "partLost":
      return own ? "damage" : null;
    case "dnf":
      return own ? (CRASH_REASONS.includes(event.reason) ? "crash" : event.reason === "mechanical" ? "failure" : "retired") : null;
    case "mistake":
      return own ? (event.kind === "spin" ? "spin" : event.kind === "wide" ? "off" : null) : null;
    case "contact":
      if (event.outcome === "retire" || event.outcome === "suspension") return own ? "crash" : "contact";
      if (event.outcome === "wing" || event.outcome === "puncture") return own ? "damage" : "contact";
      return "contact";
    case "penalty":
      return own ? "penalty" : null;
    default:
      return null;
  }
};

/**
 * The tower's mark for one car at race time `tau`: the first of hud.json incidents.marks.order that holds. Input:
 *   car, pose     the car and its pose now (pose.inPit)
 *   out           the car is out of the race
 *   fastest       it holds the fastest lap
 *   events        the visible events {type, carId, otherId, at, kind, outcome, reason}
 *   map           damageMapOf(car), or null
 * Returns { kind, recent } or null; `recent` says it comes from an event of the last holdSec seconds.
 */
export const rowMarkOf = ({ carId, pose = null, out = false, fastest = false, events = [], tau = 0, map = null } = {}, hud = HUD) => {
  const spec = hud.incidents.marks;
  const found = new Map();
  let investigation = false;
  (events || []).forEach((event) => {
    const at = event.at ?? 0;
    if (!Number.isFinite(at) || at > tau) return;
    if (event.carId === carId) {
      if (event.type === "investigation") investigation = true;
      else if (event.type === "penalty" || event.type === "no-action") investigation = false;
    }
    const kind = eventMark(event, carId);
    if (!kind) return;
    // A retirement keeps its cause for good; every other event holds for holdSec of race time.
    const lasting = event.type === "dnf";
    if (lasting || tau - at <= spec.holdSec) found.set(kind, { recent: !lasting });
  });
  if (investigation) found.set("investigation", { recent: true });
  if (out && !found.has("crash") && !found.has("failure")) found.set("retired", { recent: false });
  if (map) {
    const motionMark = MOTION_MARK[map.motion];
    if (motionMark) found.set(motionMark, { recent: false });
    if (hasPartDamage(map) && !found.has("damage")) found.set("damage", { recent: false });
    if (engineSmokeOf(map) && !out) found.set("failure", { recent: false });
  }
  if (pose?.inPit && !out) found.set("pit", { recent: false });
  if (fastest) found.set("fastest", { recent: false });
  const kind = spec.order.find((name) => found.has(name));
  return kind ? { kind, recent: found.get(kind).recent } : null;
};

/** The colour family of a mark: neg, warn, info, best or quiet (the words always go with it). */
export const markTone = (kind) => ({ crash: "neg", failure: "neg", penalty: "neg", spin: "warn", off: "warn", limp: "warn", damage: "warn", contact: "warn", investigation: "warn", pit: "info", fastest: "best", retired: "quiet" })[kind] || "quiet";

/** The words of a mark (title and screen reader). */
export const markWords = (kind) => INCIDENT.mark[kind]?.() ?? "";
