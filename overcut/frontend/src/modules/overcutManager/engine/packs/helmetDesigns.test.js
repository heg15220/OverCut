/**
 * Helmet design files (RF-3D-02, RF-3D-05, RF-3D-06, RNF-07, SRS §6, SRS §7.3):
 * every data/helmets/designs-*.json passes helmet-designs.schema.json and the rules of
 * docs/manager/helmets/DESIGN-SCHEMA.md (no overlaps, every raced season covered,
 * one-offs and mid-season changes on real Grands Prix of that year).
 */

import fs from "fs";
import path from "path";
import workList from "../../data/helmets/drivers-1980.json";
import sample from "../../three/assets/__fixtures__/helmet-designs-sample.json";
import { designFor, ruleErrors, schemaErrors, validateHelmetDesigns } from "./helmetDesigns";
import { designIndexOf, pickDesign } from "../../three/assets/helmetPick";

const HELMETS = path.join(__dirname, "../../data/helmets");
const SEASONS = path.join(__dirname, "../../data/seasons");

const packs = fs.readdirSync(SEASONS)
  .filter((name) => /^\d{4}\.json$/.test(name))
  .map((name) => JSON.parse(fs.readFileSync(path.join(SEASONS, name), "utf8")));
const calendars = Object.fromEntries(packs.map((pack) => [pack.year, pack.calendar.map((race) => race.grandPrixId)]));
const roundOf = (year, gp) => (calendars[year] || []).indexOf(gp) + 1;

const designFiles = fs.readdirSync(HELMETS).filter((name) => /^designs-\d{4}-\d{4}\.json$/.test(name));

describe("helmet design files", () => {
  it("finds the era files and every driver of drivers-1980.json once (the sample is a test fixture)", () => {
    expect(designFiles).not.toContain("designs-sample.json");
    expect(designFiles.length).toBeGreaterThanOrEqual(5);
    const owner = new Map();
    designFiles.forEach((name) => {
      const file = JSON.parse(fs.readFileSync(path.join(HELMETS, name), "utf8"));
      file.drivers.forEach((driver) => {
        expect([driver.driverId, owner.get(driver.driverId)]).toEqual([driver.driverId, undefined]);
        owner.set(driver.driverId, name);
      });
    });
    expect(workList.drivers.filter((driver) => !owner.has(driver.driverId)).map((driver) => driver.driverId)).toEqual([]);
  });

  it.each(designFiles)("%s passes the schema and the contract rules", (name) => {
    const file = JSON.parse(fs.readFileSync(path.join(HELMETS, name), "utf8"));
    expect(validateHelmetDesigns(file, { workList, calendars })).toEqual([]);
  });

  it("drivers of a file have their first season inside its range", () => {
    designFiles.forEach((name) => {
      const file = JSON.parse(fs.readFileSync(path.join(HELMETS, name), "utf8"));
      const [from, to] = file.range;
      file.drivers.forEach((driver) => {
        const listed = workList.drivers.find((entry) => entry.driverId === driver.driverId);
        expect(listed && listed.first >= from && listed.first <= to).toBe(true);
      });
    });
  });
});

describe("helmet ids match the season packs (the view picks by the pack's driverId)", () => {
  const index = designIndexOf(designFiles.map((name) => JSON.parse(fs.readFileSync(path.join(HELMETS, name), "utf8"))));
  const modern = packs.filter((pack) => pack.year >= 1980);

  it("every driver of a 1980+ pack is in drivers-1980.json directly or through its indexed design", () => {
    const listed = new Set(workList.drivers.map((driver) => driver.driverId));
    const missing = modern.flatMap((pack) =>
      [...new Set(pack.entries.map((entry) => entry.driverId))].filter((id) => !listed.has(index.get(id)?.driverId)).map((id) => `${pack.year} ${id}`));
    expect(missing).toEqual([]);
  });

  it("no (pack driver, Grand Prix) falls back to team colours", () => {
    const fallbacks = [];
    modern.forEach((pack) => {
      const calendar = calendars[pack.year];
      pack.entries.forEach((entry) => {
        const { match } = pickDesign({ driverId: entry.driverId, year: pack.year, round: entry.round, calendar }, index);
        if (match === "fallback") fallbacks.push(`${pack.year} r${entry.round} ${entry.driverId}`);
      });
    });
    expect([...new Set(fallbacks)]).toEqual([]);
  });
});

describe("contract rules", () => {
  const clone = () => JSON.parse(JSON.stringify(sample));
  const senna = (file) => file.drivers.find((driver) => driver.driverId === "ayrton-senna");

  it("rejects an extra key, a lower-case colour and an unknown layer type", () => {
    const file = clone();
    senna(file).designs[0].helmetBrand = "x";
    senna(file).designs[0].base = "#f6c800";
    senna(file).designs[0].layers[0].type = "logo";
    expect(schemaErrors(file).length).toBeGreaterThanOrEqual(3);
  });

  it("needs a source unless the design is a declared fallback, and a fallback is NV", () => {
    const file = clone();
    senna(file).designs[1].sources = [];
    expect(schemaErrors(file).length).toBeGreaterThan(0);
    senna(file).designs[1].fallback = true;
    expect(schemaErrors(file).length).toBeGreaterThan(0);
    senna(file).designs[1].confidence = "NV";
    expect(schemaErrors(file)).toEqual([]);
  });

  it("flags overlaps and uncovered seasons", () => {
    const file = clone();
    senna(file).designs[1].from = 1993;
    expect(ruleErrors(file, { workList, calendars }).join()).toMatch(/overlaps/);
    senna(file).designs[1].from = 1995;
    senna(file).designs[1].to = 1995;
    expect(ruleErrors(file, { workList, calendars }).join()).toMatch(/season 1994 has no design/);
  });

  it("checks one-offs and mid-season changes against the season pack calendar", () => {
    const file = clone();
    const msc = file.drivers.find((driver) => driver.driverId === "michael-schumacher");
    msc.designs.find((design) => design.fromRace).fromRace = "atlantis";
    expect(ruleErrors(file, { workList, calendars }).join()).toMatch(/atlantis not in the 2000 calendar/);
  });

  it("picks the design live at a race: one-off, then the mid-season change", () => {
    const msc = sample.drivers.find((driver) => driver.driverId === "michael-schumacher");
    expect(designFor(msc, 2000, "brazil", roundOf).id).toBe("michael-schumacher-1");
    expect(designFor(msc, 2000, "monaco", roundOf).id).toBe("michael-schumacher-2");
    expect(designFor(msc, 2011, "belgium", roundOf).id).toBe("michael-schumacher-5");
    expect(designFor(msc, 2011, "italy", roundOf).id).toBe("michael-schumacher-4");
  });
});
