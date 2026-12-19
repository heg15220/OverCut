import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../data/reference";
import { createCareer, createContext, runSetupLap, sessionOptions, setSetup } from "../engine/career";
import { ManagerContext } from "./context";
import SetupBench from "./SetupBench";

jest.mock("../../../helpers/sourceTictactoeImages", () => ({
  sourceTictactoeImages: Object.assign(() => null, { keys: () => [] }),
}));

test("the garage retains the best measured configuration and locks controls on track", () => {
  const career = createCareer(createContext(fallbackBootstrap, reference), { year: 2024, teamId: "ferrari", seed: "bench" });
  const options = sessionOptions(career, "practice");
  const { id, driverName: name } = options.entrants.find(e => e.isUser);
  const ideal = options.setupTargets[id];
  const view = phase => <ManagerContext.Provider value={{career, act: fn => fn(career)}}>
    <SetupBench driver={{ id, name }} phase={phase}/>
  </ManagerContext.Provider>;
  const { rerender } = render(view("garage"));
  expect(screen.getAllByRole("slider")).toHaveLength(5);
  expect(screen.getByText(/Sin probar|Untested/)).toBeInTheDocument();
  setSetup(career, id, ideal);
  runSetupLap(career, id);
  setSetup(career, id, { ...ideal, rearWing: 0 });
  rerender(view("flying"));
  for (const slider of screen.getAllByRole("slider")) expect(slider).toBeDisabled();
  expect(screen.getByRole("button")).toBeDisabled();
  rerender(view("garage"));
  fireEvent.click(screen.getByRole("button", { name: /Recuperar|Restore/ }));
  expect(career.weekend.setups[id]).toEqual(ideal);
});
