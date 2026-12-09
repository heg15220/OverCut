/**
 * HUD-R2 (DESIGN.md §2.5, §2.6, §5.5, §6.5; INCIDENTS.md §8): the live HUD as OverCut's pit board.
 * RF-3D-04, RF-CMD-01, RF-CMD-03, RF-WKD-07, RNF-02, RNF-07, RNF-08, RNF-09.
 *
 *   - composition: the blocks sit flush on the window's edges (layout.edgePx) and still leave the picture free
 *   - the tower: the lap board and its countdown, the position slot, the gap's ruler, the tyre, the fight brackets,
 *     DRS only when the view sends it, the retired under their divider
 *   - the battle graphic: the two cars, the gap and its trend with words
 *   - the tyre instrument of the card
 *   - the broadcast icons are one family; the skin animates only transform and opacity, nothing loops, reduced motion
 */

import React from "react";
import fs from "fs";
import path from "path";
import Ajv from "ajv";
import { render, screen } from "@testing-library/react";
import hudSchema from "../engine/packs/schema/hud.schema.json";
import HUD from "../data/balance/hud.json";
import { freeShareOf, hudZonesOf, rectsOf } from "./hudLayout";
import { TimingTower, battleRunsOf, rulerShareOf } from "./Broadcast";
import { BattleGraphic } from "./BroadcastHud";
import { battleTrendOf } from "./broadcastModel";
import { TyreGauge } from "./DriverCard";
import { ICONS_BROADCAST } from "./icons";
import { lapCountdownOf } from "./tower";

jest.mock("../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => [];
  return { sourceTictactoeImages: resolve };
});

const source = (name) => fs.readFileSync(path.join(__dirname, name), "utf8").replace(/\r\n/g, "\n");

describe("HUD-R2 · data (RNF-07)", () => {
  it("hud.json validates with the edge, the ruler and the battle keys", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    expect(ajv.validate(hudSchema, HUD)).toBe(true);
    expect(HUD.layout.edgePx).toBe(0);
    expect(HUD.tower.ruler.fullSec).toBeGreaterThan(HUD.tower.ruler.closeSec);
    expect(HUD.broadcast.battle.enabled).toBe(true);
  });
});

describe("HUD-R2 · the frame (VIEW-01 still holds)", () => {
  [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
  ].forEach(([w, h]) => {
    it(`${w}×${h}: tower, conditions, map and cards sit on the window's edges and the picture stays free`, () => {
      const zones = hudZonesOf({ w, h }, { cards: [{ open: true }, { open: false }], mid: true, towerRows: 12, centre: "plate" });
      const { tower, status, play, side, cards } = zones.rects;
      expect(tower.x).toBe(0);
      expect(tower.y).toBe(0);
      expect(status.y).toBe(0);
      expect(status.x + status.w).toBeCloseTo(w);
      expect(play.y).toBe(0);
      expect(side.x + side.w).toBeCloseTo(w);
      expect(side.y + side.h).toBeCloseTo(h);
      cards.forEach((card) => expect(card.y + card.h).toBeCloseTo(h));
      expect(freeShareOf(rectsOf(zones), { w, h })).toBeGreaterThanOrEqual(HUD.layout.target.freeOneCard);
    });
  });
});

describe("HUD-R2 · the tower as a pit board", () => {
  const rows = [
    { id: "a", position: 1, code: "VER", color: "#1e41ff", value: "Líder", gapSec: null, tyre: { compound: "medium", age: 12 }, flags: { battle: true } },
    { id: "b", position: 2, code: "SAI", color: "#dc0000", value: "+0.431", gapSec: 0.431, tyre: { compound: "soft", age: 3 }, flags: { user: true, battle: true, drs: true } },
    { id: "c", position: 3, code: "RUS", color: "#00d2be", value: "+2.400", gapSec: 2.4, tyre: { compound: "hard", age: 20 }, flags: {} },
    { id: "d", position: 4, code: "ALB", color: "#005aff", value: "Avería", gapSec: null, tyre: null, flags: { out: true, mark: { kind: "retired" } } },
  ];

  it("brackets the cars in a fight together and leaves the others alone", () => {
    expect(battleRunsOf(rows)).toEqual(["start", "end", null, null]);
    expect(battleRunsOf([{ flags: { battle: true } }])).toEqual(["solo"]);
    expect(battleRunsOf([{ flags: { battle: true } }, { flags: { battle: true } }, { flags: { battle: true } }])).toEqual(["start", "mid", "end"]);
  });

  it("the ruler is the gap over fullSec, never empty for a tiny gap, full past it, absent without a gap", () => {
    expect(rulerShareOf(null)).toBeNull();
    expect(rulerShareOf(0)).toBeGreaterThan(0);
    expect(rulerShareOf(HUD.tower.ruler.fullSec / 2)).toBeCloseTo(0.5);
    expect(rulerShareOf(99)).toBe(1);
  });

  it("paints slot, ruler, tyre, bracket, DRS and the retired divider", () => {
    const { container } = render(<TimingTower label="Torre" title="Carrera" rows={rows} lap={{ now: 34, of: 57 }} />);
    const [first, second, third, fourth] = container.querySelectorAll(".lv-row");
    expect(first.dataset.battle).toBe("start");
    expect(second.dataset.battle).toBe("end");
    expect(second.dataset.close).toBe("");
    expect(third.dataset.close).toBeUndefined();
    expect(second.querySelector(".lv-row__ruler")).not.toBeNull();
    expect(first.querySelector(".lv-row__ruler")).toBeNull();
    expect(second.querySelector('[data-tag="drs"]')).toHaveTextContent("DRS");
    expect(third.querySelector('[data-tag="drs"]')).toBeNull();
    expect(third.querySelector(".lv-row__tyre .mn-tyre")).not.toBeNull();
    expect(fourth.classList.contains("is-first-out")).toBe(true);
    expect(fourth.querySelector(".lv-row__tyre .mn-tyre")).toBeNull();
    // The lap board says the lap in words for assistive tech (RNF-09).
    expect(screen.getByRole("img", { name: /34/ })).toHaveTextContent("34");
  });

  it("the countdown turns the board gold and says the laps left in words", () => {
    const countdown = lapCountdownOf({ laps: 57, completed: 47 });
    const { container } = render(<TimingTower label="Torre" title="Carrera" rows={rows} lap={{ now: 48, of: 57 }} countdown={countdown} />);
    expect(container.querySelector(".lv-tower").dataset.countdown).toBe("10");
    expect(screen.getByTestId("lap-countdown")).toHaveTextContent(/10/);
    expect(container.querySelector(".lv-board__lap b")).toHaveTextContent("10");
  });
});

describe("HUD-R2 · the battle graphic", () => {
  it("reads the trend from the gap over windowSec, with a deadband, and starts afresh for a new pair or a step back", () => {
    const memo = {};
    const cfg = { windowSec: 6, deadbandSec: 0.05 };
    expect(battleTrendOf(memo, "a|b", 0, 1.2, cfg)).toBeNull();
    expect(battleTrendOf(memo, "a|b", 4, 1.0, cfg)).toBe("closing");
    expect(battleTrendOf(memo, "a|b", 8, 1.0, cfg)).toBe("closing");
    expect(battleTrendOf(memo, "a|b", 14, 1.02, cfg)).toBe("steady");
    expect(battleTrendOf(memo, "a|b", 20, 1.5, cfg)).toBe("opening");
    expect(battleTrendOf(memo, "c|d", 21, 0.8, cfg)).toBeNull();
    expect(battleTrendOf(memo, "c|d", 10, 0.8, cfg)).toBeNull();
  });

  it("shows both cars as the track has them, the gap and the trend in words", () => {
    render(<BattleGraphic position={2} attacker={{ position: 3, code: "RUS", color: "#00d2be" }} defender={{ position: 2, code: "SAI", color: "#dc0000" }} gap={0.6} trend="closing" />);
    const graphic = screen.getByTestId("battle-graphic");
    expect(graphic).toHaveAttribute("data-trend", "closing");
    expect(graphic).toHaveTextContent(/RUS/);
    expect(graphic).toHaveTextContent(/SAI/);
    expect(graphic).toHaveTextContent("0.6");
    expect(graphic.querySelector(".bc-battle__car.is-chaser")).toHaveTextContent("RUS");
    expect(graphic.querySelector(".bc-battle__car.is-ahead")).toHaveTextContent("SAI");
    expect(graphic.querySelector(".bc-battle__gap small").textContent.length).toBeGreaterThan(1);
  });
});

describe("HUD-R2 · the tyre instrument", () => {
  it("draws the life left as an arc and keeps the letter and the laps", () => {
    const { container } = render(<TyreGauge compound="soft" age={7} life={0.5} />);
    const arc = container.querySelector(".dc-tyregauge__life");
    const [on, total] = arc.getAttribute("stroke-dasharray").split(" ").map(Number);
    expect(on / total).toBeCloseTo(0.5, 2);
    expect(container.querySelector(".dc-tyregauge__age")).toHaveTextContent("7");
    expect(container.querySelector(".dc-tyregauge__letter").textContent.length).toBeGreaterThan(0);
  });
});

describe("HUD-R2 · icons and motion", () => {
  it("the broadcast icons are one family: grid 24, stroke 1.6, currentColor", () => {
    Object.values(ICONS_BROADCAST).forEach((Icon) => {
      const { container } = render(<Icon size={16} />);
      const svg = container.querySelector("svg");
      expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
      expect(svg.getAttribute("stroke-width")).toBe("1.6");
      expect(svg.getAttribute("stroke")).toBe("currentColor");
    });
  });

  it("the skin animates only transform and opacity, never loops, and honours reduced motion", () => {
    const css = source("styles/hudR2.css");
    expect(css).not.toMatch(/infinite/);
    expect(css).not.toMatch(/transition:\s*all/);
    const keyframes = css.match(/@keyframes[^{]+\{[\s\S]*?\n\}/g) || [];
    expect(keyframes.length).toBeGreaterThan(0);
    keyframes.forEach((block) => {
      const props = [...block.matchAll(/^\s+([a-z-]+):/gm)].map((match) => match[1]);
      props.forEach((prop) => expect(["opacity", "transform"]).toContain(prop));
    });
    expect(css).toMatch(/prefers-reduced-motion: reduce/);
    // No glow, no gradient text, no hue gradients on surfaces.
    expect(css).not.toMatch(/text-shadow|linear-gradient|radial-gradient|background-clip:\s*text/);
  });
});
