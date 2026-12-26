/** RF-3D-02/03/04, RNF-02/05/08/09, SRS §7.2.
 * Run against the shipped files, not a fixture or the network. */
import { catalog, loadSite } from "./atlasData";
import { coverAt } from "../../three/atlas/cover";

test("the 198 real venues and 80 former layouts load individually and have a continuous 3D profile", async () => {
  expect(new Set(catalog.map(s => s.id)).size).toBe(280);
  const real = catalog.filter(s => s.kind !== "fictional");
  expect(real).toHaveLength(278);
  for (const entry of real) {
    const site = await loadSite(entry.id);
    const { points, terrain, closed, heightBase, width, lat, lon, measured } = site;
    expect([heightBase, width, lat, lon, measured].every(Number.isFinite)).toBe(true);
    expect(closed).toBe(site.id !== 55);
    expect(points.length).toBeGreaterThan(100);
    expect(terrain.heights).toHaveLength(terrain.n ** 2);
    expect(terrain.heights.every(Number.isFinite)).toBe(true);
    expect(terrain.cover.reduce((n, run) => n + Math.floor(run / 10), 0)).toBe(65536);
    expect(terrain.cover.every(run => run % 10 <= 8 && run >= 10)).toBe(true);
    expect(site.buildings.every(block => block.length === 6 && block.every(Number.isFinite) && block[5] > 0)).toBe(true);
    let distance = 0;
    for (let i = 0; i < points.length; i++) {
      const [x, y, z, bank] = points[i];
      if (!points[i].every(Number.isFinite) || Math.abs(bank) > site.bank + 0.01 ||
          x < terrain.x || z < terrain.z || x > terrain.x + (terrain.n - 1) * terrain.step ||
          z > terrain.z + (terrain.n - 1) * terrain.step) throw Error(site.name + " invalid point " + i);
      if (i === 0 && !closed) continue;
      const [a, b, c] = points[(i + points.length - 1) % points.length];
      const delta = Math.hypot(x - a, y - b, z - c);
      if (delta < 0.15 || delta > 5.5) throw Error(site.name + " discontinuity " + i);
      distance += delta;
    }
    expect(Math.abs(distance / measured - 1)).toBeLessThan(0.03);
  }
}, 30000);

test("fictional entries have no invented GPS position or downloadable route", async () => {
  for (const id of [56, 148]) {
    expect(catalog.find(s => s.id === id)).toMatchObject({ lat: null, lon: null, available: false });
    await expect(loadSite(id)).rejects.toThrow(RangeError);
  }
  await expect(loadSite("../other")).rejects.toThrow(RangeError);
});

test("oval selections avoid adjacent kart tracks, infield routes and chicanes", () => {
  const lengths = { 42: 445, 69: 4014, 71: 4070, 76: 2363, 90: 572, 101: 593, 125: 2413, 132: 826, 135: 593 };
  for (const [id, length] of Object.entries(lengths)) {
    const site = catalog.find(s => s.id === Number(id));
    expect(Math.abs(site.measured - length)).toBeLessThan(8);
  }
});

test("Mount Washington climbs to the summit and Spa retains its relief", async () => {
  const hill = await loadSite(55);
  expect(hill.points[hill.points.length - 1][1] - hill.points[0][1]).toBeGreaterThan(1300);
  const spa = await loadSite(87);
  const heights = spa.points.map(p => p[1]);
  expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(95);
  expect(coverAt(spa.terrain, spa.terrain.x - 100, spa.terrain.z)).toBe(0);
});

test.each([106, 116])("bridge decks at %i stay separated through the crossing", async id => {
  const { points } = await loadSite(id);
  let nearest = Infinity, gap = 0;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 70; j < points.length && j - i < points.length - 70; j++) {
      const [x, y, z] = points[i], [a, b, c] = points[j];
      const d = (x - a) ** 2 + (z - c) ** 2;
      if (d < nearest) {
        nearest = d;
        gap = Math.abs(y - b);
      }
    }
  }
  expect(nearest).toBeLessThan(25);
  expect(gap).toBeGreaterThan(6);
});
