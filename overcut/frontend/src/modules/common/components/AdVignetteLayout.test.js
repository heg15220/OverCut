import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { useOptionalConsent } from "../../../cookies/ConsentContext";
import { resetAdSense } from "./adSenseScript";
import AdVignetteLayout from "./AdVignetteLayout";

jest.mock("../../../cookies/ConsentContext", () => ({ useOptionalConsent: jest.fn() }));
jest.mock("./AdVignetteConfig", () => ({
  ...jest.requireActual("./AdVignetteConfig"),
  ADSENSE_CLIENT: "ca-pub-0000000000000000",
  googleUnit: (slot, device) => ({ desktop: "1111111111", tablet: "2222222222", mobile: "3333333333" })[device],
}));

function resize(width, height) {
  window.innerWidth = width;
  window.innerHeight = height;
  act(() => window.dispatchEvent(new Event("resize")));
}

// The external SDK uses script and ins nodes without accessible roles.
// eslint-disable-next-line testing-library/no-node-access
const scripts = () => Array.from(document.scripts).filter(script => script.src.includes("adsbygoogle.js"));
// eslint-disable-next-line testing-library/no-node-access
const units = () => document.querySelectorAll("ins.adsbygoogle");
beforeEach(() => {
  useOptionalConsent.mockReturnValue({ loaded: true, ads: true });
  window.adsbygoogle = { push: jest.fn() };
  jest.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(160);
  jest.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(300);
  resize(1440, 900);
});
afterEach(() => {
  resetAdSense();
  jest.restoreAllMocks();
  delete window.adsbygoogle;
});

test("only visible placements request ads, sharing the SDK and preserving game state on rotation", async () => {
  render(<React.StrictMode><AdVignetteLayout><input aria-label="game" /></AdVignetteLayout></React.StrictMode>);
  const game = screen.getByLabelText("game");
  expect(scripts()).toHaveLength(1);
  await act(async () => { scripts()[0].onload(); });
  expect(units()).toHaveLength(4);
  expect(window.adsbygoogle.push).toHaveBeenCalledTimes(4);
  for (const [w, h, count, id] of [[1024, 768, 4, "2222222222"], [768, 1024, 1, "2222222222"],
    [390, 844, 1, "3333333333"], [844, 390, 1, "3333333333"]]) {
    resize(w, h);
    await waitFor(() => expect(units()).toHaveLength(count));
    expect(units()[0].dataset.adSlot).toBe(id);
    expect(screen.getByLabelText("game")).toBe(game);
    expect(screen.queryByRole("link")).toBeNull();
  }
  expect(window.adsbygoogle.push).toHaveBeenCalledTimes(10);
  expect(scripts()).toHaveLength(1);
});

test("no requests without consent or after withdrawal during script loading", async () => {
  const view = <AdVignetteLayout placement="bottom" />;
  useOptionalConsent.mockReturnValue({ loaded: false, ads: true });
  const { rerender } = render(view);
  expect(scripts()).toHaveLength(0);
  for (const consent of [{ ads: false }, { ads: true, bannerOpen: true }, { ads: true }, { ads: false }]) {
    useOptionalConsent.mockReturnValue({ loaded: true, ...consent });
    rerender(React.cloneElement(view));
    expect(screen.queryAllByRole("article")).toHaveLength(consent.ads && !consent.bannerOpen ? 1 : 0);
  }
  await act(async () => { scripts()[0].onload(); });
  expect(window.adsbygoogle.push).not.toHaveBeenCalled();
});

test.each(["blocked", "unfilled", "push failure"])("house fallback when %s", async reason => {
  render(<AdVignetteLayout placement="bottom" />);
  if (reason === "push failure") window.adsbygoogle.push.mockImplementation(() => { throw Error("blocked"); });
  await act(async () => { scripts()[0][reason === "blocked" ? "onerror" : "onload"](); });
  if (reason === "unfilled") units()[0].dataset.adStatus = "unfilled";
  expect(await screen.findByRole("link")).toHaveAttribute("data-provider", "overcut");
  expect(units()).toHaveLength(0);
});

test("hidden outer banner does not start Google during immersive play", () => {
  jest.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(0);
  render(<AdVignetteLayout placement="bottom" />);
  expect(scripts()).toHaveLength(0);
});
