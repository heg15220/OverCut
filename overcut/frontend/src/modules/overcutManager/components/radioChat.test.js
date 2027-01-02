// RF-CMD-03, RF-3D-05, RNF-02/08/09.
import React from "react";
import "@testing-library/jest-dom";
import { render, screen, fireEvent } from "@testing-library/react";
import RadioChat, { radioOrderText, radioTurns } from "./RadioChat";
import { hudZonesOf } from "./hudLayout";

test.each([
  ["Carlos: «Hay humo». Ingeniero: «Lo vemos»." , "Hay humo", "Lo vemos"],
  ['Carlos: "I see smoke." Engineer: "Copy."', "I see smoke.", "Copy."],
])("split legacy exchanges by speaker in both languages", (line, a, b) => {
  expect(radioTurns({ kind: "incident-failure" }, line, "Carlos")).toEqual([{ pilot: true, text: a }, { pilot: false, text: b }]);
  expect(radioTurns({ kind: "driver-ai" }, line, "Carlos")).toEqual([{ pilot: true, text: line }]);
});

test("radio reads back each specific toggle, its cancellation and the return to pace", () => {
  const messages = ["avoidKerbs", "cleanAir", "battleAssist"].flatMap((key) => [
    radioOrderText("setTactics", { [key]: true }), radioOrderText("setTactics", { [key]: false }),
    radioOrderText("followPace", key),
  ]);
  expect(messages.every(Boolean)).toBe(true);
  expect(new Set(messages).size).toBe(messages.length);
});

test("race control, orders, driver and engineer are separate and keyboard accessible", () => {
  const close = jest.fn();
  const entries = [
    { key: "a", lap: 3, kind: "race", text: "Green flag" },
    { key: "b", lap: 3, kind: "radio", message: { carId: "c", kind: "order" }, text: radioOrderText("requestPit", "medium") },
    { key: "c", lap: 3, kind: "radio", message: { carId: "c", kind: "driver-ai" }, text: "Coming in now" },
    { key: "empty", lap: 3, kind: "race", text: "" },
  ];
  render(<RadioChat entries={entries} details={{ names: { c: "Carlos" }, drivers: { c: { driverId: "c" } }, year: 2024 }} onClose={close} />);
  expect(screen.getByRole("log")).toHaveTextContent(/Box, box/);
  expect(screen.getByRole("log")).toHaveTextContent("Coming in now");
  expect(screen.getByTestId("replay-helmet")).toBeInTheDocument();
  expect(screen.queryByText("Green flag")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Track|Pista/ }));
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: /All|Todo/ }));
  expect(screen.getAllByRole("listitem")).toHaveLength(3);
  fireEvent.keyDown(screen.getByRole("log"), { key: "Escape" });
  expect(close).toHaveBeenCalledTimes(1);
});

test.each([[1101, 560], [1280, 720], [1366, 768], [1920, 1080]])("radio stays clear of map, telemetry, cards and flags at %ix%i", (w, h) => {
  for (const map of [false, true]) for (const open of [false, true]) for (const radioChat of [false, true]) {
    const { radio, side, centre, cards, flag, status } = hudZonesOf({ w, h }, {
      cards: [{ open: !open }, { open }], mid: true, centre: "telemetry", radio: !radioChat,
      flag: true, radioAccess: true, radioChat, map,
    }).rects;
    expect(radio).toBeTruthy();
    expect(side.h).toBeGreaterThan(0);
    for (const r of [side, centre, ...cards, flag, status].filter(Boolean)) {
      expect(radio.x >= r.x + r.w || radio.y >= r.y + r.h || radio.y + radio.h <= r.y || radio.x + radio.w <= r.x).toBe(true);
    }
  }
});
