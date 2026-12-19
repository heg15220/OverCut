// RF-STF-04/06/08, RNF-05/06. Renault's talks for 2019.
import { fallbackBootstrap } from "../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../data/reference";
import pack from "../data/seasons/2018.json";
import { createContext, createCareer } from "./career";
import { validateCareer } from "./save";
import { advanceNegotiations, askingTerms, makeOffer, seatsFor, signDriver } from "./market";
import { askPaddock, advancePaddock } from "./paddock";
import { leverage } from "./marketIntelligence";
import { MARKET } from "./marketAI";
import { transactions } from "./finance/ledger";

const ctx = createContext(fallbackBootstrap,reference,{2018:pack});
const create = () => createCareer(ctx,{year:2018,teamId:"renault",mode:"strict",seed:"melbourne-renault"});
const id = "fernando-alonso";
const ask = c => askingTerms(c,c.world.drivers[id]);
const bid = c => ({ salary: ask(c).salary, years: 1, seat:"race", role:"first", start:"next" });

test("A signed race seat is different from verbal acceptance. No seat or cash changes until signing.", () => {
  const c = create();
  const initial = c.finances.balance;
  const before = seatsFor(c,"next");
  const offer = { ...bid(c), salary: Math.round(ask(c).salary * 0.9), bonus: 0 };
  expect(makeOffer(c,id,offer).status).toBe("counter");
  const counter = c.market.talks[id].counter;
  expect(c.paddock.history[0]).toMatchObject({intent:"counter",bid:offer});
  expect(makeOffer(c,id,{...counter,bonus:100000}).status).toBe("accepted");
  expect(seatsFor(c,"next")).toEqual(before);
  expect(c.finances.balance).toBe(initial);
  const loaded = validateCareer(JSON.parse(JSON.stringify(c)));
  expect(signDriver(loaded,id,{seat:"reserve"}).error).toBe("terms");
  expect(signDriver(loaded,id,{start:"now"}).error).toBe("terms");
  expect(loaded.finances.balance).toBe(initial);
  expect(signDriver(loaded,id).ok).toBe(true);
  expect(signDriver(loaded,id).ok).toBeFalsy();
  expect(seatsFor(loaded,"next").race).toBe(before.race + 1);
  expect(loaded.finances.balance).toBe(initial - 100000);
  expect(transactions(loaded).filter(row => row.kind === "signing-bonus")).toHaveLength(1);
  expect(loaded.paddock.history[0].intent).toBe("signed");
});

test("Rival rumours are not bids, confirmed contacts affect price, and rivalry ends unsigned talks", () => {
  const c = create();
  const p = c.paddock.teams.ferrari;
  p.lead = null;
  const initial = ask(c);
  p.lead = {driverId:id,stage:"rumour",since:0};
  expect(ask(c)).toEqual(initial);
  expect(askPaddock(c,"ferrari","verify").ok).toBe(true);
  expect(c.paddock.history[0].intent).toBe("rumour");
  p.lead.stage = "talks";
  expect(ask(c).salary).toBeGreaterThan(initial.salary);
  expect(ask(c).interest).toBeLessThan(initial.interest);
  expect(makeOffer(c,id,bid(c)).status).toBe("accepted");
  c.market.precontracts = { [id]:{ teamId:"ferrari",until:2020 } };
  advanceNegotiations(c);
  expect(c.market.talks[id]).toBeUndefined();
  expect(c.inbox[0]).toMatchObject({kind:"talks-closed",rival:"Ferrari"});
  expect(signDriver(c,id).ok).toBeFalsy();
});

test("Unsigned terms expire in GP time, an agent can reopen talks, reading a prior never advances the seed", () => {
  const c = create();
  const snapshot = JSON.stringify(c);
  expect(leverage(c,c.world.drivers[id]).history.continuity).toBeGreaterThan(0);
  expect(JSON.stringify(c)).toBe(snapshot);
  const targets = Object.values(c.paddock.teams).filter(t => t.lead).map(t => t.lead.driverId);
  expect(new Set(targets).size).toBeGreaterThan(1);
  expect(makeOffer(c,id,bid(c)).status).toBe("accepted");
  for (let i=0; i<MARKET.negotiation.validRounds; i++) {
    c.round++;
    advancePaddock(c,{rows:[]});
  }
  expect(c.market.talks[id]).toBeUndefined();
  expect(c.inbox[0]).toMatchObject({kind:"talks-closed",driverId:id});
  expect(c.market.signed[id]).toBeUndefined();
  expect(makeOffer(c,id,bid(c)).status).toBe("accepted");
});

test("A protected starter cannot be switched to reserve, bonuses have a cap and are paid atomically", () => {
  const c = create();
  expect(makeOffer(c,id,{...bid(c),bonus:1e9}).status).toBe("error");
  expect(makeOffer(c,id,{...bid(c),seat:"reserve"}).status).toBe("counter");
  const counter = c.market.talks[id].counter;
  expect(counter.seat).toBe("race");
  expect(makeOffer(c,id,{...counter,bonus:100000}).status).toBe("accepted");
  c.finances.balance = 12;
  expect(signDriver(c,id).error).toBe("money");
  expect(c.finances.balance).toBe(12);
  expect(c.market.signed[id]).toBeUndefined();
});
