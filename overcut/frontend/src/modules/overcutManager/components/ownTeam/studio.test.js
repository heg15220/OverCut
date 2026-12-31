/** Mi equipo, the screens (RF-CAR-06, RF-FIN-05, RNF-05/06/08/09): the design helpers, the studio and the team page. */
import React, { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { fallbackBootstrap } from "../../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../../data/reference";
import { createCareer, createContext, seasonWorld } from "../../engine/career";
import { enginesFor } from "../../engine/identity";
import { catalog, normalizeBrand } from "../../engine/ownTeam/brand";
import { AMBITIONS, BUDGET_ITEMS, FOUNDERS, PHILOSOPHIES, REBRAND_GROUPS, MILESTONES, ownTeamPreview } from "../../engine/ownTeam";
import { ManagerContext } from "../context";
import { sectionsFor } from "../Hub";
import Setup from "../Setup";
import Studio from "./Studio";
import MyTeam from "./MyTeam";
import Moments from "../Moments";
import { LOOKS, PALETTES, SWATCHES, applyLook, baseName, cleanShort, decodeDesign, encodeDesign, homeTown, loadDraft, newDesign, saveDraft, shortOf, shuffleDesign, warningsOf, withBrand, zonesFor } from "./design";
import { colorName } from "./colorNames";
import * as texts from "./texts";

// jsdom has neither; every supported browser does (RNF-10).
const { TextDecoder, TextEncoder } = require("util");
Object.assign(global, { TextDecoder, TextEncoder });
window.scrollTo = () => {};

jest.mock("../../../../helpers/sourceTictactoeImages", () => ({ sourceTictactoeImages: Object.assign(() => null, { keys: () => [] }) }));

const context = createContext(fallbackBootstrap, reference);
const world = seasonWorld(context, 2024, "studio");
const engines = enginesFor(2024);

beforeEach(() => window.localStorage.clear());

describe("the design", () => {
  test("every look is complete, legible, original in name and known to the catalogue", () => {
    expect(LOOKS.length).toBeGreaterThanOrEqual(8);
    const real = Object.values(world.teams).map((team) => team.name);
    LOOKS.forEach((look) => {
      const custom = applyLook(newDesign(), look.id);
      const { motto, city, fullName, founded, ...stored } = custom.brand;
      expect(look.brand.livery.pattern).toBe(stored.livery.pattern);
      expect(look.brand.logo.symbol).toBe(stored.logo.symbol);
      expect(look.brand.parts).toEqual(stored.parts);
      expect(stored.sponsors).toHaveLength(look.brand.sponsors.length);
      expect(warningsOf(custom.brand)).toEqual([]);
      expect(custom.name).toBe(look.name);
      expect(real).not.toContain(look.name);
      expect(custom.name.length).toBeLessThanOrEqual(catalog.limits.name);
      expect([custom.color, custom.color2]).toEqual([custom.brand.colors.primary, custom.brand.colors.secondary]);
    });
  });

  test("a look keeps the name the player wrote, and never touches the old brand", () => {
    const mine = { ...newDesign(), name: "Mi Escudería", country: "es" };
    const before = JSON.stringify(mine.brand);
    const next = applyLook(mine, "nocturna");
    expect([next.name, next.country]).toEqual(["Mi Escudería", "es"]);
    expect(next.brand).not.toBe(mine.brand);
    expect(JSON.stringify(mine.brand)).toBe(before);
  });

  test("a shuffle is always valid and readable", () => {
    let seed = 7;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let k = 0; k < 120; k += 1) {
      const { brand } = shuffleDesign(newDesign(), random);
      expect(normalizeBrand(brand)).toEqual(brand);
      expect(PALETTES).toContainEqual(Object.values(brand.colors));
      expect(warningsOf(brand).filter((entry) => entry.id !== "number" || entry.fix)).toEqual(warningsOf(brand));
    }
  });

  test("a code brings the design back; anything else is refused", () => {
    const mine = withBrand({ ...applyLook(newDesign(), "alize"), name: "Ñandú GP", short: "ÑAN" }, { logo: { image: "data:image/png;base64,AAAA" } });
    const code = encodeDesign(mine);
    expect(code.length).toBeLessThan(2500);
    const back = decodeDesign(newDesign(), ` ${code}\n`);
    expect(back.name).toBe("Ñandú GP");
    expect(back.brand).toEqual({ ...mine.brand, logo: { ...mine.brand.logo, image: null } });
    ["", "hola", "OCT1.", "OCT1.%%%", `OCT1.${btoa("[1]")}`, `OCT1.${btoa('{"b":3}')}`, `OCT1.${"A".repeat(9000)}`].forEach((bad) => expect(decodeDesign(newDesign(), bad)).toBeNull());
    const hostile = decodeDesign(newDesign(), `OCT1.${btoa(JSON.stringify({ n: "<img src=x>", s: "a<b", c: "../", b: { colors: { primary: "url(x)" }, logo: { image: "data:text/html,1" }, __proto__x: 1 } })).replace(/=+$/, "")}`);
    expect(hostile.name).not.toMatch(/[<>]/);
    expect(hostile.country).toMatch(/^[a-z]{2}$/);
    expect(hostile.brand).toEqual(normalizeBrand({}));
  });

  test("the draft survives a visit and a broken one is ignored", () => {
    saveDraft({ ...applyLook(newDesign(), "garua"), driverIds: ["x"], founder: "heir" });
    expect(loadDraft()).toMatchObject({ name: "Garúa Racing", driverIds: [], founder: "heir" });
    window.localStorage.setItem("overcut-own-team-draft-v1", "{nope");
    expect(loadDraft()).toBeNull();
  });

  test("the letters keep the base of Ñ and accents, and three are always used", () => {
    expect(cleanShort("ñán")).toBe("NAN");
    expect(cleanShort("é<w9x")).toBe("EW9");
    expect(shortOf({ name: "Boreal Racing", short: "B" })).toBe("BOR");
    expect(shortOf({ name: "Boreal Racing", short: "XYZ" })).toBe("XYZ");
    expect(decodeDesign(newDesign(), encodeDesign({ ...newDesign(), short: "ÑAN" })).short).toBe("NAN");
  });

  test("RNF-08/09: every colour offered has a name of its own in both languages", () => {
    ["es", "en"].forEach((language) => {
      const names = SWATCHES.map((color) => colorName(color, language));
      expect(new Set(names).size).toBe(SWATCHES.length);
      names.forEach((name) => expect(name).not.toMatch(/#/));
      const palettes = PALETTES.map((palette) => palette.map((color) => colorName(color, language)));
      palettes.forEach((palette) => expect(new Set(palette).size).toBe(3));
      expect(new Set(palettes.map((palette) => palette.join())).size).toBe(PALETTES.length);
    });
    expect(colorName("#fe0000", "es")).toBe("rojo");
  });

  test("a look never puts the team in a town that is not its base", () => {
    LOOKS.forEach((look) => {
      const design = applyLook(newDesign(), look.id);
      expect(design.brand.city).toBe(baseName(design.hq));
      expect(homeTown(design.hq, design.brand.city)).toBe("");
    });
    const mine = withBrand(newDesign(), { city: "Jaca" });
    expect(applyLook(mine, "lince").brand.city).toBe("Jaca");
  });

  test("the halo is only offered from 2018 (SRS §6.2)", () => {
    expect(zonesFor(2017)).not.toContain("halo");
    expect(zonesFor(2018)).toContain("halo");
  });

  test("every id of the catalogue and of the engine has its text (RNF-08)", () => {
    const has = (ids, table) => ids.forEach((id) => expect([id, typeof table[id] === "function" || typeof table[id]?.name === "function" || typeof table[id]?.label === "function"]).toEqual([id, true]));
    has(catalog.zones, texts.ZONE); has(catalog.patterns, texts.PATTERN); has(catalog.finishes, texts.FINISH); has(catalog.numberStyles, texts.NUMBER); has(catalog.sponsorSlots, texts.SLOT);
    has(catalog.suitStyles, texts.SUIT); has(catalog.helmetStyles, texts.HELMET); has(Object.keys(catalog.parts), texts.PART); has(catalog.roles, texts.ROLE);
    has(FOUNDERS, texts.FOUNDER); has(PHILOSOPHIES, texts.PHILOSOPHY); has(BUDGET_ITEMS, texts.BUDGET); has(AMBITIONS, texts.AMBITION); has(REBRAND_GROUPS, texts.REBRAND); has(MILESTONES, texts.MILESTONE);
    Object.entries(catalog.parts).forEach(([part, list]) => list.forEach((id) => expect(texts.partName(part, id)).toBeTruthy()));
  });
});

function Bench({ start = newDesign(), year = 2024, spy }) {
  const [custom, setCustom] = useState(start);
  spy(custom);
  return <Studio value={custom} onChange={setCustom} year={year} world={world} engines={engines} engineId={engines[0].id} />;
}
const bench = (props = {}) => {
  const seen = { now: null };
  render(<Bench {...props} spy={(custom) => { seen.now = custom; }} />);
  return seen;
};
const tab = (name) => fireEvent.click(screen.getByRole("tab", { name }));
const button = (name) => screen.getByRole("button", { name });

describe("the studio", () => {
  test("names, nationality by search and the founding year limit", () => {
    const seen = bench();
    tab(/^(Identidad|Identity)$/);
    fireEvent.change(screen.getByLabelText(/^(Nombre del equipo|Team name)$/), { target: { value: "Tarraco GP" } });
    expect(seen.now.name).toBe("Tarraco GP");
    const nation = screen.getByRole("combobox");
    fireEvent.focus(nation);
    fireEvent.change(nation, { target: { value: "ESPAN" } });
    if (!screen.queryAllByRole("option").length) fireEvent.change(nation, { target: { value: "spa" } });
    fireEvent.keyDown(nation, { key: "Enter" });
    expect(seen.now.country).toBe("es");
    const founded = screen.getByLabelText(/^(Fundado en|Founded in)/);
    fireEvent.change(founded, { target: { value: "2031" } });
    expect(seen.now.brand.founded).toBeNull();
    expect(founded).toBeInvalid();
    fireEvent.change(founded, { target: { value: "1998" } });
    expect(seen.now.brand.founded).toBe(1998);
  });

  test("the city follows the base until it is written, and a short code gets a hint", () => {
    const seen = bench();
    tab(/^(Identidad|Identity)$/);
    const city = screen.getByLabelText(/^(Ciudad de origen|Home town)$/);
    fireEvent.click(screen.getByRole("radio", { name: /^Barcelona/ }));
    expect(seen.now).toMatchObject({ hq: "barcelona", brand: { city: "Barcelona" } });
    expect(screen.getByText(/(Sede en|Based in) Barcelona/)).toBeInTheDocument();
    fireEvent.change(city, { target: { value: "Jaca" } });
    fireEvent.click(screen.getByRole("radio", { name: /^Hinwil/ }));
    expect(seen.now).toMatchObject({ hq: "hinwil", brand: { city: "Jaca" } });
    const letters = screen.getByLabelText(/^(Siglas|Letters)$/);
    fireEvent.change(letters, { target: { value: "ñ" } });
    expect(letters).toHaveValue("N");
    expect(screen.getByRole("status")).toHaveTextContent("BOR");
    fireEvent.change(letters, { target: { value: "ÑAN" } });
    expect(seen.now.short).toBe("NAN");
    expect(screen.queryByRole("status")).toBeNull();
  });

  test("the logo has one undo with the rest: two random logos are two steps back", () => {
    const seen = bench();
    const start = seen.now.brand.logo;
    tab(/^(Logotipo|Logo)$/);
    fireEvent.click(button(/^(Al azar|Random)$/));
    const first = seen.now.brand.logo;
    fireEvent.click(button(/^(Al azar|Random)$/));
    const undo = screen.getAllByRole("button", { name: /^(Deshacer|Undo)$/ });
    expect(undo).toHaveLength(1);
    fireEvent.click(undo[0]);
    expect(seen.now.brand.logo).toEqual(first);
    // Also with the keyboard, from one of the logo's own radios.
    tab(/^(Escudo|Badge)$/);
    const radio = screen.getAllByRole("radio")[0];
    fireEvent.keyDown(radio, { key: "z", ctrlKey: true });
    expect(seen.now.brand.logo).toEqual(start);
  });

  test("RNF-09: the code dialog keeps Tab inside and gives the focus back", () => {
    bench();
    const opener = button(/^(Código|Code)$/);
    opener.focus();
    fireEvent.click(opener);
    const dialog = screen.getByRole("dialog");
    const inside = within(dialog).getAllByRole("button").filter((entry) => !entry.disabled);
    expect(dialog).toHaveFocus();
    fireEvent.keyDown(document.activeElement, { key: "Tab", shiftKey: true });
    const last = document.activeElement;
    expect(dialog).toContainElement(last);
    fireEvent.keyDown(last, { key: "Tab" });
    expect(inside[0]).toHaveFocus();
    // Rendering again (a new onClose) must not take the focus from the field being written.
    const field = within(dialog).getAllByRole("textbox")[1];
    field.focus();
    fireEvent.change(field, { target: { value: "x" } });
    expect(field).toHaveFocus();
    fireEvent.keyDown(field, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
  });

  test("a zone takes its colour, undo and redo walk back and forth, and color stays in step", () => {
    const seen = bench();
    tab(/^(Pintura|Livery)$/);
    fireEvent.click(screen.getByRole("radio", { name: /^(Combinación|Palette) 2:/ }));
    expect(seen.now.color).toBe(PALETTES[1][0]);
    expect(seen.now.color2).toBe(PALETTES[1][1]);
    fireEvent.click(button(/^(Color por zonas|Colour by zone)/));
    fireEvent.click(within(screen.getByRole("radiogroup", { name: /^(Zonas del coche|Zones of the car)$/ })).getByRole("radio", { name: /^(Suelo|Floor)$/ }));
    fireEvent.click(screen.getByRole("radio", { name: /^(Acento|Accent)$/ }));
    expect(seen.now.brand.livery.zones.floor).toBe("accent");
    fireEvent.click(button(/^(Deshacer|Undo)$/));
    expect(seen.now.brand.livery.zones.floor).toBe("carbon");
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    expect(seen.now.color).not.toBe(PALETTES[1][0]);
    fireEvent.click(button(/^(Rehacer|Redo)$/));
    fireEvent.click(button(/^(Rehacer|Redo)$/));
    expect(seen.now.brand.livery.zones.floor).toBe("accent");
    expect(button(/^(Rehacer|Redo)$/)).toBeDisabled();
  });

  test("the budget never goes over and ambitions stop at three", () => {
    const seen = bench();
    tab(/^(Proyecto|Project)$/);
    fireEvent.click(button(/^(Presupuesto|Budget)/));
    expect(button(/(Añadir un punto|Add a point): (Fábrica|Factory)/)).toBeDisabled();
    fireEvent.click(button(/(Quitar un punto|Take a point off): (Reserva|Reserve)/));
    fireEvent.click(button(/(Añadir un punto|Add a point): (Fábrica|Factory)/));
    expect(seen.now.budget).toMatchObject({ cash: 1, factory: 3 });
    fireEvent.click(button(/^(Ambiciones|Ambitions)/));
    [/^(Acabar carreras|Finish races)/, /^(Sumar puntos|Score points)/, /^(Subir al podio|Reach the podium)/].forEach((name) => fireEvent.click(button(name)));
    expect(seen.now.ambitions).toEqual(["finish", "points", "podium"]);
    expect(button(/^(Ganar una carrera|Win a race)/)).toBeDisabled();
  });

  test("the summary shows the engine's figures and leads to what is missing", () => {
    const seen = bench({ start: { ...newDesign(), name: "" } });
    tab(/^(Resumen|Summary)$/);
    const preview = ownTeamPreview({ world, year: 2024, custom: { ...seen.now, engineId: engines[0].id } });
    expect(screen.getByText(`P${preview.position}`)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: /^(Ir|Go)$/ })[0]);
    expect(screen.getByRole("tab", { name: /^(Identidad|Identity)$/ })).toHaveAttribute("aria-selected", "true");
  });

  test("a car of 1976 has no halo to paint", () => {
    bench({ year: 1976 });
    tab(/^(Pintura|Livery)$/);
    fireEvent.click(button(/^(Color por zonas|Colour by zone)/));
    expect(screen.queryByRole("radio", { name: "Halo" })).toBeNull();
  });
});

test("RF-CAR-06 the wizard goes from the studio to the drivers and the entry with the same brand", async () => {
  const onStart = jest.fn();
  render(<MemoryRouter><Setup backTo="/" engine={createContext(fallbackBootstrap, reference)} onStart={onStart} /></MemoryRouter>);
  fireEvent.click(button(/Nueva partida|New career/i));
  const next = () => button(/^(Siguiente|Next)$/);
  fireEvent.click(screen.getByRole("radio", { name: "2024" }));
  await waitFor(() => expect(next()).toBeEnabled(), { timeout: 15000 });
  fireEvent.click(next());
  fireEvent.click(button(/Crear mi propio equipo|Create my own team/));
  fireEvent.click(next());
  fireEvent.click(button(/^Lince Motorsport/));
  // The footer walks the sections; the drivers are one press away at any time.
  fireEvent.click(button(/^(Identidad|Identity)$/));
  expect(screen.getByLabelText(/^(Nombre del equipo|Team name)$/)).toHaveValue("Lince Motorsport");
  fireEvent.click(button(/^(Ir a los pilotos|Go to the drivers)$/));
  fireEvent.click(screen.getByRole("tab", { name: /^(Parrilla de 2024|2024 grid)$/ }));
  expect(button(/Max Verstappen/)).toBeDisabled();
  expect(button(/Logan Sargeant/)).toBeEnabled();
  fireEvent.click(screen.getByRole("tab", { name: /^(Libres y promesas|Free agents and prospects)$/ }));
  const drivers = screen.getAllByRole("button", { pressed: false }).filter((driver) => !driver.disabled);
  fireEvent.click(drivers[0]);
  fireEvent.click(drivers[1]);
  fireEvent.click(next());
  fireEvent.change(screen.getByPlaceholderText(/^(Tu nombre|Your name)$/), { target: { value: "Ada" } });
  fireEvent.click(button(/^(Inscribir el equipo|Enter the team)$/));
  const { custom } = onStart.mock.calls[0][0];
  expect(custom).toMatchObject({ name: "Lince Motorsport", short: "LIN", color: "#e4571f" });
  expect(custom.brand.livery.pattern).toBe("chevron");
  expect(custom.driverIds).toHaveLength(2);
}, 60000);

describe("the team page", () => {
  const found = (extra = {}) => createCareer(context, { year: 2024, seed: "myteam", custom: { ...applyLook(newDesign(), "boreal"), ambitions: ["finish", "points"], ...extra } });
  const mount = (career) => {
    const Host = () => {
      const [version, setVersion] = useState(0);
      return <ManagerContext.Provider value={{ career, version, act: (fn) => { const out = fn(career); setVersion((n) => n + 1); return out; } }}><MyTeam /></ManagerContext.Provider>;
    };
    return render(<Host />);
  };

  test("it is only in the menu of the owner of the team", () => {
    const own = found();
    expect(sectionsFor(own).map((entry) => entry.id)).toContain("myteam");
    expect(sectionsFor(createCareer(context, { year: 2024, teamId: "williams", seed: "real" })).map((entry) => entry.id)).not.toContain("myteam");
    expect(sectionsFor({ ...own, teamId: "williams" }).map((entry) => entry.id)).not.toContain("myteam");
  });

  test("ambitions, fans and history, and a third ambition before the season", () => {
    const career = found();
    mount(career);
    expect(screen.getAllByRole("progressbar")).toHaveLength(2);
    fireEvent.click(button(/^(Elegir|Choose)$/));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^(Subir al podio|Reach the podium)/ }));
    expect(career.ownTeam.ambitions).toHaveLength(3);
    expect(screen.getAllByRole("progressbar")).toHaveLength(3);
  });

  test("a redesign shows its price, charges it once confirmed and replaces the brand", () => {
    const career = found();
    career.globalRound = 24; // not the free correction before the first race
    career.phase = "offseason";
    const team = career.world.teams[career.teamId];
    const old = team.brand;
    const cash = career.finances.balance;
    mount(career);
    fireEvent.click(button(/^(Diseñar el coche y la imagen|Design the car and the look)$/));
    expect(button(/^(Revisar y aplicar|Review and apply)$/)).toBeDisabled();
    tab(/^(Identidad|Identity)$/);
    fireEvent.change(screen.getByLabelText(/^(Nombre del equipo|Team name)$/), { target: { value: "Austral Racing" } });
    tab(/^(Estilo|Style)$/);
    fireEvent.click(button(/^Nocturna GP/));
    fireEvent.click(button(/^(Revisar y aplicar|Review and apply)$/));
    expect(career.finances.balance).toBe(cash);
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /^(Pagar|Pay)/ }));
    expect(career.finances.balance).toBeLessThan(cash);
    expect(team.name).toBe("Austral Racing");
    expect(team.brand).not.toBe(old);
    expect(team.color).toBe("#191a2b");
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  test("RF-CAR-06: a new season opens with the choice of a new car or the same one, and goes straight to the studio", () => {
    const career = found();
    career.globalRound = 24;
    career.finances.balance = -1e7;
    const go = jest.fn();
    const setMoments = jest.fn();
    render(<ManagerContext.Provider value={{ career, moments: [{ type: "new-season" }], setMoments, go }}><Moments /></ManagerContext.Provider>);
    expect(button(/^(Mantener el diseño|Keep the design)$/)).toBeEnabled();
    fireEvent.click(button(/^(Diseñar el coche de 2024|Design the 2024 car)$/));
    expect(setMoments).toHaveBeenCalled();
    expect(go).toHaveBeenCalledWith("myteam", { design: true });
  });

  test("during the season only the paint can change", () => {
    const career = found();
    career.globalRound = 3;
    career.phase = "racing";
    career.season.results = [{ rows: [] }];
    mount(career);
    fireEvent.click(button(/^(Cambiar la imagen|Change the look)$/));
    fireEvent.click(button(/^Nocturna GP/));
    expect(button(/^(Revisar y aplicar|Review and apply)$/)).toBeDisabled();
    expect(career.world.teams[career.teamId].color).toBe("#0fb5a6");
  });
});
