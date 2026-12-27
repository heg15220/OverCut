/**
 * RF-HIS-00, RF-STF-06: until when the market may offer a real driver (data/driver-availability.json, from f1db). It is
 * only ever compared with the date in play; nothing in the game shows it. The player's own driver sees his season out and
 * leaves when it ends. A custom championship (RF-CAR-04) mixes drivers of every year on purpose and is left alone.
 */

import { slug } from "../../overcutTrayectoria/engine/world";
import data from "../data/driver-availability.json";

const until = (driver) => (driver.real === false ? null : data.until[driver.id] || data.until[slug(driver.name)] || null);

/** Can this driver ({ id?, name, real? }) still be offered on `date` (YYYY-MM-DD)? */
export const availableOn = (driver, date) => {
  const last = until(driver);
  return !last || last >= date;
};

/** The day a season opens: its first Grand Prix, or New Year's Day without a calendar. */
export const openingOf = (year, races) => races?.[0]?.date || `${year}-01-01`;

/** The date in play: the next Grand Prix, or the end of the year once the season is over. */
export const dateInPlay = (career) => career.world.races[career.round]?.date || `${career.year}-12-31`;

/** Could he race next season? Nobody negotiates one otherwise. */
export const availableNextSeason = (career, driver) => Boolean(career.customSeason) || availableOn(driver, `${career.year + 1}-01-01`);

/** Takes off the market every driver of the world, but the player's own, who can no longer be offered. Idempotent. */
export const closeUnavailable = (career) => {
  if (career.customSeason) return career;
  const date = dateInPlay(career);
  Object.values(career.world.drivers).forEach((driver) => {
    if (driver.status === "retired" || driver.contract?.teamId === career.teamId || availableOn(driver, date)) return;
    driver.status = "retired";
    delete career.market?.talks?.[driver.id];
    if (career.market?.shortlist) career.market.shortlist = career.market.shortlist.filter((id) => id !== driver.id);
  });
  return career;
};
