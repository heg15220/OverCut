/** The life of a design (RF-DEV-02, RF-DEV-04, RF-HQ-02, RNF-05): squads, tests, phases, reports and what can still be changed. */

import { closeWeekend, createCareer, simulateWeekend } from "../career";
import { packContext } from "../sim/simTestKit";
import { cancelDesign, designOptions, designQuote, officeOf, overtimeDesign, reworkDesign, startDesign } from ".";
import { PROGRAMME, phasesOf, progressOf, reportOf } from "./programme";
import { substream } from "../../../overcutTrayectoria/engine/rng";

let context;
beforeAll(async () => { context = await packContext(); });
const start = (seed = "programme", year = 2016) => {
  const career = createCareer(context, { year, teamId: "williams", seed });
  career.finances.balance = 2e8;
  return career;
};
const race = (career) => { simulateWeekend(career); closeWeekend(career); };

it("a bigger group is faster and better, and takes more of the office", () => {
  const career = start();
  const [small, standard, large] = ["small", "standard", "large"].map((squad) => designQuote(career, { part: "floor", squad }));
  expect(small.rounds).toBeGreaterThanOrEqual(standard.rounds);
  expect(standard.rounds).toBeGreaterThanOrEqual(large.rounds);
  expect(large.expected.areas.aero).toBeGreaterThan(small.expected.areas.aero);
  const { capacity } = officeOf(career);
  let answer;
  for (let n = 0; n <= capacity; n += 1) answer = startDesign(career, { part: n % 2 ? "floor" : "suspension", squad: "small" });
  expect(answer.error).toBe("slots");
  expect(officeOf(career).used).toBe(capacity);
});

it("spends the tunnel and the CFD as the tests ask, only from 2021 (RF-DEV-04)", () => {
  const career = start("aero", 2024);
  const [cfd, tunnel] = ["cfd", "tunnel"].map((mix) => designQuote(career, { part: "floor", mix }).aeroCost);
  expect(cfd.windTunnelRuns).toBeLessThan(tunnel.windTunnelRuns);
  expect(cfd.cfdItems).toBeGreaterThan(tunnel.cfdItems);
  expect(designQuote(start(), { part: "floor", mix: "cfd" }).aeroCost).toBeNull();
});

it("runs through phases that add up, without a CFD before there was one", () => {
  ["floor", "gearbox"].forEach((part) => {
    const phases = phasesOf(part);
    expect(phases[0].from).toBe(0);
    expect(phases[phases.length - 1].to).toBeCloseTo(1);
  });
  expect(phasesOf("floor", { cfd: false }).map((phase) => phase.id)).not.toContain("cfd");
});

it("every report holds the truth inside its band, and the band narrows", () => {
  for (let n = 0; n < 200; n += 1) {
    const entry = { rounds: 5, roundsLeft: 4, mix: ["cfd", "balanced", "tunnel"][n % 3], truth: { failed: n % 5 === 0, factor: 0.5 + (n % 12) / 10 } };
    const early = reportOf({ entry, round: 1, stream: substream("r", n, 1) });
    const late = reportOf({ entry: { ...entry, roundsLeft: 1 }, round: 4, stream: substream("r", n, 4) });
    [early, late].forEach((report) => expect(report.low <= entry.truth.factor + 0.011 && report.high >= entry.truth.factor - 0.011).toBe(true));
    expect(late.high - late.low).toBeLessThan(early.high - early.low);
  }
});

it("tests again once with less risk, works overtime once and gives back what was not spent", () => {
  const career = start("change");
  const { design } = startDesign(career, { part: "chassis" });
  const id = design.id;
  expect(designOptions(career, id).rework.error).toBe("early");
  race(career);
  const entry = () => career.rd.designs.find((row) => row.id === id);
  expect(entry().reports).toHaveLength(1);
  const { failure, rounds } = entry();
  const progress = progressOf(entry());
  expect(reworkDesign(career, id).ok).toBe(true);
  expect(entry().failure).toBeCloseTo(failure * PROGRAMME.rework.failure, 2);
  expect(entry().rounds).toBe(rounds + 1);
  expect(progressOf(entry())).toBeLessThan(progress);
  expect(reworkDesign(career, id).error).toBe("used");
  const left = entry().roundsLeft;
  expect(overtimeDesign(career, id).ok).toBe(true);
  expect(entry().roundsLeft).toBe(left - 1);
  expect(overtimeDesign(career, id).error).toBe("used");
  const { balance } = career.finances;
  const { refund } = cancelDesign(career, id);
  expect(refund).toBeGreaterThan(0);
  expect(career.finances.balance).toBe(balance + refund);
  expect(officeOf(career).used).toBe(0);
});

it("is the same with the same seed and orders (RNF-05)", () => {
  const play = () => {
    const career = start("same");
    startDesign(career, { part: "floor", mix: "cfd", squad: "large" });
    for (let n = 0; n < 4; n += 1) race(career);
    return JSON.stringify([career.rd, career.world.teams.williams.parts]);
  };
  expect(play()).toBe(play());
});
