// RF-CMD-03, RF-SIM-09..15, RNF-05/07/08/09. Coverage of the radio without a WebGL context.
import Ajv from "ajv";
import React from "react";
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { weekend } from "../engine/sim/simTestKit";
import { weekendRaceArgs } from "../engine/career";
import { createRaceSession } from "../engine/worker/raceSession";
import { mirrorOf, applyTick } from "../engine/worker/raceClient";
import { locale } from "./texts";
import { createDriverChannel, resultTopic } from "./driverRadio";
import { chooseReaction, lineFor } from "./driverRadioNet";
import { radioLine } from "./radioLines";
import { localVoices, useDriverVoice } from "./useDriverVoice";
import SoundControl from "../three/audio/SoundControl";
import cfg from "../data/balance/driver-radio.json";
import schema from "../engine/packs/schema/driver-radio.schema.json";
import net from "../data/driver-radio.model.json";

const cars = Array.from({ length: 10 }, (_, i) => ({
  id: String(i), isUser: i < 2, position: i + 1, pace: { dry: i }, status: "running",
}));
const race = { year: 2026, laps: 55, seed: "driver-radio", cars };
const context = (events, props = {}) => ({
  race, rows: cars.map((car) => ({ car, position: car.position, pose: {} })),
  now: 22, events: events.map((e) => ({ at: 22, carId: "0", otherId: "7", ...e })),
  lap: 5, wetness: 0, life: () => 1, radioTime: (e) => e.at, eventTime: (e) => e.at, minImpact: 0.15,
  ...props,
});

test("RNF-07 quantised model dimensions, vocabulary, ES/EN and configuration", () => {
  expect(new Ajv({ strict: false }).validate(schema, cfg)).toBe(true);
  expect(atob(net.weights.bytes)).toHaveLength(net.input * net.bias.length);
  expect(atob(net.output.bytes)).toHaveLength(net.bias.length * net.labels.length);
  net.labels.forEach((label, i) => {
    expect(Object.values(net.affect).reduce((sum, p) => sum + p[i], 0)).toBeCloseTo(1, 4);
  });
  Object.entries(net.bank).forEach(([topic, lines]) => {
    expect(atob(net.cues[topic].bytes)).toHaveLength(net.input);
    expect(lines.length).toBeGreaterThan(1);
    lines.forEach((line) => {
      expect(atob(line.hidden.bytes)).toHaveLength(net.bias.length);
      expect(line.en.trim()).toBeTruthy();
      expect(line.es.trim()).toBeTruthy();
    });
  });
});

test.each([
  ["impact", "impact", { severity: 0.9 }], ["contact", "impact"], ["dnf", "out", { reason: "accident" }],
  ["pass", "pass"], ["pass", "lost", { carId: "8", otherId: "1" }],
  ["defended", "defence", { carId: "6", otherId: "1" }],
  ["pit", "stop"], ["pit", "slower", { slow: true }], ["penalty", "penalty"],
  ["sc", "sc"], ["sc-in", "green"], ["vsc", "vsc"], ["yellow", "yellow"], ["red", "red"],
  ["restart", "rolling", { procedure: "rolling" }], ["restart", "green", { procedure: "standing" }],
  ["rain", "rain"], ["drying", "drying"], ["puncture", "puncture"],
])("RF-CMD-03 %s selects a valid %s reply, only once", (type, topic, extra = {}) => {
  const ch = createDriverChannel();
  const view = context([{ type, ...extra }]);
  const before = JSON.stringify(view);
  const [msg] = ch.update(view);
  expect(msg.topic).toBe(topic);
  expect(msg.carId).toBe(["lost", "defence"].includes(topic) ? "1" : "0");
  expect(net.labels).toContain(msg.intent);
  expect(Object.keys(net.affect)).toContain(msg.mood);
  expect([lineFor(msg).es, lineFor(msg).en]).toContain(radioLine(null, msg));
  expect(ch.update(view)).toHaveLength(1);
  expect(createDriverChannel().update(view)[0]).toEqual(msg);
  expect(JSON.stringify(view)).toBe(before);
});

test("timing, previews, spurious and rival incidents, DNF and chatter", () => {
  const ch = createDriverChannel();
  const view = context([{ type: "impact", severity: 0.01 }, { type: "red", preview: true },
    { type: "contact", carId: "6" }, { type: "sc", at: 2 }, { type: "pass", at: 23 }]);
  expect(ch.update(view)).toHaveLength(0);
  expect(ch.update({ ...view, now: 23 })).toHaveLength(1);
  const next = ch.update(context([{ type: "pass", at: 24 }, { type: "impact", severity: 0.9, at: 24 },
    { type: "dnf", reason: "collision", at: 24 }], { now: 24 }));
  expect(next.map((m) => m.topic)).toEqual(["pass", "out"]);
  expect(ch.update(context([{ type: "rain", at: 50 }], { now: 50 }))[2].carId).toBe("1");
});

test("RF-SIM-12/13: suggestion versus actual pit order, cancellation and plan changes", () => {
  const ch = createDriverChannel();
  const view = context([], { race: { ...race, radio: [{ at: 22, kind: "box-wet", carId: "0" }] } });
  expect(ch.update(view)).toHaveLength(0);
  expect(ch.update({ ...view, now: 24 })[0].topic).toBe("advice");
  ["requestPit", "cancelPit", "delayStop", "skipStop"].forEach((name, i) => {
    ch.order(name, "0", 25 + i, 5);
    ch.update(context([], { now: 25 + i }));
  });
  expect(ch.update(context([], { now: 29 })).map((m) => m.topic)).toEqual(["advice", "pit", "cancel", "extend", "strategy"]);
});

test("only final classification celebrates, including surprise relative to pace", () => {
  const atFlag = (id, position) => ({ ...cars[id], status: "finished", position });
  expect(resultTopic(atFlag(9, 1), cars)).toBe("win");
  expect(resultTopic(atFlag(9, 2), cars)).toBe("podium");
  expect(resultTopic(atFlag(0, 3), cars)).toBe("shockPodium");
  expect(resultTopic(atFlag(0, 5), cars)).toBe("surprise");
  expect(resultTopic(atFlag(9, 6), cars)).toBeNull();
  const ch = createDriverChannel();
  expect(ch.update(context([{ type: "finished", pos: 1 }]))).toHaveLength(0);
  const final = { ...race, cars: [atFlag(0, 1), atFlag(1, 4), ...cars.slice(2)] };
  const result = ch.update(context([], { final, now: 100 }));
  expect(result.map((m) => m.topic)).toEqual(["surprise", "shockWin"]);
  expect(ch.update(context([], { final, now: 101 }))).toHaveLength(2);
});

test("weather, tyre state, trained context and repeated phrases", () => {
  expect(createDriverChannel().update(context([{ type: "pass" }], { wetness: 1 }))[0].topic).toBe("wetPass");
  expect(createDriverChannel().update(context([{ type: "defended", otherId: "1" }], { life: () => 0.05 }))[0].topic).toBe("wornDefence");
  const topics = Object.keys(net.bank);
  const changed = topics.filter((t) => chooseReaction(t, ["wet", "worn"], "fixed").index !== chooseReaction(t, ["front", "late"], "fixed").index);
  expect(changed.length).toBeGreaterThan(0);
  const prev = chooseReaction("pass", ["tense"], "fixed").index;
  expect(chooseReaction("pass", ["tense"], "fixed", prev).index).not.toBe(prev);
});

test("local speech never falls back to a remote or foreign voice", () => {
  const voices = [{ lang: "es_ES", localService: true }, { lang: "es-ES", localService: false }, { lang: "en-GB", localService: true }];
  expect(localVoices({ getVoices: () => voices }, "es")).toEqual([voices[0]]);
  expect(localVoices(null, "en")).toEqual([]);
});

test("the voice toggle is outside the clipped playback bar and Escape restores focus", () => {
  const control = { enabled: false, available: true, setEnabled: jest.fn() };
  const audio = { supported: true, enabled: true, settings: { master: 1, engine: 1, ambience: 1, ui: 1, music: 1 } };
  render(<div className="lv is-zoned"><div className="lv-play" role="toolbar"><SoundControl audio={audio} driverVoice={control} /></div></div>);
  const trigger = screen.getByRole("button");
  fireEvent.click(trigger);
  const toggle = screen.getByLabelText(/Voz del piloto|Driver voice/);
  expect(screen.getByRole("toolbar")).not.toContainElement(toggle);
  fireEvent.click(toggle);
  expect(control.setEnabled).toHaveBeenCalledWith(true);
  fireEvent.keyDown(toggle, { key: "Escape" });
  expect(trigger).toHaveFocus();
  expect(screen.queryByRole("group")).toBeNull();
});

test("RF-SIM-10 green only when all visible yellow zones have cleared", () => {
  const ch = createDriverChannel();
  const view = context([{ type: "yellow", until: 48 }, { type: "yellow", until: 51, corner: 4 }]);
  ch.update(view);
  expect(ch.update({ ...view, now: 49 })).toHaveLength(1);
  expect(ch.update({ ...view, now: 51 }).map((msg) => msg.topic)).toEqual(["yellow", "green"]);
});

test("driver memory and orders change the content without adding events to the simulation", () => {
  const ch = createDriverChannel();
  const battle = (at) => context([{ type: "defended", carId: "7", otherId: "0", at }], { now: at });
  ch.update(battle(20));
  ch.update(battle(60));
  ch.update(battle(200));
  ch.order("setMode", "0", 201, 5, "attack");
  ch.update(context([], { now: 201 }));
  ch.order("setMode", "0", 203, 5, "save");
  ch.update(context([], { now: 203 }));
  ch.order("setMix", "0", 205, 5, "lean");
  ch.update(context([], { now: 205 }));
  const msgs = ch.update(context([{ type: "pass", at: 226, switchback: true }], { now: 226 }));
  expect(msgs.map((m) => m.topic)).toEqual(["defence", "sustained", "defence", "attack", "save", "fuelSave", "fightBack"]);
});

test("live worker mirror, team identity, saved simulation data and fast-forward", () => {
  const args = weekendRaceArgs(weekend({ seed: "driver-radio" }).career);
  const session = createRaceSession();
  const mirror = mirrorOf(session.handle({ type: "create", args }));
  const ch = createDriverChannel();
  const user = mirror.cars.find((car) => car.isUser);
  expect(user.pace.dry).toEqual(expect.any(Number));
  for (let i = 0; i < 10; i++) applyTick(mirror, session.handle({ type: "step", seconds: 2 }));
  const before = JSON.stringify(mirror);
  ch.order("requestPit", user.id, mirror.clock, mirror.lap);
  const messages = ch.update(context([], {
    race: mirror, events: mirror.events, now: mirror.clock, lap: mirror.lap,
    rows: mirror.cars.map((car) => ({ car, pose: {}, position: car.position })),
  }));
  expect(messages.length).toBeGreaterThan(0);
  expect(messages.every((m) => mirror.cars.some((c) => c.isUser && c.id === m.carId))).toBe(true);
  expect(JSON.stringify(mirror)).toBe(before);
}, 30000);

test("RNF-09 voice follows the mixer, pauses on replay, never repeats or queues at fast speed", () => {
  const synth = { speak: jest.fn(), cancel: jest.fn(), getVoices: () => [{ lang: locale, localService: true }] };
  window.speechSynthesis = synth;
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  function Channel({ message, live = true, speed = 1, muted = false }) {
    const audio = { enabled: true, settings: { master: 0.6, ui: 0.5, uiMuted: muted } };
    const control = useDriverVoice(message, audio, live, speed, cars);
    return <button onClick={() => control.setEnabled(true)}>Voice</button>;
  }
  const msg = createDriverChannel().update(context([{ type: "pass" }]))[0];
  const { rerender, unmount } = render(<Channel />);
  fireEvent.click(screen.getByText("Voice"));
  rerender(<Channel message={msg} />);
  expect(synth.speak).toHaveBeenCalledWith(expect.objectContaining({ text: radioLine(null, msg), volume: 0.3 }));
  rerender(<Channel live={false} />);
  expect(synth.cancel).toHaveBeenCalledTimes(1);
  rerender(<Channel message={msg} />);
  rerender(<Channel message={{ ...msg, token: "next" }} speed={8} />);
  rerender(<Channel message={{ ...msg, token: "mute" }} muted />);
  expect(synth.speak).toHaveBeenCalledTimes(1);
  unmount();
  delete window.speechSynthesis;
  delete window.SpeechSynthesisUtterance;
});
