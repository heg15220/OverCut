/** SRS §7.2 · RF-WKD-07, RNF-08/09 */
import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { game, previous, rows, race } from "../engine/__fixtures__/titleWeekend";
import { titleContext } from "../engine/titleRace";
import TitleBriefing from "./TitleBriefing";
import TitleLive from "./TitleLive";
import TitleResult from "./TitleResult";

jest.mock("../../../helpers/sourceTictactoeImages", () => ({
  sourceTictactoeImages: Object.assign(() => null, { keys: () => [] }),
}));
jest.mock("../three/support", () => ({ canRender3D: () => false }));
jest.mock("./replay/HelmetProfile", () => () => null);

describe("championship weekend", () => {
  it("adds no HUD outside the window or when nobody on our team has a chance", () => {
    const { rerender } = render(<TitleBriefing career={game(4)} />);
    expect(screen.queryByRole("heading")).toBeNull();
    const settled = previous(previous(game(), "bdacef", "acef"), "bdacef", "acef");
    rerender(<TitleBriefing career={settled} />);
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("lets a manager try a retirement, invalidates the fastest-lap choice, restores the grid, and leaves the career alone", () => {
    const career = game(1, { year: 2024, scheme: { fastestLap: 1, requiresTopTen: true } });
    const before = JSON.stringify(career);
    render(<TitleBriefing career={career} grid={[..."bacdef"]} />);
    const open = screen.getByRole("button", { name: /simular desenlace|simulate the finish/i });
    fireEvent.click(open);
    const label = id => screen.getByLabelText(new RegExp("resultado de " + id + "$|^" + id + " finish", "i"));
    const lap = screen.getByRole("combobox", { name: /vuelta rápida|fastest lap/i });
    expect(label("a").value).toBe("2");
    fireEvent.change(lap, { target: { value: "b" } });
    fireEvent.change(label("b"), { target: { value: "0" } });
    expect(lap.value).toBe("");
    expect(label("a").value).toBe("1");
    expect(label("b").value).toBe("0");
    expect(screen.getByText(/a P1 · (campeón|champion)/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /restablecer|reset/i }));
    expect(label("b").value).toBe("1");
    expect(label("a").value).toBe("2");
    fireEvent.click(open);
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(JSON.stringify(career)).toBe(before);
  });

  it("tracks the order, targets, category and compact control without a race command", () => {
    const ctx = titleContext(game());
    const onCategory = jest.fn(), onOpen = jest.fn();
    const props = { ctx, onCategory, onOpen, open: true, order: JSON.stringify(rows("bacdef")) };
    const { rerender } = render(<TitleLive {...props} />);
    const button = name => screen.getByRole("button", { name });
    const leader = () => within(within(screen.getByRole("table")).getAllByRole("row")[1]).getAllByRole("cell")[1].getAttribute("title");
    expect(leader()).toBe("b");
    rerender(<TitleLive {...props} order={JSON.stringify(rows("acbdef"))} />);
    expect(leader()).toBe("a");
    fireEvent.click(button(/constructores|constructors/i));
    expect(onCategory).toHaveBeenCalledWith("constructors");
    rerender(<TitleLive {...props} category="constructors" />);
    expect(leader()).toBe("blue");
    fireEvent.click(button(/objetivos|targets/i));
    expect(screen.getAllByText(/título con P1|P1 for title/i)).toHaveLength(2);
    fireEvent.click(button(/minimizar mundial|collapse championship/i));
    expect(onOpen).toHaveBeenCalledWith(false);
    rerender(<TitleLive {...props} open={false} />);
    expect(screen.queryByRole("table")).toBeNull();
    fireEvent.click(button(/mundial en directo|live championship/i));
    expect(onOpen).toHaveBeenLastCalledWith(true);
  });

  it.each([
    ["acbdef", "double"], ["abdefc", "drivers"], ["bacdef", "decided"], ["bacefd", "constructors"],
  ])("presents only the titles actually won for %s, including without WebGL", (order, kind) => {
    // With six starters, P2 + P3 beats P1 + P6 only if sixth pays less
    // than eight. Otherwise the win breaks the tie.
    const c = game(1, { scheme: { race: [25, 18, 15, 12, 10, 6] } });
    race(c, rows(order));
    render(<TitleResult career={c} />);
    const section = screen.getByRole("region", { name: /resultado del mundial|championship result/i });
    expect(section.dataset.titleResult).toBe(kind);
    expect(!!within(section).queryByRole("heading", { level: 2 })).toBe(kind !== "decided");
    expect(screen.queryByRole("img", { name: /celebración|celebration/i })).toBeNull();
    expect(screen.getAllByRole("table")).toHaveLength(2);
  });
});
