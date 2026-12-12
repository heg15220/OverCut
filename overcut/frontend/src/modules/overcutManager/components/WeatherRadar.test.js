/** RF-WKD-02/03/05, RNF-08/09. The table and its controls work without WebGL or Canvas. */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { advanceRadar, makeRadar, radarForecast } from "../engine/weather/radar";
import WeatherRadar from "./WeatherRadar";

test("old replay frames do not fabricate live observations", () => {
  const { container } = render(<WeatherRadar radar={null} />);
  expect(container).toBeEmptyDOMElement();
});

test("radar is opt-in, horizon and threshold remain selected across scans, Esc restores focus", () => {
  const radar = makeRadar({ seed: "showers", rainRate: 1.5, seconds: 0 });
  const surface = { n: 3, width: 3, mm: [0.4, 0.12, 0.4, 0.4, 0.25, 0.4, 0.4, 0.35, 0.4] };
  const { rerender } = render(<WeatherRadar {...{ radar, surface }} />);
  const button = screen.getByRole("button", { name: /Radar/ });
  expect(button.textContent).toContain(radarForecast(radar, 5).chance + "%");
  expect(screen.queryByRole("table")).toBeNull();
  fireEvent.click(button);
  expect(screen.getAllByRole("row")).toHaveLength(4);
  expect(screen.getByText("0.12")).toBeTruthy();
  const horizon = screen.getByRole("button", { name: "+15 min" });
  fireEvent.click(horizon);
  const threshold = screen.getByRole("button", { name: "≥ 5" });
  fireEvent.click(threshold);
  const next = advanceRadar(radar, { rainRate: 0, seconds: 10 });
  rerender(<WeatherRadar radar={next} surface={surface} />);
  expect(horizon.getAttribute("aria-pressed")).toBe("true");
  expect(threshold.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getAllByText("0.00")).toHaveLength(3);
  fireEvent.keyDown(threshold, { key: "Escape" });
  expect(screen.queryByRole("table")).toBeNull();
  expect(button).toHaveFocus();
});
