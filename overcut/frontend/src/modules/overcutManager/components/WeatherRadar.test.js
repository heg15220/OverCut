/** RF-WKD-02/03/05, RNF-08/09. The table and its controls work without WebGL or Canvas. */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { advanceRadar, makeRadar, radarForecast } from "../engine/weather/radar";
import { guidanceOf } from "../engine/weather/guidance";
import WeatherRadar from "./WeatherRadar";
import { rainChanceOf } from "./useRainChance";
import { StatusStrip } from "./Broadcast";
import { skyNowOf } from "./hudConditions";
import RACE_WEATHER from "../data/balance/race-weather.json";
import { changeText, outlookOf } from "./weatherOutlook";

jest.mock("../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => [];
  return { sourceTictactoeImages: resolve };
});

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

describe("RF-SIM-11, RF-HQ-02, RNF-08/09 · the forecast in words", () => {
  // Dry for 8 minutes, rain for 12, dry again: one state a minute.
  const states = Array.from({ length: 90 }, (_, minute) => (minute >= 8 && minute < 20 ? 5 : 1));
  const matrix = Array.from({ length: 7 }, (_, i) => Array.from({ length: 7 }, (__, j) => (i === j ? 0.4 : 0.1)));
  const at = (index) => ({
    ...makeRadar({ seed: "words", rainRate: states[index] === 5 ? 5 : 0, seconds: 0 }),
    guidance: { ...guidanceOf({ states, index, stepMinutes: 1, climate: { matrix, start: Array(7).fill(1 / 7) }, accuracy: 1, key: 3, steps: 63 }), at: 0 },
  });

  test("says when the rain comes, and in the rain when it stops", () => {
    expect(outlookOf(at(2)).headline).toMatch(/(en|in) \d+(–\d+)? min · \d+ ?%/);
    expect(outlookOf(at(2)).changes[0].rain).toBe(true);
    const wet = outlookOf(at(14));
    expect(wet.raining).toBe(true);
    expect(wet.changes[0].rain).toBe(false);
    expect(wet.headline).toMatch(/Deja de llover|Rain stops/);
    expect(outlookOf(makeRadar({ seed: "words", rainRate: 0, seconds: 0 }))).toBeNull();
  });

  test("a drizzle says it will not wet the track, and falling rain is not shown as 0.0 mm", () => {
    const change = { rain: true, p: 0.98, from: 3, to: 5, peak: 3 };
    expect(changeText(change)).toMatch(/no moja la pista|track stays dry/);
    expect(changeText({ ...change, peak: 5 })).not.toMatch(/no moja la pista|track stays dry/);
    const strip = (props) => render(<StatusStrip flag={{ kind: "green", label: "Green" }} clock="15:00:00" airTemp={20} trackTemp={24} rainChance={98} change="" {...props} />);
    const falling = strip({ rainRate: 1.5, wetness: 0.02, waterMm: 0.005 });
    expect(falling.container.textContent).toContain("1.5 mm/h");
    falling.unmount();
    expect(strip({ rainRate: 1.5, wetness: 0.13, waterMm: 0.04 }).container.textContent).toContain("0.04 mm");
  });

  test("the panel gives the next hour as text too, and the button the chance of the next minutes", () => {
    render(<WeatherRadar radar={at(5)} surface={null} />);
    const button = screen.getByRole("button", { name: /Radar/ });
    expect(button.textContent).toContain(outlookOf(at(5)).headline);
    fireEvent.click(button);
    expect(button.textContent).toContain(`${rainChanceOf(at(5))}%`);
    expect(screen.getByRole("img", { name: /\+60 min \d+%/ })).toBeTruthy();
    expect(screen.getAllByRole("listitem").length).toBeGreaterThan(0);
  });
});

it("RF-SIM-11: the strip shows the sun only under an almost clear sky", () => {
  const { sunny, cloudy, overcast } = RACE_WEATHER.temperature.sun.cloudByState;
  expect([sunny, 0.45, cloudy, overcast].map((cover) => skyNowOf(0, cover))).toEqual(["sun", "partly", "cloud", "cloud"]);
  expect(skyNowOf(0.4, sunny)).toBe("rain");
});
