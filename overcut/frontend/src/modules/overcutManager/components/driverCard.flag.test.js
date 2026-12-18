/**
 * HUD-4 of docs/manager/F1M24-GAMEPLAY.md, the flag (RF-WKD-07, RF-3D-04): at the flag the tower tags every finisher
 * and your driver cards fold to their result. Moved out of hud4.test.js by HUD-PIT HP-0 (docs/manager/HUD-PIT.md §7
 * pre-commit 4) so each test file belongs to one package: this is a driver-card case (HP-2, §3.4).
 */

import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { weekendRaceArgs } from "../engine/career";
import { createRace } from "../engine/race";
import { weekend } from "../engine/sim/simTestKit";
import { ManagerContext } from "./context";
import LiveRace from "./LiveRace";

jest.mock("../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => [];
  return { sourceTictactoeImages: resolve };
});

describe("HUD-4 · live: the flag", () => {
  afterEach(() => jest.useRealTimers());

  it("at the flag the tower tags every finisher and your panels fold to their result", () => {
    jest.useFakeTimers();
    const { career } = weekend({ seed: "hud4-flag" });
    const state = createRace(weekendRaceArgs(career));
    render(
      <ManagerContext.Provider value={{ career }}>
        <LiveRace state={state} onFinished={() => {}} title="Race" />
      </ManagerContext.Provider>,
    );
    // RF-3D-04, RNF-09: the compact race mounts the tower on demand.
    fireEvent.click(screen.getByRole("button", { name: /^Timing$/i }));
    fireEvent.click(screen.getByRole("button", { name: /to the flag/i }));
    act(() => {
      jest.advanceTimersByTime(200);
    });
    const running = state.cars.filter((car) => car.isUser && car.status === "finished");
    expect(screen.getAllByText(/chequered flag · P\d+/i)).toHaveLength(running.length);
    expect(screen.getAllByTitle(/^finished$/i).length).toBeGreaterThan(0);
  });
});
