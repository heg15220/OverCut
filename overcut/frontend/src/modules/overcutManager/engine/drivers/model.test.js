/**
 * DRV-ML (docs/manager/QUALI-DRIVERS.md; RF-STF-02, RF-STF-03, RF-SIM-02, RNF-05, RNF-07): the trained driver
 * model in the packs and in the engine. The model itself (driver_model.py) is validated offline
 * (docs/manager/validation/driver-model/report.md); here: its records in every pack, the rating the game takes
 * from them, and how the extraction enters the pace without moving the field's mean.
 */

import Ajv from "ajv";
import schema from "../packs/schema/driver-model.schema.json";
import BALANCE from "../../data/balance/driver-model.json";
import { fallbackBootstrap } from "../../../overcutTrayectoria/data/fallbackBootstrap";
import { eraProfileFor } from "../../../overcutTrayectoria/engine/eras";
import { WEATHER } from "../../../overcutTrayectoria/engine/weather";
import { reference } from "../../data/reference";
import { createCareer, createContext, entrantsFor } from "../career";
import { fieldMomentsOf } from "../race";
import { loadSeasonPack, seasonPackYears } from "../packs/seasonPacks";
import { buildPackWorld } from "../packs/packWorld";
import { driverPaceShiftOf, extractionMomentsOf, ratingFromModel, tierOf } from "./model";

let packs = {};
beforeAll(async () => {
  const loaded = await Promise.all(seasonPackYears().map((year) => loadSeasonPack(year)));
  packs = Object.fromEntries(loaded.map(({ pack }) => [pack.year, pack]));
});

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

describe("driver-model.json (RNF-07)", () => {
  test("matches its schema", () => {
    const validate = new Ajv({ allErrors: true, strict: true }).compile(schema);
    expect(validate(BALANCE) ? [] : validate.errors).toEqual([]);
  });

  test("tiers run from the top down", () => {
    const froms = BALANCE.tiers.map((tier) => tier.from);
    expect([...froms].sort((a, b) => b - a)).toEqual(froms);
    expect(froms[froms.length - 1]).toBe(0);
  });
});

describe("the model in every pack (RF-STF-03)", () => {
  test("every driver who started has a record; the media is centred on the season", () => {
    Object.values(packs).forEach((pack) => {
      expect(pack.packVersion).toBe("2.2.0");
      expect(pack.ratings.modelMethod).toBe("v1-team-mate-effects");
      const rated = pack.ratings.drivers.filter((rating) => rating.starts > 0);
      rated.forEach((rating) => {
        expect(rating.model).toBeTruthy();
        expect(rating.model.tier).toBe(tierOf(rating.model.media));
      });
      // The season's field (weighted by starts) averages the scale's centre and zero extraction.
      const regular = rated.filter((rating) => rating.model.starts >= 5);
      expect(Math.abs(mean(regular.map((rating) => rating.model.media)) - BALANCE.media.centre)).toBeLessThan(2.5);
      expect(Math.abs(mean(regular.map((rating) => rating.model.extractionPct)))).toBeLessThan(0.25);
    });
  });

  test("the model separates known team-mates", () => {
    const of = (year, id) => packs[year].ratings.drivers.find((rating) => rating.driverId === id).model;
    expect(of(1988, "ayrton-senna").media).toBeGreaterThan(of(1988, "alain-prost").media);
    expect(of(2023, "max-verstappen").media).toBeGreaterThan(of(2023, "sergio-perez").media);
    expect(of(2023, "max-verstappen").extractionPct).toBeGreaterThan(of(2023, "sergio-perez").extractionPct);
    expect(of(1995, "michael-schumacher").tier).toBe("elite");
  });
});

describe("the game's rating and the pace (RF-SIM-02)", () => {
  test("a pack driver's rating is the model's media, and he carries the record", () => {
    const pack = packs[2012];
    const world = buildPackWorld({ pack, bootstrap: fallbackBootstrap, reference, seed: "drv-ml" });
    const alonso = world.drivers["fernando-alonso"];
    const record = pack.ratings.drivers.find((rating) => rating.driverId === "fernando-alonso").model;
    expect(alonso.model.media).toBe(record.media);
    expect(alonso.model.year).toBe(2012);
    expect(ratingFromModel(record)).toBe(record.media);
    // The game's overall comes from attributes spread around the rating (Trayectoria's deriveAttributes).
    expect(Math.abs(alonso.rating - record.media)).toBeLessThan(6);
    expect(ratingFromModel(null)).toBeNull();
  });

  test("the extraction shift keeps the field's mean pace and orders team-mates by the model", () => {
    const context = createContext(fallbackBootstrap, reference, packs);
    const career = createCareer(context, { year: 2012, teamId: "mclaren", seed: "drv-ml" });
    const entrants = entrantsFor(career);
    expect(entrants.every((entrant) => entrant.extraction === null || Number.isFinite(entrant.extraction))).toBe(true);
    const moments = fieldMomentsOf(entrants);
    expect(moments.extraction.count).toBeGreaterThan(18);
    const era = eraProfileFor(2012);
    [WEATHER.DRY, WEATHER.WET].forEach((weather) => {
      const shifts = entrants.map((entrant) => driverPaceShiftOf({ entrant, era, weather, moments }));
      expect(Math.abs(mean(shifts))).toBeLessThan(1e-9);
    });
    // Without any extraction in the field (seasons without a pack), nothing changes.
    const bare = entrants.map((entrant) => ({ ...entrant, extraction: null }));
    const bareMoments = fieldMomentsOf(bare);
    expect(bareMoments.extraction).toBeNull();
    expect(bare.map((entrant) => driverPaceShiftOf({ entrant, era, weather: WEATHER.DRY, moments: bareMoments }))).toEqual(bare.map(() => 0));
    expect(extractionMomentsOf([])).toBeNull();
  });

  test("the extraction term is the measured share of the lap in pace points", () => {
    const era = eraProfileFor(2012);
    const moments = { car: { mean: 70, sd: 5 }, driver: { mean: 70, sd: 5 }, extraction: { mean: 0, count: 2 } };
    const a = driverPaceShiftOf({ entrant: { driverRating: 70, extraction: 0.3 }, era, weather: WEATHER.DRY, moments });
    const b = driverPaceShiftOf({ entrant: { driverRating: 70, extraction: -0.3 }, era, weather: WEATHER.DRY, moments });
    expect(a - b).toBeCloseTo((BALANCE.engine.extractionShare * 0.6) / BALANCE.engine.pctPerPacePoint, 9);
    // Bounded: a season with a tiny sample cannot run away.
    const huge = driverPaceShiftOf({ entrant: { driverRating: 70, extraction: 99 }, era, weather: WEATHER.DRY, moments });
    expect(huge).toBeCloseTo((BALANCE.engine.extractionShare * BALANCE.engine.maxExtractionPct) / BALANCE.engine.pctPerPacePoint, 9);
  });
});
