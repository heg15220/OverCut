/** Save sheet (RNF-06, RNF-08): a career the server refuses for its size is not told as a lost connection. */

import React from "react";
import { TextEncoder } from "util";
import { act, render, screen } from "@testing-library/react";
import SaveSheet from "./SaveSheet";
import { ManagerContext } from "./context";

jest.mock("../../../helpers/sourceTictactoeImages", () => ({ sourceTictactoeImages: () => "" }));

const value = { career: { year: 2024, world: { teams: {}, races: [] }, season: {} }, persist: () => {} };
beforeAll(() => {
  global.TextEncoder = TextEncoder;
});
const show = async (status) => {
  global.fetch = jest.fn(() => (status ? Promise.resolve({ ok: false, status }) : Promise.reject(new Error("offline"))));
  await act(async () => {
    render(<ManagerContext.Provider value={value}><SaveSheet open onClose={() => {}} /></ManagerContext.Provider>);
  });
  return (await screen.findByRole("alert")).textContent;
};

afterEach(() => {
  delete global.fetch;
});

it("says the career is too large on a 413", async () => {
  expect(await show(413)).toMatch(/ocupa demasiado|too large/);
});

it("says there is no connection otherwise", async () => {
  expect(await show(null)).toMatch(/Sin conexión|No connection/);
});
