/**
 * The life of a design between the order and the part (RF-DEV-02, RF-DEV-04, RF-HQ-02): the engineers on it, how it is
 * tested, the phase it is in, what the tests say after every Grand Prix and what the player can still change.
 *
 * What a design will really give is drawn once, when it is ordered (`entry.truth`, a seeded substream: RNF-05), and stays
 * hidden: the reports estimate it with a band that narrows as the work advances, and may warn of a correlation problem -
 * rightly or not. Re-running the tests draws a new truth with less risk. Numbers in data/balance/development.json
 * `programme` (RNF-07). A design saved before this module has no truth and finishes as it always did.
 */

import { clamp } from "../../../overcutTrayectoria/engine/rng";
import DEV from "../../data/balance/development.json";

const P = DEV.programme;
const D = DEV.design;
const keys = (map) => Object.keys(map).filter((key) => !key.startsWith("$"));

export const SQUADS = keys(P.squads);
export const MIXES = keys(P.mixes);
export const PROGRAMME = P;

export const squadOf = (entry) => P.squads[entry?.squad] || P.squads.standard;
export const mixOf = (entry) => P.mixes[entry?.mix] || P.mixes.balanced;

/** Engineers' places: every parallel project of the factory is worth one standard squad. */
export const officeCapacity = (slots) => slots * P.squads.standard.cells;
export const officeUsed = (rd) => (rd.designs || []).reduce((sum, entry) => sum + squadOf(entry).cells, 0) + (rd.projects || []).length * P.squads.standard.cells;

/** Multiplier of the aero gain: the tunnel and the CFD of the team, by how much the design leans on each. */
export const aeroYield = ({ mix, tunnel, cfd, cfdAvailable }) => {
  if (!cfdAvailable) return tunnel;
  const { tunnelShare } = P.mixes[mix] || P.mixes.balanced;
  return tunnel * tunnelShare + cfd * (1 - tunnelShare);
};

/** The phases of a design, with the share of the work where each one starts. */
export const phasesOf = (part, { tunnel = true, cfd = true } = {}) => {
  const list = P.phases.filter((phase) => (!phase.only || phase.only === (DEV.parts[part].aero ? "aero" : "mechanical")) && (phase.id !== "cfd" || cfd) && (phase.id !== "tunnel" || tunnel));
  const total = list.reduce((sum, phase) => sum + phase.share, 0);
  let from = 0;
  return list.map((phase) => {
    const row = { id: phase.id, from, to: from + phase.share / total };
    from = row.to;
    return row;
  });
};

export const progressOf = (entry) => clamp(1 - entry.roundsLeft / Math.max(1, entry.rounds || entry.roundsLeft), 0, 1);
export const phaseOf = (entry, opts) => {
  const list = phasesOf(entry.part, opts);
  const share = progressOf(entry);
  return list.find((phase) => share < phase.to - 1e-6)?.id || list[list.length - 1].id;
};

/** What the design will give, decided now: { failed, factor }. */
export const drawTruth = ({ failure, spread = 1, stream }) => {
  const failed = stream.chance(failure);
  const luck = clamp(stream.normal(1, D.luckSd * spread), D.luckMin, D.luckMax);
  const factor = failed ? (stream.chance(0.5) ? D.failedBad : D.failedGood) : luck;
  return { failed, factor: Math.round(factor * 100) / 100 };
};

/** One report of the tests: the estimated share of the promised gain, with its band, and a warning or not. */
export const reportOf = ({ entry, stream, round }) => {
  const R = P.reports;
  const { spread } = mixOf(entry);
  const left = 1 - progressOf(entry);
  const width = Math.max(R.bandMin, R.band * left * spread);
  // The band holds the truth: it is the middle that errs.
  const estimate = entry.truth.factor + width * stream.range(-R.offCentre, R.offCentre);
  const warned = entry.truth.failed ? stream.chance(clamp(R.detect * progressOf(entry) / spread, 0, 1)) : stream.chance(R.falseAlarm * left * spread);
  const round2 = (value) => Math.round(value * 100) / 100;
  return { round, low: round2(estimate - width), mid: round2(estimate), high: round2(estimate + width), warned };
};

export const lastReport = (entry) => entry.reports?.[entry.reports.length - 1] || null;
