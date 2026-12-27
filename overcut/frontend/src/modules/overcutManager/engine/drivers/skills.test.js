/**
 * RF-STF-02 / RF-STF-03: the twelve driver attributes, derived from f1db for every pack, and
 * what they do in both race modes (RF-SIM-07, RF-SIM-09, RF-SIM-13, RF-CMD-01; SIM-FISICA WP4,
 * WP8). Balance in data/balance/driver-attributes.json (RNF-07, schema checked here).
 */

import Ajv from "ajv";
import schema from "../packs/schema/driver-attributes.schema.json";
import BALANCE from "../../data/balance/driver-attributes.json";
import { fallbackBootstrap } from "../../../overcutTrayectoria/data/fallbackBootstrap";
import { createStream } from "../../../overcutTrayectoria/engine/rng";
import { reference } from "../../data/reference";
import { createCareer, createContext, createWeekendRace, runPractice, runQualifyingSession, weekendRaceArgs, MANAGER_VERSION } from "../career";
import { validateCareer } from "../save";
import { loadSeasonPack, seasonPackYears } from "../packs/seasonPacks";
import { passChanceOf, rivalCalls, runToFinish } from "../race";
import { createStepRace, runStepToFinish, snapshot, stepFor } from "../sim";
import {
  SKILL_KEYS, aiDefenceStyleOf, contactFactorOf, coverChanceOf, cornerNoiseSigmaOf, ensureSkills, mistakeFactorOf, passSkillTerm, raceFormOf, skillsFromLegacy,
  startSkillTime, triggerFactorOf, volatilityFactorOf, wearSkillOf,
} from "./skills";

const CENTRE = BALANCE.derivation.scale.centre;

let packs = {};
let context = null;
beforeAll(async () => {
  const loaded = await Promise.all(seasonPackYears().map((year) => loadSeasonPack(year)));
  packs = Object.fromEntries(loaded.map(({ pack }) => [pack.year, pack]));
  context = createContext(fallbackBootstrap, reference, packs);
});

const at = (value) => ({ skills: Object.fromEntries(SKILL_KEYS.map((key) => [key, value])) });
/** An attribute value `z` standard deviations from the era's mean driver. */
const zs = (z) => CENTRE + z * BALANCE.derivation.scale.perSd;
const withSkill = (key, value) => ({ skills: { ...at(CENTRE).skills, [key]: value } });

/** Pearson correlation. */
const corr = (xs, ys) => {
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let k = 0; k < n; k += 1) {
    sxy += (xs[k] - mx) * (ys[k] - my);
    sxx += (xs[k] - mx) ** 2;
    syy += (ys[k] - my) ** 2;
  }
  return sxy / Math.sqrt(sxx * syy);
};

describe("RNF-07 · driver-attributes.json", () => {
  it("matches its schema", () => {
    const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
    expect(validate(BALANCE) || validate.errors).toBe(true);
  });

  it("carries the real pass targets of f1db for every era and the form fitted to them", () => {
    const eras = BALANCE.derivation.passEras.map(([from, to]) => `${from}-${to}`);
    eras.forEach((era) => expect(BALANCE.measured.passes.some((row) => row.era === era && row.circuitType === "RACE")).toBe(true));
    seasonPackYears().forEach((year) => expect(BALANCE.effects.form.byEra.some((row) => year >= row.from && year <= row.to)).toBe(true));
  });
});

describe("RF-STF-03 · attributes derived from f1db in every pack", () => {
  it("every driver who started a race has the twelve, on the scale, with the method named", () => {
    Object.values(packs).forEach((pack) => {
      expect(pack.ratings.skillsMethod).toBe("v2-f1db-attributes-level");
      pack.ratings.drivers
        .filter((row) => row.starts > 0)
        .forEach((row) => {
          expect(Object.keys(row.skills).sort()).toEqual([...SKILL_KEYS].sort());
          SKILL_KEYS.forEach((key) => {
            expect(row.skills[key]).toBeGreaterThanOrEqual(BALANCE.derivation.scale.min);
            expect(row.skills[key]).toBeLessThanOrEqual(BALANCE.derivation.scale.max);
          });
        });
    });
  });

  it("follow the real results: team-mate pace, solo crashes, titles", () => {
    const pace = [];
    const gap = [];
    const extraction = [];
    const control = [];
    const crashes = [];
    const commercial = [];
    const wins = [];
    Object.values(packs).forEach((pack) => {
      pack.ratings.drivers.forEach((row) => {
        if (!row.skills || row.starts < 10) return;
        if (row.medianGapToTeammatePct !== null) {
          pace.push((row.skills.cornering + row.skills.braking) / 2);
          gap.push(row.medianGapToTeammatePct);
          extraction.push(row.model.extractionPct);
        }
        const solo = pack.realResults.filter((r) => r.driverId === row.driverId && ["Accident", "Spun off", "Spin"].includes(r.retired)).length;
        control.push(row.skills.control);
        crashes.push(solo / row.starts);
        commercial.push(row.skills.commercialValue);
        wins.push(row.wins);
      });
    });
    // Quicker than the car in qualifying (the team-mate's own level counted) = better cornering and braking;
    // the bare gap to the team-mate says less, because it does not know who the team-mate is.
    expect(corr(pace, extraction)).toBeGreaterThan(0.6);
    expect(corr(pace, gap)).toBeLessThan(-0.35);
    // More solo accidents = less control.
    expect(corr(control, crashes)).toBeLessThan(-0.3);
    // Winners are worth more.
    expect(corr(commercial, wins)).toBeGreaterThan(0.3);
  });

  it("the world's drivers carry them (pack) and a driver the pack does not know gets them from his profile", () => {
    const career = createCareer(context, { year: 2012, teamId: "williams", seed: "skills" });
    const alonso = career.world.drivers["fernando-alonso"];
    const row = packs[2012].ratings.drivers.find((entry) => entry.driverId === "fernando-alonso");
    expect(alonso.skills).toEqual(row.skills);
    Object.values(career.world.drivers).forEach((driver) => expect(Object.keys(driver.skills).sort()).toEqual([...SKILL_KEYS].sort()));
    // Legacy: the profile, not the level - a racer whose racecraft is above his own mean overtakes better.
    const legacy = skillsFromLegacy({ pace: 80, qualifying: 80, racecraft: 90, consistency: 70, wet: 80, technical: 80 }, { talent: 85, rating: 80 });
    expect(legacy.overtaking).toBeGreaterThan(CENTRE);
    expect(legacy.control).toBeLessThan(CENTRE);
    const flat = skillsFromLegacy({ pace: 90, qualifying: 90, racecraft: 90, consistency: 90, wet: 90, technical: 90 });
    expect(flat.overtaking).toBe(CENTRE);
  });
});

describe("RNF-06 · save migration v7 -> v8", () => {
  it("moves the twelve to the overall rating's scale with the same z, and leaves the rating", () => {
    const { previousScale, scale } = BALANCE.derivation;
    const saved = JSON.parse(JSON.stringify(createCareer(context, { year: 2012, teamId: "williams", seed: "v7" })));
    saved.v = 7;
    const alonso = saved.world.drivers["fernando-alonso"];
    alonso.skills.overtaking = previousScale.centre + 1.5 * previousScale.perSd;
    alonso.skills.starts = previousScale.centre;
    const { rating } = alonso;
    const after = validateCareer(saved).world.drivers["fernando-alonso"];
    expect(after.skills.overtaking).toBeCloseTo(scale.centre + 1.5 * scale.perSd, 1);
    expect(after.skills.starts).toBe(scale.centre);
    expect(after.rating).toBe(rating);
  });
});

describe("RNF-06 · save migration v4 -> v5", () => {
  it("gives every driver of an old save the twelve without moving his rating", () => {
    const career = createCareer(context, { year: 2008, teamId: "williams", seed: "v4" });
    const saved = JSON.parse(JSON.stringify(career));
    saved.v = 4;
    Object.values(saved.world.drivers).forEach((driver) => delete driver.skills);
    const ratings = Object.fromEntries(Object.values(saved.world.drivers).map((driver) => [driver.id, driver.rating]));
    const loaded = validateCareer(saved);
    expect(MANAGER_VERSION).toBe(10);
    expect(loaded.v).toBe(MANAGER_VERSION);
    Object.values(loaded.world.drivers).forEach((driver) => {
      expect(Object.keys(driver.skills).sort()).toEqual([...SKILL_KEYS].sort());
      expect(driver.rating).toBe(ratings[driver.id]);
    });
    // Idempotent: a driver who has them keeps them.
    const one = { ...Object.values(loaded.world.drivers)[0] };
    const before = { ...one.skills };
    expect(ensureSkills(one).skills).toEqual(before);
  });
});

describe("RF-STF-02 · what each attribute does", () => {
  it("overtaking, defending, braking and aggression move the pass chance (both modes)", () => {
    const chance = (attacker, defender) => passChanceOf({ delta: 0.4, skill: passSkillTerm(attacker, defender) });
    expect(chance(withSkill("overtaking", zs(1.5)), at(CENTRE))).toBeGreaterThan(chance(at(CENTRE), at(CENTRE)));
    expect(chance(at(CENTRE), withSkill("defending", zs(1.5)))).toBeLessThan(chance(at(CENTRE), at(CENTRE)));
    expect(chance(withSkill("aggression", zs(1.5)), at(CENTRE))).toBeGreaterThan(chance(at(CENTRE), at(CENTRE)));
    expect(passSkillTerm(at(CENTRE), at(CENTRE))).toBe(0);
    // The squeeze: an aggressive attacker touches more.
    expect(contactFactorOf(withSkill("aggression", zs(2.0)), at(CENTRE))).toBeGreaterThan(contactFactorOf(at(CENTRE), at(CENTRE)));
  });

  it("control, adaptability, accuracy, smoothness and starts shape mistakes, scatter, wear and the launch", () => {
    expect(mistakeFactorOf(withSkill("control", zs(1.5)))).toBeLessThan(mistakeFactorOf(withSkill("control", zs(-1.5))));
    // At the mean driver the old field-mean factor (consistency 69.4): rates calibrated against f1db do not move.
    expect(mistakeFactorOf(at(CENTRE))).toBeCloseTo(BALANCE.effects.mistake.base, 6);
    expect(mistakeFactorOf(withSkill("adaptability", zs(1.5)), 0.6)).toBeLessThan(mistakeFactorOf(withSkill("adaptability", zs(-1.5)), 0.6));
    expect(mistakeFactorOf(withSkill("adaptability", zs(1.5)), 0)).toBe(mistakeFactorOf(withSkill("adaptability", zs(-1.5)), 0));
    expect(volatilityFactorOf(withSkill("accuracy", zs(1.5)))).toBeLessThan(volatilityFactorOf(withSkill("accuracy", zs(-1.5))));
    expect(cornerNoiseSigmaOf(withSkill("accuracy", zs(1.5)))).toBeLessThan(cornerNoiseSigmaOf(withSkill("accuracy", zs(-1.5))));
    expect(wearSkillOf(withSkill("smoothness", zs(1.5)))).toBeLessThan(1);
    expect(wearSkillOf(withSkill("smoothness", zs(-1.5)))).toBeGreaterThan(1);
    expect(startSkillTime(withSkill("starts", zs(1.5)))).toBeGreaterThan(startSkillTime(withSkill("starts", zs(-1.5))));
    // Race-day form: zero mean, narrower for an adaptable driver.
    const draws = (car) => {
      const stream = createStream("form-test");
      return Array.from({ length: 4000 }, () => raceFormOf(car, 1988, stream));
    };
    const sd = (values) => Math.sqrt(values.reduce((s, v) => s + v * v, 0) / values.length);
    const mean = draws(at(CENTRE)).reduce((s, v) => s + v, 0) / 4000;
    expect(Math.abs(mean)).toBeLessThan(0.0005);
    expect(sd(draws(withSkill("adaptability", zs(2.0))))).toBeLessThan(sd(draws(withSkill("adaptability", zs(-2.0)))));
  });

  it("aggression widens the attack gap; the defence style follows defending and aggression", () => {
    expect(triggerFactorOf(withSkill("aggression", zs(2.0)))).toBeGreaterThan(1);
    expect(triggerFactorOf(withSkill("aggression", zs(-2.0)))).toBeLessThan(1);
    expect(aiDefenceStyleOf({ skills: { ...at(CENTRE).skills, defending: zs(1.8), aggression: zs(1.8) } })).toBe("block");
    expect(aiDefenceStyleOf(withSkill("aggression", zs(-1.5)))).toBe("holdRacingLine");
    expect(aiDefenceStyleOf(at(CENTRE))).toBe("holdCarBehind");
    expect(coverChanceOf(at(CENTRE), "block")).toBeGreaterThan(coverChanceOf(at(CENTRE), "holdCarBehind"));
    expect(coverChanceOf(at(CENTRE), "holdRacingLine")).toBeLessThan(coverChanceOf(at(CENTRE), "holdCarBehind"));
  });
});

const raceOf = (year, teamId, seed) => {
  const career = createCareer(context, { year, teamId, seed });
  runPractice(career, {});
  runQualifyingSession(career, {});
  return career;
};

describe("RF-SIM-13 · the rival pit wall uses them", () => {
  it("every car races with its driver's skills, AI defence styles and a race-day form, the same for both modes", () => {
    const career = raceOf(2012, "williams", "ai-1");
    const quick = createWeekendRace(career);
    const step = createStepRace(weekendRaceArgs(career));
    quick.cars.forEach((car, k) => {
      expect(car.skills.overtaking).toBeDefined();
      expect(Number.isFinite(car.form)).toBe(true);
      expect(step.cars[k].form).toBe(car.form);
      expect(step.cars[k].defence).toBe(car.defence);
    });
    quick.cars.filter((car) => car.isUser).forEach((car) => expect(car.defence).toBe("holdCarBehind"));
  });

  it("an AI driver stuck behind a car it cannot pass drops back into clean air", () => {
    const career = raceOf(2012, "williams", "ai-2");
    const state = createWeekendRace(career);
    // Two rival cars running one behind the other (their real places: re-numbering them would leave another car on
    // the same place, and carAheadOf could find that one - DRV-ML moved the grid this test used to rely on).
    const rivals = state.cars.filter((entry) => !entry.isUser).sort((a, b) => a.position - b.position);
    const k = rivals.findIndex((entry, i) => i >= 3 && rivals[i + 1] && rivals[i + 1].position === entry.position + 1);
    const [ahead, car] = [rivals[k], rivals[k + 1]];
    car.gapAhead = 0.5;
    car.gapBehind = 3;
    car.expected = 90;
    ahead.expected = 90;
    car.skills = { ...car.skills, aggression: zs(0.0) };
    for (let lap = 10; lap < 10 + BALANCE.effects.ai.stuckLaps + 1; lap += 1) rivalCalls(state, car, lap);
    expect(car.mode).toBe(BALANCE.effects.ai.cleanAirMode);
    // With the pace to pass it keeps attacking.
    ahead.expected = 90 + BALANCE.effects.ai.paceEdge + 0.3;
    rivalCalls(state, car, 20);
    expect(car.mode).not.toBe(BALANCE.effects.ai.cleanAirMode);
  });

  it("team orders only where the rules allow them (banned 2003-2010)", () => {
    const orders = (year, teamId) => {
      let swaps = 0;
      let calls = 0;
      for (let s = 0; s < 6; s += 1) {
        const state = createWeekendRace(raceOf(year, teamId, `orders-${year}-${s}`));
        runToFinish(state);
        swaps += state.events.filter((event) => event.type === "swap").length;
        calls += Object.keys(state.aiOrders || {}).length;
      }
      return { swaps, calls };
    };
    const banned = orders(2005, "minardi");
    expect(banned.swaps).toBe(0);
    expect(banned.calls).toBe(0);
    const legal = orders(2012, "hrt");
    expect(legal.calls).toBeGreaterThan(0);
  });
});

describe("WP4 / WP8 · the step mode's duel and the driver's lap", () => {
  const career = () => raceOf(2012, "williams", "duel");

  it("duels cover the inside or not, go round the outside, and the view sees the lateral state", () => {
    const state = createStepRace(weekendRaceArgs(career()));
    const lanes = new Set();
    for (let t = 0; t < 2400; t += 4) {
      stepFor(state, 4);
      snapshot(state).forEach((car) => lanes.add(car.lane));
      if (state.finished) break;
    }
    runStepToFinish(state);
    const duels = state.duels.filter((duel) => duel.line);
    expect(duels.some((duel) => duel.covered && duel.line === "outside")).toBe(true);
    expect(duels.some((duel) => !duel.covered && duel.line === "inside")).toBe(true);
    // OVT-2 (OVERTAKE-AI §5.3): the defender may cover the side it reads (defSide); the attacker takes the other one.
    // OVERTAKE-AI §3.1 A2 on the road (08/12/2026): a dive is made from where the attacker already is (`dive` rows), not
    // from the side the defender left.
    expect(duels.filter((duel) => !duel.dive).every((duel) => (duel.covered ? duel.line === (duel.defSide === "outside" ? "inside" : "outside") : duel.line === "inside"))).toBe(true);
    ["racing", "defend"].forEach((lane) => expect(lanes.has(lane)).toBe(true));
    expect(lanes.has("attack-inside") || lanes.has("attack-outside")).toBe(true);
  });

  it("is deterministic with the drivers in it (RF-SIM-15, RNF-05)", () => {
    const run = () => {
      const state = createStepRace(weekendRaceArgs(career()));
      runStepToFinish(state);
      return JSON.stringify(state.cars.map((car) => [car.id, car.time, car.history.length])) + JSON.stringify(state.duels.length);
    };
    expect(run()).toBe(run());
  });
});
