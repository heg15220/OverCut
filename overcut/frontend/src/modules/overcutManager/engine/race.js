/**
 * A Grand Prix, lap by lap.
 *
 * Trayectoria runs a race in one draw because the player never watches it. The
 * manager does watch: from the pit wall, with the timing tower ticking, the rain
 * coming in and two cars to call into the pits. So this engine keeps the same
 * idea of pace - Trayectoria's `paceOf`, car and driver standardised against the
 * field and weighted by era - and spends it one lap at a time.
 *
 * A lap time is built from, in order:
 *
 *   base       the real winner's average lap at that venue, from f1db, so Monaco
 *              laps look like Monaco laps and the 1950s Nürburgring like itself.
 *   pace       Trayectoria's pace points, converted to seconds. Rain compresses
 *              them, which is why wet races are where upsets live.
 *   tyres      compound offset plus accumulated wear, with a cliff past the
 *              tyre's life, and a heavy price for the wrong tyre on a wet or
 *              drying track. Wear runs faster for a hot tyre, a hot track, a
 *              pushing driver and a car sitting in someone's wake.
 *   heat       a tyre has a working window: a cold out-lap costs time (less with
 *              blankets, from 1995) and so does overheating.
 *   fuel       the weight on board - the stint's load in the refuelling years,
 *              the whole race's otherwise - and the mixture: rich is quicker,
 *              thirstier, and a car that runs dry is out.
 *   battery    KERS (2009, 2011-13) and hybrid ERS (2014-): harvest, hold or
 *              deploy, against the charge left.
 *   track      rubber going down through a dry race makes it quicker.
 *   wake       dirty air behind a car less than a second ahead, by era.
 *   mode       save / normal / push, traded against wear, failures and mistakes.
 *   problems   setup, damage and a slow puncture of a problem - a misfire, a
 *              stuck gear - that can be fixed in the pits or end the race.
 *   noise      a driver's own lap-to-lap scatter, wider for the inconsistent.
 *
 * Then the field is ordered by elapsed time and the one thing a stopwatch does
 * not know is applied: you cannot drive through the car in front. A car that
 * catches another has to pass it, with a chance set by the circuit, the
 * difference in underlying pace (not a lucky lap), DRS, the battery, a cold
 * tyre on the car ahead and racecraft; if it fails it sits in the dirty air.
 * Passes and mistakes happen at real corners of the circuit (see `venue.js`),
 * leaders lap backmarkers under blue flags, and every lap leaves each car's
 * line crossings behind so the live view can replay it on the track.
 *
 * Everything is driven by one seeded stream, so the same weekend with the same
 * calls replays identically, and a headless run (`runToFinish`) is the exact
 * race the live view would have shown. Race control (yellows, red flags,
 * investigations and penalties) draws from a second stream of the same seed, so
 * adding it did not reshuffle the race it watches.
 *
 * Rules by era (SRS 6.2, RNF-07, criterio 7.2): nothing here asks for the year.
 * Every rule - refuelling, energy system, compounds, tyre changes, two-compound
 * rule, qualifying format, top-ten start tyres, DRS, SC/VSC, red-flag restart,
 * penalty types, unit limits, fastest-lap point - comes from `rulesFor(era)`
 * (engine/rules.js: the season pack, or curated/era-defaults.json), and every
 * balance number by era from data/balance/race-eras.json. The year-taking
 * exports (`compoundsFor(year)`, `refuellingEra(year)`, ...) still accept a
 * year, or an era profile, and answer through the same resolver.
 */

import { clamp, createStream } from "../../overcutTrayectoria/engine/rng";
import { addTilt, fadeTilt, normaliseFormRisk } from "./drivers/form";
import { fieldMomentsOf as trayectoriaMomentsOf, paceOf as trayectoriaPaceOf, wetSkillBonus } from "../../overcutTrayectoria/engine/race";
import { driverPaceShiftOf, extractionMomentsOf } from "./drivers/model";
import { WEATHER, gripFactorFor } from "../../overcutTrayectoria/engine/weather";
import {
  INTER_CAPACITY_MM, WEATHER_BALANCE as WB, aquaplaningOf, depthOfWetness, gripRatio, sprayLevelOf, sprayLossOf, sprayRiskOf, tyreForWetness as tyreForWater, trackTargetOf,
  updateLapWater, wetTyreAgeTime, weatherTimeline as weatherOf, climateTrackTempOf, refreshOutlook, rubberAtSessionStart,
} from "./weather";
import { changesOf } from "./weather/guidance";
import { circuitFor } from "./venue";
import { boostEffectOf, boostLevelsFor } from "./turboBoost";
import { reviewCase, reviewDelay } from "./tia";
import { byYear, WET_CONTROL, commandsFor, drsControlEvent, drsOpen, drsStatus, penaltyFor, pitLaneSpeedFor, raceBalance as BALANCE, rulesFor, wetDrsClosed } from "./rules";
import { boxQueue, circuitIdOf, pitLaneFor, previewPit, scTrainSpacingSec } from "./sim/pitLane";
import { expectedStationary, planStop } from "./sim/pitStop";
import refuellingBalance from "../data/balance/refuelling.json";
import { fullLapsOf, lengthWearOf, windowLapsOf } from "./raceLength";
import { TACTICS_ENERGY, battleAssistModeOf, ersEndgameModeOf, fuelReserveKgOf, fuelSpecOf, fuelSpendMixOf } from "./energy";
import raceEnergy from "../data/balance/race-energy.json";
import strategyBalance from "../data/balance/race-strategy.json";
import { simulateWindow, trafficAllowance, validSequence } from "./strategyWindow";
import {
  RELIABILITY as REL, calibrationFor, contactOutcome, debrisLapsOf, failureDetailOf, debrisPunctureChanceOf, floorDamageChancesOf, floorLossOf, leavesDebris, pickGroup, raceHazards, turnOnePlan,
  wetRiskOf,
} from "./incidents";
import { quickTeamSwap, requestTeamOrder } from "./teamOrders";
import { tacticsForPace } from "./paceTactics";
import simBalance from "../data/balance/race-sim.json";
import physicsBalance from "../data/balance/race-physics.json";
import { callStream, incidentCallOf, placeOf, raceRiskOf, temperOf } from "./raceControl";
import { circuitScFactor, deployNeutralisation, extendNeutralisation, pitClosedFor, pitLaneShut, wetReleaseEvent, wetReleaseOf, wetStartOf } from "./sim/safetyCar";
import {
  TYRE_THERMAL, airOf, coldForPass, freshSet, gridSet, gripC, heatCost, heatInputs, hotForRadio, hotForSave, lapHeat, legacyIndexOf, windowFor,
} from "./tyres/thermal";
import {
  DRIVER_BALANCE, aiDefenceStyleOf, contactFactorOf, mistakeFactorOf, passSkillTerm, raceFormOf, skillZ, startSkillTime, volatilityFactorOf, wearSkillOf,
} from "./drivers/skills";

export { commandsFor, drsOpen, rulesFor };

/**
 * DRV-ML (RF-STF-02, RF-SIM-02; drivers/model.js): the field's moments with the mean of the trained model's
 * extraction, and the pace of an entrant with the driver part the model measured. Every pace below - quick
 * mode, createRace (the step simulator's car.pace), qualifying and the sessions - goes through these two.
 */
export const fieldMomentsOf = (entrants) => ({ ...trayectoriaMomentsOf(entrants), extraction: extractionMomentsOf(entrants) });

// RF-SIM-11: rain on a half-dry track asks the same of a driver as a soaked one, so his wet bonus is the wet's in both.
const mixedAsWet = ({ entrant, weather, era }) =>
  weather === WEATHER.MIXED ? wetSkillBonus(entrant, WEATHER.WET, era) * gripFactorFor(WEATHER.WET) - wetSkillBonus(entrant, weather, era) * gripFactorFor(weather) : 0;
const paceOf = (args) => trayectoriaPaceOf(args) + driverPaceShiftOf(args) + mixedAsWet(args);

/** The rules of a race: its era profile when it has one (pack regulations or a year), else the bare year. */
export const rulesOf = (era, year) => rulesFor(era && typeof era === "object" && (era.year !== undefined || era.regulations) ? era : year);

// ------------------------------------------------------------------ tyres

/** The compounds a team could choose between, by era (RF-WKD-05; era-defaults `compounds`). Takes a year or an era. */
export const compoundsFor = (eraOrYear) => [...rulesFor(eraOrYear).tyres.compounds];

/** Wear in seconds per lap of age, and how many laps before the cliff (race-eras.json `tyres.dry`). */
const DRY_TYRES = BALANCE.tyres.dry;
const WORN = BALANCE.tyres.worn;

/**
 * Era softening: older dry tyres wore less but the difference between them was
 * smaller too (race-eras.json `tyres.eraScale`: 1982-2006 two compounds,
 * closer together, and longer lives). Pure; for the step simulator.
 */
export const tyreSpec = (compound, eraOrYear) => {
  const spec = DRY_TYRES[compound] || DRY_TYRES.hard;
  const scale = rulesFor(eraOrYear).tyres.scale;
  if (compound === "dry" || (scale.offset === 1 && scale.wear === 1 && scale.life === 1)) return spec;
  return { offset: spec.offset * scale.offset, wear: spec.wear * scale.wear, life: Math.round(spec.life * scale.life) };
};

/** How far a set is into its last share of life (race-eras.json tyres.worn): 0 above fromLeft, 1 at the end of its life, more past it. */
export const wornDepthOf = (used) => Math.max(0, (used - (1 - WORN.fromLeft)) / WORN.fromLeft);

/** RF-SIM-03: the seconds a lap a worn-out set loses on top of its even wear - each point of life costs more than the last. */
export const wornTimeOf = (used) => WORN.paceSec * wornDepthOf(used) ** 2;

/** RF-SIM-09: the chance a lap that a worn-out set lets go, harder in a harder pace mode. */
export const blowoutChanceOf = (used, mode = "normal") => Math.min(WORN.blowoutMax, WORN.blowoutChance * wornDepthOf(used) ** WORN.blowoutPower * (MODES[mode]?.wear ?? 1));

export const isWetTyre = (compound) => compound === "inter" || compound === "wet";
const wetSetWorn = (car, rules) => isWetTyre(car.compound) && tyreLifeUsed(car, rules) > WORN.changeAt;

/**
 * Seconds a tyre costs on a track that is `wetness` wet (0 dry, 1 = the full wet's water
 * capacity), over the dry race pace `baseLap` (RF-SIM-03, RF-SIM-11): the compound's grip
 * against the water on the line (engine/weather gripRatio: slick, inter and wet cross where
 * they did in real wet races, OpenF1) plus, on slicks, the compound offset, wear and cliff, and
 * on the wet-weather tyres their wear and overheating on a dry track. Outside its window the
 * price climbs steeply - calling the switch at the right lap is the decision of a wet race.
 */
export const tyreTime = ({ compound, age, wetness, year, era, wearFactor = 1, baseLap = WB.grip.fallbackBaseLap }) => {
  const h = depthOfWetness(wetness);
  const water = baseLap * (gripRatio(compound, h) - 1);
  if (compound === "inter" || compound === "wet") return water + wetTyreAgeTime(compound, age, h) + wornTimeOf(age / BALANCE.tyres.wetLifeLaps);
  const spec = tyreSpec(compound, era ?? year);
  const wear = spec.wear * wearFactor * age;
  return spec.offset + wear + wornTimeOf(age / spec.life) * wearFactor + water;
};

/** Which tyre a sensible team wants for this much water: the crossovers (engine/weather). */
export const tyreForWetness = tyreForWater;

// ------------------------------------------------------------- the weekend

/** How much each grid slot holds you up at the start, in seconds. */
const START_SPACING = BALANCE.start.gridSpacing;

/** Save / normal / push (race-eras.json `modes`): time, wear, failure risk and mistakes. */
const MODES = BALANCE.modes;

export const MODE_KEYS = Object.keys(MODES);

/** Pure: the effect of a pace mode, for the step simulator. */
export const modeEffect = (mode) => MODES[mode] || MODES.normal;

const PIT = BALANCE.pit;

/**
 * RF-SIM-12 / SRS 6.2 (WP6): the pit lane of a race - its speed limit for the era, circuit and
 * date (rules.js pitLaneSpeedFor), and what driving it costs against the track
 * (engine/sim/pitLane.js pitLaneFor: the lane's geometry, the limit, braking into the box and
 * the launch out of it). Computed once in createRace and kept on `state.pitLane`, so the quick
 * mode charges exactly the loss the step mode drives (SRS 4.2).
 */
export const pitLaneOf = ({ circuit, race, rules, baseLap = race.baseLap }) => {
  const circuitId = circuitIdOf(race, circuit.ref);
  const kmh = pitLaneSpeedFor(rules, { circuitId, date: race.date || null });
  const lane = pitLaneFor(circuit, { kmh, baseLap, circuitId });
  const r = (x) => Math.round(x * 1000) / 1000;
  return { kmh, circuitId, stop: r(lane.stop), through: r(lane.through), sc: r(lane.sc), vsc: r(lane.vsc) };
};

/**
 * Time lost in the pit lane at racing speed (RF-SIM-12), less under a safety car or VSC.
 * Takes the race state (its physical pit lane, `state.pitLane`) or, for callers without a
 * circuit (strategy read-outs, old saves), a base lap: then the old share-of-the-lap estimate.
 * `through` = a drive-through (no braking to a stop in the box).
 */
export const pitLaneLoss = (stateOrBaseLap, sc = null, { through = false } = {}) => {
  const lane = stateOrBaseLap && typeof stateOrBaseLap === "object" ? stateOrBaseLap.pitLane : null;
  if (lane) return sc ? (sc.virtual ? lane.vsc : lane.sc) : through ? lane.through : lane.stop;
  const baseLap = typeof stateOrBaseLap === "number" ? stateOrBaseLap : stateOrBaseLap.race.baseLap;
  return clamp(baseLap * PIT.laneShare, PIT.laneMin, PIT.laneMax) * (sc ? (sc.virtual ? PIT.laneUnderVsc : PIT.laneUnderSc) : 1);
};

/**
 * Seconds a strategist expects the car to stand in the box (RF-SIM-12, RF-STF-07): the era's
 * stop by stages (engine/sim/pitStop.js expectedStationary, race-pit.json `pitStop`) with the
 * fuel in the refuelling years running alongside the wheels, scaled by the crew. `fuelOnly` is
 * a stop that changes no tyres (2005). Takes `year` or `era`.
 */
export const stationaryTime = ({ year, era, refuel = 0, crew = 60, fuelOnly = false, kgPerLap = null }) =>
  expectedStationary({ rules: rulesFor(era ?? year), crew, tyres: !fuelOnly, refuelLaps: refuel, kgPerLap });

/** The crew's own stream (RF-SIM-12, RNF-05): same seed, its own draws, so a stop never reshuffles the race. */
export const crewStream = (state) => {
  if (!state._crew) state._crew = createStream(`${state.seed}::crew`);
  return state._crew;
};

/**
 * SIM-7 (RNF-05): the track-limits and the damage streams - their own draws, so neither moves any other
 * roll. The step simulator has its own pair (sim.streams.limits / damage, `seed::step::*`).
 */
export const limitsStream = (state) => {
  if (state._sim && state._sim.streams.limits) return state._sim.streams.limits;
  if (!state._limits) state._limits = createStream(`${state.seed}::limits`);
  return state._limits;
};

export const damageStream = (state) => {
  if (state._sim && state._sim.streams.damage) return state._sim.streams.damage;
  if (!state._damage) state._damage = createStream(`${state.seed}::damage`);
  return state._damage;
};

/** RF-SIM-04: does this era refuel in the race? Takes a year or an era. */
export const refuellingEra = (eraOrYear) => rulesFor(eraOrYear).refuelling;

/**
 * RF-SIM-04 (engine/energy.js fuelSpecOf): this race's fuel - kg a lap on the standard mix (the
 * era's flow along the circuit's trace), what a lap of fuel on board costs a lap (kg x s/kg), the
 * era's limit and, without refuelling, the laps of fuel a car starts with. The fuel ledger
 * (`car.fuel`) is kept in laps of fuel; kg = laps x kgPerLap.
 */
export const raceFuelOf = ({ race, rules, laps = raceLaps(race), year = rules.year }) =>
  fuelSpecOf({ rules, circuit: circuitFor(race, year), laps, baseLap: race.baseLap, lengthKm: race.lengthKm ?? null });

/** A race state's fuel spec (computed again for an old save or a postMessage copy without it). */
const fuelOfState = (state) => {
  if (!state.fuelSpec) state.fuelSpec = raceFuelOf({ race: state.race, rules: stateRules(state), laps: state.laps, year: state.year });
  return state.fuelSpec;
};

/**
 * Pure (RF-SIM-04): seconds the fuel on board costs a lap, `perLap` the seconds a lap of fuel
 * costs (raceFuelOf secPerLap). In the refuelling years the stint's load; otherwise the race's
 * load against the half-tank the reference lap was run on.
 */
export const fuelTime = ({ fuel, refuel, fuelStart, perLap }) => (refuel ? fuel * perLap : (fuel - fuelStart / 2) * perLap);

// ------------------------------------------------------------- strategy

/**
 * Total tyre-and-fuel cost of a plan, in seconds, against a perfect car - the
 * number the strategist compares candidate plans on.
 */
/**
 * RF-SIM-13 (08/12/2026): what one stint costs the strategist - its tyre (offset, wear, the cliff as the race charges it)
 * and, where cars refuel, the fuel it carries. planCost adds the stints up; optimalStops lays the stops where the sum is
 * least. `perStint` false: without tyre changes (2005) the set runs the whole race, a stint only costs its fuel.
 */
const stintCoster = ({ rules, year, era, wearFactor, fuelSpec }) => {
  const FUEL_PER_LAP = fuelSpec.secPerLap;
  const tyreCost = (compound, length) => {
    const spec = tyreSpec(compound, era ?? year);
    let cost = spec.offset * length + (spec.wear * wearFactor * (length * (length - 1))) / 2;
    // The cliff as the race charges it (tyreTime on car.tyreWear): wear accrues at `wearFactor` a
    // lap, so a gentle circuit stretches the tyre's life in laps and a harsh one shortens it (WP11).
    for (let lap = 0; lap < length; lap += 1) {
      cost += wornTimeOf((lap * wearFactor) / spec.life);
    }
    // A plan never runs a set past its life (strategy.maxLifeShare, petición del usuario del 08/12/2026): the cliff's
    // cost alone made 21-24-lap stints on a 17-lap soft the cheapest. A steep penalty, not a ban, so a plan always exists.
    const over = (length - 1) * wearFactor - spec.life * BALANCE.strategy.maxLifeShare;
    if (over > 0) cost += over * BALANCE.strategy.overLifePenalty;
    return cost;
  };
  const fuelCost = (length) => (rules.refuelling ? (FUEL_PER_LAP * (length * (length + 1))) / 2 : 0);
  return { tyreCost, fuelCost, stint: (compound, length) => (rules.tyres.changesInRace ? tyreCost(compound, length) : 0) + fuelCost(length) };
};

const planCost = ({ plan, laps, year, era, baseLap, wearFactor, crew = 60, laneLoss = null, stopScale = 1, fuel = null }) => {
  const rules = rulesFor(era ?? year);
  // RF-SIM-04: the race's fuel (raceFuelOf: a lap of fuel in seconds a lap, kg a lap); without a circuit, the era's fallback.
  const fuelSpec = fuel ?? fuelSpecOf({ rules, circuit: null, laps, baseLap });
  const stints = stintLengths(plan, laps);
  const refuelling = rules.refuelling;
  const tyreChanges = rules.tyres.changesInRace;
  const coster = stintCoster({ rules, year, era, wearFactor, fuelSpec });
  let cost = 0;
  stints.forEach((length, index) => {
    cost += coster.stint(plan.compounds[Math.min(index, plan.compounds.length - 1)], length);
  });
  // Without tyre changes (2005) one set runs the whole race, whatever the fuel stops.
  if (!rules.tyres.changesInRace) cost += coster.tyreCost(plan.compounds[0], laps);
  const stops = plan.stops.length;
  // The two-compound rule (from 2007): a dry race on one compound costs a penalty; the plan pays it up front.
  const mandatory = rules.tyres.mandatoryDryCompounds;
  if (mandatory >= 2 && new Set(plan.compounds).size < mandatory) cost += rules.strategy.twoCompoundPenalty;
  if (refuelling && stops === 0 && rules.strategy.minStops > 0) cost += rules.strategy.refuelNoStopCost;
  const refuel = refuelling ? laps / Math.max(1, stops + 1) : 0;
  cost += stops * stopScale * ((laneLoss ?? pitLaneLoss(baseLap)) + stationaryTime({ era: era ?? year, refuel, crew, fuelOnly: refuelling && !tyreChanges, kgPerLap: fuelSpec.kgPerLap }));
  return cost;
};

export const stintLengths = (plan, laps) => {
  const marks = [0, ...plan.stops, laps];
  const lengths = [];
  for (let index = 1; index < marks.length; index += 1) lengths.push(Math.max(1, marks[index] - marks[index - 1]));
  return lengths;
};

/** Evenly spaced stop laps for a number of stops. */
export const spacedStops = (count, laps) =>
  Array.from({ length: count }, (_, index) => Math.round((laps * (index + 1)) / (count + 1)));

/**
 * The plans a strategist would consider: zero to three stops, every sensible
 * sequence of compounds, and - from 2007 - only those that use two different
 * dry compounds, because the rules said so.
 */
const candidatePlans = (eraOrYear, laps, firstCompound = null) => {
  const rules = rulesFor(eraOrYear);
  const compounds = rules.tyres.compounds;
  const { minStops, maxStops } = rules.strategy;
  const mandatory = rules.tyres.mandatoryDryCompounds;
  const tyreChanges = rules.tyres.changesInRace;
  const plans = [];
  for (let stops = minStops; stops <= maxStops; stops += 1) {
    const sequences = [[]];
    for (let stint = 0; stint <= stops; stint += 1) {
      const next = [];
      sequences.forEach((sequence) => compounds.forEach((compound) => next.push([...sequence, compound])));
      sequences.splice(0, sequences.length, ...next);
    }
    sequences
      .filter((sequence) => mandatory < 2 || new Set(sequence).size >= mandatory)
      // No tyre changes in the race (2005): the stops are for fuel, the set stays on.
      .filter((sequence) => tyreChanges || new Set(sequence).size === 1)
      // Top-ten start tyres (2010-2021): the first stint is the qualifying tyre.
      .filter((sequence) => !firstCompound || sequence[0] === firstCompound)
      .forEach((sequence) => {
        // Softer tyres early, when the car is heaviest and the order is decided.
        const stopsAt = spacedStops(stops, laps);
        plans.push({ stops: stopsAt, compounds: sequence });
        if (stops === 1) {
          plans.push({ stops: [Math.round(laps * 0.36)], compounds: sequence });
          plans.push({ stops: [Math.round(laps * 0.62)], compounds: sequence });
        }
      });
  }
  return plans;
};

/**
 * RF-SIM-13 (petición del usuario del 08/12/2026: la parada propuesta tiene que cuadrar con la vida del neumático): the
 * stop laps that make a compound sequence cheapest under the stint cost (stintCoster), found exactly by dynamic
 * programming over the stint lengths (each ≥ strategy.minStintLaps). Before, only evenly spaced stops (and 36 % / 62 %
 * of the race for one stop) were tried: in Bahrain 2024 the shortest soft stint on offer was 21 laps for a 17-lap tyre,
 * and every car stopped at 104-125 % of its life.
 */
export const optimalStops = ({ compounds, count, laps, stint, minLen = 2 }) => {
  if (count <= 0) return [];
  const stints = count + 1;
  const cost = Array.from({ length: stints }, (_, k) => {
    const compound = compounds[Math.min(k, compounds.length - 1)];
    const row = new Float64Array(laps + 1);
    for (let l = 1; l <= laps; l += 1) row[l] = stint(compound, l);
    return row;
  });
  // best[k][L]: the cheapest way to cover L laps with the first k + 1 stints; from[k][L] its last stint's length.
  const best = Array.from({ length: stints }, () => new Float64Array(laps + 1).fill(Infinity));
  const from = Array.from({ length: stints }, () => new Int32Array(laps + 1));
  for (let L = minLen; L <= laps; L += 1) {
    best[0][L] = cost[0][L];
    from[0][L] = L;
  }
  for (let k = 1; k < stints; k += 1) {
    for (let L = (k + 1) * minLen; L <= laps; L += 1) {
      for (let l = minLen; l <= L - k * minLen; l += 1) {
        const c = best[k - 1][L - l] + cost[k][l];
        if (c < best[k][L]) {
          best[k][L] = c;
          from[k][L] = l;
        }
      }
    }
  }
  const lengths = [];
  let L = laps;
  for (let k = stints - 1; k >= 0; k -= 1) {
    const l = from[k][L];
    lengths.unshift(l);
    L -= l;
  }
  const stops = [];
  let at = 0;
  for (let k = 0; k < count; k += 1) {
    at += lengths[k];
    stops.push(at);
  }
  return stops;
};

/** The cheapest stop laps for a plan's compounds and stop count on this race (the strategist's and the player's, RF-SIM-13). */
export const plannedStopsFor = ({ compounds, count, year, era, laps, baseLap, profile, wearScale = 1, fuel = null, trackWear = 1 }) => {
  const rules = rulesFor(era ?? year);
  const fuelSpec = fuel ?? fuelSpecOf({ rules, circuit: null, laps, baseLap });
  const coster = stintCoster({ rules, year, era, wearFactor: wearFactorFor(profile) * wearScale * trackWear, fuelSpec });
  return optimalStops({ compounds, count, laps, stint: coster.stint, minLen: BALANCE.strategy.minStintLaps });
};

/** How hard a circuit is on tyres. */
export const wearFactorFor = (profile) => clamp(0.75 + (profile.aero ?? 0.6) * 0.35 + ((profile.attrition ?? 1) - 1) * 0.4, 0.6, 1.35);

/** The best plan for a dry race, plus its cost so alternatives can be compared. */
const rankPlans = ({ year, era, laps, baseLap, profile, crew = 60, firstCompound = null, laneLoss = null, wearScale = 1, stopScale = 1, fuel = null, trackWear = 1 }) => {
  // WX-2: `trackWear`, the asphalt's mean factor on the wear over the race (meanTrackWearOf), as the race charges it.
  const wearFactor = wearFactorFor(profile) * wearScale * trackWear;
  const rules = rulesFor(era ?? year);
  const fuelSpec = fuel ?? fuelSpecOf({ rules, circuit: null, laps, baseLap });
  const { stint } = stintCoster({ rules, year, era, wearFactor, fuelSpec });
  // RF-SIM-13: each compound sequence with its own best stop laps (optimalStops), not only evenly spaced ones.
  const seen = new Set();
  const ranked = candidatePlans(era ?? year, laps, firstCompound)
    .map((plan) => ({ ...plan, stops: optimalStops({ compounds: plan.compounds, count: plan.stops.length, laps, stint, minLen: BALANCE.strategy.minStintLaps }) }))
    .filter((plan) => {
      const key = `${plan.stops.join(",")}|${plan.compounds.join(",")}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((plan) => ({ plan, cost: planCost({ plan, laps, year, era, baseLap, wearFactor, crew, laneLoss, stopScale, fuel }) + plan.stops.length * trafficAllowance(profile) }))
    .sort((a, b) => a.cost - b.cost);
  return ranked;
};

export const suggestPlan = (options) => {
  const { era, year, firstCompound } = options;
  const ranked = rankPlans(options);
  if (!ranked[0] && firstCompound) return suggestPlan({ ...options, firstCompound: null });
  return ranked[0] ? { ...ranked[0].plan, cost: ranked[0].cost } : { stops: [], compounds: [compoundsFor(era ?? year)[0]], cost: 0 };
};

/** The cost of any plan the player builds, for the "+4.2 s against the best" read-out. */
export const evaluatePlan = ({ plan, year, era, laps, baseLap, profile, crew, laneLoss = null, wearScale = 1, stopScale = 1, fuel = null, trackWear = 1 }) =>
  planCost({ plan, laps, year, era, baseLap, wearFactor: wearFactorFor(profile) * wearScale * trackWear, crew, laneLoss, stopScale, fuel }) + plan.stops.length * trafficAllowance(profile);

/**
 * WP11 (SIM-FISICA §5; RF-SIM-13, SRS 6.1 guided anchor): the real stops of this Grand Prix
 * (race.pitStops, f1db median via the pack) decide how its strategists plan, through one scale
 * found so that the best dry plan of an average car has that many stops
 * (race-eras.json strategy.realStops):
 *   wearScale  without refuelling, where tyres are changed: how hard the circuit was on tyres
 *              that year. It scales the wear the race charges too (car.wearFactor).
 *   stopScale  in refuelling eras, where fuel and track position decide: what a stop is worth
 *              to the strategist (planning only; the race charges the physical loss).
 * Both 1 without real stops, where tyres are not changed and fuel is not taken (2005 is fuel
 * only: it calibrates stopScale), or when the real race was wet (refLaps). With a half-stop
 * median (1.5) the scale sits where the plan changes from one count to the other.
 * WX-2: the plans it counts stops on see the asphalt's mean factor of a normal dry Sunday in the Grand Prix's
 * climate (strategyTrackWearOf, `trackWear`), so the scale is what is left of the real stops once the circuit's
 * abrasion at its usual track temperature is counted; createRace plans with that day's own factor (planWear).
 */
// Custom sprint and race lengths are explicit. Legacy calendars retain their five-lap floor.
export const raceLaps = race => (race.fullLaps ? race.laps : Math.max(race.personalized ? 1 : 5, race.laps || 60));
const scaleCache = new Map();

/**
 * What a strategist plans with before the race is built (career.js defaultPlan, planDelta): this
 * circuit's pit-lane loss (pitLaneOf) and the scales of strategyScales, the same createRace uses.
 */
export const strategyContextOf = ({ race, era, year }) => {
  const rules = rulesOf(era, year);
  const laps = raceLaps(race);
  const pitLane = pitLaneOf({ circuit: circuitFor(race, year), race, rules });
  const fuel = raceFuelOf({ race, rules, laps, year: rules.year ?? year });
  // Before the race (no afternoon drawn yet): the asphalt's factor of the Grand Prix's climate (WX-2).
  const trackWear = strategyTrackWearOf({ race, rules, laps, year: rules.year ?? year });
  return { laneLoss: pitLane.stop, fuel, trackWear, ...strategyScales({ race, rules, laps, laneLoss: pitLane.stop, fuel, trackWear }) };
};
export const strategyScales = (options) => {
  const { race, laps, rules, laneLoss = null } = options;
  if (!race.fullLaps) return realStopScales(options);
  // A shortened race: the circuit is as hard on tyres as its real distance says, and each lap wears more (raceLength.js).
  const real = { ...race, laps: race.fullLaps, fullLaps: undefined };
  const full = rules.full ?? rules;
  const scales = realStopScales({ race: real, rules: full, laps: real.laps, laneLoss, fuel: raceFuelOf({ race: real, rules: full, laps: real.laps }),
    trackWear: strategyTrackWearOf({ race: real, rules: full, laps: real.laps }) });
  return { ...scales, wearScale: scales.wearScale * lengthWearOf(race, laps) };
};
const realStopScales = ({ race, rules, laps, baseLap = race.baseLap, laneLoss = null, fuel = null, trackWear = null }) => {
  const neutral = { wearScale: 1, stopScale: 1 };
  // Full tanks in a refuelling season: its real stops were made for fuel and say nothing of the wear (engine/refuelling.js).
  if (rules.fullTank) return { ...neutral, wearScale: byYear(refuellingBalance.fullTank.wearScale, rules.year).value };
  const real = race.pitStops;
  const cfg = BALANCE.strategy.realStops;
  if (!real || !(real.median >= 0)) return neutral;
  const kind = rules.refuelling ? "stopScale" : rules.tyres.changesInRace ? "wearScale" : null;
  if (!kind) return neutral;
  const ref = race.refLaps;
  if (ref && ref.pole > 0 && ref.fastestRaceLap > ref.pole * cfg.wetRaceRatio) return neutral;
  const wear = Number.isFinite(trackWear) ? trackWear : strategyTrackWearOf({ race, rules, laps });
  const key = `${kind}|${rules.year}|${race.round}|${race.name}|${laps}|${baseLap}|${laneLoss}|${real.median}|${fuel ? fuel.secPerLap : null}|${wear}`;
  if (scaleCache.has(key)) return scaleCache.get(key);
  const plans = new Map();
  const planWith = (scale) => {
    if (!plans.has(scale)) plans.set(scale, suggestPlan({ era: rules, laps, baseLap, profile: race.profile, laneLoss, fuel, trackWear: wear, [kind]: scale }));
    return plans.get(scale);
  };
  const stopsWith = (scale) => planWith(scale).stops.length;
  // With the real count at the era's most stops every harsher scale gives it too, even those where no set lasts its
  // stint: a circuit is never so hard that its own best plan runs out of tyres.
  const lasts = (scale) => {
    const plan = planWith(scale);
    const wearFactor = wearFactorFor(race.profile) * scale * wear;
    return stintLengths(plan, laps).every((length, i) => (length - 1) * wearFactor <= tyreSpec(plan.compounds[i], rules).life * BALANCE.strategy.maxLifeShare);
  };
  const ratio = (cfg.scaleMax / cfg.scaleMin) ** (1 / (cfg.steps - 1));
  const grid = Array.from({ length: cfg.steps }, (_, k) => cfg.scaleMin * ratio ** k);
  // More wear means more stops; a dearer stop means fewer: read the grid so the count rises.
  const counts = grid.map(stopsWith);
  if (kind === "stopScale") {
    grid.reverse();
    counts.reverse();
  }
  const lo = Math.floor(real.median);
  const hi = Math.ceil(real.median);
  let scale;
  if (lo === hi) {
    // The geometric middle of the scales that give exactly the real count (or the nearest count).
    const best = Math.min(...counts.map((count) => Math.abs(count - lo)));
    const all = grid.filter((_, k) => Math.abs(counts[k] - lo) === best);
    const lasting = kind === "wearScale" ? all.filter(lasts) : all;
    const hits = lasting.length ? lasting : all;
    scale = Math.sqrt(hits[0] * hits[hits.length - 1]);
  } else {
    // Between two counts: the step where the plan goes from `lo` stops to `hi`.
    const k = counts.findIndex((count) => count >= hi);
    scale = k > 0 ? Math.sqrt(grid[k - 1] * grid[k]) : k === 0 ? grid[0] : grid[grid.length - 1];
  }
  const out = { ...neutral, [kind]: scale };
  scaleCache.set(key, out);
  return out;
};

// ------------------------------------------------------------- weather

/**
 * The whole afternoon's weather, decided before the start (RF-SIM-11): engine/weather's seven
 * states on the circuit's own chain (ERA5 climatology by month), the water on the line, off it
 * and per sector, and Friday's forecast with the weather centre's accuracy (RF-HQ-02). Its own
 * streams (`seed::weather`, `seed::forecast`), so the forecast never moves the weather. The live
 * outlook is issued again every lap (refreshOutlook).
 */
export const weatherTimeline = weatherOf;

// ------------------------------------------------------------- qualifying

/**
 * Saturday. One flying lap per session, the car's pace plus a qualifying skill
 * and a mistake term that the player's risk choice trades against speed.
 */
/**
 * The deterministic part of a qualifying lap (no style, mistake or scatter): the car's
 * pace on the day, the driver's one-lap skill and what practice prepared. Shared by the
 * quick qualifying below and the playable sessions (engine/sessionSim), so both read the
 * same field (RF-WKD-02).
 */
export const qualifyingPaceOf = ({ entrant, race, era, wetness = 0, practice = {}, moments, anchor = null }) => {
  const spp = race.baseLap * 0.0012;
  const edge = qualifyingEdgeOf({ entrant, race, era, wetness, moments });
  const prep = practice[entrant.id] || {};
  // WP10 (RF-WKD-02): with the real pole of the pack, the field's quickest car in the dry is
  // anchored to it and everyone else keeps their gap; otherwise the old reference.
  const reference = anchor ? anchor.pole + anchor.top * spp + 0.1 * wetness * race.baseLap : race.baseLap * (0.985 + 0.1 * wetness);
  return reference - edge * spp + (prep.setup ?? 0) + (prep.quali ?? 0);
};

/** Pace plus one-lap skill, in pace points: what separates cars in qualifying. */
const qualifyingEdgeOf = ({ entrant, race, era, wetness = 0, moments }) => {
  const weather = wetness >= 0.55 ? WEATHER.WET : wetness >= 0.2 ? WEATHER.MIXED : WEATHER.DRY;
  const pace = paceOf({ entrant, race, era, seasonProgress: 0.5, weather, moments });
  const skill = (((entrant.qualifying ?? 50) - 50) / 20) * era.fieldSigma * 0.32;
  return pace + skill;
};

/**
 * WP10 (SIM-FISICA §5; RF-SIM-02, RF-WKD-02): the pole the field is anchored to - the pack's
 * real pole (race.qualifyingRef, engine/packs/refLaps.js) for the best dry edge of these
 * entrants - or null without a reference (seasons without a pack, older saves).
 */
export const qualifyingAnchorOf = ({ entrants, race, era, moments = fieldMomentsOf(entrants) }) => {
  if (!(race.qualifyingRef > 0) || !entrants.length) return null;
  const top = Math.max(...entrants.map((entrant) => qualifyingEdgeOf({ entrant, race, era, wetness: 0, moments })));
  return { pole: race.qualifyingRef, top };
};


export const runQualifying = ({ entrants, race, era, year, wetness = 0, practice = {}, risk = {}, stream }) => {
  const moments = fieldMomentsOf(entrants);
  const anchor = qualifyingAnchorOf({ entrants, race, era, moments });
  // Knockout Q1-Q3 or a single session, as the era's qualifying format says (RF-WKD-01).
  const sessions = rulesOf(era, year).qualifying.knockout ? knockoutSplit(entrants.length) : null;

  const lapOf = (entrant) => {
    const base = qualifyingPaceOf({ entrant, race, era, wetness, practice, moments, anchor });
    const style = risk[entrant.id] || "normal";
    const styleGain = style === "push" ? -0.14 : style === "safe" ? 0.12 : 0;
    const mistakeChance = (style === "push" ? 0.09 : style === "safe" ? 0.02 : 0.045) * (1 + wetness);
    const mistake = stream.chance(mistakeChance) ? stream.range(0.6, 2.4) : 0;
    const noise = stream.normal(0, era.paceVolatility * 0.042 * (1 + wetness));
    return base + styleGain + mistake + noise;
  };

  if (!sessions) {
    const times = entrants.map((entrant) => ({ id: entrant.id, time: lapOf(entrant) })).sort((a, b) => a.time - b.time);
    return { format: "single", order: times.map((row) => row.id), times: Object.fromEntries(times.map((row) => [row.id, row.time])), sessions: null };
  }

  // Q1, Q2, Q3: everyone runs, the slowest drop out, the rest run again.
  let alive = entrants.map((entrant) => entrant.id);
  const byId = Object.fromEntries(entrants.map((entrant) => [entrant.id, entrant]));
  const best = {};
  const out = [];
  const record = [];
  sessions.forEach((cut, index) => {
    const lap = alive.map((id) => ({ id, time: lapOf(byId[id]) })).sort((a, b) => a.time - b.time);
    lap.forEach((row) => {
      best[row.id] = row.time;
    });
    record.push(lap.map((row) => ({ ...row })));
    if (index < sessions.length - 1) {
      const dropped = lap.slice(lap.length - cut);
      out.unshift(...dropped.map((row) => row.id));
      alive = lap.slice(0, lap.length - cut).map((row) => row.id);
    } else {
      alive = lap.map((row) => row.id);
    }
  });
  return { format: "knockout", order: [...alive, ...out], times: best, sessions: record };
};

/** How many cars drop out of Q1 and Q2 for a field of this size. */
export const knockoutSplit = (size) => {
  if (size <= 12) return [Math.max(1, size - 10), 0];
  const q3 = 10;
  const rest = size - q3;
  const q1 = Math.ceil(rest / 2);
  return [q1, rest - q1, 0];
};

// ------------------------------------------------------------------ race

/**
 * Fuel mixture, for the years a car carried the whole race's fuel from the
 * start: richer is faster and thirstier, and a car that runs dry is out. The
 * tank holds the race plus a small margin, so a driver left on rich all
 * afternoon will not see the flag - the Motorsport Manager trade-off.
 */
const MIXES = BALANCE.fuel.mixes;

export const MIX_KEYS = Object.keys(MIXES);

/** Pure: the effect of a fuel mixture, for the step simulator. */
export const mixEffect = (mix) => MIXES[mix] || MIXES.standard;


/**
 * RF-SIM-05: the era's energy system, or null - "kers" (2009, 2011-13), "ers"
 * (2014-2025), "ers2026" (the 50 % electric split with the manual overtake
 * mode). Takes a year or an era.
 */
export const energyEra = (eraOrYear) => {
  const system = rulesFor(eraOrYear).energy.system;
  return system === "none" ? null : system;
};

/** Battery strategies, as an F1 Manager pit wall sets them (the hybrid ERS table: time against charge per lap). */
const ERS_MODES = BALANCE.energy.ers.modes;

export const ERS_KEYS = Object.keys(ERS_MODES);

/** RF-CMD-01: the energy modes the pit wall can set in this era ([] before 2009 and in 2010; "overtake" only in 2026). */
export const ersModesFor = (eraOrYear) => [...rulesFor(eraOrYear).energy.modes];

/**
 * Seconds a following car loses per lap in the wake of the one ahead, for each
 * second of gap under one (RF-SIM-06, race-eras.json `dirtyAir`). Small before
 * wings, worst in the outwash years, eased again by the 2022 ground-effect cars.
 */
export const dirtyAirFor = (eraOrYear) => rulesFor(eraOrYear).dirtyAir;

/** Pure: seconds lost in the wake this lap, for a car `gapAhead` behind (null = clean air). */
export const dirtyAirTime = ({ gapAhead, rules }) => (gapAhead !== null && gapAhead !== undefined && gapAhead < 1 ? (1 - gapAhead) * rules.dirtyAir : 0);

/** RNF-07: the tyre's wear terms and the 0..1 read-out the older views use (race-eras.json tyres.thermal). */
const THERMAL = BALANCE.tyres.thermal;

/**
 * SIM-6 (RF-SIM-03, engine/tyres/thermal.js): the car's tyre heat in °C, `{ surface, carcass }`. A race
 * state from before SIM-6 (an old save, a hand-made test car) gets a set at the blankets' (or the air's)
 * temperature.
 */
export const tyreThermalOf = (state, car, rules = stateRules(state)) => {
  if (!car.tyreThermal) car.tyreThermal = freshSet(rules.year ?? state.year, airOf(state, state.lap || 0));
  return car.tyreThermal;
};

/** The working window of the car's compound this season (race-tyres.json windows). */
export const tyreWindowOf = (car, rules) => windowFor(car.compound, rules.year);

/** Publish the model's heat on the car: `tyreC` (°C, F1M24-GAMEPLAY §1.7) and the 0..1 `tyreTemp` older views read. */
const publishHeat = (car, rules) => {
  const th = car.tyreThermal;
  car.tyreC = { surface: th.surface, carcass: th.carcass };
  car.tyreTemp = legacyIndexOf(th, tyreWindowOf(car, rules), THERMAL);
};

/** SIM-6: a new set on the car (a stop, a red flag): at the blankets' temperature, or the air's without them. */
export const fitFreshSet = (state, car, rules = stateRules(state), lap = state.lap) => {
  car.tyreThermal = freshSet(rules.year ?? state.year, airOf(state, lap));
  // The set as fitted, for the step view (it comes on there when the car leaves its box).
  car.tyreFitted = { surface: car.tyreThermal.surface, carcass: car.tyreThermal.carcass };
  car.tyreSet = (car.tyreSet || 0) + 1;
  publishHeat(car, rules);
};

/**
 * SIM-6 (RF-SIM-03, SRS 4.2): this lap's heat, the same equation in both modes - the lap integrated in
 * race-tyres.json `integration.dtSec` steps from the heat at the line, at the pace mode, the wake, the water
 * and the safety car's pace. Returns the heat at the end of the lap (`next`, not yet on the car), the lap's
 * mean and degrees out of the window (`lap`), what they cost (`cost`: seconds and extra wear) and the inputs.
 */
export const heatLapOf = (state, car, { lap = state.lap, wetness = 0, sc = state.safetyCar, rules = stateRules(state), dirty = 0 } = {}) => {
  const th = tyreThermalOf(state, car, rules);
  const window = tyreWindowOf(car, rules);
  const inputs = heatInputs({ mode: car.mode, dirty, wetness, sc, trackC: state.trackTemp ?? TYRE_THERMAL.model.fallbackTrackC, airC: airOf(state, lap) });
  const factor = sc ? (sc.virtual ? simBalance.safetyCar.virtualLapFactor : simBalance.safetyCar.lapFactor) : 1;
  const next = { surface: th.surface, carcass: th.carcass };
  const heat = lapHeat(next, inputs, state.race.baseLap * factor, window);
  return { next, lap: heat, cost: heatCost(heat), inputs, window };
};
/** RNF-07: a driver's mistakes (race-eras.json mistake), lap-to-lap scatter (noise) and the start (start). */
const MISTAKE = BALANCE.mistake;
const NOISE = BALANCE.noise;
const START = BALANCE.start;
/** RNF-07: the fuel of the paces without their own burn, and behind the safety car (race-eras.json fuel). */
const MODE_BURN = BALANCE.fuel.modeBurn;
const SC_BURN = BALANCE.fuel.scBurn;
const REFUEL_WARN_LAPS = BALANCE.fuel.refuelWarnLaps;
/** RNF-07 (RF-SIM-07): the pass chance's terms, the same block the step simulator's duel reads (race-sim.json duel). */
const PASS = simBalance.duel;

/** Share of the tyre's life used, 0..1+ (past 1 the tyre is on the cliff). Takes a year or an era. */
export const tyreLifeUsed = (car, eraOrYear) => {
  if (isWetTyre(car.compound)) return clamp((car.tyreWear ?? car.tyreAge) / BALANCE.tyres.wetLifeLaps, 0, 1.2);
  const spec = tyreSpec(car.compound, eraOrYear);
  return car.tyreWear / spec.life;
};

/**
 * Pure (RF-SIM-05): one lap of the energy system for one car. Returns the lap
 * time it gives (negative = quicker), the battery after the lap, and whether the
 * 2026 overtake mode was live (only within `overtakeGap` of the car ahead).
 *
 *   kers     a per-lap deploy budget (400 kJ at 60 kW, ~6.7 s) restored at the
 *            line; the mode is how much of it is spent.
 *   ers      a battery carried lap to lap: harvest, hold or deploy against
 *            the charge left.
 *   ers2026  the same with bigger swings, and the overtake mode.
 */
export const energyStep = ({ rules, mode, battery, gapAhead = null }) => {
  const energy = rules.energy;
  if (energy.system === "none" || battery === null || battery === undefined) return { time: 0, battery: null, overtake: false };
  const spec = energy.balance;
  if (energy.kers) {
    const kers = spec.modes[mode] || spec.modes.balanced;
    return { time: -(kers.use * spec.perLapDeploySeconds * spec.gainPerSecond), battery: 100 * (1 - kers.use), overtake: false };
  }
  let key = spec.modes[mode] ? mode : "balanced";
  let overtake = false;
  if (key === "overtake") {
    overtake = gapAhead !== null && gapAhead !== undefined && gapAhead < spec.overtakeGap;
    if (!overtake) key = "deploy";
  }
  const ers = spec.modes[key];
  let charge = ers.charge;
  let gain = ers.time;
  if (charge < 0 && battery + charge < 0) {
    gain *= battery / -charge;
    charge = -battery;
  }
  return { time: gain, battery: clamp(battery + charge, 0, 100), overtake };
};

/** Does this car have energy to attack or defend with this lap (RF-SIM-07 modifiers)? Shared with the step simulator's duels. */
export const energyPush = (rules, car) => {
  if (car.battery === null || car.battery === undefined || !rules.energy.balance) return { attack: 0, defend: 0 };
  const spec = rules.energy.balance;
  // SIM-7: the mode the lap runs on (the battle assist may deploy for the pit wall's choice; lapBudget car.ersLap).
  const mode = car.ersLap || car.ersMode;
  if (rules.energy.kers) {
    const kers = spec.modes[mode] || spec.modes.balanced;
    return { attack: kers.passBonus, defend: mode === "deploy" ? spec.defendBonus : 0 };
  }
  if (car.battery <= spec.minChargeToAttack) return { attack: 0, defend: 0 };
  // The step race tells the mode live (overtakeArmed) from its deployment on the power (overtakeActive, ERS-4).
  if (car.overtakeArmed ?? car.overtakeActive) return { attack: spec.modes.overtake.passBonus, defend: 0 };
  const deploying = mode === "deploy" || mode === "overtake";
  return { attack: deploying ? spec.modes.deploy.passBonus : 0, defend: deploying ? spec.defendBonus : 0 };
};

/**
 * Lay out a Grand Prix ready to run.
 *
 * `entrants` are the cars in grid order; `plans` maps an entrant id to its
 * strategy; `practice` carries the Friday work (setup, long-run tyre feel).
 */
export const createRace = ({
  race, era, year, entrants, grid, plans = {}, practice = {}, seed, crews = {}, strategists = {}, gridPenalties = {}, startTyres = null, sprint = false,
  forecastAccuracy, rubber = 0, weatherStart = null, liveClimate = false, linkedPace = false, autoGridWeather = false, qualifyingFuel = null,
}) => {
  const stream = createStream(`${seed}::race`);
  const laps = raceLaps(race);
  // RF-SIM-11 / RF-HQ-02: the weather on its own streams; the forecast with the player's weather centre.
  // RF-SIM-11. The Atlas has a civil-time/height profile. Keep the
  // calibrated historical race trajectories and pre-existing saves intact.
  const timeline = weatherTimeline({ race, laps, seed, cars: entrants.length, accuracy: forecastAccuracy,
    startState: weatherStart, liveClimate: liveClimate && !sprint && Boolean(race.atlasId) });
  const moments = fieldMomentsOf(entrants);
  const circuit = circuitFor(race, year);
  const rules = rulesOf(era, year);
  // RF-SIM-12: the physical pit lane's loss on this circuit, era and date (WP6).
  const pitLane = pitLaneOf({ circuit, race, rules });
  // WP11 (RF-SIM-13): the circuit's tyre wear (or, refuelling, what a stop is worth) that year, from the real stops.
  // RF-SIM-04: kg a lap, a lap of fuel in seconds, the era's limit (engine/energy.js).
  const fuelSpec = raceFuelOf({ race, rules, laps, year });
  const { wearScale, stopScale } = strategyScales({ race, rules, laps, laneLoss: pitLane.stop, fuel: fuelSpec, trackWear: strategyTrackWearOf({ race, rules, laps, year: rules.year ?? year }) });
  const refuel = rules.refuelling;
  const energy = rules.energy.system === "none" ? null : rules.energy.system;
  // Track temperature: the circuit's air at the start hour (ERA5) plus the sun or the rain (OpenF1, race-weather.json temperature).
  const trackTemp = Math.round(trackTargetOf(timeline, 0) * 10) / 10;
  // WX-2 (RF-SIM-03, RF-SIM-13): the asphalt's mean factor on the wear over this race - this afternoon's track, the
  // rubber it starts with, the circuit's abrasion that season - which the strategists plan with (suggestPlan
  // trackWear, stintWearOf) as the race charges it (lapBudget trackWearOf).
  const planWear = meanTrackWearOf({ laps, fullLaps: fullLapsOf(race, laps), evolution: rubber, trackTemp, circuitId: pitLane.circuitId, year: rules.year ?? year });
  // The rubber on the track at the start on the weekend's scale (graining, trackRubberOf): a dry Sunday morning keeps
  // Saturday's under the night's loss (sessions.json evolution.days); a washed track its own.
  const rubberStart = rubber < 0 ? 0 : rubberAtSessionStart({ rubber: TRACK_TYRES.graining.saturdayRubber, sameDay: false });
  // Outside refuelling: the race plus a margin, never more than the era's maximum (a car that must save).
  const fuelStart = refuel ? laps : fuelSpec.startLaps;
  // RF-SIM-04: the reference lap is the real race's, on half its load: a shortened race starts lighter, so it is quicker.
  // With full tanks in a refuelling season the reference lap stays the one that season is refuelled on: an empty car.
  const fuelReference = rules.fullTank ? 0 : !refuel && race.fullLaps ? raceFuelOf({ race, rules, laps: race.fullLaps, year }).startLaps : null;

  const paceFor = (entrant) => ({
    dry: paceOf({ entrant, race, era, seasonProgress: 0.5, weather: WEATHER.DRY, moments }),
    mixed: paceOf({ entrant, race, era, seasonProgress: 0.5, weather: WEATHER.MIXED, moments }),
    wet: paceOf({ entrant, race, era, seasonProgress: 0.5, weather: WEATHER.WET, moments }),
  });

  const byId = Object.fromEntries(entrants.map((entrant) => [entrant.id, entrant]));
  const startEvents = [];
  const order = applyGridPenalties(grid && grid.length ? grid : entrants.map((entrant) => entrant.id), gridPenalties, rules, startEvents);
  const startWet = timeline.wetness[0];
  // SIM-C4 (GS-12, FIA 2024 arts. 49-52): a start behind the safety car where the era has it and the line is above
  // the intermediate's capacity for the year (engine/weather capacityFor via the timeline), every car on rain tyres.
  const wetGrid = wetStartOf({ rules, weather: timeline, laps, capacityMm: timeline.capacity?.interMm ?? INTER_CAPACITY_MM, tyreFor: () => tyreForWetness(startWet) });
  // SIM-6 (RF-SIM-03): every set on the grid, off the blankets (or at the air's temperature) after the formation lap.
  const gridHeat = gridSet({ year: rules.year ?? year, airC: airOf({ weather: timeline, trackTemp }, 0), trackC: trackTemp, baseLap: race.baseLap });
  // Top-ten start tyres (2010-2013 Q3, 2014-2021 Q2): the top ten start on the tyre they qualified on, the softest.
  const wetStart = wetGrid?.tyre || tyreForWetness(startWet);
  const qualifyingTyre = rules.tyres.topTenStartTyres !== "none" && !wetStart ? rules.tyres.compounds[0] : null;
  // Garages along the pit lane in entry order: where each team's cars stop.
  const teamOrder = [...new Set(entrants.map((entrant) => entrant.teamId))];
  const boxSlot = (teamId) => teamOrder.indexOf(teamId) / Math.max(1, teamOrder.length - 1);

  const cars = order
    .filter((id) => byId[id])
    .map((id, index) => {
      const entrant = byId[id];
      // A played qualifying knows the tyre each of the top ten set its time on (engine/sessionSim).
      const ownTyre = qualifyingTyre && startTyres?.[id] && rules.tyres.compounds.includes(startTyres[id]) ? startTyres[id] : qualifyingTyre;
      const startsOnQualifyingTyre = ownTyre && index < 10;
      const suggested = () =>
        suggestPlan({ year, era: rules, laps, baseLap: race.baseLap, profile: race.profile, crew: crews[entrant.teamId], firstCompound: startsOnQualifyingTyre ? ownTyre : null, laneLoss: pitLane.stop, wearScale, stopScale, fuel: fuelSpec, trackWear: planWear });
      let plan = normalisePlan(plans[id] || suggested(), laps, rules);
      if (startsOnQualifyingTyre && plan.compounds[0] !== ownTyre) {
        // A rival re-plans around the tyre it must start on; the player's plan keeps its count and compounds but its
        // stop laps move to the forced tyre's life (RF-SIM-13, 08/12/2026: kept as they were, a soft forced on a plan
        // laid for the medium ran out laps before the planned stop).
        if (entrant.isUser) {
          const compounds = [ownTyre, ...plan.compounds.slice(1)];
          const stops = plannedStopsFor({ compounds, count: plan.stops.length, era: rules, year, laps, baseLap: race.baseLap, profile: race.profile, wearScale, fuel: fuelSpec, trackWear: planWear });
          plan = normalisePlan({ stops, compounds }, laps, rules);
        } else plan = normalisePlan(suggested(), laps, rules);
      }
      // Keep every stint aligned with its stop, even on a legacy dry save.
      if (wetStart) plan.compounds[0] = wetStart;
      else if (isWetTyre(plan.compounds[0])) plan.compounds[0] = rules.tyres.compounds[0];
      // KERS was optional for some teams (2009, and the new teams of 2011-12): those cars carry none.
      const hasEnergy = Boolean(energy) && !(rules.energy.optOut.includes(entrant.teamId) && entrant.kers !== true) && entrant.kers !== false;
      return {
        id,
        teamId: entrant.teamId,
        driverId: entrant.driverId ?? id,
        name: entrant.driverName,
        short: entrant.short,
        teamName: entrant.teamName,
        nat: entrant.nat || null,
        boxSlot: boxSlot(entrant.teamId),
        color: entrant.color,
        color2: entrant.color2 || null,
        isUser: Boolean(entrant.isUser),
        // RF-CMD-01: the player's cars bring their engineer (driver-attributes.json effects.engineer): the parts on auto
        // are run by rivalCalls' rules until the pit wall gives an order in them.
        auto: entrant.isUser ? { ...ENGINEER.default, ...(MODE_KEYS.includes(plans[id]?.mode) ? { pace: false } : {}) } : null,
        grid: index + 1,
        pace: paceFor(entrant),
        // A driver happy with the car drives it more cleanly: setup confidence feeds consistency.
        consistency: (entrant.consistency ?? 50) + ((practice[id]?.confidence ?? 0.6) - 0.6) * 15,
        racecraft: entrant.racecraft ?? 50,
        // RF-STF-02: the driver's race attributes (engine/drivers/skills.js); setup confidence feeds control.
        skills: confidentSkills(entrant.skills, practice[id]?.confidence),
        reliability: entrant.reliability,
        plan,
        stint: 0,
        compound: plan.compounds[0],
        compoundsUsed: [plan.compounds[0]],
        tyreAge: 0,
        tyreWear: 0,
        tyreThermal: { surface: gridHeat.surface, carcass: gridHeat.carcass },
        tyreC: { surface: gridHeat.surface, carcass: gridHeat.carcass },
        tyreTemp: legacyIndexOf(gridHeat, windowFor(plan.compounds[0], rules.year ?? year), THERMAL),
        fuel: refuel ? stintLengths(plan, laps)[0] : fuelStart,
        fuelMode: "standard",
        // RF-CMD-01 / SRS §6.2 (engine/turboBoost.js): the turbo cars of 1977-1988 carry a boost level ("race" the reference).
        turbo: Boolean(entrant.turbo) && boostLevelsFor(rules.year ?? year).length > 0,
        boost: Boolean(entrant.turbo) && boostLevelsFor(rules.year ?? year).length > 0 ? "race" : null,
        battery: hasEnergy ? 100 : null,
        ersMode: hasEnergy ? "balanced" : null,
        overtakeActive: false,
        mode: entrant.isUser && MODE_KEYS.includes(plans[id]?.mode) ? plans[id].mode : "normal",
        time: index * START_SPACING,
        lastLap: null,
        bestLap: null,
        stops: 0,
        pitRequest: null,
        status: "running",
        retiredLap: null,
        position: index + 1,
        setup: practice[id]?.setup ?? 0,
        wing: practice[id]?.wing ?? 0,
        // A car that will not put its power down cleanly spins its rear tyres up.
        // RF-STF-02 / RF-SIM-03: a smooth driver wears his tyres less.
        wearFactor: wearFactorFor(race.profile) * wearScale * (practice[id]?.wear ?? 1) * (1 + (practice[id]?.traction ?? 0) * 0.35) * wearSkillOf({ skills: entrant.skills }),
        crew: crews[entrant.teamId] ?? 60,
        strategist: strategists[entrant.teamId] ?? 55,
        lapsDown: 0,
        lastLapRaced: 0,
        damage: 0,
        issue: 0,
        // RF-SIM-14 / RF-DEV-08: unit wear by failure group and damaged body parts (career.entrantsFor).
        ...(entrant.unitWear ? { unitWear: entrant.unitWear } : {}),
        ...(entrant.bodyDamage ? { bodyDamage: entrant.bodyDamage } : {}),
        // INC-3 (INCIDENTS §4.5): the immaturity of the parts by failure group and the sidepods' cooling (career.entrantsFor).
        ...(entrant.immaturity ? { immaturity: entrant.immaturity } : {}),
        ...(Number.isFinite(entrant.cooling) ? { cooling: entrant.cooling } : {}),
        failure: null,
        // INC-4 (INCIDENTS §4.6): the driver's form risk from the career (normalised below) and the in-race tilt.
        ...(entrant.formRisk ? { formRisk: entrant.formRisk } : {}),
        tilt: 0,
        gapAhead: null,
        gapBehind: null,
        lastPitLap: 0,
        penalties: [],
        pendingTime: 0,
        history: [],
      };
    });

  // RF-STF-02 / RF-SIM-13: the defence style each AI driver picks (the player's is the default
  // until ordered otherwise, RF-CMD-01), the attack risk, and the race-day form (its own stream, so
  // both modes run the same one, SRS 4.2).
  const formStream = createStream(`${seed}::form`);
  cars.forEach((car) => {
    car.defence = car.isUser ? simBalance.defence.default : aiDefenceStyleOf(car);
    car.overtakeRisk = simBalance.risk.default;
    // SIM-7 tacticas / errores-visibles / danos-visibles: the tactics the car starts with (race-sim.json
    // tactics.defaults), its track-limits offences and a damaged floor (s a lap).
    car.tactics = { ...TACTICS.defaults };
    if (linkedPace && car.isUser) car.tacticPins = {};
    car.trackLimits = 0;
    car.floorDamage = 0;
    car.form = raceFormOf(car, rules.year ?? year, formStream, race.circuitType);
  });
  // INC-4 (RF-STF-05, RF-SIM-09): form moves who makes the mistakes and the touches, not how many (field mean 1).
  normaliseFormRisk(cars);
  // RF-SIM-14 / RF-SIM-09: each car's failure and crash hazards for this race (engine/incidents.js, f1db by era).
  const hazards = raceHazards({ cars, year: rules.year ?? year, laps: fullLapsOf(race, laps), attrition: race.profile?.attrition, trackTemp });
  cars.forEach((car) => {
    car.hazard = hazards[car.id];
  });
  // RF-SIM-09 / RF-SIM-10: the start and the first corner, on its own stream so both modes play the same one (SRS 4.2).
  const turnOne = turnOnePlan({ cars, circuit, year: rules.year ?? year, wetness: startWet, grid: simBalance.grid, stream: createStream(`${seed}::start`), temper: temperOf(seed) });

  const state = {
    // RF-3D-03/04 RF-SIM-11. The worker's "created" reply and quick
    // replays rebuild the circuit from this summary. A name alone would
    // select a different track and lose the custom calendar's civil day.
    race: { name: race.name, round: race.round, country: race.country, laps, ...(race.fullLaps ? { fullLaps: race.fullLaps } : {}), baseLap: race.baseLap, profile: race.profile,
      circuit: race.circuit || null, lengthKm: race.lengthKm || circuit.km || null,
      ...(race.atlasId || race.customPath || race.personalized ? Object.fromEntries([
        "date", "sessions", "circuitId", "packCircuitId", "grandPrixId", "layoutId", "layoutYear",
        "customPath", "atlasId", "atlasRevision", "atlasWidth", "atlasHalves", "atlasPath", "atlasElevationCm", "atlasPit",
      ].filter(key => race[key] != null).map(key => [key, race[key]])) : {}),
    },
    pitLane,
    turnOne,
    wearScale,
    stopScale,
    year,
    era,
    laps,
    lap: 0,
    cars,
    weather: timeline,
    trackTemp,
    trackTempBase: trackTemp,
    trackTemps: [trackTemp],
    energy,
    fuelStart,
    ...(fuelReference !== null ? { fuelReference } : {}),
    fuelSpec,
    // The rubber on the track at the start: a wet Saturday washed some off (race-weather.json rubber).
    evolution: rubber,
    rubberStart,
    planWear,
    track: {
      ref: circuit.ref,
      km: circuit.km,
      corners: circuit.corners.map((corner) => ({ number: corner.number, name: corner.name, kind: corner.kind })),
      spots: circuit.brakingZones.map((zone) => ({ corner: zone.corner, metres: zone.metres })),
      drs: circuit.drsZones.length,
    },
    safetyCar: null,
    // Race control (RF-SIM-10): the last restart (DRS waits after it), yellows this lap, red flags shown, open investigations.
    restartLap: 0,
    yellow: null,
    redFlags: 0,
    // RF-SIM-09: how lively this race is (raceControl.js temperOf).
    temper: temperOf(seed),
    investigations: [],
    teamOrders: {},
    events: startEvents,
    radio: [],
    fastestLap: null,
    finished: false,
    seed,
    streamState: 0,
    ...(sprint ? { sprint: true } : {}),
    _stream: stream,
  };
  // SIM-C4 (GS-12, §1.5): race control's wet messages already due on the grid, then the start behind the safety car
  // (FIA 2024 art. 49.1): the SC leads wetGrid.laps laps (counted from the forecast water, no draw).
  state.raceControlWet = { declared: {}, slippery: [false, false, false], drsFromLap: null };
  wetControlStep(state, 0);
  state.drsState = null;
  if (wetGrid) {
    state.wetStart = { laps: wetGrid.laps, standingAfter: wetGrid.standingAfter, tyre: wetGrid.tyre, mandatory: wetGrid.mandatory, capacityMm: wetGrid.capacityMm, release: null, greenLap: null };
    state.safetyCar = { laps: wetGrid.laps, virtual: false, wetStart: true, deployedLap: 0, incident: null };
    pushEvent(state, { type: "control", kind: WET_CONTROL.START_BEHIND_SC, laps: wetGrid.laps, tyre: wetGrid.tyre }, 0);
    pushEvent(state, { type: "sc", wetStart: true }, 0);
  }
  // Shared by the preview, quick race and worker. Do not depend on a React
  // effect running before the user clicks Start. Keep explicit strategies.
  if (wetStart && autoGridWeather && !sprint) {
    for (const car of cars) {
      if (!car.isUser) continue;
      if (plans[car.id]?.chosen) {
        car.plan.weatherPlan = true;
        continue;
      }
      const fuelLocked = refuel && Number.isFinite(qualifyingFuel?.[car.id]);
      const { best } = strategyOutlook(state, car, { grid: true, fuelLocked, plansOnly: true });
      if (!best) continue;
      car.plan = { ...best.plan, weatherPlan: true, autoWeather: true };
      if (refuel && !fuelLocked) car.fuel = car.plan.stops[0] ?? laps;
    }
  }
  return state;
};

/**
 * SIM-C4 (F1M24-CHINA GS-12, §1.5 «Mensajes de mojado», §2.9; RF-SIM-10, RF-SIM-11): race control's wet chain at
 * the start of lap `lap` (both modes: createRace for the grid, beginLapWorld for each lap) from the weather the
 * engine already computes - "climaticChange" when the state turns to rain, "wetTrack" and "lowGrip" when the water
 * on the line reaches their thresholds, "slippery" for each timing sector whose water reaches its own (race-sim.json
 * raceControl.wet, derived from OpenF1 9668), always in that order within a lap. Each is told once per episode and
 * forgotten when the water falls below its threshold × clearShare. A declared WET TRACK closes DRS
 * drsAfterWetTrackMin minutes of racing later (state.raceControlWet.drsFromLap, read by rules.wetDrsClosed). No draw.
 */
export const wetControlStep = (state, lap) => {
  const weather = state.weather;
  const wet = state.raceControlWet;
  if (!wet || !weather || !Array.isArray(weather.water)) return;
  const cfg = simBalance.raceControl.wet;
  const k = Math.min(Math.max(0, lap), weather.water.length - 1);
  const h = weather.water[k] ?? 0;
  const raining = Array.isArray(weather.states) && weather.states[k] >= WB.states.rainFrom;
  const wasRaining = k > 0 && Array.isArray(weather.states) && weather.states[k - 1] >= WB.states.rainFrom;
  const tell = (kind, extra = {}) => pushEvent(state, { type: "control", kind, ...extra, ...(state._sim ? { t: Math.round(state._sim.clock * 1000) / 1000 } : {}) }, lap);
  if (raining && (!wasRaining || k === 0) && !wet.declared.climaticChange) {
    wet.declared.climaticChange = true;
    tell(WET_CONTROL.CLIMATIC);
  } else if (!raining) wet.declared.climaticChange = false;
  const flag = (key, threshold, kind) => {
    if (!wet.declared[key] && h >= threshold) {
      wet.declared[key] = true;
      tell(kind);
      return true;
    }
    if (wet.declared[key] && h < threshold * cfg.clearShare) wet.declared[key] = false;
    return false;
  };
  if (flag("wetTrack", cfg.wetTrackMm, WET_CONTROL.WET_TRACK)) {
    // Declared on the grid the rain has been on the track for hours: DRS is closed from the start. During the race
    // it closes drsAfterWetTrackMin minutes of racing later (OpenF1 9668).
    const lapMinutes = (state.race.baseLap || 90) / 60;
    wet.drsFromLap = lap === 0 ? 0 : lap + Math.max(1, Math.ceil(cfg.drsAfterWetTrackMin / lapMinutes));
  }
  if (!wet.declared.wetTrack) wet.drsFromLap = null;
  const sectors = Array.isArray(weather.sectors) && weather.sectors[k] ? weather.sectors[k] : [];
  sectors.forEach((hs, s) => {
    if (!wet.slippery[s] && hs >= cfg.slipperyMm) {
      wet.slippery[s] = true;
      tell(WET_CONTROL.SLIPPERY, { sector: s + 1 });
    } else if (wet.slippery[s] && hs < cfg.slipperyMm * cfg.clearShare) wet.slippery[s] = false;
  });
  flag("lowGrip", cfg.lowGripMm, WET_CONTROL.LOW_GRIP);
};

/**
 * SIM-C0 / SIM-C4 (§1.5 «DRS habilitado», RF-SIM-08): the DRS control event of lap `lap` (both modes, at the start
 * of the leader's lap) - `drsEnabled` when DRS becomes usable, `drsDisabled {reason}` when it stops being so (the
 * opening laps, a neutralisation, the wait after a restart, water or a declared WET TRACK). Never in an era without
 * DRS. The HUD only paints them.
 */
export const drsControlStep = (state, lap) => {
  const rules = stateRules(state);
  if (!rules.drs.enabled) return;
  const sc = state.safetyCar;
  const neutralised = sc ? (sc.red ? "redFlag" : sc.virtual ? "vsc" : "safetyCar") : null;
  const status = drsStatus(rules, { lap, wetness: wetnessOn(state, lap), zones: state.track?.drs ?? 0, restartLap: state.restartLap || 0, sprint: Boolean(state.sprint), neutralised, wetTrack: wetDrsClosed(state, lap) });
  const event = drsControlEvent(state.drsState, status, lap);
  if (event) pushEvent(state, { ...event, ...(state._sim ? { t: Math.round(state._sim.clock * 1000) / 1000 } : {}) }, lap);
  state.drsState = status;
};

/**
 * SIM-C4 (GS-12): the lap of the race's launch scrum (the first-corner touches of state.turnOne and race control's
 * watch on the lights) - lap 1, or none after a wet start behind the safety car: the field leaves the grid in line
 * behind it (FIA 2024 art. 49) and the standing start that follows (art. 51) is lined up as after a red flag; its own
 * launch scrum is not simulated (pending, F1M24-CHINA SIM-C4).
 */
export const launchLapOf = (state) => (state.wetStart ? null : 1);

/**
 * SIM-C4 (GS-12, FIA 2024 arts. 51-52; both modes): the wet-start safety car comes in at the end of lap `lap` -
 * how the race goes green ("standing" or "rolling", safetyCar.js wetReleaseOf) is told once, and the first green lap
 * kept on state.wetStart. Returns the release (null if already told or without a wet start).
 */
export const releaseWetStart = (state, lap) => {
  const wet = state.wetStart;
  if (!wet || wet.release) return null;
  const release = wetReleaseOf(state, lap);
  wet.release = release;
  wet.greenLap = lap + 1;
  const event = wetReleaseEvent(release, lap);
  pushEvent(state, { ...event, ...(state._sim ? { t: Math.round(state._sim.clock * 1000) / 1000 } : {}) }, lap);
  return release;
};

const normalisePlan = (plan, laps, eraOrRules) => {
  const rules = eraOrRules && eraOrRules.tyres ? eraOrRules : rulesFor(eraOrRules);
  const compounds = rules.tyres.compounds;
  const stops = (plan?.stops || []).filter((lap) => lap > 0 && lap < laps).sort((a, b) => a - b);
  const sequence = (plan?.compounds || []).filter((compound) => compounds.includes(compound) || (plan.weatherPlan && isWetTyre(compound)));
  while (sequence.length < stops.length + 1) sequence.push(sequence[sequence.length - 1] || compounds[0]);
  // No tyre changes in the race (2005): every stop is a fuel stop on the starting set.
  if (!rules.tyres.changesInRace && !plan?.weatherPlan) sequence.fill(sequence[0] || compounds[0]);
  return { stops, compounds: sequence.slice(0, stops.length + 1), ...(plan?.weatherPlan ? { weatherPlan: true } : {}) };
};

/**
 * RF-SIM-14: grid penalties for units over the era's limit, applied before the
 * start. `penalties` maps a car id to grid places (see rules.gridPenaltyFor);
 * eras without unit limits ignore them. Cars are moved back from the front.
 */
export const applyGridPenalties = (grid, penalties = {}, rules, events = []) => {
  const order = [...grid];
  if (!rules?.unitPenalties) return order;
  grid.forEach((id) => {
    const places = Math.max(0, Math.round(penalties[id] || 0));
    if (!places) return;
    const from = order.indexOf(id);
    order.splice(from, 1);
    order.splice(Math.min(order.length, from + places), 0, id);
    events.push({ lap: 0, type: "grid-penalty", carId: id, places });
  });
  return order;
};

/** The cars in race order: most laps first, then least elapsed time. */
export const runningOrder = (state) =>
  [...state.cars].sort((a, b) => {
    if ((a.retireReason === "disqualified") !== (b.retireReason === "disqualified")) return a.retireReason === "disqualified" ? 1 : -1;
    const running = (car) => (car.status === "running" || car.status === "finished" ? 1 : 0);
    if (running(a) !== running(b)) return running(b) - running(a);
    if (running(a) === 0) return (b.retiredLap ?? 0) - (a.retiredLap ?? 0);
    return a.time - b.time;
  });

export const weatherClass = (wetness) => (wetness >= 0.55 ? WEATHER.WET : wetness >= 0.2 ? WEATHER.MIXED : WEATHER.DRY);

/**
 * Events carry a lap: the race's lap in this mode; the step simulator passes the lap of
 * the car the event is about (its cars are on different laps at the same moment).
 */
export const pushEvent = (state, event, lap = state.lap) => {
  state.events.push({ lap, ...event });
};

/** Laps before the engineer repeats the same message to the same driver. */
const RADIO_COOLDOWN = { drs: 15, overtake: 15, hot: 8, fuel: 6, battery: 6, issue: 12, cliff: 6, penalty: 3 };

/** `cooldown` (laps) overrides the table for kinds whose cooldown lives in their own data block (SIM-7). */
const pushRadio = (state, car, kind, extra = {}, lap = state.lap, cooldown = undefined) => {
  const last = state.radio.filter((message) => message.carId === car.id && message.kind === kind).pop();
  if (last && lap - last.lap < (cooldown ?? RADIO_COOLDOWN[kind] ?? 4)) return;
  state.radio.push({ lap, carId: car.id, kind, ...extra });
};

/** SIM-7 (RNF-07): the tactics (race-sim.json tactics), the track limits (race-eras.json trackLimits) and the damage (race-reliability.json damage). */
const TACTICS = simBalance.tactics;
const TRACK_LIMITS = BALANCE.trackLimits;
const DAMAGE = REL.damage;
export const TACTIC_KEYS = Object.keys(TACTICS.defaults);

/**
 * SIM-C4 (F1M24-CHINA GS-11, race-sim.json tactics.cleanAir.spray; RF-CMD-01, RF-SIM-11): the clean-air order at a
 * spray level 0..1 (engine/weather sprayLevelOf) - the target gap grows by extraGapSec × level and the most the
 * driver gives up a lap by (1 + dropGain × level); in the dry (level 0) it is the order as it was. Both modes.
 */
export const cleanAirOf = (level = 0) => {
  const air = TACTICS.cleanAir;
  const spray = air.spray;
  const k = Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0));
  if (!spray || k === 0) return { targetGapSec: air.targetGapSec, maxDropSecPerLap: air.maxDropSecPerLap };
  return { targetGapSec: air.targetGapSec + spray.extraGapSec * k, maxDropSecPerLap: air.maxDropSecPerLap * (1 + spray.dropGain * k) };
};

/** A corner on this circuit where a move or a mistake happens: the big stops after long straights first. */
export const spotOn = (state, stream, kind = "pass") => {
  const track = state.track;
  if (!track) return null;
  if (kind === "pass" && track.spots?.length) {
    const total = track.spots.reduce((sum, spot) => sum + spot.metres, 0);
    let pick = stream.range(0, total);
    for (const spot of track.spots) {
      pick -= spot.metres;
      if (pick <= 0) return spot.corner;
    }
    return track.spots[0].corner;
  }
  const corners = track.corners || [];
  if (!corners.length) return null;
  const weighted = corners.flatMap((corner) => (corner.kind === "slow" ? [corner, corner] : corner.kind === "fast" ? [corner, corner, corner] : [corner]));
  return weighted[stream.int(0, weighted.length - 1)].number;
};

// ----------------------------------------------------------- player calls

/** RF-CMD-01: the player's automatic engineer (driver-attributes.json effects.engineer). */
const ENGINEER = DRIVER_BALANCE.effects.engineer;

export const stateRules = (state) => rulesOf(state.era, state.year);

/** RF-CMD-01: an order of the pit wall in `part` takes that part off the engineer (setAuto gives it back). */
const manual = (car, part) => {
  if (car.isUser && car.auto) car.auto = { ...car.auto, [part]: false };
};

// Career cars follow their pace by default. Import non-default orders from
// saves predating this feature when the player next touches an order.
const linkPace = (car) => {
  if (!car.isUser || car.tacticPins) return;
  const pins = {};
  if (car.defence && car.defence !== simBalance.defence.default) pins.defence = car.defence;
  if (car.overtakeRisk && car.overtakeRisk !== simBalance.risk.default) pins.overtakeRisk = car.overtakeRisk;
  TACTIC_KEYS.forEach((key) => {
    if (car.tactics?.[key] !== undefined && car.tactics[key] !== TACTICS.defaults[key]) pins[key] = car.tactics[key];
  });
  car.tacticPins = pins;
};

export const refreshPace = (state, car, lap = state.lap) => {
  if (!car.tacticPins || car.status !== "running") return;
  const sim = state._sim;
  const rules = sim?.rules || stateRules(state);
  const i = sim ? state.cars.indexOf(car) : -1;
  const live = sim?.started && i >= 0;
  const front = live ? sim.ahead[i] : -1;
  const rear = live ? sim.behind[i] : -1;
  const adjacent = (place) => state.cars.find((other) => other.position === place && other.status === "running");
  const a = live ? (front >= 0 && sim.lapDiff[i] === 0 ? state.cars[front] : null) : adjacent(car.position - 1);
  const b = live ? (rear >= 0 && sim.lapDiff[rear] === 0 ? state.cars[rear] : null) : adjacent(car.position + 1);
  const team = state.teamOrders?.[car.teamId];
  const coordinated = team === "hold" || team === "swap";
  const d = live ? sim.P[i] - Math.floor(sim.P[i]) : 0;
  const restricted = live && (sim.red || sim.inPit[i] || sim.pitCall[i] || sim.yellows.some(({ from, to }) =>
    from <= to ? d >= from && d <= to : d >= from || d <= to));
  const wetness = state.weather?.wetness?.[Math.min(lap, state.laps)] ?? 0;
  const heat = car.tyreC || tyreThermalOf(state, car, rules);
  // planLap books the full lap at the line. Interpolate only the current
  // set, so a forecast cliff doesn't order a lift one lap too early.
  let used = tyreLifeUsed(car, rules);
  if (live && sim.paceSet[i] === (car.tyreSet || 0)) {
    const start = sim.paceStart[i];
    if (used > start) used = start + (used - start) * clamp(sim.P[i] - sim.laps[i], 0, 1);
  }
  Object.assign(car, tacticsForPace(car, {
    used,
    hot: hotForSave(gripC(heat), tyreWindowOf(car, rules)),
    wet: wetness >= WB.wetness.atSlickInter || isWetTyre(car.compound),
    neutral: Boolean(state.safetyCar || restricted || car.pitRequest || (!live && state.yellow)),
    gapAhead: a ? (live ? sim.gapS[i] : car.gapAhead) : null,
    gapBehind: b ? (live ? sim.gapS[rear] : car.gapBehind) : null,
    teamAhead: coordinated && a?.teamId === car.teamId,
    teamBehind: coordinated && b?.teamId === car.teamId,
    energy: car.battery != null && rules.energy.modes.length > 0,
    battery: live && sim.ers ? 100 * sim.en.soc[i] / sim.ers.spec.storeMJ : car.battery,
    lastLap: lap >= state.laps,
  }));
};

export const followPace = (state, carId, key = "all") => {
  const car = state.cars.find((entry) => entry.id === carId);
  if (!car?.isUser || !["all", "defence", "overtakeRisk", ...TACTIC_KEYS].includes(key)) return state;
  linkPace(car);
  if (key === "all") car.tacticPins = {};
  else delete car.tacticPins[key];
  refreshPace(state, car);
  return state;
};

export const setMode = (state, carId, mode) => {
  const car = state.cars.find((entry) => entry.id === carId);
  if (car && typeof mode === "string" && Object.hasOwn(MODES, mode)) {
    car.mode = mode;
    manual(car, "pace");
    linkPace(car);
    refreshPace(state, car);
  }
  return state;
};

export const setMix = (state, carId, mix) => {
  const car = state.cars.find((entry) => entry.id === carId);
  if (car && MIXES[mix]) {
    car.fuelMode = mix;
    manual(car, "mix");
  }
  return state;
};

/**
 * RF-CMD-01 (driver-attributes.json effects.engineer): give one part of a player's car - "pace", "mix" or "energy" - back
 * to the automatic engineer (`on` true) or keep it on the order in force (`on` false). The engineer decides at the
 * car's next line (rivalCalls). Only the player's cars and the parts the data lists; anything else is ignored.
 */
export const setAuto = (state, carId, part, on = true) => {
  const car = state.cars.find((entry) => entry.id === carId);
  if (car && car.isUser && ENGINEER.parts.includes(part)) {
    car.auto = { ...(car.auto || ENGINEER.default), [part]: Boolean(on) };
    if (part === "pace") linkPace(car);
    if (part === "pace" || part === "energy") refreshPace(state, car);
  }
  return state;
};

/**
 * Whether `part` of this car is decided by its pit wall's rules: always for a rival; for a player's car only with its
 * engineer (car.auto, set by createRace) and that part on auto - a car made the player's later, or a race saved before
 * the engineer, keeps the old behaviour (nothing but the orders).
 */
export const engineerOn = (car, part) => !car.isUser || Boolean(car.auto && car.auto[part]);

/**
 * RF-CMD-01 (engine/turboBoost.js): the turbo boost of a turbo car in 1977-1988 - a level of
 * boostLevelsFor(year) for a race ("qualifying" is a session level, never a race one). Anything else is ignored.
 */
export const setBoost = (state, carId, level) => {
  const car = state.cars.find((entry) => entry.id === carId);
  const levels = boostLevelsFor(stateRules(state).year ?? state.year);
  if (car && car.turbo && levels.includes(level)) car.boost = level;
  return state;
};

/** Pure: the lap effect of a car's boost (time, fuel, risk), neutral without a turbo (both modes). */
export const boostOfCar = (state, car, rules = stateRules(state)) => boostEffectOf({ year: rules.year ?? state.year, level: car.boost || "race", turbo: Boolean(car.turbo), baseLap: state.race?.baseLap || 90 });

/** RF-CMD-01: an energy mode is only accepted in an era with KERS/ERS, on a car that has it ("overtake" only in 2026). */
export const setErs = (state, carId, mode) => {
  const car = state.cars.find((entry) => entry.id === carId);
  const modes = rulesOf(state.era, state.year).energy.modes;
  if (car && car.battery !== null && car.battery !== undefined && modes.includes(mode)) {
    car.ersMode = mode;
    manual(car, "energy");
    refreshPace(state, car);
  }
  return state;
};

/**
 * SIM-7 tacticas (RF-CMD-01, F1M24-GAMEPLAY §2.8): the driver's tactics, in both modes - `avoidKerbs`
 * (slower in the corners, fewer mistakes, track-limits offences and kerb damage to the floor), `cleanAir`
 * (no attack within the target gap; drops back into clean air) and `battleAssist` (deploys in a fight,
 * only in an era with KERS/ERS: commandsFor). Only the keys given change; unknown keys and values that
 * are not booleans are ignored. Returns the state.
 */
export const setTactics = (state, carId, tactics = {}) => {
  const car = state.cars.find((entry) => entry.id === carId);
  if (!car || !tactics || typeof tactics !== "object") return state;
  const allowed = commandsFor(stateRules(state)).tactics;
  const next = { ...TACTICS.defaults, ...(car.tactics || {}) };
  TACTIC_KEYS.forEach((key) => {
    if (typeof tactics[key] === "boolean" && allowed[key]) {
      next[key] = tactics[key];
      if (car.tacticPins) car.tacticPins[key] = tactics[key];
    }
  });
  car.tactics = next;
  // Before lights out there is no live context to recalculate yet.
  if (car.paceContext) refreshPace(state, car);
  return state;
};

/** RF-CMD-01 defence style in the quick mode too ("holdCarBehind", "block", "holdRacingLine"; race-sim.json defence). */
export const setDefence = (state, carId, style) => {
  const car = state.cars.find((entry) => entry.id === carId);
  if (car && typeof style === "string" && Object.hasOwn(simBalance.defence.styles, style)) {
    car.defence = style;
    if (car.tacticPins) car.tacticPins.defence = style;
  }
  return state;
};

/** RF-CMD-01 overtaking risk in the quick mode too ("low", "normal", "high"; race-sim.json risk). */
export const setOvertakeRisk = (state, carId, level) => {
  const car = state.cars.find((entry) => entry.id === carId);
  if (car && typeof level === "string" && Object.hasOwn(simBalance.risk.levels, level)) {
    car.overtakeRisk = level;
    if (car.tacticPins) car.tacticPins.overtakeRisk = level;
  }
  return state;
};

/** The lap's effect of avoiding the kerbs (race-sim.json tactics.avoidKerbs), or null. */
const kerbsOf = (car) => (car.tactics && car.tactics.avoidKerbs ? TACTICS.avoidKerbs : null);

/**
 * SIM-7: the seconds the tactics and the damage add to a lap both modes plan (lapBudget): the corners
 * taken off the kerbs (tactics.avoidKerbs.lapLossShare of the base lap) and a damaged floor (s a lap,
 * race-reliability.json damage.floor). 0 for a car with neither, so the lap is unchanged to the bit.
 */
export const tacticTime = (car, baseLap) => (kerbsOf(car) ? TACTICS.avoidKerbs.lapLossShare * baseLap : 0) + (car.floorDamage || 0);

/**
 * RF-CMD-02: box at the next pit entry. `options.fuel` (laps, refuelling eras only) sets
 * the load instead of the strategist's; `options.frontWing: false` keeps the nose (the
 * crew otherwise changes a damaged one); `options.replace` makes it the next planned stop
 * brought forward instead of an extra one.
 */
export const requestPit = (state, carId, compound, options = {}) => {
  const car = state.cars.find((entry) => entry.id === carId);
  if (!car || car.status !== "running") return state;
  const request = { compound, lap: state.lap + 1 };
  if (Number.isFinite(options?.fuel) && rulesOf(state.era, state.year).refuelling) request.fuel = Math.max(1, Math.round(options.fuel));
  if (options?.frontWing === false) request.frontWing = false;
  if (options?.replace) request.replace = true;
  car.pitRequest = request;
  return state;
};

/** RF-CMD-02 "retrasar una vuelta": the next planned stop one lap later (never past the last lap). */
export const delayStop = (state, carId) => {
  const car = state.cars.find((entry) => entry.id === carId);
  if (!car || car.status !== "running") return state;
  const next = car.plan.stops.find((stop) => stop >= state.lap);
  if (next === undefined || next + 1 >= state.laps) return state;
  car.plan = { ...car.plan, stops: car.plan.stops.map((stop) => (stop === next ? next + 1 : stop)).sort((a, b) => a - b) };
  return state;
};

/** RF-CMD-02: cancel the next planned stop (its stint runs on; in a refuelling era, mind the fuel). */
export const skipStop = (state, carId) => {
  const car = state.cars.find((entry) => entry.id === carId);
  if (!car || car.status !== "running") return state;
  const next = car.plan.stops.find((stop) => stop >= state.lap);
  if (next === undefined) return state;
  // The stint that stop would have started goes with it.
  const drop = Math.min(car.plan.compounds.length - 1, car.stint + 1);
  const compounds = car.plan.compounds.length > 1 ? car.plan.compounds.filter((_, position) => position !== drop) : car.plan.compounds;
  car.plan = { ...car.plan, stops: car.plan.stops.filter((stop) => stop !== next), compounds };
  return state;
};

export const cancelPit = (state, carId) => {
  const car = state.cars.find((entry) => entry.id === carId);
  if (car) car.pitRequest = null;
  return state;
};

/**
 * Team orders between the two cars of one team. "swap" asks the car in front to
 * let the other through on the next lap; "hold" stops them racing each other.
 */
export const setTeamOrder = (state, teamId, order) => requestTeamOrder(state, teamId, order, stateRules(state));

/**
 * The rival pit walls. Every team manages its cars the way the player can:
 * pace by tyre life and heat, mixture by what is left in the tank, the
 * battery by who is in front. `lap` is the lap about to be run (the step simulator
 * calls it at each car's own line crossing).
 */
/** The running car one place ahead of `car` on the road (by position), or null. */
const carAheadOf = (state, car) => state.cars.find((other) => other.status === "running" && other.position === car.position - 1) || null;

/**
 * RF-SIM-13: the rival pit walls' team orders, at the start of each race lap (both modes, SRS
 * 4.2), only where the rules allow them (rules.teamOrdersBanned; driver-attributes.json
 * effects.teamOrders). Two cars of one team running together swap when the one behind is
 * clearly quicker; with a rival right behind the second car they hold station instead of
 * fighting. The player's team is never touched: its orders are the player's (RF-CMD-01).
 */
export const aiTeamOrders = (state, lap) => {
  const rules = stateRules(state);
  const spec = DRIVER_BALANCE.effects.teamOrders;
  if (rules.teamOrdersBanned || state.safetyCar || lap < state.laps * spec.fromRaceShare || lap >= state.laps) return;
  state.aiOrders = state.aiOrders || {};
  const byTeam = {};
  state.cars.forEach((car) => {
    if (car.status === "running" && !car.isUser) (byTeam[car.teamId] = byTeam[car.teamId] || []).push(car);
  });
  Object.entries(byTeam).forEach(([teamId, pair]) => {
    if (pair.length !== 2) return;
    const [front, back] = pair[0].position < pair[1].position ? pair : [pair[1], pair[0]];
    const memory = (state.aiOrders[teamId] = state.aiOrders[teamId] || { lastSwap: -Infinity, set: null });
    const together = back.position === front.position + 1 && back.gapAhead !== null && back.gapAhead < spec.windowSec;
    let order = "free";
    if (together) {
      const edge = (front.expected ?? 0) - (back.expected ?? 0);
      const threat = state.cars.find((car) => car.status === "running" && car.teamId !== teamId && car.position === back.position + 1);
      if (edge > spec.swapPaceSec && lap - memory.lastSwap >= spec.cooldownLaps) {
        order = "swap";
        memory.lastSwap = lap;
      } else if (threat && threat.gapAhead !== null && threat.gapAhead < spec.holdThreatSec) order = "hold";
    }
    // Only undo what the AI itself set: a swap is cleared by the move once made.
    if (order !== "free" || memory.set === "hold") {
      if (state.teamOrders[teamId] !== "swap" || order === "swap") state.teamOrders[teamId] = order;
      memory.set = order;
    }
  });
};

export const rivalCalls = (state, car, lap = state.lap) => {
  const rules = stateRules(state);
  // Called at the start of a lap: the lap about to be run still counts.
  const remaining = state.laps - lap + 1;
  const life = tyreLifeUsed(car, rules);
  const attacking = car.gapAhead !== null && car.gapAhead < 1.2;
  const defending = car.gapBehind !== null && car.gapBehind < 1;
  const lonely = (car.gapAhead === null || car.gapAhead > 3) && (car.gapBehind === null || car.gapBehind > 4);
  // RF-SIM-13 / RF-STF-02 (driver-attributes.json effects.ai): stuck behind a car it has not the
  // pace to pass, an AI driver drops back into clean air to look after its tyres (sooner if it is
  // not aggressive); in a DRS train (both cars with DRS) it does not push; defending on old
  // tyres it keeps them and defends in the braking zones.
  const ai = DRIVER_BALANCE.effects.ai;
  const following = car.gapAhead !== null && car.gapAhead < ai.followGapSec;
  car.followLaps = following ? (car.followLaps || 0) + 1 : 0;
  const ahead = following ? carAheadOf(state, car) : null;
  const edge = ahead && Number.isFinite(ahead.expected) && Number.isFinite(car.expected) ? ahead.expected - car.expected : 0;
  const stuck = following && car.followLaps >= ai.stuckLaps + skillZ(car, "aggression") * ai.stuckAggression && edge < ai.paceEdge;
  const gapDrs = rules.drs?.detectionGap ?? 1;
  const train = Boolean(rules.drs?.enabled && ahead && car.gapAhead < gapDrs && ahead.gapAhead !== null && ahead.gapAhead < gapDrs);
  // How far the tyres must still go: to the next stop, or the flag.
  const nextStop = car.plan.stops.find((stop) => stop >= lap);
  const stintLeft = (nextStop ?? state.laps) - lap + 1;
  const spare = 1 - life - (stintLeft * stintWearOf(state, car)) / Math.max(1, tyreSpec(car.compound, rules).life);
  // RF-CMD-01: a player's car only on the parts its engineer runs (engineerOn; a rival always).
  const pace = engineerOn(car, "pace");
  if (!pace) {
    // the pit wall's pace order stays
  } else if (hotForSave(gripC(tyreThermalOf(state, car, rules)), tyreWindowOf(car, rules)) || life > 0.92) car.mode = "save";
  else if (car.outLap) car.mode = "push";
  else if (stuck && remaining > 3) car.mode = ai.cleanAirMode;
  else if (defending && !attacking && life > ai.defendTyreLife && remaining > 3) car.mode = "normal";
  else if (((attacking && !train) || defending) && life < 0.8 && remaining > 1) car.mode = spare > -0.05 ? "push" : "normal";
  else if (lonely && remaining > 4 && spare < 0.1) car.mode = "save";
  else car.mode = "normal";
  car.outLap = false;
  if (!rules.refuelling) {
    // SIM-C5 / GS-09 (race-energy.json tactics.fuelSpendToTarget): the target at the flag is the FIA's
    // fuel sample; what a safety car saved (scBurn) is burnt on the rich mix in the last laps.
    const fuelSpec = fuelOfState(state);
    const reserve = fuelReserveKgOf(rules.year ?? state.year) / (fuelSpec.kgPerLap > 0 ? fuelSpec.kgPerLap : 1);
    const paceBurn = MODES[car.mode]?.burn ?? MODE_BURN[car.mode] ?? 1;
    const lapBurn = paceBurn * (state.safetyCar ? SC_BURN : 1);
    // A push lap (an out lap, an attack) is not the pace to the flag: before the window the laps after
    // it are projected on the standard burn at most, or one push lap 50 laps from the flag would read
    // as a race short of fuel (lean, the slow mix). A saving pace is projected as it runs (it does burn
    // less, and fuelSpendMixOf puts the rich laps that leaves just before the window). Inside the
    // window the pace it runs is the one to the flag.
    const spendCfg = state.race.fullLaps
      ? { ...TACTICS_ENERGY.fuelSpendToTarget, laps: windowLapsOf(state.race, state.laps, TACTICS_ENERGY.fuelSpendToTarget.laps, 2),
        holdLaps: windowLapsOf(state.race, state.laps, TACTICS_ENERGY.fuelSpendToTarget.holdLaps) }
      : TACTICS_ENERGY.fuelSpendToTarget;
    const projected = remaining <= spendCfg.laps ? paceBurn : Math.min(paceBurn, 1);
    const spend = fuelSpendMixOf({ fuel: car.fuel, remaining, reserve, lapBurn, paceBurn: projected, lapsRun: lap - 1, mixes: MIXES, cfg: spendCfg });
    if (engineerOn(car, "mix")) car.fuelMode = spend.mix;
    car.fuelDelta = Math.round(spend.delta * fuelSpec.kgPerLap * 100) / 100;
    // RF-SIM-04: started short of the race (the era's limit, engine/energy.js) by more than the lean
    // mix saves - the conserve pace on top (its burn, race-eras.json modes), as the fuel-saving laps.
    if (pace && car.fuel < (remaining + reserve) * MIXES.lean.burn && MODES.conserve?.burn) car.mode = "conserve";
  }
  if (car.battery !== null && car.battery !== undefined && engineerOn(car, "energy")) {
    const fight = (car.gapAhead !== null && car.gapAhead < 1) || (car.gapBehind !== null && car.gapBehind < 0.8);
    if (rules.energy.kers) {
      // KERS: the budget comes back every lap, so it is spent every lap; all of it on the straight when fighting.
      car.ersMode = fight || remaining <= 2 ? "deploy" : "balanced";
    } else {
      car.ersMode = car.battery < 22 ? "harvest" : fight && car.battery > 40 ? "deploy" : "balanced";
      // 2026: within a second of the car ahead, the manual overtake mode replaces DRS.
      if (rules.energy.overtakeMode && car.gapAhead !== null && car.gapAhead < rules.energy.balance.overtakeGap && car.battery > 40) car.ersMode = "overtake";
      // SIM-C5 / GS-09 (race-energy.json tactics.ersEndgame): the last laps empty the store, all of it in a fight.
      const endgame = ersEndgameModeOf(rules, car, remaining);
      if (endgame) car.ersMode = endgame;
    }
  }
  refreshPace(state, car, lap);
};

// ----------------------------------------------------------------- a lap

/**
 * Pure (RF-SIM-09): the chance of a driver's mistake on one lap - a lock-up, a
 * trip wide, a spin - from the driver's control (RF-STF-02), pace mode, the wrong tyre for the water,
 * the wing and a cold tyre. For the step simulator, spread it over the lap.
 */
export const mistakeChanceOf = ({ driver = 1, mode = "normal", compound, wetness, wing = 0, cold = 0, rubber = 0 }) => {
  // RF-SIM-09 / RF-SIM-11: a tyre past its water capacity floats (aquaplaning), a wet on a dry
  // track slides, rubber on a wet line is slippery (race-weather.json mistakes).
  const m = WB.mistakes;
  const h = depthOfWetness(wetness);
  const floating = m.aquaplane * aquaplaningOf(compound, h);
  const wetOnDry = compound === "wet" && wetness < 0.3 ? m.wetOnDry : 0;
  const slip = wetness > WB.wetness.atSlickInter ? m.rubberSlip * Math.max(0, rubber) : 0;
  const mismatch = floating + wetOnDry + slip;
  // RF-STF-02: `driver` is the driver's factor (control, and adaptability in the wet: drivers/skills.js mistakeFactorOf).
  const chance = MISTAKE.chancePerLap * driver * modeEffect(mode).mistake * (1 + mismatch + m.wetFactor * wetness * (1 - wing * 2) + cold * MISTAKE.coldGain);
  return clamp(chance, MISTAKE.min, MISTAKE.max);
};

/**
 * Pure (RF-SIM-09, RF-SIM-14): the chances that a car stops for good on one lap - a failure
 * (`mechanical`) or a solo crash (`accident`) - from its hazards for the race
 * (engine/incidents.js raceHazards: the era's real rates from f1db, the car's reliability
 * against the field, unit wear and part damage, the driver's consistency, the circuit), the
 * pace mode, the safety car, a problem already on the car, the water and the wrong tyre.
 */
export const incidentChanceOf = ({ hazard, wetness = 0, mode = "normal", sc = false, issue = 0, compound = "hard", gapAhead = null, boostRisk = 1, temper = 1 }) => {
  const mech = REL.mechanical;
  const acc = REL.accident;
  const risk = modeEffect(mode).risk;
  const mismatch = !isWetTyre(compound) && wetness > 0.3 ? acc.mismatch : 1;
  return {
    // RF-SIM-09 (engine/turboBoost.js): more boost, more strain on the engine (1977-1988).
    mechanical: hazard.mech * risk * boostRisk * (sc ? mech.scFactor : 1) * (issue ? mech.issueFactor : 1),
    // RF-SIM-11: following in the spray raises the risk (race-weather.json spray).
    accident: hazard.accident * temper * risk * wetRiskOf(wetness) * mismatch * (sc ? acc.scFactor : 1) * (sc ? 1 : sprayRiskOf(depthOfWetness(wetness), gapAhead)),
    issue: hazard.issue,
    mismatch,
  };
};

/**
 * Pure (RF-SIM-07, RF-SIM-08): the chance a car that has caught the one ahead
 * gets past this lap. `delta` is the difference in underlying pace (s/lap),
 * `drs` the DRS bonus (0 when closed), `energy` the attack and defence bonuses.
 */
export const passChanceOf = ({ overtaking = 0.55, delta, drs = 0, skill = 0, style = 0, wetness = 0, attack = 0, defend = 0, aheadColdTyre = false, yellow = false }) => {
  // RF-STF-02: `skill` is the drivers' share (drivers/skills.js passSkillTerm: overtaking, defending,
  // braking, aggression), `style` the defender's style and the attacker's risk order (RF-CMD-01).
  const chance = clamp(
    PASS.base + overtaking * PASS.overtaking + (delta - PASS.paceThreshold) * PASS.pace + drs + skill + style + (wetness > PASS.wetFrom ? PASS.wet : 0) + attack - defend + (aheadColdTyre ? PASS.coldTyre : 0),
    PASS.min,
    PASS.max,
  );
  return yellow ? chance * BALANCE.raceControl.yellow.passFactor : chance;
};

/** RF-SIM-08: the DRS bonus on this circuit, more for more zones. */
export const drsBonusFor = (rules, zones) => (zones > 0 ? rules.drs.passBonus * (1 + rules.drs.extraPerZone * (zones - 1)) : 0);

/** The race-control stream: same seed, its own draws, so it never reshuffles the race. Shared with the step simulator (RF-SIM-10). */
export const controlStream = (state) => {
  if (!state._control) state._control = createStream(`${state.seed}::control`);
  return state._control;
};

/** Wetness of the track on lap `lap` (the weather timeline is per lap). */
export const wetnessOn = (state, lap) => state.weather.wetness[Math.min(Math.max(0, lap), state.laps)] ?? 0;

/**
 * The race as a whole at the start of lap `lap` (RF-SIM-11): the track temperature,
 * the rubber going down or washed off, and the rain or drying message. The quick mode
 * calls it as the field starts a lap, the step simulator as the leader does.
 */
export const beginLapWorld = (state, lap) => {
  const weather = state.weather;
  // RF-SIM-13: the rival pit walls' team orders for this lap.
  aiTeamOrders(state, lap);
  // RF-SIM-11: this lap's water for real - the previous lap's with the cars running now, the
  // safety car and the track temperature (engine/weather updateLapWater; lap 0 is the start).
  const field = state._sim?.field;
  if (field && lap >= 1 && lap <= state.laps) {
    // Snapshot the shared field at the line. Never run the aggregate solver on
    // top of the wheel passes, or the same cars would dry the track twice.
    weather.water[lap] = field.stats.line;
    weather.offLine[lap] = field.stats.off;
    weather.sectors[lap] = field.stats.sectors;
    weather.offSectors[lap] = field.stats.offSectors;
    weather.wetness[lap] = field.wetness;
  } else if (weather.sectors && lap >= 1 && lap <= state.laps) {
    const cars = state.cars.reduce((count, car) => count + (car.status === "running" ? 1 : 0), 0);
    updateLapWater(weather, lap, { cars, sc: Boolean(state.safetyCar), trackC: state.trackTemp ?? 30, baseLap: state.race.baseLap });
  }
  const wetness = weather.wetness[Math.min(lap, state.laps)] ?? 0;
  const previousWetness = weather.wetness[Math.max(0, lap - 1)] ?? 0;
  const climate = weatherClass(wetness);
  // RF-SIM-11. The sunset solver already integrated the thermal response
  // through the pre-race period, rain and sunset. Never relax it twice.
  if (state.trackTempBase !== undefined) {
    if (weather.solarTrack) {
      state.trackTemp = trackTargetOf(weather, lap);
    } else {
      const drift = trackDriftAt(lap, fullLapsOf(state.race, state.laps));
      const raining = weather.states && weather.states[Math.min(lap, state.laps)] >= WB.states.rainFrom;
      const target = (raining ? Math.min(state.trackTempBase, trackTargetOf(weather, lap)) : weather.states ? state.trackTempBase : state.trackTempBase - wetness * 16) + drift;
      state.trackTemp = Math.round((state.trackTemp + (target - state.trackTemp) * WB.temperature.relaxPerLap) * 10) / 10;
    }
    state.trackTemps.push(state.trackTemp);
  }

  // Rubber goes down through a dry race and the track quickens; water washes it off (race-weather.json rubber).
  const h = weather.water ? weather.water[Math.min(lap, state.laps)] ?? 0 : depthOfWetness(wetness);
  state.evolution = nextRubber(state.evolution, h, fullLapsOf(state.race, state.laps));

  // RF-SIM-11/13, RF-HQ-02: a new forecast from what the track and the sky are now.
  refreshOutlook(weather, lap, {
    race: state.race, trackC: state.trackTemp,
    pace: state.safetyCar ? (state.safetyCar.virtual ? simBalance.safetyCar.virtualLapFactor : simBalance.safetyCar.lapFactor) : 1,
    cars: state.cars.reduce((count, car) => count + (car.status === "running" ? 1 : 0), 0),
  });

  if (weatherClass(previousWetness) !== climate && lap > 1) {
    pushEvent(state, { type: wetness > previousWetness ? "rain" : "drying", wetness }, lap);
  }
  // SIM-C4 (GS-12, §1.5): race control's wet chain and the DRS messages of this lap.
  wetControlStep(state, lap);
  drsControlStep(state, lap);
};

/** KERS (RF-SIM-05): the deploy budget is restored at the line every lap. */
export const restoreKers = (rules, car) => {
  if (rules.energy.kers && car.battery !== null && car.battery !== undefined) car.battery = 100;
};

const TRACK_TYRES = TYRE_THERMAL.track;
/** TYR-1: the reference set the step sim's band weights were measured on (race-physics.json budget.tyre). */
const PHYSICS_TYRE = physicsBalance.budget.tyre;

/**
 * Pure (WX-2, SRS §6): the abrasion level of circuit `circuitId`'s asphalt in season `year` (race-tyres.json
 * track.abrasion.levels: per circuit, the seasons of each surface; a year outside them - the asphalt before a
 * resurfacing, whose level is not known - and a circuit without a row take defaultLevel). Without a year, the
 * last surface listed.
 */
export const abrasionLevelOf = (circuitId, year = null, a = TRACK_TYRES.abrasion) => {
  const periods = circuitId ? a.levels[circuitId] : null;
  if (!Array.isArray(periods) || !periods.length) return a.defaultLevel;
  if (!Number.isFinite(year)) return periods[periods.length - 1].level;
  const hit = periods.find((p) => (p.from === null || year >= p.from) && (p.to === null || year <= p.to));
  return hit ? hit.level : a.defaultLevel;
};

/**
 * Pure (RF-SIM-11): the rubber race.js beginLapWorld lays down on a dry lap of a `laps`-lap race - full at 55 %
 * of the distance (at least ten laps) - from `evolution`.
 */
export const rubberAfterDryLap = (evolution, laps) => Math.min(1, (evolution || 0) + 1 / Math.max(10, laps * 0.55));
const nextRubber = (value, h, laps) => h > WB.grip.dryBelowMm
  ? Math.max(Math.min(0, value || 0), (value || 0) - WB.rubber.washPerMm * h) : rubberAfterDryLap(value, laps);

/** Pure: the afternoon's drift of the dry track temperature over the race on lap `lap` of `laps` (beginLapWorld). */
export const trackDriftAt = (lap, laps) => Math.sin((lap / laps) * Math.PI) * 3 - (lap / laps) * 2;

/**
 * Pure (WX-2, RF-SIM-13, SRS 4.2): the mean factor of the asphalt on the wear over a dry race of `laps` laps that
 * starts with `evolution` of rubber and a `trackTemp` °C track - the rubber laid down lap by lap and the
 * afternoon's drift, as the race charges them (lapBudget trackWearOf) - so the plan sees the wear the race will
 * charge. 1 on the mean race at trackRefC (refEvolution).
 */
export const meanTrackWearOf = ({ laps, fullLaps = null, evolution = 0, trackTemp = THERMAL.trackRefC, circuitId = null, year = null }) => {
  const n = Math.max(1, Math.round(laps || 1));
  // The rubber and the afternoon go at the real race's rate, whatever part of it is run.
  const real = fullLaps ?? n;
  let rubber = evolution || 0;
  let sum = 0;
  for (let lap = 1; lap <= n; lap += 1) {
    rubber = rubber < 0 ? rubber : rubberAfterDryLap(rubber, real);
    sum += trackWearOf({ evolution: rubber, trackTemp: trackTemp + trackDriftAt(lap, real), circuitId, year }).factor;
  }
  return sum / n;
};

/**
 * WX-2 / WP11 (RF-SIM-13): the asphalt's factor a Grand Prix's strategists are calibrated with on its real stops
 * (strategyScales): a normal dry Sunday (rubber 0 at the start) at the dry track temperature of its climate
 * (weather climateTrackTempOf, ERA5 at the start hour), on its asphalt that season.
 */
export const strategyTrackWearOf = ({ race, rules, laps, year = rules?.year ?? null }) => {
  const circuitId = circuitIdOf(race, circuitFor(race, year).ref);
  return meanTrackWearOf({ laps, fullLaps: fullLapsOf(race, laps), evolution: 0, trackTemp: climateTrackTempOf(race), circuitId, year });
};

/**
 * Pure (WX-2, RF-SIM-03 graining): the rubber on the track itself, 0..1, on the weekend's scale (sessions.json
 * evolution.days) - not the race's own 0..1 (`evolution`, which starts at 0 on every dry Sunday): the Sunday
 * morning's `rubberStart` (createRace) plus what the race lays down from there; a washed track (evolution below 0)
 * is as the water left it.
 */
export const trackRubberOf = ({ evolution = 0, rubberStart = 0 }) => (evolution < 0 ? evolution : rubberStart + (1 - rubberStart) * evolution);

/**
 * Pure (WX-2; RF-SIM-03, RF-SIM-11, RNF-05): the asphalt's factor on a dry tyre's wear this lap -
 * the rubber laid down (`evolution`, race.js beginLapWorld: 0 green, 1 rubbered in, below 0 washed) and the
 * surface's abrasion on the circuit `circuitId` (Pirelli's 1-5 scale, race-tyres.json track.abrasion), which
 * sets how much a hot track over trackRefC wears more (race-eras.json tyres.thermal.trackWearPerC). Both are 1
 * on the mean race (refEvolution, trackRefC), so the wear the real stops were calibrated with stays (strategyScales).
 */
export const trackWearOf = ({ evolution = 0, trackTemp = THERMAL.trackRefC, circuitId = null, year = null }) => {
  const r = TRACK_TYRES.rubber;
  const a = TRACK_TYRES.abrasion;
  const rubber = clamp(1 + r.wearPerUnit * (r.refEvolution - evolution), r.min, r.max);
  // The scale's neutral level is defaultLevel (3 of Pirelli's 1-5): 1 there at any temperature.
  const abrasion = Math.max(0, 1 + (abrasionLevelOf(circuitId, year) - a.defaultLevel) * a.perLevel);
  const heat = Math.max(0.2, 1 + (trackTemp - THERMAL.trackRefC) * THERMAL.trackWearPerC * abrasion);
  return { rubber, abrasion, heat, factor: rubber * heat };
};

/**
 * Pure (WX-2, RF-SIM-03 graining): how grained a dry set is this lap, 0..1 - a green track (rubber below
 * track.graining.greenBelow) and a cold one (below coldBelowC, fully at fullColdC) on a new set, gone after
 * lastsLaps laps of the set, softer compounds more. Returns the lap time it costs and its extra wear share.
 */
export const grainingOf = ({ compound, tyreAge = 0, evolution = 0, trackTemp = THERMAL.trackRefC, wetTyre = false }) => {
  const g = TRACK_TYRES.graining;
  if (wetTyre) return { level: 0, time: 0, wear: 0 };
  const green = clamp((g.greenBelow - evolution) / g.greenBelow, 0, 1);
  const cold = clamp((g.coldBelowC - trackTemp) / (g.coldBelowC - g.fullColdC), 0, 1);
  const fresh = clamp(1 - tyreAge / g.lastsLaps, 0, 1);
  const level = green * cold * fresh * (g.byCompound[compound] ?? g.byCompound.default);
  return { level, time: g.timeSec * level, wear: g.wearGain * level };
};

/**
 * RF-SIM-02..06: one car's lap before traffic, the model both modes share (SRS 4.2).
 * Wears the tyres for the lap, spends the battery, and returns the parts: `expected`
 * (the lap with no scatter: pace, tyres, heat, fuel, battery, rubber, mode, mix, setup,
 * damage, problems, wing in the wet), `wake` (the quick mode's dirty air for the gap at
 * the line; the step simulator applies dirty air by distance instead), `volatility`
 * (the driver's scatter) and the terms the end of the lap needs. `energyGap` overrides the
 * gap the 2026 overtake mode reads at the line (the step simulator passes null and runs
 * the overtake mode by distance during the lap).
 */
export const lapBudget = (state, car, { lap = state.lap, wetness, sc = state.safetyCar, rules = stateRules(state), energyGap } = {}) => {
  const climate = weatherClass(wetness);
  const baseLap = state.race.baseLap;
  const spp = baseLap * 0.0012;
  const trackTemp = state.trackTemp ?? 30;
  const fuelSpec = fuelOfState(state);
  const fuelStart = state.fuelStart ?? fuelSpec.startLaps ?? state.laps;
  const evolution = -0.55 * (state.evolution || 0);
  const refuel = rules.refuelling;
  const mode = modeEffect(car.mode);
  const mix = mixEffect(car.fuelMode);
  const boost = boostOfCar(state, car, rules);
  const pace = car.pace[climate] ?? car.pace.dry;

  // Tyres: their heat through the lap, in °C (SIM-6, engine/tyres/thermal.js), decides how they grip and wear.
  const dirty = car.gapAhead !== null && car.gapAhead !== undefined && car.gapAhead < 1 && lap > 1 && !sc ? 1 - car.gapAhead : 0;
  const heat = heatLapOf(state, car, { lap, wetness, sc, rules, dirty });
  // The mistake chance reads the cold in its own unit (race-tyres.json gripCurve.mistakeColdPerC).
  const cold = heat.lap.coldC * TYRE_THERMAL.gripCurve.mistakeColdPerC;
  const wing = car.wing ?? 0;
  // WX-2 (RF-SIM-03, RF-SIM-11): the asphalt - rubber, abrasion and its heat - and graining on a green, cold track.
  const wetTyre = isWetTyre(car.compound);
  const asphalt = trackWearOf({ evolution: state.evolution || 0, trackTemp, circuitId: state.pitLane?.circuitId ?? null, year: rules.year ?? state.year });
  // Graining reads the rubber on the track (the weekend's, trackRubberOf), not the race's own scale.
  const grain = grainingOf({ compound: car.compound, tyreAge: car.tyreAge, evolution: trackRubberOf({ evolution: state.evolution || 0, rubberStart: state.rubberStart ?? 0 }), trackTemp, wetTyre });
  const wearRate =
    car.wearFactor * mode.wear * (1 + heat.cost.wear + dirty * THERMAL.dirtyWear + Math.max(0, -wing) * THERMAL.negativeWingWear) * (wetTyre ? 1 + (trackTemp - THERMAL.trackRefC) * THERMAL.trackWearPerC : asphalt.factor) * (1 + grain.wear);
  car.tyreWear += wearRate * (sc ? THERMAL.scWear : 1);
  // Effective age, including heat and driving style, for both rain tyres and slicks.
  const tyre = tyreTime({ compound: car.compound, age: car.tyreWear, wetness, era: rules, wearFactor: 1, baseLap });

  // Fuel weight: in the refuelling years the stint's load, otherwise the race's
  // load measured against the half-tank the reference lap was run on.
  const fuel = fuelTime({ fuel: car.fuel, refuel, fuelStart: state.fuelReference ?? fuelStart, perLap: fuelSpec.secPerLap });

  // The battery (RF-SIM-05).
  let energyTime = 0;
  car.overtakeActive = false;
  // SIM-7 tacticas: the battle assist may run this lap on another mode than the pit wall's (engine/energy.js);
  // `ersLap` holds it only while it differs, so a mode changed mid-lap still reads live (step mode).
  const ersMode = sc ? car.ersMode : battleAssistModeOf(rules, car, TACTICS.battleAssist);
  car.ersLap = ersMode !== car.ersMode ? ersMode : null;
  if (car.battery !== null && car.battery !== undefined) {
    const step = energyStep({ rules, mode: ersMode, battery: car.battery, gapAhead: sc ? null : energyGap !== undefined ? energyGap : car.gapAhead });
    car.battery = step.battery;
    car.overtakeActive = step.overtake;
    energyTime = step.time;
  }

  const thermal = heat.cost.time + grain.time;
  // Dirty air, and in the wet the spray of the car ahead (race-weather.json spray; the step sim applies it by distance).
  const spray = sc || lap <= 1 ? 0 : sprayLossOf(depthOfWetness(wetness), car.gapAhead);
  const wake = dirty * rules.dirtyAir + spray;
  // RF-STF-02: accuracy sets the lap-to-lap scatter.
  const volatility = baseLap * NOISE.lapShare * volatilityFactorOf(car) * (1 + wetness * NOISE.wetGain);
  // What the car would do with no scatter: the speed a following driver can actually use to pass.
  const expected =
    baseLap - pace * spp + tyre + fuel + mode.time + mix.time + boost.time + energyTime + thermal + evolution + car.setup + car.damage + car.issue + (car.form || 0) * baseLap -
    wing * wetness * baseLap * 0.012 +
    tacticTime(car, baseLap);
  car.expected = expected;
  // TYR-1 (RF-SIM-03): the grip this set has lost or kept against the reference set - its wear and cliff against
  // the same set after race-physics.json budget.tyre.refLaps laps at this lap's wear rate, its heat out of the window
  // and graining - which the step sim spends where grip limits the car (engine/sim/trackTables.js tyreSens) instead
  // of by band like the rest. budget.sensitivity was measured on first-stint race laps (PT-3, OpenF1 laps 3-8), so
  // their tyre is already in it: only the difference from it moves (a new set gains in the corners and the exits, a
  // worn one loses there). The compound's offset and the water stay with the rest (the wet sectors share the water:
  // stepRace wetLap). The reference set is refLaps laps old at this set's base wear rate - the car and the circuit
  // (car.wearFactor) on the mean race's asphalt (rubber at refEvolution, the track at trackRefC: trackWearOf is 1
  // there), in the normal mode, in clean air, without graining and not behind the safety car - so neither this lap's
  // conditions nor its graining move the reference and tyreTime is the set's own loss against it (a safety-car lap
  // wears the set at scWear and the reference stays where it was).
  const refAge = PHYSICS_TYRE.refLaps * car.wearFactor * trackWearOf({ evolution: TRACK_TYRES.rubber.refEvolution }).factor;
  const reference = isWetTyre(car.compound)
    ? tyreTime({ compound: car.compound, age: PHYSICS_TYRE.refLaps, wetness, era: rules, baseLap })
    : tyreTime({ compound: car.compound, age: refAge, wetness, era: rules, wearFactor: 1, baseLap });
  return { expected, wake, volatility, dirty, cold, wing, wetness, mix, energyTime, spray, rubber: state.evolution || 0, heat, tyreTime: tyre - reference + thermal };
};

/**
 * The start (lap 1 only): a launch is a skill and the first lap is a scrum - the further
 * back (`gridIndex`), the more of it you are stuck in, so the field strings out. The step
 * simulator keeps only `scrumShare` of the scrum, because its traffic is real.
 */
export const startTerm = (car, gridIndex, stream, scrumShare = 1) =>
  stream.normal(0, START.launchSd) - startSkillTime(car) + START.scrumSec + gridIndex * START.scrumPerSlotSec * scrumShare;

/**
 * A mistake this lap (RF-SIM-09): a lock-up, a trip wide, a spin. Sets
 * `car.pendingMistake` (seconds) and returns its kind, or null. Where it happens is the
 * caller's (a corner of the circuit); a lock-up flat-spots the tyre (+0.8 laps of wear).
 */
export const rollMistake = (car, { wetness, wing, cold, rubber = 0, risk = 1 }, stream) => {
  // SIM-7 tacticas: off the kerbs the driver makes fewer mistakes (race-sim.json tactics.avoidKerbs.mistakeFactor).
  const kerbs = kerbsOf(car);
  // INC-4: last laps' incident fades before this lap's roll (drivers/form.js; the same in both modes).
  fadeTilt(car);
  const base = mistakeChanceOf({ driver: mistakeFactorOf(car, wetness) * risk, mode: car.mode, compound: car.compound, wetness, wing, cold, rubber });
  const mistakeChance = kerbs ? base * kerbs.mistakeFactor : base;
  car.pendingMistake = stream.chance(mistakeChance) ? stream.range(MISTAKE.costSec[0], MISTAKE.costSec[1]) : 0;
  if (!car.pendingMistake) return null;
  const kind = car.pendingMistake > MISTAKE.spinAboveSec ? "spin" : car.pendingMistake > MISTAKE.wideAboveSec ? "wide" : "lockup";
  if (kind === "lockup") car.tyreWear += MISTAKE.lockupWearLaps;
  else addTilt(car);
  return kind;
};

// ------------------------------------------------- SIM-7 track limits and damage

const round1 = (x) => Math.round(x * 10) / 10;

/**
 * Pure (SIM-7 errores-visibles, RF-SIM-09, RF-SIM-10): the chance a car leaves the track limits on one
 * green lap - the circuit's rate measured in OpenF1 race_control 2023-2024 (race-eras.json trackLimits,
 * the mean where the circuit was not measured) × pace mode × the driver's aggression × the kerbs avoided
 * × a worn tyre × water. 0 in an era without the procedure (era-defaults.json trackLimits).
 */
export const trackLimitsChanceOf = ({ rules, circuitId = null, mode = "normal", aggressionZ = 0, avoidKerbs = false, tyreLife = 0, wetness = 0 }) => {
  if (!rules.raceControl.trackLimits) return 0;
  const tl = TRACK_LIMITS;
  const base = circuitId && tl.circuits[circuitId] !== undefined ? tl.circuits[circuitId] : tl.perCarLap;
  const aggression = Math.max(0, 1 + tl.aggressionPerZ * aggressionZ);
  const kerbs = avoidKerbs ? TACTICS.avoidKerbs.trackLimitsFactor : 1;
  const worn = 1 + tl.wornTyreGain * Math.max(0, tyreLife - tl.wornFrom);
  return clamp(base * (tl.byMode[mode] ?? 1) * aggression * kerbs * worn * (1 + tl.wetFactor * wetness), 0, tl.max);
};

/**
 * SIM-7: does the car exceed the track limits this lap (green only, on the limits stream)? Returns the
 * corner (or null) where it does, or undefined when it does not. The caller judges it where its clock is
 * (judgeTrackLimits): at once in the quick mode, at that corner in the step mode.
 */
export const rollTrackLimits = (state, car, { rules = stateRules(state), wetness = 0, sc = state.safetyCar, stream = limitsStream(state) } = {}) => {
  if (sc || car.status !== "running" || !rules.raceControl.trackLimits) return undefined;
  const chance = trackLimitsChanceOf({
    rules, circuitId: state.pitLane?.circuitId ?? null, mode: car.mode, aggressionZ: skillZ(car, "aggression"), avoidKerbs: Boolean(kerbsOf(car)),
    tyreLife: isWetTyre(car.compound) ? 0 : tyreLifeUsed(car, rules), wetness,
  });
  if (!stream.chance(chance)) return undefined;
  return spotOn(state, stream, "mistake");
};

/**
 * SIM-7 / RF-SIM-10: race control on a track-limits offence, by the era's ladder (era-defaults.json
 * trackLimits.race): the lap is deleted (no fastest lap from it), the black-and-white flag at
 * `blackWhiteAt` (with a warning to the player's driver), and the time penalty of each step after it.
 * `lap` is the car's lap, `raceLap` the race's (the step sim passes both).
 */
export const judgeTrackLimits = (state, car, corner, { lap = state.lap, raceLap = lap, rules = stateRules(state) } = {}) => {
  const procedure = rules.raceControl.trackLimits;
  if (!procedure || car.status !== "running") return;
  car.trackLimits = (car.trackLimits || 0) + 1;
  const strike = car.trackLimits;
  const deleted = procedure.race.deleteLap;
  if (deleted) car.lapDeleted = true;
  pushEvent(state, { type: "track-limits", carId: car.id, corner: corner ?? null, strike, deleted }, lap);
  if (procedure.race.blackWhiteAt && strike === procedure.race.blackWhiteAt) {
    pushEvent(state, { type: "black-white", carId: car.id, offence: "trackLimits", tia: true, strike, corner }, lap);
    if (car.isUser) pushRadio(state, car, "track-limits", { strike }, lap, TRACK_LIMITS.radioCooldownLaps);
  }
  const step = procedure.race.penalties.find((row) => row.at === strike);
  if (!step) return;
  const type = rules.raceControl.penaltyTypes.includes(step.type) ? step.type : penaltyFor(rules, "trackLimits");
  if (type) givePenalty(state, car, "trackLimits", type, raceLap, { tia: true, strike, corner, finding: "limits" });
};

/**
 * SIM-7 danos-visibles (RF-DEV-08): floor damage this lap - from the kerbs (less when avoiding them) or from
 * this lap's trip off the road (`kind` of the mistake, race-reliability.json damage.floor.offTrackKinds) - by
 * the era's rate in f1db (engine/incidents.js floorDamageChancesOf), on the damage stream. The loss (s a lap)
 * counts from the next lap the car plans; a floor is not changed at a stop. Returns the seconds a lap added.
 */
export const rollFloorDamage = (state, car, { lap = state.lap, kind = null, rules = stateRules(state), sc = state.safetyCar, stream = damageStream(state) } = {}) => {
  if (car.status !== "running") return 0;
  const kerbs = kerbsOf(car);
  const chances = floorDamageChancesOf({ year: rules.year ?? state.year, laps: fullLapsOf(state.race, state.laps), kerbFactor: kerbs ? kerbs.floorDamageFactor : 1 });
  const kerbChance = sc ? 0 : chances.perLap;
  const chance = kind && DAMAGE.floor.offTrackKinds.includes(kind) ? 1 - (1 - kerbChance) * (1 - chances.offTrack) : kerbChance;
  if (!(chance > 0) || !stream.chance(chance)) return 0;
  const loss = floorLossOf(stream);
  car.floorDamage = (car.floorDamage || 0) + loss;
  pushEvent(state, { type: "damage", carId: car.id, part: "floor", loss: round1(loss), total: round1(car.floorDamage) }, lap);
  if (car.isUser) pushRadio(state, car, "floor-damage", { loss: round1(car.floorDamage) }, lap, DAMAGE.radioCooldownLaps);
  return loss;
};

/**
 * SIM-7: debris left at `corner` by a touch (applyContact) - an object on the track for a few laps
 * (race-reliability.json damage.debris.clearLaps, on the damage stream), cleared when a safety car or VSC
 * ends (state.restartLap). The live view reads it (snapshot.debris).
 */
const dropDebris = (state, corner, carId, raceLap) => {
  if (!state.debris) state.debris = [];
  const laps = debrisLapsOf(damageStream(state));
  state.debris.push({ corner: corner ?? null, carId, lap: raceLap, until: raceLap + laps });
};

/** SIM-7: the debris still on the track on race lap `raceLap`. */
export const activeDebris = (state, raceLap = state.lap) =>
  (state.debris || []).filter((item) => item.lap <= raceLap && item.until >= raceLap && !(state.restartLap && state.restartLap > item.lap));

/**
 * SIM-7: a car passing debris this lap may pick up a puncture (damage.debris.punctureChance, lower behind
 * the SC or on the VSC), on the damage stream. Returns `{ corner, limp }` (limp: the share of a lap the
 * puncture costs, as contact.limpLoss) or null; the caller pays it where its clock is (applyDebrisPuncture).
 */
export const debrisPass = (state, car, { raceLap = state.lap, stream = damageStream(state) } = {}) => {
  if (car.status !== "running" || car.puncture || !state.debris || !state.debris.length) return null;
  const live = activeDebris(state, raceLap);
  for (let k = 0; k < live.length; k += 1) {
    const item = live[k];
    if (item.carId === car.id && item.lap === raceLap) continue;
    if (stream.chance(debrisPunctureChanceOf(Boolean(state.safetyCar)))) return { corner: item.corner, limp: stream.range(REL.contact.limpLoss[0], REL.contact.limpLoss[1]) };
  }
  return null;
};

/** RF-SIM-09: does this worn-out set blow this lap? On its own stream per car and lap. Returns a hit as debrisPass or null. */
export const wornPass = (state, car, { rules = stateRules(state), lap = state.lap } = {}) => {
  if (car.status !== "running" || car.puncture) return null;
  const chance = blowoutChanceOf(tyreLifeUsed(car, rules), car.mode);
  if (!(chance > 0)) return null;
  const stream = createStream(`${state.seed}::worn::${car.id}::${lap}`);
  if (!stream.chance(chance)) return null;
  return { corner: spotOn(state, stream, "mistake"), limp: stream.range(WORN.limpLoss[0], WORN.limpLoss[1]), worn: true };
};

/** SIM-7: the puncture from debris (or a worn-out set, `hit.worn`) - the car must stop (pitDecision), the seconds it loses now. */
export const applyDebrisPuncture = (state, car, hit, lap = state.lap) => {
  car.puncture = true;
  pushEvent(state, { type: "puncture", carId: car.id, corner: hit.corner, ...(hit.worn ? { worn: true } : { debris: true }) }, lap);
  if (car.isUser) pushRadio(state, car, "puncture", hit.worn ? { worn: true } : {}, lap, DAMAGE.radioCooldownLaps);
  return hit.limp * (state.race.baseLap || 90);
};

/** The end of a car's lap: tyre age, fuel burnt (or the stint's lap of it), the tyre's heat at the end of the lap (SIM-6). */
export const endLapWear = (state, car, plan, { wetness, sc = state.safetyCar, rules = stateRules(state), lap = state.lap } = {}) => {
  car.tyreAge += 1;
  // The tank can run dry: a player's car that misses its fuel stop stops on the road (failureOf, dryShareOf).
  const before = car.fuel;
  // Behind the SC a lap burns less in every era: what it saves lets a stint run on.
  if (rules.refuelling) car.fuel = car.isUser ? car.fuel - (sc ? SC_BURN : 1) : Math.max(0, car.fuel - (sc ? SC_BURN : 1));
  else car.fuel -= plan.mix.burn * boostOfCar(state, car, rules).burn * (MODES[car.mode]?.burn ?? MODE_BURN[car.mode] ?? 1) * (sc ? SC_BURN : 1);
  car.fuelBurn = before - car.fuel;

  // SIM-6: the heat the lap left in the tyre (lapBudget's integration, or the same one now for a caller without it).
  const heat = plan.heat || heatLapOf(state, car, { lap, wetness, sc, rules, dirty: plan.dirty || 0 });
  car.tyreThermal = heat.next;
  // The lap's mean and its heat inputs: the cold-tyre pass bonus reads the mean, the step view the inputs.
  car.tyreLap = {
    meanC: heat.lap.meanC, coldC: heat.lap.coldC, hotC: heat.lap.hotC, q: heat.inputs.q, airC: heat.inputs.airC, trackC: heat.inputs.trackC, neutral: heat.inputs.neutral,
  };
  publishHeat(car, rules);
};

/** Race control watches the lights (RF-SIM-10): a jump start is investigated. */
export const jumpStartChecks = (state, cars, lap = state.lap) => {
  const control = controlStream(state);
  const jump = BALANCE.penalties.offences.jumpStart;
  cars.forEach((car) => {
    if (control.chance(jump.chancePerCar)) investigate(state, car, "jumpStart", null, lap, { source: "simulation" });
  });
};

/**
 * RF-SIM-09 / RF-SIM-14: does this lap end the car's race - a failure, an accident, a
 * spin into the wall, an empty tank? Returns `{ reason, fromMistake }` or null; a
 * problem that only slows the car (a misfire, a stuck gear) is booked here with its event.
 */
export const failureOf = (state, car, { lap = state.lap, wetness, sc = state.safetyCar, rules = stateRules(state), stream } = {}) => {
  if (!car.hazard) ensureHazards(state);
  const risk = incidentChanceOf({ hazard: car.hazard, wetness, mode: car.mode, sc: Boolean(sc), issue: car.issue, compound: car.compound, gapAhead: lap > 1 ? car.gapAhead : null, boostRisk: boostOfCar(state, car, rules).risk, temper: raceRiskOf(state, lap).accident });
  const roll = stream.next();
  if (roll < risk.mechanical) {
    // RF-SIM-14: which component broke, by the era's real split (and the car's worn units).
    car.failedComponent = pickGroup(car.hazard.groups, stream.next());
    // INC-3 (INCIDENTS §3.1, §4.4): what broke and how it shows - on its own stream per car and lap, so the race's
    // draws do not move (RNF-05). The step mode plays the symptoms; the quick mode only retires the car.
    car.failure = { ...failureDetailOf({ group: car.failedComponent, car, year: rules.year ?? state.year, stream: createStream(`${state.seed}::failure::${car.id}::${lap}`) }), lap };
    return { reason: "mechanical", component: car.failedComponent, failure: car.failure, fromMistake: false };
  }
  if (roll < risk.mechanical + risk.accident) return { reason: "accident", fromMistake: false };
  const crash = REL.accident.mistakeCrash;
  if (car.pendingMistake > crash.minLoss && stream.chance(crash.chance * risk.mismatch * car.hazard.crashScale)) return { reason: "accident", fromMistake: true };
  // A problem that does not stop the car but slows it: a misfire, a gearbox stuck in a gear.
  if (!car.issue && stream.chance(risk.issue)) {
    car.issue = Math.round(stream.range(0.5, 2.2) * 10) / 10;
    pushEvent(state, { type: "issue", carId: car.id, loss: car.issue }, lap);
  }
  if (car.fuel < 0) return { reason: "fuel", fromMistake: false };
  return null;
};

/** RF-SIM-04: the share of this lap a car that runs dry on it still covers. */
export const dryShareOf = (car) => (car.fuelBurn > 0 ? clamp((car.fuel + car.fuelBurn) / car.fuelBurn, 0.001, 0.999) : 0.001);

/** Hazards for a race state that lost them (an old save, a postMessage copy): computed again from its cars. */
export const ensureHazards = (state) => {
  const hazards = raceHazards({ cars: state.cars, year: stateRules(state).year ?? state.year, laps: fullLapsOf(state.race, state.laps), attrition: state.race.profile?.attrition, trackTemp: state.trackTempBase ?? null });
  state.cars.forEach((car) => {
    car.hazard = hazards[car.id];
  });
};

/** A problem that loses this much a lap (s) is looked at in the box. */
const ISSUE_STOP = 1.4;

/** RF-SIM-04/12: `decision.fuel` is what the car leaves with (laps); the rig only adds what the tank lacks, and never takes any out. */
export const fuelToAdd = (onBoard, target) => Math.max(0, (target || 0) - Math.max(0, onBoard || 0));

/**
 * RF-SIM-12, RF-STF-07 (WP7): the time a stop takes in the box, stage by stage
 * (engine/sim/pitStop.js planStop: marks, jacks, four wheels in parallel with the wing and,
 * in refuelling eras, the fuel, then the release, each with its crew role and its error roll)
 * - fuel only in 2005 unless the weather or damage needs tyres - and whether the tyres are
 * changed. The draws come from the crew's own stream (`crew`; the quick mode passes
 * crewStream(state), the step mode its `crew` stream), never from the race's.
 */
export const pitStopTime = (car, decision, { rules, stream, crew = stream, kgPerLap = null }) => {
  const refuelLoad = rules.refuelling ? fuelToAdd(car.fuel, decision.fuel) : 0;
  // 2005: no tyre changes in the race - a planned stop is fuel only, unless the
  // weather changed (wet <-> dry) or the car is damaged.
  const weatherSwitch = isWetTyre(decision.compound) !== isWetTyre(car.compound) || (isWetTyre(decision.compound) && decision.compound !== car.compound);
  // A rain set worn out is changed in any year (2005 allowed it for safety).
  const wornWet = decision.planned && wetSetWorn(car, rules);
  // A real boolean: undefined would fall back to planStop's default, a full tyre stop.
  const tyresChanged = Boolean(rules.tyres.changesInRace || weatherSwitch || wornWet || decision.worn || (decision.repair && (car.damage > 0 || car.puncture)));
  const wing = decision.repair && car.damage > 0 ? "change" : null;
  const plan = planStop({ rules, crew: car.crew, tyres: tyresChanged, refuelLaps: refuelLoad, wing, stream: crew, kgPerLap });
  return { stationary: plan.stationary, slow: plan.slow, tyresChanged, refuelLoad, stages: plan.stages, mistake: plan.mistake };
};

/** The wait for a team-mate already in the box (double stack), in seconds (race-eras.json `pit.doubleStackWait`). */
export const DOUBLE_STACK_WAIT = PIT.doubleStackWait;

// The state used by the lap budget. No events, counters or penalties:
// on an Atlas route the line may come before the actual garage.
const fitStopSetup = (state, car, decision, stop, lap, rules) => {
  if (stop.tyresChanged) {
    car.compound = decision.compound;
    car.tyreAge = 0;
    car.tyreWear = 0;
    fitFreshSet(state, car, rules, lap);
  }
  car.lastPitLap = lap;
  car.outLap = true;
  car.stint += decision.planned ? 1 : 0;
  if (decision.repair) {
    car.damage = 0;
    car.puncture = false;
    car.issue = car.issue > 1.2 ? car.issue * 0.5 : 0;
  }
  if (rules.refuelling) car.fuel = Math.max(car.fuel, decision.fuel);
};

/**
 * RF-SIM-03/04/12/15. Plan once, on the same RNG stream and with the
 * setup the driver will have on the out-lap. Until the real work in
 * the garage, keep the old set, stint and damage visible. A retirement
 * before the box discards the projection without booking a stop.
 */
export const budgetBeforeService = (state, car, booking, rules, begin) => {
  const keys = ["lastPitLap", "outLap", "stint"];
  if (booking.stop.tyresChanged) keys.push("compound", "tyreAge", "tyreWear", "tyreThermal", "tyreC", "tyreTemp", "tyreSet", "tyreFitted", "tyreLap");
  if (booking.decision.repair) keys.push("damage", "puncture", "issue");
  if (rules.refuelling) keys.push("fuel");
  const capture = () => Object.fromEntries(keys.map(key => [key, car[key]]));
  const before = capture();
  try {
    fitStopSetup(state, car, booking.decision, booking.stop, booking.lap, rules);
    begin();
    booking.setup = capture();
  } finally {
    Object.assign(car, before);
  }
};

/**
 * RF-SIM-12 / RF-SIM-10: the work done in the box - tyres, fuel, repairs, a +5/+10 s
 * penalty served before the crew touches the car - with its events and the pit-lane
 * offences the stewards may look at. `stop` is pitStopTime's answer, `queue` the
 * double-stack wait. Returns the penalty seconds served at this stop.
 */
export const applyPitStop = (state, car, decision, stop, { lap = state.lap, queue = 0, rules = stateRules(state), booking = null } = {}) => {
  const { stationary, slow, tyresChanged, refuelLoad } = stop;
  const refuel = rules.refuelling;
  const served = booking ? booking.seconds : car.pendingTime || 0;
  // RF-SIM-09: what was repaired - a puncture, or a front wing (damage) - shown on the pit event.
  const repaired = decision.repair ? (car.puncture ? "puncture" : car.damage > 0 ? "wing" : null) : null;
  if (booking?.setup) Object.assign(car, booking.setup);
  else fitStopSetup(state, car, decision, stop, lap, rules);
  if (tyresChanged && !car.compoundsUsed.includes(decision.compound)) car.compoundsUsed.push(decision.compound);
  car.stops += 1;
  if (car.waitingForRain) delete car.waitingForRain;
  if (decision.call) pushEvent(state, { type: "call", carId: car.id, call: decision.call }, lap);
  // RF-SIM-10: in with the pit lane closed (2007-08) because the tank was dry. The stewards see it.
  if (decision.laneClosed) investigate(state, car, "pitLaneClosed", null, lap, { source: "simulation" });
  if (!booking) car.pitRequest = null;
  pushEvent(state, {
    type: "pit", carId: car.id, compound: car.compound, stationary: Math.round((stationary + queue) * 10) / 10, slow: slow > 0, stacked: queue > 0,
    ...(refuel ? { refuel: Math.round(refuelLoad * 10) / 10 } : {}),
    ...(tyresChanged ? {} : { tyres: false }),
    ...(repaired ? { repair: repaired } : {}),
    ...(served ? { penalty: served } : {}),
  }, lap);
  if (served) {
    // A sanction issued after the Atlas car crossed the entry did
    // not reserve any time in this stop. Leave it for the next one.
    car.pendingTime = booking ? Math.max(0, car.pendingTime - served) : 0;
    const due = booking ? car.penalties.slice(0, booking.penaltyCount) : car.penalties;
    due.filter((penalty) => penalty.kind === "time" && !penalty.served).forEach((penalty) => (penalty.served = true));
    pushEvent(state, { type: "penalty-served", carId: car.id, seconds: served }, lap);
  }
  pitLaneOffences(state, car, queue > 0, lap);
  return served;
};

/** RF-SIM-10: rain no car can race in stops the race (decided on the race-control stream). */
export const rainRedFlagCheck = (state, wetness, lap = state.lap) => {
  const redCfg = BALANCE.raceControl.redFlag;
  if (!state.pendingRed && wetness >= redCfg.rainWetness && (state.redFlags || 0) < redCfg.maxPerRace && lap < state.laps && controlStream(state).chance(redCfg.rainChance)) {
    state.pendingRed = "rain";
  }
};

/**
 * Run one lap for the whole field. Returns the events it produced, which the
 * live view turns into commentary.
 */
export const stepLap = (state) => {
  if (state.finished) return [];
  const stream = state._stream || createStream(`${state.seed}::race`);
  state._stream = stream;
  controlStream(state);
  const rules = stateRules(state);
  const firstEvent = state.events.length;
  state.lap += 1;
  const lap = state.lap;
  const wetness = state.weather.wetness[Math.min(lap, state.laps)] ?? 0;
  const baseLap = state.race.baseLap;
  state.yellow = null;
  if (!state.investigations) state.investigations = [];
  beginLapWorld(state, lap);

  const sc = state.safetyCar;
  const before = runningOrder(state).filter((car) => car.status === "running");
  const beforeIndex = Object.fromEntries(before.map((car, index) => [car.id, index]));
  const lapStart = Object.fromEntries(before.map((car) => [car.id, car.time]));
  const leaderBefore = before[0];

  // KERS: the deploy budget is restored at the line every lap.
  before.forEach((car) => restoreKers(rules, car));

  before.forEach((car) => {
    // RF-CMD-01: the player's cars too, on the parts their engineer runs (engineerOn).
    rivalCalls(state, car);
  });

  // ---- lap times
  before.forEach((car) => {
    const plan = lapBudget(state, car, { lap, wetness, sc, rules });
    let time = plan.expected + plan.wake + stream.normal(0, plan.volatility);

    // The start: a launch is a skill and the first lap is a scrum.
    if (lap === 1) time += startTerm(car, beforeIndex[car.id] ?? 0, stream);

    // A mistake: a lock-up, a trip wide, a spin - at a corner of this circuit.
    const kind = rollMistake(car, { ...plan, risk: raceRiskOf(state, lap).mistake }, stream);
    time += car.pendingMistake;
    if (kind) {
      const corner = spotOn(state, stream, "mistake");
      pushEvent(state, { type: "mistake", carId: car.id, kind, corner, loss: Math.round(car.pendingMistake * 10) / 10 });
      // A car stopped or off the road at a corner: yellow flags there (RF-SIM-10).
      if (!sc && BALANCE.raceControl.yellow.mistakeKinds.includes(kind)) waveYellow(state, corner, car.id);
    }

    // SIM-7 errores-visibles / danos-visibles, each on its own stream (RNF-05): track limits (the lap deleted,
    // the era's ladder), floor damage from the kerbs or from this lap's trip off the road, a puncture on debris.
    car.lapDeleted = false;
    const limits = rollTrackLimits(state, car, { rules, wetness, sc });
    if (limits !== undefined) judgeTrackLimits(state, car, limits, { lap, rules });
    rollFloorDamage(state, car, { lap, kind, rules, sc });
    const debris = debrisPass(state, car, { raceLap: lap }) || wornPass(state, car, { rules, lap });
    if (debris) time += applyDebrisPuncture(state, car, debris, lap);

    // SIM-5 (RNF-07): the pace behind the safety car or on the VSC delta, measured in OpenF1 (race-sim.json safetyCar).
    if (sc) time = Math.max(time, baseLap * (sc.virtual ? simBalance.safetyCar.virtualLapFactor : simBalance.safetyCar.lapFactor));

    car.lapTime = time;
    endLapWear(state, car, plan, { wetness, sc, rules });
  });

  // ---- jump starts: race control watches the lights (RF-SIM-10); none after a wet start behind the SC (SIM-C4)
  const launchLap = launchLapOf(state);
  if (lap === launchLap) jumpStartChecks(state, before);

  // ---- the first corner (RF-SIM-09): the launch and the touches of state.turnOne
  if (lap === launchLap) applyTurnOne(state, before, stream);

  // ---- failures, accidents, problems and empty tanks
  before.forEach((car) => {
    if (car.status !== "running") return;
    const failure = failureOf(state, car, { lap, wetness, sc, rules, stream });
    if (failure) retire(state, car, failure.reason, failure.reason === "fuel" ? { share: dryShareOf(car) } : undefined);
  });
  // ---- a suspension broken in a touch this lap: the car reaches the line and stops (RF-SIM-09)
  before.forEach((car) => {
    if (car.status === "running" && car.retireAtLine && lap >= car.retireAtLine) retire(state, car, "collision", { share: 0.97, corner: car.retireCorner ?? null });
  });

  const running = before.filter((car) => car.status === "running");

  // ---- penalties served in the pit lane: drive-through and stop-go (RF-SIM-10)
  running.forEach((car) => servePitPenalty(state, car, sc));

  // ---- pit stops at the end of the lap
  const boxByTeam = {};
  running.forEach((car) => {
    if (car.pit?.penalty) return;
    // SIM-5 (era-defaults.json scPitClosed): no stop on the lap the safety car came out in the eras that closed the lane.
    if (pitClosedFor(state, car, rules, lap)) {
      holdStop(state, car, lap);
      return;
    }
    const decision = pitDecision(state, car, wetness, stream);
    if (!decision) return;
    const laneLoss = pitLaneLoss(state, sc);
    const stop = pitStopTime(car, decision, { rules, stream, crew: crewStream(state), kgPerLap: fuelOfState(state).kgPerLap });
    const { stationary } = stop;
    // Double stack (GS-09, PIT-C2 handover): the second car of a team queues only while its team-mate is still in the
    // box when it gets there (engine/sim/pitLane.js boxQueue, the step mode's rule): their gap at the line, closed
    // behind a safety car to the train's spacing (scTrainSpacingSec).
    // The gap is the one previewPit reads (pitLane.js teamQueueOf): race time at the start of the lap, behind a SC
    // closed to the train's spacing for the cars between them.
    const mate = boxByTeam[car.teamId];
    let queue = 0;
    if (mate) {
      const green = car.time - mate.car.time;
      const between = sc && !sc.virtual ? running.filter((other) => other !== car && other !== mate.car && other.time > mate.car.time && other.time < car.time).length : 0;
      const spacing = sc && !sc.virtual ? scTrainSpacingSec((state.track?.km || 0) * 1000, baseLap, between + 1) : null;
      queue = boxQueue({ freeAt: mate.stationary, arrival: spacing === null ? green : Math.min(green, spacing) });
    }
    boxByTeam[car.teamId] = { car, stationary: queue + stationary };
    // A time penalty (+5/+10 s, from 2014) is served before the crew touches the car.
    const served = car.pendingTime || 0;
    car.lapTime += laneLoss + stationary + queue + served;
    car.pit = { lane: laneLoss, stationary: stationary + queue + served };
    applyPitStop(state, car, decision, stop, { lap, queue, rules });
  });

  // ---- elapsed time
  running.forEach((car) => {
    car.time += car.lapTime;
    car.lastLap = car.lapTime;
    car.lastLapRaced = lap;
    // SIM-7: a lap deleted for track limits sets no best lap (nor the fastest lap).
    if (!sc && !car.pendingMistake && !car.pit && !car.lapDeleted && (car.bestLap === null || car.lapTime < car.bestLap)) car.bestLap = car.lapTime;
  });

  // ---- the car in front, and the cars a lap ahead
  resolveTraffic(state, running, beforeIndex, stream, wetness);
  blueFlags(state, running, baseLap);

  rainRedFlagCheck(state, wetness, lap);
  // Count this line before announcing new decisions at it. Crossings under
  // a suspension or neutralisation never use up a driver's allowance.
  if (!sc && !state.safetyCar && !state.pendingRed) {
    running.forEach(car => { if (!car.pit) penaltyCrossing(state, car, lap); });
  }
  // ---- red flag: a heavy crash this lap, or rain no car can race in (RF-SIM-10)
  if (state.pendingRed) {
    redFlag(state, running.filter((car) => car.status === "running"), state.pendingRed, wetness, lapStart);
    state.pendingRed = null;
  } else if (sc) {
    // ---- safety car bookkeeping
    sc.laps -= 1;
    if (sc.laps <= 0) {
      // SIM-C4 (GS-12): the wet-start SC comes in - standing or rolling start told first (FIA 2024 arts. 51-52).
      if (sc.wetStart) releaseWetStart(state, lap);
      state.safetyCar = null;
      state.restartLap = lap;
      pushEvent(state, { type: "sc-in", virtual: sc.virtual });
    }
  }

  // ---- stewards: decisions on open investigations
  decideInvestigations(state, rules);

  // ---- fastest lap
  running.forEach((car) => {
    if (car.status !== "running" || car.bestLap === null) return;
    if (!state.fastestLap || car.bestLap < state.fastestLap.time) {
      const changed = state.fastestLap && state.fastestLap.carId !== car.id;
      state.fastestLap = { carId: car.id, time: car.bestLap, lap };
      if (changed && lap > 3) pushEvent(state, { type: "fastest", carId: car.id, time: car.bestLap });
    }
  });

  // ---- engineer on the radio
  state.cars.filter((car) => car.isUser && car.status === "running").forEach((car) => radioFor(state, car, wetness));

  // ---- positions and the gap to the car ahead, which next lap's dirty air reads
  const after = runningOrder(state);
  const leader = after.find((car) => car.status === "running");
  let ahead = null;
  after.forEach((car, index) => {
    car.position = index + 1;
    car.gapBehind = null;
    if (car.status === "running" && leader) {
      car.gap = car.time - leader.time;
      car.lapsDown = Math.max(0, Math.floor(car.gap / (leader.lastLap || baseLap)));
      car.gapAhead = ahead && car.time - ahead.time < baseLap * 0.5 ? car.time - ahead.time : null;
      if (ahead) ahead.gapBehind = car.time - ahead.time;
      ahead = car;
    }
  });
  if (leader && leaderBefore && leader.id !== leaderBefore.id && lap > 1) pushEvent(state, { type: "lead", carId: leader.id });

  // ---- what the live view needs to draw the lap: when each car crossed the line
  state.cars.forEach((car) => {
    if (lapStart[car.id] === undefined) return;
    if (car.status === "running") {
      // RF-CMD-01 / RF-SIM-13: the pace mode and fuel mix the lap was driven on (the pit wall's call).
      car.history.push({ lap, start: lapStart[car.id], end: car.time, pit: car.pit || null, compound: car.compound, mode: car.mode, mix: car.fuelMode, ...(car.lapDeleted ? { deleted: true } : {}) });
    } else if (car.retiredLap === lap) {
      const share = car.retireShare ?? 0.5;
      car.history.push({ lap, start: lapStart[car.id], end: lapStart[car.id] + (car.lapTime || baseLap) * share, retired: true, share });
    }
    car.pit = null;
  });

  if (lap >= state.laps || !leader) finishRace(state);

  return state.events.slice(firstEvent);
};

// ----------------------------------------------------------- race control

/**
 * Yellow flags at a corner this lap (RF-SIM-10): passes there are rarer. The step
 * simulator reads `state.yellow` after each incident and turns it into a timed local
 * yellow on that corner (slow down, no passing).
 */
export const waveYellow = (state, corner, carId, lap = state.lap) => {
  if (!state.yellow) state.yellow = { lap, corners: [] };
  if (state.yellow.corners.includes(corner)) return;
  state.yellow.corners.push(corner);
  pushEvent(state, { type: "yellow", carId, corner }, lap);
};

/**
 * RF-SIM-10: the stewards open an investigation; the decision comes a lap or
 * three later, and only a penalty the era has can be given (era-defaults
 * `penaltyTypes`). `otherId` is the other car in a collision. `lap` is the race's lap
 * the stewards count from (the step simulator passes the leader's).
 */
export const investigate = (state, car, offence, otherId = null, lap = state.lap, cause = null) => {
  if (!state.investigations) state.investigations = [];
  lap = Math.min(lap, state.laps ?? lap);
  const caseId = (state.tiaSerial || 0) + 1;
  state.tiaSerial = caseId;
  const decideLap = Math.min(state.laps ?? Infinity, lap + reviewDelay(offence, cause));
  const dossier = { tia: true, caseId, carId: car.id, otherId, offence, incidentLap: lap,
    corner: cause?.corner ?? null, cause: cause ? { ...cause } : null };
  state.investigations.push({ ...dossier, lap, decideLap });
  pushEvent(state, { type: "investigation", ...dossier }, lap);
};

/** RF-SIM-10: one case per confirmed impact, never one per damage recipient. */
export const collisionInvestigation = (state, car, otherId, lap = state.lap, cause = null) => {
  if (otherId == null || car.id === otherId || !cause?.contact) return;
  investigate(state, car, "collision", otherId, lap, cause);
};

/** RF-SIM-10: the stewards decide every investigation due by race lap `lap`, with the era's penalties only. */
export const decideInvestigations = (state, rules, lap = state.lap, final = false) => {
  if (!state.investigations?.length) return;
  const due = state.investigations.filter(item => final || item.decideLap <= lap);
  state.investigations = state.investigations.filter(item => !final && item.decideLap > lap);
  due.forEach((item) => {
    const spec = BALANCE.penalties.offences[item.offence];
    const ruling = reviewCase(item, rules, spec);
    const carId = ruling.defender ? item.otherId : item.carId;
    const otherId = ruling.defender ? item.carId : item.otherId;
    const car = state.cars.find(entry => entry.id === carId);
    const carry = car?.status === "retired" && car.retireReason !== "disqualified" && canCarryPenalty(rules.year) &&
      Number.isFinite(simBalance.penalties.retiredToGrid.places[ruling.type]);
    const eligible = car && (car.status === "running" || car.status === "finished" || carry);
    const report = { tia: true, caseId: item.caseId, incidentLap: item.lap, otherId,
      corner: item.corner, cause: item.cause, finding: ruling.reason, mitigated: ruling.mitigated,
      scores: ruling.scores, atFlag: final };
    if (!ruling.type || !eligible) {
      if (ruling.type && !eligible) report.finding = "retired";
      pushEvent(state, { type: "no-action", carId, offence: item.offence, ...report }, lap);
      return;
    }
    givePenalty(state, car, item.offence, ruling.type, lap, report);
  });
};

/** Book a penalty on a car (RF-SIM-10): pit-lane penalties wait for the box, time penalties for the next stop or the flag. */
const givePenalty = (state, car, offence, type, lap = state.lap, report = {}) => {
  const seconds = BALANCE.penalties.seconds;
  const penalty = { type, offence, lap, served: false };
  if (type === "time5" || type === "time10") {
    penalty.kind = "time";
    penalty.seconds = seconds[type];
    car.pendingTime = (car.pendingTime || 0) + penalty.seconds;
  } else if (type === "postRaceTime") {
    penalty.kind = "post";
    penalty.seconds = BALANCE.penalties.offences[offence]?.postRaceSeconds ?? 0;
  } else {
    penalty.kind = "pit";
    penalty.seconds = type === "stopGo" ? seconds.stopGo : 0;
    penalty.caseId = report.caseId;
    if (report.atFlag || state.laps - lap < stateRules(state).raceControl.pitConversionLaps) {
      penalty.convertSeconds = BALANCE.penalties.unserved[type];
    } else {
      penalty.remaining = BALANCE.penalties.serveWithinLaps;
    }
  }
  if (!car.penalties) car.penalties = [];
  car.penalties.push(penalty);
  pushEvent(state, { type: "penalty", carId: car.id, offence, penalty: type, seconds: penalty.seconds,
    ...(penalty.convertSeconds ? { convertSeconds: penalty.convertSeconds } : {}), ...report }, lap);
  if (penalty.kind === "pit" && car.status === "running") penaltyRadio(state, car, penalty, lap);
};

const outstanding = p => p.kind === "pit" && !p.served && !p.convertSeconds && !p.serving && !p.expired;
export const nextPitPenalty = car => car.penalties?.find(outstanding);

function penaltyRadio(state, car, p, lap, kind = "tia-pit") {
  if (!car.isUser || !state.radio) return;
  pushRadio(state, car, kind, { penalty: p.type, remaining: p.remaining, convertSeconds: p.convertSeconds,
    paused: Boolean(state.safetyCar || state._sim?.red), hold: Boolean(p.hold), caseId: p.caseId }, lap, 0);
}

/** RF-CMD-02. Hold only the selected case, never the next one after a delayed command. */
export const setPenaltyHold = (state, carId, caseId, hold) => {
  const car = state.cars.find(c => c.id === carId);
  if (!car?.isUser || car.status !== "running" || state.finished || typeof hold !== "boolean") return state;
  const p = nextPitPenalty(car);
  if (!p || p.caseId !== caseId || Boolean(p.hold) === hold) return state;
  p.hold = hold;
  penaltyRadio(state, car, p, state._sim?.leaderLap ?? state.lap);
  return state;
};

/** RF-SIM-10. Each driver may cross the control line twice on track. The
 * third eligible crossing triggers TIA's black flag, not a mechanical DNF. */
export const penaltyCrossing = (state, car, lap) => {
  if (!car.penalties?.length || car.status !== "running" || state.safetyCar || state._sim?.red) return false;
  for (const p of car.penalties) {
    if (!outstanding(p) || p.lastCrossing >= lap) continue;
    p.lastCrossing = lap;
    p.remaining = (p.remaining ?? BALANCE.penalties.serveWithinLaps) - 1;
    const notice = { tia: true, carId: car.id, penalty: p.type, sanctionId: p.caseId, remaining: p.remaining };
    if (p.remaining > 0) {
      pushEvent(state, { ...notice, type: "penalty-warning" }, lap);
      penaltyRadio(state, car, p, lap);
      continue;
    }
    p.expired = true;
    car.status = "retired";
    car.retireReason = "disqualified";
    car.retiredLap = lap;
    car.retireShare = 1;
    car.pitRequest = null;
    car.bestLap = null;
    if (state.fastestLap?.carId === car.id) {
      state.fastestLap = null;
      for (const candidate of state.cars) {
        if (!Number.isFinite(candidate.bestLap) || candidate.bestLap >= (state.fastestLap?.time ?? Infinity)) continue;
        const best = candidate.history?.find(h => Math.abs(h.end - h.start - candidate.bestLap) < 1e-6);
        state.fastestLap = { carId: candidate.id, time: candidate.bestLap, lap: best?.lap ?? candidate.lastLapRaced };
      }
    }
    pushEvent(state, { ...notice, type: "black-flag", finding: "expired" }, lap);
    penaltyRadio(state, car, p, lap, "tia-dsq");
    return true;
  }
  return false;
};

export const duePitPenalty = (state, car, sc = state.safetyCar) => {
  if (sc || state.safetyCar || state._sim?.red || car.status !== "running") return null;
  const penalty = nextPitPenalty(car);
  return penalty && !penalty.hold ? penalty : null;
};

/** Mark a pit-lane penalty served (`loss` = the seconds it cost) with its event. */
export const markPenaltyServed = (state, car, penalty, loss, lap = state.lap) => {
  if (penalty.served) return;
  delete penalty.serving;
  penalty.served = true;
  pushEvent(state, { type: "penalty-served", tia: true, sanctionId: penalty.caseId, carId: car.id, penalty: penalty.type, seconds: Math.round(loss * 10) / 10 }, lap);
  penaltyRadio(state, car, penalty, lap, "tia-served");
};

/** A sanction takes a separate transit, even if a tyre stop was planned. */
const servePitPenalty = (state, car, sc) => {
  const penalty = duePitPenalty(state, car, sc);
  if (!penalty) return;
  const lane = pitLaneLoss(state, null, { through: penalty.type !== "stopGo" });
  const loss = lane + penalty.seconds;
  car.pit = { lane, stationary: penalty.seconds, penalty: penalty.type };
  if (car.plan.stops.includes(state.lap)) delayStop(state, car.id);
  car.lapTime += loss;
  markPenaltyServed(state, car, penalty, loss);
};

/** Offences of the pit lane (RF-SIM-10): speeding (pit speed limit from 1994) and an unsafe release. */
const pitLaneOffences = (state, car, stacked, lap = state.lap) => {
  // The step simulator judges these with their cause, in the lane itself (engine/sim/pitLane.js).
  if (state._sim && state._sim.lane) return;
  const control = controlStream(state);
  const { pitSpeeding, unsafeRelease } = BALANCE.penalties.offences;
  const year = stateRules(state).year;
  if (year >= pitSpeeding.from && control.chance(pitSpeeding.chancePerStop)) investigate(state, car, "pitSpeeding", null, lap, { source: "simulation" });
  else if (year >= unsafeRelease.from && control.chance(stacked ? unsafeRelease.chanceStacked : unsafeRelease.chancePerStop)) investigate(state, car, "unsafeRelease", null, lap, { source: "simulation" });
};

/**
 * RF-SIM-10: the red flag. The race stops at the end of this lap and restarts by
 * the era's procedure (era-defaults `redFlag`):
 *
 *   aggregate   the old two-part race: the order and the gaps stand.
 *   standing    the field lines up in order and starts again from the grid.
 *   rolling     the field lines up and restarts behind the safety car.
 *
 * Where the era allows it, every car gets fresh tyres in the pit lane. DRS waits
 * two laps after the restart. RF-HIS-00: a heavy crash only ends that car's race;
 * no accident is ever fatal.
 */
export const redFlag = (state, running, reason, wetness = 0, lapStart = {}) => {
  const rules = stateRules(state);
  const red = rules.raceControl.redFlag;
  const cfg = BALANCE.raceControl.redFlag;
  const baseLap = state.race.baseLap;
  showRedFlag(state, reason);
  redFlagTyres(state, running, wetness);

  const ordered = [...running].sort((a, b) => a.time - b.time);
  if (!red.aggregate) {
    // Line the field up: each car a grid slot behind the one ahead, lapped cars stay lapped.
    for (let index = 1; index < ordered.length; index += 1) {
      const ahead = ordered[index - 1];
      const car = ordered[index];
      const gap = car.time - ahead.time;
      if (gap < baseLap * 0.6) car.time = Math.max(ahead.time + cfg.standingSpacing, (lapStart[car.id] ?? -Infinity) + baseLap * cfg.minLapShare);
    }
  }
  redFlagRestart(state);
};

/** RF-SIM-10: the red flag is shown (the race is stopped; any safety car is withdrawn). */
export const showRedFlag = (state, reason, lap = state.lap) => {
  state.redFlags = (state.redFlags || 0) + 1;
  state.safetyCar = null;
  pushEvent(state, { type: "red", reason }, lap);
};

/**
 * RF-SIM-10: in the pit lane under the red flag - fresh tyres where the era allows it
 * (era-defaults `redFlag.tyreChanges`, and only in eras that change tyres at all), and
 * every tyre cools to the era's out-lap temperature.
 */
export const redFlagTyres = (state, running, wetness = 0, lap = state.lap) => {
  const rules = stateRules(state);
  const red = rules.raceControl.redFlag;
  if (red.tyreChanges && rules.tyres.changesInRace) {
    const wanted = tyreForWetness(wetness);
    running.forEach((car) => {
      const requested = car.pitRequest?.compound;
      const compound = requested || (car.isUser ? car.compound : wanted || (isWetTyre(car.compound) ? dryCompoundFor(state.laps - lap, rules) : car.compound));
      car.compound = compound;
      if (!car.compoundsUsed.includes(compound)) car.compoundsUsed.push(compound);
      car.tyreAge = 0;
      car.tyreWear = 0;
      car.pitRequest = null;
    });
  }
  // SIM-6: in the red-flag pit lane every set goes back on the blankets (or cools to the air without them).
  running.forEach((car) => {
    fitFreshSet(state, car, rules);
  });
};

/** RF-SIM-10: the era's restart procedure after a red flag ("aggregate", "standing", "rolling"; rolling falls back to standing without a safety car). */
export const restartProcedureOf = (rules) => {
  const procedure = rules.raceControl.redFlag.restart;
  return procedure === "rolling" && !rules.raceControl.safetyCar ? "standing" : procedure;
};

/**
 * RF-SIM-10: the restart after a red flag - behind the safety car for a rolling restart
 * (its laps from the race-control stream), otherwise from the grid, with DRS waiting
 * after it. Returns the procedure.
 */
export const redFlagRestart = (state, lap = state.lap) => {
  const rules = stateRules(state);
  const red = rules.raceControl.redFlag;
  const cfg = BALANCE.raceControl.redFlag;
  const procedure = restartProcedureOf(rules);
  if (procedure === "rolling") {
    const [from, to] = cfg.rollingScLaps;
    state.safetyCar = { laps: controlStream(state).int(from, to), virtual: false };
    pushEvent(state, { type: "restart", procedure, aggregate: Boolean(red.aggregate) }, lap);
    pushEvent(state, { type: "sc" }, lap);
  } else {
    state.restartLap = lap;
    pushEvent(state, { type: "restart", procedure, aggregate: Boolean(red.aggregate) }, lap);
  }
  return procedure;
};

/** RF-SIM-09: the quick mode's chance that a pass ends in a touch (race-reliability.json contact.passContact × the era's calibration). */
/**
 * RF-SIM-07 / RF-CMD-01: the defender's style and the attacker's risk order, as the step mode's
 * duel reads them (race-sim.json defence, risk), so both modes pass alike (SRS 4.2).
 */
export const duelStyleTerm = (attacker, defender) =>
  (simBalance.risk.levels[attacker.overtakeRisk] || simBalance.risk.levels[simBalance.risk.default]).chance +
  (simBalance.defence.styles[defender.defence] || simBalance.defence.styles[simBalance.defence.default]).chance;

/** RF-SIM-09: the same for the touch: risk, style and the drivers' squeeze (drivers/skills.js contactFactorOf). */
export const duelContactFactor = (attacker, defender) =>
  (simBalance.risk.levels[attacker.overtakeRisk] || simBalance.risk.levels[simBalance.risk.default]).incident *
  (simBalance.defence.styles[defender.defence] || simBalance.defence.styles[simBalance.defence.default]).incident *
  contactFactorOf(attacker, defender);

/** RF-STF-02: the entrant's race skills with the practice confidence on control (driver-attributes.json effects.confidence). */
const confidentSkills = (skills, confidence = 0.6) =>
  skills ? { ...skills, control: (skills.control ?? DRIVER_BALANCE.derivation.scale.centre) + ((confidence ?? 0.6) - 0.6) * DRIVER_BALANCE.effects.confidence.controlPerShare } : undefined;

export const passContactChance = (state, wetness) => REL.contact.passContact * calibrationFor(stateRules(state).year ?? state.year).collision * raceRiskOf(state).contact * (1 + wetness * REL.contact.wetGain);

/**
 * RF-SIM-09 / RF-DEV-08: a touch that did not end the car's race on the spot
 * (incidents.js contactOutcome): a broken suspension retires it at the line, a puncture
 * makes it limp to the pits (it must stop: pitDecision), a broken front wing costs time
 * every lap until it is changed; debris may bring yellows, the VSC or the safety car
 * (debrisResponse). Returns the seconds lost now; the caller adds them where its clock is.
 * `lap` is the car's lap, `raceLap` the race's (the step sim passes both).
 */
export const applyContact = (state, car, outcome, { otherId = null, corner = null, stream, lap = state.lap, raceLap = lap, turnOne = false } = {}) => {
  pushEvent(state, { type: "contact", carId: car.id, otherId, corner, outcome: outcome.kind, ...(turnOne ? { turnOne: true } : {}) }, lap);
  // INC-4: a touch rattles the driver (drivers/form.js tilt).
  addTilt(car);
  let lost = outcome.loss || 0;
  if (outcome.kind === "suspension") {
    car.retireAtLine = lap;
    car.retireCorner = corner;
  } else if (outcome.kind === "puncture") {
    car.puncture = true;
    lost += outcome.limp * (state.race.baseLap || 90);
  } else if (outcome.kind === "wing") {
    car.damage += outcome.wing;
    // SIM-7 danos-visibles (RF-CMD-03): the engineer offers a new nose at the next stop (pitStop.js stage `wing`).
    if (car.isUser) pushRadio(state, car, "wing-damage", { loss: round1(car.damage), change: car.damage >= REL.contact.repairAbove }, lap, DAMAGE.radioCooldownLaps);
  }
  if (leavesDebris(outcome) && stream.chance(REL.contact.debris.chance)) {
    debrisResponse(state, corner, car.id, { lap, raceLap, stream });
    // SIM-7: the debris stays on the track as an object others can puncture on (damage stream).
    dropDebris(state, corner, car.id, raceLap);
  }
  return lost;
};

/**
 * RF-SIM-10: debris on the track after a touch - the safety car (from 1993) or the VSC
 * (from 2015) by the era's rules and race-reliability.json contact.debris, otherwise
 * yellows at the corner. Nothing new while a safety car is already out.
 */
export const debrisResponse = (state, corner, carId, { lap = state.lap, raceLap = lap, stream } = {}) => {
  if (state.safetyCar) return;
  const rules = stateRules(state);
  const debris = REL.contact.debris;
  // SIM-5 duracion-neutralizacion: how long it lasts is the marshals' cleanup (safetyCar.js, seed::neutral stream).
  if (raceLap < state.laps - 1 && rules.raceControl.safetyCar && stream.chance(debris.sc)) {
    const sc = deployNeutralisation(state, { virtual: false, corner, rules, lap: raceLap, debris: true });
    pushEvent(state, { type: "sc", debris: true, incident: sc.incident, cleanupSec: sc.cleanupSec }, raceLap);
    return;
  }
  if (raceLap < state.laps - 1 && rules.raceControl.vsc && stream.chance(debris.vsc)) {
    const sc = deployNeutralisation(state, { virtual: true, corner, rules, lap: raceLap, debris: true });
    pushEvent(state, { type: "vsc", debris: true, incident: sc.incident, cleanupSec: sc.cleanupSec }, raceLap);
    return;
  }
  waveYellow(state, corner, carId, lap);
};

/**
 * RF-SIM-09 (quick mode, lap 1): the start and the first corner decided in createRace
 * (state.turnOne, incidents.js turnOnePlan) - each car's launch against the median goes on
 * its first lap, and every car caught in a first-corner touch takes its outcome there.
 */
const applyTurnOne = (state, cars, stream) => {
  const plan = state.turnOne;
  if (!plan) return;
  cars.forEach((car) => {
    if (car.status !== "running") return;
    car.lapTime += plan.launch[car.id] || 0;
    const outcome = plan.outcomes[car.id];
    if (!outcome) return;
    const contact = plan.contacts.find((row) => row.ids.includes(car.id));
    const otherId = contact ? contact.ids.find((id) => id !== car.id) : null;
    if (outcome.kind === "retire") {
      pushEvent(state, { type: "contact", carId: car.id, otherId, corner: plan.corner, outcome: "retire", turnOne: true });
      retire(state, car, "collision", { corner: plan.corner, share: plan.share, cars: contact ? contact.ids.length : 1 });
    } else {
      car.lapTime += applyContact(state, car, outcome, { otherId, corner: plan.corner, stream, turnOne: true });
    }
  });
};

/** A corner for the yellows of a car that stopped by itself, in the quick mode. */
const postOf = (state, stream) => {
  const corners = (state.track && state.track.corners) || [];
  return corners.length ? corners[stream.int(0, corners.length - 1)].number : null;
};

/**
 * RF-SIM-10: race control answers an incident (raceControl.js incidentCallOf): the red flag, the safety car, the VSC or
 * yellows at the corner. With a neutralisation already out a worse incident is not lost: a VSC becomes a safety car, and
 * the marshals' new work keeps the field neutralised for longer. Returns the answer.
 */
export const answerIncident = (state, { car, reason, corner = null, share = null, place, severity = 0, cars = 1, lap = state.lap, raceLap = lap, waved = false }) => {
  const rules = stateRules(state);
  const call = incidentCallOf({ reason, place, severity, cars, rules, circuitFactor: circuitScFactor(state.race) }, callStream(state));
  const sc = state.safetyCar;
  if (sc && sc.red) return "red";
  const time = raceLap < state.laps - 1;
  if (call === "red" && time && !state.pendingRed && (state.redFlags || 0) < BALANCE.raceControl.redFlag.maxPerRace) {
    state.pendingRed = "crash";
    return "red";
  }
  // No second red flag (or none in time): the same crash still needs the marshals.
  const answer = call === "red" ? (rules.raceControl.safetyCar ? "sc" : "yellow") : call;
  if (sc) {
    if (answer === "yellow" || !time) return "yellow";
    if (sc.virtual && answer === "sc") {
      const next = deployNeutralisation(state, { virtual: false, reason, share, corner, rules, lap: raceLap });
      pushEvent(state, { type: "sc", upgraded: true, incident: next.incident, cleanupSec: next.cleanupSec }, raceLap);
      return "sc";
    }
    extendNeutralisation(state, { virtual: Boolean(sc.virtual), reason, rules });
    return sc.virtual ? "vsc" : "sc";
  }
  if (answer !== "yellow" && time) {
    const virtual = answer === "vsc";
    const next = deployNeutralisation(state, { virtual, reason, share, corner, rules, lap: raceLap });
    pushEvent(state, { type: answer, incident: next.incident, cleanupSec: next.cleanupSec }, raceLap);
    return answer;
  }
  // The step simulator's marshals already waved them when the car went off (`waved`).
  if (corner !== null && !waved) waveYellow(state, corner, car.id, lap);
  return "yellow";
};

/**
 * A car's race is over (RF-SIM-09), and race control answers (RF-SIM-10, answerIncident). The step simulator passes
 * where it happened (`corner`, `share` of the lap), the car's `lap`, the race's `raceLap` and its own `stream`, and
 * `defer`: it answers once the car has come to rest. The quick mode draws them. `cars` = how many went out together.
 */
export const retire = (state, car, reason, { lap = state.lap, raceLap = lap, stream = state._stream, corner: at, share, defer = false, cars = 1 } = {}) => {
  car.status = "retired";
  car.retiredLap = lap;
  car.retireReason = reason;
  // Where on the lap it ended: first-lap contact happens early, a failure anywhere.
  car.retireShare = share !== undefined ? share : reason === "collision" && lap === 1 ? stream.range(0.02, 0.18) : stream.range(0.08, 0.95);
  const corner = reason === "mechanical" || reason === "fuel" ? null : at !== undefined ? at : spotOn(state, stream, "mistake");
  // INC-3 (INCIDENTS §3.1): a mechanical retirement says what broke (car.failure: component, sudden or progressive, smoke).
  const failed = reason === "mechanical" && car.failure ? { failure: car.failure.component, mode: car.failure.mode, smoke: car.failure.smoke } : {};
  pushEvent(state, { type: "dnf", carId: car.id, reason, corner, ...(reason === "mechanical" && car.failedComponent ? { component: car.failedComponent } : {}), ...failed }, lap);
  if (car.isUser && failed.failure) pushRadio(state, car, "failure", { component: failed.failure, smoke: failed.smoke }, lap);
  // The step simulator waits until the car has come to rest (stepRace.js answerRest); in the pit lane nobody is called.
  if (defer) return;
  const calls = callStream(state);
  answerIncident(state, { car, reason, corner: corner ?? postOf(state, calls), share: car.retireShare, place: placeOf(reason, calls), severity: calls.next(), cars, lap, raceLap });
};

/**
 * Does this car stop at the end of the lap, and for what?
 *
 * The plan comes first; then the weather, which overrides any plan; then the
 * opportunistic stop under the safety car that every strategist dreams of. A
 * player's call (`pitRequest`) beats all of it. The step simulator asks at pit entry,
 * with the car's own `lap` and its running `order` (by distance covered).
 */
/**
 * WP11 (RF-SIM-13): an unplanned dry stop (tyres off the cliff, a problem looked at) takes the
 * place of the next planned stop when that one was due within race-eras.json
 * strategy.realStops.consumeWithinLaps: it is the same stop made early, not one more (Monaco 2012
 * had cars stopping on laps 18 and 20). A later planned stop stays.
 */
const unplannedStop = (car, lap, compound) => {
  const next = car.plan.stops.find((stop) => stop >= lap);
  if (next === undefined || next - lap > BALANCE.strategy.realStops.consumeWithinLaps) return { compound, planned: false };
  car.plan = { ...car.plan, stops: car.plan.stops.filter((stop) => stop !== next) };
  return { compound, planned: true };
};

/** RNF-07: the rival pit walls under a neutralisation (race-strategy.json scStop). */
const SC_STOP = strategyBalance.scStop;

/**
 * SIM-C5 / GS-09 (RF-SIM-13, RF-SIM-12; race-strategy.json scStop): the AI strategist weighing a stop
 * under the SC (or VSC) that brings forward the next planned one when it is at most `windowLaps` away.
 * What it saves is read from the one estimate of a stop (engine/sim/pitLane.js previewPit: lossGreen
 * against lossSc / lossVsc, F1M24-CHINA §1.5), against `earlyLapCostSec` for each lap brought forward;
 * the set fitted must reach the next stop or the flag. One draw per neutralisation and car (the
 * strategist's quality), on the race's stream. Returns the stop, or null. Both modes (SRS 4.2).
 */
/**
 * RF-SIM-13 (petición del usuario del 08/12/2026: re-planificar en carrera, p. ej. parada prevista en la vuelta 12 y SC
 * en la 8: ¿compensa parar ya con la degradación propia?): the cheapest way to run the rest of the race from car `car`
 * as it is now, with the strategist's own costs (stintCoster: the tyre's pace, wear, cliff and life cap) and
 * `wearFactor` the car's (stintWearOf). Two answers: `stay` - the set on the car runs on (from its wear, car.tyreWear)
 * and the later stops cost the green loss; `now` - a fresh set fitted now (the stop itself not counted: the caller adds
 * the loss it pays now, lossSc/lossVsc) and the later stops at the green loss. Each `{ cost, stops (absolute laps, after
 * this one), compounds (one per stint to the flag) }`; the two-compound rule still owed is kept. Pure; null on a wet tyre,
 * in a refuelling era or where tyres are not changed.
 */
export const replanFrom = (state, car, { lap = state.lap, rules = stateRules(state), paceWear = 1 } = {}) => {
  const remaining = state.laps - lap;
  if (remaining < 2 || rules.refuelling || !rules.tyres.changesInRace || isWetTyre(car.compound)) return null;
  const wf = stintWearOf(state, car) * paceWear;
  const green = pitLaneLoss(state) + stationaryTime({ era: rules, crew: car.crew }) + trafficAllowance(state.race.profile);
  const options = rules.tyres.compounds;
  const minLen = BALANCE.strategy.minStintLaps;
  const maxLeft = Math.max(0, Math.min(3, rules.strategy.maxStops - (car.stint ?? 0)));
  const used = new Set([...(car.compoundsUsed || []), car.compound]);
  const owed = rules.tyres.mandatoryDryCompounds >= 2 && used.size < 2;
  // The pace of a set run `len` laps from wear `age0` (life units), as stintCoster charges it.
  const tyre = (compound, len, age0) => {
    const spec = tyreSpec(compound, rules);
    let cost = spec.offset * len + spec.wear * (age0 * len + (wf * len * (len - 1)) / 2);
    for (let k = 0; k < len; k += 1) {
      cost += wornTimeOf((age0 + k * wf) / spec.life);
    }
    const over = age0 + (len - 1) * wf - spec.life * BALANCE.strategy.maxLifeShare;
    if (over > 0) cost += over * BALANCE.strategy.overLifePenalty;
    return cost;
  };
  // Many compound sequences share the same fresh stint.
  const costs = Object.fromEntries(options.map((compound) => [compound,
    Array.from({ length: remaining + 1 }, (_, n) => tyre(compound, n, 0))]));
  const best = (first, firstAge, firstMin) => {
    let out = null;
    for (let stops = 0; stops <= maxLeft; stops += 1) {
      // Every sequence of compounds for the stints after the first.
      let tails = [[]];
      for (let k = 0; k < stops; k += 1) tails = tails.flatMap((tail) => options.map((c) => [...tail, c]));
      for (const tail of tails) {
        const seq = [first, ...tail];
        if (owed && new Set([...used, ...seq]).size < 2) continue;
        // Stint lengths by dynamic programming (the first from its own minimum).
        const n = seq.length;
        const bestAt = Array.from({ length: n }, () => new Float64Array(remaining + 1).fill(Infinity));
        const from = Array.from({ length: n }, () => new Int32Array(remaining + 1));
        for (let L = firstMin; L <= remaining; L += 1) {
          bestAt[0][L] = tyre(seq[0], L, firstAge);
          from[0][L] = L;
        }
        for (let k = 1; k < n; k += 1) {
          for (let L = firstMin + k * minLen; L <= remaining; L += 1) {
            for (let l = minLen; l <= L - firstMin - (k - 1) * minLen; l += 1) {
              const c = bestAt[k - 1][L - l] + costs[seq[k]][l];
              if (c < bestAt[k][L]) {
                bestAt[k][L] = c;
                from[k][L] = l;
              }
            }
          }
        }
        const total = bestAt[n - 1][remaining] + stops * green;
        if (!Number.isFinite(total) || (out && total >= out.cost)) continue;
        const lengths = [];
        let L = remaining;
        for (let k = n - 1; k >= 0; k -= 1) {
          lengths.unshift(from[k][L]);
          L -= from[k][L];
        }
        const at = [];
        let lapAt = lap;
        for (let k = 0; k < n - 1; k += 1) {
          lapAt += lengths[k];
          at.push(lapAt);
        }
        out = { cost: total, stops: at, compounds: seq };
      }
    }
    return out;
  };
  const stay = best(car.compound, car.tyreWear ?? 0, 1);
  let now = null;
  options.forEach((c) => {
    const option = best(c, 0, minLen);
    if (option && (!now || option.cost < now.cost)) now = option;
  });
  return stay && now ? { stay, now, green } : null;
};

/** A lap of fuel, less the rounding of the ledger: a car with less cannot run another. */
const ONE_LAP = 1 - 1e-6;

/** RF-SIM-09/13: seconds a lap at `used` life risks - the chance the set lets go, times the limp home and the stop it forces. */
export const wornCostOf = (state, used, mode) =>
  blowoutChanceOf(used, mode) * (((WORN.limpLoss[0] + WORN.limpLoss[1]) / 2) * (state.race.baseLap || 90) + pitLaneLoss(state));

/** RF-SIM-04: laps of fuel the era's tank holds (race-strategy.json refuel.tank); Infinity where cars do not refuel. */
export const tankLapsOf = (state, rules = stateRules(state)) => {
  if (!rules.refuelling) return Infinity;
  const year = rules.year ?? state.year;
  const tank = strategyBalance.refuel.tank.find((row) => year >= row.from && year <= row.to);
  return tank ? Math.max(1, Math.floor((tank.litres * raceEnergy.fuel.densityKgL) / fuelOfState(state).kgPerLap)) : Infinity;
};

/** The most a stop may load (laps): the tank, or the longest stint the car's own plan still has when that is more. */
export const maxRefuelLaps = (state, car) => {
  const marks = [state.lap, ...car.plan.stops.filter((stop) => stop > state.lap), state.laps];
  return Math.max(tankLapsOf(state), ...marks.slice(1).map((mark, i) => mark - marks[i]));
};

/**
 * RF-SIM-04/12/13: the rest of the race laid again where cars refuel - how many stops are left, on which laps, on
 * which sets and with how much fuel each. The costs are the grid strategist's (planCost): the tyre, the fuel carried,
 * and each stop's lane, service (the longer of the wheels and the fuel for the stint after it) and traffic, with
 * `stopScale` on lane and service. What is on board counts: `stay` cannot run past it, and `now` only pumps the
 * difference. No stint after a stop is longer than the tank.
 *
 * Returns `{ stay, now, stays, nows }`: the cheapest of each, and the cheapest by number of later stops. Each plan is
 * `{ cost, stops, compounds, fuel }` as in replanFrom; a `now` holds its own service but not the lane it pays, which the
 * caller knows (green, SC or VSC), and `fuel` is what it leaves the box with. Where tyres are not changed (2005)
 * `fitted` stays on in every plan and costs the same in all; so does a rain tyre, laid for its fuel alone, with the dry
 * set each later stint would take. `strict` charges a lap
 * past a set's life as the desk does (overLifePenalty); otherwise what it is worth: the chance it blows (wornCostOf). Pure.
 */
export const refuelPlansFrom = (state, car, { lap = state.lap, rules = stateRules(state), paceWear = 1, stopScale = 1, fitted = car.compound, strict = car.isUser } = {}) => {
  const remaining = state.laps - lap;
  if (remaining < 1 || !rules.refuelling) return null;
  const rain = isWetTyre(fitted);
  const changes = rules.tyres.changesInRace && !rain;
  const spec = fuelOfState(state);
  const options = changes ? rules.tyres.compounds : [fitted];
  const minLen = Math.min(remaining, BALANCE.strategy.minStintLaps);
  const wf = stintWearOf(state, car) * paceWear;
  const onBoard = Math.max(0, car.fuel);
  const reach = Math.min(remaining, Math.floor(onBoard + 1e-6));
  const tank = Math.max(minLen, tankLapsOf(state, rules));
  // The era's count, or the stops the tank forces when an early one leaves too much race for them.
  const most = Math.min(3, Math.max(rules.strategy.maxStops - (car.stint ?? 0), Math.ceil(remaining / tank)));
  const used = new Set([...(car.compoundsUsed || []), car.compound]);
  const owed = changes && rules.tyres.mandatoryDryCompounds >= 2 && ![...used].some(isWetTyre) && used.size < 2;
  const lane = pitLaneLoss(state);
  const service = Array.from({ length: remaining + 1 }, (_, laps) => stopScale * stationaryTime({ era: rules, crew: car.crew, refuel: laps, fuelOnly: !rules.tyres.changesInRace, kgPerLap: spec.kgPerLap }));
  const stopCost = (laps) => stopScale * lane + service[laps] + trafficAllowance(state.race.profile);
  // Running totals: tyre[c][n], n laps on a set from wear `age`.
  const tyreCosts = (compound, age) => {
    const out = new Float64Array(remaining + 1);
    if (!changes) return out;
    const tyre = tyreSpec(compound, rules);
    let sum = 0;
    for (let n = 1; n <= remaining; n += 1) {
      const wear = age + (n - 1) * wf;
      sum += tyre.offset + tyre.wear * wear + wornTimeOf(wear / tyre.life) + (strict ? 0 : wornCostOf(state, wear / tyre.life));
      const over = wear - tyre.life * BALANCE.strategy.maxLifeShare;
      out[n] = sum + (strict && over > 0 ? over * BALANCE.strategy.overLifePenalty : 0);
    }
    return out;
  };
  const fresh = Object.fromEntries(options.map((compound) => [compound, tyreCosts(compound, 0)]));
  const carried = (load, laps) => spec.secPerLap * (laps * load - (laps * (laps - 1)) / 2);
  // tail[k][debt][L]: the last L laps in exactly k stints, each after a green stop; `debt` = a second compound is still owed.
  const tail = [[0, 1].map((debt) => ({ cost: Float64Array.from({ length: remaining + 1 }, (_, L) => (L || debt ? Infinity : 0)), pick: [] }))];
  for (let k = 1; k <= most; k += 1) {
    tail[k] = (owed ? [0, 1] : [0]).map((debt) => {
      const cost = new Float64Array(remaining + 1).fill(Infinity);
      const pick = [];
      for (let L = k * minLen; L <= remaining; L += 1) {
        for (let laps = minLen; laps <= Math.min(L, tank); laps += 1) {
          for (const compound of options) {
            const next = debt && used.has(compound) ? 1 : 0;
            const total = stopCost(laps) + fresh[compound][laps] + carried(laps, laps) + tail[k - 1][next].cost[L - laps];
            if (total < cost[L]) {
              cost[L] = total;
              pick[L] = { laps, compound, next };
            }
          }
        }
      }
      return { cost, pick };
    });
  }
  const layout = (first, compound, cost, count, debt, fuel) => {
    const stops = [];
    const compounds = [compound];
    let at = lap + first;
    let left = remaining - first;
    let owing = debt;
    for (let k = count; k > 0; k -= 1) {
      const step = tail[k][owing].pick[left];
      stops.push(at);
      compounds.push(step.compound);
      at += step.laps;
      left -= step.laps;
      owing = step.next;
    }
    if (rain) stops.forEach((stop, i) => (compounds[i + 1] = dryCompoundFor((stops[i + 1] ?? state.laps) - stop, rules, stintWearOf(state, car))));
    return { cost, stops, compounds, fuel };
  };
  const worn = isWetTyre(car.compound) && !rain ? null : tyreCosts(car.compound, car.tyreWear ?? 0);
  const stays = [];
  const nows = [];
  for (let count = 0; count <= most; count += 1) {
    let stay = null;
    let now = null;
    for (let laps = 1; worn && laps <= reach; laps += 1) {
      const cost = worn[laps] + carried(onBoard, laps) + tail[count][owed ? 1 : 0].cost[remaining - laps];
      if (cost < (stay?.cost ?? Infinity)) stay = { cost, laps };
    }
    for (let laps = minLen; laps <= Math.min(remaining, Math.max(tank, reach)); laps += 1) {
      for (const compound of options) {
        const debt = owed && used.has(compound) ? 1 : 0;
        const cost = service[Math.ceil(fuelToAdd(onBoard, laps))] + fresh[compound][laps] + carried(Math.max(onBoard, laps), laps) + tail[count][debt].cost[remaining - laps];
        if (cost < (now?.cost ?? Infinity)) now = { cost, laps, compound, debt };
      }
    }
    if (stay) stays.push(layout(stay.laps, car.compound, stay.cost, count, owed ? 1 : 0, onBoard));
    if (now) nows.push(layout(now.laps, now.compound, now.cost, count, now.debt, now.laps));
  }
  const cheapest = (plans) => plans.reduce((best, plan) => (!best || plan.cost < best.cost ? plan : best), null);
  return { stay: cheapest(stays), now: cheapest(nows), stays, nows };
};

/**
 * RF-SIM-12/13: a stop nobody planned (a puncture, a nose, worn tyres, a dry tank, a drying track). Without refuelling it
 * is unplannedStop. Where cars refuel a rival uses it: the rest of the race is laid again from this box
 * (refuelPlansFrom), so it may save a later stop. The player's own plan is never rewritten.
 */
const forcedStop = (state, car, lap, compound, rules) => {
  const plan = rules.refuelling && !car.isUser ? refuelPlansFrom(state, car, { lap, rules, stopScale: state.stopScale ?? 1, fitted: compound })?.now : null;
  if (plan) {
    adoptPlan(car, lap, plan);
    return { compound: plan.compounds[0], planned: true, fuel: plan.fuel };
  }
  return { ...unplannedStop(car, lap, compound), fuel: rules.refuelling ? fuelToNextStop(car, lap, state.laps) : 0 };
};

/** SIM-5: the pit lane is closed (2007-08) on the lap of a planned stop - it waits for the next one instead of being missed. */
export const holdStop = (state, car, lap) => {
  if (!car.plan.stops.includes(lap) || lap + 1 >= state.laps) return;
  car.plan = { ...car.plan, stops: [...new Set(car.plan.stops.map((stop) => (stop === lap ? lap + 1 : stop)))] };
};

/**
 * A cheap stop under the SC/VSC (SIM-C5 / GS-09), decided by re-planning the rest of the race (replanFrom, 08/12/2026):
 * stop now if running the race from a fresh set, paying this stop at the neutralised loss (previewPit lossSc/lossVsc),
 * beats running on by more than scStop.minGainSec - whatever lap the plan had the stop on. Before, only a planned stop
 * within windowLaps was brought forward, at earlyLapCostSec a lap, and the rest of the race was not looked at.
 */
export const scStopCall = (state, car, stream, { lap = state.lap, remaining = state.laps - lap, rules = stateRules(state) } = {}) => {
  const sc = state.safetyCar;
  if (!sc || (sc.virtual && !SC_STOP.virtual)) return null;
  // The same neutralisation while it was seen on the previous lap too (or this one, a second call).
  const memo = car.scSpell && car.scSpell.seen >= lap - 1 && car.scSpell.virtual === Boolean(sc.virtual) ? car.scSpell : { decided: false, virtual: Boolean(sc.virtual) };
  memo.seen = lap;
  car.scSpell = memo;
  if (memo.decided) return null;
  // A set fitted a few laps ago is not given up (race-strategy.json minTyreAge).
  const stintAge = rules.tyres.changesInRace ? car.tyreAge ?? Infinity : lap - Math.max(0, car.lastPitLap ?? 0);
  if (stintAge < SC_STOP.minTyreAge / lengthWearOf(state.race, state.laps) || remaining < 2) return null;
  const call = scStopGain(state, car, { lap, rules });
  if (!call || !(call.gain > SC_STOP.minGainSec)) return null;
  memo.decided = true;
  const chance = clamp(SC_STOP.takeChance + (((car.strategist ?? 50) - 50) / 100) * SC_STOP.strategistSlope, SC_STOP.minChance, SC_STOP.maxChance);
  if (!stream.chance(chance)) return null;
  adoptPlan(car, lap, call.plan);
  return { compound: call.plan.compounds[0], planned: true, fuel: call.plan.fuel ?? 0 };
};

/** The new plan from a stop at the end of `lap`: the stops already made, then the re-planned ones; the sets from the next stint on. */
const adoptPlan = (car, lap, plan) => {
  const done = car.plan.stops.filter((stop) => stop < lap);
  const kept = car.plan.compounds.slice(0, (car.stint ?? 0) + 1);
  car.plan = { ...car.plan, stops: [...done, ...plan.stops], compounds: [...kept, ...plan.compounds] };
};

/** What stopping now under the neutralisation gains over running on (s), and the plan it gives (replanFrom). Pure. */
export const scStopGain = (state, car, { lap = state.lap, rules = stateRules(state) } = {}) => {
  const sc = state.safetyCar;
  if (!sc) return null;
  const refuel = rules.refuelling;
  // Rivals weigh a refuelling stop as they did on the grid (stopScale, from the real stops); the player's desk, in real seconds.
  const scale = refuel && !car.isUser ? state.stopScale ?? 1 : 1;
  const plans = refuel ? refuelPlansFrom(state, car, { lap, rules, stopScale: scale }) : replanFrom(state, car, { lap, rules });
  if (!plans?.stay || !plans.now) return null;
  // One stop more than the plan has left needs the same doubt as in green (race-strategy.json refuel.countMarginSec).
  const left = car.plan.stops.filter((stop) => stop >= lap).length;
  const doubt = (plan) => (refuel && !car.isUser && plan.stops.length + 1 > left ? strategyBalance.refuel.countMarginSec : 0);
  const now = refuel ? plans.nows.reduce((best, plan) => (plan.cost + doubt(plan) < best.cost + doubt(best) ? plan : best)) : plans.now;
  const preview = previewPit(state, car.id, { lap, sc: true, ...(refuel ? { refuelLaps: now.fuel } : {}) });
  const loss = preview ? (sc.virtual ? preview.lossVsc : preview.lossSc) : null;
  // previewPit's losses already hold the stationary time (its stopMedian); the fallback adds it.
  // A refuelling plan's own cost already holds this stop's service (its load decides it): only the lane and the queue are left.
  const service = refuel ? 0 : stationaryTime({ era: rules, crew: car.crew });
  const paid = scale * (Number.isFinite(loss) ? loss - (refuel ? preview.stopMedian : 0) : pitLaneLoss(state, sc) + service);
  // The train bunches up under SC. A cheap lane can still cost several
  // places that cannot be recovered on a circuit with few passing zones.
  const places = Math.max(0, (preview?.exitPos ?? car.position) - car.position);
  const traffic = trafficAllowance(state.race.profile) * (1 + places / strategyBalance.window.trafficLaps);
  return { gain: plans.stay.cost - (now.cost + doubt(now) + paid + traffic), plan: now, stay: plans.stay, paid, traffic };
};

/** RF-HQ-02: a rival reads its own weather service, the player's cars read the player's. */
export const expectedWater = (state, car) => (car.isUser ? state.weather?.outlook : state.weather?.rivalOutlook ?? state.weather?.outlook);

/** RF-SIM-11/13. Compare both sets until the crossover reverses or the local
 * forecast ends. Charge the trip back to slicks for a short shower. If both
 * strategies must pit, only the cost of delaying the change matters. */
export const weatherStopGain = (state, car, target, { wetness, lap, rules = stateRules(state) }) => {
  const horizon = Math.min(state.laps - lap, strategyBalance.window.lookAhead);
  const pit = pitLaneLoss(state, state.safetyCar) + stationaryTime({ era: rules, crew: car.crew });
  const loss = (compound, age, water) => tyreTime({ compound, age, wetness: water, era: rules, baseLap: state.race.baseLap });
  const rate = stintWearOf(state, car) * modeEffect(car.mode).wear;
  let saved = 0;
  for (let k = 1; k <= horizon; k++) {
    const water = k === 1 ? wetness : expectedWater(state, car)?.[lap + k] ?? wetness;
    if (k > 1 && tyreForWetness(water) === (isWetTyre(car.compound) ? car.compound : null)) {
      return saved - pit - (car.plan.stops.some((n) => n >= lap && n < lap + k) ? 0 : pit);
    }
    saved += loss(car.compound, car.tyreWear + rate * k, water) - loss(target, rate * k, water);
  }
  return saved - (lap + horizon === state.laps ? pit : PIT_CALLS.outLapLossSec);
};

/**
 * RF-SIM-09 / RF-SIM-12: does a new nose pay for itself at a stop the car makes anyway? What the wing would cost to the
 * flag against the extra time in the box (race-pit.json wing.change beside the wheels and the fuel). Pure.
 */
export const wingRepairPays = (state, car, { fuel = 0 } = {}, { lap = state.lap, rules = stateRules(state) } = {}) => {
  if (!(car.damage > 0)) return false;
  const box = { rules, crew: car.crew, refuelLaps: fuelToAdd(car.fuel, fuel), kgPerLap: state.fuelSpec?.kgPerLap ?? null, errors: false };
  const extra = expectedStationary({ ...box, tyres: true, wing: true }) - expectedStationary({ ...box, tyres: rules.tyres.changesInRace });
  return car.damage * (state.laps - lap) > extra;
};

/**
 * The pit wall's call at pit entry (stopCallOf), with a damaged nose changed at any stop where it pays - planned, for
 * the weather or strategic, rivals and the player's own. A stop the player called says itself whether to change it.
 */
export const pitDecision = (state, car, wetness, stream, { lap = state.lap, order } = {}) => {
  const decision = stopCallOf(state, car, wetness, stream, { lap, order });
  if (decision && !car.puncture && pitLaneShut(state, stateRules(state), lap)) decision.laneClosed = true;
  if (!decision || decision.repair !== undefined || !wingRepairPays(state, car, decision, { lap })) return decision;
  return { ...decision, repair: true };
};

const stopCallOf = (state, car, wetness, stream, { lap, order }) => {
  const remaining = state.laps - lap;
  if (remaining <= 0) return null;
  // SIM-C4 (GS-12, FIA 2024 art. 30.5 o): behind the wet-start safety car the rain tyres are compulsory until it
  // returns to the pits - nobody stops to change them (era-defaults.json wetStart.wetTyresMandatory).
  const rules = stateRules(state);
  const refuel = rules.refuelling;
  if (state.safetyCar && state.safetyCar.wetStart && state.wetStart && state.wetStart.mandatory) {
    if (!refuel) {
      if (car.plan.weatherPlan) holdStop(state, car, lap);
      return null;
    }
    // A fuel stop planned for these laps waits for the green; a dry tank is filled on the same tyres.
    if (car.fuel < ONE_LAP) return { compound: car.compound, planned: true, fuel: fuelToNextStop(car, lap, state.laps) };
    holdStop(state, car, lap);
    return null;
  }
  const tyreChanges = rules.tyres.changesInRace;

  if (car.pitRequest) {
    const compound = car.pitRequest.compound || nextPlannedCompound(car, rules);
    const stintsLeft = Math.max(1, car.plan.stops.filter((stop) => stop > lap).length + 1);
    const fuel = refuel ? (Number.isFinite(car.pitRequest.fuel) ? Math.min(remaining + 1, maxRefuelLaps(state, car), car.pitRequest.fuel) : Math.ceil(remaining / stintsLeft)) : 0;
    const planned = car.plan.stops.some((stop) => stop >= lap);
    // RF-CMD-02 (`replace`): the player's stop takes the place of the next planned one, not one more on top of it.
    const next = car.pitRequest.replace ? car.plan.stops.find((stop) => stop >= lap) : undefined;
    if (next !== undefined && next !== lap) {
      const compounds = car.plan.compounds.map((value, position) => (position === car.stint + 1 ? compound : value));
      car.plan = { ...car.plan, stops: car.plan.stops.map((stop) => (stop === next ? lap : stop)).sort((a, b) => a - b), compounds };
    }
    return { compound, planned, fuel, repair: car.pitRequest.frontWing !== false };
  }

  // RF-SIM-09: a puncture is not a strategy question either - the car comes in on this lap.
  if (car.puncture) {
    return { ...forcedStop(state, car, lap, isWetTyre(car.compound) ? car.compound : nextPlannedCompound(car, rules), rules), repair: true };
  }

  // Out of fuel is not a strategy question.
  // The player's car only stops by itself where its plan says so: past that it is the player's call, and it can run dry.
  // On rain tyres a planned stop is a fuel stop, even with a lap saved behind the safety car still in the tank.
  const planned = car.plan.stops.includes(lap);
  if (refuel && (car.fuel < ONE_LAP ? !car.isUser || planned : planned && isWetTyre(car.compound)) && !(car.plan.weatherPlan && planned)) {
    // A rival leaves on what the track asks for now, not on the set the dry plan had for this stop.
    const asked = car.isUser ? (isWetTyre(car.compound) ? car.compound : null) : tyreForWetness(wetness);
    if (!asked && isWetTyre(car.compound)) return forcedStop(state, car, lap, dryCompoundFor(remaining, rules, stintWearOf(state, car)), rules);
    const compound = asked || nextPlannedCompound(car, rules);
    // Caught short off its plan, it lays the rest of the race again; on a planned stop strategyCall already has.
    if (!planned) return forcedStop(state, car, lap, compound, rules);
    // 2005: with no set to change, a problem is looked at while the fuel goes in, not on a stop of its own.
    const look = !tyreChanges && !car.isUser && car.issue > ISSUE_STOP ? { repair: true } : {};
    return { compound, planned: true, fuel: fuelToNextStop(car, lap, state.laps), ...look };
  }

  // Players make their own wet-weather calls; the engineer only advises.
  // Cars at the back have little to lose and gamble early; the leaders wait.
  const gamble = clamp((car.position - 8) / 12, -0.4, 0.6);
  const wanted = tyreForWetness(wetness + (car.isUser ? 0 : gamble * 0.06));
  if (!car.isUser) {
    const brokenWing = car.damage >= REL.contact.repairAbove && remaining > REL.contact.repairLapsLeft;
    const sameKind = isWetTyre(car.compound) ? car.compound : nextPlannedCompound(car, rules);
    const wingStop = (compound) => ({ ...forcedStop(state, car, lap, compound, rules), repair: true });
    const reactsNow = stream.chance(clamp(0.45 + car.strategist / 160 + gamble * 0.2, 0.3, 0.98));
    if (wanted !== (isWetTyre(car.compound) ? car.compound : null)) {
      const target = wanted || dryCompoundFor(remaining, rules, stintWearOf(state, car));
      if (reactsNow && weatherStopGain(state, car, target, { wetness, lap, rules }) > 0) {
        if (refuel) return forcedStop(state, car, lap, target, rules);
        return { compound: target, planned: car.plan.stops.includes(lap), fuel: 0 };
      }
      if (brokenWing) return wingStop(weatherStopGain(state, car, target, { wetness, lap, rules }) > 0 ? target : sameKind);
      // Do not spend a speculative stop on another slick during a shower.
      if (wanted) return null;
    }
    // RF-SIM-09: a broken front wing costing more than contact.repairAbove s a lap is changed, on any tyre.
    if (brokenWing) return wingStop(sameKind);
    if (isWetTyre(car.compound)) {
      // RF-SIM-03: rain tyres wear out too - a fresh set of the ones the track asks for before they let go.
      if (tyreLifeUsed(car, rules) > WORN.changeAt && remaining > WORN.changeLapsLeft / lengthWearOf(state.race, state.laps)) return { ...forcedStop(state, car, lap, wanted || car.compound, rules), worn: true };
      // In the rain a cheap stop under the safety car is still a cheap tankful.
      return refuel && state.safetyCar ? scStopCall(state, car, stream, { lap, remaining, rules }) : null;
    }
    // A car with a problem comes in to have it looked at.
    if (tyreChanges && car.issue > ISSUE_STOP && remaining > 6 && stream.chance(0.35)) {
      return { ...forcedStop(state, car, lap, nextPlannedCompound(car, rules), rules), repair: true };
    }
  } else if (car.plan.weatherPlan && planned) {
    let compound = car.plan.compounds[car.stint + 1];
    // At a scheduled automatic stop, re-check the track and the next forecast.
    // A manual plan or a specific pit request always takes precedence.
    if (car.plan.autoWeather && compound) {
      const expected = isWetTyre(compound) ? compound : null;
      const upcoming = tyreForWetness(expectedWater(state, car)?.[lap + 1] ?? wetness);
      if (expected !== wanted && expected !== upcoming) {
        const length = (car.plan.stops.find((stop) => stop > lap) ?? state.laps) - lap;
        compound = wanted || dryCompoundFor(length, rules, stintWearOf(state, car));
        car.plan.compounds[car.stint + 1] = compound;
      }
    }
    if (compound) return { compound, planned: true, fuel: refuel ? fuelToNextStop(car, lap, state.laps) : 0 };
  } else if (isWetTyre(car.compound) || (wanted && !isWetTyre(car.compound))) {
    // A player on the wrong tyre stays out until they call it.
    if (!car.plan.stops.includes(lap)) return null;
  }

  if (!car.isUser && !wanted && !isWetTyre(car.compound)) {
    const call = strategyCall(state, car, stream, { lap, order, wetness });
    if (call) return call;
  }
  // Read after the strategist: an overcut call moves this lap's stop two laps on (WP11: it used to
  // stop now and again two laps later).
  const plannedStop = car.plan.stops.find((stop) => stop === lap);
  if (plannedStop && !isWetTyre(car.compound)) {
    const lastStint = !car.plan.stops.some((stop) => stop > lap);
    // The last set must reach the flag: a softer planned tyre gives way to one that lasts.
    const planned = nextPlannedCompound(car, rules);
    const compound = tyreChanges && !car.isUser && lastStint && tyreSpec(planned, rules).life < remaining * 0.85 * stintWearOf(state, car) ? dryCompoundFor(remaining, rules, stintWearOf(state, car)) : planned;
    return { compound, planned: true, fuel: refuel ? fuelToNextStop(car, lap, state.laps) : 0 };
  }

  // A cheap stop under the safety car, if one was coming within the window (SIM-C5 / GS-09).
  if (state.safetyCar && !car.isUser && !isWetTyre(car.compound) && (refuel || tyreChanges)) {
    const call = scStopCall(state, car, stream, { lap, remaining, rules });
    if (call) return call;
  }

  // Tyres off the cliff with a long way to go: an unplanned stop (only where tyres may be changed).
  if (tyreChanges && !car.isUser && !isWetTyre(car.compound) && tyreLifeUsed(car, rules) > WORN.changeAt && remaining > WORN.changeLapsLeft / lengthWearOf(state.race, state.laps)) {
    return forcedStop(state, car, lap, dryCompoundFor(remaining, rules, stintWearOf(state, car)), rules);
  }

  return null;
};

/**
 * The rival pit wall reading the race, as a strategist does lap by lap:
 *
 *   undercut      close behind a car and due to stop soon: stop first and use
 *                 the new tyres while the other is still on old ones
 *   cover         the car just behind has stopped: stop now so it cannot
 *                 undercut
 *   overcut       the car in front has stopped and these tyres still have life:
 *                 stay out in clean air a couple of laps longer
 *   fastest lap   a free stop at the end for soft tyres and the bonus point,
 *                 in the eras that give one for it (2019-2024)
 *
 * The better the strategist, the more often the call is seen and made.
 */
const PIT_CALLS = strategyBalance.pitCalls;

/** A set's pace (s over the race's base) at wear `age` in life units, as the strategist charges it (planCost). Pure. */
export const setPaceOf = (compound, age, rules) => {
  const spec = tyreSpec(compound, rules);
  return spec.offset + spec.wear * age + wornTimeOf(age / spec.life);
};

/**
 * RF-SIM-13 (08/12/2026): what stopping now gains on `rival` (the car ahead, still out for `laps` more laps): each lap
 * the fresh set runs against its worn one, less the out-lap (pitCalls.outLapLossSec). Positive is time gained.
 */
export const undercutGainOf = (state, car, rival, { rules = stateRules(state), laps = PIT_CALLS.undercutLookLaps } = {}) => {
  const fresh = nextPlannedCompound(car, rules);
  const wf = stintWearOf(state, car);
  const wfR = stintWearOf(state, rival);
  let gain = -PIT_CALLS.outLapLossSec;
  for (let k = 0; k < laps; k += 1) gain += setPaceOf(rival.compound, (rival.tyreWear ?? 0) + k * wfR, rules) - setPaceOf(fresh, k * wf, rules);
  return gain;
};

/**
 * RF-SIM-13 (08/12/2026): what staying out `laps` more gains on `rival`, which has just fitted a fresh set: its out-lap,
 * plus what our set does against its new one over those laps (negative where theirs is quicker).
 */
export const overcutGainOf = (state, car, rival, { rules = stateRules(state), laps = PIT_CALLS.overcutLaps } = {}) => {
  const wf = stintWearOf(state, car);
  const wfR = stintWearOf(state, rival);
  let gain = PIT_CALLS.outLapLossSec;
  for (let k = 0; k < laps; k += 1) gain += setPaceOf(rival.compound, (rival.tyreWear ?? 0) + k * wfR, rules) - setPaceOf(car.compound, (car.tyreWear ?? 0) + k * wf, rules);
  return gain;
};

/** Player and AI use the same deterministic projection from the end of the booked lap. */
export const strategyOutlook = (state, car, opts = {}) => {
  const rules = stateRules(state);
  const lap = opts.grid ? 0 : opts.lap ?? state.lap;
  const earliest = !opts.grid && pitClosedFor(state, car, rules, lap) ? Math.max(lap + 1, opts.earliest ?? 0) : opts.earliest;
  return simulateWindow(state, car, { ...opts, lap, earliest }, {
    rules, modes: MODE_KEYS, fitFreshSet, lapBudget, endLapWear, restoreKers, airOf, tyreForWetness, tyreLifeUsed, refreshPace,
    tyreTime, wetSetWorn, scWear: THERMAL.scWear, maxLifeShare: BALANCE.strategy.maxLifeShare,
    pitLaneLoss, stationaryTime, replanFrom, refuelPlansFrom, fuelToAdd, tankLapsOf, wornCost: (d) => wornCostOf(state, tyreLifeUsed(d, rules), d.mode), overcutGainOf, dryCompoundFor, minStint: BALANCE.strategy.minStintLaps,
    nextRubber: (value, water, laps) => nextRubber(value, depthOfWetness(water), fullLapsOf(state.race, laps)),
    modeEffect, riskCost: BALANCE.strategy.overLifePenalty, wornFrom: WORN.fromLeft,
    ranked: (paceWear) => rankPlans({ year: state.year, era: rules, laps: state.laps, profile: state.race.profile,
      baseLap: state.race.baseLap, firstCompound: opts.firstCompound, crew: car.crew, fuel: state.fuelSpec,
      laneLoss: pitLaneLoss(state), wearScale: (car.wearFactor / wearFactorFor(state.race.profile)) * paceWear, stopScale: state.stopScale, trackWear: state.planWear }),
  });
};

// Previous unscheduled stops may have consumed a stint without leaving a stop
// in the plan. Index compounds by stint, and stops by absolute race lap.
const replaceFuture = (car, lap, plan) => {
  car.plan = {
    stops: [...car.plan.stops.filter((n) => n < lap), ...plan.stops],
    compounds: [...car.plan.compounds.slice(0, car.stint), ...plan.compounds],
    ...(plan.compounds.some(isWetTyre) ? { weatherPlan: true } : {}),
  };
};

export const setStrategy = (state, id, plan) => {
  const i = state.cars.findIndex((c) => c.id === id);
  const car = state.cars[i];
  const sim = state._sim;
  if (!car?.isUser || car.status !== "running" || state.finished || car.pitRequest || sim?.inPit[i] || sim?.pitCall[i]) return state;
  const lap = sim ? sim.laps[i] + 1 : state.lap + 1;
  const rules = stateRules(state);
  const mandatory = state.sprint || state.weather.wetness.slice(0, lap + 1).some((n) => n >= 0.2) ? 0 : rules.tyres.mandatoryDryCompounds;
  if (!validSequence(plan, rules, lap, state.laps, car.compound, car.compoundsUsed, mandatory)) return state;
  const first = plan.stops[0] ?? state.laps;
  if (rules.refuelling && first > lap + car.fuel - (sim ? 0 : 1)) return state;
  if (first === lap && (pitClosedFor(state, car, rules, lap) || (state.safetyCar?.wetStart && state.wetStart?.mandatory))) return state;
  replaceFuture(car, lap, plan);
  // A late order is still consumed at pit entry after the approach was sampled.
  if (first === lap && sim?.pitCallOf[i]?.lap === lap) requestPit(state, id, plan.compounds[1]);
  return state;
};

export const strategyCall = (state, car, stream, { lap = state.lap, wetness } = {}) => {
  const remaining = state.laps - lap;
  const rules = stateRules(state);
  if (car.isUser || state.safetyCar || !(rules.tyres.changesInRace || rules.refuelling)) return null;
  const sees = (chance) => stream.chance(clamp(chance * (0.5 + car.strategist / 100), 0, 0.95));
  const nextStop = car.plan.stops.find((stop) => stop >= lap);
  const lane = pitLaneLoss(state) + stationaryTime({ era: rules, crew: car.crew });
  if (!rules.refuelling && (!nextStop || remaining <= 6)) {
    const point = rules.points.fastestLap;
    const window = BALANCE.strategy.fastestLapStopWindow;
    if (point.point > 0 && rules.strategy.maxStops > 0 && remaining <= window && remaining >= 1 && car.position <= 10 && !car.flapStop && car.gapBehind !== null && car.gapBehind > lane + 4 && sees(0.7)) {
      car.flapStop = true;
      return { compound: rules.tyres.compounds[0], planned: false, fuel: 0, call: "fastest" };
    }
  }
  const cfg = strategyBalance.window;
  const due = (nextStop ?? Infinity) - lap;
  const worn = rules.tyres.changesInRace && tyreLifeUsed(car, rules) >= BALANCE.strategy.maxLifeShare;
  if (lap - car.lastPitLap < BALANCE.strategy.minStintLaps || remaining < BALANCE.strategy.minStintLaps) return null;
  const forecast = expectedWater(state, car);
  if (nextStop && due <= cfg.lookAhead && !rules.refuelling && !worn && forecast) {
    // Bridge a short gap to sustained rain when a second stop would cost more.
    const rainLap = forecast.slice(lap + 2, lap + cfg.lookAhead + 2)
      .findIndex((water, i) => tyreForWetness(water) && tyreForWetness(forecast[lap + i + 3] ?? 0));
    if (rainLap >= 0) {
      if (due === 0 && !car.waitingForRain && lap + rainLap + 2 < state.laps &&
        (car.tyreWear + (rainLap + 2) * stintWearOf(state, car) * modeEffect(car.mode).wear) <= tyreSpec(car.compound, rules).life) {
        const to = lap + rainLap + 2;
        if (car.plan.stops.every((stop) => stop <= lap || stop > to)) {
          car.plan = { ...car.plan, stops: car.plan.stops.map((n) => n === lap ? to : n) };
          car.waitingForRain = true;
          pushEvent(state, { type: "call", carId: car.id, call: "weather", stop: to }, lap);
        }
      }
      return null;
    }
  }
  if (due > cfg.lookAhead && (!worn || lap % cfg.recheckLaps)) return null;
  if (car.replanAfter > lap && due > 0 && !worn) return null;
  const view = strategyOutlook(state, car, { ai: true, lap, wetness });
  const pick = view.best;
  const threshold = cfg.marginSec + cfg.skillMarginSec * (1 - (car.strategist ?? 50) / 100);
  if (!pick || pick.current || (view.valid && (rules.refuelling || pick.atRisk >= view.reference.atRisk) && pick.gain < threshold)) return null;
  const stop = pick.plan.stops[0];
  if (stop > nextStop && car.extendedStint === car.stint) return null;
  if (stop > nextStop) car.extendedStint = car.stint;
  car.replanAfter = lap + cfg.recheckLaps;
  replaceFuture(car, lap, pick.plan);
  if (stop !== lap) {
    pushEvent(state, { type: "call", carId: car.id, call: pick.reason, stop, delta: pick.delta }, lap);
    return null;
  }
  return { compound: pick.plan.compounds[1], planned: true, fuel: rules.refuelling ? fuelToNextStop(car, lap, state.laps) : 0, call: pick.reason };
};

/** The next set of the plan, or another compound while the two-compound rule is still owed. */
export const nextPlannedCompound = (car, eraOrRules) => {
  const rules = rulesFor(eraOrRules);
  const compounds = rules.tyres.compounds;
  const sequence = car.plan.compounds;
  const next = sequence[Math.min(sequence.length - 1, car.stint + 1)];
  // The two-compound rule: the next set must be a new compound until two have been used.
  if (next && (next !== car.compound || rules.tyres.mandatoryDryCompounds < 2 || car.compoundsUsed.length >= 2 || car.compoundsUsed.some(isWetTyre))) return next;
  return compounds.find((compound) => compound !== car.compound) || next || compounds[0];
};

/** The dry tyre that gets you to the flag from here: the softest one that lasts (its life in laps at `wearFactor`). */
/** WX-2: the wear a lap of a stint costs this car as the strategist reads it - its own and the asphalt's (state.planWear). */
export const stintWearOf = (state, car) => (car.wearFactor ?? 1) * (state.planWear ?? 1);

export const dryCompoundFor = (remaining, eraOrRules, wearFactor = 1) => {
  const rules = rulesFor(eraOrRules);
  const options = rules.tyres.compounds;
  const fits = options.filter((compound) => tyreSpec(compound, rules).life >= remaining * 0.9 * wearFactor);
  return fits[0] || options[options.length - 1];
};

/** Laps of fuel to the next planned stop, or to the flag. */
export const fuelToNextStop = (car, lap, laps) => {
  const next = car.plan.stops.find((stop) => stop > lap);
  return Math.max(1, (next || laps) - lap);
};

/**
 * The car in front.
 *
 * Elapsed time says who would be ahead on an empty track; this says who is
 * ahead on a real one. Cars are walked front to back; anyone who has caught the
 * car ahead must pass it, and a failed pass leaves them stuck a few tenths back.
 * The chance of a pass is the circuit, the speed difference, DRS where the era
 * has it (within a second at the detection point, RF-SIM-08), the energy system
 * (KERS/ERS deploy, the 2026 overtake mode), yellow flags, and racecraft.
 */
const resolveTraffic = (state, running, beforeIndex, stream, wetness) => {
  const sc = state.safetyCar;
  const rules = stateRules(state);
  const profile = state.race.profile;
  const baseLap = state.race.baseLap;
  const zones = state.track?.drs ?? 1;
  const drsLap = drsOpen(rules, { lap: state.lap, wetness, zones, restartLap: state.restartLap || 0, wetTrack: wetDrsClosed(state, state.lap) });
  const drsBonus = drsBonusFor(rules, zones);
  const yellow = Boolean(state.yellow && state.yellow.lap === state.lap);
  const ordered = [...running].filter((car) => car.status === "running").sort((a, b) => (beforeIndex[a.id] ?? 99) - (beforeIndex[b.id] ?? 99));

  if (sc && !sc.virtual) {
    // Behind the safety car the field bunches up and nobody passes.
    for (let index = 1; index < ordered.length; index += 1) {
      const ahead = ordered[index - 1];
      const car = ordered[index];
      const gap = car.time - ahead.time;
      if (gap < baseLap * 0.6) {
        // WP11 (RF-SIM-10): a car closes on the queue at racing speed at most - its lap can be no
        // quicker than its clean lap (car.expected) - so a long gap takes more than one lap to close.
        const lapStart = car.time - car.lapTime;
        const floor = lapStart + (car.expected ?? baseLap);
        car.time = Math.max(floor, ahead.time + clamp(gap * 0.35, 0.45, 1.1));
      }
    }
    return;
  }

  for (let index = 1; index < ordered.length; index += 1) {
    const ahead = ordered[index - 1];
    const car = ordered[index];
    const gapBefore = (car.time - car.lapTime) - (ahead.time - ahead.lapTime);
    // Lapped traffic waves the leaders through: no fight between different laps.
    if (gapBefore > baseLap * 0.5) continue;
    const minGap = 0.22;
    // SIM-7 tacticas (race-sim.json tactics.cleanAir): within the target gap the driver does not attack and
    // lifts to open it, at most maxDropSecPerLap a lap (next lap's dirty air reads the gap it leaves).
    // SIM-C4 (GS-11, tactics.cleanAir.spray): with water the target gap and the lift grow with the spray's level.
    const air = cleanAirOf(sprayLevelOf(depthOfWetness(wetness), rules.year ?? state.year));
    if (!sc && car.tactics && car.tactics.cleanAir && car.time < ahead.time + air.targetGapSec) {
      car.time = Math.max(ahead.time + minGap, Math.min(ahead.time + air.targetGapSec, car.time + air.maxDropSecPerLap));
      continue;
    }
    if (car.time > ahead.time + minGap) continue;

    const teamOrder = car.teamId === ahead.teamId ? state.teamOrders[car.teamId] : null;
    if (sc && sc.virtual) {
      car.time = Math.max(car.time, ahead.time + 0.4);
      continue;
    }
    if (teamOrder === "swap" && state.teamSwaps?.[car.teamId]) {
      // Preserve the order until the pair has been assessed together below.
      car.time = Math.max(car.time, ahead.time + minGap);
      continue;
    }
    if (teamOrder === "hold") {
      car.time = ahead.time + stream.range(0.5, 1.2);
      continue;
    }

    // A pass needs real speed, not a lucky lap: the difference in underlying pace
    // (tyres, fuel, battery, the car) decides it, with the circuit and DRS.
    const delta = (ahead.expected ?? ahead.lapTime) - (car.expected ?? car.lapTime);
    // DRS: open on the lap, and this car within the detection gap of the one ahead.
    const drs = drsLap && gapBefore < rules.drs.detectionGap;
    const attack = energyPush(rules, car).attack;
    const defend = energyPush(rules, ahead).defend;
    const passChance = passChanceOf({
      overtaking: profile.overtaking ?? 0.55, delta, drs: drs ? drsBonus : 0, skill: passSkillTerm(car, ahead), style: duelStyleTerm(car, ahead), wetness, attack, defend,
      aheadColdTyre: coldForPass(ahead.tyreLap ? ahead.tyreLap.meanC : gripC(tyreThermalOf(state, ahead, rules)), tyreWindowOf(ahead, rules)), yellow,
    });
    if (stream.chance(passChance)) {
      const corner = spotOn(state, stream, "pass");
      // Clean pass: positions swap. A small chance it ends in contact (RF-SIM-09, race-reliability.json contact).
      if (stream.chance(passContactChance(state, wetness) * duelContactFactor(car, ahead))) {
        const victim = stream.chance(0.5) ? ahead : car;
        const outcome = contactOutcome(stream);
        if (outcome.kind === "retire") retire(state, victim, "collision", { corner });
        else victim.time += applyContact(state, victim, outcome, { otherId: victim === car ? ahead.id : car.id, corner, stream });
        // The lap model knows that they touched, not whose line caused it.
        collisionInvestigation(state, car, ahead.id, state.lap, { contact: true, corner, source: "lap" });
      } else {
        ahead.time = Math.max(ahead.time, car.time + 0.15);
        pushEvent(state, {
          type: "pass", carId: car.id, otherId: ahead.id, corner, drs: drs && delta < 0.9,
          ...(car.overtakeActive ? { overtakeMode: true } : {}),
        });
      }
      ordered[index - 1] = car;
      ordered[index] = ahead;
    } else {
      car.time = ahead.time + stream.range(0.25, 0.65);
    }
  }

  // Team orders: swap the two cars of a team if they are running together.
  Object.entries(state.teamOrders).forEach(([teamId, order]) => {
    if (order !== "swap") return;
    if (state.teamSwaps?.[teamId]) {
      const event = quickTeamSwap(state, teamId, ordered, yellow);
      if (event) pushEvent(state, event);
      return;
    }
    const pair = ordered.filter((car) => car.teamId === teamId);
    if (pair.length < 2) return;
    const [front, back] = pair[0].time < pair[1].time ? pair : [pair[1], pair[0]];
    if (back.time - front.time < simBalance.teamOrders.swapGapSec) {
      front.time = back.time + simBalance.teamOrders.quickClearSec;
      pushEvent(state, { type: "swap", carId: back.id, otherId: front.id });
    }
    state.teamOrders[teamId] = "free";
  });
};

/**
 * Blue flags. A car about to be lapped is, on the road, just ahead of the car a
 * lap up on it; it has to move over, and both lose a little doing it.
 */
const blueFlags = (state, running, baseLap) => {
  if (state.safetyCar) return;
  const live = running.filter((car) => car.status === "running");
  live.forEach((slow) => {
    live.forEach((fast) => {
      if (fast === slow || fast.time >= slow.time) return;
      const behind = slow.time - fast.time;
      const laps = Math.round(behind / baseLap);
      if (laps < 1) return;
      const residual = behind - laps * baseLap;
      if (residual > -1.6 && residual < 0.3) {
        slow.time += simBalance.blueFlags.lappedDelay;
        fast.time += simBalance.blueFlags.lapperDelay;
      }
    });
  });
};

/** What the race engineer tells the player's drivers (RF-CMD-03), after lap `lap`. */
/** RF-CMD-03, RF-HQ-02: the next change of the weather once it is likely and near: rain coming, stopping or coming back. */
const weatherRadio = (state, car, lap) => {
  const R = WB.forecast.radio;
  if (!state.weather?.guidance || lap >= state.laps) return;
  const [next] = changesOf(state.weather.guidance, R.withinMin);
  if (!next || next.p < R.minChance) return;
  const minutesLeft = ((state.laps - lap) * state.race.baseLap) / 60;
  if (next.from >= minutesLeft) return;
  pushRadio(state, car, next.rain ? "rain-coming" : "rain-ending", {
    chance: Math.min(WB.forecast.max, Math.round(next.p * 100)), from: Math.max(1, Math.round(next.from)), to: Math.max(1, Math.round(next.to)), ...(next.rain ? { peak: next.peak } : {}),
  }, lap, R.cooldownLaps);
};

export const radioFor = (state, car, wetness, lap = state.lap) => {
  const rules = stateRules(state);
  const wanted = tyreForWetness(wetness);
  const remaining = state.laps - lap;
  if (wanted && !isWetTyre(car.compound)) pushRadio(state, car, "box-wet", { compound: wanted }, lap);
  else if (wanted === "wet" && car.compound === "inter" && wetness > 0.72) pushRadio(state, car, "box-wet", { compound: "wet" }, lap);
  else if (!wanted && isWetTyre(car.compound) && wetness < 0.16) pushRadio(state, car, "box-dry", {}, lap);
  else if (!isWetTyre(car.compound) && tyreLifeUsed(car, rules) > 1 && remaining > 5) pushRadio(state, car, "cliff", {}, lap);
  weatherRadio(state, car, lap);
  if (hotForRadio(gripC(tyreThermalOf(state, car, rules)), tyreWindowOf(car, rules))) pushRadio(state, car, "hot", {}, lap);
  if (!rules.refuelling && car.fuel < remaining * (MIXES[car.fuelMode]?.burn ?? 1) + 0.15 && remaining > 1) {
    pushRadio(state, car, "fuel", { short: Math.round((remaining - car.fuel) * 10) / 10 }, lap);
  }
  // RF-SIM-04: refuelling years - the tank does not reach the next stop of the plan (or the flag).
  if (rules.refuelling && car.fuel <= REFUEL_WARN_LAPS && lap + car.fuel < (car.plan.stops.find((stop) => stop > lap) ?? state.laps)) pushRadio(state, car, "fuel-dry", { laps: Math.max(0, Math.floor(car.fuel)) }, lap, 1);
  // A battery to run flat is a hybrid's (the KERS budget comes back every lap).
  if (rules.energy.ers && car.battery !== null && car.battery < 10 && (car.ersMode === "deploy" || car.ersMode === "overtake")) pushRadio(state, car, "battery", {}, lap);
  if (car.issue) pushRadio(state, car, "issue", { loss: car.issue }, lap);
  // RF-SIM-13 (08/12/2026): under the SC or the VSC the engineer re-plans the race from here (scStopGain) and says what
  // a stop now is worth and on which set - the player's own call (the stops are the player's).
  if (state.safetyCar && !isWetTyre(car.compound) && remaining > 2) {
    const call = scStopGain(state, car, { lap, rules });
    if (call && call.gain > SC_STOP.minGainSec) pushRadio(state, car, "sc-box", { gain: Math.round(call.gain * 10) / 10, compound: call.plan.compounds[0], virtual: Boolean(state.safetyCar.virtual) }, lap);
    else if (call) pushRadio(state, car, "sc-stay", { gain: Math.round(-call.gain * 10) / 10, virtual: Boolean(state.safetyCar.virtual) }, lap);
  }
  const zones = state.track?.drs ?? 0;
  if (drsOpen(rules, { lap: lap + 1, wetness, zones, restartLap: state.restartLap || 0, gapAhead: car.gapAhead, wetTrack: wetDrsClosed(state, lap + 1) })) pushRadio(state, car, "drs", {}, lap);
  // SIM-C4 (GS-11, race-sim.json radio.spray): the spray of the car ahead costs time - the engineer says so and, if
  // the driver is not on it, offers the clean-air order (RF-CMD-01).
  const sprayLoss = state.safetyCar || lap < 1 || car.gapAhead === null || car.gapAhead === undefined ? 0 : sprayLossOf(depthOfWetness(wetness), car.gapAhead, rules.year ?? state.year);
  if (sprayLoss >= simBalance.radio.spray.minLossSecPerLap) {
    pushRadio(state, car, "spray", { loss: round1(sprayLoss), cleanAir: !(car.tactics && car.tactics.cleanAir) }, lap, simBalance.radio.spray.cooldownLaps);
  }
  if (rules.energy.overtakeMode && car.battery !== null && car.gapAhead !== null && car.gapAhead < rules.energy.balance.overtakeGap && car.ersMode !== "overtake") {
    pushRadio(state, car, "overtake", {}, lap);
  }
  const nextStop = car.plan.stops.find((stop) => stop > lap);
  if (nextStop && nextStop - lap === 1 && !isWetTyre(car.compound) && !nextPitPenalty(car)) pushRadio(state, car, "box-plan", { compound: nextPlannedCompound(car, rules) }, lap);
};

/**
 * The flag (both modes): the two-compound rule, penalties still owed become time,
 * the final order and gaps.
 */
export const finishRace = (state) => {
  const rules = stateRules(state);
  decideInvestigations(state, rules, state.lap, true);
  state.finished = true;
  state.cars.forEach((car) => {
    if (car.status === "running") car.status = "finished";
  });
  // The two-compound rule (from 2007): a dry race finished on one compound is a penalty.
  // The two-compound rule is the Grand Prix's, not the sprint's.
  const mandatory = state.sprint ? 0 : rules.tyres.mandatoryDryCompounds;
  if (mandatory >= 2) {
    const wetRace = state.weather.wetness.some((value) => value >= 0.2);
    state.cars.forEach((car) => {
      if (car.status !== "finished" || wetRace) return;
      const dry = new Set(car.compoundsUsed.filter((compound) => !isWetTyre(compound)));
      if (dry.size < mandatory) {
        car.time += rules.strategy.twoCompoundPenalty;
        car.penalty = rules.strategy.twoCompoundPenalty;
      }
    });
  }
  // Penalties still owed at the flag become time (RF-SIM-10): an unserved
  // drive-through or stop-go, a +5/+10 s not served at a stop, a post-race penalty.
  const unserved = BALANCE.penalties.unserved;
  state.cars.forEach((car) => {
    if (car.status !== "finished" || !car.penalties?.length) return;
    let owed = 0;
    car.penalties.forEach((penalty) => {
      if (penalty.served) return;
      if (penalty.kind === "time" || penalty.kind === "post") owed += penalty.seconds;
      else if (penalty.kind === "pit") owed += unserved[penalty.type] ?? 0;
      if (penalty.serving) delete penalty.serving;
      penalty.served = true;
      penalty.atFlag = true;
    });
    car.pendingTime = 0;
    if (owed > 0) {
      car.time += owed;
      car.penalty = (car.penalty || 0) + owed;
      pushEvent(state, { type: "penalty-applied", carId: car.id, seconds: owed });
    }
  });
  const order = runningOrder(state);
  const leader = order[0];
  order.forEach((car, index) => {
    car.position = index + 1;
    if (car.status === "finished" && leader) {
      car.gap = car.time - leader.time;
      car.lapsDown = Math.max(0, Math.floor(car.gap / (state.race.baseLap * 1.02)));
    }
  });
  carryRetiredPenalties(state, rules);
  pushEvent(state, { type: "flag", carId: leader?.id });
};

/**
 * SIM-C4 (F1M24-CHINA §1.6: the reference game adds +5 s to a car already out; FIA 2024 art. 54.3; RF-SIM-10): a race
 * penalty a retired car could not serve (a +5/+10 s, a drive-through or a stop-go, given before or after it stopped)
 * becomes grid places at its next race, in the eras where the rules say so (race-sim.json penalties.retiredToGrid;
 * places pending). The engine only books it - a `penalty-carried` event and state.carriedGridPenalties
 * {carId: places} - for career.js to pass on as createRace's gridPenalties. No draw: the stewards' "may"
 * is read as always (pending).
 */
const canCarryPenalty = year => simBalance.penalties?.retiredToGrid?.eras
  .some(era => year >= era.from && year <= era.to && era.value === true);

export const carryRetiredPenalties = (state, rules = stateRules(state)) => {
  const spec = simBalance.penalties && simBalance.penalties.retiredToGrid;
  const year = rules.year ?? state.year;
  if (!canCarryPenalty(year)) return;
  state.cars.forEach((car) => {
    if (car.status !== "retired" || car.retireReason === "disqualified" || !car.penalties?.length) return;
    let places = 0;
    car.penalties.forEach((penalty) => {
      if (penalty.served || penalty.kind === "post" || !Number.isFinite(spec.places[penalty.type])) return;
      places += spec.places[penalty.type];
      penalty.served = true;
      penalty.carried = true;
    });
    if (places <= 0) return;
    if (!state.carriedGridPenalties) state.carriedGridPenalties = {};
    state.carriedGridPenalties[car.id] = (state.carriedGridPenalties[car.id] || 0) + places;
    pushEvent(state, { type: "penalty-carried", carId: car.id, places, tia: true });
  });
};

/** Run whatever is left of the race with no one at the pit wall. */
export const runToFinish = (state) => {
  let guard = 0;
  while (!state.finished && guard < 400) {
    stepLap(state);
    guard += 1;
  }
  return state;
};

/** A race state is held in React and in saves without its stream. */
export const classificationOf = (state) =>
  runningOrder(state).map((car, index) => ({
    id: car.id,
    driverId: car.driverId,
    teamId: car.teamId,
    position: index + 1,
    grid: car.grid,
    status: car.status === "finished" ? "finished" : car.retireReason || "retired",
    gap: car.status === "finished" ? car.gap ?? 0 : null,
    lapsDown: car.lapsDown || 0,
    stops: car.stops,
    bestLap: car.bestLap,
    retiredLap: car.retiredLap,
    // RF-SIM-14: the failure group of a mechanical retirement (engine, gearbox, hydraulics, ...).
    ...(car.retireReason === "mechanical" && car.failedComponent ? { component: car.failedComponent } : {}),
    penalty: car.penalty || 0,
    penalties: (car.penalties || []).map((penalty) => ({ type: penalty.type, offence: penalty.offence, lap: penalty.lap, seconds: penalty.seconds })),
    isUser: car.isUser,
  }));
