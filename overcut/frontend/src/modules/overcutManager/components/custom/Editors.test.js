/** RF-CAR-02, RF-3D-01/02/03, RNF-08, SRS §7.2. */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { Schedule } from "./Editors";

jest.mock("../atoms", () => ({ Flag: () => null, TeamBadge: () => null }));

const change = (role, value) => fireEvent.change(screen.getByRole(role), {target:{value}});

test("Jerez shows the exact historical variants and Atlas in the search and selected rounds", () => {
  const setCalendar = jest.fn();
  const calendar = [{id:"jerez-1", laps:73}, {id:"jerez-2", laps:69}];
  render(<Schedule world={{year:2014}} calendar={calendar} setCalendar={setCalendar}/>);
  change("searchbox", "jerez");
  expect(screen.getAllByRole("button", {name:/Jerez.*GLB Atlas.*1986–1990.*4.218 km/})).toHaveLength(2);
  expect(screen.getAllByRole("button", {name:/Jerez.*(Historical GLB|GLB histórico).*1994, 1997.*4.428 km/})).toHaveLength(2);
  change("combobox", "glb");
  expect(screen.getAllByRole("button", {name:/Jerez.*GLB Atlas.*1986–1990/})).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", {name:/Jerez.*GLB Atlas.*4.430 km/}));
  expect(setCalendar).toHaveBeenCalledWith([...calendar, {id:"atlas-31", laps:expect.any(Number), sprint:false}]);
});

test("the Algarve alias finds Portimão with or without accents and preserves historical rounds", () => {
  render(<Schedule world={{year:2021}} calendar={[]} setCalendar={jest.fn()}/>);
  change("searchbox", "PORTIMAO");
  expect(screen.getAllByRole("button", {name:/Portimão/})).toHaveLength(2);
  expect(screen.getByRole("button", {name:/Portimão.*GLB Atlas.*2020–2021/})).toBeEnabled();
  change("combobox", "atlas");
  change("searchbox", "Portimão");
  expect(screen.getByRole("button", {name:/Algarve.*GLB Atlas/})).toBeEnabled();
  expect(screen.queryByRole("button", {name:/Portimão.*2020/})).toBeNull();
  change("searchbox", "Mugello");
  expect(screen.getByRole("button", {name:/Mugello.*GLB Atlas/})).toBeEnabled();
  change("combobox", "history");
  expect(screen.getByRole("button", {name:/Mugello.*GLB Atlas.*2020/})).toBeEnabled();
});

test.each([
  ["street", "madring", /MADRING.*GLB Atlas.*5\.398 km/, "atlas-153"],
  ["street", "Bakú", /Baku City Circuit.*GLB Atlas/, "atlas-154"],
  ["street", "Singapur", /Marina Bay Street Circuit.*GLB Atlas.*4\.903 km/, "atlas-155"],
  ["street", "Valencia", /Valencia.*GLB Atlas.*2008–2012.*5\.419 km/, "valencia-1"],
  ["street", "València", /Valencia Street Circuit.*GLB Atlas.*5\.389 km/, "atlas-163"],
  ["road", "Circuito Internacional de Buddh", /Buddh International Circuit.*GLB Atlas/, "atlas-156"],
  ["road", "Korea International Circuit", /Yeongam.*2010–2013/, "yeongam-1"],
  ["road", "Losail", /Lusail International Circuit.*GLB Atlas/, "atlas-157"],
])("RF-CAR-02 RF-3D-01 §7.2 | %s includes %s and selects the right model", (kind, query, label, id) => {
  const setCalendar = jest.fn();
  render(<Schedule world={{year:2026}} calendar={[]} setCalendar={setCalendar}/>);
  change("searchbox", query);
  change("combobox", kind === "road" ? "street" : "road");
  expect(screen.queryByRole("button", {name:label})).toBeNull();
  change("combobox", kind);
  fireEvent.click(screen.getByRole("button", {name:label}));
  expect(setCalendar).toHaveBeenCalledWith([{id, laps:expect.any(Number), sprint:false}]);
});

test("RF-3D-03 Singapore keeps its four different GP layouts", () => {
  render(<Schedule world={{year:2024}} calendar={[]} setCalendar={jest.fn()}/>);
  change("combobox", "street");
  change("searchbox", "singapore");
  expect(screen.getAllByRole("button", {name:/Marina Bay.*(Singapur|Singapore)/})).toHaveLength(8);
  change("combobox", "history");
  expect(screen.getAllByRole("button", {name:/Marina Bay/})).toHaveLength(4);
  expect(screen.getByRole("button", {name:/GLB Atlas.*2023–2026/})).toBeEnabled();
});

test("the GLB filter respects the public build and never borrows a model from a different layout", () => {
  render(<Schedule world={{year:2014}} calendar={[]} setCalendar={jest.fn()}/>);
  change("searchbox", "catalunya-3");
  expect(screen.getByRole("button", {name:/Catalunya.*GLB Atlas.*2004–2006/})).toBeEnabled();
  change("searchbox", "galvez");
  expect(screen.getAllByRole("button", {name:/Gálvez.*GLB Atlas/}).length).toBeGreaterThanOrEqual(4);
  // Sochi is the only venue left without a model.
  change("searchbox", "sirius");
  expect(screen.getAllByRole("button", {name:/(Generated track|Trazado generado)/})).toHaveLength(1);
  change("combobox", "glb");
  expect(screen.queryByRole("button", {name:/(Generated track|Trazado generado)/})).toBeNull();
  change("searchbox", "catalunya-4");
  const model = screen.queryByRole("button", {name:/Catalunya.*(Historical GLB|GLB histórico).*2007–2020/});
  expect(Boolean(model)).toBe(process.env.REACT_APP_PUBLIC_BUILD !== "true");
});
