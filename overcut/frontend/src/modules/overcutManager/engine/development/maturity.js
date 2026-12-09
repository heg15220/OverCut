/**
 * INC-3 (INCIDENTS §4.5; RF-SIM-14, RF-DEV-02): part maturity. A new design or a fresh upgrade starts
 * immature - more after an aggressive development pace - and matures with the race laps it runs; its
 * immaturity raises the failure hazard of the groups that part carries (engine/incidents.js
 * maturityFactorOf, renormalised over the field). The player's designs and the rivals' cheap development
 * go through the same rule (rivals at the normal pace), so the field evolves alike.
 *
 * State: `design.immaturity` (0 = mature) on every design of `team.parts.designs`. Every number is in
 * data/balance/race-reliability.json `mechanical.maturity` (RNF-07); nothing here draws (RNF-05).
 */

import REL from "../../data/balance/race-reliability.json";
import DEV from "../../data/balance/development.json";
import { fitted } from "./parts";

const M = REL.mechanical.maturity;

const round3 = (value) => Math.round(value * 1000) / 1000;
const cap = (value) => round3(Math.min(M.maxImmaturity, Math.max(0, value)));

/** The weighted mean of a part's positive stat gains (`{ stat: points }`), in stat points. */
export const gainPointsOf = (part, gains) => {
  const stats = DEV.parts[part]?.stats || {};
  const total = Object.values(stats).reduce((sum, weight) => sum + weight, 0);
  if (!total) return 0;
  return Object.entries(stats).reduce((sum, [stat, weight]) => sum + weight * Math.max(0, gains[stat] || 0), 0) / total;
};

/** The immaturity an upgrade of `points` stat points at development `pace` adds (RF-DEV-02 paces). */
export const immaturityOfUpgrade = (points, pace = "normal") => Math.max(0, points) * M.perPoint * (M.pace[pace] ?? 1);

/** A design gets more immaturity (capped). */
export const addImmaturity = (design, amount) => {
  if (!design || !(amount > 0)) return;
  design.immaturity = cap((design.immaturity || 0) + amount);
};

/** The immaturity of a season's first designs (× resetFactor in a year of new rules). */
export const seasonStartImmaturity = (reset = false) => M.seasonStart * (reset ? M.resetFactor : 1);

/** The designs fitted on any of a team's cars. */
const fittedDesigns = (parts) => {
  const out = new Set();
  (parts?.loadout || []).forEach((_, car) => {
    (parts.list || []).forEach((part) => {
      const hit = fitted(parts, car, part);
      if (hit?.design) out.add(hit.design);
    });
  });
  return [...out];
};

/** After a race of `laps` laps: the fitted designs mature (half-life mechanical.maturity.halfLifeLaps). */
export const matureAfterRace = (team, laps) => {
  if (!team?.parts || !(laps > 0)) return;
  const keep = 0.5 ** (laps / M.halfLifeLaps);
  fittedDesigns(team.parts).forEach((design) => {
    if (design.immaturity > 0) design.immaturity = round3(design.immaturity * keep);
  });
};

/** A snapshot of the fitted designs' stats, to see what a rival's development step moved. */
export const statsSnapshot = (team) => Object.fromEntries(fittedDesigns(team.parts).map((design) => [design.id, { ...design.stats }]));

/** The rivals' development step: each fitted design that gained points gets the normal pace's immaturity. */
export const immaturityFromStep = (team, before) => {
  fittedDesigns(team.parts).forEach((design) => {
    const old = before[design.id];
    if (!old) return;
    const gains = Object.fromEntries(Object.keys(design.stats).map((stat) => [stat, design.stats[stat] - (old[stat] ?? design.stats[stat])]));
    addImmaturity(design, immaturityOfUpgrade(gainPointsOf(design.part, gains), "normal"));
  });
};

/**
 * What one seat brings to the race's hazards: the immaturity of each fitted part type and the cooling of its
 * sidepods (the `cooling` stat, after damage), or null when the team has no parts.
 */
export const seatReliabilityOf = (team, seat) => {
  const parts = team?.parts;
  if (!parts?.loadout || !parts.list) return null;
  const immaturity = {};
  let cooling = null;
  parts.list.forEach((part) => {
    const hit = fitted(parts, seat, part);
    if (!hit?.design) return;
    if (hit.design.immaturity > 0) immaturity[part] = hit.design.immaturity;
    if (Number.isFinite(hit.design.stats?.cooling)) cooling = hit.design.stats.cooling - (DEV.damage.penalty[hit.condition] || 0);
  });
  return { immaturity: Object.keys(immaturity).length ? immaturity : null, cooling };
};
