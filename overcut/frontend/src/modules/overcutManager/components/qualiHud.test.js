/**
 * Q-HUD (docs/manager/QUALI-DRIVERS.md §2, DESIGN.md §6.6): the qualifying HUD, its own and not the race's.
 * RF-WKD-03, RF-WKD-07, RF-3D-04, RNF-07, RNF-08, RNF-09.
 *
 *   - data: hud.json quali validates against the schema
 *   - the model (qualiModel.js): variant by format, each car's state, the sector lights, the live delta against a
 *     reference lap (exact at the lines), the board with the cut and the knocked out, the fold, the clock with the
 *     chequered flag and the drop zone, the banners and the tyre sets
 *   - a real session (engine/sessionSim): the board, lights and delta read the snapshot without changing it
 *   - the components: the clock head and the cut with words, the plate's deltas, the banners, the sets
 *   - the skin animates only transform and opacity, nothing loops, reduced motion stops it
 */

import React from "react";
import fs from "fs";
import path from "path";
import Ajv from "ajv";
import { render, screen } from "@testing-library/react";
import hudSchema from "../engine/packs/schema/hud.schema.json";
import HUD from "../data/balance/hud.json";
import { advanceTo, carStatus, command, createSession, sessionBestSectors } from "../engine/sessionSim";
import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../data/reference";
import { createContext, createCareer, currentRace, entrantsFor, eraOf, runPractice } from "../engine/career";
import { loadSeasonPack } from "../engine/packs/seasonPacks";
import { QualiBanner, QualiPlate, QualiTower, TyreSets, bannerWords } from "./QualiHud";
import {
  flyingLapOf,
  hasCut,
  lapLightsOf,
  liveDeltaOf,
  personalBestSectors,
  qualiBannerOf,
  qualiBoardOf,
  qualiClockOf,
  qualiClockWords,
  qualiFoldOf,
  qualiVariantOf,
  runStateOf,
  runStateText,
  tyreSetsOf,
  usesQualiHud,
} from "./qualiModel";

jest.mock("../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => [];
  return { sourceTictactoeImages: resolve };
});

const source = (name) => fs.readFileSync(path.join(__dirname, name), "utf8").replace(/\r\n/g, "\n");

describe("Q-HUD · data (RNF-07)", () => {
  it("hud.json validates with its quali block", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    const ok = ajv.validate(hudSchema, HUD);
    expect(ajv.errors).toBeNull();
    expect(ok).toBe(true);
    expect(HUD.quali.kinds).toEqual(expect.arrayContaining(["qualifying", "shootout"]));
    expect(HUD.quali.banners.kinds.every((kind) => Number.isFinite(HUD.quali.banners.priority[kind]))).toBe(true);
  });

  it("the race keeps its own HUD: only session kinds use the qualifying one", () => {
    expect(usesQualiHud("qualifying")).toBe(true);
    expect(usesQualiHud("shootout")).toBe(true);
    expect(usesQualiHud("race")).toBe(false);
  });
});

describe("Q-HUD · the variant of each format (RF-WKD-01)", () => {
  it("knockout with a cut, the last segment for pole, shootout, single lap, open and practice", () => {
    expect(qualiVariantOf({ kind: "practice", segment: { name: "FP" } })).toBe("practice");
    expect(qualiVariantOf({ kind: "qualifying", segment: { name: "Q1", drop: 5 }, format: "KNOCKOUT" })).toBe("knockout");
    expect(qualiVariantOf({ kind: "qualifying", segment: { name: "Q3", drop: 0 }, format: "KNOCKOUT" })).toBe("final");
    expect(qualiVariantOf({ kind: "shootout", segment: { name: "SQ1", drop: 5 }, format: "shootout" })).toBe("shootout");
    expect(qualiVariantOf({ kind: "shootout", segment: { name: "SQ3", drop: 0 }, format: "shootout" })).toBe("final");
    expect(qualiVariantOf({ kind: "qualifying", segment: { name: "Q", singleLap: true }, format: "ONE_LAP" })).toBe("single");
    expect(qualiVariantOf({ kind: "qualifying", segment: { name: "Q", drop: 0 }, format: "ONE_SESSION" })).toBe("open");
    expect(qualiVariantOf({ kind: "qualifying", segment: { name: "Q2", drop: 0 }, format: "TWO_SESSION" })).toBe("open");
    expect(hasCut("knockout") && hasCut("shootout") && !hasCut("final") && !hasCut("open")).toBe(true);
  });
});

describe("Q-HUD · each car's state", () => {
  const status = (phase, runPhase, record = null) => ({ phase, runPhase, record });
  it("garage, leaving, out lap, preparing, flying, cool-down, aborted, in lap and pit lane", () => {
    expect(runStateOf(null)).toBe("garage");
    expect(runStateOf(status("garage", "GARAGE"))).toBe("garage");
    expect(runStateOf(status("queued", "GARAGE"))).toBe("exit");
    expect(runStateOf({ ...status("queued", "GARAGE"), garageWork: { remaining: 45 } })).toBe("working");
    expect(runStateText("working")).toMatch(/Prepar/);
    expect(runStateOf(status("out", "GARAGE_EXIT", { kind: "out" }))).toBe("exit");
    expect(runStateOf(status("out", "OUT_LAP", { kind: "out" }))).toBe("out");
    expect(runStateOf(status("out", "PUSH_PREP", { kind: "out" }))).toBe("prep");
    expect(runStateOf(status("flying", "PUSH", { kind: "push" }))).toBe("flying");
    expect(runStateOf(status("cool", "OUT_LAP", { kind: "cool" }))).toBe("cool");
    expect(runStateOf(status("cool", "OUT_LAP", { kind: "push", aborted: true }))).toBe("aborted");
    expect(runStateOf(status("in", "IN_LAP", { kind: "in" }))).toBe("in");
    expect(runStateOf(status("pitlane", "IN_LAP", { kind: "in" }))).toBe("pit");
    // Today's phases without a §1.7 runPhase map too.
    expect(runStateOf({ phase: "flying", record: { kind: "push" } })).toBe("flying");
  });

  it("every state has its words, long and short (RNF-08, RNF-09)", () => {
    ["garage", "exit", "out", "prep", "flying", "cool", "aborted", "in", "pit"].forEach((state) => {
      expect(runStateText(state)).toMatch(/\S/);
      expect(runStateText(state, true)).toMatch(/\S/);
      expect(runStateText(state, true).length).toBeLessThanOrEqual(runStateText(state).length);
    });
  });
});

describe("Q-HUD · sector lights", () => {
  const car = { history: [{ start: 0, end: 90, kind: "push", flying: 90, sectors: [30, 31, 29] }, { start: 90, end: 180, kind: "push", flying: 90.2, sectors: [29.8, 31.5, 28.9] }] };
  it("personal best per sector over the laps finished", () => {
    expect(personalBestSectors(car, 100)).toEqual([30, 31, 29]);
    expect(personalBestSectors(car, 200)).toEqual([29.8, 31, 28.9]);
  });

  it("the lap under way: purple session best, green personal best, yellow slower, empty until passed", () => {
    const status = { phase: "flying", runPhase: "PUSH", record: { kind: "push" }, sectors: [29.9, 31.4] };
    const lights = lapLightsOf({ car, status, now: 150, sessionBest: [29.9, 30.5, 28] });
    expect(lights.mode).toBe("live");
    expect(lights.cells.map((cell) => cell.tone)).toEqual(["best", "slow", ""]);
    expect(lights.cells[0].text).toMatch(/\S/);
  });

  it("the lap just finished stays lit for holdSec, then the board goes quiet", () => {
    const status = { phase: "cool", runPhase: "OUT_LAP", record: { kind: "cool" } };
    const done = lapLightsOf({ car, status, now: 180 + HUD.quali.sectors.holdSec - 1, sessionBest: [29.8, 30.5, 28.9] });
    expect(done.mode).toBe("done");
    expect(done.cells.map((cell) => cell.tone)).toEqual(["best", "slow", "best"]);
    expect(lapLightsOf({ car, status, now: 180 + HUD.quali.sectors.holdSec + 1, sessionBest: [] })).toBeNull();
  });
});

describe("Q-HUD · live delta", () => {
  const ref = [30, 31, 29];
  const starts = [0, 0.3, 0.65];
  it("exact at each sector line", () => {
    expect(liveDeltaOf({ elapsed: 29.8, share: 0.3, done: [29.8], ref, starts })).toBeCloseTo(-0.2, 6);
    expect(liveDeltaOf({ elapsed: 61.2, share: 0.65, done: [29.8, 31.4], ref, starts })).toBeCloseTo(0.2, 6);
  });

  it("between the lines the reference sector spreads over the circuit's time share, and the delta moves with the car", () => {
    // Halfway along sector 1 by time share, 0.5 s behind the reference pace.
    const delta = liveDeltaOf({ elapsed: 15.5, share: 0.15, done: [], ref, starts, timeShareAt: (share) => share });
    expect(delta).toBeCloseTo(0.5, 6);
    // A non-linear trace changes where "halfway" is, not the lines.
    const trace = (share) => share * share;
    expect(liveDeltaOf({ elapsed: 29.8, share: 0.3, done: [29.8], ref, starts, timeShareAt: trace })).toBeCloseTo(-0.2, 6);
  });

  it("null without a reference, or before the first line without a share", () => {
    expect(liveDeltaOf({ elapsed: 10, share: 0.1, ref: null })).toBeNull();
    expect(liveDeltaOf({ elapsed: 10, share: null, done: [], ref })).toBeNull();
    expect(liveDeltaOf({ elapsed: 40, share: null, done: [29.5], ref, starts })).toBeCloseTo(-0.5, 6);
  });

  it("flyingLapOf: own best, pole and the place the lap is worth", () => {
    const car = { id: "b", best: 91, bestSectors: [30.4, 31.3, 29.3], history: [] };
    const status = { phase: "flying", runPhase: "PUSH", record: { kind: "push" }, elapsed: 61, sectors: [30, 31] };
    const lap = flyingLapOf({ car, status, now: 200, share: 0.65, circuit: { sectors: starts }, timeShareAt: (share) => share, pole: { id: "a", best: 90, sectors: ref }, bests: [{ id: "a", best: 90 }, { id: "b", best: 91 }, { id: "c", best: 90.5 }] });
    expect(lap.own).toBeCloseTo(-0.7, 6);
    expect(lap.pole).toBeCloseTo(0, 6);
    // 91 − 0.7 = 90.3: between the pole (90) and c (90.5).
    expect(lap.projected).toBe(2);
    expect(flyingLapOf({ car, status: { phase: "out", runPhase: "OUT_LAP", record: { kind: "out" } }, now: 1 })).toBeNull();
  });
});

describe("Q-HUD · the board, the cut and the fold", () => {
  const garage = { phase: "garage", runPhase: "GARAGE", record: null };
  const entries = Array.from({ length: 20 }, (_, index) => ({ id: `c${index}`, index, best: index === 19 ? null : 90 + index * 0.1, status: garage, user: index === 17 }));
  it("rows by best lap, gap to P1, the cut after the places that go through and the drop zone under it", () => {
    const board = qualiBoardOf({ entries, drop: 5, variant: "knockout" });
    expect(board.keep).toBe(15);
    expect(board.rows[0].gapSec).toBeNull();
    expect(board.rows[1].gapSec).toBeCloseTo(0.1, 6);
    expect(board.rows.slice(0, 15).every((row) => row.zone === "safe")).toBe(true);
    expect(board.rows.slice(15).every((row) => row.zone === "drop")).toBe(true);
    expect(board.cutTime).toBeCloseTo(91.4, 6);
    expect(board.danger).toHaveLength(5);
    expect(board.rows[19].best).toBeNull();
    const over = qualiBoardOf({ entries, drop: 5, variant: "knockout", over: true });
    expect(over.rows.slice(15).every((row) => row.zone === "out")).toBe(true);
  });

  it("no cut in the final segment, an open session or practice; the knocked out come last with their segment", () => {
    const board = qualiBoardOf({ entries: entries.slice(0, 10), out: [{ id: "x", best: 92, segmentName: "Q1" }], drop: 0, variant: "final" });
    expect(board.keep).toBeNull();
    expect(board.rows.every((row) => row.zone === null || row.zone === "out")).toBe(true);
    expect(board.rows[10]).toMatchObject({ id: "x", knocked: "Q1", zone: "out", position: 11 });
  });

  it("folded: the top, the window around the cut to the end of the drop zone, yours and the one you follow", () => {
    const board = qualiBoardOf({ entries, drop: 5, variant: "knockout" });
    const keep = qualiFoldOf(board, { focusId: "c7" });
    const cfg = HUD.quali.tower;
    expect(keep.has("c0") && keep.has(`c${cfg.foldTop - 1}`)).toBe(true);
    expect(keep.has(`c${15 - cfg.foldAbove}`)).toBe(true);
    expect(keep.has("c19")).toBe(true);
    expect(keep.has("c7")).toBe(true);
    expect(keep.has("c5")).toBe(false);
    const open = qualiFoldOf(qualiBoardOf({ entries, drop: 0, variant: "open" }), {});
    expect(open.size).toBe(HUD.layout.blocks.tower.foldedRows + 1);
  });
});

describe("Q-HUD · the clock", () => {
  const segment = { name: "Q1", duration: 1080, drop: 5 };
  it("running, the drop zone in the last tensionSec, the flag with laps under way, over", () => {
    expect(qualiClockOf({ segment, now: 60, variant: "knockout" })).toMatchObject({ mode: "running", text: "17:00", tension: false });
    const late = qualiClockOf({ segment, now: 1080 - HUD.quali.clock.tensionSec + 1, variant: "knockout" });
    expect(late.tension).toBe(true);
    expect(qualiClockOf({ segment, now: 1000, variant: "practice" }).tension).toBe(false);
    const flag = qualiClockOf({ segment, now: 1085, flag: true, onLap: 3, variant: "knockout" });
    expect(flag.mode).toBe("chequered");
    expect(qualiClockWords(flag, { segmentName: "Q1", variant: "knockout" })).toMatch(/3/);
    expect(qualiClockOf({ segment, now: 1200, over: true }).mode).toBe("over");
    expect(qualiClockWords(late, { segmentName: "Q1", keep: 15, drop: 5, variant: "knockout" })).toMatch(/15/);
  });

  it("single lap counts the cars still to run", () => {
    const clock = qualiClockOf({ segment: { singleLap: true }, toGo: 7, variant: "single" });
    expect(clock).toMatchObject({ mode: "single", text: "7" });
    expect(qualiClockWords(clock, { variant: "single" })).toMatch(/7/);
  });
});

describe("Q-HUD · banners", () => {
  const events = [
    { t: 100, type: "lapComplete", carId: "a", segment: 0, improved: true, position: 1, time: 90.1 },
    { t: 101, type: "lapComplete", carId: "me", segment: 0, improved: true, position: 6, time: 90.6, dropZone: false },
    { t: 102, type: "lapDeleted", carId: "me", segment: 0, time: 90.4, reason: "yellow" },
    { t: 103, type: "lapComplete", carId: "b", segment: 0, improved: true, position: 9, time: 91 },
  ];
  it("pole outranks the rest while it is fresh; then yours; a rival improving lower down is no banner", () => {
    expect(qualiBannerOf({ events, now: 103, segment: 0, userIds: ["me"] })).toMatchObject({ kind: "pole", carId: "a" });
    const later = qualiBannerOf({ events: events.slice(1), now: 104, segment: 0, userIds: ["me"] });
    expect(later.kind).toBe("deleted");
    expect(qualiBannerOf({ events: [events[3]], now: 104, segment: 0, userIds: ["me"] })).toBeNull();
    expect(qualiBannerOf({ events, now: 103 + HUD.quali.banners.holdSec + 1, segment: 0, userIds: ["me"] })).toBeNull();
    expect(qualiBannerOf({ events, now: 103, segment: 1, userIds: ["me"] })).toBeNull();
  });

  it("practice says fastest, not pole; the knocked out come as one banner, yours named first", () => {
    expect(qualiBannerOf({ events: [events[0]], now: 100, segment: 0, variant: "practice" }).kind).toBe("fastest");
    const out = [
      { t: 1080, type: "eliminated", carId: "x", segment: 0 },
      { t: 1080, type: "eliminated", carId: "me", segment: 0 },
    ];
    const banner = qualiBannerOf({ events: out, now: 1080, segment: 0, userIds: ["me"] });
    expect(banner).toMatchObject({ kind: "knockedOut", carId: "me", user: true });
    expect(banner.carIds).toEqual(["me", "x"]);
    const words = bannerWords(banner, { me: { name: "Sainz", code: "SAI" }, x: { code: "BOT" } }, { segmentName: "Q1" });
    expect(words.title).toMatch(/Sainz/);
    expect(words.line).toMatch(/SAI · BOT/);
  });
});

describe("Q-HUD · tyre sets", () => {
  it("new and used sets of each compound, in the allocation's order", () => {
    const sets = tyreSetsOf([
      { compound: "soft", laps: 0 },
      { compound: "soft", laps: 3 },
      { compound: "medium", laps: 0 },
      { compound: "soft", laps: 0 },
    ]);
    expect(sets).toEqual([
      { compound: "soft", fresh: 2, used: 1, youngest: 3 },
      { compound: "medium", fresh: 1, used: 0, youngest: null },
    ]);
  });
});

describe("Q-HUD · with the session engine (read-only, RNF-05)", () => {
  let context = null;
  beforeAll(async () => {
    const { pack } = await loadSeasonPack(2024);
    context = createContext(fallbackBootstrap, reference, { [pack.year]: pack });
  });
  const options = () => {
    const career = createCareer(context, { year: 2024, teamId: "ferrari", seed: "qhud" });
    runPractice(career, {});
    return { kind: "qualifying", entrants: entrantsFor(career), race: currentRace(career), era: eraOf(career), seed: "qhud::wk", practice: career.weekend.practice };
  };

  it("a Q1 of 2024 gives a board with its cut, lights in their tones, and reading it changes nothing", () => {
    const opts = options();
    const engine = createSession(opts);
    const twin = createSession(opts);
    [engine, twin].forEach((state) => state.cars.filter((car) => car.isUser).forEach((car) => command(state, "autopilot", car.id)));
    advanceTo(engine, 700);
    const statuses = Object.fromEntries(engine.cars.map((car) => [car.id, carStatus(engine, car.id, 700)]));
    const segment = engine.segments[engine.segment];
    const variant = qualiVariantOf({ kind: "qualifying", segment, format: engine.format });
    expect(variant).toBe("knockout");
    const board = qualiBoardOf({ entries: engine.cars.map((car) => ({ id: car.id, index: car.index, best: statuses[car.id].best, status: statuses[car.id] })), drop: segment.drop, variant });
    expect(board.keep).toBe(engine.cars.length - segment.drop);
    expect(board.rows.filter((row) => row.best !== null).length).toBeGreaterThan(5);
    const best = sessionBestSectors(engine, 700);
    engine.cars.forEach((car) => {
      const lights = lapLightsOf({ car, status: statuses[car.id], now: 700, sessionBest: best });
      if (lights) lights.cells.forEach((cell) => expect(["best", "pb", "slow", ""]).toContain(cell.tone));
    });
    advanceTo(twin, 700);
    // Reading the snapshot did not touch the engine: it still matches a twin that was never read.
    expect(JSON.stringify(engine.events)).toBe(JSON.stringify(twin.events));
  });
});

describe("Q-HUD · components (RNF-08, RNF-09)", () => {
  const garage = { phase: "garage", runPhase: "GARAGE", record: null };
  const entries = Array.from({ length: 12 }, (_, index) => ({ id: `c${index}`, index, best: 90 + index * 0.1, status: garage, user: index === 11 }));
  const who = Object.fromEntries(entries.map((entry) => [entry.id, { code: `C${entry.index}`, name: `Car ${entry.index}`, color: "#ff0000" }]));

  it("the tower: the clock head, the cut with its words and time, the drop zone and the tension state", () => {
    const board = qualiBoardOf({ entries, drop: 3, variant: "knockout" });
    const clock = qualiClockOf({ segment: { duration: 900 }, now: 850, variant: "knockout" });
    const { container } = render(<QualiTower board={board} who={who} clock={clock} words="Zona" segmentName="Q2" variant="knockout" label="Torre" fold={{ open: true, onToggle: () => {}, keep: qualiFoldOf(board) }} />);
    expect(screen.getByTestId("quali-clock").textContent).toBe("0:50");
    const tower = container.querySelector(".qh-tower");
    expect(tower.hasAttribute("data-tension")).toBe(true);
    const cut = screen.getByTestId("quali-cut");
    expect(cut.getAttribute("aria-label")).toMatch(/9/);
    expect(cut.textContent).toMatch(/1:30\.800/);
    expect(container.querySelectorAll('.qh-row[data-zone="drop"]')).toHaveLength(3);
    expect(container.querySelector(".qh-row[data-user]").getAttribute("data-zone")).toBe("drop");
  });

  it("the plate: the running lap with its two deltas in words, the result at the line", () => {
    const lap = { elapsed: 61.234, own: -0.12, pole: 0.3, projected: 3, lights: { cells: [{ value: 30, tone: "pb", text: "personal best" }, { value: 31.2, tone: "slow", text: "slower" }, {}] } };
    const { unmount } = render(<QualiPlate who={{ position: 6, name: "Carlos Sainz", color: "#ff0000" }} lap={lap} state="flying" />);
    expect(screen.getByTestId("quali-lap-clock").textContent).toBe("1:01.2");
    expect(screen.getByTestId("quali-delta-own").textContent).toBe("−0.120");
    expect(screen.getByTestId("quali-delta-pole").textContent).toBe("+0.300");
    expect(screen.getByTestId("quali-plate").textContent).toMatch(/3/);
    unmount();
    render(<QualiPlate who={{ position: 1, name: "Carlos Sainz" }} result={{ time: 89.9, position: 1, improved: true, pole: true, cells: null }} state="cool" />);
    expect(screen.getByTestId("quali-plate").getAttribute("data-tone")).toBe("best");
  });

  it("the banner says it in words and the sets in their titles", () => {
    render(<QualiBanner banner={{ kind: "pole", carId: "c0", time: 89.5, key: "k" }} who={who} segmentName="Q3" variant="final" />);
    expect(screen.getByTestId("quali-banner").textContent).toMatch(/1:29\.500/);
    const { container } = render(<TyreSets sets={[{ compound: "soft", fresh: 2, used: 1 }]} />);
    expect(container.querySelector(".qh-sets__item").getAttribute("title")).toMatch(/2/);
  });
});

describe("Q-HUD · motion (DESIGN.md §2.6)", () => {
  const css = source("styles/qualiHud.css");
  it("keyframes move only transform and opacity, nothing loops, reduced motion stops it", () => {
    const frames = css.match(/@keyframes[^{]+\{([\s\S]*?)\n\}/g) || [];
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((block) => {
      const props = [...block.matchAll(/^\s+([a-z-]+):/gm)].map((match) => match[1]);
      props.forEach((prop) => expect(["transform", "opacity"]).toContain(prop));
    });
    expect(css).not.toMatch(/infinite/);
    expect(css).not.toMatch(/transition:\s*all/);
    expect(css).not.toMatch(/transition:[^;]*\b(width|height|top|left)\b/);
    expect(css).toMatch(/prefers-reduced-motion/);
    expect(css).toMatch(/var\(--mn-ease\)/);
  });

  it("no text under 11 px and no uppercase tracking", () => {
    expect(css).not.toMatch(/text-transform:\s*uppercase/);
    const sizes = [...css.matchAll(/font-size:\s*(\d+)px/g)].map((match) => Number(match[1]));
    sizes.forEach((size) => expect(size).toBeGreaterThanOrEqual(11));
  });
});
