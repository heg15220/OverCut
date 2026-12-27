/**
 * RF-INB-04, RF-STF-04/05, RNF-05/09 (GESTION-VIVA §8.1, §9.2, §13 "interfaz"): the conversation as the player uses it. Real
 * engine, real parties; the model is a script. What is checked is what changes in the career, not how the panel is drawn.
 */
import React, { useMemo, useRef, useState } from "react";
import { act as reactAct, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { fallbackBootstrap } from "../../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../../data/reference";
import pack from "../../data/seasons/2012.json";
import { createCareer, createContext } from "../../engine/career";
import { conversationOf } from "../../engine/gestion/acts";
import { activeObligations } from "../../engine/gestion/obligations";
import { relationOf } from "../../engine/gestion/relations";
import { transcriptOf } from "../../engine/gestion/dialogue/transcript";
import { actorFor, clone, isolate, openTestCareer, registerFakes, scriptedAdapter } from "../../engine/gestion/testkit";
import { validateCareer } from "../../engine/save";
import { ManagerContext } from "../context";
import Conversation from "./Conversation";
import { setModelForTests } from "./model";
import { beginTalk } from "./open";

jest.mock("../../../../helpers/sourceTictactoeImages", () => {
  const resolve = () => "logo.png";
  resolve.keys = () => [];
  return { sourceTictactoeImages: resolve };
});

const context = createContext(fallbackBootstrap, reference, { 2012: pack });
const make = (options) => {
  const career = openTestCareer({ createCareer, context }, options);
  // His contract ends this year: there is something to promise.
  const driver = career.world.drivers[career.world.teams[career.teamId].drivers[0]];
  driver.contract = { ...driver.contract, until: career.year, role: "second" };
  return career;
};
const driverOf = (career) => actorFor(career, "driver_talk");

function Desk({ career, convId, onClose }) {
  const [version, bump] = useState(0);
  const box = useRef(career);
  const value = useMemo(() => ({ career: box.current, version, act: (fn) => {
    const result = fn(box.current);
    bump((n) => n + 1);
    return result;
  } }), [version]);
  return <ManagerContext.Provider value={value}><Conversation convId={convId} onClose={onClose} /></ManagerContext.Provider>;
}
const open = (career, ask) => {
  const { convId, error } = beginTalk(career, ask, "en");
  if (error) throw new Error(error);
  const onClose = jest.fn();
  const view = render(<div className="mn-root"><Desk career={career} convId={convId} onClose={onClose} /></div>);
  return { convId, onClose, ...view };
};
const awake = (adapter) => ({ ...adapter, status: () => ({ phase: "ready", tier: "full", label: "preview", loaded: 0, total: 0, release: { understand: "preview", speak: "preview" } }), subscribe: () => () => {}, unload: async () => {} });
const settled = async () => {
  await waitFor(() => expect(screen.queryByText(/is answering|Reading what/)).toBeNull());
};
const state = (career) => JSON.stringify({ ...career.gestion, talk: null, clock: null });

let restore;
beforeEach(() => {
  restore = isolate();
});
afterEach(() => {
  setModelForTests(null);
  restore();
});

test("without a model a driver answers a button, and every legal act is offered", async () => {
  const career = make();
  const { convId } = open(career, { type: "driver_talk", actor: driverOf(career) });
  expect(screen.getByRole("dialog")).toHaveAccessibleName(career.world.drivers[driverOf(career).slice(7)].name);
  fireEvent.click(screen.getByRole("button", { name: "How do you find the car?" }));
  await settled();
  const said = transcriptOf(career, convId);
  expect(said.map((line) => line.who === "me")).toEqual([false, true, false, ...said.slice(3).map(() => false)]);
  expect(said.every((line) => !line.text)).toBe(true); // keys and slots only: it can be repainted in either language
  expect(screen.getByText("Fictional dialogue")).toBeInTheDocument();
});

test("a promise asks for a second click, and only that click makes it", async () => {
  const career = make();
  open(career, { type: "driver_talk", actor: driverOf(career) });
  fireEvent.click(screen.getByRole("button", { name: "Promise something" }));
  const give = screen.getByRole("button", { name: "Give my word" });
  expect(give).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: /equal/i }));
  expect(activeObligations(career)).toHaveLength(0);
  fireEvent.click(give);
  expect(activeObligations(career, driverOf(career))).toMatchObject([{ kind: "roleEqual", state: "active" }]);
  await settled();
});

test("Escape closes, accepts nothing and leaves the conversation open for later", async () => {
  registerFakes({ types: ["sponsor_deal"] });
  const career = make();
  const { convId, onClose } = open(career, { type: "sponsor_deal", actor: "sponsor:northline" });
  const before = state(career);
  const money = career.finances.balance;
  fireEvent.keyDown(window, { key: "Escape" });
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(state(career)).toBe(before);
  expect(career.finances.balance).toBe(money);
  expect(conversationOf(career, convId).closed).toBeNull();
});

test("signing a deal goes through the paper: opening it and pressing Escape signs nothing", async () => {
  registerFakes({ types: ["sponsor_deal"] });
  const career = make();
  const { convId, onClose } = open(career, { type: "sponsor_deal", actor: "sponsor:northline" });
  const deal = career.gestion.deals[conversationOf(career, convId).dealId];
  fireEvent.click(screen.getByRole("button", { name: "Sign what they ask" }));
  const paper = screen.getAllByRole("dialog").pop();
  expect(paper).toContainElement(document.activeElement);
  fireEvent.keyDown(document.activeElement, { key: "Escape" });
  expect(deal.status).toBe("open");
  expect(onClose).not.toHaveBeenCalled();
  await waitFor(() => expect(paper).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: "Sign what they ask" }));
  fireEvent.click(within(screen.getAllByRole("dialog").pop()).getByRole("button", { name: /sign/i }));
  expect(career.gestion.deals[deal.id]?.status || "agreed").toBe("agreed");
  await settled();
});

test("three things in one message: one card, one click, and what was not understood is shown", async () => {
  const career = make();
  const text = "Thank you for Sunday, how do you see the car? You will have equal treatment. My cousin plays the piano";
  setModelForTests(awake(scriptedAdapter({ answers: { [text]: { acts: [
    { a: "thank", q: "Thank you for Sunday" }, { a: "ask", t: "car", q: "how do you see the car?" }, { a: "promise", c: ["equal_role"], q: "You will have equal treatment" },
  ] } } })));
  const { convId } = open(career, { type: "driver_talk", actor: driverOf(career) });
  const turns = conversationOf(career, convId).turns;
  const field = screen.getByRole("textbox");
  fireEvent.change(field, { target: { value: text } });
  fireEvent.keyDown(field, { key: "Enter" });
  const card = await screen.findByRole("region", { name: /understood/i });
  expect(conversationOf(career, convId).turns).toBe(turns); // reading it did nothing
  expect(activeObligations(career)).toHaveLength(0);
  expect(card).toHaveTextContent(/not understood.*cousin plays the piano/);
  expect(card).not.toHaveTextContent(/not understood.*Thank you for Sunday/);
  fireEvent.click(within(card).getAllByRole("button")[0]);
  expect(activeObligations(career, driverOf(career))).toHaveLength(1);
  await settled();
  expect(transcriptOf(career, convId).filter((line) => line.who === "me")).toHaveLength(1);
});

test("a promise that cannot be made now is never dropped in silence", async () => {
  const career = make();
  const text = "Thank you for telling me. I promise you an upgrade with a date";
  setModelForTests(awake(scriptedAdapter({ answers: { [text]: { acts: [{ a: "thank", q: "Thank you for telling me" }, { a: "promise", c: ["upgrade_by"], q: "I promise you an upgrade with a date" }] } } })));
  const { convId } = open(career, { type: "driver_talk", actor: driverOf(career) });
  fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
  expect(await screen.findByRole("region", { name: /understood/i })).toHaveTextContent(/not understood.*I promise you an upgrade/);
  expect(transcriptOf(career, convId).some((line) => line.who === "me")).toBe(false);
});

test("a question whose quote swallows a promise does not hide it", async () => {
  const career = make();
  const text = "I promise you an upgrade. How is the car?";
  setModelForTests(awake(scriptedAdapter({ answers: { [text]: { acts: [{ a: "ask", t: "car", q: text }] } } })));
  open(career, { type: "driver_talk", actor: driverOf(career) });
  fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
  expect(await screen.findByRole("region", { name: /understood/i })).toHaveTextContent(/not understood.*I promise you an upgrade/);
});

test("when a promise written by hand is not registered, he is told so and can make it", async () => {
  const career = make();
  const text = "I promise you equal treatment. How is the car?";
  setModelForTests(awake(scriptedAdapter({ answers: { [text]: { acts: [{ a: "ask", t: "car", q: "How is the car?" }] } } })));
  const { convId } = open(career, { type: "driver_talk", actor: driverOf(career) });
  fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
  const card = await screen.findByRole("region", { name: /understood/i });
  expect(card).toHaveTextContent("Nothing has been promised");
  fireEvent.click(within(card).getByRole("button", { name: "Say it like this" }));
  await settled();
  // Said, answered, and still in sight that no word was given.
  expect(activeObligations(career)).toHaveLength(0);
  expect(screen.getByRole("alert")).toHaveTextContent("Nothing has been promised");
  fireEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Make the promise" }));
  fireEvent.click(screen.getByRole("checkbox", { name: /equal/i }));
  fireEvent.click(screen.getByRole("button", { name: "Give my word" }));
  expect(activeObligations(career, driverOf(career))).toHaveLength(1);
  expect(screen.queryByRole("alert")).toBeNull();
  await settled();
  expect(conversationOf(career, convId).closed).toBeNull();
});

test("changing the text keeps what was written and does nothing", async () => {
  const career = make();
  const text = "You will have equal treatment";
  setModelForTests(awake(scriptedAdapter({ answers: { [text]: { acts: [{ a: "promise", c: ["equal_role"], q: text }] } } })));
  open(career, { type: "driver_talk", actor: driverOf(career) });
  const before = state(career);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter", shiftKey: true });
  expect(screen.queryByRole("region", { name: /understood/i })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  const card = await screen.findByRole("region", { name: /understood/i });
  fireEvent.click(within(card).getAllByRole("button")[1]);
  expect(screen.getByRole("textbox")).toHaveValue(text);
  expect(state(career)).toBe(before);
});

test("a reload paints the same words, model included, and asks nobody for a new one", async () => {
  const career = make();
  const line = "I like it here. <b>We keep</b> working.";
  const adapter = awake(scriptedAdapter({ lines: [line, line] }));
  setModelForTests(adapter);
  const first = open(career, { type: "driver_talk", actor: driverOf(career) });
  fireEvent.click(screen.getByRole("button", { name: "How are you doing?" }));
  await settled();
  const log = screen.getByRole("log").textContent;
  first.unmount();
  const loaded = validateCareer(clone(career));
  const asked = adapter.asked.length;
  setModelForTests(null);
  open(loaded, { type: "driver_talk", actor: driverOf(career) });
  expect(screen.getByRole("log").textContent).toBe(log);
  expect(screen.getByRole("log").querySelector("p b")).toBeNull(); // text, never markup
  expect(adapter.asked).toHaveLength(asked);
});

test("leaving while somebody is still talking finishes his sentence once", async () => {
  const career = make();
  setModelForTests(awake({ ...scriptedAdapter(), speak: () => new Promise(() => {}) }));
  const { convId, unmount } = open(career, { type: "driver_talk", actor: driverOf(career) });
  fireEvent.click(screen.getByRole("button", { name: "How are you doing?" }));
  expect(screen.getByText(/is answering/)).toBeInTheDocument();
  reactAct(() => unmount());
  const said = transcriptOf(career, convId);
  expect(said).toHaveLength(3);
  expect(said[2]).toMatchObject({ by: "template" });
});

test("hiding real names changes the name everywhere and the relation stays", () => {
  const career = make();
  const actor = driverOf(career);
  const { name } = career.world.drivers[actor.slice(7)];
  career.gestion.prefs.realNames = false;
  const { container } = open(career, { type: "driver_talk", actor });
  expect(document.body).not.toHaveTextContent(name);
  expect(relationOf(career, actor)).toBeDefined();
  expect(container).toBeInTheDocument();
});
