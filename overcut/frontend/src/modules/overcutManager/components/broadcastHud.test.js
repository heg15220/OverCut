/**
 * The broadcast plates over the live picture (components/broadcastModel.js, BroadcastHud.js; RF-3D-04,
 * RF-WKD-07, RNF-02, RNF-05, RNF-07, RNF-09, SRS §6), and the onboard band of HUD-PIT HP-1
 * (docs/manager/HUD-PIT.md §2.6; RF-3D-04, RF-SIM-05, RF-SIM-08, RNF-02, RNF-07, RNF-08, RNF-09, SRS 6.2, criterio 7.2):
 *   - hud.json broadcast passes the schema and holds every size and switch (RNF-07)
 *   - test 1: the table of eras through race.js energyEra() (the 2026 "ers2026" error of §2.1) and the boost from
 *     commandsFor(rules, car) - never a range of years: 1976, 1985 turbo / atmospheric, 1988 turbo (levels cut by
 *     popOffBar) / atmospheric, 1990, 1995, 2008, 2009 with and without KERS, 2010, 2012, 2016, 2025, 2026
 *   - test 2: the gauge repaints from the bus without a React render, with soc interpolated from the trail
 *   - test 3: direction from the store's own power above the deadband; the MGU-H's direct feed never "deploying"
 *   - test 4: 2026: the overtake segment follows overtakeArmed / overtakeActive, not ersMode; no deploy bar
 *   - test 5: the wing's chip: rear only 2011-2025, front and rear 2026, never before 2011; "available" only from
 *     the engine's drsEligible / aeroAvailable
 *   - test 6: schema and the zones with the new band; test 7: words with every state; test 9: continuity of soc
 *   - the lower third, the radio plate and the zones (VIEW-01) as before
 */

import React from "react";
import Ajv from "ajv";
import { act, render, screen } from "@testing-library/react";
import hudSchema from "../engine/packs/schema/hud.schema.json";
import HUD from "../data/balance/hud.json";
import POWERTRAIN from "../data/balance/race-powertrain.json";
import { commandsFor, rulesFor } from "../engine/rules";
import { energyEra } from "../engine/race";
import { contractAt } from "./raceClock";
import {
  aeroChipsOf, arcPath, arcPoint, bandRulesOf, broadcastViewOf, deltaText, fuelLineOf, gDotOf, lapClockOf, lapToneOf, radioNowOf, rpmScaleOf, rpmShareOf, rpmTicksOf, runningText, showsIn, telemetryFrameOf, waveOf,
} from "./broadcastModel";
import { LowerThird, RadioPlate, TelemetryBand, bandGeometryOf, lapText, useTelemetryBus } from "./BroadcastHud";
import { freeShareOf, hudZonesOf, rectsOf } from "./hudLayout";
import { indicatorsOf, wheelFrameOf } from "../three/wheelDisplay";

jest.mock("../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => [];
  return { sourceTictactoeImages: resolve };
});

/** What LiveRace passes (components/LiveRace.js: airEra from commandsFor, energy from energyEra). */
const liveArgs = (year, car = {}) => {
  const rules = rulesFor(year);
  const commands = commandsFor(rules);
  return { year, car, rules: { drs: Boolean(commands.drs), activeAero: Boolean(commands.activeAero) }, energy: energyEra(rules) };
};
const live = (over = {}) => ({ soc: 2, share: 0.5, deployKw: 0, storeDeployKw: 0, harvestKw: 0, clipping: false, lapDeploy: 1, lapHarvest: 0.5, overtakeArmed: false, overtakeActive: false, storeMJ: 4, deployLimitMJ: 4, harvestLimitMJ: 2, ...over });
const T = HUD.broadcast.telemetry;

describe("hud.json broadcast (RNF-07)", () => {
  it("validates against the schema", () => {
    const ajv = new Ajv({ allErrors: true });
    ajv.validate(hudSchema, HUD);
    expect(ajv.errors).toBeNull();
    expect(HUD.broadcast.telemetry.views).toContain("onboard");
    expect(HUD.broadcast.plate.views).toEqual(expect.arrayContaining(["tv", "exterior"]));
  });

  it("picks the view family from the camera and never shows a plate on the map", () => {
    expect(broadcastViewOf("tv")).toBe("tv");
    expect(broadcastViewOf("map")).toBe("map");
    expect(broadcastViewOf("visor", "onboard")).toBe("onboard");
    expect(broadcastViewOf("chase", "exterior")).toBe("exterior");
    expect(showsIn("telemetry", "onboard")).toBe(true);
    expect(showsIn("telemetry", "tv")).toBe(false);
    expect(showsIn("plate", "tv")).toBe(true);
    expect(showsIn("plate", "map")).toBe(false);
  });
});

describe("the era's rev arc (race-powertrain.json, read only)", () => {
  it.each([1976, 1988, 1995, 2005, 2012, 2014, 2026])("%i: from rpmFromShare of the limit to the limit, shift point inside", (year) => {
    const era = POWERTRAIN.eras.find((row) => year >= row.from && year <= row.to);
    const scale = rpmScaleOf(year);
    expect(scale.max).toBe(era.engine.limitRpm);
    expect(scale.shift).toBe(era.engine.shiftRpm);
    expect(scale.min).toBeLessThan(scale.shift);
    expect(rpmShareOf(scale.max, scale)).toBe(1);
    expect(rpmShareOf(scale.min - 500, scale)).toBe(0);
    const ticks = rpmTicksOf(scale);
    expect(ticks.length).toBeGreaterThan(3);
    ticks.filter((tick) => tick.label).forEach((tick) => expect(tick.rpm % HUD.broadcast.telemetry.labelEveryRpm).toBe(0));
  });

  it("draws the arc symmetric about the top and nothing for an empty span", () => {
    const geometry = { cx: 220, cy: 168, r: 150, arcDeg: 150 };
    const left = arcPoint(0, geometry);
    const right = arcPoint(1, geometry);
    expect(left.y).toBeCloseTo(right.y, 6);
    expect(left.x + right.x).toBeCloseTo(440, 6);
    expect(arcPoint(0.5, geometry)).toEqual({ x: 220, y: 18 });
    expect(arcPath(0.4, 0.4, geometry)).toBe("");
    expect(arcPath(0, 1, geometry)).toMatch(/^M [\d.]+ [\d.]+ A 150 150 0 0 1/);
  });
});

describe("HUD-PIT HP-1 · test 1: the table of eras through energyEra() and commandsFor (SRS 6.2)", () => {
  const kers = () => ({ battery: 100, energyLive: live({ soc: 0.2, share: 0.5, storeMJ: 0.4, deployLimitMJ: 0.4, harvestLimitMJ: null }) });
  const ers = () => ({ battery: 80, energyLive: live() });
  it.each([
    ["1976", 1976, {}, null, []],
    ["1985 turbo", 1985, { turbo: true, boost: "race", battery: null }, "boost", []],
    ["1985 atmospheric", 1985, { turbo: false, battery: null }, null, []],
    ["1988 turbo", 1988, { turbo: true, boost: "race", battery: null }, "boost", []],
    ["1988 atmospheric", 1988, { turbo: false, battery: null }, null, []],
    ["1990", 1990, { battery: null }, null, []],
    ["1995", 1995, { battery: null }, null, []],
    ["2008", 2008, { battery: null }, null, []],
    ["2009 with KERS", 2009, kers(), "allowance", []],
    ["2009 without KERS", 2009, { battery: null, energyLive: null }, null, []],
    ["2010", 2010, { battery: null }, null, []],
    ["2012", 2012, kers(), "allowance", ["drs"]],
    ["2016", 2016, ers(), "charge", ["drs"]],
    ["2025", 2025, ers(), "charge", ["drs"]],
    ["2026", 2026, ers(), "charge", ["aeroFront", "aeroRear"]],
  ])("%s: gauge %s and the wing's chips", (label, year, car, kind, chips) => {
    const frame = telemetryFrameOf({ ...liveArgs(year, car), pose: { v: 70, gear: 6, rpm: 10000 } });
    expect(frame.energy ? frame.energy.kind : null).toBe(kind);
    expect(frame.aero.map((chip) => chip.id)).toEqual(chips);
  });

  it("2026 shows its battery although LiveRace passes the raw 'ers2026' and a reduced rules object (§2.1 error V)", () => {
    const args = liveArgs(2026, { battery: 80, energyLive: live({ share: 0.64 }) });
    expect(args.energy).toBe("ers2026");
    const frame = telemetryFrameOf({ ...args, pose: {} });
    expect(frame.system).toBe("ers2026");
    expect(frame.energy.kind).toBe("charge");
    expect(frame.energy.share).toBeCloseTo(0.64, 6);
    expect(frame.energy.overtake).toEqual({ armed: false, active: false });
  });

  it("the boost's levels come from commandsFor(rules, car): 1985 low/race/high, 1988 cut by popOffBar, none for an atmospheric car", () => {
    const at = (year, car) => telemetryFrameOf({ ...liveArgs(year, car), pose: {} }).energy;
    expect(at(1985, { turbo: true, boost: "high" }).boost).toEqual({ level: "high", levels: commandsFor(rulesFor(1985), { turbo: true }).boost });
    const y88 = at(1988, { turbo: true, boost: "race" });
    expect(y88.boost.levels).toEqual(commandsFor(rulesFor(1988), { turbo: true }).boost);
    expect(y88.boost.levels).not.toContain("high");
    expect(commandsFor(rulesFor(1988), { turbo: false }).boost).toEqual([]);
    expect(at(1988, { turbo: false })).toBeNull();
  });

  it("the band's rules: a resolved rules object passes through, a raw system that differs is taken", () => {
    const r = rulesFor(2016);
    expect(bandRulesOf(r, 2016, "ers")).toBe(r);
    expect(bandRulesOf({ drs: true }, 2016, "ers")).toBe(r);
    expect(bandRulesOf({ drs: true }, 2016, null).energy.system).toBe("none");
    expect(bandRulesOf({ drs: true }, 2016, null)).toBe(bandRulesOf({}, 2016, null));
  });
});

describe("HUD-PIT HP-1 · test 3: direction from the store's own power (never the MGU-H's direct feed)", () => {
  it("deploying above dirDeadbandKw, recovering with harvest, neutral flat out with only the MGU-H feeding (2014-2025)", () => {
    const at = (pose, energyLive = live()) => telemetryFrameOf({ ...liveArgs(2016, { battery: 80, energyLive }), pose }).energy.dir;
    expect(at({ storeDeployKw: T.energy.dirDeadbandKw + 1, harvestKw: 0 })).toBe("deploying");
    expect(at({ storeDeployKw: T.energy.dirDeadbandKw - 1, harvestKw: 0 })).toBe("neutral");
    expect(at({ storeDeployKw: 0, harvestKw: 90 })).toBe("recovering");
    expect(at({ storeDeployKw: 0, harvestKw: 0, throttle: 1 }, live({ deployKw: 40, storeDeployKw: 0 }))).toBe("neutral");
  });
});

describe("HUD-PIT HP-1 · test 5: the moving wing's chip (SRS 6.2, criterio 7.2)", () => {
  it("rear only 2011-2025, front and rear in 2026, never before 2011, in every season from 1976 to 2026", () => {
    for (let year = 1976; year <= 2026; year += 1) {
      const rules = rulesFor(year);
      const ids = telemetryFrameOf({ ...liveArgs(year, {}), pose: {} }).aero.map((chip) => chip.id);
      if (rules.activeAero) expect(ids).toEqual(["aeroFront", "aeroRear"]);
      else if (rules.drs.enabled) expect(ids).toEqual(["drs"]);
      else expect(ids).toEqual([]);
      if (year < 2011) expect(ids).toEqual([]);
    }
  });

  it("'available' comes only from the engine's flag: laps 1-2, a wet track, a restart after the SC (drsEligible 0) stay 'off'", () => {
    const chip = (pose) => telemetryFrameOf({ ...liveArgs(2016, { battery: 80, energyLive: live() }), pose }).aero[0];
    // The engine closes DRS in each of these situations by publishing drsEligible = 0; the view never reopens it.
    ["lap 1", "lap 2", "wet", "restart after SC"].forEach(() => expect(chip({ drsEligible: 0, wingOpen: 0, gapAhead: 0.3 }).state).toBe("off"));
    expect(chip({ drsEligible: 1, wingOpen: 0 }).state).toBe("available");
    expect(chip({ drsEligible: 1, wingOpen: 1 }).state).toBe("open");
    expect(chip({ drsEligible: 1, wingOpen: 1 }).word.length).toBeGreaterThan(0);
  });

  it("2026: both flaps from aeroAvailable; with the SC (aeroAvailable 0, flaps shut) neither is available", () => {
    const chips = (pose) => telemetryFrameOf({ ...liveArgs(2026, { battery: 80, energyLive: live() }), pose }).aero.map((c) => c.state);
    expect(chips({ aeroAvailable: 1, wingOpen: 1, frontWingOpen: 1 })).toEqual(["open", "open"]);
    expect(chips({ aeroAvailable: 1, wingOpen: 0, frontWingOpen: 0 })).toEqual(["available", "available"]);
    expect(chips({ aeroAvailable: 0, wingOpen: 0, frontWingOpen: 0 })).toEqual(["off", "off"]);
  });

  it("the states are hud.json aeroChip.states, each with its own word (RNF-09)", () => {
    expect(T.aeroChip.states).toEqual(["off", "available", "open"]);
    const words = new Set(T.aeroChip.states.map((state, k) => aeroChipsOf({ kind: "drs", eligible: k > 0, open: k === 2, frontOpen: false })[0].word));
    expect(words.size).toBe(3);
    expect(aeroChipsOf(null)).toEqual([]);
  });
});

describe("HUD-PIT HP-1 · the fuel line and the g dot", () => {
  it("fuel by the refuelling rule (never by years): kg on board with refuelling, kg and the lap's burn without", () => {
    const fuelLive = { kg: 61.234, lapKg: 1.8234 };
    expect(fuelLineOf(rulesFor(2005), { fuelLive })).toEqual({ fields: T.fuel.eras.refuel, kg: 61.2 });
    expect(fuelLineOf(rulesFor(2016), { fuelLive })).toEqual({ fields: T.fuel.eras.noRefuel, kg: 61.2, lapKg: 1.82 });
    expect(fuelLineOf(rulesFor(2016), {})).toBeNull();
    expect(rulesFor(2005).refuelling).toBe(true);
    expect(rulesFor(2016).refuelling).toBe(false);
  });

  it("the g dot is clamped to gMax and stepped, and absent without the pose's forces", () => {
    expect(gDotOf({ latG: 1.234, lonG: -0.51 })).toEqual({ lat: 1.25, lon: -0.5 });
    const far = gDotOf({ latG: 30, lonG: 0 });
    expect(far.lat).toBeCloseTo(T.pedals.gMax, 6);
    expect(gDotOf({})).toBeNull();
  });
});

describe("the onboard band's frame (RF-SIM-01 pose, read only)", () => {
  const pose = { v: 80, gear: 7, rpm: 17320, throttle: 1, brake: 0, wingOpen: 1, drsEligible: 1 };

  it("reads the pose in both units, the gear, the revs and the pedals", () => {
    const frame = telemetryFrameOf({ ...liveArgs(2012, { battery: 55, energyLive: live({ share: 0.55, storeMJ: 0.4 }) }), pose });
    expect(frame.speeds).toEqual([
      { unit: "kmh", value: 288 },
      { unit: "mph", value: 179 },
    ]);
    expect(frame.gear).toBe("7");
    expect(frame.rpm).toBe(17300);
    expect(frame.throttle).toBe(1);
    expect(frame.brake).toBe(0);
    expect(frame.shifting).toBe(frame.rpm >= rpmScaleOf(2012).shift);
    expect(frame.aero.map((chip) => chip.id)).toEqual(["drs"]);
    expect(frame.energy.kind).toBe("allowance");
  });

  it("prefers the trail's soc over the tick's share (the gauge moves every frame)", () => {
    const frame = telemetryFrameOf({ ...liveArgs(2012, { battery: 100, energyLive: live({ share: 0.3, storeMJ: 0.4 }) }), pose: { ...pose, soc: 0.71 } });
    expect(frame.energy.share).toBeCloseTo(0.71, 6);
  });

  it("has a key that changes only when something drawn changes", () => {
    const a = telemetryFrameOf({ ...liveArgs(2012, {}), pose });
    const b = telemetryFrameOf({ ...liveArgs(2012, {}), pose: { ...pose, rpm: 17310 } });
    const c = telemetryFrameOf({ ...liveArgs(2012, {}), pose: { ...pose, v: 81 } });
    const d = telemetryFrameOf({ ...liveArgs(2012, {}), pose: { ...pose, wingOpen: 0 } });
    expect(b.key).toBe(a.key);
    expect(c.key).not.toBe(a.key);
    expect(d.key).not.toBe(a.key);
  });

  it("shows nothing it does not have (no pose: dashes, not zeros)", () => {
    const frame = telemetryFrameOf({ ...liveArgs(1976, {}), pose: {} });
    expect(frame.speeds[0].value).toBeNull();
    expect(frame.gear).toBe("");
    expect(frame.rpm).toBeNull();
    expect(frame.aero).toEqual([]);
    expect(frame.energy).toBeNull();
    expect(frame.g).toBeNull();
  });
});

describe("HUD-PIT HP-1 · test 9: the battery is continuous at 60 fps (soc interpolated from the trail)", () => {
  it("|Δsoc| between frames ≤ (storeDeployKw + harvestKw)·dt / storeMJ + 0,5 %", () => {
    // A synthetic step trail (0,25 s) of a 2016 car: deploying down the straight, harvesting into the hairpin.
    const storeMJ = 4;
    const step = 0.25;
    const shots = [];
    let soc = 0.8;
    for (let k = 0; k <= 160; k += 1) {
      const deploying = k % 40 < 24;
      const dk = deploying ? 120 : 0;
      const hk = deploying ? 0 : 110;
      shots.push({ clock: k * step, soc: [Math.round(soc * 1000)], dk: [dk], hk: [hk] });
      soc = Math.max(0, Math.min(1, soc + ((hk - dk) * step) / 1000 / storeMJ));
    }
    const dt = 1 / 60;
    let previous = null;
    let worst = 0;
    for (let tau = 0; tau < shots[shots.length - 1].clock; tau += dt) {
      const index = Math.min(shots.length - 2, Math.floor(tau / step));
      const a = shots[index];
      const b = shots[index + 1];
      const f = (tau - a.clock) / step;
      const pose = contractAt(a, b, f, 0, f < 0.5 ? a : b);
      const frame = telemetryFrameOf({ ...liveArgs(2016, { battery: 80, energyLive: live({ storeMJ }) }), pose });
      if (previous) {
        const bound = ((Math.max(pose.storeDeployKw, previous.dk) + Math.max(pose.harvestKw, previous.hk)) * dt) / 1000 / storeMJ + 0.005;
        const jump = Math.abs(frame.energy.share - previous.share);
        worst = Math.max(worst, jump - bound);
        expect(jump).toBeLessThanOrEqual(bound + 1e-9);
      }
      previous = { share: frame.energy.share, dk: pose.storeDeployKw, hk: pose.harvestKw };
    }
    expect(worst).toBeLessThanOrEqual(0);
  });
});

describe("HUD-PIT HP-1 · the steering wheel's lamps (three/wheelDisplay.js)", () => {
  it("OVT follows the engine's armed / active (outlined / filled), the pit wall's order only without it", () => {
    const ovt = (args) => indicatorsOf(["ovt"], args)[0];
    expect(ovt({ ersMode: "balanced", overtake: { armed: true, active: false } })).toMatchObject({ on: true, state: "armed" });
    expect(ovt({ ersMode: "balanced", overtake: { armed: true, active: true } })).toMatchObject({ on: true, state: "active" });
    expect(ovt({ ersMode: "overtake", overtake: { armed: false, active: false } })).toMatchObject({ on: false, state: "off" });
    expect(ovt({ ersMode: "overtake" })).toMatchObject({ on: true, state: "armed" });
  });

  it("ERS lights from the store's own power when the trail carries it (not the MGU-H's direct feed), and the bar reads the trail's soc", () => {
    const at = (pose, ersMode) => wheelFrameOf({ year: 2016, pose: { gear: 7, rpm: 11000, ...pose }, battery: 50, ersMode });
    expect(at({ storeDeployKw: 0 }, "deploy").lamps.find((lamp) => lamp.id === "ers").on).toBe(false);
    expect(at({ storeDeployKw: 120 }, "harvest").lamps.find((lamp) => lamp.id === "ers").on).toBe(true);
    expect(at({ soc: 0.9 }, "balanced").energy.share).toBeCloseTo(0.9, 6);
    expect(at({}, "balanced").energy.share).toBeCloseTo(0.5, 6);
  });
});

describe("the lower third's clock", () => {
  const race = [
    { lap: 1, start: 0, end: 92.4 },
    { lap: 2, start: 92.4, end: 180.2 },
  ];

  it("runs the lap in progress after the last line crossing", () => {
    const clock = lapClockOf(race, 200, 6);
    expect(clock.running).toBeCloseTo(19.8, 6);
    expect(clock.lap).toBe(3);
    expect(clock.showLast).toBe(false);
  });

  it("holds the lap just done for holdSec", () => {
    const clock = lapClockOf(race, 183, 6);
    expect(clock.showLast).toBe(true);
    expect(clock.last).toBeCloseTo(87.8, 6);
  });

  it("names a session's out and in laps and never shows them as a time to beat", () => {
    const session = [
      { lap: 1, start: 0, end: 110, kind: "out", out: true },
      { lap: 2, start: 110, end: 197.6, kind: "push", flying: 87.6 },
      { lap: 3, start: 197.6, end: 300, kind: "in" },
    ];
    expect(lapClockOf(session, 50).phase).toBe("out");
    expect(lapClockOf(session, 115).showLast).toBe(false);
    const done = lapClockOf(session, 199, 6);
    expect(done.phase).toBe("in");
    expect(done.showLast).toBe(true);
    expect(done.last).toBe(87.6);
    expect(lapClockOf(session, 400, 6).showLast).toBe(false);
  });

  it("tones a lap against the reference, always with one format", () => {
    expect(lapToneOf(87.5, 87.6, 88)).toBe("best");
    expect(lapToneOf(87.7, 87.6, 88)).toBe("pb");
    expect(lapToneOf(88.2, 87.6, 88)).toBe("slow");
    expect(deltaText(87.734, 87.6)).toBe("+0.134");
    expect(deltaText(87.55, 87.6)).toBe("−0.050");
    expect(runningText(80.34)).toBe("1:20.3");
    expect(runningText(23.86)).toBe("23.9");
    expect(lapText(87.511)).toBe("1:27.511");
  });
});

describe("the radio plate", () => {
  const messages = [
    { carId: "a", kind: "cliff", at: 100 },
    { carId: "b", kind: "box-wet", at: 104 },
  ];

  it("shows the newest message within its seconds, then nothing", () => {
    expect(radioNowOf(messages, (m) => m.at, 99, 8)).toBeNull();
    expect(radioNowOf(messages, (m) => m.at, 103, 8).message.carId).toBe("a");
    expect(radioNowOf(messages, (m) => m.at, 106, 8).message.carId).toBe("b");
    expect(radioNowOf(messages, (m) => m.at, 113, 8)).toBeNull();
  });

  it("draws the same waveform for the same message (RNF-05)", () => {
    const wave = waveOf("104-b-box-wet", 18);
    expect(wave).toHaveLength(18);
    expect(waveOf("104-b-box-wet", 18)).toEqual(wave);
    expect(waveOf("104-a-cliff", 18)).not.toEqual(wave);
    wave.forEach((value) => {
      expect(value).toBeGreaterThanOrEqual(0.2);
      expect(value).toBeLessThanOrEqual(1);
    });
  });
});

describe("the components", () => {
  const Host = ({ year, car, onBus, onRender }) => {
    const bus = useTelemetryBus();
    onBus(bus);
    onRender();
    return <TelemetryBand bus={bus} scale={rpmScaleOf(year)} who={{ position: 3, code: "BUT", color: "#ff8000" }} />;
  };
  const mount = (year, car) => {
    let bus = null;
    let renders = 0;
    const utils = render(<Host year={year} car={car} onBus={(b) => (bus = b)} onRender={() => (renders += 1)} />);
    return { ...utils, bus: () => bus, renders: () => renders };
  };
  const publish = (bus, year, car, pose) =>
    act(() => {
      bus.publish(telemetryFrameOf({ ...liveArgs(year, car), pose }));
    });

  it("the band repaints from the bus without a React render (RNF-02) - test 2: the gauge too, from the trail's soc", () => {
    const car = { battery: 80, energyLive: live() };
    const host = mount(2016, car);
    const bus = host.bus();
    publish(bus, 2016, car, { v: 70, gear: 6, rpm: 10000, throttle: 0.5, brake: 0, soc: 0.4, latG: 1, lonG: 0.5, drsEligible: 1, wingOpen: 0 });
    const before = host.renders();
    publish(bus, 2016, car, { v: 70.5, gear: 6, rpm: 10100, throttle: 0.6, brake: 0, soc: 0.38, storeDeployKw: 120, latG: 1.2, lonG: 0.4, drsEligible: 1, wingOpen: 1 });
    publish(bus, 2016, car, { v: 71, gear: 6, rpm: 10200, throttle: 0.7, brake: 0, soc: 0.36, storeDeployKw: 120, latG: 1.3, lonG: 0.3, drsEligible: 1, wingOpen: 1 });
    expect(host.renders()).toBe(before);
    const band = screen.getByTestId("telemetry-band");
    expect(band.textContent).toContain("256");
    expect(band.textContent).toContain("159 mph");
    expect(band.querySelector("svg").getAttribute("aria-label")).toMatch(/256 km\/h/);
    const gauge = screen.getByTestId("energy-gauge");
    expect(gauge.getAttribute("aria-valuenow")).toBe("36");
    expect(gauge.getAttribute("data-dir")).toBe("deploying");
    expect(band.querySelector('[data-chip="drs"]').dataset.state).toBe("open");
    expect(band.querySelector(".bc-band__g-trail").getAttribute("points").split(" ").length).toBeGreaterThanOrEqual(2);
  });

  it("test 4: 2026 - the overtake segment follows overtakeArmed / overtakeActive (not ersMode), and no deploy bar", () => {
    const car = { battery: 80, ersMode: "overtake", energyLive: live({ deployLimitMJ: null, harvestLimitMJ: 8.5, overtakeArmed: false, overtakeActive: false }) };
    const host = mount(2026, car);
    publish(host.bus(), 2026, car, { v: 80, gear: 7, rpm: 11000, soc: 0.5, aeroAvailable: 1, wingOpen: 1, frontWingOpen: 1 });
    const gauge = screen.getByTestId("energy-gauge");
    expect(gauge.getAttribute("data-overtake")).toBe("off");
    expect(gauge.querySelector('[data-lap="deploy"]')).toBeNull();
    expect(gauge.querySelector('[data-lap="harvest"]')).not.toBeNull();
    const armed = { ...car, ersMode: "balanced", energyLive: { ...car.energyLive, overtakeArmed: true } };
    publish(host.bus(), 2026, armed, { v: 80.5, gear: 7, rpm: 11000, soc: 0.5 });
    expect(gauge.getAttribute("data-overtake")).toBe("armed");
    const active = { ...armed, energyLive: { ...armed.energyLive, overtakeActive: true } };
    publish(host.bus(), 2026, active, { v: 81, gear: 7, rpm: 11000, soc: 0.49 });
    expect(gauge.getAttribute("data-overtake")).toBe("active");
    expect(gauge.getAttribute("aria-label")).toMatch(/(Adelantamiento|Overtake) (activo|active)/);
    const band = screen.getByTestId("telemetry-band");
    expect([...band.querySelectorAll(".bc-chip--wing")].map((chip) => chip.dataset.chip)).toEqual(["aeroFront", "aeroRear"]);
  });

  it("2012: the KERS allowance is named as the lap's; 1988: a turbo shows its boost on its ladder, an atmospheric car nothing", () => {
    const kersCar = { battery: 100, energyLive: live({ storeMJ: 0.4, deployLimitMJ: 0.4, harvestLimitMJ: null }) };
    const host = mount(2012, kersCar);
    publish(host.bus(), 2012, kersCar, { v: 60, gear: 5, rpm: 15000, soc: 0.25 });
    expect(screen.getByTestId("energy-gauge").textContent).toMatch(/KERS · (vuelta|lap)/);
    host.unmount();
    const turbo = { turbo: true, boost: "race", battery: null };
    const t88 = mount(1988, turbo);
    publish(t88.bus(), 1988, turbo, { v: 60, gear: 5, rpm: 11000 });
    const gauge = screen.getByTestId("energy-gauge");
    expect(gauge.getAttribute("data-kind")).toBe("boost");
    expect([...gauge.querySelectorAll("[data-level-id]")].map((node) => node.getAttribute("data-level-id")).sort()).toEqual([...commandsFor(rulesFor(1988), { turbo: true }).boost].sort());
    expect(gauge.querySelector('[data-level-id="race"]').getAttribute("data-on")).toBe("on");
    t88.unmount();
    const atmo = { turbo: false, battery: null };
    const a88 = mount(1988, atmo);
    publish(a88.bus(), 1988, atmo, { v: 60, gear: 5, rpm: 11000 });
    expect(screen.queryByTestId("energy-gauge")).toBeNull();
  });

  it("test 7: every state carries its word - the wing's chips and the gauge's aria-label (RNF-09)", () => {
    const car = { battery: 80, energyLive: live({ clipping: true }) };
    const host = mount(2016, car);
    publish(host.bus(), 2016, car, { v: 80, gear: 7, rpm: 11000, soc: 0.1, harvestKw: 100, drsEligible: 1, wingOpen: 0 });
    const chip = screen.getByTestId("telemetry-band").querySelector('[data-chip="drs"]');
    expect(chip.getAttribute("aria-label")).toMatch(/DRS: (disponible|available)/);
    expect(chip.textContent).toMatch(/disponible|available/);
    const label = screen.getByTestId("energy-gauge").getAttribute("aria-label");
    expect(label).toMatch(/ERS: 10 %/);
    expect(label).toMatch(/recupera|recovering/);
    expect(label).toMatch(/recorte|clipping/);
    expect(label).toMatch(/carga baja|low charge/);
  });

  it("the fuel line: kg on board and the lap's burn without refuelling", () => {
    const car = { battery: 80, energyLive: live(), fuelLive: { kg: 61.2, lapKg: 1.82 } };
    const host = mount(2016, car);
    publish(host.bus(), 2016, car, { v: 80, gear: 7, rpm: 11000, soc: 0.6 });
    expect(screen.getByTestId("band-fuel").textContent).toMatch(/61\.2 kg/);
    expect(screen.getByTestId("band-fuel").textContent).toMatch(/1\.82 kg/);
    host.unmount();
  });

  it("the band's geometry is hud.json's (RNF-07): modules in order, widths adding up, the arc inside the core module", () => {
    const geo = bandGeometryOf();
    expect(T.layout.modules).toEqual(["pedals", "core", "energy"]);
    const w = T.layout.moduleWidthPx;
    expect(w.pedals + w.core + w.energy).toBe(T.layout.widthPx);
    expect(geo.svgW).toBe(w.pedals + w.core);
    const left = arcPoint(0, { ...geo.arc, r: geo.arc.r + 14 });
    const right = arcPoint(1, { ...geo.arc, r: geo.arc.r + 14 });
    expect(left.x).toBeGreaterThanOrEqual(w.pedals);
    expect(right.x).toBeLessThanOrEqual(geo.svgW);
    expect(geo.g.cx - geo.g.r).toBeGreaterThan(geo.pedals.throttleX + geo.pedals.width);
  });

  it("the lower third says the lap just done, its delta and its tone in words (RNF-09)", () => {
    render(<LowerThird who={{ position: 2, name: "Felipe Massa", team: "Ferrari", color: "#dc0000" }} clock={{ running: 2, lap: 9, last: 77.704, showLast: true, phase: "push" }} reference={{ label: "P1", code: "MAS", time: 77.57 }} ownBest={78.1} />);
    const plate = screen.getByTestId("lower-third");
    expect(plate.textContent).toContain("1:17.704");
    expect(plate.textContent).toContain("+0.134");
    expect(plate.querySelector("[data-tone]").dataset.tone).toBe("pb");
    expect(plate.textContent).toMatch(/Mejor propia|Personal best/);
  });

  it("the radio plate carries its words", () => {
    render(<RadioPlate radio={{ at: 104, message: { carId: "b", kind: "box-wet" } }} name="Jenson Button" color="#ff8000" text="Box, box" />);
    expect(screen.getByTestId("radio-plate").textContent).toContain("Jenson Button");
    expect(screen.getByTestId("radio-plate").querySelectorAll(".bc-radio__wave i")).toHaveLength(HUD.broadcast.radio.bars);
  });
});

describe("the zones (VIEW-01)", () => {
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const cases = [
    [1280, 720],
    [1920, 1080],
  ];

  it.each(cases)("%i×%i: the band and the radio cover no other block, with a card open and the team orders", (w, h) => {
    const zones = hudZonesOf({ w, h }, { cards: [{ open: true }, { open: false }], mid: true, towerRows: 10, centre: "telemetry", radio: true });
    const { centre, radio } = zones.rects;
    expect(centre).not.toBeNull();
    expect(radio).not.toBeNull();
    const others = rectsOf(zones).filter((rect) => rect !== centre && rect !== radio);
    others.forEach((rect) => {
      expect(overlap(centre, rect)).toBe(false);
      expect(overlap(radio, rect)).toBe(false);
    });
    expect(overlap(centre, radio)).toBe(false);
    expect(freeShareOf(rectsOf(zones), { w, h })).toBeGreaterThanOrEqual(HUD.layout.target.freeOneCard);
  });

  it.each(cases)("%i×%i: the lower third sits centred along the bottom, above the folded cards", (w, h) => {
    const zones = hudZonesOf({ w, h }, { cards: [{ open: false }, { open: false }], mid: false, towerRows: 10, centre: "plate" });
    const { centre, cards } = zones.rects;
    expect(centre.w).toBe(HUD.broadcast.plate.widthPx);
    expect(centre.x + centre.w / 2).toBeCloseTo(w / 2, 6);
    cards.forEach((card) => expect(centre.y + centre.h).toBeLessThanOrEqual(card.y));
    expect(freeShareOf(rectsOf(zones), { w, h })).toBeGreaterThanOrEqual(HUD.layout.target.freeFolded);
  });

  it("without a broadcast block nothing changes for the other zones", () => {
    const state = { cards: [{ open: true }], mid: false, towerRows: 10 };
    const plain = hudZonesOf({ w: 1280, h: 720 }, state);
    expect(plain.rects.centre).toBeNull();
    expect(plain.rects.radio).toBeNull();
  });
});
