/**
 * RF-HIS-00, RF-STF-06: the market of every season only offers drivers it can still offer on the date in play. The
 * profiles come from the packs themselves, so the pool sees every driver who raced since 1976 and not only those of the
 * offline bootstrap.
 */

import data from "../data/driver-availability.json";
import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../data/reference";
import { availableOn, closeUnavailable, dateInPlay } from "./availability";
import { closeWeekend, createCareer, createContext, openOffseason, seasonWorld, simulateWeekend } from "./career";
import { askingTerms, makeOffer, releaseOwnDriver } from "./market";
import { startNextSeason } from "./offseason";
import { loadSeasonPack, seasonPackYears } from "./packs/seasonPacks";
import { validateCareer } from "./save";
import { releaseDriver, signForTeam } from "./world";

let context;
beforeAll(async () => {
  const packs = Object.fromEntries((await Promise.all(seasonPackYears().map((year) => loadSeasonPack(year)))).map(({ pack }) => [pack.year, pack]));
  const base = createContext(fallbackBootstrap, reference, packs);
  const profiles = { ...base.bootstrap.driverProfiles };
  Object.values(packs).forEach((pack) => {
    const raced = new Set(pack.entries.map((entry) => entry.driverId));
    pack.drivers.filter((driver) => raced.has(driver.id)).forEach(({ name }) => {
      const known = profiles[name];
      profiles[name] = { ...(known || { name, rating: 70 }), firstYear: Math.min(known?.firstYear ?? pack.year, pack.year), lastYear: Math.max(known?.lastYear ?? pack.year, pack.year) };
    });
  });
  context = createContext({ ...base.bootstrap, driverProfiles: profiles }, reference, packs);
}, 60000);

const onOffer = (world) => Object.values(world.drivers).filter((driver) => driver.real && !driver.teamId && driver.status !== "retired");
const gone = (drivers, date) => drivers.filter((driver) => !availableOn(driver, date)).map((driver) => driver.id);

/** An own team of 1994 with Senna in its second seat: he would not sign for a new one (RF-CAR-06), so he is put there. */
const withSenna = (seed) => {
  const career = createCareer(context, { year: 1994, seed, custom: { name: "Nova Racing", backer: "manufacturer", hq: "barcelona" } });
  const team = career.world.teams[career.teamId];
  releaseDriver(career.world, career.world.drivers[team.drivers[1]]);
  signForTeam(career.world, career.world.drivers["ayrton-senna"], team, { year: 1994, until: 1995, salary: 1e6 });
  return career;
};

it("holds plain dates, by f1db id", () => {
  Object.entries(data.until).forEach(([id, date]) => {
    expect(id).toMatch(/^[a-z0-9-]+$/);
    expect(date).toMatch(/^\d{4}-\d\d-\d\d$/);
  });
  expect(availableOn({ name: "Ayrton Senna" }, "1994-05-01")).toBe(true);
  expect(availableOn({ name: "Ayrton Senna" }, "1995-03-26")).toBe(false);
  expect(availableOn({ name: "Ayrton Senna", id: "x-1995", real: false }, "1995-03-26")).toBe(true);
});

it("no season opens with anybody else on the market or on a grid", () => {
  const years = seasonPackYears();
  expect(years.length).toBe(51);
  let veterans = 0;
  years.forEach((year) => {
    const world = seasonWorld(context, year, "pool");
    expect([year, gone(Object.values(world.drivers), world.races[0].date)]).toEqual([year, []]);
    veterans += onOffer(world).filter((driver) => driver.lastActive).length;
  });
  expect(veterans).toBeGreaterThan(300); // the rest of the pool is still there
}, 60000);

it.each([[1982, "strict"], [1986, "free"]])("%i, %s: nor does it later, through the winter", (year, mode) => {
  const teamId = Object.values(seasonWorld(context, year, "later").teams).find((team) => !team.partial).id;
  const career = createCareer(context, { year, seed: "later", teamId, mode });
  const check = () => expect([career.round, gone(onOffer(career.world), dateInPlay(career))]).toEqual([career.round, []]);
  check();
  while (career.phase !== "review") {
    career.board.confidence = 70;
    simulateWeekend(career);
    closeWeekend(career, context);
    check();
    // A rival's driver is off the market the same day.
    expect(gone(Object.values(career.world.drivers).filter((driver) => driver.status !== "retired" && driver.contract?.teamId !== teamId), dateInPlay(career))).toEqual([]);
  }
  openOffseason(career);
  startNextSeason(context, career);
  expect(gone(Object.values(career.world.drivers).filter((driver) => driver.status !== "retired"), career.world.races[0].date)).toEqual([]);
  Object.values(career.world.teams).forEach((team) => expect(team.drivers).toHaveLength(2));
}, 90000);

it("an own driver sees the season out, is not renewed and leaves at the end of it", () => {
  const career = withSenna("own");
  const driver = career.world.drivers["ayrton-senna"];
  expect(driver.contract.until).toBe(1995);
  expect(askingTerms(career, driver).willing).toBe(false);
  expect(makeOffer(career, driver.id, { salary: 9e7, years: 2, role: "first", start: "next" }).status).toBe("not-interested");
  career.world.races = career.world.races.slice(0, 4);
  while (career.phase !== "review") {
    career.board.confidence = 70;
    simulateWeekend(career);
    closeWeekend(career);
  }
  expect(career.world.teams[career.teamId].drivers).toContain(driver.id);
  startNextSeason(context, career);
  expect(career.world.teams[career.teamId].drivers).not.toContain(driver.id);
  expect(career.world.teams[career.teamId].drivers).toHaveLength(2);
});

it("whoever is released after his date does not go back on the market, and an old save is cleaned on loading (RNF-06)", () => {
  const career = withSenna("out");
  career.round = 5;
  expect(releaseOwnDriver(career, "ayrton-senna", { now: true }).ok).toBe(true);
  expect(career.world.drivers["ayrton-senna"].status).toBe("retired");
  career.world.drivers["ayrton-senna"].status = "free"; // as such a save has it
  career.market.shortlist = ["ayrton-senna"];
  const loaded = validateCareer(JSON.parse(JSON.stringify(career)));
  expect(loaded.world.drivers["ayrton-senna"].status).toBe("retired");
  expect(loaded.market.shortlist).toEqual([]);
  // A custom championship puts any driver in any year (RF-CAR-04).
  career.world.drivers["ayrton-senna"].status = "free";
  career.customSeason = { name: "Mix" };
  expect(closeUnavailable(career).world.drivers["ayrton-senna"].status).toBe("free");
});
