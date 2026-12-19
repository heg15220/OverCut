/** SRS §7.2, RF-WKD-02, RF-CMD-04, RF-3D-04, RNF-02/05/08/09. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useOptionalConsent } from "../../../cookies/ConsentContext";
import { RACE_BREAKS } from "../../common/components/AdVignetteConfig";
import * as config from "../../common/components/AdVignetteConfig";
import { raceSlot, useRaceBreak } from "./RaceBreak";
import { hudZonesOf } from "./hudLayout";

jest.mock("../../../cookies/ConsentContext", () => ({ useOptionalConsent: jest.fn() }));

const frame = { green: true, laps: 60, lap: 19, fraction: 0 };
function Probe({ preview, ...props }) {
  const { active, close } = useRaceBreak({ ...frame, ...props }, preview);
  return active ? <button type="button" onClick={close}>{active.id}</button> : null;
}

beforeEach(() => {
  jest.useFakeTimers();
  useOptionalConsent.mockReturnValue({ loaded: true, ads: true });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test("RF-WKD-02 · Google only opens on player pause, once per window and without a timer", () => {
  jest.spyOn(config, "googleUnit").mockReturnValue("1111111111");
  const { rerender } = render(<Probe />);
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<Probe paused />);
  act(() => jest.advanceTimersByTime(60000));
  expect(screen.getByRole("button")).toHaveTextContent(RACE_BREAKS[0].id);
  rerender(<Probe />);
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<Probe paused />);
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<Probe lap={40} paused />);
  expect(screen.getByRole("button")).toHaveTextContent(RACE_BREAKS[1].id);
  rerender(<Probe lap={40} paused blocked />);
  expect(screen.queryByRole("button")).toBeNull();
});

test("RF-WKD-02 · opening preview shows both slots once after lights out, with consent", () => {
  useOptionalConsent.mockReturnValue({ loaded: true, ads: false });
  const { rerender } = render(<Probe lap={1} preview />);
  expect(screen.queryByRole("button")).toBeNull();
  useOptionalConsent.mockReturnValue({ loaded: true, ads: true });
  rerender(<Probe lap={1} preview green={false} />);
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<Probe lap={1} preview />);
  expect(screen.getByRole("button")).toHaveTextContent(RACE_BREAKS[0].id);
  act(() => jest.advanceTimersByTime(RACE_BREAKS[0].durationMs));
  expect(screen.getByRole("button")).toHaveTextContent(RACE_BREAKS[1].id);
  fireEvent.click(screen.getByRole("button"));
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<Probe lap={19} preview />);
  expect(screen.queryByRole("button")).toBeNull();
});

test("only two windows between 30% and 80% of a GP, never on the opening or final lap", () => {
  expect(RACE_BREAKS).toHaveLength(2);
  for (const laps of [1, 2, 3, 5, 17, 44, 57, 78]) {
    const slots = new Set();
    const outside = [];
    for (let n = 0; n < laps * 10; n++) {
      const lap = Math.floor(n / 10) + 1;
      const slot = raceSlot({ ...frame, lap, laps, fraction: n % 10 / 10 });
      if (slot) slots.add(slot.id);
      const protectedLap = lap === 1 || lap === laps || n < laps * 3 || n >= laps * 8;
      if (protectedLap && slot) outside.push(n);
    }
    expect(outside).toEqual([]);
    expect(slots.size).toBe(laps < 3 ? 0 : laps === 3 ? 1 : 2);
  }
  expect(raceSlot({ ...frame, sprint: true })).toBeNull();
});

test("consent, race control and play state gate a slot, which expires on interruption", () => {
  useOptionalConsent.mockReturnValue(null);
  const { rerender } = render(<Probe />);
  expect(screen.queryByRole("button")).toBeNull();
  for (const consent of [{ ads: false, loaded: true }, { ads: true, loaded: false }, { ads: true, loaded: true, bannerOpen: true }]) {
    useOptionalConsent.mockReturnValue(consent);
    rerender(<Probe />);
    expect(screen.queryByRole("button")).toBeNull();
  }
  useOptionalConsent.mockReturnValue({ ads: true, loaded: true });
  rerender(<Probe green={false} />);
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<Probe blocked />);
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<Probe />);
  expect(screen.getByRole("button")).toBeInTheDocument();
  rerender(<Probe green={false} />);
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<Probe />);
  expect(screen.queryByRole("button")).toBeNull();
});

test("hidden tabs do not start a slot and revocation immediately removes it", () => {
  const hidden = jest.spyOn(document, "hidden", "get").mockReturnValue(true);
  try {
    const { rerender } = render(<Probe />);
    expect(screen.queryByRole("button")).toBeNull();
    hidden.mockReturnValue(false);
    fireEvent(document, new Event("visibilitychange"));
    expect(screen.getByRole("button")).toBeInTheDocument();
    useOptionalConsent.mockReturnValue({ loaded: true, ads: false });
    rerender(<Probe />);
    expect(screen.queryByRole("button")).toBeNull();
  } finally {
    hidden.mockRestore();
  }
});

test("real-time expiry, rotation, dismiss and skips cannot restart a promotion", () => {
  const { rerender } = render(<React.StrictMode><Probe /></React.StrictMode>);
  act(() => jest.advanceTimersByTime(11000));
  rerender(<React.StrictMode><Probe lap={20} /></React.StrictMode>);
  expect(screen.getByRole("button")).toHaveTextContent(RACE_BREAKS[0].id);
  act(() => jest.advanceTimersByTime(1000));
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<React.StrictMode><Probe lap={40} /></React.StrictMode>);
  expect(screen.getByRole("button")).toHaveTextContent(RACE_BREAKS[1].id);
  fireEvent.click(screen.getByRole("button"));
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<React.StrictMode><Probe lap={1} /></React.StrictMode>);
  rerender(<React.StrictMode><Probe lap={19} /></React.StrictMode>);
  expect(screen.queryByRole("button")).toBeNull();
});

test("leaving the window removes the strip immediately, including a skip to the flag", () => {
  const { rerender } = render(<Probe />);
  rerender(<Probe lap={28} />);
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<Probe lap={40} />);
  expect(screen.getByRole("button")).toBeInTheDocument();
  rerender(<Probe lap={60} />);
  expect(screen.queryByRole("button")).toBeNull();
});

test.each([[1101,560,60],[1280,720,78],[1920,1080,78],[1280,720,240],[1920,1080,240]])("reserves the strip on %i x %i", (w,h,stripHeight) => {
  const zones = hudZonesOf({ w,h }, { cards: [{ open: true },{ open: false }], mid: true, map: true, stripHeight });
  expect(zones.zoned).toBe(true);
  for (const rect of [...zones.rects.cards, zones.rects.mid, zones.rects.side]) {
    expect(rect.y + rect.h).toBeLessThanOrEqual(h - stripHeight);
  }
});
