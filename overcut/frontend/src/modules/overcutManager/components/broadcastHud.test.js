/**
 * The broadcast plates over the live picture (components/broadcastModel.js, BroadcastHud.js; RF-3D-04,
 * RF-WKD-07, RNF-02, RNF-05, RNF-07, RNF-09, SRS §6):
 *   - hud.json broadcast passes the schema and holds every size and switch (RNF-07)
 *   - nothing out of era: DRS chip only 2011-2025, active aero and the overtake mode only in 2026, KERS /
 *     ERS only with a charge in the years that had them, the rev arc of each era from race-powertrain.json
 *   - the onboard band reads the engine's pose (speed in km/h and mph, gear, revs, pedals) and repaints
 *     its own nodes from the per-frame bus, without a React render
 *   - the lower third: the running lap, the lap just done with its delta and its tone in words, out and
 *     in laps named, the reference (the race's fastest lap / the session's P1)
 *   - the radio plate: the newest message within its seconds, a deterministic waveform
 *   - the zones: the band, the lower third and the radio never cover another block, and the picture stays
 *     ≥ 50 % free with one card open and the band up, at 1280×720 and 1920×1080 (VIEW-01)
 */

import React from "react";
import Ajv from "ajv";
import { act, render, screen } from "@testing-library/react";
import hudSchema from "../engine/packs/schema/hud.schema.json";
import HUD from "../data/balance/hud.json";
import POWERTRAIN from "../data/balance/race-powertrain.json";
import {
  arcPath, arcPoint, broadcastViewOf, chipsOf, deltaText, lapClockOf, lapToneOf, radioNowOf, rpmScaleOf, rpmShareOf, rpmTicksOf, runningText, showsIn, telemetryFrameOf, waveOf,
} from "./broadcastModel";
import { LowerThird, RadioPlate, TelemetryBand, lapText, useTelemetryBus } from "./BroadcastHud";
import { freeShareOf, hudZonesOf, rectsOf } from "./hudLayout";

jest.mock("../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => [];
  return { sourceTictactoeImages: resolve };
});

const words = { straight: "STRAIGHT", corner: "CORNER", overtake: "OVT" };
const eraRules = (year) => ({ drs: year >= 2011 && year <= 2025, activeAero: year >= 2026 });
const eraEnergy = (year) => (year === 2009 || (year >= 2011 && year <= 2013) ? "kers" : year >= 2014 ? "ers" : null);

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

describe("nothing out of era (SRS §6)", () => {
  const chipIds = (year, car = { battery: 80 }) => chipsOf({ rules: eraRules(year), energy: eraEnergy(year), wingOpen: 1, battery: car.battery, ersMode: "deploy", words }).map((chip) => chip.id);

  it.each([
    [1976, []],
    [1995, []],
    [2008, []],
    [2009, ["energy"]],
    [2010, []],
    [2012, ["drs", "energy"]],
    [2016, ["drs", "energy"]],
    [2025, ["drs", "energy"]],
    [2026, ["aero", "overtake", "energy"]],
  ])("%i: %j", (year, ids) => {
    expect(chipIds(year)).toEqual(ids);
  });

  it("shows no energy chip without a charge (a car that runs without KERS)", () => {
    expect(chipIds(2012, { battery: null })).toEqual(["drs"]);
  });

  it("lights DRS with the flap open and the 2026 aero by mode, the overtake mode when armed", () => {
    expect(chipsOf({ rules: eraRules(2012), wingOpen: 0.9 })[0]).toMatchObject({ id: "drs", on: true });
    expect(chipsOf({ rules: eraRules(2012), wingOpen: 0.1 })[0]).toMatchObject({ id: "drs", on: false });
    const straight = chipsOf({ rules: eraRules(2026), wingOpen: 1, ersMode: "overtake", words });
    expect(straight[0]).toMatchObject({ id: "aero", label: "STRAIGHT", on: true });
    expect(straight[1]).toMatchObject({ id: "overtake", on: true });
    expect(chipsOf({ rules: eraRules(2026), wingOpen: 0, ersMode: "balanced", words })[0]).toMatchObject({ label: "CORNER", on: false });
  });
});

describe("the onboard band's frame (RF-SIM-01 pose, read only)", () => {
  const pose = { v: 80, gear: 7, rpm: 17320, throttle: 1, brake: 0, wingOpen: 1 };

  it("reads the pose in both units, the gear, the revs and the pedals", () => {
    const frame = telemetryFrameOf({ pose, car: { battery: 55, ersMode: "deploy" }, year: 2012, rules: eraRules(2012), energy: "kers", words });
    expect(frame.speeds).toEqual([
      { unit: "kmh", value: 288 },
      { unit: "mph", value: 179 },
    ]);
    expect(frame.gear).toBe("7");
    expect(frame.rpm).toBe(17300);
    expect(frame.throttle).toBe(1);
    expect(frame.brake).toBe(0);
    expect(frame.shifting).toBe(frame.rpm >= rpmScaleOf(2012).shift);
    expect(frame.chips.map((chip) => chip.id)).toEqual(["drs", "energy"]);
  });

  it("prefers the live store's share over the ledger's %, and lights the chip while it deploys", () => {
    const frame = telemetryFrameOf({ pose, car: { battery: 100, ersMode: "balanced", energyLive: { share: 0.3, deployKw: 60 } }, year: 2012, rules: eraRules(2012), energy: "kers", words });
    expect(frame.chips[1]).toMatchObject({ value: "30%", on: true });
  });

  it("has a key that changes only when something drawn changes", () => {
    const a = telemetryFrameOf({ pose, year: 2012, rules: eraRules(2012) });
    const b = telemetryFrameOf({ pose: { ...pose, rpm: 17310 }, year: 2012, rules: eraRules(2012) });
    const c = telemetryFrameOf({ pose: { ...pose, v: 81 }, year: 2012, rules: eraRules(2012) });
    expect(b.key).toBe(a.key);
    expect(c.key).not.toBe(a.key);
  });

  it("shows nothing it does not have (no pose: dashes, not zeros)", () => {
    const frame = telemetryFrameOf({ pose: {}, year: 1976 });
    expect(frame.speeds[0].value).toBeNull();
    expect(frame.gear).toBe("");
    expect(frame.rpm).toBeNull();
    expect(frame.chips).toEqual([]);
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
  it("the band repaints from the bus without a React render (RNF-02)", () => {
    let bus = null;
    let renders = 0;
    const Host = () => {
      bus = useTelemetryBus();
      renders += 1;
      return <TelemetryBand bus={bus} scale={rpmScaleOf(2012)} who={{ position: 3, code: "BUT", color: "#ff8000" }} />;
    };
    render(<Host />);
    const before = renders;
    act(() => {
      bus.publish(telemetryFrameOf({ pose: { v: 70, gear: 6, rpm: 16000, throttle: 0.5, brake: 0 }, car: { battery: 40 }, year: 2012, rules: eraRules(2012), energy: "kers", words }));
    });
    expect(renders).toBe(before);
    const band = screen.getByTestId("telemetry-band");
    expect(band.textContent).toContain("252");
    expect(band.textContent).toContain("157 mph");
    expect(band.querySelector("svg").getAttribute("aria-label")).toMatch(/252 km\/h/);
    expect(band.querySelectorAll(".bc-chip[data-chip]")).toHaveLength(2);
    expect(band.querySelector('.bc-chip[data-chip="energy"]').textContent).toContain("40%");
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
