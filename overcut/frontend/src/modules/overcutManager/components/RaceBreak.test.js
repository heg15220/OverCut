/** SRS §7.2, RF-WKD-02, RF-CMD-04, RF-3D-04, RNF-02/05/08/09. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useOptionalConsent } from "../../../cookies/ConsentContext";
import { RACE_BREAKS } from "../../common/components/AdVignetteConfig";
import * as config from "../../common/components/AdVignetteConfig";
import { raceSchedule, raceSlot, useRaceBreak } from "./RaceBreak";
import { hudZonesOf } from "./hudLayout";

jest.mock("../../../cookies/ConsentContext", () => ({ useOptionalConsent: jest.fn() }));

// 60 laps: due on laps 2, 13 (15 - 2) and 28 (30 - 2).
const frame = { green: true, laps: 60, lap: 13 };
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
  expect(screen.getByRole("button")).toHaveTextContent(RACE_BREAKS[1].id);
  rerender(<Probe />);
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<Probe paused />);
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<Probe lap={28} paused />);
  expect(screen.getByRole("button")).toHaveTextContent(RACE_BREAKS[2].id);
  rerender(<Probe lap={28} paused blocked />);
  expect(screen.queryByRole("button")).toBeNull();
});

test("RF-WKD-02 · opening preview shows every slot once after lights out, with consent", () => {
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
  expect(screen.getByRole("button")).toHaveTextContent(RACE_BREAKS[2].id);
  fireEvent.click(screen.getByRole("button"));
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<Probe lap={19} preview />);
  expect(screen.queryByRole("button")).toBeNull();
});

test("due on lap 2 and two laps before a quarter and a half of the race, never on the opening or final lap", () => {
  const laps = (n) => raceSchedule(n).map(({ from }) => from);
  expect(laps(57)).toEqual([2, 13, 27]);
  expect(laps(44)).toEqual([2, 9, 20]);
  expect(laps(78)).toEqual([2, 18, 37]);
  // Short races: whatever would fall on lap 2 or before is dropped.
  expect(laps(12)).toEqual([2, 4]);
  expect(laps(2)).toEqual([]);
  for (let n = 1; n <= 80; n++) {
    expect(raceSlot({ ...frame, lap: 1, laps: n })).toBeNull();
    expect(raceSlot({ ...frame, lap: n, laps: n })).toBeNull();
    raceSchedule(n).forEach(({ slot, from }) => expect(raceSlot({ ...frame, lap: from, laps: n })).toBe(slot));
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

test("real-time expiry, dismiss and skips cannot restart a promotion", () => {
  const strict = (props) => <React.StrictMode><Probe {...props} /></React.StrictMode>;
  const { rerender } = render(strict());
  act(() => jest.advanceTimersByTime(11000));
  rerender(strict({ lap: 14 }));
  expect(screen.getByRole("button")).toHaveTextContent(RACE_BREAKS[1].id);
  act(() => jest.advanceTimersByTime(1000));
  expect(screen.queryByRole("button")).toBeNull();
  rerender(strict({ lap: 28 }));
  expect(screen.getByRole("button")).toHaveTextContent(RACE_BREAKS[2].id);
  fireEvent.click(screen.getByRole("button"));
  expect(screen.queryByRole("button")).toBeNull();
  rerender(strict({ lap: 13 }));
  expect(screen.queryByRole("button")).toBeNull();
});

test("at ×16 it keeps its real seconds past its laps, and a skip to the flag removes it", () => {
  const { rerender } = render(<Probe />);
  rerender(<Probe lap={17} />);
  expect(screen.getByRole("button")).toHaveTextContent(RACE_BREAKS[1].id);
  act(() => jest.advanceTimersByTime(12000));
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<Probe lap={28} />);
  expect(screen.getByRole("button")).toBeInTheDocument();
  rerender(<Probe lap={60} />);
  expect(screen.queryByRole("button")).toBeNull();
});

test("a yellow flag on its lap delays it to the next lap, then it is lost", () => {
  const { rerender } = render(<Probe green={false} />);
  rerender(<Probe lap={14} />);
  expect(screen.getByRole("button")).toHaveTextContent(RACE_BREAKS[1].id);
  expect(raceSlot({ ...frame, lap: 15 })).toBeNull();
});

test.each([[1101,560,60],[1280,720,78],[1920,1080,78],[1280,720,240],[1920,1080,240]])("reserves the strip on %i x %i", (w,h,stripHeight) => {
  const zones = hudZonesOf({ w,h }, { cards: [{ open: true },{ open: false }], mid: true, map: true, stripHeight });
  expect(zones.zoned).toBe(true);
  for (const rect of [...zones.rects.cards, zones.rects.mid, zones.rects.side]) {
    expect(rect.y + rect.h).toBeLessThanOrEqual(h - stripHeight);
  }
});
