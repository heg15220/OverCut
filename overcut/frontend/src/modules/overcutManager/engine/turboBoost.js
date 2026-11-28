/**
 * Turbo boost, 1977-1988 (RF-CMD-01, RF-SIM-04, RF-SIM-09; SRS §6.2; data in
 * data/balance/race-powertrain.json `turboBoost`, RNF-07).
 *
 * A turbo car carries a boost level the pit wall sets like the fuel mixture: `race` is the reference
 * (the lap model's own pace), `low` saves fuel and the engine, `high` buys power where the rules leave
 * room for it, `qualifying` (sessions only, and only while the boost was free: until 1986) is the
 * one-lap engine. Each level is a share of the race power; the share moves
 *
 *   time   −baseLap × lapPerPowerShare × (share − 1)         (both modes: race.js lapBudget)
 *   fuel   × (1 + burnPerPowerShare × (share − 1))           (race.js endLapWear; fuel limits 1984-88)
 *   risk   × max(minRisk, 1 + riskPerPowerShare × (share − 1)) on mechanical failures (incidentChanceOf)
 *
 * The pop-off valve of 1987 (4.0 bar) and 1988 (2.5 bar) is in the era rows: no level above what the
 * valve lets through. Atmospheric engines (the 3.5 l cars of 1987-1988) have no boost (car.turbo).
 * Pure: no draw, no state of its own (RNF-05).
 */

import powertrainData from "../data/balance/race-powertrain.json";

const BOOST = powertrainData.turboBoost;

/** The boost row of `year`, or null outside 1977-1988 (SRS §6.2: no turbo boost to set). */
export const boostEraFor = (year, boost = BOOST) => (boost && Number.isFinite(year) ? boost.eras.find((row) => year >= row.from && year <= row.to) || null : null);

/**
 * The levels the pit wall may pick in `year` for `session` ("race" or "qualifying"), in power order.
 * Empty outside the turbo years. `qualifying` only in a qualifying session.
 */
export const boostLevelsFor = (year, { session = "race" } = {}, boost = BOOST) => {
  const row = boostEraFor(year, boost);
  if (!row) return [];
  return Object.keys(row.levels)
    .filter((level) => level !== "qualifying" || session === "qualifying")
    .sort((a, b) => row.levels[a] - row.levels[b]);
};

/**
 * The effect of a boost level on one lap: { share, time (s, negative is faster), burn (fuel factor),
 * risk (mechanical factor) }. A car without a turbo, an unknown level or a year without boost: neutral.
 */
export const boostEffectOf = ({ year, level = "race", turbo = true, baseLap = 90 } = {}, boost = BOOST) => {
  const row = turbo ? boostEraFor(year, boost) : null;
  const share = row && Number.isFinite(row.levels[level]) ? row.levels[level] : 1;
  if (share === 1) return { share: 1, time: 0, burn: 1, risk: 1 };
  const e = boost.effects;
  const d = share - 1;
  return {
    share,
    time: -baseLap * e.lapPerPowerShare * d,
    burn: 1 + e.burnPerPowerShare * d,
    risk: Math.max(e.minRisk, 1 + e.riskPerPowerShare * d),
  };
};

/** Does this engine formula (f1db, "1.5 V6 turbo") have a turbo? Hybrids count only from 2014, outside the boost years. */
export const isTurboFormula = (formula) => /turbo/i.test(String(formula || ""));

export const TURBO_BOOST = BOOST;
