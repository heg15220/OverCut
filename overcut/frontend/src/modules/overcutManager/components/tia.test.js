/** RF-SIM-10, RNF-05/06/08/09. Live and archived decisions use the same event. */
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { EventBanner } from "./Broadcast";
import { PenaltyControl } from "./DriverCard";
import { radioLine } from "./radioLines";
import { radioNowOf } from "./broadcastModel";
import TiaDecisions from "./TiaDecisions";
import { eventBanners } from "./hudBanners";
import { commentary } from "./texts";
import { rowMarkOf } from "./incidentModel";
import { incidentOf } from "./tower";

jest.mock("../../../helpers/sourceTictactoeImages", () => ({
  sourceTictactoeImages: Object.assign(() => null, { keys: () => [] }),
}));

const names = { a: "A. Diaz", b: "B. Kay" };
const first = { tia: true, caseId: 1, incidentLap: 4, lap: 4, at: 60, type: "investigation",
  offence: "collision", carId: "a", otherId: "b", corner: 8 };
const verdict = { ...first, type: "penalty", carId: "b", otherId: "a", lap: 6, at: 180,
  penalty: "time10", finding: "braking" };
const open = { ...first, caseId: 2, at: 75 };
const closed = { ...open, type: "no-action", finding: "shared", at: 240 };

test("RF-CMD-02/03 · hold, resume, warning, service and black flag share the driver's case", () => {
  const command = jest.fn();
  const p = { kind: "pit", type: "driveThrough", caseId: 7, remaining: 2 };
  const card = (props, paused = false) => <PenaltyControl car={{ id: "a", penalties: [{ ...p, ...props }] }}
    paused={paused} command={command} />;
  const { rerender } = render(card({}));
  fireEvent.click(screen.getByRole("button", { name: /aplazar|hold/i }));
  expect(command).toHaveBeenCalledWith("setPenaltyHold", "a", 7, true);
  rerender(card({ hold: true }, true));
  expect(screen.getByRole("status")).toHaveTextContent(/paus/i);
  rerender(card({ hold: true, remaining: 1 }));
  expect(screen.getByRole("status")).toHaveTextContent("DSQ");
  fireEvent.click(screen.getByRole("button", { name: /cumplir|serve/i }));
  expect(command).toHaveBeenLastCalledWith("setPenaltyHold", "a", 7, false);
  rerender(card({ serving: true }));
  expect(screen.queryByRole("button")).toBeNull();
  const event = { tia: true, type: "black-flag", carId: "a", penalty: p.type, sanctionId: 7, lap: 15 };
  const banner = eventBanners({ events: [event] })[0];
  rerender(<EventBanner banner={banner} names={names} />);
  expect(screen.getByRole("status")).toHaveTextContent(/DSQ.*#7.*15.*A. Diaz.*drive-through/);
  for (const kind of ["tia-pit", "tia-dsq", "tia-served"]) {
    expect(radioLine(null, { ...event, kind, remaining: 1 }, names)).toContain(names.a);
  }
  const alert = { kind: "tia-pit", at: 15 };
  expect(radioNowOf([alert, { kind: "hot", at: 15 }], m => m.at, 15).message).toBe(alert);
});

test("TIA identifies both drivers, the original corner and the ruling even when the defender is responsible", () => {
  const banners = eventBanners({ events: [first, verdict, closed] });
  expect(banners).toHaveLength(3);
  const { rerender } = render(<EventBanner banner={banners[0]} names={names} />);
  const plate = screen.getByRole("status");
  expect(plate).toHaveTextContent("TIA");
  expect(plate).toHaveTextContent(names.a);
  expect(plate).toHaveTextContent(names.b);
  expect(plate).toHaveTextContent(/#1.*[VL]4.*[CT]8/);
  const replay = jest.fn();
  rerender(<EventBanner banner={banners[1]} names={names} onReplay={replay} />);
  expect(screen.getByRole("status")).toHaveTextContent(/\+10 s/);
  expect(screen.getByRole("status")).toHaveTextContent(/(Sancionado|Penalised) · B. Kay/);
  fireEvent.click(screen.getByRole("button", { name: /replay|repetición/i }));
  expect(replay).toHaveBeenCalledWith(banners[1]);
  rerender(<EventBanner banner={banners[2]} names={names} />);
  expect(screen.getByRole("status")).toHaveTextContent(/sin sanción|no further action/i);
  expect(commentary(verdict, names)).toMatch(/TIA.*B. Kay.*A. Diaz/);
});

test("one closed file cannot clear another and both parties are cleared at the second verdict", () => {
  const events = [first, open, verdict, closed];
  for (const id of ["a", "b"]) {
    expect(incidentOf(id, events, 230)).toBe(true);
    expect(incidentOf(id, events, 330)).toBe(false);
    expect(rowMarkOf({ carId: id, events, tau: 230 })?.kind).toBe("investigation");
    expect(rowMarkOf({ carId: id, events, tau: 330 })?.kind).not.toBe("investigation");
  }
});

test("the results include delayed verdicts and survive serialization without telemetry", () => {
  const summary = { rows: Object.keys(names).map(driverId => ({ driverId, name: names[driverId] })),
    sprint: { decisions: [closed] }, decisions: [{ ...verdict, cause: { closure: -5, overlap: .84 } }] };
  render(<TiaDecisions summary={JSON.parse(JSON.stringify(summary))} />);
  fireEvent.click(screen.getByText(/acta de dirección|race control decisions/i));
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
  expect(screen.getByText(/\+10 s/)).toHaveTextContent(names.b);
  expect(screen.getByText(/18.0 km\/h/)).toHaveTextContent("84%");
});
