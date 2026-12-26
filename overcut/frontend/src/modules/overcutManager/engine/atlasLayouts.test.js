/** RF-CAR-02 RF-3D-02/03 RF-SIM-12 RNF-05, SRS §6.1 §7.2.
 * Every former layout belongs to its own seasons, and those seasons drive it. */
import { packContext } from "./sim/simTestKit";
import { layoutBySite, siteByLayout } from "./atlasGrandPrix";
import { seasonWorld } from "./career";
import { circuitFor } from "./venue";
import { catalog } from "../components/atlas/atlasData";
import routes from "../data/atlasGrandPrixRoutes.json";
import models from "../data/atlasModels.json";
import lanes from "../data/atlasPitLanes.json";
import archive from "../data/customCatalog.json";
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
  for (const [layout, id] of Object.entries(siteByLayout)) {
    expect(routes[layout]).toMatchObject({ atlasId: id, atlasRevision: catalog.find(s => s.id === id).revision });
    expect(routes[layout].atlasPit.hash).toBe(lanes[id].hash);
  }
  for (const pack of Object.values(context.packs)) {
    const world = seasonWorld(context, pack.year, "layouts");
    for (const race of world.races) {
      const id = siteByLayout[race.layoutId];
      if (!id) continue;
      const site = catalog.find(s => s.id === id);
      expect(race.atlasId).toBe(id);
      expect(circuitFor(race, pack.year).pit).toMatchObject({ atlas: true });
      if (site.seasons) expect(pack.year >= site.seasons[0] && pack.year <= site.seasons[1]).toBe(true);
      rounds++;
    }
  }
  expect(rounds).toBeGreaterThan(0);
  expect(new Set(Object.values(layoutBySite)).size).toBe(Object.keys(layoutBySite).length);
}, 60000);

test("RF-3D-04 every Marina Bay layout races at night", () => {
  for (const [id, year] of [[185, 2008], [186, 2013], [187, 2015]]) {
    expect(raceLightingSite("marina-bay", year, id)).toEqual({ circuitId: "marina-bay", floodlit: true });
    expect(raceLightingSite("atlas-" + id, 1990, id)).toEqual({ circuitId: "marina-bay", floodlit: true });
  }
});
