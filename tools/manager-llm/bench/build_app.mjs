// Production build of the real app with react-scripts 5, outside the served folder (GESTION-VIVA 8.8, lane "llm").
//
//   node tools/manager-llm/bench/build_app.mjs [folder]        default E:/OverCut-ai/build
//
// `<folder>/app` is a copy of overcut/frontend (src, public without the GLB) and `<folder>/out` the result, so
// neither overcut/frontend/build nor the development server is touched. node_modules is a folder of links to the
// installed packages without `.cache`, which keeps webpack's cache off C:.
// The copy differs from the game in one line: src/index.js loads llm/devHook.js when the address has `?llm-dev`.
// `--plain` leaves that line out.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const plain = args.includes("--plain");
const root = path.resolve(args.find((arg) => !arg.startsWith("--")) || "E:/OverCut-ai/build");
const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../overcut/frontend");
const app = path.join(root, "app");
if (app.startsWith(frontend)) throw new Error("The build folder must be outside overcut/frontend");

mkdirSync(app, { recursive: true });
const mirror = (from, to, extra = []) => {
  const run = spawnSync("robocopy", [from, to, "/MIR", "/NJH", "/NJS", "/NDL", "/NFL", "/NP", ...extra], { stdio: "inherit" });
  if (run.status > 7) throw new Error(`robocopy ${run.status}: ${from}`);
};
mirror(path.join(frontend, "src"), path.join(app, "src"));
mirror(path.join(frontend, "public"), path.join(app, "public"), ["/XD", path.join(frontend, "public", "manager-assets")]);
cpSync(path.join(frontend, "package.json"), path.join(app, "package.json"));

const modules = path.join(app, "node_modules");
const linkAll = (from, to) => {
  if (!existsSync(from)) return;
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) {
    const link = path.join(to, name);
    if (!name.startsWith(".") && !existsSync(link)) symlinkSync(path.join(from, name), link, "junction");
  }
};
linkAll(path.join(frontend, "node_modules"), modules);
linkAll(path.join(frontend, "../node_modules"), path.join(root, "node_modules")); // FullCalendar is found one level up

if (!plain) {
  const index = path.join(app, "src/index.js");
  const hook = '\nif (new URLSearchParams(window.location.search).has("llm-dev")) import(/* webpackChunkName: "manager-llm-dev" */ "./modules/overcutManager/llm/devHook");\n';
  writeFileSync(index, readFileSync(index, "utf8") + hook);
}

const temp = path.join(root, "tmp");
mkdirSync(temp, { recursive: true });
const run = spawnSync(process.execPath, [path.join(modules, "react-scripts/bin/react-scripts.js"), "build"], {
  cwd: app,
  stdio: "inherit",
  env: { ...process.env, BUILD_PATH: path.join(root, "out"), GENERATE_SOURCEMAP: "false", TMP: temp, TEMP: temp, CI: "" },
});
process.exit(run.status ?? 1);
