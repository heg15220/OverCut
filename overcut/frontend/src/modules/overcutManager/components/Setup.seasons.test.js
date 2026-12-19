/** RF-CAR-01/02 · the real wizard loads the selected season before offering its teams. */
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../data/reference";
import { createContext } from "../engine/career";
import Setup from "./Setup";
import { raceName } from "./texts";

// Webpack's image context is unavailable in jsdom.
jest.mock("../../../helpers/sourceTictactoeImages", () => ({
  sourceTictactoeImages: Object.assign(() => null, { keys: () => [] }),
}));

test("RF-CAR-02 pack and bootstrap labels identify the same Grand Prix", () => {
  expect(raceName("Australia Grand Prix")).toBe(raceName("Australian Grand Prix"));
  expect(raceName("United States West Grand Prix")).toBe(raceName("United States Grand Prix West"));
  expect(raceName("Custom Race")).toBe("Custom Race");
});

test("the historical selector opens the additional grids", async () => {
  const engine = createContext(fallbackBootstrap, reference);
  render(<MemoryRouter><Setup backTo="/" engine={engine} /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: /Nueva partida|New career/i }));
  expect(screen.getAllByRole("radio")).toHaveLength(51);
  const next = screen.getByRole("button", { name: /Siguiente|Next/i });
  fireEvent.keyDown(screen.getByRole("radio", { name: "2026" }), { key: "ArrowUp" });
  expect(screen.getByRole("radio", { name: "2016" })).toHaveFocus();
  fireEvent.keyDown(screen.getByRole("radio", { name: "2016" }), { key: "Home" });
  expect(screen.getByRole("radio", { name: "1976" })).toHaveFocus();
  for (const [year, teams, races] of [[1977, 21, 17], [1982, 17, 16], [1987, 16, 16], [1989, 20, 16], [2015, 10, 19], [2017, 10, 20]]) {
    const option = screen.getByRole("radio", { name: String(year) });
    fireEvent.click(option);
    await waitFor(() => expect(next.disabled).toBe(false));
    expect(option.getAttribute("aria-checked")).toBe("true");
    expect(engine.packs[year].year).toBe(year);
    const details = screen.getAllByRole("definition");
    expect(details[0]).toHaveTextContent(String(teams));
    expect(details[1]).toHaveTextContent(String(races));
  }
});

test("RF-CAR-01/02 · §7.2 previewing a team does not choose it or change its pace rank", async () => {
  const engine = createContext(fallbackBootstrap, reference);
  render(<MemoryRouter><Setup backTo="/" engine={engine} /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: /Nueva partida|New career/i }));
  fireEvent.click(screen.getByRole("radio", { name: "2016" }));
  const next = screen.getByRole("button", { name: /Siguiente|Next/i });
  await waitFor(() => expect(next).toBeEnabled());
  fireEvent.click(next);
  const fixed = screen.getByRole("radio", { name: /Fixed/ });
  expect(screen.getByRole("radio", { name: /Open/ })).toBeChecked();
  fireEvent.click(fixed);
  expect(fixed).toBeChecked();
  fireEvent.click(next);
  expect(next).toBeDisabled();
  const original = screen.getByRole("button", { name: /^McLaren/i }).textContent;
  const search = screen.getByRole("searchbox");
  fireEvent.change(search, { target:{ value:"alonso" } });
  const result = screen.getByRole("button", { name: /^McLaren/i });
  expect(result.textContent).toEqual(original);
  expect(screen.queryByRole("button", { name:/^Mercedes/i })).toBeNull();
  fireEvent.click(result);
  expect(next).toBeEnabled();
  fireEvent.change(search, { target:{ value:"Ferrari" } });
  expect(next).toBeDisabled();
});
