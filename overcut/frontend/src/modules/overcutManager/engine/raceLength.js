/**
 * Race length (RF-CAR-01/02/06, RF-SIM-01/03/04/12/13; data/balance/race-length.json): five laps, a quarter, a half or
 * the full distance, chosen with the career and applied to every race of its calendars.
 *
 * A shortened race keeps both numbers: `laps`, what is run, and `fullLaps`, the real distance. Rates measured on the
 * real race (failures, rubber, the circuit's real stops) read `fullLaps`; what the pit wall decides reads `laps`. A race
 * at its real distance has no `fullLaps`, so nothing here touches it.
 */
import balance from "../data/balance/race-length.json";

export const RACE_LENGTHS = Object.keys(balance.options);
export const FULL_LENGTH = balance.default;

export const raceLengthOf = (career) => (RACE_LENGTHS.includes(career?.raceLength) ? career.raceLength : FULL_LENGTH);

/** The laps a race of `full` laps is run over at this length. */
export const lapsAt = (full, length) => {
  const option = balance.options[length] || balance.options[FULL_LENGTH];
  if (option.share === 1) return full;
  return Math.min(full, Math.max(balance.minLaps, option.laps ?? Math.round(full * option.share)));
};

/** The real distance in laps of a race, or `laps` (the race's own) when it is not shortened. */
export const fullLapsOf = (race, laps = race?.laps) => race?.fullLaps ?? laps;

/** The part of the real distance that is run, 0..1. */
export const distanceShareOf = (race, laps = race?.laps) => (race?.fullLaps > 0 ? Math.min(1, laps / race.fullLaps) : 1);

/** Lay a calendar out at this length. Always from the real laps, so it can be applied again to the same races. */
export const applyRaceLength = (world, length) => {
  if (!world?.races?.some((race) => race.fullLaps || lapsAt(race.laps, length) !== race.laps)) return world;
  world.races = world.races.map(({ fullLaps, ...race }) => {
    const real = fullLaps ?? race.laps;
    const laps = lapsAt(real, length);
    return laps === real ? { ...race, laps } : { ...race, laps, fullLaps: real };
  });
  return world;
};

/** The sprint of a shortened Grand Prix, from its real laps `full`. */
export const sprintLapsAt = (race, full) =>
  (race?.fullLaps ? Math.min(full, Math.max(balance.sprintMinLaps, Math.round(full * distanceShareOf(race)))) : full);

/** What a lap wears the tyres against a lap of the real race. */
export const lengthWearOf = (race, laps = race?.laps) => {
  const share = distanceShareOf(race, laps);
  return share < 1 ? Math.min(balance.tyreWear.max, share ** -balance.tyreWear.exponent) : 1;
};

/** The marshals' work against the real race's, so a safety car does not take up a short race. */
export const lengthCleanupOf = (race, laps = race?.laps) => {
  const share = distanceShareOf(race, laps);
  return share < 1 ? Math.max(balance.cleanup.min, share ** balance.cleanup.exponent) : 1;
};

/** A window written in laps of the real race, in laps of this one (at least `min`). */
export const windowLapsOf = (race, laps, window, min = 1) => {
  const share = distanceShareOf(race, laps);
  return share < 1 ? Math.max(min, Math.round(window * share)) : window;
};

/** The era of a shortened race: what rules.js needs to relax its compulsory stops. */
export const eraAtLength = (era, race) => (race?.fullLaps ? { ...era, distance: { laps: race.laps, fullLaps: race.fullLaps } } : era);

/**
 * The rules of a shortened race: no compulsory stop where there is no room for one, and no more stops than the shortest
 * stints allow. `rules.full` keeps the real race's, which the circuit's real stops are read with.
 */
export const rulesAtLength = (rules, distance, minStint) => {
  if (!distance) return rules;
  const { laps } = distance;
  const refuelStop = distanceShareOf(distance) >= balance.refuelStop.minShare && laps >= balance.twoCompounds.minLaps;
  return {
    ...rules,
    tyres: { ...rules.tyres, mandatoryDryCompounds: laps >= balance.twoCompounds.minLaps ? rules.tyres.mandatoryDryCompounds : 0 },
    strategy: {
      ...rules.strategy,
      minStops: refuelStop ? rules.strategy.minStops : 0,
      maxStops: Math.min(rules.strategy.maxStops, Math.max(0, Math.floor(laps / minStint) - 1)),
    },
    full: rules,
  };
};
