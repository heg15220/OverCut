/** The site plan (RF-HQ-01..03): every building has its plot, nothing overlaps and every level shows; and every effect of hq.json is felt somewhere (RF-HQ-02). */

import fs from "fs";
import path from "path";
import hq from "../../data/balance/hq.json";
import { slotsFor } from "../../engine/car";
import { PLOTS, modulesOf, styleFor, topOf } from "./layout";

const ids = hq.buildings.map((building) => building.id);

it("gives every building a plot with something new at each of its five levels", () => {
  expect(Object.keys(PLOTS).sort()).toEqual([...ids].sort());
  ids.forEach((id) => {
    expect(PLOTS[id].levels).toHaveLength(5);
    for (let level = 1; level <= 5; level += 1) {
      expect(modulesOf(id, level).built.length).toBeGreaterThan(modulesOf(id, level - 1).built.length);
      expect(topOf(id, level)).toBeGreaterThan(0);
    }
  });
  expect(["brick", "clad", "modern"]).toEqual([1980, 1999, 2024].map(styleFor));
});

it("overlaps no two plots and keeps every module inside its own", () => {
  ids.forEach((a, n) => ids.slice(n + 1).forEach((b) => {
    const [p, q] = [PLOTS[a], PLOTS[b]];
    expect([a, b, Math.abs(p.x - q.x) * 2 >= p.w + q.w || Math.abs(p.z - q.z) * 2 >= p.d + q.d]).toEqual([a, b, true]);
  }));
  ids.forEach((id) => modulesOf(id, 5).built.forEach((module) => {
    expect([id, Math.abs(module.x) + module.w / 2 <= PLOTS[id].w / 2 + 0.5, Math.abs(module.z) + module.d / 2 <= PLOTS[id].d / 2 + 0.5]).toEqual([id, true, true]);
  }));
});

it("reads every effect of the buildings in some engine", () => {
  // The factory's projects go through team.facility (car.js slotsFor).
  expect(hq.buildings.find((building) => building.id === "factory").effects.manufacturingSlots).toEqual([1, 2, 3, 4, 5].map(slotsFor));
  const root = path.resolve(__dirname, "../../engine");
  const read = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? (entry.name === "packs" ? [] : read(path.join(dir, entry.name))) : /(?<!test)\.js$/.test(entry.name) ? [fs.readFileSync(path.join(dir, entry.name), "utf8")] : []));
  const code = read(root).join("\n");
  Object.keys(hq.effectKeys).filter((key) => !key.startsWith("$") && key !== "manufacturingSlots").forEach((key) => expect([key, new RegExp(`["'.]${key}\\b`).test(code)]).toEqual([key, true]));
});
