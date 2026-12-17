// RF-CAR-03/05, RF-STF-04/06/08, RF-DEV-01/04, RF-HQ-01/02, RF-SIM-15, RNF-05..08, §7.2.
import Ajv from "ajv";
import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../data/reference";
import balance from "../data/balance/paddock.json";
import schema from "./packs/schema/paddock.schema.json";
import { createCareer, createContext, simulateWeekend, closeWeekend, entrantsFor, PHASES } from "./career";
import { advancePaddock, askPaddock, engineeringReport, suggestedDesign } from "./paddock";
import { ACADEMY, advanceAcademy, assignScout, trainJunior, eligibleYear, scoutingCost } from "./academy";
import { askingTerms, makeOffer, setRole, signDriver, swapWithReserve } from "./market";
import { logPaddock } from "./paddockLog";
import { settlePromises } from "./events";
import { conversation } from "../components/paddockTexts";
import { startDesign } from "./development";
import { auditFinances } from "./finance";
import { validateCareer } from "./save";
import { openSeasonMarket, startNextSeason } from "./offseason";
import { loadSeasonPack } from "./packs/seasonPacks";

let context;
beforeAll(async () => {
  const packs = await Promise.all([1988, 2012, 2024, 2025].map(y => loadSeasonPack(y)));
  context = createContext(fallbackBootstrap, reference, Object.fromEntries(packs.map(({ pack }) => [pack.year, pack])));
});
const create = (seed = "conversation", year = 2024, mode = "free") => createCareer(context, { year, seed, mode, teamId: "ferrari" });
const clone = c => validateCareer(JSON.parse(JSON.stringify(c)));
const junior = c => Object.values(c.world.drivers).find(d => d.status === "junior" && d.age >= 17);
const train = (c, id) => {
  expect(assignScout(c, id, 0).ok).toBe(true);
  for (let i = 0; i < ACADEMY.observations; i++) {
    c.round++;
    advancePaddock(c, { rows: [] });
  }
  expect(trainJunior(c, id, "pace").ok).toBe(true);
};

it("RNF-07 validates the tuning data", () => {
  expect(new Ajv({ strict: true }).validate(schema, balance)).toBe(true);
});

it("RF-STF-08 keeps a seated driver's bootstrap alias out of the scouting pool", () => {
  const c = create();
  expect(Object.values(c.world.drivers).filter(d => d.name.startsWith("Carlos Sainz"))).toHaveLength(1);
});

it("RNF-05/06 reproduces policies, observations, strategy and saves across a real weekend", () => {
  const one = create();
  const other = create("another");
  expect(one.paddock.teams).not.toEqual(other.paddock.teams);
  const run = c => {
    askPaddock(c, c.teamId, "resources");
    assignScout(c, junior(c).id, 0);
    simulateWeekend(c);
    closeWeekend(c);
    return JSON.stringify({ state: c.paddock, cars: Object.values(c.world.teams).map(t => t.car) });
  };
  const expected = run(clone(one));
  expect(run(one)).toBe(expected);
  expect(run(create())).toBe(expected);
  const policy = one.paddock.teams.mclaren;
  expect(policy.visits[policy.last.area]).toBe(1);
  expect(Number.isFinite(policy.estimates[policy.last.area])).toBe(true);
  expect(one.paddock.academy.reports[junior(one).id].visits).toBe(1);
  advancePaddock(one, { rows: [] });
  expect(one.paddock.academy.reports[junior(one).id].visits).toBe(1);
});

it("RNF-06 migrates v6 mid-season without replaying old races, design spending or deals", () => {
  const c = create();
  c.v = 6;
  c.round = 5;
  delete c.paddock;
  const migrated = clone(c);
  expect(migrated.paddock).toMatchObject({ round: 5, contacts: [], history: [] });
  expect(migrated.market).toEqual(c.market);
  expect(migrated.finances.balance).toBe(c.finances.balance);
  expect(clone(migrated)).toEqual(migrated);
});

it("RF-STF-04 separates rumours, verification, introductions, negotiations and signed deals", () => {
  const c = create();
  const [teamId, policy] = Object.entries(c.paddock.teams).find(([, x]) => x.lead);
  expect(policy.lead.stage).toBe("rumour");
  expect(askPaddock(c, teamId, "verify").ok).toBe(true);
  expect(askPaddock(c, teamId, "verify").error).toBe("busy");
  const d = junior(c);
  const initial = askingTerms(c, d);
  expect(askPaddock(c, c.teamId, "agent", d.id).ok).toBe(true);
  const ask = askingTerms(c, d);
  expect(ask.interest).toBeGreaterThanOrEqual(initial.interest);
  expect(askPaddock(c, teamId, "agent", d.id).error).toBe("busy");
  const offer = { salary: ask.salary * 1.4, role: ask.role, years: ask.years, start: "next" };
  expect(makeOffer(c, d.id, offer).status).toBe("accepted");
  expect(c.paddock.history[0].topic).toBe("offer");
  expect(c.market.signed[d.id]).toBeUndefined();
  expect(signDriver(c, d.id, { seat: "reserve" }).ok).toBe(true);
  expect(c.paddock.history[0]).toMatchObject({ topic: "signed", driverId: d.id });
  c.round = c.world.races.length;
  openSeasonMarket(context, c);
  expect(c.market.precontracts[d.id]).toBeUndefined();
  expect(Object.values(c.paddock.teams).some(x => x.lead)).toBe(false);
  const old = JSON.stringify(c.paddock);
  openSeasonMarket(context, c);
  expect(JSON.stringify(c.paddock)).toBe(old);
  c.phase = PHASES.OFFSEASON;
  startNextSeason(context, c);
  const team = c.world.teams[c.teamId];
  expect(team.reserve).toBe(d.id);
  expect(c.paddock.memory[d.id].deal.year).toBe(2024);
  expect(swapWithReserve(c, team.drivers[0]).ok).toBe(true);
  expect(team.drivers).toContain(d.id);
  expect(Object.values(c.world.teams).flatMap(t => t.drivers).filter(id => id === d.id)).toHaveLength(1);
});

it("RF-STF-08 narrows reports, charges once, develops the selected skill and preserves a free-mode prospect over winter", () => {
  const c = create();
  const d = junior(c);
  const cash = c.finances.balance;
  expect(assignScout(c, d.id, 0).ok).toBe(true);
  expect(assignScout(c, d.id, 1).error).toBe("busy");
  expect(trainJunior(c, d.id, "pace").error).toBe("invalid");
  let spread = Infinity;
  for (let i = 1; i <= ACADEMY.observations; i++) {
    c.round = i;
    advanceAcademy(c);
    const r = c.paddock.academy.reports[d.id];
    expect(r.high - r.low).toBeLessThanOrEqual(spread);
    spread = r.high - r.low;
    expect(r.low).toBeLessThanOrEqual(Math.round(d.talent));
    expect(r.high).toBeGreaterThanOrEqual(Math.round(d.talent));
  }
  expect(spread).toBe(0);
  expect(d.scouted).toBe(true);
  expect(trainJunior(c, d.id, "pace").ok).toBe(true);
  expect(trainJunior(c, d.id, "wet").ok).toBe(true);
  expect(c.finances.balance).toBe(cash - scoutingCost(c) - scoutingCost(c, true));
  expect(auditFinances(c).ok).toBe(true);
  const before = d.skills.adaptability;
  advanceAcademy(c);
  expect(d.skills.adaptability).toBeGreaterThan(before);
  c.round = c.world.races.length;
  openSeasonMarket(context, c);
  startNextSeason(context, c);
  expect(c.paddock.academy.members[d.id]).toMatchObject({ focus: "wet", sessions: 1 });
  expect(c.world.drivers[d.id].teamId).toBeNull();
});

it("RF-STF-06 prevents a junior debuting early, even after an accepted offer", () => {
  const c = create("academy", 2012, "strict");
  const d = Object.values(c.world.drivers).find(x => x.status === "junior" && x.debutYear > c.year + 1);
  expect(eligibleYear(c, d)).toBeGreaterThan(c.year + 1);
  train(c, d.id);
  const ask = askingTerms(c, d);
  makeOffer(c, d.id, { salary: ask.salary * 1.5, role: ask.role, years: ask.years, start: "next" });
  expect(signDriver(c, d.id, { seat: "reserve" }).error).toBe("early");
});

it("RF-DEV-04 / RF-HQ-01 reports both cars, era-specific CFD and exact ATR charges", () => {
  const c = create();
  const old = create("early", 1988);
  expect(engineeringReport(old, old.teamId)).toMatchObject({ aero: { active: false }, cfd: null });
  const first = engineeringReport(c, c.teamId);
  expect(first.seats).toHaveLength(2);
  expect(first.cfd).toBeGreaterThan(0);
  const q = suggestedDesign(c, "aero");
  expect(startDesign(c, { part: q.part }).ok).toBe(true);
  expect(askPaddock(c, c.teamId, "factory").ok).toBe(true);
  expect(c.paddock.history[0].project.part).toBe(q.part);
  const after = engineeringReport(c, c.teamId).aero;
  expect(after.left.windTunnelRuns).toBe(first.aero.left.windTunnelRuns - q.aeroCost.windTunnelRuns);
  expect(after.left.cfdItems).toBe(first.aero.left.cfdItems - q.aeroCost.cfdItems);
});

it("RF-STF-08 assigns distinct rival trainees and only one coaching session per GP", () => {
  const c = create();
  for (let i = 0; i < ACADEMY.observations; i++) {
    c.round++;
    advancePaddock(c, { rows: [] });
  }
  const prospects = Object.values(c.paddock.teams).map(t => t.prospect).filter(Boolean);
  expect(prospects.length).toBeGreaterThan(0);
  expect(new Set(prospects.map(x => x.driverId)).size).toBe(prospects.length);
  expect(prospects.every(x => x.sessions === 1)).toBe(true);
});

it("RF-STF-04 opens and records the AI market on the calendar without visiting Market", () => {
  const c = create("calendar");
  c.world.races = c.world.races.slice(0, 3);
  for (let i = 0; i < 2; i++) {
    simulateWeekend(c);
    closeWeekend(c, context);
  }
  expect(c.market.ai).toMatchObject({ year: 2025, opened: 2 });
  for (const [id, deal] of Object.entries(c.market.precontracts)) {
    expect(c.paddock.history.some(e => e.topic === "signed" && e.teamId === deal.teamId && e.driverId === id)).toBe(true);
  }
});

it("RF-STF-04/08 a scouted junior can train, sign as reserve, reload and race", () => {
  let c = create("graduate");
  const id = Object.values(c.world.drivers).find(d => d.status === "junior" && d.age >= 18).id;
  assignScout(c, id, 0);
  for (let i = 0; i < ACADEMY.observations; i++) {
    simulateWeekend(c);
    closeWeekend(c, context);
  }
  c = clone(c);
  expect(trainJunior(c, id, "racecraft").ok).toBe(true);
  simulateWeekend(c);
  closeWeekend(c, context);
  expect(c.paddock.academy.members[id].sessions).toBe(1);
  const ask = askingTerms(c, c.world.drivers[id]);
  expect(makeOffer(c, id, { salary: ask.salary * 1.25, years: 1, role: ask.role, start: "now" }).status).toBe("accepted");
  expect(signDriver(c, id, { start: "now", seat: "reserve" }).ok).toBe(true);
  c = clone(c);
  expect(c.paddock.academy.members[id]).toBeUndefined();
  expect(swapWithReserve(c, c.world.teams[c.teamId].drivers[1]).ok).toBe(true);
  expect(entrantsFor(c).filter(e => e.id === id)).toHaveLength(1);
  simulateWeekend(c);
  expect(c.weekend.result.rows.some(row => row.driverId === id)).toBe(true);
});

it.each([true, false])("RF-STF-04 settles a role commitment once and remembers it after reload, fulfilled=%s", kept => {
  const c = create();
  const id = c.world.teams[c.teamId].drivers[0];
  setRole(c, id, "second");
  expect(askPaddock(c, c.teamId, "promise", id).ok).toBe(true);
  expect(askPaddock(c, c.teamId, "promise", id).error).toBe("closed");
  expect(askPaddock(c, c.teamId, "debrief", id).ok).toBe(true);
  expect(c.paddock.history[0]).toMatchObject({ intent: "concern", pending: true });
  if (kept) setRole(c, id, "equal");
  const other = clone(c);
  settlePromises(other);
  settlePromises(other);
  const intent = kept ? "kept" : "broken";
  expect(other.paddock.history.filter(e => e.intent === intent)).toHaveLength(1);
  expect(other.paddock.memory[id].trust).toBe(balance.dialogue[intent]);
  for (let i = 0; i < balance.market.history; i++) askPaddock(other, other.teamId, "resources");
  expect(other.paddock.history.some(e => e.intent === intent)).toBe(false);
  expect(clone(other).paddock.memory[id].promise).toEqual({ intent, year: other.year });
});

it("RF-STF-04 replaces obsolete counters and preserves the agreed terms until signature", () => {
  const c = create();
  const d = c.world.drivers[c.world.teams[c.teamId].drivers[0]];
  askPaddock(c, c.teamId, "agent", d.id);
  const terms = askingTerms(c, d);
  askPaddock(c, c.teamId, "role", d.id);
  expect(c.paddock.history[0].role).not.toBe(terms.role);
  const bid = { salary: terms.salary * 0.45, years: terms.years, role: terms.role };
  expect(makeOffer(c, d.id, bid).status).toBe("counter");
  const agreed = clone(c);
  expect(makeOffer(c, d.id, { salary: 1, years: 1, role: "second" }).status).toBe("rejected");
  expect(c.market.talks[d.id].counter).toBeUndefined();
  bid.salary = terms.salary * 1.35;
  expect(makeOffer(agreed, d.id, bid).status).toBe("accepted");
  agreed.round++;
  advancePaddock(agreed, { rows: [] });
  askPaddock(agreed, agreed.teamId, "agent", d.id);
  expect(agreed.paddock.history[0]).toMatchObject({ intent: "accepted", salary: bid.salary });
  expect(agreed.market.signed[d.id]).toBeUndefined();
});

it("RNF-05/06 never upgrades an unsupported fact to a signing or rewrites old conversations", () => {
  const c = create();
  const d = junior(c);
  const entry = { teamId: c.teamId, driverId: d.id, until: c.year + 2 };
  for (const topic of ["signed", "renew", "report", "kept", "promise", "unknown"]) {
    expect(logPaddock(c, { ...entry, topic })).toBe(false);
  }
  expect(c.paddock.history).toHaveLength(0);
  expect(conversation(c, { ...entry, topic: "unknown" })[2]).toMatch(/unverified|sin verificar/i);
  askPaddock(c, c.teamId, "agent", d.id);
  const original = conversation(c, c.paddock.history[0]);
  const changed = clone(c);
  changed.world.drivers[d.id].name = "New name";
  expect(conversation(changed, changed.paddock.history[0])).toEqual(original);
  const repeated = Array.from({ length: 10 }, () => {
    askPaddock(c, c.teamId, "resources");
    askPaddock(changed, c.teamId, "resources");
    expect(c.paddock.history[0].line).toBe(changed.paddock.history[0].line);
    return conversation(c, c.paddock.history[0])[2];
  });
  repeated.slice(2).forEach((line, i) => expect(repeated.slice(i, i + 2)).not.toContain(line));
});
