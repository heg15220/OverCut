/**
 * HUD-C1 of docs/manager/F1M24-CHINA.md (wave 1): continuity and the HUD by zones (GS-01, VIEW-01,
 * AUD-C1 `speed` in the frame; RF-3D-04, RNF-09, RNF-07, RF-WKD-07, RF-CMD-04, RNF-05):
 *   - hud.json and live-view.json pass their schemas, with the contracts wave 1 fixes for the later waves
 *     (layout, tags.policy, start.fadeSec, lapCountdown, continuity, fastForward, views.camerasByEra; §3.2)
 *   - VIEW-01: which card is open (cardOpenOf); the zones themselves (≥ 65 % free folded, ≥ 50 % with one card
 *     open, no overlaps) moved to broadcastHud.zones.test.js by HUD-PIT HP-0 §7 (zones() is HP-1's)
 *   - on a big window the race is drawn in zones in the immersive live mode (over the site header and the
 *     stepper), your second card folded to one line, and the exit key brings it back into the page
 *   - the sound gets the playback speed in every frame (LiveRace and SessionLive), and the race is the same
 *     with the zones as without (the view only reads, RNF-05)
 *   - the GS-01 continuity itself is in raceClock.test.js (a step race at 60 Hz)
 */

import React from "react";
import fs from "fs";
import path from "path";
import Ajv from "ajv";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import hudSchema from "../engine/packs/schema/hud.schema.json";
import liveViewSchema from "../engine/packs/schema/live-view.schema.json";
import HUD from "../data/balance/hud.json";
import LIVE_VIEW from "../data/balance/live-view.json";
import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../data/reference";
import { createContext, createCareer, runPractice, runQualifyingSession, weekendRaceArgs } from "../engine/career";
import { createRace } from "../engine/race";
import { ManagerContext } from "./context";
import LiveRace from "./LiveRace";
import { camerasOf } from "./playback";
import { cardOpenOf, towerRowsShown } from "./hudLayout";

jest.mock("../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => [];
  return { sourceTictactoeImages: resolve };
});

const source = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");

describe("HUD-C1 · data and the wave-1 contracts (RNF-07, §3.2)", () => {
  const ajv = new Ajv({ allErrors: true, strict: false });
  it("hud.json and live-view.json pass their schemas", () => {
    expect(ajv.validate(hudSchema, HUD)).toBe(true);
    expect(ajv.errors).toBeNull();
    expect(ajv.validate(liveViewSchema, LIVE_VIEW)).toBe(true);
    expect(ajv.errors).toBeNull();
  });

  it("the keys the later waves read are there, with what has no value yet marked pending", () => {
    expect(HUD.layout.status).toBe("behaviour");
    expect(HUD.tags.policies).toContain(HUD.tags.policy);
    // CAM-C4 applied the tag policy in three/Race3D.js (VIEW-11): the key is behaviour now.
    expect(HUD.tags.status).toBe("behaviour");
    // HUD-C3 fixed the fade (hudC3.test.js); the contract's key stays.
    expect(HUD.start).toHaveProperty("fadeSec");
    // HUD-C2 applied the countdown (hudC2.test.js); the contract's keys stay.
    expect(HUD.lapCountdown).toHaveProperty("enabled");
    expect(HUD.lapCountdown.laps).toContain("last");
    expect(LIVE_VIEW.continuity).toMatchObject({ enabled: true, k: 1.2, marginM: 2 });
    // The 3D at ×8 is ours: the automatic switch to the map stays off (§1.5 «Avance rápido»).
    expect(LIVE_VIEW.fastForward.enabled).toBe(false);
    // HUD-C2: the ring by era comes from cameras.json (views.ring); camerasByEra stays empty on purpose.
    expect(LIVE_VIEW.views.camerasByEra).toMatchObject({ list: [] });
  });

  it("the ring per era replaces the 3D cameras in its years, and only those the catalogue has then", () => {
    const config = { ...LIVE_VIEW, views: { ...LIVE_VIEW.views, camerasByEra: { status: "pending", list: [{ from: 2010, to: 2017, with3D: ["tcam", "chase", "halo"], source: "test", status: "pending" }] } } };
    expect(camerasOf({ has3D: true, year: 2013, config })).toEqual(["tcam", "chase", "halo"]);
    expect(camerasOf({ has3D: true, year: 2020, config })).toEqual(LIVE_VIEW.views.cameras.with3D);
    const catalogue = [{ id: "tcam" }, { id: "chase" }, { id: "halo", eras: [{ from: 2018 }] }];
    expect(camerasOf({ has3D: true, year: 2013, config, catalogue })).toEqual(["tcam", "chase"]);
    expect(camerasOf({ has3D: false, year: 2013, config })).toEqual(LIVE_VIEW.views.cameras.without3D);
  });
});

describe("VIEW-01 · which card is open (hudLayout.js cardOpenOf, HP-2)", () => {
  const rows = Array.from({ length: 22 }, (_, index) => ({ id: `c${index}`, flags: { user: index === 6 || index === 14 } }));

  it("which card is open: the viewer's fold, else the car you follow if it is yours; all open without zones", () => {
    const userIds = ["a", "b"];
    expect(cardOpenOf({ id: "b", zoned: false, userIds })).toBe(true);
    expect(cardOpenOf({ id: "a", zoned: true, focusId: "a", userIds })).toBe(true);
    expect(cardOpenOf({ id: "b", zoned: true, focusId: "a", userIds })).toBe(false);
    expect(cardOpenOf({ id: "b", zoned: true, focusId: "b", userIds })).toBe(true);
    expect(cardOpenOf({ id: "a", zoned: true, focusId: "rival", userIds })).toBe(true);
    expect(cardOpenOf({ id: "b", zoned: true, focusId: "a", userIds, folds: { b: false } })).toBe(true);
    expect(cardOpenOf({ id: "a", zoned: true, focusId: "a", userIds, folds: { a: true } })).toBe(false);
    // Sessions: in the garage the card is open (the run is prepared there), unless the viewer folded it.
    expect(cardOpenOf({ id: "b", zoned: true, focusId: "a", userIds, inGarage: true })).toBe(HUD.layout.cards.openInGarage);
    expect(cardOpenOf({ id: "b", zoned: true, focusId: "a", userIds, inGarage: true, folds: { b: true } })).toBe(false);
    expect(towerRowsShown({ rows, open: false })).toBe(HUD.layout.blocks.tower.foldedRows + 1);
    expect(towerRowsShown({ rows, open: true })).toBe(rows.length);
  });
});

describe("VIEW-01 · the race drawn in zones on a big window", () => {
  const context = createContext(fallbackBootstrap, reference);
  const career = createCareer(context, { year: 2024, teamId: "ferrari", seed: "hudc1" });
  runPractice(career, {});
  runQualifyingSession(career, {});
  const args = weekendRaceArgs(career);
  const size = { w: window.innerWidth, h: window.innerHeight };

  const setWindow = (w, h) => {
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: w });
    Object.defineProperty(window, "innerHeight", { configurable: true, writable: true, value: h });
  };

  afterEach(() => {
    setWindow(size.w, size.h);
    jest.useRealTimers();
  });

  it("immersive, in zones, with your second card folded; Esc brings it back into the page", () => {
    setWindow(1280, 720);
    jest.useFakeTimers();
    const state = createRace({ ...args, seed: `${args.seed}-zones` });
    const users = state.cars.filter((car) => car.isUser);
    const view = render(
      <ManagerContext.Provider value={{ career }}>
        <LiveRace state={state} onFinished={() => {}} title="Race" />
      </ManagerContext.Provider>,
    );
    act(() => {
      jest.advanceTimersByTime(120);
    });
    const live = screen.getByTestId("live-race");
    expect(live).toHaveClass("is-zoned");
    expect(live).toHaveClass("is-immersive");
    expect(within(screen.getByTestId("immersive-layer")).getByTestId("live-race")).toBe(live);
    expect(live.style.getPropertyValue("--z-tower-w")).toBe(`${HUD.layout.blocks.tower.widthPx}px`);
    expect(live.dataset.clockMode).toBe("live");
    const first = screen.getByRole("region", { name: users[0].name });
    const second = screen.getByRole("region", { name: users[1].name });
    expect(first).not.toHaveClass("is-collapsed");
    expect(second).toHaveClass("is-collapsed");
    expect(first.dataset.zone).toBe("card0");
    // Unfold the second card (words on the button, RNF-09).
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`unfold ${users[1].name}`, "i") }));
    expect(screen.getByRole("region", { name: users[1].name })).not.toHaveClass("is-collapsed");
    // The radio opens on demand.
    fireEvent.click(screen.getByRole("button", { name: /expand radio/i }));
    expect(screen.getByRole("complementary", { name: /track/i })).not.toHaveClass("is-feed-closed");
    // Esc leaves the immersive mode: the same view, back in the page.
    fireEvent.keyDown(window, { key: HUD.layout.immersive.exitKey });
    expect(screen.getByTestId("live-race")).not.toHaveClass("is-immersive");
    expect(screen.queryByTestId("immersive-layer")).toBeNull();
    // And the button goes back in.
    fireEvent.click(screen.getByRole("button", { name: /live/i, pressed: false }));
    expect(screen.getByTestId("live-race")).toHaveClass("is-immersive");
    expect(screen.getByTestId("immersive-layer")).toBeInTheDocument();
    view.unmount();
    expect(screen.queryByTestId("immersive-layer")).toBeNull();
  });

  it("RF-CMD-02/03/04, RNF-09 · tablet opens one panel at a time and keeps the race on rotation", () => {
    setWindow(1024, 768);
    jest.useFakeTimers();
    const state = createRace({ ...args, seed: `${args.seed}-small` });
    const users = state.cars.filter((car) => car.isUser);
    const view = render(
      <ManagerContext.Provider value={{ career }}>
        <LiveRace state={state} onFinished={() => {}} title="Race" />
      </ManagerContext.Provider>,
    );
    act(() => {
      jest.advanceTimersByTime(120);
    });
    const live = screen.getByTestId("live-race");
    expect(live).not.toHaveClass("is-zoned");
    expect(live).toHaveAttribute("data-pocket", "track");
    const buttons = within(screen.getByRole("navigation", { name: /race panels/i })).getAllByRole("button");
    fireEvent.click(buttons[0]);
    expect(live).toHaveAttribute("data-pocket", "card0");
    setWindow(390, 844);
    fireEvent(window, new Event("resize"));
    expect(screen.getByTestId("live-race")).toBe(live);
    expect(live).toHaveAttribute("data-pocket", "card0");
    fireEvent.click(buttons[1]);
    expect(live).toHaveAttribute("data-pocket", "card1");
    fireEvent.click(buttons[1]);
    expect(live).toHaveAttribute("data-pocket", "track");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(live).not.toHaveClass("is-immersive");
    expect(screen.queryByTestId("immersive-layer")).toBeNull();
    users.forEach((car) => expect(screen.getByRole("region", { name: car.name })).not.toHaveClass("is-collapsed"));
    expect(screen.queryByRole("button", { name: /unfold/i })).toBeNull();
    view.unmount();
  });
});

describe("AUD-C1 · the sound hears the playback speed (RF-CMD-04)", () => {
  it("LiveRace and SessionLive pass `speed` in every audio frame", () => {
    [source("LiveRace.js"), source("SessionLive.js")].forEach((text) => {
      const frame = text.slice(text.indexOf("audio.frame({"), text.indexOf("audio.frame({") + 400);
      expect(frame).toMatch(/speed:/);
    });
  });
});
