/**
 * Mi equipo, engine (docs/manager/MI-EQUIPO.md): RF-CAR-06, RF-DEV-01, RF-HQ-03, RF-FIN-01/03, RF-STF-01, RNF-05/06/07.
 */

import Ajv from "ajv";
import schema from "../packs/schema/own-team.schema.json";
import data from "../../data/balance/own-team.json";
import { fallbackBootstrap } from "../../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../../data/reference";
import { MANAGER_VERSION, closeWeekend, createCareer, createContext, entrantsFor, openOffseason, seasonWorld, runQualifyingSession, simulateWeekend, sessionOptions, startWeekend, weekendRaceArgs } from "../career";
import { auditFinances } from "../finance";
import { rawAreasOf } from "../development/parts";
import { HQ_BUILDINGS } from "../hq";
import { askingTerms, makeOffer } from "../market";
import { boardPlaceOf, setObjectives } from "../board";
import { expectedRankOf } from "../world";
import { startNextSeason } from "../offseason";
import { validateCareer } from "../save";
import { recordRace } from "../standings";
import { createRaceSession } from "../worker/raceSession";
import {
  AMBITIONS, OWN_TEAM_BALANCE, outOfReachDrivers, BUDGET_ITEMS, BUDGET_TOTAL, FOUNDERS, PHILOSOPHIES, ambitionsFor, brandOf, budgetSpent, normalizeBrand, overallOf, ownTeamIssues, ownTeamPreview,
  designOpen, previewRebrandCost, rebrandTeam, takeAmbition,
} from ".";

const context = createContext(fallbackBootstrap, reference);
const YEARS = [1976, 1988, 1998, 2008, 2016, 2024];
const worlds = Object.fromEntries(YEARS.map((year) => [year, seasonWorld(context, year, "own")]));
const custom = (extra = {}) => ({ name: "Nova Racing", backer: "corporate", hq: "barcelona", country: "es", ...extra });
const start = (extra, year = 2016) => createCareer(context, { year, seed: "own", custom: custom(extra) });
const own = (career) => career.world.teams[career.teamId];
const budget = (values) => ({ car: 2, factory: 2, design: 2, staff: 2, crew: 2, cash: 2, ...values });
const image = `data:image/png;base64,${"A".repeat(15000)}`;

/** A result written by hand: only the own cars, where the test wants them. */
const race = (career, positions, extra = {}) => {
  const ids = own(career).drivers;
  career.weekend = {
    result: {
      round: career.round + 1, name: "Test Grand Prix", country: "xx", teamPoints: {}, pole: null,
      rows: positions.map((position, index) => ({ driverId: ids[index], teamId: career.teamId, name: ids[index], position, grid: 9, status: "finished", points: position <= 10 ? 11 - position : 0 })), ...extra,
    },
  };
  career.phase = "racing";
  recordRace(career.season, career.weekend.result);
  closeWeekend(career);
};

it("the balance file follows its schema (RNF-07)", () => {
  const ajv = new Ajv({ allErrors: true, strict: false });
  ajv.validate(schema, data);
  expect(ajv.errors).toBeNull();
  expect(BUDGET_ITEMS.length * data.budget.neutral).toBe(BUDGET_TOTAL);
});

describe("founding the team (RF-CAR-06)", () => {
  it("without any of the new choices gives the team it always gave", () => {
    const career = start({ color: "#dc0000", color2: "#ffffff", backer: "manufacturer", engineId: "ferrari" });
    const team = own(career);
    // Figures of the basic mode, before this package (commit 0fa947cbb), and after them the head of aerodynamics, the composites shop and the staff campus.
    expect(BASIC_2016).toEqual({ car: team.car, balance: career.finances.balance, confidence: career.board.confidence, reputation: career.reputation, staff: Object.values(career.staff).map((person) => [person.rating, person.salary]), hq: Object.values(career.hq.buildings).map((entry) => entry.level) });
    expect([team.color, team.color2]).toEqual(["#dc0000", "#ffffff"]);
    expect(brandOf(team).colors.primary).toBe("#dc0000");
  });

  it("keeps the brand, with the two colours equal to its own and no founding in the future", () => {
    const team = own(start({ color: "#111111", brand: { fullName: "Nova Grand Prix", city: "Girona", founded: 2020, colors: { primary: "#ABCDEF", secondary: "#123456" } } }));
    expect(team).toMatchObject({ color: "#abcdef", color2: "#123456", brand: { fullName: "Nova Grand Prix", city: "Girona", founded: 2016 } });
    expect(normalizeBrand(team.brand)).toEqual(team.brand);
  });

  it("every philosophy moves the car at the same overall rating, down to its parts (RF-DEV-01)", () => {
    YEARS.forEach((year) => {
      const base = ownTeamPreview({ world: worlds[year], year, custom: custom() }).team.car;
      PHILOSOPHIES.forEach((philosophy) => {
        const { car } = ownTeamPreview({ world: worlds[year], year, custom: custom({ philosophy }) }).team;
        expect(Math.abs(overallOf(car, philosophy) - overallOf(base))).toBeLessThan(0.1);
        expect(JSON.stringify(car) === JSON.stringify(base)).toBe(philosophy === "balanced");
      });
    });
    const team = own(start({ philosophy: "mechanical" }));
    const areas = rawAreasOf(team.parts, 0);
    Object.keys(areas).forEach((area) => expect(Math.abs(areas[area] - team.car[area])).toBeLessThan(0.06));
    const suspension = Object.values(team.parts.designs).find((design) => design.part === "suspension").stats;
    const plain = Object.values(own(start({})).parts.designs).find((design) => design.part === "suspension").stats;
    expect(suspension.mechanicalGrip - suspension.braking).toBeGreaterThan(plain.mechanicalGrip - plain.braking + 3);
  });

  it("a car kind to its tyres shows in the drivers' smoothness, only in the own team (RF-SIM-03)", () => {
    const [soft, plain] = [start({ philosophy: "tyreCare" }), start({})].map((career) => entrantsFor(career));
    soft.forEach((entrant, index) => {
      expect(entrant.skills.smoothness > plain[index].skills.smoothness).toBe(entrant.isUser);
      expect({ ...entrant.skills, smoothness: 0 }).toEqual({ ...plain[index].skills, smoothness: 0 });
    });
  });

  it("each founder has one advantage and one cost, and both reach the career", () => {
    const base = start({});
    FOUNDERS.forEach((founder) => {
      expect(Object.keys(data.founders[founder])).toEqual(["advantage", "cost"]);
      const career = start({ founder });
      expect(own(career).origin.founder).toBe(founder);
      const { advantage, cost } = data.founders[founder];
      const effect = { ...advantage, ...cost, staff: { ...advantage.staff, ...cost.staff } };
      Object.keys(base.staff).forEach((role) => expect(career.staff[role].rating - base.staff[role].rating).toBe(effect.staff[role] || 0));
      expect(career.board.confidence - base.board.confidence).toBe(effect.confidence || 0);
      expect(career.reputation - base.reputation).toBe(effect.reputation || 0);
      expect(Math.sign(career.finances.balance - base.finances.balance)).toBe(Math.sign(effect.cash || 0));
      expect(Math.sign(career.ownTeam.fans - base.ownTeam.fans)).toBe(Math.sign((effect.fans || 1) - 1));
    });
    const driverIds = Object.values(base.world.drivers).filter((driver) => driver.status === "free").slice(0, 2).map((driver) => driver.id);
    const pay = (founder) => own(start({ founder, driverIds })).drivers.length && start({ founder, driverIds }).world.drivers[driverIds[0]].contract.salary;
    expect(pay("driver")).toBeLessThan(pay(null));
  });

  it("the best rated and best paid of the grid do not sign for a new team (RF-STF-04)", () => {
    YEARS.forEach((year) => {
      const world = worlds[year];
      const grid = Object.values(world.drivers).filter((driver) => driver.status === "grid").sort((a, b) => b.rating - a.rating);
      const closed = outOfReachDrivers(world);
      const count = Math.ceil(grid.length * OWN_TEAM_BALANCE.drivers.outOfReach);
      grid.slice(0, count).forEach((driver) => expect([driver.id, closed.has(driver.id)]).toEqual([driver.id, true]));
      [...grid].sort((a, b) => b.contract.salary - a.contract.salary).slice(0, count).forEach((driver) => expect(closed.has(driver.id)).toBe(true));
      // Most of the grid can still be had; off it, everyone rated below the lowest of those stars.
      const stars = grid.filter((driver) => closed.has(driver.id));
      const limit = Math.min(...stars.map((driver) => driver.rating));
      expect(stars.length).toBeLessThan(grid.length / 2);
      const seatless = Object.values(world.drivers).filter((driver) => driver.status !== "grid");
      seatless.forEach((driver) => expect([driver.id, closed.has(driver.id)]).toEqual([driver.id, driver.rating >= limit]));
      expect(seatless.filter((driver) => !closed.has(driver.id)).length).toBeGreaterThanOrEqual(2);
      // Seats left empty are not a way round it.
      own(start({}, year)).drivers.forEach((id) => expect(closed.has(id)).toBe(false));

      const star = grid[0];
      const driverIds = [star.id, grid[grid.length - 1].id];
      expect(ownTeamIssues({ world, year, custom: custom({ driverIds }) })).toContainEqual({ id: "drivers-reach", level: "error" });
      // Asked for anyway (an import, an old form): he stays where he is, at no cost, and the seat is filled.
      const career = start({ driverIds }, year);
      expect(career.world.drivers[star.id].teamId).toBe(star.teamId);
      expect(own(career).drivers).toHaveLength(2);
      expect(own(career).drivers).toContain(driverIds[1]);
      expect(career.finances.balance).toBe(ownTeamPreview({ world, year, custom: custom({ driverIds }) }).cash.balance);
    });
  });

  it("a star without a seat does not negotiate either until the first season is over (RF-STF-04)", () => {
    const career = start({ backer: "manufacturer" });
    const [star, other] = Object.values(career.world.drivers).filter((driver) => driver.status !== "grid").sort((a, b) => b.rating - a.rating);
    star.rating = 95;
    other.rating = 55;
    expect(askingTerms(career, star)).toMatchObject({ willing: false, reason: "unproven" });
    expect(askingTerms(career, other).reason).not.toBe("unproven");
    const offer = { salary: 9e7, years: 1, role: "first", seat: "race", start: "now" };
    expect(makeOffer(JSON.parse(JSON.stringify(career)), star.id, offer).status).toBe("not-interested");
    // The winter after it, the second season and a real team follow the market's own rules.
    const reasonWith = (patch) => askingTerms({ ...career, ...patch }, star).reason;
    expect(reasonWith({ phase: "offseason" })).not.toBe("unproven");
    expect(reasonWith({ year: career.year + 1 })).not.toBe("unproven");
    expect(reasonWith({ teamId: "williams" })).not.toBe("unproven");
    // His own driver talks to him whatever he is worth.
    const mine = career.world.drivers[own(career).drivers[0]];
    mine.rating = 95;
    expect(askingTerms(career, mine).reason).not.toBe("unproven");
  });

  it("the preview is what the career starts with, and changes nothing", () => {
    YEARS.forEach((year) => {
      const choice = custom({ founder: "heir", philosophy: "downforce", budget: { car: 4, factory: 0, design: 3, staff: 1, crew: 1, cash: 3 } });
      const before = JSON.stringify(worlds[year]);
      const preview = ownTeamPreview({ world: worlds[year], year, custom: choice });
      expect(JSON.stringify(worlds[year])).toBe(before);
      const career = createCareer(context, { year, seed: "own", custom: choice });
      expect(preview.areas).toEqual(own(career).car);
      expect(preview.position).toBe(expectedRankOf(career.world, career.teamId));
      expect(preview.cash.balance).toBe(career.finances.balance);
      expect(preview.facilities).toEqual(Object.fromEntries(Object.entries(career.hq.buildings).map(([id, entry]) => [id, entry.level])));
      // RF-HQ-01: nothing its era did not have.
      HQ_BUILDINGS.filter((building) => year < building.availableFrom).forEach(({ id }) => expect(preview.facilities[id]).toBe(0));
      Object.entries(preview.staff).forEach(([role, rating]) => expect(Math.abs(career.staff[role].rating - rating)).toBeLessThanOrEqual(20));
    });
  });

  it("no way of starting puts the new team among the best three", () => {
    YEARS.forEach((year) => PHILOSOPHIES.forEach((philosophy) => {
      const preview = ownTeamPreview({ world: worlds[year], year, custom: custom({ backer: "manufacturer", philosophy, budget: { car: 5, factory: 0, design: 2, staff: 5, crew: 0, cash: 0 } }) });
      expect(preview.position).toBeGreaterThan(3);
    }));
  });

  it("an item left empty is never free, and too many points are cut", () => {
    const cash = (factory) => ownTeamPreview({ world: worlds[2016], year: 2016, custom: custom({ backer: "garagiste", budget: budget({ factory }) }) }).cash;
    expect(cash(0).balance).toBeLessThan(cash(2).balance);
    const greedy = own(start({ budget: { car: 5, factory: 5, design: 5, staff: 5, crew: 5, cash: 5 } }));
    expect(budgetSpent(greedy.origin.budget)).toBe(BUDGET_TOTAL);
  });

  it("tells the form what is wrong", () => {
    const issues = (extra) => ownTeamIssues({ world: worlds[2016], year: 2016, custom: custom(extra) }).filter((issue) => issue.level === "error").map((issue) => issue.id);
    expect(issues({})).toEqual([]);
    expect(issues({ name: "ferrari" })).toEqual(["name-taken"]);
    expect(issues({ name: "A ", engineId: "matra", budget: budget({ car: 5 }) })).toEqual(["name-short", "engine-era", "budget-over"]);
  });
});

describe("the live view (RNF-05)", () => {
  it("gets the brand once, with the entrants, and never in a tick", () => {
    const career = start({ brand: { logo: { image } } });
    const args = weekendRaceArgs(career);
    args.entrants.forEach((entrant) => expect(Boolean(entrant.brand)).toBe(entrant.teamId === career.teamId));
    expect(structuredCloneSafe(args).entrants.find((entrant) => entrant.brand).brand.logo.image).toBe(image);
    const session = createRaceSession();
    session.handle({ type: "create", args });
    expect(JSON.stringify(session.handle({ type: "step", seconds: 1 }))).not.toContain(image.slice(0, 200));
    career.weekend = null;
    expect(sessionOptions(career, "practice").entrants.some((entrant) => entrant.brand)).toBe(true);
    const real = createCareer(context, { year: 2016, seed: "own", teamId: "ferrari" });
    expect(real.ownTeam).toBeUndefined();
    expect(JSON.stringify(weekendRaceArgs(real))).not.toContain("\"brand\"");
  });
});

const structuredCloneSafe = (value) => JSON.parse(JSON.stringify(value));

describe("the seasons of an own team", () => {
  it("counts ambitions, firsts, followers and merchandising from the results", () => {
    const career = start({ ambitions: ["points", "podium", "win", "title"] });
    const state = career.ownTeam;
    expect(state.ambitions.map((entry) => entry.id)).toEqual(["points", "podium", "win"]);
    const fans = state.fans;
    race(career, [12, 15]);
    expect(state.history.milestones.map((entry) => entry.id)).toEqual(["start", "finish"]);
    const reward = career.finances.balance;
    race(career, [1, 3], { pole: own(career).drivers[0], country: "es" });
    expect(career.finances.balance).toBeGreaterThan(reward - career.finances.seasonIncome * 0.05);
    expect(state.history.milestones.map((entry) => entry.id)).toEqual(["start", "finish", "points", "podium", "pole", "win"]);
    expect(state.history.best).toMatchObject({ race: { position: 1, round: 2 }, grid: { position: 9 } });
    expect(state.ambitions.map((entry) => entry.status)).toEqual(["active", "done", "done"]);
    expect(state.ambitions[0].progress).toBe(18);
    expect(state.fans).toBeGreaterThan(fans);
    expect(state.merchandising).toBeGreaterThan(0);
    expect(state.merchandising).toBeLessThan(career.finances.seasonIncome * 0.02);
    expect(career.news.filter((item) => item.kind === "team-milestone")).toHaveLength(4);
    expect(auditFinances(career).ok).toBe(true);
  });

  it("fails an ambition at its deadline and takes another between seasons", () => {
    const career = start({ ambitions: ["home", "profit", "topfive"], budget: budget({}) });
    career.ownTeam.ambitions[0].deadline = 2016;
    career.world.races = career.world.races.slice(0, 2);
    expect(takeAmbition(career, "win")).toEqual({ error: "slots" });
    race(career, [15, 16]);
    expect(takeAmbition(career, "win")).toEqual({ error: "season" });
    race(career, [15, 16]);
    expect(career.phase).toBe("review");
    expect(career.ownTeam.ambitions[0]).toMatchObject({ status: "failed", year: 2016 });
    expect(takeAmbition(career, "win")).toMatchObject({ ok: true, ambition: { from: 2017 } });
    expect(career.ownTeam.pastAmbitions.map((entry) => entry.id)).toEqual(["home"]);
    expect(career.ownTeam.history.seasons).toHaveLength(1);
    expect(ambitionsFor({ world: career.world, year: 2016, team: own(career) })).toHaveLength(AMBITIONS.length);
  });

  it("the same ambition pays less every time it is fulfilled again", () => {
    const career = start({ ambitions: ["points", "podium", "win"] });
    const { cash, confidence } = data.ambitions.list.win.reward;
    const rewards = [];
    for (let winter = 0; winter < 3; winter += 1) {
      career.world.races = career.world.races.slice(0, 1);
      career.finances.seasonIncome = 1e8;
      career.round = 0;
      race(career, [1, 2]);
      rewards.push(career.ownTeam.ambitions.filter((entry) => entry.id === "win").pop().paid / 1e8);
      expect(career.phase).toBe("review");
      expect(takeAmbition(career, "win").ok).toBe(true);
      career.ownTeam.ambitions.forEach((entry) => {
        entry.from = career.year; // the same year again: only the results matter here
      });
    }
    const { repeatReward } = data.ambitions;
    [0, 1, 2].forEach((times) => expect(rewards[times]).toBeCloseTo(cash * repeatReward ** times, 3));
    const terms = (state) => ambitionsFor({ world: career.world, year: 2017, team: own(career), state }).find((entry) => entry.id === "win").reward;
    expect(terms()).toEqual(data.ambitions.list.win.reward);
    expect(terms(career.ownTeam).confidence).toBeCloseTo(confidence * repeatReward ** 3, 0);
  });

  it("the investors ask for less than the car's place in the first seasons, and nobody else's board does (RF-FIN-04)", () => {
    const career = start({ backer: "manufacturer" });
    const place = expectedRankOf(career.world, career.teamId);
    const teams = Object.keys(career.world.teams).length;
    data.investors.patience.concat(0).forEach((share, season) => {
      career.year = 2016 + season;
      expect(boardPlaceOf(career)).toBe(place + Math.round(share * (teams - place)));
      setObjectives(career);
      expect(career.board.expected).toBe(boardPlaceOf(career));
      const rival = career.board.objectives.find((entry) => entry.type === "rival");
      expect(rival.teamId).not.toBe(career.teamId);
    });
    const real = createCareer(context, { year: 2016, seed: "own", teamId: "sauber" });
    expect(real.board.expected).toBe(expectedRankOf(real.world, "sauber"));
  });

  it("carries brand, record and a fading philosophy into the next year, and marks the anniversary", () => {
    const career = start({ philosophy: "tyreCare", brand: { founded: 2007, colors: { primary: "#abcdef" } } });
    const { brand } = own(career);
    const extra = (c) => entrantsFor(c).find((entrant) => entrant.isUser);
    const first = extra(career).skills.smoothness - career.world.drivers[extra(career).id].skills.smoothness;
    career.world.races = career.world.races.slice(0, 1);
    race(career, [9, 10]);
    openOffseason(career);
    startNextSeason(context, career);
    expect(own(career).brand).toBe(brand);
    expect(career.ownTeam.history.anniversaries).toEqual([{ kind: "years", count: 10, year: 2017 }]);
    const second = extra(career).skills.smoothness - career.world.drivers[extra(career).id].skills.smoothness;
    expect(second).toBeGreaterThan(0);
    expect(second).toBeLessThan(first);
  });

  it("two careers with the same choices and seed are the same (RNF-05)", () => {
    const play = () => {
      const career = createCareer(context, { year: 1988, seed: "twin", custom: custom({ founder: "mechanic", philosophy: "lowDrag", budget: budget({ car: 3, cash: 1 }), ambitions: ["points"] }) });
      simulateWeekend(career);
      closeWeekend(career);
      delete career.created;
      return JSON.stringify(career);
    };
    expect(play()).toBe(play());
  });
});

describe("changing the image (rebrandTeam)", () => {
  it("is free before the first race and scaled by the era afterwards", () => {
    const patch = { name: "Aurora GP", short: "AUR", country: "it", brand: { colors: { primary: "#00aa55" } } };
    const cost = [1988, 2024].map((year) => {
      const career = createCareer(context, { year, seed: "own", custom: custom() });
      const old = own(career).brand;
      const copy = JSON.stringify(old);
      expect(previewRebrandCost(career, patch)).toMatchObject({ cost: 0, error: null, groups: ["name", "nationality", "colors"] });
      expect(rebrandTeam(career, patch)).toMatchObject({ ok: true, cost: 0 });
      expect(own(career)).toMatchObject({ name: "Aurora GP", short: "AUR", country: "it", color: "#00aa55" });
      expect(own(career).brand).not.toBe(old);
      expect(JSON.stringify(old)).toBe(copy);
      career.world.races = career.world.races.slice(0, 1);
      race(career, [9, 10]);
      const { fans } = career.ownTeam;
      const balance = (career.finances.balance = Math.max(career.finances.balance, 5e7));
      const quote = previewRebrandCost(career, { name: "Boreal GP", brand: { livery: { zones: { nose: "accent" } } } });
      expect(quote).toMatchObject({ error: null, groups: ["name", "livery"] });
      expect(rebrandTeam(career, { name: "Boreal GP", brand: { livery: { zones: { nose: "accent" } } } })).toMatchObject({ ok: true, cost: quote.cost });
      expect(career.finances.balance).toBe(balance - quote.cost);
      expect(career.ownTeam.fans).toBeLessThan(fans);
      expect(own(career).brand.livery.zones.tub).toBe("primary");
      expect(career.news[0]).toMatchObject({ kind: "rebrand", from: "Aurora GP", to: "Boreal GP" });
      return quote.cost;
    });
    expect(cost[0]).toBeGreaterThan(0);
    expect(cost[0]).toBeLessThan(cost[1] / 5);
  });

  it("a team in debt can still make the changes that cost nothing", () => {
    const career = start({});
    career.finances.balance = -13700000;
    expect(previewRebrandCost(career, { brand: { colors: { primary: "#00aa55" } } })).toMatchObject({ cost: 0, error: null });
    race(career, [9, 10]);
    career.finances.balance = -1;
    expect(rebrandTeam(career, { brand: { motto: "Ad astra", city: "Reus" } })).toMatchObject({ ok: true, cost: 0 });
    expect(rebrandTeam(career, { brand: { livery: { angle: 3 } } })).toEqual({ error: "money" });
  });

  it("stays free with the first weekend open, whose sessions take the new image", () => {
    const career = start({});
    startWeekend(career);
    runQualifyingSession(career, {});
    expect(career.phase).toBe("racing");
    expect(career.season.results).toHaveLength(0);
    career.weekend.shown = { rows: [{ teamId: career.teamId, teamName: "Nova Racing", short: "NOV", color: "#111111" }, { teamId: "ferrari", teamName: "Ferrari", short: "FER", color: "#dc0000" }] };
    expect(rebrandTeam(career, { name: "Aurora GP", short: "AUR", brand: { colors: { primary: "#00aa55" } } })).toMatchObject({ ok: true, cost: 0 });
    expect(career.weekend.shown.rows).toEqual([{ teamId: career.teamId, teamName: "Aurora GP", short: "AUR", color: "#00aa55" }, { teamId: "ferrari", teamName: "Ferrari", short: "FER", color: "#dc0000" }]);
    expect(entrantsFor(career).find((entry) => entry.isUser)).toMatchObject({ teamName: "Aurora GP", short: "AUR", color: "#00aa55" });
    expect(career.ownTeam.rebrands).toEqual([]);
  });

  it("the founding year is settled once the team has raced", () => {
    const career = start({ brand: { founded: 2010 } });
    expect(rebrandTeam(career, { brand: { founded: 2008 } })).toMatchObject({ ok: true, cost: 0 });
    race(career, [9, 10]);
    career.phase = "review";
    expect(previewRebrandCost(career, { brand: { founded: 2007 } }).error).toBe("none");
    expect(rebrandTeam(career, { brand: { founded: 2007, motto: "Ad astra" } }).ok).toBe(true);
    expect(own(career).brand).toMatchObject({ founded: 2008, motto: "Ad astra" });
  });

  it("every new season the whole car can be redesigned for free, even in debt, until the first race", () => {
    const career = start({});
    race(career, [9, 10]);
    expect(designOpen(career)).toBe(false);
    career.phase = "offseason";
    const next = startNextSeason(context, career) || career;
    expect(next.phase).toBe("preseason");
    next.finances.balance = -5e7;
    const { fans } = next.ownTeam;
    const patch = { brand: { colors: { primary: "#00aa55" }, logo: { shape: "circle" }, parts: { nose: "c", rearWing: "b" }, livery: { angle: 12, numbers: [7, 8] }, suit: { base: "#123456" }, motto: "Otra vez" } };
    expect(previewRebrandCost(next, patch)).toMatchObject({ cost: 0, fans: 0, error: null });
    expect(rebrandTeam(next, patch)).toMatchObject({ ok: true, cost: 0 });
    expect(own(next).brand.parts).toMatchObject({ nose: "c", rearWing: "b" });
    expect(next.finances.balance).toBe(-5e7);
    expect(next.ownTeam.fans).toBe(fans);
    expect(rebrandTeam(next, { name: "Aurora GP" })).toEqual({ error: "money" });
    startWeekend(next);
    expect(rebrandTeam(next, { brand: { parts: { nose: "b" } } })).toMatchObject({ ok: true, cost: 0 });
    next.finances.balance = 5e7; // the investors would end the career over the debt, not over the car
    race(next, [9, 10]);
    expect(designOpen(next)).toBe(false);
    expect(rebrandTeam(next, { brand: { parts: { nose: "a" } } })).toEqual({ error: "season" });
  });

  it("mid-season only repaints, a few times", () => {
    const career = start({});
    race(career, [9, 10]);
    expect(rebrandTeam(career, { name: "Aurora GP" })).toEqual({ error: "season" });
    expect(rebrandTeam(career, {})).toEqual({ error: "none" });
    for (let k = 0; k < data.rebrand.midSeasonLimit; k += 1) expect(rebrandTeam(career, { brand: { livery: { angle: k + 1 } } }).ok).toBe(true);
    expect(rebrandTeam(career, { brand: { livery: { angle: 40 } } })).toEqual({ error: "limit" });
    career.phase = "review";
    expect(rebrandTeam(career, { name: "Ferrari" })).toEqual({ error: "name-taken" });
    career.finances.balance = 1;
    expect(rebrandTeam(career, { name: "Aurora GP" })).toEqual({ error: "money" });
    expect(rebrandTeam(createCareer(context, { year: 2016, seed: "own", teamId: "ferrari" }), { name: "Aurora GP" })).toEqual({ error: "not-own" });
  });
});

describe("saves of version 8 (RNF-06)", () => {
  const toV8 = (career) => {
    const save = JSON.parse(JSON.stringify(career));
    save.v = 8;
    delete save.ownTeam;
    Object.values(save.world.teams).forEach((team) => {
      delete team.brand;
      delete team.origin;
    });
    return save;
  };

  it("an own team gets its brand and its record, and plays on", () => {
    const career = start({ color: "#dc0000", color2: "#ffffff" });
    simulateWeekend(career);
    closeWeekend(career);
    const save = toV8(career);
    save.history = [{ year: 2015, teamId: save.teamId, teamName: "Nova Racing", position: 7, points: 40, wins: 1, podiums: 2, drivers: [] }];
    save.startYear = 2015;
    const loaded = validateCareer(save);
    expect(loaded.v).toBe(MANAGER_VERSION);
    expect(brandOf(own(loaded)).colors).toMatchObject({ primary: "#dc0000", secondary: "#ffffff" });
    expect(loaded.ownTeam).toMatchObject({ teamId: career.teamId, entered: 2015, ambitions: [], history: { seasons: [{ year: 2015, position: 7 }], best: { race: { position: 1, year: 2015 } } } });
    expect(loaded.ownTeam.history.milestones.map((entry) => entry.id)).toEqual(expect.arrayContaining(["start", "points", "podium", "win"]));
    simulateWeekend(loaded);
    closeWeekend(loaded);
    expect(loaded.ownTeam.history.races).toBe(2);
    expect(rebrandTeam({ ...loaded, phase: "review" }, { brand: { motto: "Ad astra" } }).ok).toBe(true);
    // Read again: the same.
    const text = JSON.stringify(loaded);
    expect(JSON.stringify(validateCareer(JSON.parse(text)))).toBe(text);
  });

  it("a save made in winter keeps the races of the season that has just ended", () => {
    const career = start({});
    career.world.races = career.world.races.slice(0, 3);
    [[6, 14], [2, 9], [12, 15]].forEach((positions) => race(career, positions));
    expect(career.phase).toBe("review");
    ["review", "offseason"].forEach((phase) => {
      const loaded = validateCareer({ ...toV8(career), phase }).ownTeam;
      expect(loaded.history.best).toEqual(career.ownTeam.history.best);
      expect(loaded.history).toMatchObject({ races: 3, seasons: [{ races: 3, best: 2, podiums: 1 }] });
      expect(loaded.history.milestones.map((entry) => entry.id)).toEqual(career.ownTeam.history.milestones.map((entry) => entry.id));
      expect(loaded.history.milestones[0]).toEqual(career.ownTeam.history.milestones[0]);
      expect(loaded.fans).toBeCloseTo(career.ownTeam.fans, 1);
    });
  });

  it("a real team changes nothing but the number", () => {
    const save = toV8(createCareer(context, { year: 2016, seed: "own", teamId: "ferrari" }));
    const before = JSON.parse(JSON.stringify(save));
    expect(validateCareer(save)).toEqual({ ...before, v: MANAGER_VERSION });
  });
});

/** The basic mode's own team of `start({ backer: "manufacturer", engineId: "ferrari" })` in 2016 (commit 0fa947cbb). */
const BASIC_2016 = {"car":{"aero":75.7,"power":74.54,"chassis":76.2,"reliability":59.4},"balance":78100000,"confidence":70,"reputation":22,"staff":[[72,1160000],[70,1020000],[69,959000],[72,1160000],[71,1090000]],"hq":[3,3,3,2,2,2,3,2,2,2,2]};
