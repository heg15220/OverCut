/**
 * HUD-PIT HP-0 (docs/manager/HUD-PIT.md §7, rule of `kind` in §2.3): the one model of a car's energy and moving wing
 * that the onboard band (HP-1) and the driver card (HP-2) both draw - so they can never disagree. RF-SIM-05,
 * RF-SIM-08, RNF-07, SRS §6.2.
 *
 *   energyGaugeOf(rules, car, pose) → {
 *     system   rules.energy.system: "none" | "kers" | "ers" | "ers2026"
 *     kind     "boost"     the turbo's boost (1977-1988): the car is a turbo and commandsFor(rules, car).boost has
 *                          levels (race-powertrain.json turboBoost, already cut by popOffBar in 1987-88);
 *              "allowance" KERS (2009, 2011-2013): the lap's 0,4 MJ, emptied by deploying, refilled at the line;
 *              "charge"    ERS (2014-2025) and 2026: the store's charge;
 *              null        nothing to show (no system, or a car without it: 2009 without KERS, a 1985 atmospheric).
 *     share    0..1 of the store (pose.soc from the trail, else the tick's energyLive.share, else car.battery %);
 *              for "boost" the level's place in its scale (turboBoost.js boostEffectOf share)
 *     dir      "deploying" | "recovering" | "neutral": the store's own deploy power (never the MGU-H's direct
 *              feed of 2014-2025) or the harvest above the deadband `hud.json broadcast.telemetry.energy.dirDeadbandKw`
 *              (HP-1's key; 0 until it exists: any power counts)
 *     clipping the MGU-K can no longer push (engine energyLive.clipping)
 *     lap      { deploy, deployLimit, harvest, harvestLimit } MJ this lap and the era's limits (race-energy.json via
 *              ersSpecOf, as the engine publishes them; `deployLimit` null in 2026: no per-lap deploy limit)
 *     overtake { armed, active } in the seasons with the overtake mode (2026), else null
 *     aero     { kind: "drs" | "active", eligible, open, frontOpen } - eligible is the engine's flag (pose
 *              drsEligible 2011-2025 / aeroAvailable 2026), never computed here; null before 2011
 *     boost    { level, levels } for "boost", else null
 *   }
 *
 * Never a switch on years: everything comes from the rules (rulesFor / commandsFor) and the engine's numbers. Pure.
 */

import hud from "../data/balance/hud.json";
import { commandsFor } from "../engine/rules";
import { ersSpecOf } from "../engine/energy";
import { boostEffectOf } from "../engine/turboBoost";

const SYSTEMS = ["none", "kers", "ers", "ers2026"];

/** The energy system of `rules` (rulesFor output) or of a raw system name ("ers2026", as LiveRace's energyEra gives). */
export const systemOf = (rulesOrSystem) => {
  if (typeof rulesOrSystem === "string") return SYSTEMS.includes(rulesOrSystem) ? rulesOrSystem : "none";
  const system = rulesOrSystem && rulesOrSystem.energy ? rulesOrSystem.energy.system : null;
  return SYSTEMS.includes(system) ? system : "none";
};

/** The deadband of the direction arrow (kW): HP-1's hud.json key when it exists, else 0. */
export const dirDeadbandKw = (config = hud) => {
  const value = config && config.broadcast && config.broadcast.telemetry && config.broadcast.telemetry.energy ? config.broadcast.telemetry.energy.dirDeadbandKw : undefined;
  return Number.isFinite(value) ? value : 0;
};

const finite = (value) => (Number.isFinite(value) ? value : null);

/** Which way the store is going: its own deploy power or the harvest, above the deadband. */
export const directionOf = (deployKw, harvestKw, deadband = dirDeadbandKw()) => {
  if (Number.isFinite(deployKw) && deployKw > deadband) return "deploying";
  if (Number.isFinite(harvestKw) && harvestKw > deadband) return "recovering";
  return "neutral";
};

/** The rule of `kind` (§2.3): boost for a turbo with levels, else by the energy system. */
export const kindOf = (rules, car = {}) => {
  const levels = rules && typeof rules === "object" ? commandsFor(rules, car).boost || [] : [];
  if (levels.length && car && car.turbo) return "boost";
  const system = systemOf(rules);
  if (system === "none") return null;
  if (car && (car.battery === null || car.battery === undefined) && !car.energyLive) return null;
  return system === "kers" ? "allowance" : "charge";
};

/** The moving wing's state: DRS (2011-2025) or active aero (2026), from the engine's flags in the pose. */
const aeroOf = (rules, pose) => {
  if (!rules || typeof rules !== "object") return null;
  const open = (value) => Number.isFinite(value) && value > 0;
  if (rules.activeAero) return { kind: "active", eligible: pose.aeroAvailable === 1, open: open(pose.wingOpen), frontOpen: open(pose.frontWingOpen) };
  if (rules.drs && rules.drs.enabled) return { kind: "drs", eligible: pose.drsEligible === 1, open: open(pose.wingOpen), frontOpen: false };
  return null;
};

export const energyGaugeOf = (rules, car = {}, pose = {}, { deadband = dirDeadbandKw() } = {}) => {
  const safeCar = car || {};
  const safePose = pose || {};
  const system = systemOf(rules);
  const kind = kindOf(rules, safeCar);
  const live = safeCar.energyLive || null;
  const spec = rules && typeof rules === "object" && rules.energy ? ersSpecOf(rules) : null;
  const aero = aeroOf(rules, safePose);
  const overtakeMode = Boolean(rules && rules.energy && rules.energy.overtakeMode);
  const base = { system, kind, share: null, dir: "neutral", clipping: false, lap: null, overtake: null, aero, boost: null };
  if (kind === "boost") {
    const levels = commandsFor(rules, safeCar).boost;
    const level = safeCar.boost || "race";
    const effect = boostEffectOf({ year: rules.year, level, turbo: true });
    return { ...base, share: finite(effect && effect.share), boost: { level, levels } };
  }
  if (!kind) return base;
  const share = finite(safePose.soc) ?? finite(live && live.share) ?? (Number.isFinite(safeCar.battery) ? safeCar.battery / 100 : null);
  const deployKw = finite(safePose.storeDeployKw) ?? finite(live && live.storeDeployKw);
  const harvestKw = finite(safePose.harvestKw) ?? finite(live && live.harvestKw);
  const limit = (key, specKey) => (live && live[key] !== undefined ? live[key] : spec ? spec[specKey] ?? null : null);
  return {
    ...base,
    share: share === null ? null : Math.max(0, Math.min(1, share)),
    dir: directionOf(deployKw, harvestKw, deadband),
    clipping: Boolean(live && live.clipping),
    lap: {
      deploy: finite(live && live.lapDeploy),
      deployLimit: limit("deployLimitMJ", "deployPerLapMJ"),
      harvest: finite(live && live.lapHarvest),
      harvestLimit: limit("harvestLimitMJ", "harvestPerLapMJ"),
    },
    overtake: overtakeMode ? { armed: Boolean(live && live.overtakeArmed), active: Boolean(live && live.overtakeActive) } : null,
  };
};

export default energyGaugeOf;
