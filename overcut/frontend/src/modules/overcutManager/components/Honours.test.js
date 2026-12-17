/** RF-CAR-03, RF-WKD-07, RNF-08/09, SRS §7.2. Driver and constructor titles are independent. */
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { Honours, RacePoster } from "./Honours";

jest.mock("../../../helpers/sourceTictactoeImages", () => ({
  sourceTictactoeImages: Object.assign(() => null, { keys: () => [] }),
}));

const career = { teamId: "oc", year: 1997, managerName: "Alex", world: { teams: {
  oc: { name: "OverCut Racing", id: "oc", short: "OCR", color: "#10294f", custom: true },
} } };

it.each([
  ["oc", "oc", "double", "Double champions"],
  ["oc", "rival", "drivers", "Drivers’ champion"],
  ["rival", "oc", "constructors", "Constructors’ champions"],
])("RF-CAR-03 shows the right honours for driver %s / constructor %s", (pilot, team, kind, title) => {
  render(<Honours career={career} driver={{ teamId: pilot, name: "Test Pilot", total: 99.5, wins: 3 }}
    constructorRow={{ teamId: team, total: 140, podiums: 7 }}><p>Season report</p></Honours>);
  expect(screen.getByRole("dialog", { name: title })).toHaveAttribute("data-title", kind);
  expect(Boolean(screen.queryByText("99.5 points"))).toBe(pilot === "oc");
  expect(Boolean(screen.queryByText("140 points"))).toBe(team === "oc");
  expect(screen.getByRole("button")).toHaveFocus();
  fireEvent.click(screen.getByRole("button"));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("Season report")).toBeInTheDocument();
});

it("RF-CAR-03 goes straight to the report if both titles went elsewhere", () => {
  render(<Honours career={career} driver={{ teamId: "rival" }} constructorRow={{ teamId: "rival" }}>
    <p>Season report</p>
  </Honours>);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("Season report")).toBeInTheDocument();
});

it("RF-WKD-07 only celebrates the classified winner", () => {
  const dnf = { teamId: "oc", name: "DNF", status: "mechanical", position: 2 };
  const winner = { teamId: "oc", name: "First", status: "finished", position: 1 };
  const poster = rows => <RacePoster teams={career.world.teams} summary={{ name: "Jerez", rows }} />;
  const { rerender } = render(poster([dnf, winner]));
  expect(screen.getByText("First")).toBeInTheDocument();
  rerender(poster([dnf]));
  expect(screen.queryByText("Winner")).toBeNull();
});
