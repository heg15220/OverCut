// RF-STF-04/08, RF-DEV-02/04, RNF-05/08/09, SRS §7.2.
import React, { useState } from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../data/reference";
import { createCareer, createContext } from "../engine/career";
import { ManagerContext } from "./context";
import pack from "../data/seasons/2018.json";
import Market from "./Market";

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
  return <ManagerContext.Provider value={{ career, act, version }}><Market /></ManagerContext.Provider>;
}


test("The market uses the same paddock contacts, shows the agent response and holds a seat only on signature", () => {
  const career = createCareer(createContext(fallbackBootstrap,reference,{2018:pack}),{year:2018,teamId:"renault",mode:"strict",seed:"melbourne-renault"});
  render(<Desk career={career}/>);
  const click = name => fireEvent.click(screen.getByRole("button",{name}));
  fireEvent.click(screen.getAllByRole("button",{name:/Check · 1 contact/})[0]);
  expect(career.paddock.contacts).toHaveLength(1);
  fireEvent.click(screen.getByRole("tab",{name:/Out of contract/}));
  fireEvent.click(screen.getByRole("row",{name:/Fernando Alonso/}));
  click("Negotiate");
  click(/Consult agent/);
  expect(career.paddock.contacts).toHaveLength(2);
  fireEvent.change(screen.getAllByRole("slider")[0],{target:{value:"4300000"}});
  click("Make offer");
  expect(career.paddock.history[0].intent).toBe("counter");
  expect(screen.getByText("Review counter-offer")).toBeVisible();
  click("Make offer");
  expect(career.paddock.history[0].intent).toBe("accepted");
  fireEvent.click(screen.getByText("Close"));
  expect(career.market.signed["fernando-alonso"]).toBeUndefined();
  fireEvent.click(within(screen.getByRole("region",{name:"Market activity"})).getByRole("button",{name:"Review terms"}));
  click("Review contract");
  click("Sign contract");
  expect(career.market.signed["fernando-alonso"]).toMatchObject({seat:"race",role:"first"});
  expect(career.paddock.history[0].intent).toBe("signed");
});
