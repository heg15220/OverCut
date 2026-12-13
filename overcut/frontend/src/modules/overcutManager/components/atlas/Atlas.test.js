/** RF-3D-02/03/04, RNF-02/08/09, SRS §7.2. */
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import Atlas from "./Atlas";
import { catalog, loadSite } from "./atlasData";

jest.mock("./atlasData", () => ({
  catalog: [
    { id: 1, name: "El óvalo", country: "ES", kind: "oval", surface: "asphalt", available: true },
    { id: 87, name: "Spa", country: "BE", kind: "road", surface: "asphalt", available: true },
    { id: 90, name: "Hill", country: "CA", kind: "hill", surface: "dirt", available: false },
  ],
  loadSite: jest.fn(),
}), { virtual: true });

jest.mock("./AtlasView", () => function TestView({ mode, speed, seek, playing, onProgress, onError }) {
  return (
    <div>
      <button onClick={() => onProgress(0.5)}>{[mode, speed, seek.fraction, playing].join(" ")}</button>
      <button onClick={() => onError(new Error("WebGL"))}>WebGL</button>
    </div>
  );
});

const fixture = id => ({
  ...catalog.find(entry => entry.id === id),
  points: [[0, 0, 0], [3, 4, 0], [3, 4, 15]],
  closed: false, heightBase: 102, width: 10, bank: 5, length: 20,
  geometrySource: id === 87 ? "OpenStreetMap" : "bacinger/f1-circuits",
  elevationSource: id === 87 ? "Mapzen" : "approximate",
});
beforeEach(() => {
  loadSite.mockReset().mockImplementation(id => Promise.resolve(fixture(id)));
});

test("Spa opens first. Filter by type, country or folded name without fetching hidden sites", async () => {
  const close = jest.fn();
  render(<Atlas onBack={close} />);
  await screen.findByRole("slider");
  expect(loadSite).toHaveBeenCalledWith(87);
  const selected = screen.getByRole("button", { name: /Spa/ });
  fireEvent.keyDown(selected, { key: "Home" });
  expect(screen.getByRole("button", { name: /El óvalo/ })).toHaveFocus();
  expect(screen.getByRole("link", { name: /OpenStreetMap/ })).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
  expect(screen.getByRole("link", { name: /Mapzen/ })).toBeVisible();
  expect(screen.getByRole("link", { name: /Mapterhorn/ })).toBeVisible();
  expect(screen.getByRole("link", { name: /ESA WorldCover/ })).toBeVisible();
  fireEvent.click(screen.getByText(/Entorno 3D|3D surroundings/));
  expect(screen.getByText(/Muestreo de imagen local|Local imagery sampling/)).toBeVisible();
  expect(screen.getByText(/Edificios|Buildings/)).toBeVisible();
  expect(screen.getByText("Europe/Brussels")).toBeVisible();
  expect(screen.getByRole("link", { name: /IANA/ })).toHaveAttribute("href", "https://www.iana.org/time-zones/tz-link");
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "oval" } });
  expect(screen.queryByRole("button", { name: /Spa/ })).toBeNull();
  const search = screen.getByRole("searchbox");
  fireEvent.change(search, { target: { value: "es" } });
  expect(screen.getByRole("button", { name: /El óvalo/ })).toBeVisible();
  fireEvent.change(search, { target: { value: "ovalo" } });
  fireEvent.click(screen.getByRole("button", { name: /El óvalo/ }));
  expect(await screen.findByRole("link", { name: /bacinger/ })).toBeVisible();
  expect(screen.getByText(/Estimated data|Datos estimados/)).toBeVisible();
  expect(loadSite).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("button", { name: /Back|Volver$/ }));
  expect(close).toHaveBeenCalledTimes(1);
});

test("the slider and map share the 3D arclength, seek coordinate, elevation datum and camera controls", async () => {
  render(<Atlas />);
  const slider = await screen.findByRole("slider");
  const marker = screen.getByTestId("atlas-position");
  fireEvent.click(screen.getByRole("button", { name: /Onboard|A bordo/ }));
  fireEvent.click(screen.getByRole("button", { name: "2×" }));
  fireEvent.click(screen.getByRole("button", { name: /^orbit|^drive/ }));
  expect(slider).toHaveValue("0.5");
  expect(slider).toHaveAttribute("aria-valuetext", expect.stringMatching(/10 m · 106[.,]0 m/));
  expect(marker).toHaveAttribute("cx", "3");
  expect(marker).toHaveAttribute("cy", "5");
  fireEvent.change(slider, { target: { value: "0.25" } });
  expect(marker).toHaveAttribute("cy", "0");
  fireEvent.click(screen.getByRole("button", { name: /Pause|Pausar/ }));
  expect(screen.getByRole("button", { name: "drive 2 0.25 false" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /Return to start|Volver a la salida/ }));
  expect(slider).toHaveValue("0");
  fireEvent.click(screen.getByRole("button", { name: "WebGL" }));
  expect(screen.getByRole("button", { name: "2D" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.change(slider, { target: { value: "1" } });
  expect(marker).toHaveAttribute("cy", "15");
  fireEvent.click(screen.getByRole("button", { name: /Aerial|Aérea/ }));
  expect(screen.getByRole("button", { name: "aerial 2 1 false" })).toBeVisible();
});

test("the profile includes the closing edge in 3D and distinguishes historical variants from the published length", async () => {
  loadSite.mockResolvedValueOnce({
    ...fixture(87), closed: true, length: 42, measured: 33, estimated: ["variant", "era"],
  });
  render(<Atlas />);
  const slider = await screen.findByRole("slider");
  fireEvent.change(slider, { target: { value: "1" } });
  // The sloped sections measure 5 m and sqrt(250) m. The third section is 15 m.
  expect(slider).toHaveAttribute("aria-valuetext", expect.stringMatching(/^36 m · 102[.,]0 m/));
  expect(screen.getByText(/(Trazado 3D|3D route) · 0[.,]036 km/)).toBeVisible();
  expect(screen.getByText(/Published length|Longitud publicada/)).toBeVisible();
  expect(screen.getByText(/0[.,]042 km/)).toBeVisible();
  expect(screen.getByText(/difiere de la longitud publicada|differs in length/)).toBeVisible();
  expect(screen.getByText(/Versión histórica aproximada|Approximate historical layout/)).toBeVisible();
});

test("a failed request can be retried and an unavailable venue does not download", async () => {
  loadSite.mockRejectedValueOnce(new Error("missing"));
  render(<Atlas />);
  fireEvent.click(await screen.findByRole("button", { name: /Retry|Reintentar/ }));
  await screen.findByRole("slider");
  fireEvent.click(screen.getByRole("button", { name: /Hill/ }));
  expect(screen.queryByRole("slider")).toBeNull();
  expect(loadSite).toHaveBeenCalledTimes(2);
});

test("a slower response cannot overwrite a more recent selection", async () => {
  let complete;
  loadSite.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
  render(<Atlas />);
  fireEvent.click(screen.getByRole("button", { name: /El óvalo/ }));
  await screen.findByRole("slider");
  complete(fixture(87));
  await waitFor(() => expect(screen.getByRole("heading", { name: "El óvalo" })).toBeVisible());
  expect(screen.queryByRole("link", { name: /OpenStreetMap/ })).toBeNull();
});
