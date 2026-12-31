/**
 * The car and the factory on parts (RF-DEV-01..08, RF-SIM-14): loadout per car, designs and their stats, units built and
 * fitted; a design commissioned step by step, its reports, expertise, engine supply and aero resources from 2021.
 */

import React from "react";
import { act as reactAct, fireEvent, render, screen, within } from "@testing-library/react";
import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../data/reference";
import { closeWeekend, createCareer, createContext, simulateWeekend } from "../engine/career";
import Car from "./Car";
import Factory from "./factory/Factory";
import { ManagerContext } from "./context";

jest.mock("../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => ["./Ferrari.svg", "./McLaren.png"];
  return { sourceTictactoeImages: resolve };
});

const context = createContext(fallbackBootstrap, reference);

const Harness = ({ career, screen: Screen = Car }) => {
  const [, setVersion] = React.useState(0);
  const act = (fn) => {
    const result = fn(career);
    setVersion((value) => value + 1);
    return result;
  };
  return (
    <ManagerContext.Provider value={{ career, act, go: () => {} }}>
      <Screen />
    </ManagerContext.Provider>
  );
};

describe("Car screen", () => {
  it("shows the loadout, the designs and the units", () => {
    const career = createCareer(context, { year: 2016, teamId: "williams", seed: "ui-car" });
    render(<Harness career={career} />);
    expect(screen.getByText(/car loadout/i)).toBeInTheDocument();
    expect(screen.getByText(/designs and manufacturing/i)).toBeInTheDocument();
    expect(screen.getAllByText(/MGU-H/).length).toBeGreaterThan(0);
    // RF-3D-06: the current catalogue includes the Williams FW38.
    expect(screen.getByRole("heading", { name: "FW38" })).toBeInTheDocument();
    expect(screen.queryByText(/procedural model of the 2016 era/i)).toBeNull();
  });

  it("RF-DEV-02/04, RF-HQ-02: the factory commissions a design step by step, reports on it and can change it", () => {
    const career = createCareer(context, { year: 2016, teamId: "williams", seed: "ui-factory" });
    career.finances.balance = 90e6;
    const { rerender } = render(<Harness career={career} screen={Factory} />);
    expect(screen.getByText(/design office expertise/i)).toBeInTheDocument();
    expect(screen.getByText(/customer: cannot develop the engine/i)).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("region", { name: "Parts" })).getByRole("button", { name: /front wing/i }));
    fireEvent.click(screen.getByRole("button", { name: /new design/i }));
    fireEvent.click(screen.getByRole("radio", { name: /low-speed/i }));
    fireEvent.click(screen.getByRole("button", { name: /choose tests and team/i }));
    fireEvent.click(screen.getByRole("radio", { name: /mostly tunnel/i }));
    fireEvent.click(screen.getByRole("radio", { name: /^small/i }));
    fireEvent.click(screen.getByRole("button", { name: /commission design/i }));
    expect(career.rd.designs).toHaveLength(1);
    expect(career.rd.designs[0]).toMatchObject({ part: "frontWing", pace: "normal", focus: "lowSpeedDownforce", mix: "tunnel", squad: "small" });
    const under = () => screen.getByRole("region", { name: /under way/i });
    expect(within(under()).getByText(/first report arrives/i)).toBeInTheDocument();
    expect(within(under()).getByRole("button", { name: /test again/i })).toBeDisabled();
    reactAct(() => {
      simulateWeekend(career);
      closeWeekend(career);
    });
    rerender(<Harness career={career} screen={Factory} />);
    expect(within(under()).getByRole("img", { name: /of the promised gain/i })).toBeInTheDocument();
    fireEvent.click(within(under()).getByRole("button", { name: /test again/i }));
    expect(career.rd.designs[0].reworked).toBe(true);
    fireEvent.click(within(under()).getByRole("button", { name: /^cancel/i }));
    fireEvent.click(within(under()).getByRole("button", { name: /^cancel/i }));
    expect(career.rd.designs).toHaveLength(0);
  });

  it("RF-DEV-04: the factory shows the aero allocation from 2021", () => {
    render(<Harness career={createCareer(context, { year: 2024, teamId: "williams", seed: "ui-aero" })} screen={Factory} />);
    expect(screen.getByText(/allocation by position/i)).toBeInTheDocument();
  });

  it("RF-CAR-06, RF-3D-02 gives a custom entry the own car of its era, not the procedural fallback", () => {
    const career = createCareer(context, { year: 2016, teamId: "williams", seed: "ui-custom" });
    career.world.teams[career.teamId].custom = true;
    render(<Harness career={career} />);
    expect(screen.queryByText(/procedural model of the 2016 era/i)).toBeNull();
  });

  it("builds two units of a design and fits them", () => {
    const career = createCareer(context, { year: 2024, teamId: "williams", seed: "ui-car-2" });
    const { unmount } = render(<Harness career={career} />);
    // The part picked in the loadout drives the detail panel: stats, designs, units and a new design.
    fireEvent.click(screen.getByRole("radio", { name: /front wing/i }));
    const row = screen.getByTestId("design-frontWing");
    fireEvent.click(within(row).getByRole("button", { name: /build 2 and fit/i }));
    expect(career.rd.built).toHaveLength(2);
    unmount();
    reactAct(() => {
      simulateWeekend(career);
      closeWeekend(career);
    });
    const parts = career.world.teams.williams.parts;
    expect(parts.items.filter((item) => item.part === "frontWing")).toHaveLength(2 + 2 + 2);
  });
});
