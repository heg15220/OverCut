/** RF-SIM-12, RF-3D-03, RNF-05/06/07, SRS §7.2. Test data only. */
import "../../engine_loader.mjs";
import { mkdirSync, readFileSync, realpathSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

export const flags = process.argv.slice(2);
export const tag = flags.find((v) => v.startsWith("--tag="))?.slice(6) || "current";
assert.match(tag, /^[a-zA-Z0-9_-]+$/);
export const ids = flags.filter((v) => !v.startsWith("--")).map(Number);
export const staging = flags.includes("--stage");
assert.ok(!(staging && flags.includes("--published")), "choose one source");
const stage = fileURLToPath(new URL("../../.cache/atlas-stage/", import.meta.url));
export const manager = new URL("../../../../overcut/frontend/src/modules/overcutManager/", import.meta.url);
export const get = (name) => import(new URL(name + ".js", manager));
export const json = (f) => JSON.parse(readFileSync(f));
export const sha = (data) => createHash("sha256").update(data).digest("hex");
const label = tag + (staging ? "-stage" : "") + (ids.length ? "-subset" : "");
export const out = fileURLToPath(new URL("../../.cache/atlas-pit-audit/" + label + "/", import.meta.url));
mkdirSync(out, { recursive: true });

const base = new URL("data/", manager);
const fromStage = (name) => join(stage, "data", name);
// A former layout is checked in a tree that links to this project, and
// Node resolves links before it gets here.
const roots = [base.href, pathToFileURL(realpathSync(fileURLToPath(base))).href + "/"];
if (staging) {
  registerHooks({
    load(url, context, next) {
      const root = roots.find((r) => url.startsWith(r));
      if (root) {
        const name = url.slice(root.length);
        if (
          ["atlasCatalog.json", "atlasPitLanes.json", "atlasModels.json"].includes(name) ||
          /^atlas\/\d+\.json$/.test(name)
        ) {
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
export function geometry(ids) {
  if (!staging) return json(new URL("atlasModels.json", base));
  // A per-site --web export updates web.json before the global catalogue
  // is rebuilt. Bind this audit to those exact GLB hashes.
  const models = Object.fromEntries(
    ids.map((id) => [id, json(join(stage, "scene", String(id), "web.json"))]),
  );
  const digest = sha(JSON.stringify(ids.map((id) => [id, models[id].sha256]))).slice(0, 16);
  return { models, hash: "stage-" + digest };
}
export function webPath(model) {
  return staging
    ? join(stage, "web", basename(model.path))
    : new URL("../../../public/manager-assets/" + model.path, manager);
}
