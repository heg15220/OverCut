/**
 * FLAG-HUD (2026-12-08; F1M24-GAMEPLAY §2.11-2.12 flag-header-sectors, event-banners, sc-pose-from-sim;
 * RF-SIM-10, RF-3D-04, RNF-02, RNF-07, RNF-08, RNF-09, SRS §6.2): race control's flag graphic.
 *   - hud.json flagBanner validates against its schema; colours are theme variables, never raw values
 *   - era rules: no safety car before 1993, no VSC before 2015; red flag and yellows in every era
 *   - one flag at a time, by hud.json priority (red > SC in this lap > SC > VSC ending > VSC > double yellow > yellow > green)
 *   - yellows say their sectors and corners and since when; the green follows the end of a neutralisation for
 *     greenHoldSimSec, never after the chequered flag
 *   - the key changes with the flag, not with the safety car's phase (one entrance per flag)
 *   - the zone sits under the playback bar, clear of the onboard band and the driver cards
 *   - the component paints the words (ES/EN from broadcastTexts.js) and is static with prefers-reduced-motion
 */

import React from "react";
import fs from "fs";
import path from "path";
import Ajv from "ajv";
import { render, screen } from "@testing-library/react";
import hudSchema from "../engine/packs/schema/hud.schema.json";
import HUD from "../data/balance/hud.json";
import { BROADCAST_TEXTS, bt } from "./broadcastTexts";
import { FLAG_KINDS, flagBannerOf, flagCandidatesOf, flagStyleOf } from "./flagBannerModel";
import { hudZonesOf } from "./hudLayout";
import FlagBanner from "./FlagBanner";

const rulesFor = (year) => ({ raceControl: { safetyCar: year >= 1993, vsc: year >= 2015 } });
const SC = { from: 100, to: Infinity, virtual: false, red: false };
const VSC = { from: 100, to: Infinity, virtual: true, red: false };
const RED = { from: 100, to: Infinity, virtual: false, red: true };
const circuit = { sectors: [0, 0.33, 0.66], corners: [] };

const source = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");

describe("FLAG-HUD · data (RNF-07)", () => {
  it("hud.json with its flagBanner block passes the schema", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    expect(ajv.validate(hudSchema, HUD)).toBe(true);
    expect(ajv.errors).toBeNull();
  });

  it("every kind has a priority, a theme colour variable and a title in Spanish and English", () => {
    FLAG_KINDS.forEach((kind) => {
      expect(Number.isInteger(HUD.flagBanner.priority[kind])).toBe(true);
      expect(HUD.flagBanner.colorVar[kind]).toMatch(/^--mn-flag-/);
      expect(BROADCAST_TEXTS[`flagTitle_${kind}`].es.length).toBeGreaterThan(0);
      expect(BROADCAST_TEXTS[`flagTitle_${kind}`].en.length).toBeGreaterThan(0);
    });
  });

  it("the component and its model write no words inline and no colour values (RNF-07, RNF-08)", () => {
    ["flagBannerModel.js", "FlagBanner.js"].forEach((file) => {
      const code = source(file);
      expect(code).not.toMatch(/\bt\(\s*["'`]/);
      expect(code).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    });
  });
});

describe("FLAG-HUD · era rules (SRS §6.2)", () => {
  it("no safety car before 1993, no VSC before 2015", () => {
    expect(flagBannerOf({ rules: rulesFor(1992), tau: 120, window: SC })).toBeNull();
    expect(flagBannerOf({ rules: rulesFor(1993), tau: 120, window: SC }).kind).toBe("sc");
    expect(flagBannerOf({ rules: rulesFor(2014), tau: 120, window: VSC })).toBeNull();
    expect(flagBannerOf({ rules: rulesFor(2015), tau: 120, window: VSC }).kind).toBe("vsc");
    expect(flagBannerOf({ rules: rulesFor(2014), tau: 120, window: VSC, vscEnding: true })).toBeNull();
  });

  it("the red flag and the yellows in every era", () => {
    expect(flagBannerOf({ rules: rulesFor(1976), tau: 120, window: RED }).kind).toBe("red");
    expect(flagBannerOf({ rules: rulesFor(1976), tau: 120, red: true, redSince: 90 }).kind).toBe("red");
    expect(flagBannerOf({ rules: rulesFor(1976), tau: 120, yellows: [{ corner: 3, sector: 1 }] }).kind).toBe("yellow");
  });

  it("no green after a safety car the era did not have", () => {
    expect(flagBannerOf({ rules: rulesFor(1990), tau: 205, windows: [{ ...SC, to: 200 }] })).toBeNull();
    expect(flagBannerOf({ rules: rulesFor(2010), tau: 205, windows: [{ ...SC, to: 200 }] }).kind).toBe("green");
  });
});

describe("FLAG-HUD · priority", () => {
  const rules = rulesFor(2024);
  it("red over everything, SC in this lap over SC, VSC ending over VSC, SC over yellows", () => {
    expect(flagBannerOf({ rules, tau: 120, red: true, redSince: 110, window: RED, yellows: [{ corner: 2, double: true }] }).kind).toBe("red");
    expect(flagBannerOf({ rules, tau: 120, window: SC, inThisLap: true }).kind).toBe("scInThisLap");
    expect(flagBannerOf({ rules, tau: 120, window: SC, yellows: [{ corner: 4, sector: 2 }] }).kind).toBe("sc");
    expect(flagBannerOf({ rules, tau: 120, window: VSC, vscEnding: true }).kind).toBe("vscEnding");
    const all = flagCandidatesOf({ rules, tau: 120, window: SC, inThisLap: true, yellows: [{ corner: 4 }] }).map((c) => c.kind);
    expect(all).toEqual(["scInThisLap", "sc", "yellow"]);
  });

  it("a double yellow among the zones makes the flag a double yellow", () => {
    const banner = flagBannerOf({ rules, tau: 120, yellows: [{ corner: 4, sector: 2 }, { corner: 9, sector: 3, double: true }], circuit });
    expect(banner.kind).toBe("doubleYellow");
    expect(banner.title).toBe(bt("flagTitle_doubleYellow"));
    expect(banner.chips).toEqual([`${bt("flagSectors")} 2 · 3`, `${bt("flagTurn")}4 ${bt("flagTurn")}9`]);
  });

  it("hud.json priority decides: the order follows the data", () => {
    const hud = { ...HUD, flagBanner: { ...HUD.flagBanner, priority: { ...HUD.flagBanner.priority, yellow: 999 } } };
    expect(flagBannerOf({ rules, tau: 120, window: SC, yellows: [{ corner: 1 }], hud }).kind).toBe("yellow");
  });
});

describe("FLAG-HUD · yellows, since when, green", () => {
  const rules = rulesFor(2024);
  const lapAt = (time) => Math.floor(time / 90) + 1;

  it("a yellow says its sector (from the circuit when the engine gives none), its corner and since when", () => {
    const events = [{ type: "yellow", corner: 7, t: 150 }, { type: "yellow", corner: 7, t: 400 }, { type: "yellow", corner: 7, t: 900 }];
    const banner = flagBannerOf({ rules, tau: 420, yellows: [{ corner: 7, s: 0.5 }], events, timeOf: (event) => event.t, circuit, lapAt });
    expect(banner.kind).toBe("yellow");
    expect(banner.chips).toEqual([`${bt("flagSector")} 2`, `${bt("flagTurn")}7`]);
    expect(banner.since).toBe(`${bt("flagSinceLap")} ${lapAt(400)}`);
    expect(banner.active).toBe(true);
  });

  it("the green holds greenHoldSimSec after the window ends, then goes; none after the flag", () => {
    const windows = [{ ...SC, to: 300 }];
    const hold = HUD.flagBanner.greenHoldSimSec;
    const green = flagBannerOf({ rules, tau: 300 + hold / 2, windows });
    expect(green.kind).toBe("green");
    expect(green.line).toBe(bt("flagGreenAfterSc"));
    expect(green.active).toBe(false);
    expect(flagBannerOf({ rules, tau: 300 + hold + 1, windows })).toBeNull();
    expect(flagBannerOf({ rules, tau: 300 + hold / 2, windows, finished: true })).toBeNull();
    expect(flagBannerOf({ rules, tau: 299, windows })).toBeNull();
  });

  it("the green after a VSC and after a red flag's restart (quick mode)", () => {
    expect(flagBannerOf({ rules, tau: 302, windows: [{ ...VSC, to: 300 }] }).line).toBe(bt("flagGreenAfterVsc"));
    expect(flagBannerOf({ rules, tau: 302, restartAt: 300 }).line).toBe(bt("flagGreenAfterRed"));
  });

  it("the key follows the flag, not the safety car's phase", () => {
    const a = flagBannerOf({ rules, tau: 120, window: SC, phase: "DEPLOYED" });
    const b = flagBannerOf({ rules, tau: 160, window: SC, phase: "TRAIN" });
    expect(a.key).toBe(b.key);
    expect(a.line).not.toBe(b.line);
    expect(flagBannerOf({ rules, tau: 160, window: SC, inThisLap: true }).key).not.toBe(a.key);
  });

  it("the style refers to the theme's flag colour and hud.json's timings", () => {
    const style = flagStyleOf(flagBannerOf({ rules, tau: 120, window: SC }));
    expect(style["--fb-flag"]).toBe("var(--mn-flag-sc)");
    expect(style["--fb-enter"]).toBe(`${HUD.flagBanner.motion.enterMs}ms`);
    expect(flagStyleOf(null)).toEqual({});
  });

  it("disabled in hud.json: no banner", () => {
    const hud = { ...HUD, flagBanner: { ...HUD.flagBanner, enabled: false } };
    expect(flagBannerOf({ rules, tau: 120, window: SC, hud })).toBeNull();
  });
});

describe("FLAG-HUD · zone and component", () => {
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  it("the flag zone sits under the playback bar, clear of every other block", () => {
    [
      [1280, 720],
      [1920, 1080],
    ].forEach(([w, h]) => {
      const zones = hudZonesOf({ w, h }, { cards: [{ open: true }, { open: false }], mid: true, centre: "telemetry", radio: true, flag: true });
      const { flag, play, tower, status, centre, side, radio, mid, cards } = zones.rects;
      expect(flag).toBeTruthy();
      expect(flag.y).toBeGreaterThanOrEqual(play.y + play.h);
      [tower, status, play, centre, side, radio, mid, ...cards].filter(Boolean).forEach((rect) => expect(overlap(flag, rect)).toBe(false));
    });
    expect(hudZonesOf({ w: 1280, h: 720 }, {}).rects.flag).toBeNull();
  });

  it("paints the flag's words with its kind", () => {
    const banner = flagBannerOf({ rules: rulesFor(2024), tau: 120, window: SC, phase: "TRAIN" });
    const { container } = render(<FlagBanner banner={banner} />);
    expect(screen.getByRole("status")).toHaveTextContent(bt("flagTitle_sc"));
    expect(container.querySelector(".fb").getAttribute("data-kind")).toBe("sc");
    expect(container.querySelector(".fb__code").textContent).toBe("SC");
  });

  it("static with prefers-reduced-motion, and only transform and opacity animate (RNF-02)", () => {
    const css = source("styles/flagBanner.css").replace(/\r\n/g, "\n");
    expect(css).toMatch(/prefers-reduced-motion: reduce/);
    const frames = css.match(/@keyframes[\s\S]*?\n}\n/g) || [];
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((block) => {
      const props = [...block.matchAll(/^\s+([a-z-]+):/gm)].map((match) => match[1]);
      props.forEach((prop) => expect(["transform", "opacity"]).toContain(prop));
    });
  });

  it("LiveRace paints the flag graphic from the model, in its zone", () => {
    const code = source("LiveRace.js");
    expect(code).toMatch(/flagBannerOf\(/);
    expect(code).toMatch(/data-zone="flag"/);
    expect(code).not.toMatch(/scBannerOf\(/);
  });
});
