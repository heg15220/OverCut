/** RF-CAR-03, RF-INB-01/02, RNF-05/06/09. Calendar playback never owns simulation time. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import CalendarPassage from "./CalendarPassage";

jest.mock("../../../helpers/sourceTictactoeImages", () => ({
  sourceTictactoeImages: Object.assign(() => null, { keys: () => [] }),
}));

const race = { name: "Monza", date: "2024-03-05" };
const show = (finish, from = "2024-02-28") => render(
  <CalendarPassage from={from} to="2024-03-01" race={race} onFinish={finish} />
);
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test("shows leap day, then stops at the actual date and finishes once", () => {
  const finish = jest.fn();
  show(finish);
  const date = screen.getByText(/2024/);
  expect(date.dateTime).toBe("2024-02-28");
  act(() => jest.advanceTimersByTime(390));
  expect(date.dateTime).toBe("2024-02-29");
  act(() => jest.advanceTimersByTime(420));
  expect(date.dateTime).toBe("2024-03-01");
  expect(finish).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(500));
  expect(finish).toHaveBeenCalledTimes(1);
});

test("a long break is bounded and Escape cancels playback when dismissed", () => {
  const finish = jest.fn();
  const { unmount } = show(finish, "2024-01-01");
  act(() => jest.advanceTimersByTime(3600));
  expect(finish).toHaveBeenCalledTimes(1);
  unmount();
  const view = show(finish);
  const button = screen.getByRole("button");
  expect(button).toHaveFocus();
  fireEvent.keyDown(button, { key: "Escape" });
  expect(finish).toHaveBeenCalledTimes(2);
  view.unmount();
  act(() => jest.advanceTimersByTime(4000));
  expect(finish).toHaveBeenCalledTimes(2);
});
