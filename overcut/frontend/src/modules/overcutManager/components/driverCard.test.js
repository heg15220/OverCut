/**
 * HUD-PIT HP-2 (docs/manager/HUD-PIT.md §3.6): the decisions panel - DriverCard.js, driverCardModel.js,
 * OrderPopover.js, Dots in "category" mode, hudLayout.cardOpenOf with layout.cards.foldIn, setBoost in the quick
 * mode's orders. RF-CMD-01, RF-CMD-02, RF-CMD-03, RF-CMD-04, RF-SIM-13, RNF-07, RNF-08, RNF-09, criterio 7.2.
 */

import React from "react";
import fs from "fs";
import path from "path";
import Ajv from "ajv";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import hudSchema from "../engine/packs/schema/hud.schema.json";
import HUD from "../data/balance/hud.json";
import RACE_ERAS from "../data/balance/race-eras.json";
import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../data/reference";
import { createContext, createCareer, runPractice, runQualifyingSession, weekendRaceArgs } from "../engine/career";
import { loadSeasonPack } from "../engine/packs/seasonPacks";
import { commandsFor, createRace, rulesOf, stepLap } from "../engine/race";
import { rulesFor } from "../engine/rules";
import { STAGES } from "../engine/sim/pitStop";
import { Dots } from "./Broadcast";
import DriverCard from "./DriverCard";
import { EffectBars } from "./OrderPopover";
import { energyGaugeOf } from "./energyModel";
import { cardOpenOf, foldKeyOf, freeShareOf, hudZonesOf, rectsOf } from "./hudLayout";
import {
  aeroChipOf, boostLevelsOf, boostOptions, columnsOf, createCardRadio, createGapTrend, effectOf, energyOptions, fuelOf, gapsOf, mirrorBattle, mixOptions, paceOptions, pitCardOf, pushGap, radioOf,
  sayOrder, segmentsOf, stateTitleOf, stopWindowOf, watchCalls,
} from "./driverCardModel";
import { BOOST, CARD_WORDS, cardWord } from "./texts";

jest.mock("../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => [];
  return { sourceTictactoeImages: resolve };
});

const source = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");
const PANEL = HUD.driverPanel;
const YEARS = Array.from({ length: 2026 - 1976 + 1 }, (_, index) => 1976 + index);

describe("HP-2 · data (RNF-07)", () => {
  it("hud.json validates with the card's keys, and the three columns keep the 40/30/30 split (§3.2 difference 1)", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    expect(ajv.validate(hudSchema, HUD)).toBe(true);
    expect(PANEL.compact.columns).toEqual(["tyrePace", "fuel", "energy"]);
    expect(PANEL.compact.widthPct).toEqual({ tyrePace: 40, fuel: 30, energy: 30 });
    expect(PANEL.stopWindow).toMatchObject({ source: "plan", halfLaps: 3, optimalLaps: 1, enabled: true });
    expect(PANEL.effects.levels).toBe(2);
    expect(HUD.layout.cards.foldIn).toEqual(["onboard", "replay"]);
  });

  it("the model and the popover hold no number of balance (thresholds and effects come from data)", () => {
    [source("driverCardModel.js"), source("OrderPopover.js")].forEach((code) => {
      const body = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
      expect(body).not.toMatch(/[^\w.]\d*\.\d+/);
    });
    // The view never decides when the wing may open: it reads the engine's flag (energyModel aero.eligible).
    expect(source("DriverCard.js")).not.toMatch(/drsOpen\(/);
  });
});

describe("HP-2 · model by era (§3.6 test 1, criterio 7.2: nothing outside its era)", () => {
  it("energy only with KERS / ERS / 2026, boost only for a turbo with levels, mixture only without refuelling, fuel to load only with it, wing chip only from 2011, VSC only from 2015", () => {
    YEARS.forEach((year) => {
      const rules = rulesFor(year);
      const system = rules.energy.system;
      const withBattery = { battery: system === "none" ? null : 100, turbo: false };
      const columns = columnsOf(rules, withBattery).map((column) => column.id);
      expect(columns.slice(0, 2)).toEqual(["tyrePace", "fuel"]);
      expect(columns.includes("energy")).toBe(system !== "none");
      expect(columns.includes("boost")).toBe(false);
      const turbo = { battery: null, turbo: true };
      const levels = commandsFor(rules, turbo).boost;
      expect(columnsOf(rules, turbo).some((column) => column.id === "boost")).toBe(levels.length > 0);
      // An atmospheric car never has the boost.
      expect(boostLevelsOf(rules, { turbo: false })).toEqual([]);
      const commands = commandsFor(rules);
      expect(commands.fuelMix.length > 0).toBe(!rules.refuelling);
      expect(fuelOf({ refuel: commands.pit.fuel, car: { fuel: 10 }, kgPerLap: 2, lapsLeft: 5 }).kind).toBe(rules.refuelling ? "load" : "delta");
      const chip = aeroChipOf(energyGaugeOf(rules, withBattery, {}).aero);
      if (year < 2011) expect(chip).toBeNull();
      else if (rules.activeAero) expect(chip.elements.map((element) => element.id)).toEqual(["front", "rear"]);
      else expect(chip.elements.map((element) => element.id)).toEqual(["rear"]);
      expect(Boolean(rules.raceControl.vsc)).toBe(year >= 2015);
    });
  });

  it("2009 without KERS has no energy column; with it, the lap's allowance", () => {
    const rules = rulesFor(2009);
    expect(columnsOf(rules, { battery: null }).map((column) => column.id)).toEqual(["tyrePace", "fuel"]);
    expect(columnsOf(rules, { battery: 100 }).find((column) => column.id === "energy").kind).toBe("allowance");
    expect(columnsOf(rulesFor(2016), { battery: 50 }).find((column) => column.id === "energy").kind).toBe("charge");
  });

  it("the boost from commandsFor(rules, car): 1985 turbo yes, atmospheric no; 1988 turbo cut by the pop-off valve; 1990 none (§3.6 test 6)", () => {
    expect(boostLevelsOf(rulesFor(1985), { turbo: true })).toEqual(["low", "race", "high"]);
    expect(boostLevelsOf(rulesFor(1985), { turbo: false })).toEqual([]);
    expect(boostLevelsOf(rulesFor(1988), { turbo: true })).toEqual(["low", "race"]);
    expect(boostLevelsOf(rulesFor(1988), { turbo: false })).toEqual([]);
    expect(boostLevelsOf(rulesFor(1990), { turbo: true })).toEqual([]);
    boostLevelsOf(rulesFor(1985), { turbo: true }).forEach((level) => expect(BOOST[level]).toBeDefined());
  });

  it("the wing chip reads the engine's flag only: off, available, open (2026: front and rear, closed under the SC)", () => {
    const drs = rulesFor(2016);
    expect(aeroChipOf(energyGaugeOf(drs, {}, { drsEligible: 0 }).aero).elements[0].state).toBe("off");
    expect(aeroChipOf(energyGaugeOf(drs, {}, { drsEligible: 1 }).aero).elements[0].state).toBe("available");
    expect(aeroChipOf(energyGaugeOf(drs, {}, { drsEligible: 1, wingOpen: 1 }).aero).elements[0].state).toBe("open");
    const active = rulesFor(2026);
    const sc = aeroChipOf(energyGaugeOf(active, {}, { aeroAvailable: 0, wingOpen: 0, frontWingOpen: 0 }).aero);
    expect(sc.elements.map((element) => element.state)).toEqual(["off", "off"]);
    const open = aeroChipOf(energyGaugeOf(active, {}, { aeroAvailable: 1, wingOpen: 1, frontWingOpen: 1 }).aero);
    expect(open.elements.map((element) => element.state)).toEqual(["open", "open"]);
  });
});

describe("HP-2 · the state title (§3.2 point 1, one case per predicate)", () => {
  const gap = PANEL.stateTitle.gapSec;
  it.each([
    ["pit", { inPit: true, pitPhase: "LIMITER" }],
    ["pit", { inPit: true, pitPhase: "STATIONARY", battle: "ATTACKING", gapAhead: 0.2 }],
    ["pitExit", { inPit: true, pitPhase: "EXIT_ROAD" }],
    ["pitExit", { lane: "pit-exit" }],
    ["sc", { sc: true, battle: "ATTACKING", gapAhead: 0.3 }],
    ["sc", { vsc: true }],
    ["attacking", { battle: "ATTACKING", gapAhead: gap / 2, gapBehind: gap / 2 }],
    ["defending", { battle: "DEFENDING", gapAhead: 3, gapBehind: gap / 2 }],
    ["train", { battle: "TRAIN", gapAhead: gap / 2, gapBehind: gap / 2 }],
    ["train", { gapAhead: gap / 2, gapBehind: gap / 2 }],
    ["inLap", { inLap: true, gapAhead: 4 }],
    ["running", { battle: "ATTACKING", gapAhead: gap * 2 }],
    ["running", {}],
  ])("%s", (key, input) => {
    expect(stateTitleOf(input).key).toBe(key);
  });

  it("the VSC says so", () => {
    expect(stateTitleOf({ vsc: true })).toEqual({ key: "sc", virtual: true });
    expect(stateTitleOf({ sc: true })).toEqual({ key: "sc", virtual: false });
  });
});

describe("HP-2 · the plan's window (§3.3 level 1; §3.6 test 2)", () => {
  it("closed, open, optimal on the right laps, labelled plan; none without a stop", () => {
    const at = (lap) => stopWindowOf({ lap, stop: 20 })?.state;
    expect(at(16)).toBe("closed");
    expect(at(17)).toBe("open");
    expect(at(18)).toBe("open");
    expect(at(19)).toBe("optimal");
    expect(at(20)).toBe("optimal");
    expect(at(21)).toBe("optimal");
    expect(at(22)).toBe("open");
    expect(stopWindowOf({ lap: 18, stop: 20 })).toMatchObject({ source: "plan", from: 17, to: 23 });
    expect(stopWindowOf({ lap: 2, stop: undefined })).toBeNull();
    expect(stopWindowOf({ lap: 2, stop: 2 }, { ...PANEL.stopWindow, enabled: false })).toBeNull();
  });
});

describe("HP-2 · effects (§3.6 test 3)", () => {
  const timeOf = (option) => option.effects.find((effect) => effect.kind === "time");
  it("pace: the extremes give 2 segments in time, the neutral 0; wear in % of the tyre a lap", () => {
    const options = paceOptions(Object.keys(RACE_ERAS.modes), { lifeLaps: 25 });
    const by = Object.fromEntries(options.map((option) => [option.value, option]));
    expect(timeOf(by.conserve).segments).toBe(2);
    expect(timeOf(by.attack).segments).toBe(2);
    expect(timeOf(by.normal).segments).toBe(0);
    expect(by.normal.effects.find((effect) => effect.kind === "wear").segments).toBe(0);
    expect(by.attack.effects.find((effect) => effect.kind === "wear")).toMatchObject({ sense: "more", segments: 2 });
    expect(timeOf(by.attack).sense).toBe("less");
  });

  it("mixture: the neutral 0 in time and fuel, the extremes at least 1 and in opposite senses (thresholds pending, §3.5)", () => {
    const by = Object.fromEntries(mixOptions(Object.keys(RACE_ERAS.fuel.mixes), { kgPerLap: 1.8 }).map((option) => [option.value, option]));
    expect(by.standard.effects.every((effect) => effect.segments === 0)).toBe(true);
    ["lean", "rich"].forEach((mix) => expect(timeOf(by[mix]).segments).toBeGreaterThanOrEqual(1));
    expect(timeOf(by.lean).sense).toBe("more");
    expect(timeOf(by.rich).sense).toBe("less");
    expect(by.lean.effects.find((effect) => effect.kind === "fuel").sense).toBe("less");
  });

  it("energy: ERS extremes 2 segments in time and the neutral 0; MJ net a lap from the store (race-energy.json)", () => {
    const rules = rulesFor(2016);
    const by = Object.fromEntries(energyOptions(rules, rules.energy.modes).map((option) => [option.value, option]));
    expect(timeOf(by.harvest).segments).toBe(2);
    expect(timeOf(by.deploy).segments).toBe(2);
    expect(timeOf(by.balanced).segments).toBe(0);
    expect(by.harvest.effects.find((effect) => effect.kind === "mj").sense).toBe("more");
    expect(by.deploy.effects.find((effect) => effect.kind === "mj").sense).toBe("less");
    // KERS: the lap's allowance spent; 2026 with the overtake mode as the fastest option.
    const kers = rulesFor(2012);
    expect(energyOptions(kers, kers.energy.modes).find((option) => option.value === "harvest").effects.map((effect) => effect.kind)).toEqual(["time", "mj"]);
    const y2026 = rulesFor(2026);
    const overtake = energyOptions(y2026, y2026.energy.modes).find((option) => option.value === "overtake");
    expect(timeOf(overtake)).toMatchObject({ sense: "less", segments: 2 });
  });

  it("boost: the levels against race, from turboBoost (time and kg)", () => {
    const options = boostOptions(rulesFor(1985), ["low", "race", "high"], { baseLap: 90, kgPerLap: 2.5 });
    expect(options.find((option) => option.value === "race").effects.every((effect) => effect.segments === 0)).toBe(true);
    expect(timeOf(options.find((option) => option.value === "high"))).toMatchObject({ sense: "less", segments: 2 });
    expect(timeOf(options.find((option) => option.value === "low"))).toMatchObject({ sense: "more", segments: 2 });
  });

  it("segments by the thresholds, inclusive; the bars say it in words (RNF-09)", () => {
    expect(segmentsOf(0.05, [0.1, 0.3])).toBe(0);
    expect(segmentsOf(-0.1, [0.1, 0.3])).toBe(1);
    expect(segmentsOf(0.3, [0.1, 0.3])).toBe(2);
    render(<EffectBars effect={effectOf("time", -0.5)} />);
    const bars = screen.getByLabelText(/time: faster, 2 of 2/i);
    expect(bars).toHaveTextContent("faster");
    expect(bars.querySelectorAll(".is-on")).toHaveLength(2);
  });
});

describe("HP-2 · Dots in category mode (§3.6 test 4)", () => {
  it("marks only the pick in a category, every step up to it in a scale", () => {
    const options = [{ value: "a", label: "A" }, { value: "b", label: "B" }, { value: "c", label: "C" }];
    const { rerender } = render(<Dots mode="category" label="Defence" value="b" options={options} onChange={() => {}} />);
    expect(screen.getByRole("radiogroup").querySelectorAll(".is-on")).toHaveLength(1);
    expect(screen.getByRole("radio", { name: "B" })).toHaveClass("is-on");
    rerender(<Dots label="Pace" value="b" options={options} onChange={() => {}} />);
    expect(screen.getByRole("radiogroup").querySelectorAll(".is-on")).toHaveLength(2);
  });
});

describe("HP-2 · the stop's clock in the card (§3.6 test 5)", () => {
  it("lane → stationary (the engine's stopT) → leaving with both figures → total dimmed → the normal card", () => {
    expect(pitCardOf({ clock: null })).toBeNull();
    expect(pitCardOf({ clock: { state: "lane", laneSec: 3.2, stationarySec: null } })).toMatchObject({ phase: "lane", laneSec: 3.2, stopSec: null });
    const standing = pitCardOf({ clock: { state: "stationary", laneSec: 9, stationarySec: 1.1, stage: { name: "wheels", t: 0.4 } }, pose: { stopT: 1.25, stopTotal: 2.4 } });
    expect(standing).toMatchObject({ phase: "stationary", stopSec: 1.25, stopTotal: 2.4, stage: "wheels" });
    expect(pitCardOf({ clock: { state: "leaving", laneSec: 13, stationarySec: 2.4 } })).toMatchObject({ phase: "leaving", laneSec: 13, stopSec: 2.4 });
    const done = pitCardOf({ clock: { state: "done", laneSec: 22, stationarySec: 2.4, totalSec: 22 }, realNow: 101, exitReal: 100 });
    expect(done).toMatchObject({ phase: "done", totalSec: 22, dim: true });
    expect(pitCardOf({ clock: { state: "done", totalSec: 22 }, realNow: 100 + PANEL.pitCard.holdTotalSec + 0.1, exitReal: 100 })).toBeNull();
  });

  it("the breakdown is the engine's stages only (pitStop.js STAGES), never another list", () => {
    STAGES.forEach((stage) => expect(pitCardOf({ clock: { state: "stationary", stage } }).stage).toBe(stage));
    expect(pitCardOf({ clock: { state: "stationary", stage: "loosen" } }).stage).toBeNull();
  });
});

describe("HP-2 · fuel, gaps, radio, mirror", () => {
  it("fuel: delta against fuelSpec.kgPerLap × laps left, with its word", () => {
    expect(fuelOf({ car: { fuelLive: { kg: 21, lapKg: 1.9 } }, kgPerLap: 2, lapsLeft: 10 })).toMatchObject({ kind: "delta", deltaKg: 1, word: "over", lapKg: 1.9 });
    expect(fuelOf({ car: { fuelLive: { kg: 19.9 } }, kgPerLap: 2, lapsLeft: 10 }).word).toBe("even");
    expect(fuelOf({ car: { fuelLive: { kg: 18 } }, kgPerLap: 2, lapsLeft: 10 }).word).toBe("short");
    expect(fuelOf({ refuel: true, car: { fuelLive: { kg: 60 } } })).toMatchObject({ kind: "load", onboardKg: 60 });
  });

  it("the fight row: gaps with their trend over trendLaps laps", () => {
    const memo = createGapTrend();
    pushGap(memo, 10, 2.0, 0.6);
    pushGap(memo, 11, 1.6, 0.8);
    pushGap(memo, 12, 1.2, 0.9);
    pushGap(memo, 13, 0.9, 0.65);
    expect(memo.samples).toHaveLength(PANEL.gaps.trendLaps + 1);
    const gaps = gapsOf(memo);
    expect(gaps.ahead).toMatchObject({ gap: 0.9, trend: "closing" });
    expect(gaps.behind).toMatchObject({ gap: 0.65, trend: "steady" });
    pushGap(memo, 3, 1, 1);
    expect(memo.samples).toHaveLength(1);
  });

  it("radio: the order now, the driver's reply after replyDelaySec, gone after showSec; the engineer's calls once per change", () => {
    const memo = createCardRadio();
    sayOrder(memo, { carId: "a", kind: "pace", value: "Push", at: 10 });
    expect(radioOf(memo, "a", 10)).toMatchObject({ kind: "order.pace", replied: false });
    expect(radioOf(memo, "a", 10 + PANEL.radio.replyDelaySec)).toMatchObject({ replied: true });
    expect(radioOf(memo, "a", 10 + PANEL.radio.showSec + 0.1)).toBeNull();
    expect(radioOf(memo, "b", 10)).toBeNull();
    expect(watchCalls(memo, "a", { windowState: "closed", share: 0.5, tyreState: "ok" }, 20)).toEqual([]);
    expect(watchCalls(memo, "a", { windowState: "open", share: 0, tyreState: "overheating" }, 21)).toEqual(["window", "battery", "tyreHot"]);
    expect(watchCalls(memo, "a", { windowState: "optimal", share: 0, tyreState: "overheating" }, 22)).toEqual([]);
    expect(radioOf(memo, "a", 21).kind).toBe("call.tyreHot");
  });

  it("mirrorBattle copies SIM-4's battle state when the engine sends it", () => {
    const mirror = { cars: [{ id: "a" }, { id: "b" }] };
    mirrorBattle(mirror, { snapshot: [{ battle: "ATTACKING" }, { battle: "DEFENDING" }] });
    expect(mirror.cars.map((car) => car.battle)).toEqual(["ATTACKING", "DEFENDING"]);
    mirrorBattle(mirror, {});
    expect(mirror.cars[0].battle).toBe("ATTACKING");
  });
});

describe("HP-2 · folding and zones (§3.2 «Plegado», §3.6 test 7)", () => {
  it("onboard and replay fold the cards; the viewer's fold there is kept apart", () => {
    const base = { id: "a", zoned: true, focusId: "a", userIds: ["a", "b"] };
    expect(cardOpenOf(base)).toBe(true);
    expect(cardOpenOf({ ...base, foldContext: "onboard" })).toBe(false);
    expect(cardOpenOf({ ...base, foldContext: "replay" })).toBe(false);
    expect(foldKeyOf("a", "onboard")).toBe("onboard|a");
    expect(cardOpenOf({ ...base, foldContext: "onboard", folds: { "onboard|a": false } })).toBe(true);
    expect(cardOpenOf({ ...base, foldContext: "onboard", folds: { a: true } })).toBe(false);
    expect(cardOpenOf({ ...base, foldContext: "tv" })).toBe(true);
    expect(cardOpenOf({ ...base, zoned: false, foldContext: "onboard" })).toBe(true);
  });

  it("with one card open the picture keeps layout.target.freeOneCard", () => {
    HUD.layout.target.viewports.forEach(([w, h]) => {
      const zones = hudZonesOf({ w, h }, { cards: [{ open: true }, { open: false }], mid: true, towerRows: HUD.layout.blocks.tower.foldedRows });
      expect(freeShareOf(rectsOf(zones), { w, h })).toBeGreaterThanOrEqual(HUD.layout.target.freeOneCard);
    });
  });
});

describe("HP-2 · words (RNF-08, enmienda §9.9)", () => {
  it("every card word has Spanish and English", () => {
    Object.entries(CARD_WORDS).forEach(([key, pair]) => {
      expect(Array.isArray(pair)).toBe(true);
      expect(pair).toHaveLength(2);
      pair.forEach((text) => expect(typeof text === "string" && text.trim().length > 0).toBe(true));
      expect(cardWord(key)).toBe(pair[1]);
    });
    expect(cardWord("window.range", { from: 3, to: 9 })).toBe("L3–9");
  });

  it("the quick mode offers setBoost (race.js) among its orders", () => {
    const code = source("LiveRace.js");
    const quick = code.slice(code.indexOf("const QUICK_COMMANDS = {"), code.indexOf("};", code.indexOf("const QUICK_COMMANDS = {")));
    expect(quick).toMatch(/\bsetBoost\b/);
  });
});

describe("HP-2 · the card in a real race (2013, KERS)", () => {
  let pack = null;
  beforeAll(async () => {
    ({ pack } = await loadSeasonPack(2013));
  });

  const setup = () => {
    const context = createContext(fallbackBootstrap, reference, { 2013: pack });
    const career = createCareer(context, { year: 2013, teamId: "ferrari", seed: "hp2-card" });
    runPractice(career, {});
    runQualifyingSession(career, {});
    const state = createRace({ ...weekendRaceArgs(career), seed: "hp2-card" });
    stepLap(state);
    stepLap(state);
    const car = state.cars.find((entry) => entry.isUser && entry.status === "running");
    const commands = commandsFor(rulesOf(state.era, state.year));
    return { state, car, commands };
  };

  const mount = ({ state, car, commands }, props = {}) => {
    const command = jest.fn();
    const onSaid = jest.fn();
    const view = render(<DriverCard car={car} row={{ position: car.position, pose: { progress: 0.4 } }} state={state} commands={commands} command={command} steps={false} pitThisLap={false} onFocus={() => {}} onPitDialog={() => {}} clock={100} onSaid={onSaid} {...props} />);
    return { command, onSaid, view };
  };

  it("reads pace, fuel, battery, tyre and the window at once: battery and plan live together (§3.6 test 2)", () => {
    const race = setup();
    race.car.plan = { ...race.car.plan, stops: [race.state.lap + 2, ...race.car.plan.stops.filter((lap) => lap > race.state.lap + 2)] };
    mount(race);
    const card = screen.getByRole("region", { name: race.car.name });
    expect(within(card).getByTestId("card-title")).toHaveTextContent(/on track|attacking|defending|in a train/i);
    const columns = within(card).getByTestId("card-columns");
    expect([...columns.querySelectorAll("[data-col]")].map((node) => node.dataset.col)).toEqual(["tyrePace", "fuel", "energy"]);
    expect(within(card).getByTestId("card-window")).toHaveAttribute("data-source", "plan");
    expect(within(card).getByTestId("card-window")).toHaveTextContent(/window (open|optimal)/i);
    expect(within(card).getByTestId("card-aero")).toHaveTextContent("DRS");
    expect(within(card).getByTestId("card-gaps")).toHaveTextContent(/ahead/i);
  });

  it("changing pace is two clicks with the effects shown before choosing; the order goes by command and on the radio", () => {
    const race = setup();
    const { command, onSaid } = mount(race);
    const card = screen.getByRole("region", { name: race.car.name });
    fireEvent.click(within(card).getByRole("button", { name: /tyre and pace orders/i }));
    const pop = within(card).getByRole("dialog", { name: "Pace" });
    const push = within(pop).getByRole("radio", { name: "Push" });
    expect(push.querySelectorAll(".dc-effect")).toHaveLength(2);
    expect(within(push).getByLabelText(/^time: faster/i)).toBeInTheDocument();
    fireEvent.click(push);
    expect(command).toHaveBeenCalledWith("setMode", race.car.id, "push");
    expect(onSaid).toHaveBeenCalledWith({ carId: race.car.id, kind: "pace", value: "Push" });
    expect(within(card).queryByRole("dialog")).toBeNull();
  });

  it("RF-CMD-01: the pace list offers the automatic engineer, marked while on auto, and picking it sends setAuto", () => {
    const race = setup();
    race.car.auto = { pace: true, mix: true, energy: true };
    const { command } = mount(race);
    const card = screen.getByRole("region", { name: race.car.name });
    expect(card.querySelector('[data-col="tyrePace"] .dc-scale')).toHaveAttribute("data-auto", "1");
    fireEvent.click(within(card).getByRole("button", { name: /tyre and pace orders/i }));
    const pop = within(card).getByRole("dialog", { name: "Pace" });
    const auto = within(pop).getByRole("radio", { name: /auto \(engineer\)/i });
    expect(auto).toHaveAttribute("aria-checked", "true");
    fireEvent.click(within(pop).getByRole("radio", { name: "Push" }));
    expect(command).toHaveBeenCalledWith("setMode", race.car.id, "push");
    race.car.auto = { pace: false, mix: true, energy: true };
    fireEvent.click(within(card).getByRole("button", { name: /tyre and pace orders/i }));
    fireEvent.click(within(within(card).getByRole("dialog", { name: "Pace" })).getByRole("radio", { name: /auto \(engineer\)/i }));
    expect(command).toHaveBeenCalledWith("setAuto", race.car.id, "pace", true);
  });

  it("the energy column lists the era's modes with their effects (KERS), one marked as current", () => {
    const race = setup();
    const { command } = mount(race);
    const card = screen.getByRole("region", { name: race.car.name });
    fireEvent.click(within(card).getByRole("button", { name: /energy orders/i }));
    const group = within(card).getByRole("radiogroup", { name: "Energy" });
    expect(within(group).getAllByRole("radio").filter((radio) => radio.getAttribute("aria-checked") === "true")).toHaveLength(1);
    fireEvent.click(within(group).getByRole("radio", { name: "Deploy" }));
    expect(command).toHaveBeenCalledWith("setErs", race.car.id, "deploy");
  });

  it("in the pit lane the columns give way to the stop's clock; the radio card shows over the card", () => {
    const race = setup();
    const radio = { carId: race.car.id, kind: "order.pace", value: "Push", replied: true };
    mount(race, { pitClock: { phase: "stationary", laneSec: 9.4, stopSec: 1.6, stage: "wheels", estimate: null, dim: false }, radio });
    const card = screen.getByRole("region", { name: race.car.name });
    expect(within(card).queryByTestId("card-columns")).toBeNull();
    const clock = within(card).getByTestId("card-pit-clock");
    expect(clock).toHaveAttribute("data-phase", "stationary");
    expect(clock).toHaveTextContent("1.6 s");
    expect(clock).toHaveTextContent(/stage: wheels/i);
    expect(within(card).getByTestId("card-radio")).toHaveTextContent(/pace: push.*copy/i);
  });

  it("the race is unchanged by the card (RNF-05): it only reads", () => {
    const race = setup();
    const twin = setup();
    mount(race);
    act(() => {
      fireEvent.click(within(screen.getByRole("region", { name: race.car.name })).getByRole("button", { name: /fuel orders/i }));
    });
    const strip = (s) => s.cars.map((car) => [car.id, car.position, car.totalTime, car.mode, car.fuelMode]);
    expect(strip(race.state)).toEqual(strip(twin.state));
  });
});
