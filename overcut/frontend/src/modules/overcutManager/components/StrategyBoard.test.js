/** RF-SIM-13, RF-CMD-01/02, RNF-08/09: the strategy desk speaks in plain words and keeps the figures one click away. */
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import HUD from "../data/balance/hud.json";
import { weekendRaceArgs } from "../engine/career";
import { weekend } from "../engine/sim/simTestKit";
import { createRaceSession } from "../engine/worker/raceSession";
import StrategyBoard, { gapText, planHeadline, plansOf, tyreWord, windowOf } from "./StrategyBoard";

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
  expect(gapText(0.2)).toBe("Just as fast");
  expect(gapText(-6.4)).toBe("−6.4 s");
  expect(gapText(23.7)).toBe("+24 s");
  expect(gapText(500)).toBe("Over 60 s slower");
  const { fresh, good, worn } = HUD.strategyBoard.tyreWords;
  expect([1, fresh, good, worn, 0].map((life) => tyreWord(life).id)).toEqual(["fresh", "fresh", "good", "worn", "gone"]);
});

const item = (stops, compounds, delta, atRisk = 0) => ({ plan: { stops, compounds }, delta, atRisk });

test("only plans worth a look: different, not far off, and always the player's own", () => {
  const best = item([7, 24], ["soft", "hard", "hard"], 0);
  const same = item([8, 24], ["soft", "hard", "hard"], 1);
  const other = item([20], ["medium", "hard"], 6);
  const slow = item([12, 24], ["soft", "soft", "hard"], 120);
  const risky = item([15], ["soft", "hard"], 2, 9);
  const mine = item([5, 24], ["soft", "medium", "hard"], 200);
  const view = { lap: 0, best, reference: mine, choices: [best, same, risky, other, slow, mine] };
  expect(plansOf(view)).toEqual([best, other, mine]);
  expect(plansOf({ ...view, reference: best })).toEqual([best, other]);
  const moved = item([21], ["medium", "hard"], 7);
  expect(plansOf({ ...view, reference: moved, choices: [...view.choices, moved] })).toEqual([best, moved]);
  expect(windowOf(view, best)).toEqual([7, 8]);
  expect(windowOf(view, other)).toBeNull();
});

test("on the grid: the race drawn, one recommendation, and a click decides", () => {
  const state = race();
  const car = state.cars.find((entry) => entry.isUser);
  const onApply = jest.fn();
  const { container } = render(<StrategyBoard grid state={state} car={car} onApply={onApply} />);
  expect(screen.getAllByText("Recommended")).toHaveLength(1);
  expect(screen.getAllByText("Your plan")).toHaveLength(1);
  expect(screen.getByRole("img", { name: /tyre life through the race/i })).toBeInTheDocument();
  expect(container.querySelectorAll(".oc-st__plot polygon")).toHaveLength(car.plan.stops.length + 1);
  expect(container.querySelector("details").open).toBe(false);
  const rows = screen.getAllByRole("radio");
  expect(rows.length).toBeLessThanOrEqual(HUD.strategyBoard.plans);
  fireEvent.click(rows.find((row) => row.getAttribute("aria-checked") === "false") || rows[0]);
  expect(onApply).toHaveBeenLastCalledWith(expect.objectContaining({ stops: expect.any(Array), compounds: expect.any(Array) }), undefined);
  fireEvent.click(within(screen.getByRole("region", { name: "Driver's pace" })).getByRole("button", { name: /^attack|flat out/i }));
  expect(onApply).toHaveBeenLastCalledWith(car.plan.weatherPlan ? expect.anything() : expect.objectContaining({ stops: car.plan.stops }), expect.stringMatching(/push|attack/));
});

test("in the race: a pace is only a look until the button is pressed", () => {
  const state = race();
  const car = state.cars.find((entry) => entry.isUser);
  const onApply = jest.fn();
  render(<StrategyBoard state={state} car={car} onApply={onApply} />);
  const paces = within(screen.getByRole("region", { name: "Driver's pace" })).getAllByRole("button");
  expect(paces).toHaveLength(5);
  fireEvent.click(paces[4]);
  expect(paces[4]).toHaveAttribute("aria-pressed", "true");
  expect(onApply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /^use this/i }));
  expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ stops: expect.any(Array), compounds: expect.any(Array) }), "attack");
});

test("until the player picks, the recommended plan is taken by itself, a few steps at most", () => {
  const state = race();
  const car = state.cars.find((entry) => entry.isUser);
  const bad = { ...car, plan: { ...car.plan, stops: [3], compounds: [car.compound, car.compound === "soft" ? "hard" : "soft"], weatherPlan: false } };
  const onAdopt = jest.fn();
  const { rerender } = render(<StrategyBoard grid state={state} car={bad} onApply={() => {}} onAdopt={onAdopt} />);
  expect(onAdopt).toHaveBeenCalledTimes(1);
  for (let i = 0; i < 10; i += 1) rerender(<StrategyBoard grid state={state} car={{ ...bad }} onApply={() => {}} onAdopt={onAdopt} />);
  expect(onAdopt.mock.calls.length).toBeLessThanOrEqual(HUD.strategyBoard.adoptSteps);
});
