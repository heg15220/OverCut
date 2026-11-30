/**
 * The broadcast graphics over the live picture (RF-3D-04, RF-WKD-07, RNF-09, RNF-08, SRS §6, RNF-07):
 * pure functions, no React, nothing written back to the engine (RNF-05). components/BroadcastHud.js
 * draws them; data/balance/hud.json broadcast holds every size and switch.
 *
 *   broadcastViewOf(cameraMode, segment)   which family of view is on air: tv, exterior, onboard or map
 *   showsIn(block, view)                   whether a block (telemetry, plate, speed) belongs to that view
 *   rpmScaleOf(year)                       the era's rev range (race-powertrain.json, read only)
 *   arcPoint / arcPath                     the geometry of the onboard band's rev arc
 *   telemetryFrameOf(...)                  what the onboard band reads this frame: speed in the
 *                                          configured units, gear, revs on the arc, pedals and the
 *                                          era's chips (DRS 2011-2025, active aero and the overtake
 *                                          mode 2026, KERS / ERS with the charge) - nothing out of era
 *   lapClockOf(history, tau, holdSec)      the running lap of a car at the clock, or the lap it has
 *                                          just finished for holdSec
 *   lapToneOf(time, reference, ownBest)    best (purple), pb (green) or slower, always with its word
 *   radioNowOf(messages, timeOf, tau, s)   the team radio message on air now, if any
 *   waveOf(key, bars)                      a deterministic waveform for the radio plate
 *
 * The design is OverCut's own: the references were TV graphics, nothing of theirs is copied.
 */

import HUD from "../data/balance/hud.json";
import { eraOf } from "../engine/sim/powertrain";
import { gearText } from "../three/wheelDisplay";

export const BROADCAST = HUD.broadcast;

const KMH_PER_MS = 3.6;
const MPH_PER_MS = 2.2369362920544;
const clamp01 = (value) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

/** The family of view on air: the map, the TV director, an exterior camera or an onboard one. */
export const broadcastViewOf = (cameraMode, segment = null) => {
  if (cameraMode === "map") return "map";
  if (cameraMode === "tv") return "tv";
  return segment === "onboard" ? "onboard" : "exterior";
};

/** Whether `block` of hud.json broadcast is shown in `view` (never on the map: it has its own labels). */
export const showsIn = (block, view, config = BROADCAST) => {
  const entry = config?.[block];
  return Boolean(entry && entry.enabled && view !== "map" && (entry.views || []).includes(view));
};

/** The era's rev range: from rpmFromShare of the limit to the limit, with the shift point (race-powertrain.json). */
export const rpmScaleOf = (year, config = BROADCAST.telemetry) => {
  const engine = eraOf(Number.isFinite(year) ? year : 2020).engine;
  const max = engine.limitRpm;
  const min = Math.round((max * config.rpmFromShare) / config.tickRpm) * config.tickRpm;
  return { min, max, shift: engine.shiftRpm };
};

/** The share (0..1) of the sweep `rpm` reaches on `scale`. */
export const rpmShareOf = (rpm, scale) => (Number.isFinite(rpm) && scale.max > scale.min ? clamp01((rpm - scale.min) / (scale.max - scale.min)) : 0);

/**
 * The marks of the sweep: one every tickRpm, a number (in thousands) every labelEveryRpm. Each
 * { rpm, share, label | null }.
 */
export const rpmTicksOf = (scale, config = BROADCAST.telemetry) => {
  const out = [];
  for (let rpm = Math.ceil(scale.min / config.tickRpm) * config.tickRpm; rpm <= scale.max + 1e-6; rpm += config.tickRpm) {
    const labelled = Math.abs(rpm / config.labelEveryRpm - Math.round(rpm / config.labelEveryRpm)) < 1e-6;
    out.push({ rpm, share: rpmShareOf(rpm, scale), label: labelled ? String(Math.round(rpm / 1000)) : null });
  }
  return out;
};

/**
 * A point of the band's arc: the arc spans `arcDeg` degrees, symmetric about the top of a circle of
 * radius `r` centred at (cx, cy); share 0 is its left end, 1 its right end. SVG coordinates (y down).
 */
export const arcPoint = (share, { cx, cy, r, arcDeg }) => {
  const half = (arcDeg / 2) * (Math.PI / 180);
  const angle = -half + clamp01(share) * 2 * half; // 0 = straight up
  return { x: cx + r * Math.sin(angle), y: cy - r * Math.cos(angle) };
};

/** The SVG path of the arc from share `from` to share `to` (empty when nothing to draw). */
export const arcPath = (from, to, geometry) => {
  const a = clamp01(from);
  const b = clamp01(to);
  if (!(b > a)) return "";
  const p = arcPoint(a, geometry);
  const q = arcPoint(b, geometry);
  const large = (b - a) * geometry.arcDeg > 180 ? 1 : 0;
  const round = (value) => Math.round(value * 100) / 100;
  return `M ${round(p.x)} ${round(p.y)} A ${geometry.r} ${geometry.r} 0 ${large} 1 ${round(q.x)} ${round(q.y)}`;
};

const speedIn = (unit, mps) => Math.round(mps * (unit === "mph" ? MPH_PER_MS : KMH_PER_MS));

/**
 * The era's chips for the onboard band, each { id, label, on, value?, share? } (SRS §6: a chip only
 * in the years that had the system).
 *   drs      rules.drs (2011-2025): lit with the flap open (pose.wingOpen)
 *   aero     rules.activeAero (2026): straight mode with the flaps open, corner mode shut
 *   overtake 2026 (rules.activeAero, RF-SIM-05): the manual overtake mode armed (car.ersMode overtake)
 *   energy   KERS / ERS with the car's charge (the live store's share, else car.battery %), lit while it
 *            deploys (the store's deployKw, else the mode); absent without a charge
 */
export const chipsOf = ({ rules = {}, energy = null, wingOpen = null, battery = null, ersMode = null, deploying = null, words = {} } = {}) => {
  const chips = [];
  const open = Number.isFinite(wingOpen) && wingOpen > 0.5;
  if (rules.activeAero) {
    chips.push({ id: "aero", label: open ? words.straight || "X" : words.corner || "Z", on: open });
    chips.push({ id: "overtake", label: words.overtake || "OVT", on: ersMode === "overtake" });
  } else if (rules.drs) chips.push({ id: "drs", label: "DRS", on: open });
  if ((energy === "kers" || energy === "ers") && Number.isFinite(battery)) {
    chips.push({ id: "energy", label: energy.toUpperCase(), on: deploying ?? (ersMode === "deploy" || ersMode === "overtake"), share: clamp01(battery / 100), value: `${Math.round(clamp01(battery / 100) * 100)}%`, mode: ersMode || null });
  }
  return chips;
};

/**
 * What the onboard band reads this frame from the engine's pose (v m/s, gear, rpm, throttle, brake,
 * wingOpen) and the car (battery, ersMode). `key` changes only when something drawn changes, so the
 * view touches the DOM only then.
 */
export const telemetryFrameOf = ({ pose = {}, car = {}, year, rules = {}, energy = null, words = {}, scale = rpmScaleOf(year), config = BROADCAST.telemetry } = {}) => {
  const v = Number.isFinite(pose.v) ? Math.max(0, pose.v) : null;
  const speeds = (config.units || ["kmh"]).map((unit) => ({ unit, value: v === null ? null : speedIn(unit, v) }));
  const rpm = Number.isFinite(pose.rpm) ? Math.max(0, Math.round(pose.rpm / 50) * 50) : null;
  const share = rpmShareOf(rpm, scale);
  const shiftShare = rpmShareOf(scale.shift, scale);
  const throttle = Math.round(clamp01(pose.throttle) * 100) / 100;
  const brake = Math.round(clamp01(pose.brake) * 100) / 100;
  const gear = gearText(pose.gear);
  // The store as the driver card reads it: the step engine's live store (energyLive.share), else the ledger's %.
  const store = car.energyLive && Number.isFinite(car.energyLive.share) ? car.energyLive : null;
  const battery = store ? store.share * 100 : Number.isFinite(car.battery) ? car.battery : null;
  const chips = chipsOf({ rules, energy, wingOpen: pose.wingOpen, battery, ersMode: car.ersLap || car.ersMode || null, deploying: store ? store.deployKw > 0 : null, words });
  const shifting = rpm !== null && rpm >= scale.shift;
  const key = [speeds.map((s) => s.value).join("/"), gear, rpm ?? "", throttle, brake, chips.map((c) => `${c.id}${c.on ? 1 : 0}${c.value || ""}${c.label}`).join(",")].join("|");
  return { speeds, gear, rpm, share, shiftShare, shifting, throttle, brake, chips, key };
};

/**
 * The lap a car is on at `tau` from its history ({ start, end } per lap; a session record is pushed at
 * its start with its end ahead, a race lap when it ends): `running` the seconds into it, `lap` its
 * number, `phase` push / out / in (a session's out and in laps), and the timed lap it has just finished
 * (`last`, `showLast`) while `running` < holdSec - never an out lap, an in lap, a deleted lap or a pit lap.
 */
export const lapClockOf = (history = [], tau = 0, holdSec = BROADCAST.plate.lastLapHoldSec) => {
  let start = null;
  let lapNo = 1;
  let last = null;
  let phase = "push";
  for (let index = 0; index < history.length; index += 1) {
    const entry = history[index];
    if (!entry || entry.retired) continue;
    if (entry.start <= tau && tau < entry.end) {
      start = entry.start;
      lapNo = entry.lap ?? index + 1;
      phase = entry.out ? "out" : entry.kind === "in" ? "in" : "push";
      break;
    }
    if (entry.end <= tau) {
      last = entry;
      start = entry.end;
      lapNo = (entry.lap ?? index + 1) + 1;
    }
  }
  if (start === null) start = history[0]?.start ?? 0;
  const running = Math.max(0, tau - start);
  const lastTime = last && Number.isFinite(last.end - last.start) ? Number.isFinite(last.flying) ? last.flying : last.end - last.start : null;
  const showLast = Boolean(last && lastTime !== null && running < holdSec && !last.out && last.kind !== "in" && !last.deleted && !last.pit);
  return { running, lap: lapNo, last: lastTime, showLast, phase, deleted: Boolean(last?.deleted) };
};

/** A lap against the reference: best (the session's best), pb (the car's own best) or slow; null without a time. */
export const lapToneOf = (time, reference = null, ownBest = null) => {
  if (!Number.isFinite(time)) return null;
  if (!Number.isFinite(reference) || time <= reference + 1e-6) return "best";
  if (Number.isFinite(ownBest) && time <= ownBest + 1e-6) return "pb";
  return "slow";
};

/** The signed difference to the reference, "+0.134" / "−0.050" (tabular, one format everywhere). */
export const deltaText = (time, reference) => {
  if (!Number.isFinite(time) || !Number.isFinite(reference)) return "";
  const delta = time - reference;
  return `${delta < 0 ? "−" : "+"}${Math.abs(delta).toFixed(3)}`;
};

/** The running lap as the plate shows it: tenths while it runs ("1:20.3"). */
export const runningText = (seconds) => {
  if (!Number.isFinite(seconds)) return "";
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return minutes > 0 ? `${minutes}:${rest.toFixed(1).padStart(4, "0")}` : rest.toFixed(1);
};

/** The newest radio message of your team heard at `tau`, if it is still within showSec. */
export const radioNowOf = (messages = [], timeOf = (message) => message.at, tau = 0, showSec = BROADCAST.radio.showSec) => {
  let best = null;
  let bestAt = -Infinity;
  (messages || []).forEach((message) => {
    const at = timeOf(message);
    if (!Number.isFinite(at) || at > tau || tau - at > showSec) return;
    if (at >= bestAt) {
      best = message;
      bestAt = at;
    }
  });
  return best ? { message: best, at: bestAt, age: tau - bestAt } : null;
};

/** A waveform of `bars` heights in 0.2..1, the same for the same message (RNF-05: no Math.random). */
export const waveOf = (key, bars = BROADCAST.radio.bars) => {
  let seed = 2166136261;
  const text = String(key);
  for (let index = 0; index < text.length; index += 1) seed = Math.imul(seed ^ text.charCodeAt(index), 16777619) >>> 0;
  const out = [];
  for (let index = 0; index < bars; index += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const envelope = Math.sin(((index + 0.5) / bars) * Math.PI);
    out.push(Math.round((0.2 + 0.8 * envelope * (0.45 + 0.55 * (seed / 4294967296))) * 100) / 100);
  }
  return out;
};
