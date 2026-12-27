/** The own team's badge in the live timing (RF-CAR-06, RNF-09): only for a team the player built. */
import React from "react";
import { render, screen } from "@testing-library/react";
import { normalizeBrand } from "../../engine/ownTeam/brand";
import { TimingTower } from "../Broadcast";
import { LowerThird } from "../BroadcastHud";
import { QualiPlate } from "../QualiHud";

jest.mock("../../../../helpers/sourceTictactoeImages", () => ({ sourceTictactoeImages: Object.assign(() => null, { keys: () => [] }) }));

const own = { id: "custom-nov-2026", custom: true, name: "Nova", short: "NOV", color: "#e4571f", color2: "#241612", brand: normalizeBrand({}) };
const real = { id: "mclaren", name: "McLaren", short: "MCL", color: "#ff8000" };
const row = (id, position, team) => ({ id, position, code: id.toUpperCase(), color: team.color, team, value: "+1.000", flags: {} });
const clock = { running: 2, lap: 9, last: 77.7, showLast: true, phase: "push" };

test("the tower marks the rows of the own team and no other", () => {
  const { container } = render(<TimingTower title="Race" label="Tower" rows={[row("nor", 1, real), row("hir", 2, own)]} />);
  const marks = [...container.querySelectorAll(".lv-own-mark")];
  expect(marks.map((mark) => mark.closest(".lv-row").dataset.id)).toEqual(["hir"]);
  expect(marks[0].querySelector("svg")).toHaveAttribute("width", "16");
});

test("so do the lower third and the qualifying plate", () => {
  const { container, rerender } = render(<LowerThird who={{ position: 2, name: "Ryo", team: "Nova", color: own.color, ownTeam: own }} clock={clock} />);
  expect(container.querySelector(".bc-lower__own svg")).toBeTruthy();
  rerender(<LowerThird who={{ position: 1, name: "Lando", team: "McLaren", color: real.color, ownTeam: real }} clock={clock} />);
  expect(container.querySelector(".bc-lower__own")).toBeNull();
  rerender(<QualiPlate who={{ position: 2, name: "Ryo", team: "Nova", color: own.color, ownTeam: own }} state="out" />);
  expect(screen.getByTestId("quali-plate").querySelector(".qh-plate__own svg")).toBeTruthy();
});
