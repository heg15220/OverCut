import React, { useState } from "react";
import { act } from "react-dom/test-utils";
import { createRoot } from "react-dom/client";
import { catalog, normalizeBrand } from "../../../engine/ownTeam/brand";
import LogoEditor from "./LogoEditor";
import { PRESETS } from "./presets";

// Webpack's require.context does not exist under jest; the real teams' pictures are not under test.
jest.mock("../../../../../helpers/sourceTictactoeImages", () => ({ sourceTictactoeImages: Object.assign(() => null, { keys: () => [] }) }));

global.IS_REACT_ACT_ENVIRONMENT = true;

describe("LogoEditor (RF-CAR-06, RNF-08, RNF-09)", () => {
  let host;
  let root;
  let brand;
  let gestures;
  const START = Object.freeze(normalizeBrand({ motto: "Go", colors: { primary: "#f2b705", secondary: "#10294f", accent: "#f3f1e9" }, logo: { colors: { field: "secondary", field2: "primary" } } }));
  const Host = () => {
    const [value, setValue] = useState(START);
    brand = value;
    return <LogoEditor brand={value} short="OVC" name="OverCut Racing" onChange={(next, gesture) => { gestures.push(gesture); setValue(next); }} />;
  };
  const click = (node) => act(() => { node.click(); });
  const tab = (k) => click(host.querySelectorAll('[role="tab"]')[k]);
  const type = (input, value) => act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const mount = () => {
    gestures = [];
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    const show = () => root.render(<Host />);
    act(show);
  };
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  it("applies an idea to the logo alone and leaves the undo to the studio", () => {
    mount();
    expect(host.querySelectorAll(".lg-ideas button")).toHaveLength(PRESETS.length);
    expect(host.querySelectorAll(".lg-tools button")).toHaveLength(1);
    click(host.querySelectorAll(".lg-ideas button")[2]);
    expect(brand.logo.symbol).toBe(PRESETS[2].logo.symbol);
    expect([brand.motto, brand.colors, brand.livery]).toEqual([START.motto, START.colors, START.livery]);
    expect(START.logo.symbol).toBe("monogram");
    expect(gestures).toEqual([null]);
  });
  it("offers the whole catalogue as named native radios", () => {
    mount();
    tab(1);
    expect(host.querySelectorAll("input[type=radio]")).toHaveLength(catalog.logo.shapes.length + catalog.logo.fields.length);
    click(host.querySelector('input[value="hexagon"]'));
    expect(brand.logo.shape).toBe("hexagon");
    tab(2);
    const symbols = [...host.querySelectorAll("input[type=radio]")];
    expect(symbols.map((input) => input.value)).toEqual(catalog.logo.symbols);
    symbols.forEach((input) => expect(input.closest("label").textContent.trim()).toBeTruthy());
    click(host.querySelector('input[value="wolf"]'));
    expect(brand.logo.symbol).toBe("wolf");
  });
  it("names a dragged slider or a written word, so the studio counts it as one step back", () => {
    mount();
    tab(1);
    const border = host.querySelector("input[type=range]");
    ["0.08", "0.1", "0.12"].forEach((value) => type(border, value));
    expect(brand.logo.border).toBe(0.12);
    tab(3);
    ["N", "No", "Nov"].forEach((value) => type(host.querySelector("input[type=text]"), value));
    expect(brand.logo.text).toBe("Nov");
    expect(gestures).toEqual(["border", "border", "border", "text", "text", "text"]);
  });
  it("only offers the colours the logo uses, and fixes one that cannot be read", () => {
    mount();
    tab(4);
    expect(host.querySelectorAll(".lg-ink")).toHaveLength(5);
    const symbolRow = host.querySelectorAll(".lg-ink")[2];
    click(symbolRow.querySelectorAll("input[type=radio]")[1]);
    expect(brand.logo.colors.symbol).toBe("secondary");
    click(host.querySelector(".lg-issues button"));
    expect(brand.logo.colors.symbol).toBe("accent");
    expect(host.querySelector(".lg-issues")).toBeNull();
  });
  it("says aloud why a file was refused and changes nothing", async () => {
    mount();
    tab(2);
    const input = host.querySelector("input[type=file]");
    Object.defineProperty(input, "files", { value: [new File(["<svg/>"], "a.svg", { type: "image/svg+xml" })] });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(host.querySelector('[role="alert"]').textContent).toMatch(/SVG/);
    expect(brand.logo).toEqual(START.logo);
  });
});
