// RF-CAR-03, RF-STF-04, RF-FIN-01/03, RF-INB-02, RNF-08, SRS `7.2.
import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../data/reference";
import { createCareer, createContext } from "../engine/career";
import { ManagerContext } from "./context";
import { JobContract } from "./Contract";
import Negotiation from "./Negotiation";
import { EventChoices } from "./Inbox";

jest.mock("../../../helpers/sourceTictactoeImages", () => ({
  sourceTictactoeImages: Object.assign(() => null, { keys: () => [] }),
}));

const careerOf = () => createCareer(createContext(fallbackBootstrap, reference), {
  year: 2024, teamId: "ferrari", managerName: "Alex", seed: "contract",
});
const click = name => fireEvent.click(screen.getByRole("button", { name }));

it("RF-STF-04 reopens an agreed renewal with exact terms and only signs once", () => {
  const career = careerOf();
  const id = career.world.teams.ferrari.drivers[0];
  const driver = career.world.drivers[id];
  const saved = { ...driver.contract };
  career.market.talks[id] = { rounds: 1, agreed: { salary: 12345900, years: 3, role: "equal" } };
  const act = jest.fn(fn => fn(career));
  const close = jest.fn();
  render(<ManagerContext.Provider value={{career, act}}><Negotiation driverId={id} onClose={close} /></ManagerContext.Provider>);
  click("Review contract");
  const dialog = screen.getByRole("dialog", { name: "Driver renewal" });
  expect(dialog).toHaveTextContent(driver.name);
  expect(dialog).toHaveTextContent("12,345,900 USD");
  expect(dialog).toHaveTextContent("2025 – 2027");
  fireEvent.keyDown(within(dialog).getByText("Back"), {key:"Escape"});
  expect(close).not.toHaveBeenCalled();
  expect(driver.contract).toEqual(saved);
  click("Review contract");
  click("Sign contract");
  expect(act).toHaveBeenCalledTimes(1);
  expect(driver.contract).toMatchObject({salary: 12345900, until: 2027, role: "equal"});
  expect(close).toHaveBeenCalledTimes(1);
});

it("RF-CAR-03 reviews the destination before changing teams", () => {
  const career = careerOf();
  const takeJob = jest.fn();
  render(<JobContract career={career} team={career.world.teams.mclaren} takeJob={takeJob} />);
  click("Offer for 2025");
  expect(screen.getByRole("dialog")).toHaveTextContent("McLaren");
  expect(takeJob).not.toHaveBeenCalled();
  click("Sign contract");
  expect(takeJob).toHaveBeenCalledWith("mclaren");
});

it("RF-INB-02 shows the conditional sponsor bid without resolving the decision", () => {
  const career = careerOf();
  const act = jest.fn();
  const item = {id:"offer", event:{template:"sponsor-offer", params:{amount:100000}, options:["accept","negotiate","decline"]}};
  render(<ManagerContext.Provider value={{career, act}}><EventChoices item={item}/></ManagerContext.Provider>);
  click(/Ask for 30% more/);
  expect(screen.getByRole("dialog")).toHaveTextContent("130,000 USD");
  click("Back");
  expect(act).not.toHaveBeenCalled();
  click(/Accept/);
  expect(screen.getByRole("dialog")).toHaveTextContent("100,000 USD");
  click("Sign contract");
  expect(act).toHaveBeenCalledTimes(1);
});
