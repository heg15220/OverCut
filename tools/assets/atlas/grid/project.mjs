/** RF-SIM-10, RF-3D-02/03/04, RNF-05/07, SRS §7.2. Common QA paths.
 * Keep generated files out of the tools and the game. With --published the
 * real game imports are used and their bytes must match the staged layouts.
 */
import "../../engine_loader.mjs";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const publicCopy = process.argv.includes("--published");
const ids = process.argv
  .slice(2)
  .filter((s) => !s.startsWith("--"))
  .map(Number);
const mode = (publicCopy ? "published" : "staged") + (ids.length ? "-subset" : "");
export const stage = fileURLToPath(new URL("../../.cache/atlas-stage/", import.meta.url));
export const dir = fileURLToPath(new URL("../../.cache/atlas-grid/" + mode + "/", import.meta.url));
export const frontend = new URL("../../../../overcut/frontend/", import.meta.url);
export const manager = new URL("src/modules/overcutManager/", frontend);
export const get = (name) => import(new URL(name + ".js", manager));
export const json = (file) => JSON.parse(readFileSync(file));
export const save = (file, data) => writeFileSync(join(dir, file + ".json"), JSON.stringify(data));
export const read = (file) => json(join(dir, file + ".json"));
export const sha = (data) => createHash("sha256").update(data).digest("hex");
mkdirSync(dir, { recursive: true });

const base = new URL("data/", manager);
const fromStage = (name) => join(stage, "data", name);
const catalog = json(fromStage("atlasCatalog.json")).filter((t) => t.available && t.kind !== "hill");
assert.equal(catalog.length, 149, "unexpected number of closed circuits");
export const tracks = catalog.filter((t) => !ids.length || ids.includes(t.id)).sort((a, b) => a.id - b.id);
assert.ok(
  tracks.length && (!ids.length || tracks.length === ids.length),
  "unknown, duplicate or open layout ID",
);

if (publicCopy) {
  for (const path of ["atlasCatalog.json", ...tracks.map((t) => "atlas/" + t.id + ".json")]) {
    assert.equal(
      sha(readFileSync(new URL(path, base))),
      sha(readFileSync(fromStage(path))),
      "stale frontend " + path,
    );
  }
} else {
  // Restrict the replacement to layout data. Simulation, balance data,
  // race logic, 3D math and car models always come from the normal modules.
  registerHooks({
    load(url, context, next) {
      if (url.startsWith(base.href)) {
        const name = url.slice(base.href.length);
        if (name === "atlasCatalog.json" || /^atlas\/\d+\.json$/.test(name)) {
          return {
            format: "module",
            shortCircuit: true,
            source: "export default " + readFileSync(fromStage(name), "utf8"),
          };
        }
      }
      return next(url, context);
    },
  });
}
export const year = 2014,
  seed = "atlas-grid-7.2",
  fieldSizes = [20, 22],
  fps = 60;
export const grid = json(new URL("balance/race-sim.json", base)).grid;
export const paint = json(new URL("balance/atlas-grid.json", base));
export const cars = json(new URL("manager-assets.json", base)).cars.filter((c) => c.season === year);
assert.equal(cars.length, 11, "2014 LOD0 manifest is incomplete");
export const config = {
  year,
  seed,
  fieldSizes,
  fps,
  mode,
  ids: tracks.map((t) => t.id),
  cars: cars.map((c) => c.teamRef),
  slotTolerance: grid.slotTolerance,
  carToFrontLineM: grid.carToFrontLineM,
  marks: paint.marks,
  metresPerMark: paint.metresPerMark,
};
