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
 *                                          configured units, gear, revs on the arc, pedals, the g-force
 *                                          dot, the moving wing's chips (DRS 2011-2025, front and rear
 *                                          active aero 2026), the shared battery / boost model
 *                                          (energyModel.js: KERS allowance, ERS and 2026 charge with the
 *                                          overtake mode, turbo boost) and the fuel line - nothing out of era
 *   bandRulesOf / aeroChipsOf / fuelLineOf / gDotOf   its parts (HUD-PIT HP-1, §2.2-§2.3)
 *   lapClockOf(history, tau, holdSec)      the running lap of a car at the clock, or the lap it has
 *                                          just finished for holdSec
 *   lapToneOf(time, reference, ownBest)    best (purple), pb (green) or slower, always with its word
 *   radioNowOf(messages, timeOf, tau, s)   the team radio message on air now, if any
 *   waveOf(key, bars)                      a deterministic waveform for the radio plate
 *
 * The design is OverCut's own: the references were TV graphics, nothing of theirs is copied.
 */

import HUD from "../data/balance/hud.json";
import { rulesFor } from "../engine/rules";
import { eraOf } from "../engine/sim/powertrain";
import { gearText } from "../three/wheelDisplay";
import { bt } from "./broadcastTexts";
import { energyGaugeOf, systemOf } from "./energyModel";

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
 * HUD-PIT HP-1 (§2.1 "error V", §2.3): the full rules of the car on air. The view may pass a reduced object
 * ({ drs, activeAero }, LiveRace's airEra) and the raw energy system ("ers2026" from race.js energyEra, null for
 * none): the band resolves the season's rules with rulesFor and, if the raw system differs (a pack's own
 * regulation), takes it - so 2026 shows its battery and nothing is decided on years here.
 */
const overridden = new Map();
export const bandRulesOf = (rules, year, energy = undefined) => {
  const fallbackYear = Number.isFinite(rules && rules.year) ? rules.year : 2020;
  const base = rules && rules.resolvedRules === true ? rules : rulesFor(Number.isFinite(year) ? year : fallbackYear);
  if (energy === undefined) return base;
  const system = systemOf(energy === null ? "none" : energy);
  if (system === systemOf(base)) return base;
  const key = `${base.year}|${system}`;
  if (!overridden.has(key)) overridden.set(key, { ...base, energy: { ...base.energy, system } });
  return overridden.get(key);
};

/**
 * HUD-PIT HP-1 (§2.2 "chip de alerón", §2.6 test 5): the moving wing's chips from the energy model's `aero` (the
 * engine's drsEligible / aeroAvailable flags and wingOpen / frontWingOpen, never computed here). DRS (2011-2025): one
 * chip, the rear flap; active aero (2026): the front and the rear flap apart. Each { id, state, label, word } with
 * state off | available | open (hud.json broadcast.telemetry.aeroChip.states) and its word (RNF-09). [] before 2011.
 */
export const aeroChipsOf = (aero, config = BROADCAST.telemetry) => {
  if (!aero) return [];
  const [off, available, open] = config.aeroChip.states;
  const stateOf = (isOpen) => (isOpen ? open : aero.eligible ? available : off);
  const wordOf = (state, straight) => (state === open ? bt(straight ? "wingStraight" : "wingOpen") : state === available ? bt("wingAvailable") : bt("wingOff"));
  if (aero.kind === "active") {
    const front = stateOf(aero.frontOpen);
    const rear = stateOf(aero.open);
    return [
      { id: "aeroFront", state: front, label: bt("aeroFront"), word: wordOf(front, true) },
      { id: "aeroRear", state: rear, label: bt("aeroRear"), word: wordOf(rear, true) },
    ];
  }
  const rear = stateOf(aero.open);
  return [{ id: "drs", state: rear, label: bt("drs"), word: wordOf(rear, false) }];
};

/**
 * HUD-PIT HP-1 (§2.2): the fuel line of the energy module, by the refuelling rule (never by years): with refuelling
 * the kg on board, without it the kg on board and the lap's burn (car.fuelLive, the step engine's tick). Null when the
 * engine sends none or hud.json hides it.
 */
export const fuelLineOf = (rules, car = {}, config = BROADCAST.telemetry) => {
  const live = car && car.fuelLive;
  if (!config.fuel.show || !live || !Number.isFinite(live.kg)) return null;
  const fields = rules && rules.refuelling ? config.fuel.eras.refuel : config.fuel.eras.noRefuel;
  const out = { fields: [...fields] };
  if (fields.includes("kg")) out.kg = Math.round(live.kg * 10) / 10;
  if (fields.includes("lapKg")) out.lapKg = Number.isFinite(live.lapKg) ? Math.round(live.lapKg * 100) / 100 : null;
  return out;
};

const G_STEP = 0.05;
const roundTo = (value, step) => Math.round(value / step) * step;

/** The g-force dot (lateral × longitudinal, pose.latG / lonG) clamped to the circle of gMax, in steps of 0,05 g. */
export const gDotOf = (pose = {}, config = BROADCAST.telemetry) => {
  const max = config.pedals.gMax;
  const lat = pose && Number.isFinite(pose.latG) ? pose.latG : null;
  const lon = pose && Number.isFinite(pose.lonG) ? pose.lonG : null;
  if (lat === null || lon === null) return null;
  const size = Math.hypot(lat, lon);
  const k = size > max ? max / size : 1;
  return { lat: Number(roundTo(lat * k, G_STEP).toFixed(2)), lon: Number(roundTo(lon * k, G_STEP).toFixed(2)) };
};

/** The share the key watches: 0,2 % steps, under the 0,5 % the continuity test allows (§2.6 test 9). */
export const SHARE_STEP = 0.002;

/**
 * What the onboard band reads this frame from the engine's pose (v m/s, gear, rpm, throttle, brake, latG / lonG,
 * wingOpen / frontWingOpen, soc / storeDeployKw / harvestKw, drsEligible / aeroAvailable) and the car (energyLive,
 * fuelLive, turbo, boost). `energy` is the shared gauge model (components/energyModel.js energyGaugeOf, one source
 * with the driver card; null when the car has nothing to show), `aero` the moving wing's chips, `fuel` the fuel line,
 * `g` the g-force dot. `key` changes only when something drawn changes, so the view touches the DOM only then.
 * (`words` is still accepted from LiveRace and ignored: the words are in broadcastTexts.js.)
 */
export const telemetryFrameOf = ({ pose = {}, car = {}, year, rules = {}, energy = undefined, scale = rpmScaleOf(year), config = BROADCAST.telemetry } = {}) => {
  const safePose = pose || {};
  const safeCar = car || {};
  const full = bandRulesOf(rules, year, energy);
  const v = Number.isFinite(safePose.v) ? Math.max(0, safePose.v) : null;
  const speeds = (config.units || ["kmh"]).map((unit) => ({ unit, value: v === null ? null : speedIn(unit, v) }));
  const rpm = Number.isFinite(safePose.rpm) ? Math.max(0, Math.round(safePose.rpm / 50) * 50) : null;
  const share = rpmShareOf(rpm, scale);
  const shiftShare = rpmShareOf(scale.shift, scale);
  const throttle = Math.round(clamp01(safePose.throttle) * 100) / 100;
  const brake = Math.round(clamp01(safePose.brake) * 100) / 100;
  const gear = gearText(safePose.gear);
  const gauge = energyGaugeOf(full, safeCar, safePose, { deadband: config.energy.dirDeadbandKw });
  const model = gauge.kind ? { ...gauge, share: Number.isFinite(gauge.share) ? Number(roundTo(gauge.share, SHARE_STEP).toFixed(4)) : gauge.share } : null;
  const aero = aeroChipsOf(gauge.aero, config);
  const fuel = fuelLineOf(full, safeCar, config);
  const g = gDotOf(safePose, config);
  const shifting = rpm !== null && rpm >= scale.shift;
  const lap = model && model.lap ? model.lap : {};
  const energyKey = model
    ? [model.kind, model.share, model.dir, model.clipping ? 1 : 0, model.overtake ? `${model.overtake.armed ? 1 : 0}${model.overtake.active ? 1 : 0}` : "", lap.deploy, lap.harvest, model.boost ? model.boost.level : ""].join(":")
    : "";
  const key = [speeds.map((s) => s.value).join("/"), gear, rpm ?? "", throttle, brake, g ? `${g.lat},${g.lon}` : "", aero.map((chip) => chip.state).join(","), energyKey, fuel ? `${fuel.kg ?? ""}:${fuel.lapKg ?? ""}` : ""].join("|");
  return { speeds, gear, rpm, share, shiftShare, shifting, throttle, brake, g, aero, energy: model, fuel, system: gauge.system, key };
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
    // RF-CMD-03. A routine call on the same tick must not mask a deadline.
    if (at > bestAt || (at === bestAt && (!best?.kind?.startsWith("tia-") || message.kind?.startsWith("tia-")))) {
      best = message;
      bestAt = at;
    }
  });
  return best ? { message: best, at: bestAt, age: tau - bestAt } : null;
};

/**
 * HUD-R (INCIDENTS.md §7): race seconds the message is spoken for - its length × speakSecPerChar, between
 * speakMinSec and speakMaxSec. The plate's waveform moves only while `age` is under it.
 */
export const speakSecOf = (text = "", radio = BROADCAST.radio) => {
  const chars = String(text || "").length;
  return Math.min(radio.speakMaxSec, Math.max(radio.speakMinSec, chars * radio.speakSecPerChar));
};

/** Is the message still being spoken at `age` race seconds after it came (the waveform is live only then)? */
export const speakingOf = (age, text, radio = BROADCAST.radio) => Number.isFinite(age) && age >= 0 && age < speakSecOf(text, radio);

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

/**
 * HUD-R2 (DESIGN.md §6.5; hud.json broadcast.battle): the trend of the gap in the battle graphic. `memo` is a plain
 * object the view keeps; `key` the pair (attacker|defender), `tau` race seconds, `gap` seconds. The gap now against the
 * oldest sample of the last windowSec: "closing", "opening" or "steady" (inside deadbandSec), null until the window has
 * a sample old enough or after a new pair or a step back (a replay, a skip).
 */
export const battleTrendOf = (memo, key, tau, gap, cfg = BROADCAST.battle) => {
  if (!memo || !Number.isFinite(tau) || !Number.isFinite(gap)) return null;
  if (memo.key !== key || !Array.isArray(memo.samples) || (memo.samples.length && tau < memo.samples[memo.samples.length - 1].tau)) {
    memo.key = key;
    memo.samples = [];
  }
  memo.samples.push({ tau, gap });
  while (memo.samples.length > 2 && tau - memo.samples[1].tau >= cfg.windowSec) memo.samples.shift();
  const first = memo.samples[0];
  if (tau - first.tau < cfg.windowSec * 0.5) return null;
  const delta = gap - first.gap;
  return Math.abs(delta) <= cfg.deadbandSec ? "steady" : delta < 0 ? "closing" : "opening";
};
