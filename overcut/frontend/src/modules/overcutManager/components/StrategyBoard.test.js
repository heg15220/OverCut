/** RF-SIM-13, RF-CMD-01/02, RNF-08/09: the strategy desk speaks in plain words and keeps the figures one click away. */
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import HUD from "../data/balance/hud.json";
import { weekendRaceArgs } from "../engine/career";
import { weekend } from "../engine/sim/simTestKit";
import { createRaceSession } from "../engine/worker/raceSession";
import StrategyBoard, { gainText, planHeadline, tyreWord } from "./StrategyBoard";

jest.mock("../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => [];
  return { sourceTictactoeImages: resolve };
});

const race = () => {
  const session = createRaceSession();
  session.handle({ type: "create", args: weekendRaceArgs(weekend({ seed: "board" }).career) });
  return session.peek();
};

test("a plan is an order: when to stop and what to fit", () => {
  expect(planHeadline({ stops: [], compounds: ["hard"] })).toBe("To the flag without stopping");
  expect(planHeadline({ stops: [15], compounds: ["soft", "medium"] })).toBe("Stop on lap 15 and fit the medium");
  expect(planHeadline({ stops: [15], compounds: ["soft", "medium"] }, { lap: 15 })).toBe("Pit now and fit the medium");
  const two = { stops: [15, 36], compounds: ["soft", "medium", "hard"] };
  expect(planHeadline(two, { grid: true })).toBe("2 stops: laps 15 and 36");
  expect(planHeadline(two, { lap: 9 })).toBe("Stop on lap 15 and fit the medium");
  expect(planHeadline({ stops: [22], compounds: ["hard", "hard"] }, { fuelOnly: true })).toBe("Refuel on lap 22");
});

test("times and wear in words", () => {
  expect(gainText(0.2)).toBe("As fast as your plan");
  expect(gainText(-6.4)).toBe("6.4 s faster than your plan");
  expect(gainText(23.7)).toBe("24 s slower than your plan");
  const { fresh, good, worn } = HUD.strategyBoard.tyreWords;
  expect([1, fresh, good, worn, 0].map((life) => tyreWord(life).id)).toEqual(["fresh", "fresh", "good", "worn", "gone"]);
});

test("one recommendation, the race in tyres, five paces and the figures folded", () => {
  const state = race();
  const car = state.cars.find((item) => item.isUser);
  const onApply = jest.fn();
  const { container } = render(<StrategyBoard state={state} car={car} onApply={onApply} />);
  expect(screen.getAllByText("Recommended")).toHaveLength(1);
  expect(screen.getAllByText("Your current plan")).toHaveLength(1);
  expect(container.querySelectorAll(".is-lead .oc-st__stint").length).toBeGreaterThan(0);
  expect(container.querySelector("details").open).toBe(false);
  const paces = within(screen.getByRole("region", { name: "Driver's pace" })).getAllByRole("button");
  expect(paces).toHaveLength(5);
  fireEvent.click(paces[4]);
  expect(paces[4]).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getAllByRole("button", { name: /use this plan and pace/i })[0]);
  expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ stops: expect.any(Array), compounds: expect.any(Array) }), "attack");
});
