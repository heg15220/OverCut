/**
 * The fan base of an own team, in thousands of followers: it grows with results, more at home, and buys team products
 * (RF-CAR-06, RF-FIN-03). `career.fans` (0..100) stays what it was for every team, the mood; here it moves the sales.
 */

import { clamp } from "../../../overcutTrayectoria/engine/rng";
import { moneyScale, roundMoney } from "../economy";
import { balance } from "./build";

const F = balance.fans;
const round = (value) => Math.round(value * 10) / 10;

/** Growth slows down as the team approaches the largest following there is. */
export const gainFans = (state, thousands) => {
  if (thousands > 0) state.fans = round(state.fans + thousands * Math.max(0, 1 - state.fans / F.cap));
};

export const loseFans = (state, share) => {
  state.fans = round(state.fans * (1 - share));
};

/** What one Grand Prix does to the following. */
export const fansAfterRace = (state, { rows, pole, home }) => {
  loseFans(state, F.decay);
  let gain = pole ? F.gain.pole : 0;
  rows.forEach((row) => {
    if (row.status !== "finished") return;
    gain += F.gain.finished + (row.points > 0 ? F.gain.points : 0) + (row.position <= 3 ? F.gain.podium : 0) + (row.position === 1 ? F.gain.win : 0);
  });
  gainFans(state, gain * (home ? F.home : 1));
};

/** Merchandising of one Grand Prix, in the season's dollars. */
export const merchandisingFor = (career, home = false) => {
  const mood = 1 + F.mood * (clamp(career.fans ?? 60, 0, 100) / 50 - 1);
  const races = Math.max(1, career.world.races.length);
  return roundMoney(((career.ownTeam.fans * 1000 * F.spendPerFan * moneyScale(career.year)) / races) * mood * (home ? F.homeSales : 1));
};
