/**
 * Helmet design files (data/helmets/designs-*.json): shape and the rules a JSON
 * schema cannot express (RF-3D-02, RF-3D-05, RF-3D-06, RNF-07, SRS §6, SRS §7.3).
 * Contract: docs/manager/helmets/DESIGN-SCHEMA.md.
 *
 *   - Shape: engine/packs/schema/helmet-designs.schema.json (Ajv, strict).
 *   - Every driverId is in data/helmets/drivers-1980.json and listed once.
 *   - Design ids are "<driverId>-<n>" and unique; from <= to.
 *   - Season designs (no "race") do not overlap. Two may share a year only when the
 *     later one starts mid-season with "fromRace" (the earlier ends that year).
 *   - Season designs cover every season the driver raced (gaps between seasons need
 *     no design).
 *   - A one-off ("race") has from = to, falls in a season the driver raced and is
 *     unique per (year, race); "race"/"fromRace" are grandPrixIds of that year's
 *     calendar when the season pack exists.
 */

import Ajv from "ajv";
import schema from "./schema/helmet-designs.schema.json";

let compiled = null;
const schemaValidator = () => {
  if (!compiled) compiled = new Ajv({ allErrors: true, strict: true }).compile(schema);
  return compiled;
};

/** Ajv errors as "path message" strings. */
export function schemaErrors(file) {
  const validate = schemaValidator();
  if (validate(file)) return [];
  return validate.errors.map((error) => `${error.instancePath || "/"} ${error.message}`);
}

/**
 * Semantic checks. `workList` is data/helmets/drivers-1980.json; `calendars` maps a
 * year to the grandPrixIds of its season pack (years without a pack are skipped).
 * `requireCoverage` false lets a partial file through (work in progress).
 */
export function ruleErrors(file, { workList, calendars = {}, requireCoverage = true } = {}) {
  const errors = [];
  const known = new Map((workList?.drivers || []).map((driver) => [driver.driverId, driver]));
  const seenDrivers = new Set();
  const seenIds = new Set();
  (file.drivers || []).forEach((driver) => {
    const where = driver.driverId;
    if (seenDrivers.has(where)) errors.push(`${where}: driver listed twice`);
    seenDrivers.add(where);
    const listed = known.get(where);
    if (workList && !listed) errors.push(`${where}: not in drivers-1980.json`);
    const raced = listed ? Object.keys(listed.seasons).map(Number) : [];
    const calendarHas = (year, gp) => !calendars[year] || calendars[year].includes(gp);

    driver.designs.forEach((design) => {
      if (seenIds.has(design.id)) errors.push(`${design.id}: duplicate id`);
      seenIds.add(design.id);
      if (!design.id.startsWith(`${where}-`) || !/^\d+$/.test(design.id.slice(where.length + 1))) {
        errors.push(`${design.id}: id must be "${where}-<n>"`);
      }
      if (design.from > design.to) errors.push(`${design.id}: from > to`);
      if (design.race) {
        if (design.from !== design.to) errors.push(`${design.id}: a race design needs from = to`);
        if (listed && !raced.includes(design.from)) errors.push(`${design.id}: ${design.from} is not a season raced`);
        if (!calendarHas(design.from, design.race)) errors.push(`${design.id}: ${design.race} not in the ${design.from} calendar`);
      }
      if (design.fromRace && !calendarHas(design.from, design.fromRace)) {
        errors.push(`${design.id}: ${design.fromRace} not in the ${design.from} calendar`);
      }
    });

    const oneOffs = new Set();
    driver.designs.filter((design) => design.race).forEach((design) => {
      const key = `${design.from}/${design.race}`;
      if (oneOffs.has(key)) errors.push(`${design.id}: second one-off for ${key}`);
      oneOffs.add(key);
    });

    const seasonal = driver.designs
      .filter((design) => !design.race)
      .sort((a, b) => a.from - b.from || (a.fromRace ? 1 : 0) - (b.fromRace ? 1 : 0));
    seasonal.forEach((design, index) => {
      const previous = seasonal[index - 1];
      if (!previous) {
        if (design.fromRace) errors.push(`${design.id}: first design cannot start with fromRace`);
        return;
      }
      if (design.from > previous.to) return;
      const handOver = design.from === previous.to && design.fromRace && previous.from <= design.from;
      if (!handOver) errors.push(`${design.id}: overlaps ${previous.id}`);
    });
    if (requireCoverage && listed) {
      raced.forEach((year) => {
        if (!seasonal.some((design) => design.from <= year && year <= design.to)) {
          errors.push(`${where}: season ${year} has no design`);
        }
      });
    }
  });
  return errors;
}

/** Schema first; rules only when the shape is right. */
export function validateHelmetDesigns(file, options) {
  const shape = schemaErrors(file);
  return shape.length ? shape : ruleErrors(file, options);
}

/** Season design for (year, grandPrixId): a one-off wins, then the season design live at that race. */
export function designFor(driver, year, grandPrixId, roundOf = () => 0) {
  const oneOff = driver.designs.find((design) => design.race && design.from === year && design.race === grandPrixId);
  if (oneOff) return oneOff;
  const live = driver.designs.filter((design) => !design.race && design.from <= year && year <= design.to);
  if (live.length <= 1) return live[0] || null;
  const round = roundOf(year, grandPrixId);
  const later = live.find((design) => design.fromRace && design.from === year);
  const earlier = live.find((design) => design !== later);
  if (!later) return earlier;
  return round >= roundOf(year, later.fromRace) ? later : earlier;
}
