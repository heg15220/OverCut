/** RF-CAR-02 RF-3D-02/03 RF-SIM-12 RNF-05, SRS §6.1 §7.2.
 * Every former layout belongs to its own seasons, and those seasons drive it. */
import { packContext } from "./sim/simTestKit";
import { layoutBySite, siteByLayout } from "./atlasGrandPrix";
import { seasonWorld } from "./career";
import { adoptAtlasRounds } from "./packs/packWorld";
import { circuitFor } from "./venue";
import { catalog } from "../components/atlas/atlasData";
import routes from "../data/atlasGrandPrixRoutes.json";
import models from "../data/atlasModels.json";
import lanes from "../data/atlasPitLanes.json";
import archive from "../data/customCatalog.json";
import { referenceLapsOf } from "./packs/refLaps";
import { raceLightingSite } from "../three/lighting/rig";

const former = catalog.filter(site => site.base);

test("the 80 former layouts carry their seasons, the venue's number and a published length", () => {
  expect(former).toHaveLength(80);
  for (const site of former) {
    const real = archive.layouts[site.layout];
    // Seasons before 1976 have no pack: count them only where nothing later drove it.
    const packed = real.years.filter(year => year >= 1976);
    const years = packed.length ? packed : real.years;
    expect(catalog.find(row => row.id === site.base)).toMatchObject({ country: site.country, available: true });
    expect(site.id).toBeGreaterThan(163);
    // Hockenheim 1982-2001 and Silverstone 1994-96 also stand for an F1DB
    // number whose drawing is the same.
    expect(site.seasons[0]).toBeLessThanOrEqual(years[0]);
    expect(site.seasons[1]).toBeGreaterThanOrEqual(years[years.length - 1]);
    // Spielberg, the first Zandvoort and Brands Hatch follow the asphalt
    // that is still visible; their published lengths used another line.
    expect(Math.abs(site.measured / 1000 / real.km - 1)).toBeLessThan([60, 28, 99].includes(site.base) ? 0.08 : 0.05);
    expect(lanes[site.id].revision).toBe(site.revision);
    expect(models.models[site.id].survey.pit.hash).toBe(lanes[site.id].hash);
  }
});

test("each linked layout is the surveyed one, and every season it hosted takes it", async () => {
  const context = await packContext();
  let rounds = 0;
  const without = new Set();
  for (const [layout, id] of Object.entries(siteByLayout)) {
    expect(routes[layout]).toMatchObject({ atlasId: id, atlasRevision: catalog.find(s => s.id === id).revision });
    expect(routes[layout].atlasPit.hash).toBe(lanes[id].hash);
  }
  for (const pack of Object.values(context.packs)) {
    const world = seasonWorld(context, pack.year, "layouts");
    for (const race of world.races) {
      const id = siteByLayout[race.layoutId];
      if (!id) { without.add(race.layoutId); continue; }
      const site = catalog.find(s => s.id === id);
      expect(race.atlasId).toBe(id);
      expect(circuitFor(race, pack.year).pit).toMatchObject({ atlas: true });
      if (site.seasons) expect(pack.year >= site.seasons[0] && pack.year <= site.seasons[1]).toBe(true);
      rounds++;
    }
  }
  expect(rounds).toBeGreaterThan(0);
  // Sochi left the Atlas. Every other Grand Prix since 1976 drives its Atlas layout.
  expect([...without]).toEqual(["sirius-1"]);
  expect(new Set(Object.values(layoutBySite)).size).toBe(Object.keys(layoutBySite).length);
}, 60000);

test("RF-3D-04 every Marina Bay layout races at night", () => {
  for (const [id, year] of [[185, 2008], [186, 2013], [187, 2015]]) {
    expect(raceLightingSite("marina-bay", year, id)).toEqual({ circuitId: "marina-bay", floodlit: true });
    expect(raceLightingSite("atlas-" + id, 1990, id)).toEqual({ circuitId: "marina-bay", floodlit: true });
  }
});

test("RF-SIM-02 Indianapolis 2000-2007 runs clockwise, against the oval", () => {
  const area = race => circuitFor(race, 2004).points.reduce((sum, p, i, all) => {
    const q = all[(i + 1) % all.length];
    return sum + p.x * q.y - q.x * p.y;
  }, 0);
  const layout = id => ({ layoutId: id, lengthKm: archive.layouts[id].km, ...routes[id] });
  expect(area(layout("indianapolis-2"))).toBeGreaterThan(0);
  expect(area(layout("indianapolis-1"))).toBeLessThan(0);
});

test("RNF-06 a saved season adopts the Atlas only in the rounds that have not started", () => {
  const old = () => ({ layoutId: "monza-7", lengthKm: 5.793, laps: 53, baseLap: 84 });
  const career = { round: 1, weekend: { round: 1 }, world: { races: [old(), old(), old(), { layoutId: "unknown", laps: 3 }] } };
  adoptAtlasRounds(career);
  const [run, open, next, other] = career.world.races;
  expect([run, open]).toEqual([old(), old()]);
  expect(next).toMatchObject({ ...old(), atlasId: 93, atlasRevision: routes["monza-7"].atlasRevision });
  expect(other).toEqual({ layoutId: "unknown", laps: 3 });
  const custom = { round: 0, customSeason: true, world: { races: [old()] } };
  adoptAtlasRounds(custom);
  expect(custom.world.races[0]).toEqual(old());
});

test("RF-SIM-02 the Atlas lap of 2024 stays near the real pole on its racing line", async () => {
  const { packs } = await packContext();
  const ratios = packs[2024].calendar.map(event => {
    const race = { layoutId: event.layoutId, ...routes[event.layoutId], lengthKm: event.lengthKm };
    return circuitFor(race, 2024).simulatedLap / referenceLapsOf(event.refLaps).qualifyingRef;
  }).sort((a, b) => a - b);
  expect(ratios[Math.floor(ratios.length / 2)]).toBeLessThan(1.05);
  expect(ratios[0]).toBeGreaterThan(0.9);
  expect(ratios[ratios.length - 1]).toBeLessThan(1.12);
}, 60000);
