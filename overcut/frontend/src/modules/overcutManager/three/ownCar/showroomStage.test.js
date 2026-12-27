/** The turntable gives its WebGL context back when it leaves the page (RNF-02; docs/manager/MI-EQUIPO.md). */
import React from "react";
import { render } from "@testing-library/react";
import Showroom from "../Showroom";
import { createRenderer } from "../studio";

jest.mock("../studio", () => ({ ...jest.requireActual("../studio"), createRenderer: jest.fn(), studioEnvironmentFor: () => null }));
jest.mock("../contactShadow", () => ({ createContactShadow: () => ({ bake: () => true, dispose() {} }) }));
jest.mock("./ownCar", () => {
  const three = jest.requireActual("three");
  return { createOwnCar: () => Object.assign(new three.Group(), { userData: { own: { set() {}, dispose() {} } } }) };
});

it("loses the context of the canvas on unmounting: the cached GLBs would keep it alive", () => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} });
  const calls = [];
  createRenderer.mockImplementation(() => ({ setClearColor() {}, setSize() {}, render() {}, dispose: () => calls.push("dispose"), forceContextLoss: () => calls.push("lose") }));
  const { unmount } = render(<Showroom year={2024} brand={{}} name="Prueba" short="PRU" />);
  expect(calls).toEqual([]);
  unmount();
  expect(calls).toEqual(["dispose", "lose"]);
  HTMLCanvasElement.prototype.getContext = original;
});
