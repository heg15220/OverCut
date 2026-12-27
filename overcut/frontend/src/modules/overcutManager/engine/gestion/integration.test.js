/**
 * The management layer inside a career (GESTION-VIVA §5.2, §5.3, §5.5, §6.1, §12.1; RF-CAR-03, RF-INB-01/02/04, RNF-05,
 * RNF-06; DF-7, DF-15): the save, the two ways through the calendar, the full inbox, repeating a season and the border with
 * the race.
 */
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { fallbackBootstrap } from "../../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../../data/reference";
import balance from "../../data/balance/gestion.json";
import { MANAGER_VERSION, PHASES, closeWeekend, createCareer, createContext, entrantsFor, nextAction, openOffseason, seasonWorld, simulateWeekend, startWeekend, unresolvedEvents } from "../career";
import { availableOn } from "../availability";
import { resolveEvent } from "../events";
import { auditFinances } from "../finance";
import { addInbox } from "../inbox";
import { advanceInterval, currentInterval, needsAdvance, pendingDecision, shiftDay } from "../interval";
import { startNextSeason } from "../offseason";
import { loadSeasonPack, seasonPackYears } from "../packs/seasonPacks";
import { baseCalendar, baseGrid, basePoints, prepareCustomSeason } from "../customSeason";
import { validateCareer } from "../save";
import { endConversation, legalActs, openingOf, startConversation, submitAct } from "./acts";
import { dateOf } from "./clock";
import { validCondition } from "./conditions";
import { createTalker } from "./dialogue/talker";
import { textLine, templateLine } from "./dialogue/templates";
import { appendLine } from "./dialogue/transcript";
import { mattersOf } from "./matters";
import { activeObligations, promise } from "./obligations";
import { registerHook } from "./registry";
import { adjustRelation, castable } from "./relations";
import { ensureGestion, gestionProjection, sizeOf } from "./state";
import { chaosAdapter, clone, isolate, record, replay, scriptedAdapter } from "./testkit";

let context;
beforeAll(async () => {
  const loaded = await Promise.all([1977, 1980, 1994, 2005, 2012, 2024, 2025].map((when) => loadSeasonPack(when)));
  context = createContext(fallbackBootstrap, reference, Object.fromEntries(loaded.map(({ pack }) => [pack.year, pack])));
});
const fixture = (name) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, "__fixtures__", name))).toString("utf8"));
const start = (options = {}) => {
  const { teamId, custom, ...rest } = { year: 2024, managerName: "Test", seed: "join", ...options };
  // "created" is the clock on the wall, the one thing two equal games may differ in.
  return { ...createCareer(context, { ...rest, ...(custom ? { custom } : { teamId: teamId || "haas" }) }), created: "2026-01-01" };
};
/** A short season: the calendar's edges matter here, not its length. */
const short = (career, races = 5) => {
  career.world.races = career.world.races.slice(0, races);
  return career;
};
const own = { name: "Nova Racing", backer: "corporate", hq: "barcelona", country: "es" };
const driverOf = (career, index = 0) => `driver:${career.world.teams[career.teamId].drivers[index]}`;

let restore = null;
beforeEach(() => { restore = isolate(); });
afterEach(() => restore());

/** The answer nobody thinks about: the first option of whatever holds the calendar. */
const answerAll = (career) => {
  unresolvedEvents(career).forEach((item) => {
    if (item.kind === "event") resolveEvent(career, item.id, item.event.options[0]);
    else item.story.resolved = { option: "ok" };
  });
};
const race = (career, interactive) => {
  startWeekend(career);
  simulateWeekend(career);
  return closeWeekend(career, context, { interactive });
};
const walk = (career, days = null) => {
  for (let guard = 0; needsAdvance(career) && guard < 400; guard += 1) {
    advanceInterval(career, days ? shiftDay(career.interval.today, days) : undefined);
    answerAll(career);
  }
};
/** Season, winter and preseason, day by day or in one go. */
const year = (career, interactive, { days = null } = {}) => {
  if (interactive) walk(career, days);
  while (career.phase !== PHASES.REVIEW && !career.ended) {
    race(career, interactive);
    if (interactive) walk(career, days);
    else answerAll(career);
  }
  if (career.ended) return career;
  openOffseason(career, { interactive });
  if (interactive) walk(career, days);
  startNextSeason(context, career, { interactive });
  if (interactive) walk(career, days);
  delete career.interval;
  return career;
};

/** A director that writes milestones and changes something each time, so both paths can be compared for real. */
const fakeDirector = () => registerHook("beat", 50, (career, date) => {
  const g = career.gestion;
  g.arcs.quiet += 1;
  if (g.clock.tick % 2) return null;
  g.arcs.done.push({ arc: `arc-${g.clock.tick}`, y: career.year, path: "a" });
  return addInbox(career, { kind: "story", story: { arc: "test", cast: {}, resolved: null }, ...(date ? { date } : {}) });
});

describe("the save (§5.2, RNF-06)", () => {
  it.each(["save-v9-own.json.gz", "save-v9-real.json.gz"])("%s: a real v9 career migrates once and keeps what it had", (name) => {
    const old = fixture(name);
    expect(old.v).toBe(9);
    const career = validateCareer(clone(old));
    expect(career.v).toBe(MANAGER_VERSION);
    expect([career.finances.balance, career.board.confidence, career.world, career.market, career.season, career.promises]).toEqual([old.finances.balance, old.board.confidence, old.world, old.market, old.season, old.promises]);
    expect(career.staff.aero).toBeNull();
    expect(career.gestion).toMatchObject({ v: 1, obligations: [], deals: {}, mandate: null, clock: { tick: 0 } });
    if (career.ownTeam) expect(career.ownTeam).toMatchObject({ equity: [], rented: [] });
    const text = JSON.stringify(career);
    expect(JSON.stringify(validateCareer(JSON.parse(text)))).toBe(text);
    expect(auditFinances(career).ok).toBe(true);
    // And it goes on.
    if (needsAdvance(career)) walk(career);
    race(career, true);
    expect(career.gestion.clock.tick).toBe(1);
  });

  it("open talks keep the time they had, a role promise becomes an obligation and old trust a relation", () => {
    const career = start();
    race(career, false);
    const [one, two] = career.world.teams[career.teamId].drivers;
    career.market.talks["max-verstappen"] = { rounds: 1, untilRound: career.round + 2, ask: { salary: 1, years: 1, role: "equal", patience: 3 } };
    career.promises = [{ kind: "role", driverId: two, year: career.year }];
    career.paddock.memory[one] = { trust: 2, count: 1, year: career.year };
    career.finances.sponsors.push({ id: "old", name: "Old", perRace: 1000, until: career.year });
    delete career.gestion;
    delete career.staff.aero;
    career.v = 9;
    const { balance: cash } = career.finances;
    const loaded = validateCareer(clone(career));
    expect(loaded.market.talks["max-verstappen"]).toMatchObject({ untilTick: 2, untilRound: career.round + 2 });
    expect(loaded.gestion.obligations).toEqual([expect.objectContaining({ kind: "roleEqual", to: `driver:${two}`, held: 0, seen: 0, state: "active" })]);
    expect(loaded.gestion.relations[`driver:${one}`].t).toBe(50);
    expect(loaded.gestion.sponsors.old).toMatchObject({ q: 60, legacy: true });
    expect(loaded.promises).toEqual(career.promises);
    expect(loaded.finances.balance).toBe(cash);
  });

  it("a spectator has no layer, before or after a season", () => {
    const career = start({ spectator: true });
    expect(career.gestion).toBeUndefined();
    race(career, false);
    expect(validateCareer(clone(career)).gestion).toBeUndefined();
  });
});

describe("two ways through the calendar (§5.3)", () => {
  it.each([["a whole season with today's events", false, 24], ["with a director", true, 5]])("day by day and in one go give the same projection, %s", (name, director, races) => {
    if (director) fakeDirector();
    const direct = year(short(start(), races), false);
    const diary = short(start({ interactive: true }), races);
    expect(diary.interval).toMatchObject({ kind: "preseason", from: "2024-01-01" });
    year(diary, true, { days: 9 });
    expect(direct.gestion.clock).toEqual({ tick: 2 + races + 3 + 2, last: "2025:p2" });
    if (director) expect(direct.gestion.arcs.done.length).toBeGreaterThan(3);
    expect(gestionProjection(diary)).toEqual(gestionProjection(direct));
  });

  it("a diary walked in long or short steps, and saved every step, is the same", () => {
    fakeDirector();
    const long = year(short(start({ interactive: true }), 3), true);
    const steps = short(start({ interactive: true }), 3);
    let career = steps;
    const save = () => { career = validateCareer(clone(career)); };
    for (let guard = 0; guard < 600 && career.year === 2024; guard += 1) {
      if (needsAdvance(career)) {
        advanceInterval(career, shiftDay(career.interval.today, 5));
        answerAll(career);
      } else if (career.phase === PHASES.REVIEW) openOffseason(career, { interactive: true });
      else if (career.phase === PHASES.OFFSEASON) startNextSeason(context, career, { interactive: true });
      else race(career, true);
      save();
    }
    while (needsAdvance(career)) {
      advanceInterval(career, shiftDay(career.interval.today, 5));
      answerAll(career);
      save();
    }
    delete career.interval;
    expect(gestionProjection(career)).toEqual(gestionProjection(validateCareer(clone(long))));
  });

  it("the winter stops for a decision, blocks the next season on the button and asks again after loading", () => {
    fakeDirector();
    const career = short(start({ interactive: true }), 2);
    walk(career);
    while (career.phase !== PHASES.REVIEW) { race(career, true); walk(career); }
    openOffseason(career, { interactive: true });
    expect(currentInterval(career)).toMatchObject({ kind: "winter", until: "2024-12-31" });
    expect(nextAction(career)).toMatchObject({ kind: "calendar", race: null, interval: "winter" });
    for (let guard = 0; !pendingDecision(career) && guard < 10; guard += 1) advanceInterval(career);
    const [stop] = advanceInterval(career);
    expect(stop).toEqual({ kind: "story", id: pendingDecision(career).id });
    const loaded = validateCareer(clone(career));
    expect(advanceInterval(loaded)).toEqual([stop]);
    expect(loaded.interval.today).toBe(career.interval.today);
    answerAll(loaded);
    walk(loaded);
    expect(nextAction(loaded).kind).toBe("new-season");
    expect(dateOf(loaded)).toBe("2024-12-31");
  });

  it("without asking for the diary nothing opens, and a first race on 9 January still has its two steps", () => {
    const career = short(start(), 2);
    expect(career.interval).toBeUndefined();
    while (career.phase !== PHASES.REVIEW) race(career, false);
    expect(nextAction(openOffseason(career)).kind).toBe("new-season");
    const early = start({ year: 1977, teamId: "ferrari", interactive: true });
    expect(early.world.races[0].date < "1977-01-11").toBe(true);
    expect(early.gestion.clock).toEqual({ tick: 2, last: "1977:p2" });
    expect(early.interval.ticks).toEqual(["1977-01-01", "1977-01-01"]);
    const club = start({ interactive: true, year: 1977, teamId: "ferrari", seed: "club" });
    walk(club);
    expect(nextAction(club).kind).toBe("race");
  });

  it("messages, serial numbers and what was said move nothing", () => {
    fakeDirector();
    const plain = short(start({ seed: "keys" }), 4);
    const noisy = short(start({ seed: "keys" }), 4);
    for (let i = 0; i < 5; i += 1) addInbox(noisy, { kind: "news", text: `extra ${i}` });
    noisy.serial.inbox = (noisy.serial.inbox || 0) + 500;
    noisy.gestion.talk = { "driver_talk:x:1": [{ n: 1, who: "me", by: "text", text: "hola", slots: {}, act: "thank", lang: "es" }] };
    [plain, noisy].forEach((career) => year(career, false));
    expect(gestionProjection(noisy)).toEqual(gestionProjection(plain));
  });
});

describe("the inbox (DF-15)", () => {
  it("an open story survives 130 messages, stops the calendar and counts as pending", () => {
    const career = start({ interactive: true });
    const id = addInbox(career, { kind: "story", story: { arc: "contract-year", cast: { driver: driverOf(career) }, resolved: null } });
    career.interval.decision = id;
    for (let i = 0; i < 130; i += 1) addInbox(career, { kind: "news", text: "x" });
    expect(career.inbox.length).toBeLessThanOrEqual(121);
    expect(career.inbox.some((item) => item.id === id)).toBe(true);
    expect(pendingDecision(career)?.id).toBe(id);
    expect(unresolvedEvents(career).map((item) => item.id)).toContain(id);
    expect(advanceInterval(career)).toEqual([{ kind: "story", id }]);
    expect(startWeekend(career)).toBeNull();
    expect(mattersOf(career)[0]).toMatchObject({ kind: "story", from: driverOf(career) });
    career.inbox.find((item) => item.id === id).story.resolved = { option: "x" };
    expect(pendingDecision(career)).toBeFalsy();
    expect(unresolvedEvents(career)).toHaveLength(0);
  });
});

describe("changing teams (DF-7)", () => {
  it("what was signed stays with the old team; what people think travels", () => {
    const career = short(start({ seed: "move" }), 2);
    const known = driverOf(career);
    while (career.phase !== PHASES.REVIEW) race(career, false);
    career.finances.sponsors.push({ id: "deal-1", name: "Northline", perRace: 100000, until: career.year + 3, tier: "title" });
    ensureGestion(career);
    adjustRelation(career, known, { trust: 30, kind: "kept" });
    promise(career, { kind: "freeToTalk", to: known });
    career.gestion.clauses[known] = [{ id: "autonomy", cond: { measure: "wins", op: ">=", value: 1, window: { kind: "season-end" } }, paid: 0, state: "active" }];
    const { t } = career.gestion.relations[known];
    openOffseason(career);
    startNextSeason(context, career, { teamId: "williams" });
    expect(career.teamId).toBe("williams");
    expect(career.finances.sponsors.some((deal) => deal.id === "deal-1")).toBe(false);
    expect([career.gestion.clauses, career.gestion.deals, career.gestion.mandate, activeObligations(career)]).toEqual([{}, {}, null, []]);
    expect(career.gestion.relations[known].t).toBeCloseTo(t, 6);
    expect(Object.values(career.staff).filter(Boolean).every((person) => person.contract?.until > career.year - 1)).toBe(true);
    expect(auditFinances(career).ok).toBe(true);
  });
});

describe("determinism and repetition (RNF-05, RF-SIM-15)", () => {
  const YEARS = [1980, 1994, 2005, 2012, 2024];
  const teamOf = { 1980: "ferrari", 1994: "williams", 2005: "sauber", 2012: "sauber", 2024: "haas" };
  const script = (career) => {
    const { convId } = startConversation(career, { type: "driver_talk", actor: driverOf(career) });
    submitAct(career, convId, { act: "ask", topic: "mood" });
    const made = legalActs(career, convId).find((entry) => entry.act === "promise");
    if (made) submitAct(career, convId, { act: "promise", terms: { ...(made.terms.years ? { years: 1 } : {}), ...(made.terms.clauses ? { clauses: [{ id: made.terms.clauses[0], params: {} }] } : {}) } });
    endConversation(career, convId);
    race(career, false);
    answerAll(career);
  };

  it("the same seed and the same acts give the same bytes, saving and loading after every step", () => {
    YEARS.forEach((when) => ["real", "own"].forEach((mode) => [1, 2, 3, 4, 5].forEach((seed) => {
      const options = { year: when, seed: `d${seed}`, ...(mode === "own" ? { custom: own, teamId: undefined } : { teamId: teamOf[when] }) };
      let one;
      try {
        one = start(options);
      } catch (error) {
        throw new Error(`${when} ${mode}: ${error.message}`);
      }
      let two = start(options);
      const rounds = seed === 1 ? 2 : 1;
      for (let round = 0; round < rounds; round += 1) {
        script(one);
        two = validateCareer(clone(two));
        script(two);
        two = validateCareer(clone(two));
        expect(auditFinances(one).ok).toBe(true);
      }
      expect([when, mode, seed, JSON.stringify(two) === JSON.stringify(validateCareer(clone(one)))]).toEqual([when, mode, seed, true]);
    })));
  });

  it("a season written down outside the career plays again the same, winter and preseason included (§5.5)", () => {
    fakeDirector();
    const first = short(start({ seed: "again" }), 4);
    const from = clone(first);
    const api = {
      race: (career) => race(career, false), answer: answerAll, offseason: (career) => openOffseason(career), next: (career) => startNextSeason(context, career),
      talk: (career, type, actor) => startConversation(career, { type, actor }), act: (career, id, act) => submitAct(career, id, act), end: endConversation, say: (career, id, text) => appendLine(career, id, textLine(text)),
    };
    const { api: played, list } = record(api);
    for (let round = 0; round < 4; round += 1) {
      const actor = driverOf(first, round % 2);
      const { convId } = played.talk(first, "driver_talk", actor);
      played.say(first, convId, "Cuéntame.");
      const promises = legalActs(first, convId).find((entry) => entry.act === "promise");
      if (promises?.terms.clauses) played.act(first, convId, { act: "promise", terms: { clauses: [{ id: promises.terms.clauses[0], params: {} }] } });
      played.act(first, convId, { act: "ask", topic: "car" });
      played.end(first, convId);
      played.race(first);
      played.answer(first);
    }
    played.offseason(first);
    played.next(first);
    expect(list.length).toBeGreaterThan(20);
    expect(list[0]).toMatchObject({ step: "2024:p2", name: "talk" });
    expect(gestionProjection(replay(from, list, api))).toEqual(gestionProjection(first));
  });

  it("the model does not matter: templates, a mad one or a good one, the same clicks give the same career (§12.1)", async () => {
    const play = async (adapter) => {
      const career = short(start({ seed: "model" }), 3);
      const talker = createTalker({ adapter });
      for (let round = 0; round < 3; round += 1) {
        const { convId } = startConversation(career, { type: "driver_talk", actor: driverOf(career) });
        appendLine(career, convId, templateLine(career, convId, openingOf(career, convId)));
        // What the model understood is shown and thrown away: the player clicks his own.
        await talker.interpret(career, convId, "¿Cómo ves el coche?");
        for (const act of [{ act: "ask", topic: "car" }, { act: "ask", topic: "mood" }]) {
          const answer = submitAct(career, convId, act);
          (await talker.phrase(career, convId, answer)).forEach((line) => appendLine(career, convId, line));
        }
        endConversation(career, convId);
        race(career, false);
        answerAll(career);
      }
      return gestionProjection(career);
    };
    const plain = await play(undefined);
    expect(await play(chaosAdapter("two"))).toEqual(plain);
    expect(await play(scriptedAdapter({ answers: { "¿Cómo ves el coche?": { acts: [{ a: "ask", t: "car", q: "¿Cómo ves el coche?" }] } }, lines: ["Trabajamos en el coche y se nota."] }))).toEqual(plain);
  });
});

describe("the years (RF-HIS-00, §12.1)", () => {
  it("in the 51 seasons nobody who could not see out the next one is cast, and no reason is given; no rule out of its year", async () => {
    const loaded = await Promise.all(seasonPackYears().map((when) => loadSeasonPack(when)));
    const all = createContext(fallbackBootstrap, reference, Object.fromEntries(loaded.map(({ pack }) => [pack.year, pack])));
    let refused = 0;
    seasonPackYears().forEach((when) => {
      const world = seasonWorld(all, when, "cast");
      const career = { v: MANAGER_VERSION, seed: "cast", year: when, round: 0, phase: "ready", mode: "strict", teamId: Object.keys(world.teams)[0], world, market: { talks: {}, signed: {} }, staff: {}, finances: { balance: 1 }, inbox: [], serial: {}, flags: {} };
      ensureGestion(career);
      Object.values(world.drivers).filter((driver) => !availableOn(driver, `${when + 1}-12-31`)).forEach((driver) => {
        refused += 1;
        expect([when, driver.id, castable(career, `driver:${driver.id}`)]).toEqual([when, driver.id, false]);
        expect(startConversation(career, { type: "driver_talk", actor: `driver:${driver.id}` })).toEqual({ error: "closed" });
      });
      const clause = { measure: "activationDays", op: ">=", value: 1, subject: null, window: { kind: "season-end" } };
      expect([when, validCondition(clause, when)]).toEqual([when, when >= balance.measureYears.activationDays]);
    });
    expect(refused).toBeGreaterThan(5);
  }, 60000);
});

describe("borders and cost", () => {
  it("the race gets the same grid with or without the layer (§12.1)", () => {
    const career = start({ seed: "grid" });
    race(career, false);
    const bare = clone(career);
    delete bare.gestion;
    expect(JSON.stringify(entrantsFor(bare))).toBe(JSON.stringify(entrantsFor(career)));
    adjustRelation(career, driverOf(career), { trust: -60, kind: "broken", grave: true });
    promise(career, { kind: "seatNext", to: driverOf(career) });
    expect(JSON.stringify(entrantsFor(career))).toBe(JSON.stringify(entrantsFor(bare)));
  });

  it("a short season on the direct path opens no conversation and takes one step per race", () => {
    const career = short(start({ seed: "bare" }), 3);
    const { convs } = career.gestion;
    expect(convs).toEqual({});
    while (career.phase !== PHASES.REVIEW) race(career, false);
    expect(career.season.results).toHaveLength(3);
    expect(career.gestion.clock.last).toBe("2024:r3");
  });

  it("a custom championship (RF-CAR-02) plays to its end with the clock and without market, history or stories", async () => {
    const world = seasonWorld(context, 2024, "cup");
    const grid = baseGrid(world);
    const personalized = await prepareCustomSeason(context, { name: "Cup", seed: "cup", world, grid, calendar: baseCalendar(world).slice(0, 3), points: basePoints(world), teamId: grid[0].id });
    const career = createCareer(context, { year: 2024, seed: "cup", teamId: grid[0].id, personalized });
    expect(career.customSeason.name).toBe("Cup");
    while (career.phase !== PHASES.REVIEW && !career.ended) {
      const { convId } = startConversation(career, { type: "driver_talk", actor: driverOf(career) });
      expect(submitAct(career, convId, { act: "small_talk" })[0].facts.some((entry) => entry.kind === "history_note")).toBe(false);
      endConversation(career, convId);
      race(career, false);
    }
    expect(career.season.results).toHaveLength(3);
    expect(career.gestion.clock.last).toBe("2024:r3");
    expect(career.inbox.filter((item) => ["event", "story", "history", "market-open"].includes(item.kind))).toEqual([]);
    expect(validateCareer(JSON.parse(JSON.stringify(career))).gestion).toEqual(career.gestion);
  });

  it("a career whose layer is missing runs the same races and gets a clean one", () => {
    const career = short(start({ seed: "bare" }), 3);
    const bare = clone(career);
    delete bare.gestion;
    race(career, false);
    race(bare, false);
    expect(bare.season.results).toEqual(career.season.results);
    expect(validateCareer(JSON.parse(JSON.stringify({ ...bare, v: 9 }))).gestion.clock).toMatchObject({ last: "2024:r1" });
  });

  it("on the offline world a season with one talk per race stays under 304 KiB, 376 with every talk full, and the engine's lists under 64 (§5.4)", () => {
    // Measured as manager.test.js does, on the offline world: a real pack weighs more by itself.
    const career = createCareer(createContext(fallbackBootstrap, reference), { year: 2024, teamId: "haas-f1-team", managerName: "Test", seed: "size" });
    let worst = 0;
    const times = [];
    const desk = [];
    while (career.phase !== PHASES.REVIEW && !career.ended) {
      startWeekend(career);
      simulateWeekend(career);
      const { convId } = startConversation(career, { type: "driver_talk", actor: driverOf(career) });
      const from = performance.now();
      submitAct(career, convId, { act: "ask", topic: "car" });
      times.push(performance.now() - from);
      endConversation(career, convId);
      closeWeekend(career);
      const seen = performance.now();
      mattersOf(career);
      desk.push(performance.now() - seen);
      answerAll(career);
      const { talk, log, ...engine } = career.gestion;
      worst = Math.max(worst, sizeOf(engine));
    }
    const p95 = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length * 0.95) - 1];
    expect(sizeOf(career)).toBeLessThan(304 * 1024);
    for (let i = 0; i < 40; i += 1) {
      const { convId } = startConversation(career, { type: "driver_talk", actor: driverOf(career, i % 2) });
      for (let n = 0; n < 24; n += 1) appendLine(career, convId, textLine("a".repeat(400)));
      submitAct(career, convId, { act: "ask", topic: "mood" });
      endConversation(career, convId);
      career.gestion.clock.tick += 1;
    }
    expect(sizeOf(career)).toBeLessThan(376 * 1024);
    expect(worst).toBeLessThan(balance.limits.engineBytes);
    expect(p95(times)).toBeLessThan(20);
    expect(p95(desk)).toBeLessThan(4);
  });
});
