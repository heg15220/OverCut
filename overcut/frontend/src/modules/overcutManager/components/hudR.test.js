/**
 * HUD-R of docs/manager/INCIDENTS.md (§3 contract, §7 direction): the live race HUD's incident states and motion.
 * RF-3D-04, RF-CMD-03, RF-WKD-07, RF-DEV-08, RNF-02, RNF-08, RNF-09.
 *
 *   - the §3.1 damage (object, packed `dm`, older SIM-7 shape) into the map of parts; the §3.1 trace fields mirrored
 *   - one mark per tower row, in hud.json incidents.marks.order, from events, motion, damage, pit and fastest lap
 *   - the new banner kinds (damage, failure, dnf, crash) with their words in ES and EN and their icons
 *   - the car seen from above lights each part in place, and says it in words
 *   - the incident icons are one family (grid 24, stroke 1.6, currentColor)
 *   - motion: no infinite loops in the flag banner, the radio wave only while speaking, numbers that tween, nothing
 *     animates width/height/top/left, reduced motion honoured
 */

import React from "react";
import fs from "fs";
import path from "path";
import Ajv from "ajv";
import { render, screen } from "@testing-library/react";
import hudSchema from "../engine/packs/schema/hud.schema.json";
import HUD from "../data/balance/hud.json";
import { MOTION, SMOKE, damageMapOf, damageWords, hasPartDamage, markTone, markWords, mirrorIncident, rowMarkOf, unpackDamage } from "./incidentModel";
import { bannerIconOf, MARK_ICON } from "./incidentIcons";
import { bannerText, eventBanners } from "./hudBanners";
import { damageOf } from "./tacticsHud";
import CarDamageMap from "./CarDamageMap";
import { ICONS_INCIDENT } from "./icons";
import { splitNumber, ease, TweenNumber } from "./motion";
import { speakSecOf, speakingOf } from "./broadcastModel";
import { RadioPlate } from "./BroadcastHud";
import { TimingTower } from "./Broadcast";
import { FAILURE, INCIDENT, incidentRadioText, radioText } from "./texts";
import { carAtPose, incidentRadioOf } from "./incidentModel";
import { incidentAt, packDamage as trailPack, unpackDamage as trailUnpack } from "./raceClock";
import { radioLine, worded } from "./radioLines";
import { hudZonesOf } from "./hudLayout";
import { replayLabel } from "./replay/ReplayOverlay";
import { tvShotOf } from "./tvDirector";

jest.mock("../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => [];
  return { sourceTictactoeImages: resolve };
});

const source = (name) => fs.readFileSync(path.join(__dirname, name), "utf8").replace(/\r\n/g, "\n");

const pack = (fields) => {
  const { order, bits } = HUD.incidents.damagePacking;
  let value = 0;
  let shift = 0;
  order.forEach((field, index) => {
    value += (fields[field] || 0) * 2 ** shift;
    shift += bits[index];
  });
  return value;
};

describe("HUD-R · data", () => {
  it("hud.json passes its schema with the incidents block, the new banner kinds and the radio's speech", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    const valid = ajv.validate(hudSchema, HUD);
    expect(ajv.errors).toBeNull();
    expect(valid).toBe(true);
    ["damage", "failure", "dnf", "crash"].forEach((kind) => expect(HUD.banners.kinds).toContain(kind));
    // INCIDENTS.md §3.1 lists fw(2) rw(2) fl(2) sfl sfr srl srr (2 each) and four puncture bits: 18 bits, not the "20"
    // the text says (amendment proposed in §8).
    expect(HUD.incidents.damagePacking.bits.reduce((sum, value) => sum + value, 0)).toBe(18);
  });
});

describe("HUD-R · §3 damage into the map", () => {
  it("unpacks the trace's 20-bit dm, least significant bit first", () => {
    const packed = pack({ frontWing: 3, rearWing: 1, floor: 2, susp_fr: 2, puncture_rl: 1 });
    const out = unpackDamage(packed);
    expect(out.frontWing).toBe(3);
    expect(out.rearWing).toBe(1);
    expect(out.floor).toBe(2);
    expect(out.susp).toEqual([0, 2, 0, 0]);
    expect(out.puncture).toEqual([false, false, true, false]);
    expect(unpackDamage(-1)).toBeNull();
  });

  it("reads the contract object, the packed integer and the older SIM-7 shape alike", () => {
    const contract = damageMapOf({ damageLive: { frontWing: 2, rearWing: 0, floor: 1, susp: [0, 0, 1, 0], puncture: [true, false, false, false], lossSecPerLap: 1.2 } });
    expect(contract.frontWing).toBe(2);
    expect(contract.floor).toBe(1);
    expect(contract.susp).toEqual([0, 0, 1, 0]);
    expect(contract.puncture[0]).toBe(true);
    const packed = damageMapOf({ damageLive: pack({ rearWing: 2 }) });
    expect(packed.rearWing).toBe(2);
    const legacy = damageMapOf({ damageLive: { frontWing: "heavy", floor: 0.05, puncture: "rr" } });
    expect(legacy.frontWing).toBe(2);
    expect(legacy.puncture).toEqual([false, false, false, true]);
    expect(damageMapOf({ damage: 0, puncture: null })).toBeNull();
  });

  // INC-6: the smoke rate is the trail's `skr`; `sr` is the road-wheel steer (INCIDENTS §8 INC-1) and is never read as smoke.
  it("motion, smoke and limp come from the trace fields and light the map", () => {
    const mirror = { cars: [{ id: "a" }, { id: "b" }] };
    mirrorIncident(mirror, { snapshot: [{ id: "a", mo: MOTION.limp, sk: SMOKE.steam, skr: 70, sr: -120, lp: 0.5 }, { id: "b", dm: pack({ frontWing: 1 }) }] });
    const a = damageMapOf(mirror.cars[0]);
    expect(a.motion).toBe(MOTION.limp);
    expect(a.smoke).toEqual({ kind: SMOKE.steam, rate: 70 });
    expect(a.limp).toBe(0.5);
    expect(hasPartDamage(a)).toBe(true);
    expect(damageMapOf(mirror.cars[1]).frontWing).toBe(1);
  });

  it("every lit part has its words (RNF-09)", () => {
    const map = damageMapOf({ damageLive: { frontWing: 3, rearWing: 1, floor: 0, susp: [0, 2, 0, 0], puncture: [false, false, false, true] }, incidentLive: { smoke: { kind: SMOKE.fire, rate: 90 }, limp: 0.4 } });
    const keys = damageWords(map).map((line) => line.key);
    expect(keys).toEqual(["frontWing", "rearWing", "susp_fr", "tyre_rr", "engine", "limp"]);
    damageWords(map).forEach((line) => expect(line.text.length).toBeGreaterThan(3));
  });

  it("the card's damage reads the contract too: suspension levels make the verdict, the puncture its wheel", () => {
    const damage = damageOf({ damageLive: { frontWing: 0, rearWing: 2, floor: 0, susp: [0, 0, 2, 0], puncture: [false, true, false, false] } });
    expect(damage.parts.rearWing.state).toBe("heavy");
    expect(damage.parts.susp_rl.state).toBe("heavy");
    expect(damage.puncture.wheel).toBe("fr");
  });
});

describe("HUD-R · the tower's one mark per car", () => {
  const at = (type, extra = {}) => ({ type, carId: "a", at: 10, ...extra });

  it("follows hud.json incidents.marks.order", () => {
    expect(rowMarkOf({ carId: "a", events: [at("mistake", { kind: "spin" })], tau: 12 }).kind).toBe("spin");
    expect(rowMarkOf({ carId: "a", events: [at("impact", { kind: "wall" }), at("mistake", { kind: "spin" })], tau: 12 }).kind).toBe("crash");
    expect(rowMarkOf({ carId: "a", events: [at("dnf", { reason: "mechanical" })], tau: 500, out: true }).kind).toBe("failure");
    expect(rowMarkOf({ carId: "a", events: [], tau: 0, out: true }).kind).toBe("retired");
    expect(rowMarkOf({ carId: "a", events: [at("penalty")], tau: 12 }).kind).toBe("penalty");
    expect(rowMarkOf({ carId: "a", events: [at("investigation")], tau: 100 }).kind).toBe("investigation");
    expect(rowMarkOf({ carId: "a", pose: { inPit: true }, tau: 0 }).kind).toBe("pit");
    expect(rowMarkOf({ carId: "a", fastest: true, tau: 0 }).kind).toBe("fastest");
    expect(rowMarkOf({ carId: "a", tau: 0 })).toBeNull();
  });

  it("an event's mark lasts holdSec of race time; a retirement keeps its cause", () => {
    const hold = HUD.incidents.marks.holdSec;
    expect(rowMarkOf({ carId: "a", events: [at("mistake", { kind: "spin" })], tau: 10 + hold + 1 })).toBeNull();
    expect(rowMarkOf({ carId: "a", events: [at("dnf", { reason: "accident" })], tau: 10 + hold * 10, out: true }).kind).toBe("crash");
  });

  it("the §3 motion and damage mark the car while they hold", () => {
    expect(rowMarkOf({ carId: "a", map: damageMapOf({ incidentLive: { motion: MOTION.slide } }) }).kind).toBe("spin");
    expect(rowMarkOf({ carId: "a", map: damageMapOf({ incidentLive: { motion: MOTION.crashed } }) }).kind).toBe("crash");
    expect(rowMarkOf({ carId: "a", map: damageMapOf({ damageLive: { frontWing: 1, susp: [0, 0, 0, 0] } }) }).kind).toBe("damage");
    expect(rowMarkOf({ carId: "a", map: damageMapOf({ incidentLive: { smoke: { kind: SMOKE.oil, rate: 50 } } }) }).kind).toBe("failure");
  });

  it("every mark has its icon, its tone and its words", () => {
    HUD.incidents.marks.order.forEach((kind) => {
      expect(MARK_ICON[kind]).toBeTruthy();
      expect(markWords(kind).length).toBeGreaterThan(2);
      expect(["neg", "warn", "info", "best", "quiet"]).toContain(markTone(kind));
    });
  });

  it("the tower paints the mark with its words and keeps the incident fallback", () => {
    const rows = [
      { id: "a", position: 1, code: "LEC", color: "#dc0000", value: "Leader", flags: { mark: { kind: "crash", recent: true } } },
      { id: "b", position: 2, code: "VER", color: "#1e41ff", value: "+0.200", flags: { mark: { kind: "fastest" } } },
      { id: "c", position: 3, code: "NOR", color: "#ff8000", value: "+0.400", flags: { incident: true } },
    ];
    const { container } = render(<TimingTower label="Torre" title="Race" rows={rows} />);
    expect(screen.getByTitle(INCIDENT.mark.crash())).toHaveAttribute("data-tone", "neg");
    expect(screen.getByTitle(INCIDENT.mark.fastest())).toHaveAttribute("data-tone", "best");
    expect(container.querySelector('[data-tag="incident"]')).not.toBeNull();
    expect(container.querySelectorAll(".lv-row__mark svg.mn-ico")).toHaveLength(3);
    expect(screen.getByText("+0.200")).toBeInTheDocument();
  });
});

describe("HUD-R · incident banners", () => {
  const names = { a: "Esteban Ocon", b: "Pierre Gasly" };
  const events = [
    { type: "partLost", carId: "a", part: "frontWing", at: 10 },
    { type: "failure", carId: "a", component: "engine", smoke: SMOKE.steam, phase: "symptom", at: 20 },
    { type: "failure", carId: "a", component: "engine", phase: "stop", at: 30 },
    { type: "dnf", carId: "a", reason: "mechanical", component: "gearbox", at: 40 },
    { type: "impact", carId: "b", kind: "wall", speedKmh: 180, at: 50 },
  ];

  it("partLost, failure (its symptom), dnf and impact earn damage, failure, dnf and crash banners", () => {
    const banners = eventBanners({ events, isUser: () => true });
    expect(banners.map((banner) => banner.kind)).toEqual(["damage", "failure", "dnf", "crash"]);
  });

  it("each says what happened, and has an icon", () => {
    const banners = eventBanners({ events, isUser: () => true });
    const words = banners.map((banner) => bannerText(banner, names));
    expect(words[0].line).toContain(INCIDENT.part.frontWing());
    expect(words[1].line).toContain(INCIDENT.component.engine());
    expect(words[1].line).toContain(INCIDENT.smoke[SMOKE.steam]());
    expect(words[2].line).toContain(INCIDENT.component.gearbox());
    expect(words[3].line).toContain(INCIDENT.impact.wall());
    banners.forEach((banner) => expect(bannerIconOf(banner)).toBeTruthy());
  });

  it("every new word exists in Spanish and English (RNF-08)", () => {
    const text = source("texts.js");
    const block = text.slice(text.indexOf("export const INCIDENT"), text.indexOf("export const TACTIC"));
    const calls = block.match(/t\("[^"]*", "[^"]*"\)|t\(`[^`]*`, `[^`]*`\)/g) || [];
    expect(calls.length).toBeGreaterThan(50);
  });
});

describe("HUD-R · the car seen from above", () => {
  it("lights each part in place with its level, the puncture and the engine's smoke, and labels it in words", () => {
    const map = damageMapOf({ damageLive: { frontWing: 3, rearWing: 1, floor: 2, susp: [2, 0, 0, 0], puncture: [false, false, true, false] }, incidentLive: { smoke: { kind: SMOKE.oil, rate: 40 }, limp: 0.6 } });
    const { container } = render(<CarDamageMap map={map} />);
    const part = (name) => container.querySelector(`[data-part="${name}"]`);
    expect(part("frontWing").getAttribute("data-level")).toBe("3");
    expect(part("rearWing").getAttribute("data-level")).toBe("1");
    expect(part("floor").getAttribute("data-level")).toBe("2");
    expect(part("susp_fl").getAttribute("data-level")).toBe("2");
    expect(part("tyre_rl").hasAttribute("data-puncture")).toBe(true);
    expect(part("engine").getAttribute("data-smoke")).toBe(String(SMOKE.oil));
    expect(screen.getByTestId("car-damage-map")).toHaveAttribute("data-limp");
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain(INCIDENT.part.frontWing());
  });
});

describe("HUD-R · icons", () => {
  it("the incident icons are one family: grid 24, stroke 1.6, currentColor, named for screen readers on demand", () => {
    Object.entries(ICONS_INCIDENT).forEach(([name, Icon]) => {
      const { container, unmount } = render(<Icon size={16} title={name} />);
      const svg = container.querySelector("svg");
      expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
      expect(svg.getAttribute("stroke-width")).toBe("1.6");
      expect(svg.getAttribute("stroke")).toBe("currentColor");
      expect(svg.querySelector("title").textContent).toBe(name);
      unmount();
    });
    expect(Object.keys(ICONS_INCIDENT)).toEqual(expect.arrayContaining(["IconSpin", "IconCrash", "IconFrontWing", "IconRearWing", "IconSuspension", "IconPuncture", "IconEngineSmoke", "IconSteam", "IconFire", "IconGearbox", "IconBrakes", "IconMarshal", "IconDoubleYellow", "IconDebris"]));
  });
});

describe("HUD-R · motion (RNF-02)", () => {
  it("no infinite loop in the flag banner, its keyframes move only transform and opacity, one beat", () => {
    const css = source("styles/flagBanner.css");
    expect(css).not.toMatch(/infinite/);
    expect(css).not.toMatch(/repeating-linear-gradient|linear-gradient/);
    expect(css).toMatch(/fb-beat var\(--fb-beat[^;]* 1 both/);
  });

  it("the radio's waveform loops only while the message is spoken", () => {
    const css = source("styles/broadcast.css");
    const loops = css.split("\n}").filter((block) => /infinite/.test(block));
    expect(loops).toHaveLength(1);
    expect(loops[0]).toMatch(/\.bc-radio\[data-speaking\] \.bc-radio__wave i/);
    const message = { carId: "a", kind: "box" };
    const text = "Box, box, box. Mediums.";
    expect(speakSecOf(text)).toBeGreaterThanOrEqual(HUD.broadcast.radio.speakMinSec);
    expect(speakingOf(0.5, text)).toBe(true);
    expect(speakingOf(HUD.broadcast.radio.speakMaxSec + 1, text)).toBe(false);
    const { rerender } = render(<RadioPlate radio={{ message, at: 10, age: 0.5 }} name="LEC" color="#dc0000" text={text} />);
    expect(screen.getByTestId("radio-plate")).toHaveAttribute("data-speaking");
    rerender(<RadioPlate radio={{ message, at: 10, age: 7 }} name="LEC" color="#dc0000" text={text} />);
    expect(screen.getByTestId("radio-plate")).not.toHaveAttribute("data-speaking");
  });

  it("the HUD's styles never animate width, height, top or left, and use the theme's durations", () => {
    ["styles/flagBanner.css", "styles/broadcast.css", "styles/hud.css", "styles/tower.css", "styles/driverCard.css"].forEach((name) => {
      const css = source(name);
      (css.match(/transition:[^;]*;/g) || []).forEach((rule) => expect(rule).not.toMatch(/\b(width|height|top|left|all)\b/));
      (css.match(/@keyframes[\s\S]*?\n}\n/g) || []).forEach((block) => {
        [...block.matchAll(/^\s+([a-z-]+):/gm)].forEach((match) => expect(["transform", "opacity"]).toContain(match[1]));
      });
      // Durations are the theme's tokens or hud.json's (a var() fallback may carry the token's value).
      (css.match(/animation:[^;]*;/g) || []).forEach((rule) => expect(rule.replace(/var\([^()]*\)/g, "")).not.toMatch(/\d+ms/));
      expect(css).toMatch(/prefers-reduced-motion: reduce/);
    });
  });

  it("numbers split into sign, figure and unit, and the curve is --mn-ease", () => {
    expect(splitNumber("+1.190")).toEqual({ sign: "+", value: 1.19, decimals: 3, comma: false, suffix: "" });
    expect(splitNumber("2.4 s")).toMatchObject({ value: 2.4, decimals: 1, suffix: " s" });
    expect(splitNumber("Leader")).toBeNull();
    expect(splitNumber("1:30.000")).toBeNull();
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeGreaterThan(0.5);
  });

  it("a tweened number shows its value at once in tests and with reduced motion", () => {
    const { rerender, container } = render(<TweenNumber value="+1.190" />);
    expect(container.textContent).toBe("+1.190");
    rerender(<TweenNumber value="+0.950" />);
    expect(container.textContent).toBe("+0.950");
  });
});

// ------------------------------------------------------------------ INC-6 (INCIDENTS.md §5, §8; RF-CMD-03, RF-WKD-07, RNF-08, RNF-09)

describe("INC-6 · the HUD on the engine's real incident data", () => {
  it("the card and the tower read the trail at the clock of the pictures: dm (18 bits LSB first), motion, smoke from skr, limp", () => {
    // Two worker snapshots as raceSession.js sends them (INC_TRAIL_KEYS): the car hits the wall between them.
    const a = { mo: [0], yw: [0], sf: [0], sk: [0], skr: [0], dm: [0], lp: [100] };
    const b = { mo: [5], yw: [40], sf: [4], sk: [2], skr: [60], dm: [trailPack({ frontWing: 2, susp: [0, 2, 0, 0], puncture: [false, false, false, true] })], lp: [55] };
    // Damage, smoke and limp start at the impact sample, never at the
    // midpoint of the interpolation interval leading up to it.
    const before = incidentAt(a, b, 0.9, 0);
    expect(before).toMatchObject({ damage: null, motion: 0, smoke: null, limp: 1 });
    const pose = incidentAt(a, b, 1, 0);
    const car = { id: "x", damageLive: { frontWing: "perfect", floor: "perfect", lossSecPerLap: 1.7 } };
    const map = damageMapOf(carAtPose(car, pose));
    expect(map.frontWing).toBe(2);
    expect(map.susp).toEqual([0, 2, 0, 0]);
    expect(map.puncture).toEqual([false, false, false, true]);
    expect(map.smoke).toEqual({ kind: SMOKE.steam, rate: 60 });
    expect(map.motion).toBe(MOTION.limp);
    expect(map.limp).toBeCloseTo(0.55, 5);
    expect(map.lossSecPerLap).toBe(1.7);
    expect(rowMarkOf({ carId: "x", pose, map, events: [], tau: 0 }).kind).toBe("failure");
    // The same 18 bits as the HUD's own unpacking (hud.json damagePacking) and the view's.
    const packed = b.dm[0];
    expect(unpackDamage(packed)).toMatchObject({ frontWing: 2, susp: [0, 2, 0, 0] });
    expect(trailUnpack(packed)).toMatchObject({ frontWing: 2, susp: [0, 2, 0, 0] });
    // Before the hit (the snapshot before): nothing lit, though the worker's latest snapshot already says so.
    expect(damageMapOf(carAtPose({ id: "x", damageLive: { frontWing: "heavy" } }, incidentAt(a, b, 0.1, 0)))).toBeNull();
    // Without the contract in the trail the car is shown as the worker sent it.
    const plain = { id: "y", damageLive: { frontWing: "light" } };
    expect(carAtPose(plain, { progress: 1 })).toBe(plain);
  });

  it("the snapshot's own damage (SIM-7 words with the §3.1 integers in states) lights every part", () => {
    const map = damageMapOf({ damageLive: { frontWing: "perfect", floor: "light", puncture: false, lossSecPerLap: 0.6, states: { frontWing: 0, rearWing: 2, floor: 1, sidepod: 0, susp: [0, 0, 1, 0], puncture: [false, false, false, false] } } });
    expect(map).toMatchObject({ rearWing: 2, floor: 1, susp: [0, 0, 1, 0], lossSecPerLap: 0.6 });
  });

  it("banners: a car-to-car impact names both cars, a brush is no crash, failures and retirements say what broke", () => {
    const names = { a: "Ana Uno", b: "Bea Dos" };
    const events = [
      { type: "impact", carId: "a", other: "b", kind: "car", severity: 0.5, at: 10 },
      { type: "impact", carId: "a", kind: "wall", severity: HUD.banners.byKind.crash.minSeverity / 2, at: 20 },
      { type: "failure", carId: "a", component: "cooling", smoke: 2, phase: "symptom", at: 30 },
      { type: "dnf", carId: "b", reason: "mechanical", component: "ice", failure: "engineBlowUp", at: 40 },
    ];
    const out = eventBanners({ events, isUser: () => false });
    expect(out.map((banner) => banner.kind)).toEqual(["crash", "failure", "dnf"]);
    expect(out[0].otherId).toBe("b");
    expect(bannerText(out[0], names).line).toBe("Ana Uno · Bea Dos");
    expect(bannerText(out[1], names).line).toBe(`Ana Uno · ${FAILURE.cooling()} · ${INCIDENT.smoke[2]()}`);
    expect(bannerText(out[2], names).line).toBe(`Bea Dos · ${FAILURE.engineBlowUp()}`);
  });

  it("the radio of your incidents: from the engine's events, yours only, with words, the same every time", () => {
    const events = [
      { type: "mistake", kind: "spin", carId: "u", at: 5 },
      { type: "mistake", kind: "lockup", carId: "u", at: 6 },
      { type: "impact", carId: "u", other: "r", kind: "car", severity: 0.6, at: 9 },
      { type: "partLost", carId: "u", part: "frontWing", at: 9.02 },
      { type: "failure", carId: "u", component: "engineFire", smoke: 4, phase: "symptom", at: 20 },
      { type: "failure", carId: "u", component: "engineFire", smoke: 4, phase: "stop", at: 25 },
      { type: "dnf", carId: "u", reason: "accident", at: 30 },
      { type: "mistake", kind: "spin", carId: "r", at: 40 },
      { type: "impact", carId: "u", kind: "wall", severity: 0.9 },
    ];
    const radio = incidentRadioOf(events, ["u"]);
    expect(radio.map((m) => m.kind)).toEqual(["incident-spin", "incident-impact", "incident-failure", "incident-out"]);
    expect(radio).toEqual(incidentRadioOf(events, ["u"]));
    const names = { u: "Uma Tres", r: "Rita Cuatro" };
    radio.forEach((message) => {
      const text = radioLine(null, message, names);
      expect(text.length).toBeGreaterThan(10);
      expect(text).toContain("Uma Tres");
    });
    expect(radioLine(null, radio[1], names)).toContain("Rita Cuatro");
    // Each kind has its ES and its EN line (RNF-08): every case answers through t(es, en).
    const text = source("texts.js");
    const body = text.slice(text.indexOf("export const incidentRadioText"), text.indexOf("export const duelEvent"));
    ["incident-spin", "incident-wide", "incident-impact", "incident-part", "incident-failure", "incident-out"].forEach((kind) => expect(body).toContain(`case "${kind}"`));
    expect((body.match(/\bt\(`/g) || []).length).toBeGreaterThanOrEqual(10);
    expect(incidentRadioText({ kind: "incident-part", carId: "u", part: "rearWing" }, names)).toContain(INCIDENT.part.rearWing().toLowerCase());
  });

  it("HUD-R2 open item: the radio plate never gets a message without words (battle radio, spray)", () => {
    const names = { u: "Uma Tres", r: "Rita Cuatro" };
    const messages = [
      { kind: "battle-gaining", carId: "u", otherId: "r", gap: 1.2, gain: 0.3, at: 1 },
      { kind: "battle-lost", carId: "u", otherId: "r", at: 2 },
      { kind: "spray", carId: "u", loss: 0.4, cleanAir: true, at: 3 },
      { kind: "something-new", carId: "u", at: 4 },
    ];
    expect(radioText(null, messages[0], names)).toBe("");
    expect(radioLine(null, messages[0], names)).toContain("Rita Cuatro");
    expect(radioLine(null, messages[2], names)).toContain("Uma Tres");
    expect(worded(messages, null, names).map((m) => m.kind)).toEqual(["battle-gaining", "battle-lost", "spray"]);
    const live = source("LiveRace.js");
    expect(live).toMatch(/radioNowOf\(teamRadio\.filter/);
    expect(live).toMatch(/text=\{radioLine\(career, radioOn\.message, names\)\}/);
  });

  it("HUD-R2 open item: an onboard shot keeps the lower third, over the band, in one zone that clears the cards", () => {
    expect(HUD.broadcast.plate.views).toContain("onboard");
    const box = { w: 1920, h: 1080 };
    const state = { cards: [{ open: false }, { open: false }], mid: true, towerRows: 10, towerFlag: true, towerModes: true, feedOpen: false, map: true, radio: false };
    const band = hudZonesOf(box, { ...state, centre: "telemetry" }).rects.centre;
    const both = hudZonesOf(box, { ...state, centre: "telemetry", centrePlate: true }).rects.centre;
    expect(both.h).toBe(band.h + HUD.layout.gapPx + HUD.broadcast.plate.heightPx);
    expect(both.y + both.h).toBe(band.y + band.h);
    const live = source("LiveRace.js");
    expect(live).toMatch(/centrePlate: showBand && showPlate/);
    expect(live).toMatch(/bc-stack\$\{showPlate \? " has-plate" : ""\}/);
    // The TV director's onboard insert is an onboard picture: the band and its lower third.
    expect(live).toMatch(/director\.current\?\.shotKind === "insert" && director\.current\?\.camType === "onboard"/);
  });

  it("the replay and the TV say what they show: an incident, its car", () => {
    expect(replayLabel("incident")).not.toBe(replayLabel("unknown-trigger"));
    const rows = [{ car: { id: "a", name: "Ana Uno" }, position: 1, pose: { x: 0, y: 0, heading: 0, progress: 1.2 } }];
    expect(tvShotOf({ focusId: "a", rows, now: 0, tau: 0 }).label).toBe("Ana Uno");
  });
});
