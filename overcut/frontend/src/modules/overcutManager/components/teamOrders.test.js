/** SRS §7.2 · RF-CMD-01, RNF-08/09 */
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { TeamOrders, teamOrderStatus } from "./TeamOrders";

jest.mock("../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => [];
  return { sourceTictactoeImages: resolve };
});

const pair = [
  { id: "alo", position: 1, status: "running", teamId: "ferrari" },
  { id: "mas", position: 22, status: "running", teamId: "ferrari" },
];
const controls = { cars: pair, options: ["free", "hold", "swap"], rows: {}, flagged: () => false };

test("the three team commands target the team, acknowledge the engine and account for cars between drivers", () => {
  const command = jest.fn();
  const hud = (order, request, rows = {}) => (
    <TeamOrders {...controls} rows={rows} command={command}
      state={{ teamOrders: { ferrari: order }, teamSwaps: { ferrari: request } }} />
  );
  const { rerender } = render(hud("free"));
  const actions = within(screen.getByRole("radiogroup", { name: /team orders|órdenes de equipo/i }));
  const [free, hold, swap] = actions.getAllByRole("radio");
  fireEvent.click(hold);
  rerender(hud("hold"));
  expect(hold).toHaveAttribute("aria-checked", "true");
  fireEvent.click(swap);
  rerender(hud("swap", { stage: "traffic" }));
  expect(swap).toHaveAttribute("aria-checked", "true");
  expect(screen.getByRole("status")).toHaveTextContent("20");
  rerender(hud("swap", { stage: "gap" }, { mas: { position: 2 } }));
  expect(screen.getByRole("status")).toHaveTextContent(/2[,.]5 s/);
  fireEvent.click(free);
  expect(command.mock.calls).toEqual(["hold", "swap", "free"].map((order) => ["setTeamOrder", "ferrari", order]));
  rerender(hud("free", { stage: "done" }));
  expect(screen.getByRole("status")).toHaveTextContent(/complet/i);
  rerender(hud("free", null, { mas: { out: true } }));
  expect(swap).toBeDisabled();
  fireEvent.click(swap);
  expect(command).toHaveBeenCalledTimes(3);
});

test("race control, stopped cars and a pit call take precedence over a stale gap", () => {
  const text = (stage, extra = {}) => teamOrderStatus({ order: "swap", available: true, request: { stage }, carsBetween: 3, ...extra });
  expect(text("traffic")).toMatch(/3/);
  expect(text("traffic", { neutral: true })).toBe(text("restricted"));
  expect(text("boxes")).toMatch(/pit|boxes/i);
  expect(text("passing")).toMatch(/posi/i);
  expect(text("traffic", { available: false })).not.toMatch(/3/);
});
