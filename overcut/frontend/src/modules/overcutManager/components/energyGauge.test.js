/**
 * HUD-PIT HP-1 (docs/manager/HUD-PIT.md §2.2, §2.3, §2.6): the body of components/energyGauge.js, the battery / boost
 * gauge of the onboard band and the driver card, drawn from components/energyModel.js (the view's cases of the model).
 * RF-SIM-05, RF-SIM-08, RNF-02, RNF-07, RNF-08, RNF-09, SRS 6.2.
 *
 *   - names by kind and system (never years): KERS · lap (allowance), ERS, Battery (2026), Boost (turbo)
 *   - the parts: value, direction with its word, the lap's bars (no deploy bar without a limit: 2026), the overtake
 *     segment only with the overtake mode, the boost ladder with the level in use
 *   - levels low / empty from hud.json energy.lowShare / emptyShare, in words too
 *   - paint repaints the drawn parts in place (no new nodes) and skips identical models (RNF-02)
 *   - every word of broadcastTexts.js has Spanish and English (RNF-08), and the gauge carries no inline words
 */

import React from "react";
import fs from "fs";
import path from "path";
import { render, screen } from "@testing-library/react";
import HUD from "../data/balance/hud.json";
import { rulesFor } from "../engine/rules";
import { BROADCAST_TEXTS, boostWord, bt } from "./broadcastTexts";
import { EnergyGauge, fillOf, gaugeLabelOf, gaugeWordsOf, levelOf, paint } from "./energyGauge";
import { energyGaugeOf } from "./energyModel";

const E = HUD.broadcast.telemetry.energy;
const live = (over = {}) => ({ soc: 2, share: 0.5, deployKw: 0, storeDeployKw: 0, harvestKw: 0, clipping: false, lapDeploy: 1.2, lapHarvest: 0.6, overtakeArmed: false, overtakeActive: false, storeMJ: 4, deployLimitMJ: 4, harvestLimitMJ: 2, ...over });

describe("energyGauge.js · names and words (RNF-08, RNF-09)", () => {
  it("names the gauge by its kind and system", () => {
    expect(gaugeLabelOf(energyGaugeOf(rulesFor(2012), { battery: 100, energyLive: live({ storeMJ: 0.4 }) }, {}))).toBe(bt("gaugeKers"));
    expect(gaugeLabelOf(energyGaugeOf(rulesFor(2016), { battery: 80, energyLive: live() }, {}))).toBe(bt("gaugeErs"));
    expect(gaugeLabelOf(energyGaugeOf(rulesFor(2026), { battery: 80, energyLive: live() }, {}))).toBe(bt("gaugeBattery"));
    expect(gaugeLabelOf(energyGaugeOf(rulesFor(1985), { turbo: true, boost: "race", battery: null }, {}))).toBe(bt("gaugeBoost"));
    expect(gaugeLabelOf(null)).toBe("");
  });

  it("every word of broadcastTexts.js has its Spanish and its English", () => {
    Object.entries(BROADCAST_TEXTS).forEach(([key, entry]) => {
      expect(typeof entry.es).toBe("string");
      expect(typeof entry.en).toBe("string");
      expect(entry.es.trim().length).toBeGreaterThan(0);
      expect(entry.en.trim().length).toBeGreaterThan(0);
      expect(bt(key)).toMatch(new RegExp(`^(${entry.es.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}|${entry.en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})$`));
    });
    ["low", "race", "high", "qualifying"].forEach((level) => expect(boostWord(level)).toBe(bt(`boost${level.charAt(0).toUpperCase()}${level.slice(1)}`)));
    expect(boostWord("unknown")).toBe("unknown");
  });

  it("the gauge and the band write no words inline: they come from broadcastTexts.js", () => {
    const gauge = fs.readFileSync(path.join(__dirname, "energyGauge.js"), "utf8");
    expect(gauge).not.toMatch(/\bt\(\s*["'`]/);
    const band = fs.readFileSync(path.join(__dirname, "BroadcastHud.js"), "utf8");
    const bandBody = band.slice(band.indexOf("export const TelemetryBand"), band.indexOf("/** The live speed and gear"));
    expect(bandBody).not.toMatch(/\bt\(\s*["'`]/);
  });

  it("levels low and empty from hud.json, said in words; boost has none", () => {
    const at = (share) => ({ kind: "charge", system: "ers", share, dir: "neutral", clipping: false });
    expect(levelOf(at(0.5))).toBe("ok");
    expect(levelOf(at(E.lowShare))).toBe("low");
    expect(levelOf(at(E.emptyShare))).toBe("empty");
    expect(levelOf({ kind: "boost", share: 1.08 })).toBeNull();
    expect(gaugeWordsOf(at(E.lowShare / 2))).toMatch(new RegExp(bt("levelLow")));
  });
});

describe("energyGauge.js · the parts by kind (§2.3)", () => {
  it("ERS: value, direction, the lap's deployed / limit and recovered / limit, clipping", () => {
    const model = energyGaugeOf(rulesFor(2016), { battery: 80, energyLive: live({ clipping: true }) }, { soc: 0.62, storeDeployKw: 150 });
    render(<EnergyGauge model={model} size="band" />);
    const el = screen.getByTestId("energy-gauge");
    expect(el.querySelector('[data-part="value"]').textContent).toBe("62 %");
    expect(el.querySelector('[data-part="dir"]').textContent).toBe(bt("dirDeploying"));
    expect(el.getAttribute("data-clipping")).toBe("1");
    expect(el.querySelector('[data-part="lap-deploy"]').textContent).toBe("1.2 / 4.0 MJ");
    expect(el.querySelector('[data-part="lap-harvest"]').textContent).toBe("0.6 / 2.0 MJ");
    expect(el.style.getPropertyValue("--lap-deploy")).toBe(String(1.2 / 4));
    expect(el.querySelector(".mn-eg__overtake")).toBeNull();
  });

  it("2026: no deploy bar (no per-lap limit), the recovered bar and the overtake segment from the engine", () => {
    const model = energyGaugeOf(rulesFor(2026), { battery: 80, ersMode: "overtake", energyLive: live({ deployLimitMJ: null, harvestLimitMJ: 9, overtakeArmed: true }) }, { soc: 0.5 });
    expect(model.lap.deployLimit).toBeNull();
    render(<EnergyGauge model={model} size="band" />);
    const el = screen.getByTestId("energy-gauge");
    expect(el.querySelector('[data-lap="deploy"]')).toBeNull();
    expect(el.querySelector('[data-lap="harvest"]')).not.toBeNull();
    expect(el.getAttribute("data-overtake")).toBe("armed");
    expect(el.querySelector('[data-part="overtake"]').textContent).toBe(bt("overtakeArmed"));
  });

  it("KERS: the lap's allowance, refilled at the line - the gauge shows the share of the 0,4 MJ", () => {
    const model = energyGaugeOf(rulesFor(2012), { battery: 100, energyLive: live({ storeMJ: 0.4, deployLimitMJ: 0.4, harvestLimitMJ: null }) }, { soc: 0.25 });
    expect(model.kind).toBe("allowance");
    render(<EnergyGauge model={model} size="band" />);
    const el = screen.getByTestId("energy-gauge");
    expect(el.textContent).toContain(bt("gaugeKers"));
    expect(el.getAttribute("aria-valuenow")).toBe("25");
    expect(el.querySelector('[data-lap="harvest"]')).toBeNull();
  });

  it("boost: the ladder of the era's levels with the one in use, filled to its place", () => {
    const model = energyGaugeOf(rulesFor(1985), { turbo: true, boost: "high", battery: null }, {});
    expect(fillOf(model)).toBe(1);
    render(<EnergyGauge model={model} size="band" />);
    const el = screen.getByTestId("energy-gauge");
    expect(el.getAttribute("data-kind")).toBe("boost");
    expect(el.querySelector('[data-level-id="high"]').getAttribute("data-on")).toBe("on");
    expect(el.querySelector('[data-level-id="low"]').getAttribute("data-on")).toBe("off");
    expect(el.querySelector('[data-part="value"]').textContent).toBe(boostWord("high"));
    expect(el.getAttribute("aria-valuenow")).toBe("100");
    expect(fillOf({ ...model, boost: { ...model.boost, level: "low" } })).toBe(0);
  });

  it("mini: the same model drawn in one line for the driver card (no lap bars)", () => {
    const model = energyGaugeOf(rulesFor(2016), { battery: 80, energyLive: live() }, { soc: 0.4 });
    render(<EnergyGauge model={model} size="mini" />);
    const el = screen.getByTestId("energy-gauge");
    expect(el.className).toMatch(/mn-energy-gauge--mini/);
    expect(el.querySelector(".mn-eg__lap")).toBeNull();
    expect(el.querySelector('[data-part="value"]').textContent).toBe("40 %");
  });
});

describe("energyGauge.js · paint in place (RNF-02)", () => {
  it("updates the drawn parts without new nodes and skips an identical model", () => {
    const rules = rulesFor(2016);
    const model = energyGaugeOf(rules, { battery: 80, energyLive: live() }, { soc: 0.5 });
    render(<EnergyGauge model={model} size="band" />);
    const el = screen.getByTestId("energy-gauge");
    const count = el.querySelectorAll("*").length;
    paint(el, energyGaugeOf(rules, { battery: 80, energyLive: live() }, { soc: 0.3, harvestKw: 80 }));
    expect(el.querySelectorAll("*").length).toBe(count);
    expect(el.querySelector('[data-part="value"]').textContent).toBe("30 %");
    expect(el.querySelector('[data-part="dir"]').textContent).toBe(bt("dirRecovering"));
    const value = el.querySelector('[data-part="value"]');
    value.textContent = "tampered";
    paint(el, energyGaugeOf(rules, { battery: 80, energyLive: live() }, { soc: 0.3, harvestKw: 80 }));
    expect(value.textContent).toBe("tampered");
  });
});
