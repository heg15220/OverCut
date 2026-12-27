/** RF-INB-01/02, RF-HIS-00, RF-FIN-04, RNF-06/09 and SRS §7.2. */
import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../data/reference";
import pack from "../data/seasons/2018.json";
import { createCareer, createContext, simulateWeekend, closeWeekend, constructorStandings } from "../engine/career";
import { dueHistoryEvents } from "../engine/history";
import { validateCareer } from "../engine/save";
import { addInbox } from "../engine/inbox";
import { archiveRaceReports, raceReportOf } from "../engine/teamReports";
import { ManagerContext } from "./context";
import { inboxBody, money, raceName } from "./texts";
import Inbox from "./Inbox";

jest.mock("../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => [];
  return { sourceTictactoeImages: resolve };
});

const context = createContext(fallbackBootstrap, reference, { 2018: pack });
const game = mode => createCareer(context, { year: 2018, teamId: "renault", seed: "Australia-2018", mode });
const view = (career, inboxId) => {
  const go = jest.fn();
  const act = fn => fn(career);
  render(<ManagerContext.Provider value={{ career, go, act, section: { params: { inboxId } } }}><Inbox /></ManagerContext.Provider>);
  return go;
};
const article = () => within(screen.getByRole("article"));

test.each(["free", "strict"])("RF-INB-02 · Renault %s opens on its own GP, never on a historical winner", mode => {
  const c = game(mode);
  const old = c.inbox.find(item => item.eventId === "2018-halo");
  expect(inboxBody(c, old)).toMatch(/halo/i);
  expect(inboxBody(c, old)).not.toMatch(/Vettel|hecho fijo|fixed fact/i);
  const before = JSON.stringify(c);
  view(c);
  expect(article().getByRole("heading", { name: raceName(c.world.races[0].name) })).toBeVisible();
  expect(article().getByText(/Hülkenberg/)).toBeVisible();
  expect(article().getByText(/Sainz/)).toBeVisible();
  expect(article().getByText(money(c.finances.balance))).toBeVisible();
  expect(JSON.stringify(c)).toBe(before);
  fireEvent.click(screen.getByRole("tab", { name: /Historia|History/i }));
  expect(article().getByRole("link").href).toMatch(/fia.com/);
  expect(old.read).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: /halo/i }));
  expect(old.read).toBe(true);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "nonexistent" } });
  expect(screen.queryByRole("article")).toBeNull();
});

test("RF-INB-01 · the GP report is settled once, saved and independent of later results", () => {
  const c = game("free");
  const before = c.board.confidence;
  const result = simulateWeekend(c);
  closeWeekend(c);
  closeWeekend(c);
  const mail = c.inbox.filter(item => item.kind === "race-report");
  expect(mail).toHaveLength(1);
  const entry = mail[0];
  const standing = constructorStandings(c).find(row => row.teamId === c.teamId);
  const report = raceReportOf(c, entry);
  expect(report).toMatchObject({
    race: result.name, winner: result.rows[0].name, points: result.teamPoints[c.teamId] || 0,
    total: standing.total, position: standing.position, balance: c.finances.balance,
    change: Math.round((c.board.confidence - before) * 10) / 10, confidence: Math.round(c.board.confidence * 10) / 10,
    rows: result.rows.filter(row => row.teamId === c.teamId),
  });
  const archived = JSON.stringify(report);
  simulateWeekend(c);
  closeWeekend(c);
  const loaded = validateCareer(JSON.parse(JSON.stringify(c)));
  archiveRaceReports(loaded);
  const saved = loaded.inbox.find(item => item.id === entry.id);
  expect(JSON.stringify(saved.report)).toBe(archived);
  view(loaded, saved.id);
  expect(saved.read).toBe(true);
  expect(screen.getByRole("article")).toHaveTextContent(saved.report.winner);
  expect(screen.getByRole("article")).toHaveTextContent(money(saved.report.balance));
  expect(loaded.inbox.filter(item => item.kind === "race-report")).toHaveLength(2);
});

test("RF-INB-01 · search, operations and scouting use the current save", () => {
  const c = game();
  c.finances.balance = 12500000;
  const go = view(c);
  fireEvent.click(screen.getByRole("button", { name: /Presupuesto y desarrollo|Budget and development/ }));
  expect(article().getByText(money(c.finances.balance))).toBeVisible();
  fireEvent.click(article().getByRole("button", { name: /^(Presupuesto|Budget)$/ }));
  expect(go).toHaveBeenCalledWith("budget");
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "hulkenberg" } });
  expect(article().getByText(/Hülkenberg/)).toBeVisible();
});

test("RF-INB-02 · no historical spoilers before a later race or on a custom calendar", () => {
  const c = game();
  const events = [{ id: "result", round: 2, kind: "constraint", date: "2018-04-08" }];
  c.round = 1;
  expect(dueHistoryEvents(c, { events })).toHaveLength(0);
  c.round = 2;
  expect(dueHistoryEvents(c, { events })).toEqual(events);
  c.customSeason = { name: "Custom" };
  expect(dueHistoryEvents(c, { events })).toHaveLength(0);
});

test("RF-INB-01 · archiving never discards an unresolved decision", () => {
  const c = game();
  const id = addInbox(c, { kind: "event", event: { options: ["a"] } });
  for (let i = 0; i < 125; i++) addInbox(c, { kind: "objectives" });
  expect(c.inbox).toHaveLength(120);
  expect(c.inbox.some(m => m.id === id)).toBe(true);
});
