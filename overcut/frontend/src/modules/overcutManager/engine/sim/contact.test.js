/** RF-SIM-07/09/10, RF-3D-03, RNF-05. A risk roll cannot damage a distant car. */
import { weekend } from "./simTestKit";
import { fallbackBootstrap } from "../../../overcutTrayectoria/data/fallbackBootstrap";
import { reference } from "../../data/reference";
import { createContext } from "../career";
import { loadSeasonPack } from "../packs/seasonPacks";
import { positionAt } from "../trackData";
import { boxPenetration } from "../../three/viewOverlap";
import { fromQuickRace, openingContacts, stepOnce } from "./stepRace";
import { CLAIM, claimTouchStep, contactConfirmed } from "./duel";

it("Baréin 2014: la salida no provoca contactos a distancia entre Kobayashi, Rosberg y Chilton", async () => {
  const { pack } = await loadSeasonPack(2014);
  const context = createContext(fallbackBootstrap, reference, { 2014: pack });
  const { make, race } = weekend({ year: 2014, context, circuit: "bahrain", seed: "oc-contact-7" });
  const state = fromQuickRace(make(), { race });
  const sim = state._sim;
  const pose = (id) => {
    const i = state.cars.findIndex((car) => car.id === id);
    const p = positionAt(sim.side.track, sim.P[i], sim.lat[i]);
    return { ...p, z: p.y };
  };
  let next = 0;
  let touches = 0;
  while (sim.clock < 25) {
    stepOnce(state);
    for (; next < state.events.length; next++) {
      const e = state.events[next];
      if (e.type !== "contact" && !(e.type === "impact" && e.kind === "car")) continue;
      const { carWidth, carLength } = sim.side.spec;
      const { depth } = boxPenetration(pose(e.carId), pose(e.otherId ?? e.other), carWidth, carLength);
      expect(depth).toBeGreaterThanOrEqual(-0.02);
      expect(e.t).toBe(sim.clock);
      touches++;
    }
  }
  expect(touches).toBeGreaterThan(0);
});

const start = () => {
  const { make, race } = weekend({ seed: "contact-check" });
  const state = fromQuickRace(make(), { race });
  stepOnce(state);
  const sim = state._sim;
  // A straight with room for both: at 0.5 the racing line is on the edge and the view keeps the second car on the road.
  sim.P.fill(0.05);
  sim.lat.fill(0);
  sim.lat[1] = sim.side.spec.carWidth;
  return state;
};

it("checks actual footprints and excludes the pit lane, off-track and retired cars", () => {
  const sim = start()._sim;
  expect(contactConfirmed(sim, 0, 1)).toBe(true);
  for (const [field, disabled] of [[sim.inPit, 1], [sim.crash.off, 1], [sim.active, 0]]) {
    const saved = field[1];
    field[1] = disabled;
    expect(contactConfirmed(sim, 0, 1)).toBe(false);
    field[1] = saved;
  }
  sim.lat[1] += 0.1;
  expect(contactConfirmed(sim, 0, 1)).toBe(false);
  sim.lat[1] = 0;
  sim.P[1] += (sim.side.spec.carLength + 1) / sim.tables.length;
  expect(contactConfirmed(sim, 0, 1)).toBe(false);
});

it.each([CLAIM.CONTACT_ENTRY, CLAIM.CONTACT_EXIT])("expires distant claim %i without a penalty, delay or damage", (kind) => {
  const state = start();
  const sim = state._sim;
  sim.lat[1] += 1;
  sim.claimKind[0] = kind;
  sim.claimOther[0] = 1;
  const before = JSON.stringify([state.events, state.cars, sim.delay, state.duels]);
  claimTouchStep(state);
  expect(sim.claimKind[0]).toBe(kind);
  sim.claimDue[0] = 1;
  claimTouchStep(state);
  expect(sim.claimKind[0]).toBe(CLAIM.NONE);
  expect(JSON.stringify([state.events, state.cars, sim.delay, state.duels])).toBe(before);
});

it("resolves only the actual pair in a three-car opening plan, once and on the same step", () => {
  const state = start();
  const sim = state._sim;
  const ids = state.cars.slice(0, 3).map((car) => car.id);
  state.turnOne = { corner: 1, outcomes: Object.fromEntries(ids.map((id) => [id, { kind: "wing", wing: 0.5 }])) };
  sim.openingGroups = [[2, 0, 1]];
  sim.openingFrom = 0.1;
  sim.openingTo = 0.4;
  sim.t1Tau.fill(0.3);
  sim.tau.fill(0.2);
  sim.tau0.fill(0.19);
  sim.laps.fill(0);
  sim.P[2] += 12 / sim.tables.length;
  const damage = state.cars[2].damage;
  sim.claimKind[1] = CLAIM.CONTACT_ENTRY;
  sim.claimOther[1] = 0;
  openingContacts(state);
  expect(sim.claimKind[1]).toBe(CLAIM.NONE);
  claimTouchStep(state);
  openingContacts(state);
  const contacts = state.events.filter((e) => e.type === "contact");
  expect(contacts).toHaveLength(2);
  contacts.forEach((e, i) => {
    expect(e).toMatchObject({ carId: ids[i], otherId: ids[1 - i], t: sim.clock, confirmed: true });
  });
  expect(state.cars[2].damage).toBe(damage);
});
