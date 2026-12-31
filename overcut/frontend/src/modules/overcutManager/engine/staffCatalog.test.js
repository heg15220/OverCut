/** The catalogue of engineers and its market (RF-STF-01, RF-STF-03, RF-STF-04, RF-STF-06, RF-STF-08, RF-HIS-00, RNF-05, RNF-07). */

import Ajv from "ajv";
import catalog from "../data/balance/staff-catalog.json";
import availability from "../data/staff/availability.json";
import people from "../data/staff/people.json";
import sources from "../data/staff/people.sources.json";
import { JOB, SPECIALITY } from "../components/staff/texts";
import { createCareer } from "./career";
import { isReal } from "../components/talk/words";
import { dealError, openDeal } from "./gestion/deals";
import { SHORTLIST, askOf, candidatesFor, offerReal, pendingFor, shortlistOf, staffNewSeason, toggleShortlist } from "./gestion/staffMarket";
import { startingStaff } from "./market";
import catalogSchema from "./packs/schema/staff-catalog.schema.json";
import peopleSchema from "./packs/schema/staff-people.schema.json";
import { validateCareer } from "./save";
import { packContext } from "./sim/simTestKit";
import { canWorkIn, careerUntil, coverageOf, incumbentOf, inventedPeople, isRealId, postsFor, ratingOf, realPeople, realPerson, staysAround } from "./staffCatalog";

let context;
beforeAll(async () => { context = await packContext(); });
const career2024 = () => createCareer(context, { year: 2024, teamId: "aston-martin", seed: "staff-market" });

describe("data", () => {
  it("follows its schemas and every fact has a source (RNF-07, RF-3D-06)", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    expect([ajv.validate(catalogSchema, catalog), ajv.errors]).toEqual([true, null]);
    expect([ajv.validate(peopleSchema, people), ajv.errors]).toEqual([true, null]);
    expect(people.people.filter(({ id }) => !(sources.sources[id]?.length && sources.sources[id].every((url) => url.startsWith("https://"))))).toEqual([]);
  });

  it("knows its people, teams, posts and words", () => {
    expect(people.people.length).toBeGreaterThan(500);
    expect(new Set(people.people.map((person) => person.id)).size).toBe(people.people.length);
    people.people.forEach((person) => person.jobs.forEach(([kind, team, from, to, , levels], index) => {
      expect([person.id, Boolean(people.posts[kind] && catalog.senior[kind] && JOB[kind] && people.teams[team]), from <= to, levels.length]).toEqual([person.id, true, true, to - from + 1]);
      if (index) expect(from).toBeGreaterThanOrEqual(person.jobs[index - 1][2]);
      if (person.born) expect(from - person.born).toBeGreaterThan(14);
    }));
    Object.values(catalog.specialities).flat().forEach((key) => expect(typeof SPECIALITY[key]()).toBe("string"));
  });

  it("puts well-known people where they were", () => {
    expect(incumbentOf("mclaren", 2005, "technical").name).toBe("Adrian Newey");
    expect(incumbentOf("ferrari", 2005, "technical").name).toBe("Ross Brawn");
    expect(incumbentOf("williams", 1988, "technical").name).toBe("Patrick Head");
  });
});

describe("who can be offered (RF-HIS-00, RF-STF-06)", () => {
  it("offers nobody after their last season, in any year, without a word about it", () => {
    Object.entries(availability.until).forEach(([id, until]) => {
      expect(isRealId(id)).toBe(true);
      expect([id, canWorkIn(realPerson(id), until + 1)]).toEqual([id, false]);
    });
    for (let year = 1976; year <= 2026; year += 1) postsFor(year).forEach((post) => realPeople(year, post).forEach(({ id }) => expect((availability.until[id] ?? Infinity) >= year).toBe(true)));
  });

  it("rates people only by what had already happened, and shows no later job (RF-STF-03)", () => {
    const newey = realPerson("p-adrian-newey");
    const future = { ...newey, jobs: newey.jobs.map((job) => [...job.slice(0, 5), job[5].map((level, n) => (job[2] + n >= 1992 ? 3 : level))]) };
    expect(ratingOf(future, "technical", 1992)).toEqual(ratingOf(newey, "technical", 1992));
    expect(ratingOf(newey, "technical", 2010).doubt).toBeLessThan(ratingOf(newey, "technical", 1990).doubt);
    expect(careerUntil(newey, 1998).every((job) => job.from <= 1998 && job.to <= 1998)).toBe(true);
  });

  it("has a wide choice in every post of every season, with invented people marked", () => {
    [1976, 1988, 1999, 2012, 2026].forEach((year) => postsFor(year).forEach((post) => {
      const invented = inventedPeople("seed", post, year);
      expect(invented.length).toBeGreaterThan(20);
      expect(new Set(invented.map((person) => person.speciality)).size).toBeGreaterThanOrEqual(4);
      expect(invented.every((person) => person.real === false && person.age >= 25 && person.age < 70)).toBe(true);
      expect(invented).toEqual(inventedPeople("seed", post, year));
    }));
    expect(postsFor(1976)).not.toContain("aero");
  });

  it("knows who led the technical side of nearly every team, and says how much it does not know", () => {
    [1988, 2005, 2024].forEach((year) => {
      const teams = Object.keys(createCareer(context, { year, teamId: "ferrari", seed: "cover" }).world.teams);
      expect(teams.filter((id) => incumbentOf(id, year, "technical")).length / teams.length).toBeGreaterThan(0.85);
      const { known, of } = coverageOf(year, teams);
      expect(known).toBeLessThan(of);
      expect(known / of).toBeGreaterThan(0.3);
    });
  });
});

describe("the market (RF-STF-04, RF-STF-08)", () => {
  it("starts with the real people of the team, and the save holds them (RNF-06)", () => {
    const career = career2024();
    expect(career.staff.technical).toMatchObject({ real: true, name: "Dan Fallows" });
    expect(career.staff.commercial.real).toBe(false);
    expect(validateCareer(JSON.parse(JSON.stringify(career))).staff).toEqual(career.staff);
    expect(startingStaff({ prestige: 0.5, year: 2024, seed: "own", headquarters: "gb", teamId: null }).technical.real).toBe(false);
  });

  it("a real person takes a fair figure, turns a low one down and stops listening", () => {
    const career = career2024();
    const person = candidatesFor(career, "technical").find((entry) => entry.real && !askOf(career, entry).blocked);
    const ask = askOf(career, person);
    const offer = (salary) => offerReal(career, { id: person.id, post: "technical", salary, years: ask.years });
    expect(offer(ask.salary * 0.5)).toEqual({ error: "low", left: 2 });
    expect(offer(NaN).error).toBe("invalid");
    const before = career.finances.balance;
    expect(offer(ask.salary).ok).toBe(true);
    expect(career.finances.balance).toBeLessThan(before);
    expect(pendingFor(career, "technical")?.person.id || career.staff.technical.id).toBe(person.id);

    const other = career2024();
    const low = () => offerReal(other, { id: person.id, post: "technical", salary: 1000, years: 1 });
    [low(), low(), low()].forEach((answer) => expect(answer.error).toBe("low"));
    expect(low().error).toBe("closed");
  });

  it("nobody leaves their own team, and the shortlist has an end", () => {
    const career = career2024();
    const boss = postsFor(2024).flatMap((post) => candidatesFor(career, post)).find((person) => person.boss);
    if (boss) expect(askOf(career, boss).blocked).toBe("boss");
    const list = candidatesFor(career, "aero").slice(0, SHORTLIST + 1).map((person) => toggleShortlist(career, { id: person.id, post: "aero" }));
    expect(list[SHORTLIST]).toEqual({ error: "full" });
    expect(shortlistOf(career)).toHaveLength(SHORTLIST);
    expect(validateCareer(JSON.parse(JSON.stringify(career))).gestion.staff.shortlist).toHaveLength(SHORTLIST);
  });

  it("sits down to talk with real people as with drivers, unless they could not see out the next season (RF-INB-04, RF-HIS-00)", () => {
    const career = career2024();
    const person = candidatesFor(career, "technical").find((entry) => entry.real && !askOf(career, entry).blocked);
    expect(dealError(career, { type: "staff_deal", actor: `staff:${person.id}` })).toBeNull();
    expect(openDeal(career, { type: "staff_deal", actor: `staff:${person.id}` }).deal).toBeDefined();
    expect(isReal(career, `staff:${person.id}`)).toBe(true);
    Object.entries(availability.until).forEach(([id, until]) => expect([id, staysAround(id, until)]).toEqual([id, false]));
  });

  it("covers the post of somebody who no longer works, with nothing else said (RF-HIS-00)", () => {
    const career = career2024();
    career.staff.technical = { ...career.staff.technical, id: "p-dino-toso", name: "x", real: true };
    staffNewSeason(career);
    expect(career.staff.technical.interim).toBe(true);
    expect(career.inbox.some((mail) => mail.kind === "staff-gone")).toBe(true);
  });
});
