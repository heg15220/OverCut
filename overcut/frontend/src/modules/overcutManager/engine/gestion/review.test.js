/**
 * What an independent review of the management layer found, each case as it was found (GESTION-VIVA §5.4, §6, §7.7, §8.3,
 * §8.4, §12.1; RF-HIS-00, RF-INB-04, RF-STF-04/05, RNF-05/06/07; DF-16): real packs, whole seasons and the text of a player.
 */
import { fallbackBootstrap } from "../../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../../data/reference";
import balance from "../../data/balance/gestion.json";
import { createCareer, createContext, closeWeekend, seasonWorld, simulateWeekend, startWeekend, unresolvedEvents } from "../career";
import { availableOn } from "../availability";
import { resolveEvent } from "../events";
import { isAbsent, seasonEvents } from "../history";
import { askingTerms, makeOffer } from "../market";
import { loadSeasonPack, seasonPackYears } from "../packs/seasonPacks";
import { validateCareer } from "../save";
import { emptySeason } from "../standings";
import { endConversation, factsFor, legalActs, normalizeAct, openingOf, startConversation, submitAct } from "./acts";
import { nowTick } from "./clock";
import { closeDeal, openDeal, talkTicksLeft } from "./deals";
import { chatFacts } from "./dialogue/chatFacts";
import { guard } from "./dialogue/guard";
import { readDeadline, readFragment } from "./dialogue/parse";
import { createTalker } from "./dialogue/talker";
import { appendLine } from "./dialogue/transcript";
import { templateLine, textLine } from "./dialogue/templates";
import { gestionWinterTick } from "./index";
import { mattersOf } from "./matters";
import { promise, renegotiate, syncRolePromises, ticksLeft } from "./obligations";
import { relationOf } from "./relations";
import { ensureGestion, sizeOf } from "./state";
import { actorFor, clone, fakeParty, isolate, registerFakes, scriptedAdapter } from "./testkit";
import { registerParty } from "./registry";

let context;
let base;
const driverOf = (career, index = 0) => `driver:${career.world.teams[career.teamId].drivers[index]}`;
const talkTo = (career, ref = driverOf(career)) => startConversation(career, { type: "driver_talk", actor: ref }).convId;
const answerAll = (career) => unresolvedEvents(career).forEach((item) => {
  if (item.kind === "event") resolveEvent(career, item.id, item.event.options[0]);
  else item.story.resolved = { option: "ok" };
});
const race = (career) => {
  startWeekend(career);
  simulateWeekend(career);
  closeWeekend(career, context);
  // The board's patience is not what is being tested.
  career.ended = null;
  career.board.confidence = Math.max(career.board.confidence, 50);
  answerAll(career);
};
const fresh = () => clone(base);

beforeAll(async () => {
  const loaded = await Promise.all([1994, 2021, 2022, 2024, 2025].map((when) => loadSeasonPack(when)));
  context = createContext(fallbackBootstrap, reference, Object.fromEntries(loaded.map(({ pack }) => [pack.year, pack])));
  base = createCareer(context, { year: 2024, teamId: "haas", managerName: "Test", seed: "review" });
  race(base);
}, 60000);

let restore = null;
beforeEach(() => { restore = isolate(); });
afterEach(() => restore());

describe("small talk over the 51 seasons (RF-HIS-00, §7.7)", () => {
  const stub = (all, when) => {
    const world = seasonWorld(all, when, "chat");
    const career = { v: 1, seed: "chat", year: when, round: 0, phase: "ready", mode: "strict", teamId: Object.keys(world.teams)[0], world, season: emptySeason(when), board: {}, market: { talks: {}, signed: {} }, staff: {}, finances: { balance: 1 }, inbox: [], serial: {}, flags: {} };
    ensureGestion(career);
    return career;
  };
  let all;
  beforeAll(async () => {
    const loaded = await Promise.all(seasonPackYears().map((when) => loadSeasonPack(when)));
    all = createContext(fallbackBootstrap, reference, Object.fromEntries(loaded.map(({ pack }) => [pack.year, pack])));
  }, 60000);

  it("names as racing only somebody who is alive, available and entered on every date of every season", () => {
    let named = 0;
    const silent = new Set();
    expect(seasonPackYears()).toHaveLength(51);
    seasonPackYears().forEach((when) => {
      const career = stub(all, when);
      const [me] = career.world.teams[career.teamId].drivers;
      const others = Object.values(career.world.drivers).filter((driver) => driver.id !== me);
      const row = (driverId, teamId, points) => ({ driverId, name: career.world.drivers[driverId].name, teamId, points: [points], wins: 0, podiums: 0, best: null });
      career.world.races.forEach((event, round) => {
        career.round = round;
        others.forEach((driver) => {
          // He scored earlier in the year, so he is just ahead in the table, whatever has become of him since.
          career.season.results = [{ round: 1, name: event.name, rows: [] }];
          career.season.drivers = { [driver.id]: row(driver.id, "elsewhere", 9), [me]: row(me, career.teamId, 4) };
          const fact = chatFacts(career, `driver:${me}`).find((entry) => entry.kind === "standings");
          const current = driver.status === "grid" && availableOn(driver, event.date) && availableOn(driver, `${when + 1}-12-31`) && !isAbsent(career, driver.id);
          if (fact) named += 1;
          else silent.add(`${when}:${driver.id}`);
          if (Boolean(fact) !== current) throw new Error(`${when} round ${round + 1}: ${driver.id} ${fact ? "is named" : "is not named"}`);
        });
      });
    });
    expect(named).toBeGreaterThan(5000);
    expect(["1978:ronnie-peterson", "1982:gilles-villeneuve", "1994:ayrton-senna", "2014:jules-bianchi"].filter((id) => !silent.has(id))).toEqual([]);
  }, 240000);

  it("mentions only the harmless events of the closed list, and none in the days of a sensitive one", () => {
    const listed = new Set();
    const said = new Set();
    seasonPackYears().forEach((when) => {
      const career = stub(all, when);
      const events = seasonEvents(when, { world: career.world });
      events.filter((event) => balance.chat.history.includes(event.id)).forEach((event) => {
        listed.add(event.id);
        // The list is read by people; this is what a wrong entry would show.
        const people = Object.values(career.world.drivers).map((driver) => driver.name.split(" ").pop()).filter((name) => name.length > 3 && new RegExp(`\\b${name}\\b`).test(`${event.title.es} ${event.title.en}`));
        expect([event.id, event.sensitive === true, event.anchor, people]).toEqual([event.id, false, "fixed", []]);
        expect(`${event.title.es} ${event.title.en}`).not.toMatch(/fallec|muer|herid|accident|incendi|sanci|exclu|descalif|pandemi|covid|guerra|inunda|cancel|\bdies?\b|\bdied\b|death|injur|crash/i);
      });
      career.world.races.forEach((event, round) => {
        career.round = round;
        const fact = chatFacts(career, driverOf(career)).find((entry) => entry.kind === "history_note");
        if (!fact) return;
        const source = events.find((entry) => entry.title?.es === fact.slots.event.es);
        const days = (entry) => (Date.parse(event.date) - Date.parse(entry.date)) / 86400000;
        said.add(source.id);
        expect([when, source.id, balance.chat.history.includes(source.id)]).toEqual([when, source.id, true]);
        expect([when, round, events.filter((entry) => entry.sensitive && days(entry) >= 0 && days(entry) <= balance.chat.historyDays).map((entry) => entry.id)]).toEqual([when, round, []]);
      });
    });
    expect(balance.chat.history.filter((id) => !listed.has(id))).toEqual([]);
    expect(said.size).toBeGreaterThan(20);
  }, 60000);
});

describe("the date of a promise (§6)", () => {
  const upgrade = (career, round) => ({ measure: "upgradeFitted", op: "=", value: true, subject: driverOf(career), window: { kind: "until", round } });
  const until = (career, last, entry) => {
    while (career.round < last) {
      race(career);
      if (entry().state !== "active") return career.round;
    }
    return null;
  };

  it("\"before race N\" ends with race N, sooner or later than the usual term, and says how long is left", () => {
    [3, 9].forEach((round) => {
      const career = fresh();
      const { id } = promise(career, { kind: "upgradeBy", to: driverOf(career), cond: upgrade(career, round) });
      const entry = () => career.gestion.obligations.find((item) => item.id === id);
      expect(ticksLeft(career, entry())).toBe(round - 1);
      // Nothing new ever reaches the car.
      expect(until(career, 10, () => { career.rd.done = []; career.rd.designs = []; return entry(); })).toBe(round);
      expect(entry().state).toBe("broken");
    });
  }, 120000);

  it("a date already gone is not a promise, and owning up gives the new date", () => {
    const career = fresh();
    expect(promise(career, { kind: "upgradeBy", to: driverOf(career), cond: upgrade(career, 1) })).toEqual({ error: "invalid" });
    const { id } = promise(career, { kind: "upgradeBy", to: driverOf(career), cond: upgrade(career, 4) });
    expect(renegotiate(career, id, upgrade(career, 1))).toEqual({ error: "invalid" });
    expect(renegotiate(career, id, upgrade(career, 12))).toMatchObject({ ok: true });
    const entry = career.gestion.obligations.find((item) => item.id === id);
    expect([ticksLeft(career, entry), entry.until]).toEqual([11, nowTick(career) + 11]);
  });

  it("an upgrade from before the promise does not keep it because the winter goes by", () => {
    const career = fresh();
    const team = career.world.teams[career.teamId];
    const [item] = Object.values(team.parts.loadout[0]);
    const design = team.parts.items.find((entry) => entry.id === item).design;
    career.round = career.world.races.length;
    career.gestion.clock.tick = 24;
    career.gestion.clock.last = `2024:r${career.round}`;
    career.rd.done = [{ designId: design, part: "floor", year: 2024, round: career.round - 1 }];
    const { id } = promise(career, { kind: "upgradeBy", to: driverOf(career), cond: { ...upgrade(career, 1), window: { kind: "until", ticks: 6 } } });
    career.phase = "offseason";
    [1, 2, 3].forEach((n) => {
      gestionWinterTick(career, n);
      expect([n, career.gestion.obligations.find((entry) => entry.id === id).state]).toEqual([n, "active"]);
    });
  });
});

describe("leaving a driver free to talk (§6)", () => {
  const promised = (career) => {
    const { id } = promise(career, { kind: "freeToTalk", to: driverOf(career) });
    return () => career.gestion.obligations.find((entry) => entry.id === id).state;
  };
  const mine = (career) => career.world.drivers[driverOf(career).slice(7)];

  it("offers from before the promise do not break it; a new one does", () => {
    const career = fresh();
    career.market.talks[mine(career).id] = { rounds: 2, untilRound: 20, ask: { patience: 5 } };
    const state = promised(career);
    race(career);
    expect(state()).toBe("active");
    career.market.talks[mine(career).id].rounds = 3;
    race(career);
    expect(state()).toBe("broken");
  }, 60000);

  it("talks that lapse do not hide the first offer of the next ones", () => {
    const career = fresh();
    career.market.talks[mine(career).id] = { rounds: 2, untilRound: career.round + 1, ask: { patience: 5 } };
    const state = promised(career);
    race(career);
    race(career);
    delete career.market.talks[mine(career).id];
    race(career);
    expect(state()).toBe("active");
    career.market.talks[mine(career).id] = { rounds: 1, untilRound: 20, ask: { patience: 5 } };
    race(career);
    expect(state()).toBe("broken");
  }, 60000);

  it("signing him is not leaving him free, although the talks are gone", () => {
    const career = fresh();
    const state = promised(career);
    mine(career).contract.until += 2;
    race(career);
    expect(state()).toBe("broken");
  }, 60000);
});

describe("whoever leaves while a conversation is open (§6.1, RF-HIS-00)", () => {
  const cases = {
    "another team": (career, driver) => { driver.contract.teamId = "ferrari"; driver.teamId = "ferrari"; career.world.teams.haas.drivers = career.world.teams.haas.drivers.filter((id) => id !== driver.id); },
    retired: (career, driver) => { driver.status = "retired"; },
    gone: (career, driver) => { delete career.world.drivers[driver.id]; },
  };

  it.each(Object.keys(cases))("%s: nothing is legal, nothing throws, nothing is promised and the conversation ends", (name) => {
    const career = fresh();
    const ref = driverOf(career);
    const convId = talkTo(career, ref);
    cases[name](career, career.world.drivers[ref.slice(7)]);
    expect([legalActs(career, convId), factsFor(career, convId), openingOf(career, convId)]).toEqual([[], [], null]);
    [{ act: "ask", topic: "future" }, { act: "small_talk" }, { act: "promise", terms: { years: 1 } }].forEach((act) => expect(submitAct(career, convId, act)).toEqual({ error: "closed" }));
    expect(startConversation(career, { type: "driver_talk", actor: ref })).toEqual({ error: "closed" });
    expect(career.gestion.obligations).toEqual([]);
    expect(() => mattersOf(career)).not.toThrow();
    race(career);
    expect(career.gestion.convs[convId]?.closed ?? "closed").not.toBeNull();
  }, 60000);

  it("a table with somebody who is no longer there goes too", () => {
    const career = fresh();
    registerFakes({ types: ["rival_deal"] });
    const actor = actorFor(career, "rival_deal");
    const { convId } = startConversation(career, { type: "rival_deal", actor });
    expect(Object.keys(career.gestion.deals)).toHaveLength(1);
    delete career.world.teams[actor.slice(5)];
    career.phase = "offseason";
    gestionWinterTick(career, 1);
    expect([career.gestion.deals, career.gestion.convs[convId]?.closed ?? "closed"]).toEqual([{}, expect.anything()]);
  });
});

describe("trust is not farmed", () => {
  it("several promises in a few races are worth what one is (05 §3)", () => {
    const career = fresh();
    career.world.drivers[driverOf(career).slice(7)].contract.until = 2024;
    career.rd.designs = [{ id: "d", part: "floor", target: "now", roundsLeft: 3, cost: 1, expected: {}, failure: 0 }];
    const convId = talkTo(career);
    const trust = () => relationOf(career, driverOf(career)).t;
    const before = trust();
    submitAct(career, convId, { act: "promise", terms: { clauses: [{ id: "free_to_talk" }] } });
    const one = trust();
    expect(one).toBeGreaterThan(before);
    submitAct(career, convId, { act: "promise", terms: { clauses: [{ id: "upgrade_by" }] } });
    submitAct(career, convId, { act: "promise", terms: { years: 1 } });
    expect(career.gestion.obligations).toHaveLength(3);
    expect(trust()).toBe(one);
  });

  it("the same business is not agreed again at once, in any lane that uses the common table", () => {
    ["staff_deal", "sponsor_deal", "supplier_deal", "board_mandate", "investor_deal", "rival_deal"].forEach((type) => {
      const career = fresh();
      registerParty(fakeParty(type));
      const actor = actorFor(career, type);
      closeDeal(career, openDeal(career, { type, actor }).deal.id, "agreed", "satisfied");
      expect([type, openDeal(career, { type, actor })]).toEqual([type, { error: "cooldown" }]);
      career.gestion.clock.tick += balance.deal.agreedTicks;
      expect([type, openDeal(career, { type, actor }).error]).toEqual([type, undefined]);
    });
  });
});

describe("offers and clocks of a save (DF-16, RNF-06)", () => {
  it("a second offer has its own time, in a career from version 9 as in a new one", () => {
    const career = fresh();
    const free = Object.values(career.world.drivers).find((driver) => driver.status === "free" && askingTerms(career, driver).willing);
    const offer = (game) => {
      const ask = game.market.talks[free.id]?.ask || askingTerms(game, game.world.drivers[free.id]);
      return makeOffer(game, free.id, { salary: Math.round(ask.salary * 0.6), years: ask.years, role: ask.role }).status;
    };
    expect(offer(career)).toBe("counter");
    const old = clone(career);
    delete old.gestion;
    old.v = 9;
    const left = [career, validateCareer(old)].map((game) => {
      race(game);
      expect(offer(game)).toBe("counter");
      const talks = game.market.talks[free.id];
      const rounds = talks.untilRound - game.round;
      game.phase = "offseason";
      expect(rounds).toBeGreaterThan(1);
      gestionWinterTick(game, 1);
      return [Boolean(game.market.talks[free.id]), talkTicksLeft(game, talks), rounds - 1];
    });
    left.forEach(([alive, ticks, expected]) => expect([alive, ticks]).toEqual([true, expected]));
  }, 60000);

  it("a clock from the future does not stop the steps for good", () => {
    ["9999:w3", "2024:w3", "2024:r9"].forEach((last) => {
      const career = fresh();
      career.gestion.clock.last = last;
      const back = validateCareer(JSON.parse(JSON.stringify(career)));
      const { tick } = back.gestion.clock;
      race(back);
      expect([last, back.gestion.clock.tick, back.gestion.clock.last]).toEqual([last, tick + 1, "2024:r2"]);
    });
    // The real one of a winter stays.
    const winter = fresh();
    while (winter.round < 3) race(winter);
    winter.world.races = winter.world.races.slice(0, 3);
    winter.phase = "offseason";
    gestionWinterTick(winter, 2);
    expect(validateCareer(JSON.parse(JSON.stringify(winter))).gestion.clock).toEqual(winter.gestion.clock);
  }, 60000);
});

describe("what a player writes (§8.3, §8.4)", () => {
  it("the date of an upgrade reaches the card as a race, and one that cannot be read is shown", async () => {
    const career = fresh();
    career.rd.designs = [{ id: "d", part: "floor", target: "now", roundsLeft: 3, cost: 1, expected: {}, failure: 0 }];
    const convId = talkTo(career);
    const monaco = career.world.races.findIndex((event) => event.name === "Monaco Grand Prix");
    const read = async (text, quote = text) => {
      const talker = createTalker({ adapter: scriptedAdapter({ answers: { [text]: { acts: [{ a: "promise", c: ["upgrade_by"], q: quote }] } } }) });
      const { status, acts, leftovers } = await talker.interpret(career, convId, text);
      return [status, acts?.[0].terms.clauses[0].params, leftovers.map((entry) => entry.text)];
    };
    expect(await read("Te prometo una mejora en dos carreras")).toEqual(["confirm", { round: 3 }, []]);
    expect(await read("Te prometo una mejora antes de Mónaco", "Te prometo una mejora")).toEqual(["confirm", { round: monaco }, []]);
    expect(await read("I promise you an upgrade by the Monaco Grand Prix")).toEqual(["confirm", { round: monaco }, []]);
    expect(await read("Te prometo una mejora antes del verano")).toEqual(["confirm", {}, ["antes del verano"]]);
    // Bahrain has been run.
    expect(await read("Te prometo una mejora para Baréin")).toEqual(["confirm", {}, ["Baréin"]]);
    const [answer] = submitAct(career, convId, { act: "promise", terms: { clauses: [{ id: "upgrade_by", params: { round: monaco } }] } });
    expect(answer.facts[0].slots).toMatchObject({ promise: "upgradeBy", races_left: monaco - 1 });
    expect(normalizeAct(career, convId, { act: "promise", terms: { clauses: [{ id: "upgrade_by", params: { round: 1 } }] } }).error).toBeTruthy();
  });

  it("reads a race by its name and not another word", () => {
    const races = [{ round: 1, names: ["United States"] }, { round: 6, names: ["United States West"] }, { round: 8, names: ["Mónaco"] }];
    const round = (text) => readDeadline(text, { races, run: 2 })?.round;
    expect(["before the United States West Grand Prix", "para el GP de Mónaco", "within three races", "llevamos tres carreras malas", "me gusta Mónaco"].map(round)).toEqual([5, 7, 5, undefined, undefined]);
  });

  it("clauses that are not a list are refused", () => {
    const career = fresh();
    const convId = talkTo(career);
    ["free_to_talk", { length: 1 }, 7, [null]].forEach((clauses) => expect(submitAct(career, convId, { act: "promise", terms: { clauses } }).error).toBeTruthy());
    expect(career.gestion.obligations).toEqual([]);
  });

  it("figures said with a comma, an apostrophe or a quarter", () => {
    const money = (text) => readFragment("salary", text)?.value;
    expect(["4'5 millones", "4’5 millones", "dos coma cinco millones", "dos coma veinticinco millones", "2 coma 5 millones", "two point five million", "two point two five million"].map(money)).toEqual([4500000, 4500000, 2500000, 2250000, 2500000, 2500000, 2250000]);
    expect(["tres cuartos de millón", "three quarters of a million", "un cuarto de millón", "a quarter of a million", "un millón y cuarto"].map(money)).toEqual([750000, 750000, 250000, 250000, 1250000]);
    expect(["cuatro millones y medio", "dos millones quinientos mil", "1.200.000", "4,5"].map(money)).toEqual([4500000, 2500000, 1200000, 4500000]);
    expect(readFragment("position", "cuarto puesto").value).toBe(4);
  });

  it("a first name alone never reaches the model, and a common word stays a word", async () => {
    const career = fresh();
    const convId = talkTo(career);
    const adapter = scriptedAdapter();
    await createTalker({ adapter }).interpret(career, convId, "¿Y si ficho a Max? ¿O a Lewis Hamilton, o a Lando?");
    const seen = adapter.asked[0].prompt.user.split("\n").pop();
    expect(seen).not.toMatch(/Max|Lewis|Hamilton|Lando/);
    expect(seen).toMatch(/ficho a \{driver(_\d)?\}\? ¿O a \{driver(_\d)?\}, o a \{driver(_\d)?\}\?/);
    career.world.drivers.will = { id: "will", name: "Will Power", status: "free" };
    const english = scriptedAdapter();
    await createTalker({ adapter: english, lang: "en" }).interpret(career, convId, "Will you stay? I called Will.");
    expect(english.asked[0].prompt.user.split("\n").pop()).toMatch(/Will you stay\? I called \{driver\}\./);
  });

  it("private life is out in both languages (§8.5)", () => {
    const verdict = (text, lang) => guard(text, { packet: { lang }, reactions: [{ act: "inform", reason: "chat", facts: [] }] }).code;
    expect([verdict("Mi mujer no quiere mudarse.", "es"), verdict("Mi marido prefiere quedarse.", "es"), verdict("My wife is unhappy.", "en")]).toEqual(["banned", "banned", "banned"]);
  });
});

describe("the size of a season with a real pack (§5.4)", () => {
  // 2021 has 22 races, the longest season with its regulations and its sprints; the offline world of the other test weighs less.
  const play = (options, { talk = false } = {}) => {
    const career = createCareer(context, { year: 2021, managerName: "Tester", seed: "size5", ...options });
    while (career.phase !== "review") {
      if (talk) [0, 1].forEach((index) => {
        const convId = talkTo(career, driverOf(career, index));
        if (!convId) return;
        ["mood", "car", "future"].forEach((topic) => {
          appendLine(career, convId, textLine("á".repeat(balance.turn.messageChars)));
          const answer = submitAct(career, convId, { act: "ask", topic });
          if (!answer.error) answer.forEach((entry) => appendLine(career, convId, templateLine(career, convId, entry)));
        });
        endConversation(career, convId);
      });
      race(career);
    }
    return career;
  };

  it("an automatic season stays under 400 KiB (measured: 386)", () => {
    expect(sizeOf(play({ teamId: "haas" }))).toBeLessThan(400 * 1024);
  }, 240000);

  it("the player's own team, with all its conversations full, stays under 488 KiB (measured: 472)", () => {
    const career = play({ custom: { name: "Nova Racing", backer: "corporate", hq: "barcelona", country: "es" } }, { talk: true });
    expect(sizeOf(career.gestion.talk)).toBeGreaterThan(balance.limits.talkBytes * 0.8);
    expect(sizeOf(career)).toBeLessThan(488 * 1024);
  }, 240000);
});

it("a damaged list of role promises in a save is skipped, not thrown (RNF-06)", () => {
  const career = { year: 2024, promises: [null, 7], gestion: { obligations: [] } };
  expect(() => syncRolePromises(career)).not.toThrow();
  expect(() => syncRolePromises({ ...career, promises: "x" })).not.toThrow();
  expect(career.gestion.obligations).toEqual([]);
});
