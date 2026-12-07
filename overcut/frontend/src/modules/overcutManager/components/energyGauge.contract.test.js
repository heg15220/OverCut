/**
 * HUD-PIT HP-0 (docs/manager/HUD-PIT.md §7 pre-commit 3): the fixed contract of components/energyGauge.js, which HP-1
 * fills and HP-2 imports. RF-SIM-05, RNF-02, RNF-09.
 *
 *   <EnergyGauge model size busKey bus />  draws nothing without a model or a kind; a root node with data-size
 *                                          otherwise; with a bus, each frame repaints the node without a React
 *                                          render (RNF-02)
 *   paint(el, model)                       attributes and the --share variable only; safe on nulls
 */

import React from "react";
import { act, render, screen } from "@testing-library/react";
import { EnergyGauge, GAUGE_SIZES, paint } from "./energyGauge";

const model = (over = {}) => ({ system: "ers", kind: "charge", share: 0.5, dir: "neutral", clipping: false, lap: null, overtake: null, aero: null, boost: null, ...over });

const fakeBus = () => {
  const listeners = new Set();
  return {
    publish: (frame) => listeners.forEach((fn) => fn(frame)),
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
};

describe("energyGauge.js contract (HUD-PIT HP-0 §7)", () => {
  it("exports the component, paint and the two sizes", () => {
    expect(typeof EnergyGauge).toBe("function");
    expect(typeof paint).toBe("function");
    expect(GAUGE_SIZES).toEqual(["band", "mini"]);
  });

  it("draws nothing without a model or without a kind", () => {
    const { container, rerender } = render(<EnergyGauge model={null} size="band" />);
    expect(container.firstChild).toBeNull();
    rerender(<EnergyGauge model={model({ kind: null })} size="mini" />);
    expect(container.firstChild).toBeNull();
  });

  it("draws a root with its size and the model painted on it", () => {
    render(<EnergyGauge model={model({ share: 0.25, dir: "deploying" })} size="mini" />);
    const el = screen.getByTestId("energy-gauge");
    expect(el.getAttribute("data-size")).toBe("mini");
    expect(el.getAttribute("data-kind")).toBe("charge");
    expect(el.getAttribute("data-dir")).toBe("deploying");
    expect(el.getAttribute("aria-valuenow")).toBe("25");
    expect(el.style.getPropertyValue("--share")).toBe("0.25");
  });

  it("paint writes attributes and --share only, and is safe on nulls", () => {
    expect(paint(null, model())).toBeNull();
    const el = document.createElement("div");
    paint(el, model({ share: 1.4, clipping: true, overtake: { armed: true, active: false } }));
    expect(el.getAttribute("aria-valuenow")).toBe("100");
    expect(el.getAttribute("data-clipping")).toBe("1");
    expect(el.getAttribute("data-overtake")).toBe("armed");
    expect(el.childNodes).toHaveLength(0);
    paint(el, null);
    expect(el.getAttribute("data-kind")).toBe("none");
    expect(el.hasAttribute("aria-valuenow")).toBe(false);
    expect(el.hasAttribute("data-overtake")).toBe(false);
  });

  it("repaints from the bus under its busKey without a React render (RNF-02)", () => {
    const bus = fakeBus();
    let renders = 0;
    const Probe = () => {
      renders += 1;
      return <EnergyGauge model={model({ share: 0.1 })} size="band" busKey="energy" bus={bus} />;
    };
    render(<Probe />);
    const el = screen.getByTestId("energy-gauge");
    const before = renders;
    act(() => {
      bus.publish({ energy: model({ share: 0.8, dir: "recovering" }) });
    });
    expect(renders).toBe(before);
    expect(el.getAttribute("aria-valuenow")).toBe("80");
    expect(el.getAttribute("data-dir")).toBe("recovering");
  });

  it("RNF-09: the meter carries aria-valuenow in its rendered markup, before any paint", () => {
    const { renderToStaticMarkup } = require("react-dom/server");
    expect(renderToStaticMarkup(<EnergyGauge model={model({ share: 0.42 })} size="band" />)).toMatch(/aria-valuenow="42"/);
    expect(renderToStaticMarkup(<EnergyGauge model={model({ share: null })} size="band" />)).not.toMatch(/aria-valuenow/);
  });
});
