/** RF-3D-04, RF-WKD-03/07, RNF-05/08/09, SRS §7.2. */
import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { PlaybackBar, TimingTower } from "./Broadcast";
import { onboardHidden, useOnboardHud } from "./onboardHud";
import { QualiPlate, QualiTower } from "./QualiHud";
import { flyingLapOf, qualiBoardOf, qualiClockOf, referenceSectors, timedAttemptsOf, visibleSectorBests } from "./qualiModel";
import { t } from "./texts";
import { hudZonesOf } from "./hudLayout";
import HUD from "../data/balance/hud.json";

jest.mock("../../../helpers/sourceTictactoeImages", () => ({
  sourceTictactoeImages: Object.assign(() => "logo.png", { keys: () => [] }),
}));

const Controls = () => {
  const hud = useOnboardHud();
  return <PlaybackBar speeds={[1, 2]} speed={1} onboardHud={hud} cameraLabel="Onboard" />;
};

it("remembers a clean onboard after a remount without affecting exterior, TV or map", () => {
  const button = () => screen.getByRole("button", { name: /HUD onboard|Onboard HUD/ });
  const { unmount } = render(<Controls />);
  expect(button()).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(button());
  expect(button()).toHaveAttribute("aria-pressed", "false");
  unmount();
  render(<Controls />);
  expect(button()).toHaveAttribute("aria-pressed", "false");
  expect(onboardHidden("onboard", false)).toBe(true);
  for (const view of ["tv", "exterior", "map"]) expect(onboardHidden(view, false)).toBe(false);
  fireEvent.click(button());
  expect(button()).toHaveAttribute("aria-pressed", "true");
});

it("expands the race tower and transfers leader styling after an overtake", () => {
  const entries = Array.from({ length: 22 }, (_, i) => ({ id: String(i), code: "D" + i, color: "#882244", flags: {} }));
  function Tower({ order }) {
    const [open, onToggle] = useState(false);
    return <TimingTower rows={order.map((e, i) => ({ ...e, position: i + 1 }))} title="Race" label="Timing"
      lap={{ now: 3, of: 58 }} fold={{ open, onToggle, rows: 10 }} />;
  }
  const { rerender } = render(<Tower order={entries} />);
  expect(screen.getAllByRole("listitem")[0]).toHaveClass("is-leader");
  fireEvent.click(screen.getByRole("button", { name: /22/ }));
  expect(screen.getByRole("button", { expanded: true })).toBeInTheDocument();
  expect(screen.getAllByRole("listitem")).toHaveLength(22);
  rerender(<Tower order={[entries[1], entries[0], ...entries.slice(2)]} />);
  expect(screen.getAllByRole("listitem")[0]).toHaveAttribute("data-id", "1");
  expect(screen.getAllByRole("listitem")[0]).toHaveClass("is-leader");
  expect(screen.getAllByRole("listitem")[1]).not.toHaveClass("is-leader");
});

it("keeps all three splits readable above two open garage panels on small desktops", () => {
  const { rects } = hudZonesOf({ w: 1120, h: 700 }, { cards: [{ open: true }, { open: true }], towerRows: 22, centre: "plate", quali: true },
    HUD.layout, { ...HUD.broadcast, plate: HUD.quali.plate });
  expect(rects.centre.w).toBeGreaterThanOrEqual(580);
  expect(rects.centre.x).toBeGreaterThan(rects.tower.x + rects.tower.w);
  expect(rects.centre.y + rects.centre.h).toBeLessThan(Math.min(...rects.cards.map((card) => card.y)));
});

const a = { end: 90, flying: 90, sectors: [29, 30, 31] };
const b = { end: 240, flying: 87, sectors: [28, 29, 30] };
const car = { id: "x", best: 87, bestSectors: b.sectors, history: [a, b] };
const current = { car, best: 90, phase: "flying", runPhase: "PUSH", elapsed: 33.25, sectors: [28.85], record: { kind: "push" } };
const statuses = { x: current, y: { car: { history: [] }, phase: "garage", runPhase: "GARAGE" } };
const board = qualiBoardOf({ entries: [{ id: "x", best: 90, status: current }, { id: "y", best: 89, status: statuses.y }] });
const monitor = { statuses, now: 185, leaderSectors: [28.75, 30, 30.25], onFlyingLap: 1 };

it("updates the session benchmark at the timing line, without reading future sectors or editing the engine", () => {
  const completed = Object.freeze([29, 30, 31]);
  const rival = { ...current, sectors: [28.72], record: { kind: "push", sectors: [28.72, 27, 24] } };
  expect(visibleSectorBests(completed, [current, rival])).toEqual([28.72, 30, 31]);
});

it("compares passed splits only and picks the timed driver directly from the monitor", () => {
  const lights = { x: { cells: [{ value: 28.85, tone: "pb", text: "PB" }] } };
  const attempts = timedAttemptsOf({ board, lights, ...monitor });
  expect(attempts).toHaveLength(1);
  expect(attempts[0]).toMatchObject({ id: "x", time: 33.25, passed: 1, delta: 0.1 });
  expect(timedAttemptsOf({ board, lights, ...monitor, leaderSectors: null })[0].delta).toBeNull();
  const pick = jest.fn();
  render(<QualiTower board={board} who={{ x: { code: "ALO" } }} clock={qualiClockOf({ segment: { duration: 900 }, now: 185 })}
    monitor={monitor} lights={lights} onPick={pick} segmentName="Q1" />);
  fireEvent.click(screen.getByRole("button", { name: /En vuelta|Flying laps/ }));
  const active = screen.getByRole("button", { name: /ALO/ });
  expect(active).toHaveTextContent("+0.100");
  expect(active).toHaveTextContent("S2");
  fireEvent.click(active);
  expect(pick).toHaveBeenCalledWith("x");
  fireEvent.click(screen.getByRole("button", { name: t("Tiempos", "Standings") }));
  expect(screen.queryByRole("button", { name: /ALO/ })).not.toBeInTheDocument();
});

it("never uses a future best, and separates the running sector from estimates and the actual cut", () => {
  expect(referenceSectors(car, 90, 185)).toEqual(a.sectors);
  const lap = flyingLapOf({ car, status: current, now: 185 });
  expect(lap).toMatchObject({ own: -0.15, projectedTime: 89.85, active: 1 });
  expect(lap.sectorClock).toBeCloseTo(4.4, 6);
  render(<QualiPlate who={{ position: 2, name: "Alonso" }} lap={lap} cutTime={90.05} />);
  expect(screen.getByText("1:29.850")).toBeInTheDocument();
  expect(screen.getByText("−0.200")).toBeInTheDocument();
  expect(screen.getByText("4.4")).toBeInTheDocument();
});

it("removes finished laps after the hold and never counts a deleted time", () => {
  const finished = { ...board, rows: [{ id: "x", state: "cool", knocked: null }] };
  const results = (now, history) => timedAttemptsOf({ board: finished, now, statuses: { x: { car: { history } } }, lights: {} });
  expect(results(93, [a])[0]).toMatchObject({ time: 90, flying: false, passed: 3 });
  expect(results(120, [a])).toEqual([]);
  expect(results(93, [{ end: 90, deleted: a }])).toEqual([]);
});
