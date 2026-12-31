/**
 * Render tests for the manager screens.
 *
 * The engine has its own tests; these check that the whole flow mounts and the
 * clicks a player makes on day one work: a new career with a real team, a race
 * weekend from Friday to the flag, and a team built from scratch joining the
 * grid. `fetch` fails, so the component takes the offline path.
 */

import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import OvercutManager from "./OvercutManager";
import { loadLocal, saveLocal } from "../engine/save";
import { createCareer, closeWeekend, openOffseason, seasonWorld, simulateWeekend } from "../engine/career";
import { packContext } from "../engine/sim/simTestKit";
import { prepareCareerCalendar } from "../engine/customSeason";
import CareerModeHome from "../../careerMode/components/CareerModeHome";

jest.mock("../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => ["./Ferrari.svg", "./McLaren.png"];
  return { sourceTictactoeImages: resolve };
});

beforeEach(() => {
  global.fetch = jest.fn(() => Promise.reject(new Error("offline")));
  window.localStorage.clear();
  window.scrollTo = jest.fn();
  // The wall of a desktop: jsdom's 1024 x 768 gets the phone's HUD (HudZones.js), which has no timing tower.
  Object.assign(window, { innerWidth: 1600, innerHeight: 900 });
});

afterEach(() => {
  jest.resetAllMocks();
});

const renderGame = () =>
  render(
    <MemoryRouter>
      <OvercutManager />
    </MemoryRouter>,
  );

const startWizard = async () => {
  renderGame();
  fireEvent.click(await screen.findByRole("button", { name: /new career/i }));
  // Season (the latest offline one) -> mode.
  fireEvent.click(screen.getByRole("button", { name: /next/i }));
};

const goTo = (label) => fireEvent.click(within(screen.getByRole("navigation", { name: /^sections/i })).getByRole("button", { name: label }));

/** RF-CAR-03: the weeks before the race pass day by day; every stop is answered, as the player would. */
const reachTheRace = () => {
  for (let step = 0; step < 60; step += 1) {
    const moment = screen.queryByRole("dialog");
    if (moment) {
      const skip = within(moment).queryByRole("button", { name: /^(skip|got it|continue)$/i });
      fireEvent.click(skip || within(within(moment).getByRole("group", { name: "Options" })).getAllByRole("button")[0]);
    } else {
      const race = screen.queryAllByRole("button", { name: /^go to the .*(grand prix|gp)/i })[0];
      if (race) {
        fireEvent.click(race);
        // What lapses during the race is named first (RF-INB-06: the press is waiting).
        const late = screen.queryByRole("dialog");
        if (late) fireEvent.click(within(late).getByRole("button", { name: /^go to the/i }));
        return;
      }
      fireEvent.click(screen.getAllByRole("button", { name: /advance calendar|resolve decision/i })[0]);
    }
  }
  throw new Error("The calendar never reached the race");
};

describe("OvercutManager", () => {
  it("is offered from the Career Mode door", () => {
    render(
      <MemoryRouter>
        <CareerModeHome />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: /start manager mode/i })).toHaveAttribute("href", "/careerMode/manager");
  });

  it("RF-3D-02/04, RNF-08, §7.2 opens the offline atlas without starting a career", async () => {
    renderGame();
    fireEvent.click(await screen.findByRole("button", { name: /circuit atlas/i }));
    expect(await screen.findByRole("heading", { name: /spa-francorchamps/i })).toBeInTheDocument();
    expect(await screen.findByRole("slider", { name: /elevation profile/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^back$/i }));
    expect(await screen.findByRole("button", { name: /new career/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /continue career/i })).not.toBeInTheDocument();
  });

  it("RF-CAR-01/03, RNF-08/09 §7.2 starts a custom championship through the four panels", async () => {
    renderGame();
    fireEvent.click(await screen.findByRole("button", { name: /custom mode/i }));
    await screen.findByLabelText("Championship name");
    fireEvent.click(screen.getByText("Next"));
    fireEvent.click(screen.getByText("Clear"));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "atlas-1" } });
    fireEvent.click(screen.getByText("Circuit Paul Ricard"));
    fireEvent.click(screen.getByText("Next"));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Fangio" } });
    fireEvent.click(screen.getByText("Juan Manuel Fangio"));
    fireEvent.click(screen.getByText("Next"));
    fireEvent.change(screen.getByLabelText("Race P1"), { target: { value: "31" } });
    fireEvent.click(screen.getByText("Start championship"));
    expect(screen.getByRole("dialog", { name: "Championship entry" })).toHaveTextContent("Juan Manuel Fangio");
    fireEvent.click(screen.getByText("Sign and start"));
    expect(await screen.findByRole("button", { name: /let's get to work/i })).toBeInTheDocument();
    expect(screen.getByTestId("manager-root")).toHaveTextContent("OverCut Cup");
  });

  it("RF-CAR-02/06 edits the calendar independently of the team and signs a multi-year career", async () => {
    await startWizard();
    expect(screen.getByRole("button", {name:/real calendar/i})).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", {name:/create my own team/i}));
    fireEvent.click(screen.getByRole("button", {name:/customize calendar/i}));
    fireEvent.click(await screen.findByText("Clear"));
    expect(screen.getByRole("button", {name:/confirm.*0 GP/i})).toBeDisabled();
    fireEvent.change(screen.getByRole("searchbox"), {target:{value:"atlas-1"}});
    fireEvent.click(screen.getByText("Circuit Paul Ricard"));
    fireEvent.click(screen.getByRole("button", {name:/confirm.*1 GP/i}));
    fireEvent.click(await screen.findByRole("button", {name:/edit calendar.*1 GP/i}));
    fireEvent.click(screen.getByText("Clear"));
    fireEvent.click(screen.getByText("Cancel"));
    fireEvent.click(screen.getByRole("button", {name:/run a real team/i}));
    fireEvent.click(screen.getByRole("button", {name:/next/i}));
    fireEvent.click(screen.getByRole("button", {name:/^ferrari/i}));
    fireEvent.click(screen.getByRole("button", {name:/next/i}));
    fireEvent.change(screen.getByPlaceholderText(/your name/i), {target:{value:"Mattia"}});
    expect(screen.getByRole("article", {name:"Team principal contract"})).toHaveTextContent("Custom · 1 GP");
    fireEvent.click(screen.getByRole("button", {name:/sign the contract/i}));
    await screen.findByRole("button", {name:/let's get to work/i});
    await waitFor(()=>expect(loadLocal()).not.toBeNull());
    const saved = loadLocal();
    expect(saved.customSeason).toBeUndefined();
    expect(saved.world.races.map(r=>r.layoutId)).toEqual(["atlas-1"]);
  }, 20000);

  it("RF-CAR-03 asks again after winter and only advances on confirmation", async () => {
    const context = await packContext();
    const year = 2016;
    const seed = "winter-calendar";
    const calendar = await prepareCareerCalendar(seasonWorld(context,year,seed),[{id:"monza-7",laps:2}]);
    const career = createCareer(context, {year,seed,teamId:"ferrari",calendar});
    simulateWeekend(career);
    closeWeekend(career);
    openOffseason(career);
    expect(saveLocal(career)).toBe(true);
    renderGame();
    fireEvent.click(await screen.findByRole("button",{name:/continue career/i}));
    const advance = async () => fireEvent.click((await screen.findAllByRole("button",{name:/start 2017/i}))[0]);
    await advance();
    fireEvent.click(await screen.findByText("Customize calendar"));
    fireEvent.click(screen.getByText("Clear"));
    fireEvent.click(screen.getByRole("button",{name:"Close"}));
    expect(loadLocal().year).toBe(2016);
    await advance();
    fireEvent.click(await screen.findByRole("button",{name:/real calendar.*20 GP/i}));
    await waitFor(()=>expect(loadLocal().year).toBe(2017));
    expect(loadLocal().world.races).toHaveLength(20);
  }, 20000);

  it("starts a career with a real team and plays a weekend", async () => {
    await startWizard();
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    fireEvent.click(screen.getByRole("button", { name: /^ferrari/i }));
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    fireEvent.change(screen.getByPlaceholderText(/your name/i), { target: { value: "Mattia" } });
    expect(screen.getByRole("article", { name: "Team principal contract" })).toHaveTextContent("Mattia");
    fireEvent.click(screen.getByRole("button", { name: /sign the contract/i }));

    expect(await screen.findByRole("button", { name: /let's get to work/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /let's get to work/i }));
    expect(screen.getByTestId("manager-root")).toHaveTextContent("Ferrari");

    // Every section mounts under its own title, which takes the focus (GESTION-VIVA §9.1, RNF-09).
    for (const label of ["Messages", "Agenda", "Drivers", "Engineers", "Market", "Car", "Factory & R&D", "Facilities", "Budget", "Sponsorship", "Board", "Championship", "Home"]) {
      goTo((name) => name.split(",")[0].trim() === label);
      await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(label));
      await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveFocus());
      // The text of the sponsorship desk belongs to Office.js.
      if (label !== "Sponsorship") expect(document.body).not.toHaveTextContent(/RF-[A-Z]{3}/);
    }

    // Commission a part.
    goTo("Factory & R&D");
    fireEvent.click(within(await screen.findByRole("region", { name: "Parts" })).getByRole("button", { name: /floor/i }));
    fireEvent.click(screen.getByRole("button", { name: /new design/i }));
    fireEvent.click(screen.getByRole("button", { name: /choose tests and team/i }));
    fireEvent.click(screen.getByRole("button", { name: /commission design/i }));
    expect(screen.getByText(/floor: design commissioned/i)).toBeInTheDocument();

    // The weekend: practice, qualifying, a simulated race, the result.
    goTo(/^home/i);
    reachTheRace();
    // WKD-1 (RF-WKD-02): each session opens at its gate - manage it, simulate it or go up to the race.
    expect(await screen.findByRole("radio", { name: /simulate up to the race/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^confirm$/i }));
    // RF-WKD-03/04: practice opens on the first driver's set-up bench; the wall is one click away.
    fireEvent.click(await screen.findByRole("button", { name: /^go to track$/i }));
    // RF-WKD-03: practice is played - every driver of yours has a run plan and "Go out".
    expect(await screen.findAllByRole("button", { name: /^go out$/i })).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: /skip practice/i }));
    // RF-WKD-07: the session's results (a skipped practice has no timing), then the next gate.
    expect(screen.getAllByText(/practice results/i).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /^continue$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^confirm$/i }));
    // Qualifying live or in one go.
    expect(screen.getByRole("button", { name: /qualifying live/i })).toBeInTheDocument();
    fireEvent.click(screen.getByText(/simulate it in one go/i));
    fireEvent.click(screen.getByRole("button", { name: /simulate qualifying/i }));
    expect(screen.getAllByText(/qualifying results/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/^pole$/i).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /^continue$/i }));
    expect(screen.getAllByText(/starting grid/i).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /simulate the race/i }));
    expect(screen.getByText(/chequered flag/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^continue$/i }));
    expect(screen.queryByText(/chequered flag/i)).not.toBeInTheDocument();
    // RF-INB-01/02, RF-CAR-03. Both daily and automatic progression live in the agenda.
    goTo("Agenda");
    const diary = screen.getByRole("region", { name: "Season diary" });
    expect(diary).toHaveTextContent("Until next update");
    const today = within(diary).getByRole("listitem", { current: "date" });
    fireEvent.click(within(diary).getByRole("button", { name: "One day" }));
    // RF-CAR-03, RF-INB-01/02. Skipping playback must not spend another day.
    const passage = screen.getByRole("dialog", { name: "Advancing the calendar" });
    const advanced = within(diary).getByRole("listitem", { current: "date" });
    fireEvent.click(within(passage).getByRole("button", { name: "Skip" }));
    expect(passage).not.toBeInTheDocument();
    expect(within(diary).getByRole("listitem", { current: "date" })).toBe(advanced);
    expect(within(diary).getByRole("listitem", { current: "date" })).not.toBe(today);
  }, 30000);

  it("runs the race live from the pit wall", async () => {
    await startWizard();
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    fireEvent.click(screen.getByRole("button", { name: /^mclaren/i }));
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    fireEvent.change(screen.getByPlaceholderText(/your name/i), { target: { value: "Zak" } });
    fireEvent.click(screen.getByRole("button", { name: /sign the contract/i }));
    fireEvent.click(await screen.findByRole("button", { name: /let's get to work/i }));
    reachTheRace();
    // WKD-1: simulate everything up to Sunday's strategy from the first gate.
    fireEvent.click(await screen.findByRole("radio", { name: /simulate up to the race/i }));
    fireEvent.click(screen.getByRole("button", { name: /^confirm$/i }));
    fireEvent.click(screen.getByRole("button", { name: /run the race/i }));
    expect(screen.getByRole("list", { name: /timing tower/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /one lap/i }));
    fireEvent.click(screen.getAllByRole("button", { name: /box for hard/i })[0]);
    fireEvent.click(screen.getByRole("button", { name: /to the flag/i }));
    expect(screen.getAllByText(/chequered flag/i).length).toBeGreaterThan(0);
  });

  it("builds a team from scratch and adds it to the grid", async () => {
    await startWizard();
    fireEvent.click(screen.getByRole("button", { name: /create my own team/i }));
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    // RF-CAR-06: the studio (docs/manager/MI-EQUIPO.md); everything but the name has a default.
    fireEvent.click(screen.getByRole("tab", { name: "Identity" }));
    fireEvent.change(screen.getByLabelText("Team name"), { target: { value: "Seam Racing" } });
    fireEvent.click(screen.getByRole("tab", { name: "Project" }));
    fireEvent.click(screen.getByText(/garagiste/i));
    fireEvent.click(screen.getByRole("button", { name: /go to the drivers/i }));
    const rows = screen.getAllByRole("button").filter((element) => element.classList.contains("mn-su-driver"));
    fireEvent.click(rows[0]);
    fireEvent.click(rows[1]);
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    fireEvent.change(screen.getByPlaceholderText(/your name/i), { target: { value: "Owner" } });
    fireEvent.click(screen.getByRole("button", { name: /enter the team/i }));
    expect(await screen.findByRole("dialog", { name: "Seam Racing" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /let's get to work/i }));
    goTo("Championship");
    fireEvent.click(screen.getByRole("tab", { name: /constructors/i }));
    expect(screen.getAllByText("Seam Racing").length).toBeGreaterThan(0);
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem("overcutManagerSave.v1") || "null")).toBeTruthy());
  });

  // RF-CAR-05: the game mode picked in the wizard is the mode of the career it creates.
  it("passes the chosen game mode to the new career", async () => {
    await startWizard();
    expect(screen.getByRole("button", { name: /strict history/i })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: /^free/i }));
    expect(screen.getByRole("button", { name: /^free/i })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    fireEvent.click(screen.getByRole("button", { name: /^ferrari/i }));
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    expect(screen.getByText("Free", { selector: "dd" })).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/your name/i), { target: { value: "Fred" } });
    fireEvent.click(screen.getByRole("button", { name: /sign the contract/i }));
    expect(await screen.findByRole("dialog", { name: "Ferrari" })).toHaveTextContent(/free/i);
    fireEvent.click(screen.getByRole("button", { name: /let's get to work/i }));
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem("overcutManagerSave.v1") || "null")?.career?.mode).toBe("free"));
  });

  it("keeps strict history as the default mode", async () => {
    await startWizard();
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    fireEvent.click(screen.getByRole("button", { name: /^mclaren/i }));
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    fireEvent.change(screen.getByPlaceholderText(/your name/i), { target: { value: "Zak" } });
    fireEvent.click(screen.getByRole("button", { name: /sign the contract/i }));
    fireEvent.click(await screen.findByRole("button", { name: /let's get to work/i }));
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem("overcutManagerSave.v1") || "null")?.career?.mode).toBe("strict"));
  });
});
