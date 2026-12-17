// RF-CMD-03, RF-SIM-09..15, RNF-05/07/08. Only information visible to the player.
import { createDriverChannel, teamCalls } from "./driverRadio";
import { chooseTurn, lineFor } from "./driverRadioNet";
import { radioLine } from "./radioLines";
import { engineerAnswer } from "./radioContext";
import dialogue from "../data/driver-dialogue.model.json";
import cfg from "../data/balance/driver-radio.json";

const rows = ["Max Verstappen", "Charles Leclerc", "Carlos Sainz Jr.", "Lewis Hamilton"].map((name, i) => ({
  car: { id: i, name, isUser: i === 1 || i === 3 }, pose: { progress: 5.01 - i * 0.01 }, completed: 5, position: i + 1,
}));
const at = (now, events = [], extra = {}) => ({
  rows, race: { seed: "pit", laps: 55, year: 2024 }, now, lap: 6, wetness: 0, life: () => 1,
  eventTime: (e) => e.at, radioTime: (msg) => msg.at,
  events: events.map((e) => ({ carId: 1, otherId: 2, at: now, ...e })), ...extra,
});
const both = (m) => Object.values(lineFor(m)).join(" ");

test("all compiled likelihoods match their features and every turn has a bilingual realisation", () => {
  expect(dialogue.adapter).toMatch(/^[a-f0-9]{64}$/);
  for (const [topic, turns] of Object.entries(dialogue.bank)) {
    turns.forEach(({ needs, weights, reply, es, en }, turn) => {
      expect(weights).toHaveLength(dialogue.features.length);
      expect(weights.every(Number.isFinite)).toBe(true);
      expect(["", "laps", "stopTime", "ahead", "behind"]).toContain(reply);
      const slots = Object.fromEntries(needs.map((x) => [x, "data"]));
      expect(es && en).toBeTruthy();
      expect(both({ topic, turn, slots })).not.toMatch(/[{}]|undefined|null/);
    });
  }
});

test("context changes the learned ranking with the same admissible answers and seed", () => {
  const turn = (topic, facts) => chooseTurn(topic, facts, "same", new Map())?.turn;
  const changed = Object.keys(dialogue.bank).filter((topic) =>
    turn(topic, { calm: true }) !== turn(topic, { tense: true, front: true }));
  expect(changed.length).toBeGreaterThan(0);
});

test.each(["soft", "medium", "hard", "inter", "wet", "dry"])("read back the exact call for %s and supersede it", (tyre) => {
  const ch = createDriverChannel();
  ch.order("requestPit", 1, 21, 6, tyre);
  const [msg] = ch.update(at(21));
  expect(lineFor(msg).es).toContain(msg.slots.compound.es);
  expect(lineFor(msg).en).toContain(msg.slots.compound.en);
  ch.order("requestPit", 1, 22, 6, "medium");
  ch.order("cancelPit", 1, 22, 6);
  expect(ch.update(at(22)).map((r) => r.topic)).toEqual(["pit", "cancel"]);
});

test.each(["setErs.harvest", "setErs.deploy", "setMix.rich", "setOvertakeRisk.low", "setOvertakeRisk.high",
  "setBoost.qualifying", "setDefence.holdRacingLine", "setMode.normal"])("acknowledges the actual %s instruction", (key) => {
  const [name, value] = key.split(".");
  const ch = createDriverChannel();
  ch.order(name, 1, 10, 6, value);
  const [m] = ch.update(at(10));
  expect(dialogue.bank[m.topic][m.turn].needs).toContain(key);
});

test("one defence, two perspectives, no duplicated engineer or false repeat against another car", () => {
  const ch = createDriverChannel();
  const [msg] = ch.update(at(10, [{ type: "defended", carId: 2, otherId: 1, corner: 6 }]));
  expect(msg.slots.rival).toBe("Sainz");
  expect(msg.topic).toBe("defence");
  expect(msg.slots.corner).toBe(6);
  const echo = { carId: 1, otherId: 2, kind: "battle-defended", at: 11 };
  const different = { ...echo, otherId: 0 };
  expect(teamCalls([echo, different], [msg], (e) => e.at)).toEqual([different]);
  expect(ch.update(at(50, [{ type: "defended", carId: 0, otherId: 1 }])).at(-1).topic).toBe("defence");
  const [attack] = createDriverChannel().update(at(60, [{ type: "defended", carId: 1, otherId: 2 }]));
  expect(attack.topic).toBe("failed");
  expect(attack.slots.rival).toBe("Sainz");
});

test("penalty reason and sanction are the ones actually issued", () => {
  const [m] = createDriverChannel().update(at(10, [{ type: "penalty", penalty: "time5", offence: "trackLimits" }]));
  expect(lineFor(m).es).toMatch(/cinco segundos/i);
  expect(lineFor(m).es).toContain(m.slots.offence);
});

test("both drivers can acknowledge an order on the same tick without a lower priority interruption", () => {
  const ch = createDriverChannel();
  ch.order("requestPit", 1, 21, 6, "medium");
  ch.order("setErs", 3, 21, 6, "harvest");
  const msgs = ch.update(at(21, [{ type: "pass" }]));
  expect(msgs.map((m) => m.carId)).toEqual([1, 3]);
  expect(msgs.map((m) => m.topic)).toEqual(["pit", "strategy"]);
});

test("an unseen yellow never clears on air, a late arrival across the start line addresses the right car", () => {
  const ch = createDriverChannel();
  const yellow = { type: "yellow", s: 0.5, at: 5, until: 30, corner: 7 };
  expect(ch.update(at(5, [yellow]))).toHaveLength(0);
  expect(ch.update(at(30, [yellow]))).toHaveLength(0);
  const near = { ...yellow, s: 0.02, at: 31, until: 60 };
  expect(ch.update(at(45, [near], { focusId: 3 }))[0].carId).toBe(3);
  expect(ch.update(at(60, [near])).map((m) => m.topic)).toEqual(["yellow", "green"]);
});

test("the reply uses current tower timing and ignores lapped neighbours", () => {
  const answer = () => engineerAnswer({ answer: "behind" }, rows, rows[1], [{}, {}, { interval: 1.7 }]);
  expect(answer()).toMatch(/Sainz.*1[.,]7/);
  const lapped = rows.map((r, i) => ({ ...r, lapsDown: i === 2 ? 1 : 0 }));
  expect(engineerAnswer({ answer: "behind" }, lapped, lapped[1])).toBeNull();
});

test("a slow stop question gets an engineer answer exactly once, cancelled on retirement", () => {
  for (const retire of [true, false]) {
    const ch = createDriverChannel();
    let msg, time = 0;
    for (let i = 0; i < 5 && !msg?.answer; i++) {
      time += 40;
      msg = ch.update(at(time, [{ type: "pit", slow: true, stationary: 6.7 }])).at(-1);
    }
    expect(msg.answer).toBe("stopTime");
    const now = time + cfg.answerSec;
    if (retire) ch.update(at(time + 1, [{ type: "dnf", reason: "collision" }]));
    ch.update(at(now));
    const replies = ch.update(at(now + 1)).filter((m) => m.kind === "engineer-answer");
    expect(replies).toHaveLength(retire ? 0 : 1);
    expect(replies.map((reply) => radioLine(null, reply))).toEqual(retire ? [] : [expect.stringContaining("6.7")]);
  }
});
