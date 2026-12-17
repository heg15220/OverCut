// RF-STF-04/08, RF-DEV-02/04, RNF-05/08/09, SRS §7.2.
import React, { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../data/reference";
import { createCareer, createContext } from "../engine/career";
import { ManagerContext } from "./context";
import { setRole } from "../engine/market";
import Paddock from "./Paddock";

jest.mock("../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => [];
  return { sourceTictactoeImages: resolve };
});

function Desk({ career }) {
  const [version, bump] = useState(0);
  const act = fn => {
    const result = fn(career);
    bump(n => n + 1);
    return result;
  };
  return <ManagerContext.Provider value={{ career, act, version }}><Paddock /></ManagerContext.Provider>;
}

it("RF-STF-04 lets a driver discuss status and gives the principal a way to deliver", () => {
  const career = createCareer(createContext(fallbackBootstrap, reference), { seed: "role", teamId: "ferrari", year: 2024 });
  const id = career.world.teams[career.teamId].drivers[1];
  setRole(career, id, "second");
  render(<Desk career={career} />);
  fireEvent.change(screen.getByLabelText("Driver"), { target: { value: id } });
  fireEvent.click(screen.getByRole("button", { name: "Talk to driver" }));
  expect(career.paddock.history[0].intent).toBe("concern");
  fireEvent.click(screen.getByRole("button", { name: /Promise equal status/ }));
  expect(career.promises).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Grant equal status now" }));
  expect(career.world.drivers[id].contract.role).toBe("equal");
  expect(screen.queryByRole("button", { name: /Promise equal status/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Talk to agent" }));
  expect(career.paddock.history[0].role).not.toBe("second");
  fireEvent.click(screen.getByRole("button", { name: "What about a different role?" }));
  expect(career.paddock.history[0].role).not.toBe("second");
});

it("RF-STF-04/08 walks an agent through terms, asks the factory and commissions a report", () => {
  const career = createCareer(createContext(fallbackBootstrap, reference), { seed: "pit", teamId: "ferrari", year: 2024 });
  render(<Desk career={career} />);
  const click = name => fireEvent.click(screen.getByRole("button", { name }));
  const d = Object.values(career.world.drivers).find(x => x.status === "junior" && x.age >= 17);
  fireEvent.change(screen.getByLabelText("Driver"), { target: { value: d.id } });
  click("Talk to agent");
  expect(screen.getByText("Agent")).toBeInTheDocument();
  click("What about a different role?");
  expect(career.paddock.history[0].topic).toBe("role");
  expect(career.market.talks[d.id]).toBeUndefined();
  click("Negotiate");
  click("Make offer");
  expect(career.market.talks[d.id].agreed).toBeTruthy();
  expect(career.paddock.history[0].status).toBe("accepted");
  fireEvent.click(screen.getByText("Close"));
  click("Engineering");
  click("Ask the aero department");
  expect(career.paddock.history[0].topic).toBe("resources");
  click("How is development going?");
  expect(career.paddock.history[0].topic).toBe("factory");
  click("Scouting & academy");
  click(/Commission report/);
  expect(career.paddock.academy.scouts[0].assignment).toBeTruthy();
  expect(screen.getByText(/0\/3 GP/)).toBeInTheDocument();
});
